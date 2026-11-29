package org.ticketbox.catalog.concert.application.port;

import java.util.Optional;
import java.util.UUID;

/** Keeps poster bytes inside Catalog when no external image host is configured. */
public interface PosterImageStore {

    void save(UUID id, String contentType, byte[] content);

    Optional<PosterImage> find(UUID id);

    void delete(UUID id);

    record PosterImage(String contentType, byte[] content) {}
}
