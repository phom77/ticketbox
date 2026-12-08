package org.ticketbox.checkin.guestlist.infrastructure.batch;

import jakarta.annotation.PreDestroy;

import lombok.extern.slf4j.Slf4j;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;
import org.ticketbox.checkin.application.port.Upload;
import org.ticketbox.checkin.config.GuestListImportProperties;
import org.ticketbox.checkin.config.S3StorageProperties;

import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.S3Exception;
import software.amazon.awssdk.services.s3.model.S3Object;

import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Keeps guest-list files in S3-compatible object storage. References are object keys laid out like
 * the disk directories, so {@code guest-list/incoming/<concertId>/<file>.csv} is picked up by the
 * scheduled import.
 */
@Slf4j
@Component
@ConditionalOnProperty(prefix = "ticketbox.storage", name = "type", havingValue = "s3")
@EnableConfigurationProperties(S3StorageProperties.class)
public class GuestListObjectStorage
        implements org.ticketbox.checkin.guestlist.application.port.GuestListFiles {

    private static final String PREFIX = "guest-list/";
    private static final String INCOMING = PREFIX + "incoming/";
    private static final String PROCESSING = PREFIX + "processing/";
    private static final String ARCHIVE_SUCCESS = PREFIX + "archive/success/";
    private static final String ARCHIVE_PARTIAL = PREFIX + "archive/partial/";
    private static final String ERROR = PREFIX + "error/";
    private static final String CLAIMS = PREFIX + "claims/";
    private static final Duration ABANDONED_CLAIM_AGE = Duration.ofMinutes(10);

    private final GuestListImportProperties properties;
    private final String bucket;
    private final S3Client s3;

    @Autowired
    public GuestListObjectStorage(
            GuestListImportProperties properties, S3StorageProperties storage) {
        this(properties, storage.bucket(), S3Clients.builder(storage).build());
    }

    GuestListObjectStorage(GuestListImportProperties properties, String bucket, S3Client s3) {
        this.properties = properties;
        this.bucket = bucket;
        this.s3 = s3;
    }

    @PreDestroy
    void close() {
        s3.close();
    }

    public String storeUpload(UUID concertId, Upload file) throws IOException {
        return put(PROCESSING + concertId + "/" + UUID.randomUUID() + ".csv", file);
    }

    public String storeScheduledUpload(UUID concertId, Upload file) throws IOException {
        String safeName = GuestListNames.sanitize(file.getOriginalFilename());
        return put(INCOMING + concertId + "/" + UUID.randomUUID() + "-" + safeName, file);
    }

    public List<IncomingFile> stableIncomingFiles(Instant now) throws IOException {
        return call(
                () -> {
                    List<IncomingFile> incoming = new ArrayList<>();
                    s3.listObjectsV2Paginator(request -> request.bucket(bucket).prefix(INCOMING))
                            .contents()
                            .forEach(object -> collectStableFile(object, now, incoming));
                    return incoming;
                });
    }

    private void collectStableFile(S3Object object, Instant now, List<IncomingFile> incoming) {
        String[] parts = object.key().substring(INCOMING.length()).split("/");
        if (parts.length != 2
                || !GuestListNames.isCsv(parts[1])
                || object.lastModified().plus(properties.getStableAge()).isAfter(now)) {
            return;
        }
        try {
            incoming.add(new IncomingFile(UUID.fromString(parts[0]), object.key(), parts[1]));
        } catch (IllegalArgumentException ex) {
            log.warn("Ignoring guest-list object with invalid concert id: {}", object.key());
        }
    }

    /**
     * A move is a copy and a delete here, so two replicas could both claim the same file. The
     * conditional write of a marker object lets only one of them move it.
     */
    public String claimScheduledFile(UUID concertId, String source) throws IOException {
        requirePrefix(source, INCOMING);
        String fileName = fileName(source);
        String marker = CLAIMS + concertId + "/" + fileName;
        acquire(marker);
        try {
            return move(
                    source,
                    PROCESSING
                            + concertId
                            + "/"
                            + UUID.randomUUID()
                            + "-"
                            + GuestListNames.sanitize(fileName));
        } finally {
            deleteQuietly(marker);
        }
    }

    private void acquire(String marker) throws IOException {
        try {
            s3.putObject(
                    request -> request.bucket(bucket).key(marker).ifNoneMatch("*"),
                    RequestBody.empty());
        } catch (S3Exception ex) {
            if (ex.statusCode() == 412) {
                releaseIfAbandoned(marker);
            }
            throw new IOException("Could not claim guest-list object " + marker, ex);
        } catch (SdkException ex) {
            throw new IOException("Could not claim guest-list object " + marker, ex);
        }
    }

    /** A replica that stopped mid-claim leaves its marker; the next scan can then claim again. */
    private void releaseIfAbandoned(String marker) {
        try {
            Instant created =
                    s3.headObject(request -> request.bucket(bucket).key(marker)).lastModified();
            if (created.plus(ABANDONED_CLAIM_AGE).isBefore(Instant.now())) {
                deleteQuietly(marker);
            }
        } catch (SdkException ignored) {
            // The owner released it in the meantime.
        }
    }

    public String archive(String source, UUID concertId, boolean partial) throws IOException {
        return moveToFinalPrefix(
                source, partial ? ARCHIVE_PARTIAL : ARCHIVE_SUCCESS, concertId);
    }

    public String quarantine(String source, UUID concertId) throws IOException {
        return moveToFinalPrefix(source, ERROR, concertId);
    }

    public void deleteQuietly(String reference) {
        try {
            s3.deleteObject(request -> request.bucket(bucket).key(reference));
        } catch (SdkException ignored) {
            // Operational cleanup can remove a stale upload later.
        }
    }

    public boolean exists(String reference) throws IOException {
        return call(
                () -> {
                    try {
                        s3.headObject(request -> request.bucket(bucket).key(reference));
                        return true;
                    } catch (NoSuchKeyException ex) {
                        return false;
                    }
                });
    }

    public InputStream open(String reference) throws IOException {
        return call(() -> s3.getObject(request -> request.bucket(bucket).key(reference)));
    }

    public long size(String reference) throws IOException {
        return call(
                () ->
                        s3.headObject(request -> request.bucket(bucket).key(reference))
                                .contentLength());
    }

    public String checksum(String reference) throws IOException {
        return GuestListNames.sha256(open(reference));
    }

    public String writeErrorReport(
            UUID concertId, UUID batchLogId, boolean failed, byte[] content) throws IOException {
        String key =
                (failed ? ERROR : ARCHIVE_PARTIAL) + concertId + "/" + batchLogId + "-errors.csv";
        return put(key, RequestBody.fromBytes(content));
    }

    private String put(String key, Upload file) throws IOException {
        try (InputStream input = file.getInputStream()) {
            return put(key, RequestBody.fromBytes(input.readAllBytes()));
        }
    }

    private String put(String key, RequestBody body) throws IOException {
        return call(
                () -> {
                    s3.putObject(
                            request -> request.bucket(bucket).key(key).contentType("text/csv"),
                            body);
                    return key;
                });
    }

    private String moveToFinalPrefix(String source, String prefix, UUID concertId)
            throws IOException {
        requirePrefix(source, PROCESSING);
        return move(source, prefix + concertId + "/" + fileName(source));
    }

    private String move(String source, String target) throws IOException {
        return call(
                () -> {
                    s3.copyObject(
                            request ->
                                    request.sourceBucket(bucket)
                                            .sourceKey(source)
                                            .destinationBucket(bucket)
                                            .destinationKey(target));
                    s3.deleteObject(request -> request.bucket(bucket).key(source));
                    return target;
                });
    }

    /** The port reports storage failures as I/O errors, like the disk adapter. */
    private <T> T call(Supplier<T> operation) throws IOException {
        try {
            return operation.get();
        } catch (SdkException ex) {
            throw new IOException("Guest-list object storage request failed", ex);
        }
    }

    private void requirePrefix(String key, String prefix) {
        if (!key.startsWith(prefix)) {
            throw new IllegalArgumentException("Key escapes guest-list storage");
        }
    }

    private String fileName(String key) {
        return key.substring(key.lastIndexOf('/') + 1);
    }
}
