package org.ticketbox.catalog.concert.application.port;

import org.ticketbox.catalog.application.port.Upload;

import java.util.UUID;

public interface PosterStorage {

    StoredPoster upload(UUID concertId, Upload file);

    /** Uploads an event poster named `event-<eventId>-<uuid>`. */
    StoredPoster uploadEventPoster(UUID eventId, Upload file);

    /** Stores an independent copy of an existing event poster for another event; deleting either keeps the other. */
    StoredPoster copyEventPoster(UUID eventId, StoredPoster source);

    void deleteBestEffort(String publicId);

    record StoredPoster(String secureUrl, String publicId) {}
}
