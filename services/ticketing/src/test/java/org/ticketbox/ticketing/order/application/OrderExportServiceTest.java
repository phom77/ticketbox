package org.ticketbox.ticketing.order.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.ticketbox.ticketing.application.port.identity.UserContactPort;
import org.ticketbox.ticketing.order.application.OrderService.AdminOrderExport;
import org.ticketbox.ticketing.order.application.dto.OrderResponse;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;

class OrderExportServiceTest {

    @Test
    void cellsThatASpreadsheetWouldRunAreDefused() {
        assertThat(OrderExportService.field("=1+1")).isEqualTo("\"'=1+1\"");
        assertThat(OrderExportService.field("+1")).isEqualTo("\"'+1\"");
        assertThat(OrderExportService.field("-1")).isEqualTo("\"'-1\"");
        assertThat(OrderExportService.field("@SUM(A1)")).isEqualTo("\"'@SUM(A1)\"");
        assertThat(OrderExportService.field("  =cmd")).isEqualTo("\"'  =cmd\"");
        assertThat(OrderExportService.field("\t=cmd")).isEqualTo("\"'\t=cmd\"");
        assertThat(OrderExportService.field("\rx")).isEqualTo("\"'\rx\"");
        assertThat(OrderExportService.field("Sơn Tùng \"M-TP\"")).isEqualTo("\"Sơn Tùng \"\"M-TP\"\"\"");
        assertThat(OrderExportService.field(null)).isEqualTo("\"\"");
        assertThat(OrderExportService.field(3)).isEqualTo("\"3\"");
    }

    @Test
    void identityOutageIsCalledOnceAndLeavesEmailsEmpty() throws Exception {
        OrderService orders = mock(OrderService.class);
        UserContactPort identity = mock(UserContactPort.class);
        when(identity.findById(any())).thenThrow(new IllegalStateException("identity down"));
        List<OrderResponse> rows = List.of(row(UUID.randomUUID()), row(UUID.randomUUID()), row(UUID.randomUUID()));
        when(orders.exportAdminOrders(any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(new AdminOrderExport(rows, false));

        var export = new OrderExportService(orders, identity).prepare(null, null, null, null, null, null, null, null);
        var out = new ByteArrayOutputStream();
        export.write(out);

        assertThat(new String(out.toByteArray(), StandardCharsets.UTF_8).lines()).hasSize(4);
        verify(identity, times(1)).findById(any());
    }

    private static OrderResponse row(UUID buyer) {
        return new OrderResponse(UUID.randomUUID(), UUID.randomUUID(), "Show", "PAID", java.math.BigDecimal.TEN, null,
                null, null, List.of(), null, null, null, null, null, "DH-1", null, "MOCK", buyer, "VND");
    }
}
