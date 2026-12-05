package org.ticketbox.ticketing.order.web;

import lombok.RequiredArgsConstructor;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import org.ticketbox.ticketing.order.application.OrderExportService;
import org.ticketbox.ticketing.order.application.OrderService;
import org.ticketbox.ticketing.order.application.OrderTicketResendService;
import org.ticketbox.ticketing.order.application.OrderTimelineService;
import org.ticketbox.ticketing.order.application.OrderTimelineService.Entry;
import org.ticketbox.ticketing.order.application.dto.OrderResponse;
import org.ticketbox.ticketing.web.ApiResponse;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/**
 * Admin / Organizer order management. Routes are protected by SecurityConfig: /api/admin/** → ADMIN
 * | ORGANIZER
 */
@RestController
@RequestMapping("/api/admin/orders")
@RequiredArgsConstructor
public class AdminOrderController {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final OrderService orderService;
    private final OrderTimelineService timeline;
    private final OrderExportService exports;
    private final OrderTicketResendService resends;

    public record ResendTicketsRequest(String reason) {}

    public record ResendTicketsResponse(OffsetDateTime requestedAt) {}

    /**
     * GET /api/admin/orders?concertId=...&status=PAID&buyerId=...&provider=MOMO&from=2026-11-01&to=2026-11-30&q=DH-12
     * Newest first (at most 500). With {@code page} (zero-based, plus {@code size}, at most 100) it returns a page object
     * instead of the list. {@code from} and {@code to} are inclusive dates in Asia/Ho_Chi_Minh; {@code q}
     * is a reference code prefix.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<?>> listOrders(
            @RequestParam(required = false) UUID concertId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID buyerId,
            @RequestParam(required = false) String provider,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false, defaultValue = "20") int size) {
        OffsetDateTime start = from == null ? null : from.atStartOfDay(ZONE).toOffsetDateTime();
        OffsetDateTime end = to == null ? null : to.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime();
        if (page != null) {
            return ResponseEntity.ok(ApiResponse.success(orderService.listAdminOrdersPage(null, concertId, status, buyerId,
                    provider, start, end, q, page, size)));
        }
        List<OrderResponse> orders = orderService.listAdminOrders(null, concertId, status, buyerId, provider, start, end, q);
        return ResponseEntity.ok(ApiResponse.success(orders));
    }

    /**
     * GET /api/admin/orders/export Same filters as the list, as CSV (newest first, at most 10,000 rows). When more
     * orders match, the newest 10,000 are sent and {@code X-Export-Truncated: true} is set.
     */
    @GetMapping("/export")
    public ResponseEntity<StreamingResponseBody> export(
            @RequestParam(required = false) UUID concertId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) UUID buyerId,
            @RequestParam(required = false) String provider,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q) {
        OffsetDateTime start = from == null ? null : from.atStartOfDay(ZONE).toOffsetDateTime();
        OffsetDateTime end = to == null ? null : to.plusDays(1).atStartOfDay(ZONE).toOffsetDateTime();
        var export = exports.prepare(null, concertId, status, buyerId, provider, start, end, q);
        String filename = "orders-" + LocalDate.now(ZONE).format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)
                + ".csv";
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + filename)
                .header("X-Export-Truncated", String.valueOf(export.truncated()))
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .body(export::write);
    }

    /**
     * POST /api/admin/orders/{id}/ticket-email Sends the order's tickets email again; body {@code {"reason": "..."}}
     * (required, at most 500 characters). 202 with the request time.
     */
    @PostMapping("/{id}/ticket-email")
    public ResponseEntity<ApiResponse<ResendTicketsResponse>> resendTickets(@PathVariable UUID id,
            @RequestBody(required = false) ResendTicketsRequest body, Authentication authentication) {
        OffsetDateTime at = resends.resend(id, UUID.fromString(authentication.getName()),
                body == null ? null : body.reason());
        return ResponseEntity.status(HttpStatus.ACCEPTED).cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(new ResendTicketsResponse(at)));
    }

    /** GET /api/admin/orders/{id} Get full detail of any order regardless of owner. */
    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OrderResponse>> getOrder(@PathVariable UUID id) {
        OrderResponse order = orderService.getAdminOrderDetail(id);
        return ResponseEntity.ok(ApiResponse.success(order));
    }

    /** GET /api/admin/orders/{id}/timeline Chronological events of the order, oldest first. */
    @GetMapping("/{id}/timeline")
    public ResponseEntity<ApiResponse<List<Entry>>> timeline(@PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(timeline.timeline(id)));
    }
}
