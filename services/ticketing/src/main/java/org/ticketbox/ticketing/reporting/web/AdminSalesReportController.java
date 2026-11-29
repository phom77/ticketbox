package org.ticketbox.ticketing.reporting.web;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.reporting.application.RevenueReportExport;
import org.ticketbox.ticketing.reporting.application.SalesReportService;
import org.ticketbox.ticketing.reporting.application.dto.SalesReportResponses.Breakdown;
import org.ticketbox.ticketing.reporting.application.dto.SalesReportResponses.Summary;
import org.ticketbox.ticketing.reporting.application.dto.SalesReportResponses.Trend;
import org.ticketbox.ticketing.reporting.application.port.SalesReportExporter;
import org.ticketbox.ticketing.web.ApiResponse;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Platform-wide sales for admins, in Asia/Ho_Chi_Minh. The organization filter is optional; money fields are always
 * included and no fee or commission figures exist.
 */
@RestController
@RequestMapping("/api/admin/sales")
public class AdminSalesReportController {
    private final SalesReportService sales;
    private final SalesReportExporter exporter;

    public AdminSalesReportController(SalesReportService sales, SalesReportExporter exporter) {
        this.sales = sales;
        this.exporter = exporter;
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<Summary>> summary(@RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID eventId, @RequestParam(required = false) UUID performanceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String compare) {
        if (compare != null && !"previous".equalsIgnoreCase(compare)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.invalid-request");
        }
        return ok(sales.summary(organizationId, eventId, performanceId, from, to, true, compare != null));
    }

    @GetMapping("/trend")
    public ResponseEntity<ApiResponse<Trend>> trend(@RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID eventId, @RequestParam(required = false) UUID performanceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String groupBy) {
        return ok(sales.trend(organizationId, eventId, performanceId, from, to, groupBy, true));
    }

    /** {@code by} is organization, event, provider, performance or offer (offer needs an event or performance). */
    @GetMapping("/breakdown")
    public ResponseEntity<ApiResponse<Breakdown>> breakdown(@RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID eventId, @RequestParam(required = false) UUID performanceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "organization") String by) {
        return ok(sales.breakdown(organizationId, eventId, performanceId, from, to, by, true));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> export(@RequestParam(required = false) UUID organizationId,
            @RequestParam(required = false) UUID eventId, @RequestParam(required = false) UUID performanceId,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "csv") String format) {
        if (!"csv".equalsIgnoreCase(format)) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.revenue.unsupported-format");
        }
        RevenueReportExport file = exporter.export(
                sales.platformReport(organizationId, eventId, performanceId, from, to), "csv");
        ContentDisposition disposition = ContentDisposition.attachment()
                .filename(file.filename(), StandardCharsets.UTF_8).build();
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.contentType()))
                .contentLength(file.content().length)
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition.toString())
                .header(HttpHeaders.CACHE_CONTROL, "no-store").body(file.content());
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(body));
    }
}
