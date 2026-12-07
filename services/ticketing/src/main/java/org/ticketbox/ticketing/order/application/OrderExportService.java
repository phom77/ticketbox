package org.ticketbox.ticketing.order.application;

import org.springframework.stereotype.Service;
import org.ticketbox.ticketing.application.port.identity.UserContactPort;
import org.ticketbox.ticketing.application.port.identity.UserContactView;
import org.ticketbox.ticketing.order.application.OrderService.AdminOrderExport;
import org.ticketbox.ticketing.order.application.dto.OrderItemResponse;
import org.ticketbox.ticketing.order.application.dto.OrderResponse;

import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/** The admin order directory as CSV: the orders are loaded first so the caller knows whether the export was cut. */
@Service
public class OrderExportService {
    private static final int BYTE_ORDER_MARK = 0xFEFF;

    private final OrderService orders;
    private final UserContactPort identity;

    public OrderExportService(OrderService orders, UserContactPort identity) {
        this.orders = orders;
        this.identity = identity;
    }

    public Export prepare(UUID organizationId, UUID concertId, String status, UUID buyerId, String provider, OffsetDateTime from,
            OffsetDateTime to, String referencePrefix) {
        AdminOrderExport found = orders.exportAdminOrders(organizationId, concertId, status, buyerId, provider, from, to,
                referencePrefix);
        return new Export(found.orders(), found.truncated());
    }

    public final class Export {
        private final List<OrderResponse> rows;
        private final boolean truncated;

        private Export(List<OrderResponse> rows, boolean truncated) {
            this.rows = rows;
            this.truncated = truncated;
        }

        public boolean truncated() {
            return truncated;
        }

        /** UTF-8 with a byte order mark so Excel reads Vietnamese names; RFC 4180 quoting. */
        public void write(OutputStream stream) throws IOException {
            Writer writer = new OutputStreamWriter(stream, StandardCharsets.UTF_8);
            writer.write(BYTE_ORDER_MARK);
            writer.write("reference,created_at,paid_at,buyer_email,event,performance,provider,status,tickets,total,"
                    + "currency\r\n");
            Map<UUID, String> emails = new HashMap<>();
            boolean[] identityDown = {false};
            for (OrderResponse order : rows) {
                String email = order.buyerId() == null || identityDown[0] ? ""
                        : emails.computeIfAbsent(order.buyerId(), buyer -> email(buyer, identityDown));
                writer.write(Stream.of(order.referenceCode(), order.createdAt(), order.paidAt(), email,
                                order.concertTitle(), order.performanceTitle(), order.provider(), order.status(),
                                order.items().stream().mapToInt(OrderItemResponse::quantity).sum(),
                                order.totalAmount() == null ? null : order.totalAmount().toPlainString(),
                                order.currency())
                        .map(OrderExportService::field).collect(Collectors.joining(",", "", "\r\n")));
            }
            writer.flush();
        }
    }

    /**
     * A buyer whose contact cannot be resolved (Identity down, account removed) leaves the cell empty. After the
     * first failure Identity is not called again for this export, so an outage cannot stall it once per buyer.
     */
    private String email(UUID buyerId, boolean[] identityDown) {
        try {
            return identity.findById(buyerId).map(UserContactView::email).orElse("");
        } catch (RuntimeException unavailable) {
            identityDown[0] = true;
            return "";
        }
    }

    /** Quotes every cell and defuses spreadsheet formulas in text cells by prefixing an apostrophe. */
    static String field(Object value) {
        String text = Objects.toString(value, "");
        String trimmed = text.stripLeading();
        if (value instanceof String && (!trimmed.isEmpty() && "=+-@".indexOf(trimmed.charAt(0)) >= 0
                || text.startsWith("\t") || text.startsWith("\r") || text.startsWith("\n"))) {
            text = "'" + text;
        }
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
