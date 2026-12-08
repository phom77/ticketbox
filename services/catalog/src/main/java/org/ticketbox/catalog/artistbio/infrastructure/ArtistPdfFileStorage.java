package org.ticketbox.catalog.artistbio.infrastructure;

import jakarta.annotation.PostConstruct;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.artistbio.application.port.StoredArtistPdf;
import org.ticketbox.catalog.config.AiProperties;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

/** Keeps artist PDFs on local disk. References are absolute paths under the storage root. */
@Component
@ConditionalOnProperty(
        prefix = "ticketbox.storage",
        name = "type",
        havingValue = "disk",
        matchIfMissing = true)
public class ArtistPdfFileStorage
        implements org.ticketbox.catalog.artistbio.application.port.ArtistDocuments {

    private final AiProperties properties;
    private Path root;

    public ArtistPdfFileStorage(AiProperties properties) {
        this.properties = properties;
    }

    @PostConstruct
    void initialize() throws IOException {
        root = Path.of(properties.getStorageRoot()).toAbsolutePath().normalize();
        Files.createDirectories(root);
    }

    public StoredArtistPdf store(UUID concertId, Upload file) {
        return store(root.resolve(concertId.toString()), file);
    }

    public StoredArtistPdf storeForEvent(UUID eventId, Upload file) {
        return store(root.resolve("events").resolve(eventId.toString()), file);
    }

    private StoredArtistPdf store(Path target, Upload file) {
        ArtistPdfUploads.Pdf pdf =
                ArtistPdfUploads.read(file, properties.getMaxFileSize().toBytes());
        Path stored = requireUnderRoot(target).resolve(UUID.randomUUID() + ".pdf");
        try {
            Files.createDirectories(stored.getParent());
            Files.write(stored, pdf.content());
        } catch (IOException ex) {
            deleteQuietly(stored.toString());
            throw ArtistPdfUploads.saveFailed();
        }
        return new StoredArtistPdf(stored.toString(), pdf.originalFileName(), pdf.checksum());
    }

    public boolean exists(String reference) {
        return Files.isRegularFile(requireUnderRoot(Path.of(reference)));
    }

    public byte[] read(String reference) {
        try {
            return Files.readAllBytes(requireUnderRoot(Path.of(reference)));
        } catch (IOException ex) {
            throw ArtistPdfUploads.readFailed();
        }
    }

    public void deleteQuietly(String reference) {
        if (reference == null) {
            return;
        }
        try {
            Files.deleteIfExists(requireUnderRoot(Path.of(reference)));
        } catch (IOException | AppException ignored) {
            // Retained files can be cleaned operationally.
        }
    }

    private Path requireUnderRoot(Path path) {
        Path normalized = path.toAbsolutePath().normalize();
        if (!normalized.startsWith(root)) {
            throw ArtistPdfUploads.invalidPath();
        }
        return normalized;
    }
}
