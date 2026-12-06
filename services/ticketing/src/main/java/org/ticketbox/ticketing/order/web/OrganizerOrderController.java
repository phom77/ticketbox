package org.ticketbox.ticketing.order.web;

import lombok.RequiredArgsConstructor;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;
import org.ticketbox.ticketing.order.application.OrderExportService;
import org.ticketbox.ticketing.order.application.OrderService;
import org.ticketbox.ticketing.order.application.dto.OrderResponse;
import org.ticketbox.ticketing.web.ApiResponse;
import org.ticketbox.ticketing.web.security.OrganizationAccess;
import org.ticketbox.ticketing.web.security.OrganizerPermission;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

@RestController
@OrganizerPermission(OrganizerPermission.Grant.FINANCE)
@RequestMapping("/api/organizer/manage/orders")
@RequiredArgsConstructor
public class OrganizerOrderController {

    private final OrderService orderService;
    private final OrderExportService exports;

    /**
     * Without {@code page} and filters this is the legacy list. {@code from} and {@code to} are inclusive dates in the
     * organization's reporting zone and {@code q} is a reference code prefix; any of them switches to the filtered
     * list (newest first, at most 500). With {@code page} (zero-based, {@code size} at most 100) it returns a page
     * object like the admin list.
     */
    @GetMapping
    public ResponseEntity<ApiResponse<?>> listOrders(
            @RequestParam(required = false) UUID concertId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false, defaultValue = "20") int size,
            @RequestAttribute(OrganizationAccess.ORGANIZATION) UUID organizationId,
            @RequestAttribute(OrganizationAccess.REPORTING_ZONE) ZoneId zone) {
        OffsetDateTime start = from == null ? null : from.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = to == null ? null : to.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        if (page != null) {
            var found = orderService.listAdminOrdersPage(organizationId, concertId, status, null, null, start, end, q,
                    page, size);
            return ResponseEntity.ok(ApiResponse.success(new OrderService.AdminOrderPage(
                    withoutPaymentUrls(found.content()), found.page(), found.size(), found.totalElements(),
                    found.totalPages())));
        }
        List<OrderResponse> orders = from == null && to == null && (q == null || q.isBlank())
                ? orderService.listManagedOrders(concertId, status, organizationId, false)
                : orderService.listAdminOrders(organizationId, concertId, status, null, null, start, end, q);
        return ResponseEntity.ok(ApiResponse.success(withoutPaymentUrls(orders)));
    }

    private static List<OrderResponse> withoutPaymentUrls(List<OrderResponse> orders) {
        return orders.stream().map(OrderResponse::withoutPaymentUrl).toList();
    }

    /** The filtered list as CSV (newest first, at most 10,000 rows; {@code X-Export-Truncated} when cut). */
    @GetMapping("/export")
    public ResponseEntity<StreamingResponseBody> export(
            @RequestParam(required = false) UUID concertId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestAttribute(OrganizationAccess.ORGANIZATION) UUID organizationId,
            @RequestAttribute(OrganizationAccess.REPORTING_ZONE) ZoneId zone) {
        OffsetDateTime start = from == null ? null : from.atStartOfDay(zone).toOffsetDateTime();
        OffsetDateTime end = to == null ? null : to.plusDays(1).atStartOfDay(zone).toOffsetDateTime();
        var export = exports.prepare(organizationId, concertId, status, null, null, start, end, q);
        String filename = "orders-" + LocalDate.now(zone).format(java.time.format.DateTimeFormatter.BASIC_ISO_DATE)
                + ".csv";
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=" + filename)
                .header("X-Export-Truncated", String.valueOf(export.truncated()))
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .body(export::write);
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<OrderResponse>> getOrder(
            @PathVariable UUID id, @RequestAttribute(OrganizationAccess.ORGANIZATION) UUID organizationId) {
        OrderResponse order =
                orderService.getManagedOrderDetail(id, organizationId, false);
        return ResponseEntity.ok(ApiResponse.success(order));
    }
}
