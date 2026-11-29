package org.ticketbox.ticketing.order.application.port;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/** Read model of what Ticketing itself recorded about one order. */
public interface OrderTimelineStore {
    record Row(OffsetDateTime at, String kind, String detail, String actor) {}

    /** Order events, ticket issuance and ticket status changes, in no particular order. */
    List<Row> rows(UUID orderId);
}
