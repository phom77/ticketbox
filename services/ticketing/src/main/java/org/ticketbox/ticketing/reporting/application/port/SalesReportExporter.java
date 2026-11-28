package org.ticketbox.ticketing.reporting.application.port;

import org.ticketbox.ticketing.reporting.application.RevenueReportExport;
import org.ticketbox.ticketing.reporting.application.dto.SalesReportResponses.Report;
import org.ticketbox.ticketing.reporting.application.port.ExchangeRateStore.Rate;

public interface SalesReportExporter {
    /** Renders {@code report} as "csv" or "pdf" in VND. */
    default RevenueReportExport export(Report report, String format) {
        return export(report, format, null);
    }

    /** Renders {@code report}; a non-null {@code usd} rate adds converted USD columns next to the VND ones. */
    RevenueReportExport export(Report report, String format, Rate usd);
}
