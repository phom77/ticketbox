package org.ticketbox.catalog.performance.web;

import java.time.LocalDate;
import java.util.Locale;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.performance.application.CatalogInsights;
import org.ticketbox.catalog.performance.application.CatalogInsightsStore.Bucket;
import org.ticketbox.catalog.web.ApiResponse;

@RestController
public class CatalogInsightsController {
    private final CatalogInsights insights;

    public CatalogInsightsController(CatalogInsights insights) {
        this.insights = insights;
    }

    /** Platform admin only through the `/api/admin/**` rule. */
    @GetMapping("/api/admin/insights/catalog")
    ResponseEntity<ApiResponse<CatalogInsights.Report>> catalog(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String groupBy) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(insights.report(from, to, bucket(groupBy))));
    }

    private static Bucket bucket(String groupBy) {
        if (groupBy == null) {
            return null;
        }
        return switch (groupBy.toLowerCase(Locale.ROOT)) {
            case "day" -> Bucket.DAY;
            case "week" -> Bucket.WEEK;
            default -> throw new AppException(ErrorCode.INVALID_REQUEST, "error.performance.invalid-operations-period");
        };
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ApiResponse<Void>> invalidParameter() {
        return ResponseEntity.badRequest().body(ApiResponse.error(400, ErrorCode.INVALID_REQUEST.getMessageKey()));
    }
}
