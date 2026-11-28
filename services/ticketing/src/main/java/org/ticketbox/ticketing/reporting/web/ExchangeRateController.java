package org.ticketbox.ticketing.reporting.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.ticketing.reporting.application.ExchangeRateService;
import org.ticketbox.ticketing.reporting.application.port.ExchangeRateStore.Rate;
import org.ticketbox.ticketing.web.ApiResponse;
import org.ticketbox.ticketing.web.security.OrganizerPermission;
import org.ticketbox.ticketing.web.security.OrganizerPermission.Grant;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** The USD display rate: read by organizers for reports, set by platform administrators. */
@RestController
public class ExchangeRateController {
    private final ExchangeRateService rates;

    public ExchangeRateController(ExchangeRateService rates) {
        this.rates = rates;
    }

    public record RateResponse(BigDecimal vndPerUsd, LocalDate effectiveFrom) {
        static RateResponse of(Rate rate) {
            return rate == null ? null : new RateResponse(rate.vndPerUsd(), rate.effectiveFrom());
        }
    }

    public record RateEntry(UUID id, BigDecimal vndPerUsd, LocalDate effectiveFrom, OffsetDateTime createdAt) {}

    public record History(RateResponse current, List<RateEntry> history) {}

    public record SetRate(BigDecimal vndPerUsd, LocalDate effectiveFrom) {}

    /** The rate in force today; the body's data is null when none has been set. */
    @GetMapping("/api/organizer/exchange-rate/usd")
    @OrganizerPermission({Grant.EVENTS, Grant.FINANCE})
    public ResponseEntity<ApiResponse<RateResponse>> organizerRate() {
        return ok(RateResponse.of(rates.current()));
    }

    @GetMapping("/api/admin/exchange-rates/usd")
    public ResponseEntity<ApiResponse<History>> history() {
        return ok(new History(RateResponse.of(rates.current()), rates.history().stream()
                .map(r -> new RateEntry(r.id(), r.vndPerUsd(), r.effectiveFrom(), r.createdAt())).toList()));
    }

    @PostMapping("/api/admin/exchange-rates/usd")
    public ResponseEntity<ApiResponse<History>> set(Authentication authentication, @RequestBody(required = false) SetRate request) {
        // A missing body is the same invalid request as a missing field, not a server error.
        var body = request == null ? new SetRate(null, null) : request;
        rates.set(body.vndPerUsd(), body.effectiveFrom(), UUID.fromString(authentication.getName()));
        return history();
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
    }
}
