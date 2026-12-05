package org.ticketbox.catalog.concert.infrastructure;

import java.util.UUID;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.concert.application.port.PosterImageStore;
import org.ticketbox.catalog.concert.application.port.PosterStorage;
import org.ticketbox.catalog.config.PosterProperties;

/** Stores poster bytes in Catalog's own database and serves them from an immutable public URL. */
@Slf4j
@Component
class DatabasePosterStorage {
    static final String ID_PREFIX = "db:";
    static final String URL_PREFIX = "/api/v2/events/posters/";

    private final PosterImageStore images;
    private final long maxBytes;

    DatabasePosterStorage(PosterImageStore images, PosterProperties properties) {
        this.images = images;
        this.maxBytes = properties.maxFileSize().toBytes();
    }

    PosterStorage.StoredPoster store(Upload file) {
        byte[] bytes = PosterUploads.validateAndRead(file, maxBytes);
        UUID id = UUID.randomUUID();
        images.save(id, file.getContentType(), bytes);
        return new PosterStorage.StoredPoster(URL_PREFIX + id, ID_PREFIX + id);
    }

    PosterStorage.StoredPoster copy(PosterStorage.StoredPoster source) {
        UUID from = UUID.fromString(source.publicId().substring(ID_PREFIX.length()));
        var image = images.find(from).orElseThrow(() -> new AppException(
                ErrorCode.IMAGE_STORAGE_UNAVAILABLE, "error.poster.upload-failed"));
        UUID id = UUID.randomUUID();
        images.save(id, image.contentType(), image.content());
        return new PosterStorage.StoredPoster(URL_PREFIX + id, ID_PREFIX + id);
    }

    static boolean owns(String publicId) {
        return publicId != null && publicId.startsWith(ID_PREFIX);
    }

    void deleteBestEffort(String publicId) {
        try {
            images.delete(UUID.fromString(publicId.substring(ID_PREFIX.length())));
        } catch (RuntimeException exception) {
            log.warn("Could not delete stored poster {}", publicId, exception);
        }
    }
}
