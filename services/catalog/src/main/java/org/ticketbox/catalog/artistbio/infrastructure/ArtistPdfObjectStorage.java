package org.ticketbox.catalog.artistbio.infrastructure;

import jakarta.annotation.PreDestroy;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.stereotype.Component;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.artistbio.application.port.StoredArtistPdf;
import org.ticketbox.catalog.config.AiProperties;
import org.ticketbox.catalog.config.S3StorageProperties;

import software.amazon.awssdk.core.exception.SdkException;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;

import java.util.UUID;

/** Keeps artist PDFs in S3-compatible object storage. References are object keys. */
@Component
@ConditionalOnProperty(prefix = "ticketbox.storage", name = "type", havingValue = "s3")
@EnableConfigurationProperties(S3StorageProperties.class)
public class ArtistPdfObjectStorage
        implements org.ticketbox.catalog.artistbio.application.port.ArtistDocuments {

    private static final String PREFIX = "artist-bio/";

    private final AiProperties properties;
    private final String bucket;
    private final S3Client s3;

    @Autowired
    public ArtistPdfObjectStorage(AiProperties properties, S3StorageProperties storage) {
        this(properties, storage.bucket(), S3Clients.builder(storage).build());
    }

    ArtistPdfObjectStorage(AiProperties properties, String bucket, S3Client s3) {
        this.properties = properties;
        this.bucket = bucket;
        this.s3 = s3;
    }

    @PreDestroy
    void close() {
        s3.close();
    }

    public StoredArtistPdf store(UUID concertId, Upload file) {
        return store(PREFIX + concertId, file);
    }

    public StoredArtistPdf storeForEvent(UUID eventId, Upload file) {
        return store(PREFIX + "events/" + eventId, file);
    }

    private StoredArtistPdf store(String directory, Upload file) {
        ArtistPdfUploads.Pdf pdf =
                ArtistPdfUploads.read(file, properties.getMaxFileSize().toBytes());
        String key = directory + "/" + UUID.randomUUID() + ".pdf";
        try {
            s3.putObject(
                    request ->
                            request.bucket(bucket).key(key).contentType("application/pdf"),
                    RequestBody.fromBytes(pdf.content()));
        } catch (SdkException ex) {
            throw ArtistPdfUploads.saveFailed();
        }
        return new StoredArtistPdf(key, pdf.originalFileName(), pdf.checksum());
    }

    public boolean exists(String reference) {
        String key = requireKey(reference);
        try {
            s3.headObject(request -> request.bucket(bucket).key(key));
            return true;
        } catch (NoSuchKeyException ex) {
            return false;
        } catch (SdkException ex) {
            throw ArtistPdfUploads.readFailed();
        }
    }

    public byte[] read(String reference) {
        String key = requireKey(reference);
        try {
            return s3.getObjectAsBytes(request -> request.bucket(bucket).key(key)).asByteArray();
        } catch (SdkException ex) {
            throw ArtistPdfUploads.readFailed();
        }
    }

    public void deleteQuietly(String reference) {
        if (reference == null || !reference.startsWith(PREFIX)) {
            return;
        }
        try {
            s3.deleteObject(request -> request.bucket(bucket).key(reference));
        } catch (SdkException ignored) {
            // Retained objects can be cleaned operationally.
        }
    }

    private String requireKey(String reference) {
        if (reference == null || !reference.startsWith(PREFIX)) {
            throw ArtistPdfUploads.invalidPath();
        }
        return reference;
    }
}
