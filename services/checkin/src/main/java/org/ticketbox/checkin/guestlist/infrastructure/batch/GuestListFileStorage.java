package org.ticketbox.checkin.guestlist.infrastructure.batch;

import jakarta.annotation.PostConstruct;

import lombok.extern.slf4j.Slf4j;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.ticketbox.checkin.application.port.Upload;
import org.ticketbox.checkin.config.GuestListImportProperties;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Stream;

/** Keeps guest-list files on local disk. References are absolute paths under the root directory. */
@Slf4j
@Component
@ConditionalOnProperty(
        prefix = "ticketbox.storage",
        name = "type",
        havingValue = "disk",
        matchIfMissing = true)
public class GuestListFileStorage
        implements org.ticketbox.checkin.guestlist.application.port.GuestListFiles {

    private final GuestListImportProperties properties;
    private Path root;

    public GuestListFileStorage(GuestListImportProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void initialize() throws IOException {
        root = Path.of(properties.getRootDir()).toAbsolutePath().normalize();
        Files.createDirectories(incomingRoot());
        Files.createDirectories(processingRoot());
        Files.createDirectories(archiveSuccessRoot());
        Files.createDirectories(archivePartialRoot());
        Files.createDirectories(errorRoot());
    }

    public String storeUpload(UUID concertId, Upload file) throws IOException {
        Path targetDirectory = safeConcertDirectory(processingRoot(), concertId);
        Files.createDirectories(targetDirectory);
        Path target = targetDirectory.resolve(UUID.randomUUID() + ".csv");
        try (InputStream input = file.getInputStream()) {
            Files.copy(input, target, StandardCopyOption.REPLACE_EXISTING);
        }
        return target.toString();
    }

    public String storeScheduledUpload(UUID concertId, Upload file) throws IOException {
        Path targetDirectory = safeConcertDirectory(incomingRoot(), concertId);
        Files.createDirectories(targetDirectory);
        String safeName = GuestListNames.sanitize(file.getOriginalFilename());
        String token = UUID.randomUUID().toString();
        Path temporary = targetDirectory.resolve(token + ".uploading");
        Path target = targetDirectory.resolve(token + "-" + safeName);
        try (InputStream input = file.getInputStream()) {
            Files.copy(input, temporary, StandardCopyOption.REPLACE_EXISTING);
        }
        try {
            return atomicMove(temporary, target).toString();
        } catch (IOException ex) {
            Files.deleteIfExists(temporary);
            throw ex;
        }
    }

    public List<IncomingFile> stableIncomingFiles(Instant now) throws IOException {
        List<IncomingFile> incoming = new ArrayList<>();
        try (Stream<Path> concertDirectories = Files.list(incomingRoot())) {
            concertDirectories
                    .filter(Files::isDirectory)
                    .forEach(directory -> collectStableFiles(directory, now, incoming));
        }
        return incoming;
    }

    private void collectStableFiles(Path directory, Instant now, List<IncomingFile> incoming) {
        UUID concertId;
        try {
            concertId = UUID.fromString(directory.getFileName().toString());
        } catch (IllegalArgumentException ex) {
            log.warn("Ignoring guest-list directory with invalid concert id: {}", directory);
            return;
        }
        try (Stream<Path> files = Files.list(directory)) {
            files.filter(path -> isStableCsv(path, now))
                    .forEach(
                            path ->
                                    incoming.add(
                                            new IncomingFile(
                                                    concertId,
                                                    path.toString(),
                                                    path.getFileName().toString())));
        } catch (IOException ex) {
            log.error("Could not scan guest-list directory {}", directory, ex);
        }
    }

    public String claimScheduledFile(UUID concertId, String source) throws IOException {
        Path safeSource = requireUnder(incomingRoot(), Path.of(source));
        Path targetDirectory = safeConcertDirectory(processingRoot(), concertId);
        Files.createDirectories(targetDirectory);
        String safeName = GuestListNames.sanitize(safeSource.getFileName().toString());
        Path target = targetDirectory.resolve(UUID.randomUUID() + "-" + safeName);
        return atomicMove(safeSource, target).toString();
    }

    public String archive(String source, UUID concertId, boolean partial) throws IOException {
        return moveToFinalDirectory(
                source, partial ? archivePartialRoot() : archiveSuccessRoot(), concertId);
    }

    public String quarantine(String source, UUID concertId) throws IOException {
        return moveToFinalDirectory(source, errorRoot(), concertId);
    }

    public void deleteQuietly(String reference) {
        try {
            Files.deleteIfExists(Path.of(reference));
        } catch (IOException ignored) {
            // Operational cleanup can remove a stale upload later.
        }
    }

    private boolean isStableCsv(Path path, Instant now) {
        try {
            return Files.isRegularFile(path)
                    && GuestListNames.isCsv(path.getFileName().toString())
                    && !Files.getLastModifiedTime(path)
                            .toInstant()
                            .plus(properties.getStableAge())
                            .isAfter(now);
        } catch (IOException ex) {
            return false;
        }
    }

    public boolean exists(String reference) {
        return Files.exists(Path.of(reference));
    }

    public InputStream open(String reference) throws IOException {
        return Files.newInputStream(Path.of(reference));
    }

    public long size(String reference) throws IOException {
        return Files.size(Path.of(reference));
    }

    public String checksum(String reference) throws IOException {
        return GuestListNames.sha256(open(reference));
    }

    public String writeErrorReport(
            UUID concertId, UUID batchLogId, boolean failed, byte[] content) throws IOException {
        Path directory =
                safeConcertDirectory(failed ? errorRoot() : archivePartialRoot(), concertId);
        Files.createDirectories(directory);
        return Files.write(directory.resolve(batchLogId + "-errors.csv"), content).toString();
    }

    private String moveToFinalDirectory(String source, Path destinationRoot, UUID concertId)
            throws IOException {
        Path safeSource = requireUnder(processingRoot(), Path.of(source));
        Path destinationDirectory = safeConcertDirectory(destinationRoot, concertId);
        Files.createDirectories(destinationDirectory);
        return atomicMove(
                        safeSource,
                        destinationDirectory.resolve(safeSource.getFileName().toString()))
                .toString();
    }

    private Path atomicMove(Path source, Path target) throws IOException {
        try {
            return Files.move(source, target, StandardCopyOption.ATOMIC_MOVE);
        } catch (AtomicMoveNotSupportedException ex) {
            return Files.move(source, target);
        }
    }

    private Path safeConcertDirectory(Path parent, UUID concertId) {
        return requireUnder(parent, parent.resolve(concertId.toString()));
    }

    private Path requireUnder(Path parent, Path path) {
        Path normalizedParent = parent.toAbsolutePath().normalize();
        Path normalizedPath = path.toAbsolutePath().normalize();
        if (!normalizedPath.startsWith(normalizedParent)) {
            throw new IllegalArgumentException("Path escapes guest-list storage");
        }
        return normalizedPath;
    }

    private Path incomingRoot() {
        return root.resolve("incoming");
    }

    private Path processingRoot() {
        return root.resolve("processing");
    }

    private Path archiveSuccessRoot() {
        return root.resolve("archive").resolve("success");
    }

    private Path archivePartialRoot() {
        return root.resolve("archive").resolve("partial");
    }

    private Path errorRoot() {
        return root.resolve("error");
    }
}
