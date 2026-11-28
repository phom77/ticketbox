package org.ticketbox.catalog.concert.web;

import java.time.Duration;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.catalog.concert.application.PosterImageService;

/** Public poster images kept in Catalog; each URL names one immutable image. */
@RestController
public class PosterImageController {
    private static final CacheControl IMMUTABLE = CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable();
    private final PosterImageService images;

    public PosterImageController(PosterImageService images) {
        this.images = images;
    }

    @GetMapping("/api/v2/events/posters/{id}")
    public ResponseEntity<byte[]> poster(@PathVariable UUID id) {
        var image = images.get(id);
        return ResponseEntity.ok()
                .cacheControl(IMMUTABLE)
                .header("X-Content-Type-Options", "nosniff")
                .contentType(MediaType.parseMediaType(image.contentType()))
                .body(image.content());
    }
}
