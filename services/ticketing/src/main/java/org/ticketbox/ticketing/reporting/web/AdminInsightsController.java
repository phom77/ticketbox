package org.ticketbox.ticketing.reporting.web;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.ticketing.reporting.application.InsightsService;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.OrganizationStats;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.PaymentHealth;
import org.ticketbox.ticketing.reporting.application.dto.InsightsResponses.SellThrough;
import org.ticketbox.ticketing.web.ApiResponse;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Dashboard metrics for platform admins. */
@RestController
public class AdminInsightsController {
    private final InsightsService insights;

    public AdminInsightsController(InsightsService insights) {
        this.insights = insights;
    }

    /** At most 100 performance ids; performances unknown to Ticketing are omitted. */
    @GetMapping("/api/admin/insights/sell-through")
    public ResponseEntity<ApiResponse<List<SellThrough>>> sellThrough(
            @RequestParam(required = false) List<UUID> performanceIds) {
        return ok(insights.sellThrough(performanceIds, OffsetDateTime.now()));
    }

    @GetMapping("/api/admin/insights/payment-health")
    public ResponseEntity<ApiResponse<PaymentHealth>> paymentHealth(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return ok(insights.paymentHealth(from, to));
    }

    /** Live events now plus orders and net sales over the last 30 days, per organization with activity. */
    @GetMapping("/api/admin/organizations/stats")
    public ResponseEntity<ApiResponse<List<OrganizationStats>>> organizationStats() {
        return ok(insights.organizationStats(OffsetDateTime.now()));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
    }
}
