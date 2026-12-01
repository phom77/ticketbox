package org.ticketbox.catalog.performance.web;

import java.util.UUID;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.catalog.performance.application.PerformanceAvailability;

/** Internal receiver of ticketing.performance-availability.v1; protected by the service token. */
@RestController
class PerformanceAvailabilityController {
    private final PerformanceAvailability availability;

    PerformanceAvailabilityController(PerformanceAvailability availability) {
        this.availability = availability;
    }

    @PutMapping("/internal/split/v1/performances/{id}/availability")
    Applied apply(@PathVariable UUID id, @RequestBody Signal signal) {
        if (!id.equals(signal.performanceId())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        return new Applied(availability.apply(id, signal.version(), signal.soldOut()));
    }

    record Signal(UUID performanceId, long version, boolean soldOut) {}

    record Applied(long version) {}
}
