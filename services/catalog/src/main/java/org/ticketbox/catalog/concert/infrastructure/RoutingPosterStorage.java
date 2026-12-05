package org.ticketbox.catalog.concert.infrastructure;

import java.util.UUID;
import org.springframework.context.annotation.Primary;
import org.springframework.stereotype.Component;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.concert.application.port.PosterStorage;

/** Uses Cloudinary when it is configured and Catalog's built-in storage otherwise. */
@Primary
@Component
class RoutingPosterStorage implements PosterStorage {
    private final CloudinaryPosterStorage cloudinary;
    private final DatabasePosterStorage database;

    RoutingPosterStorage(CloudinaryPosterStorage cloudinary, DatabasePosterStorage database) {
        this.cloudinary = cloudinary;
        this.database = database;
    }

    @Override
    public StoredPoster upload(UUID concertId, Upload file) {
        return cloudinary.isConfigured() ? cloudinary.upload(concertId, file) : database.store(file);
    }

    @Override
    public StoredPoster uploadEventPoster(UUID eventId, Upload file) {
        return cloudinary.isConfigured() ? cloudinary.uploadEventPoster(eventId, file) : database.store(file);
    }

    @Override
    public StoredPoster copyEventPoster(UUID eventId, StoredPoster source) {
        return DatabasePosterStorage.owns(source.publicId())
                ? database.copy(source) : cloudinary.copyEventPoster(eventId, source);
    }

    @Override
    public void deleteBestEffort(String publicId) {
        if (DatabasePosterStorage.owns(publicId)) {
            database.deleteBestEffort(publicId);
        } else {
            cloudinary.deleteBestEffort(publicId);
        }
    }
}
