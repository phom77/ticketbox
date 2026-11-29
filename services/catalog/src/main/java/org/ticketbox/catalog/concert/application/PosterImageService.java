package org.ticketbox.catalog.concert.application;

import java.util.UUID;
import org.springframework.stereotype.Service;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.concert.application.port.PosterImageStore;
import org.ticketbox.catalog.concert.application.port.PosterImageStore.PosterImage;

/** Reads a poster image kept in Catalog so it can be served publicly. */
@Service
public class PosterImageService {
    private final PosterImageStore images;

    public PosterImageService(PosterImageStore images) {
        this.images = images;
    }

    public PosterImage get(UUID id) {
        return images.find(id)
                .orElseThrow(() -> new AppException(ErrorCode.RESOURCE_NOT_FOUND, "error.poster.not-found"));
    }
}
