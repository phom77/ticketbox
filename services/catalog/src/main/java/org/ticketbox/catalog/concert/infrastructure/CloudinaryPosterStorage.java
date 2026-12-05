package org.ticketbox.catalog.concert.infrastructure;

import com.cloudinary.Cloudinary;
import com.cloudinary.utils.ObjectUtils;

import lombok.extern.slf4j.Slf4j;

import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.concert.application.port.PosterStorage;
import org.ticketbox.catalog.config.CloudinaryProperties;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
public class CloudinaryPosterStorage implements PosterStorage {

    private final Cloudinary cloudinary;
    private final CloudinaryProperties properties;

    public CloudinaryPosterStorage(Cloudinary cloudinary, CloudinaryProperties properties) {
        this.cloudinary = cloudinary;
        this.properties = properties;
    }

    @Override
    public StoredPoster upload(UUID concertId, Upload file) {
        return store(concertId.toString(), file);
    }

    @Override
    public StoredPoster uploadEventPoster(UUID eventId, Upload file) {
        return store("event-" + eventId, file);
    }

    @Override
    public StoredPoster copyEventPoster(UUID eventId, StoredPoster source) {
        ensureConfigured();
        // Cloudinary fetches its own delivery URL, so the copy is a separate asset with its own public id.
        return upload("event-" + eventId, source.secureUrl());
    }

    private StoredPoster store(String name, Upload file) {
        ensureConfigured();
        return upload(name, validateAndRead(file));
    }

    private StoredPoster upload(String name, Object bytes) {
        try {
            Map<?, ?> result =
                    cloudinary
                            .uploader()
                            .upload(
                                    bytes,
                                    ObjectUtils.asMap(
                                            "folder",
                                            properties.folder(),
                                            "public_id",
                                            name + "-" + UUID.randomUUID(),
                                            "resource_type",
                                            "image"));
            Object secureUrlValue = result.get("secure_url");
            Object publicIdValue = result.get("public_id");
            if (!(secureUrlValue instanceof String secureUrl)
                    || !StringUtils.hasText(secureUrl)
                    || !(publicIdValue instanceof String publicId)
                    || !StringUtils.hasText(publicId)) {
                throw new AppException(
                        ErrorCode.IMAGE_STORAGE_UNAVAILABLE,
                        "error.poster.invalid-upload-response");
            }
            return new StoredPoster(secureUrl, publicId);
        } catch (AppException exception) {
            throw exception;
        } catch (IOException | RuntimeException exception) {
            log.error("Cloudinary poster upload failed for {}", name, exception);
            throw new AppException(
                    ErrorCode.IMAGE_STORAGE_UNAVAILABLE, "error.poster.upload-failed");
        }
    }

    @Override
    public void deleteBestEffort(String publicId) {
        if (!StringUtils.hasText(publicId) || !isConfigured()) return;
        try {
            cloudinary
                    .uploader()
                    .destroy(
                            publicId,
                            ObjectUtils.asMap("resource_type", "image", "invalidate", true));
        } catch (IOException | RuntimeException exception) {
            log.warn("Could not delete Cloudinary asset {}", publicId, exception);
        }
    }

    private byte[] validateAndRead(Upload file) {
        return PosterUploads.validateAndRead(file, properties.maxFileSize().toBytes());
    }

    private void ensureConfigured() {
        if (!isConfigured()) {
            throw new AppException(
                    ErrorCode.IMAGE_STORAGE_UNAVAILABLE, "error.poster.storage-not-configured");
        }
    }

    boolean isConfigured() {
        return StringUtils.hasText(properties.cloudName())
                && StringUtils.hasText(properties.apiKey())
                && StringUtils.hasText(properties.apiSecret());
    }
}
