package org.ticketbox.catalog.performance.application;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.concert.application.port.PosterStorage;
import org.ticketbox.catalog.performance.application.PerformanceViews.Event;
import org.ticketbox.catalog.performance.domain.EventContent;

/**
 * Copies a native event into a new draft: its live content (never a pending proposed revision), classification and
 * poster, and optionally its non-cancelled performances as drafts. Nothing is published, so Ticketing and Check-in
 * learn nothing. The poster is stored again, so deleting either event never removes the other's file; artist
 * biography text is part of the content and generated PDFs stay with the event whose jobs created them.
 */
@Service
public class EventDuplication {
    private final PerformanceStore store;
    private final EventContentStore contents;
    private final PerformanceScheduling scheduling;
    private final PosterStorage posters;
    private final PosterCleanup cleanup;

    public EventDuplication(PerformanceStore store, EventContentStore contents, PerformanceScheduling scheduling,
                            PosterStorage posters) {
        this.store = store;
        this.contents = contents;
        this.scheduling = scheduling;
        this.posters = posters;
        this.cleanup = new PosterCleanup(posters);
    }

    public record Request(String title, OffsetDateTime firstStartsAt, boolean includePerformances) {}

    @Transactional
    public Event duplicate(UUID owner, UUID actor, UUID sourceId, Request request) {
        if (request == null) throw invalid("error.invalid-request");
        if (store.lockNativeEventVersion(sourceId, owner).isEmpty()) {
            if (contents.lockEvent(sourceId).filter(row -> !row.nativeEvent() && owner.equals(row.organizationId())).isPresent()) {
                throw new AppException(ErrorCode.INVALID_REQUEST, "error.event.duplicate-legacy");
            }
            throw new AppException(ErrorCode.RESOURCE_NOT_FOUND, "error.performance.not-found");
        }
        if (request.includePerformances()
                && (request.firstStartsAt() == null || !request.firstStartsAt().isAfter(OffsetDateTime.now()))) {
            throw invalid("error.event.duplicate-first-start");
        }
        var live = contents.live(sourceId).orElseThrow(() ->
                new AppException(ErrorCode.RESOURCE_NOT_FOUND, "error.performance.not-found"));
        var source = live.content();
        var content = EventContent.authored(request.title(), source.description(), source.translations(),
                source.artistBio(), source.ageRating(), source.refundPolicy(), source.classification());
        UUID id = UUID.randomUUID();
        store.createEvent(id, owner, content.title(), content.description());
        store.writeClassification(id, content.classification());
        contents.write(id, content);
        if (live.poster().url() != null && live.poster().publicId() != null) {
            var copied = posters.copyEventPoster(id, new PosterStorage.StoredPoster(
                    live.poster().url(), live.poster().publicId()));
            cleanup.deleteOnRollback(copied.publicId());
            contents.writePoster(id, new EventContentStore.Poster(copied.secureUrl(), copied.publicId()));
        }
        int copiedDates = 0;
        if (request.includePerformances()) {
            copiedDates = scheduling.copyPerformances(owner, sourceId, id, request.firstStartsAt(),
                    contents.performanceIds(sourceId)).size();
        }
        contents.audit(actor, owner, "EVENT_DUPLICATED", id, "from " + sourceId + ", " + copiedDates + " dates");
        return store.event(id, owner).orElseThrow();
    }

    private static AppException invalid(String key) {
        return new AppException(ErrorCode.INVALID_REQUEST, key);
    }
}
