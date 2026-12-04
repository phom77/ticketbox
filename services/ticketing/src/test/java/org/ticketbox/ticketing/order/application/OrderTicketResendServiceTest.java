package org.ticketbox.ticketing.order.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.Test;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.order.application.port.OrderPort;
import org.ticketbox.ticketing.order.application.port.OrderRepository;
import org.ticketbox.ticketing.order.application.port.OrderTicketNotifier;
import org.ticketbox.ticketing.order.application.port.OrderTicketResends;
import org.ticketbox.ticketing.order.domain.Order;

import java.util.Optional;
import java.util.UUID;

class OrderTicketResendServiceTest {
    private final OrderRepository orders = mock(OrderRepository.class);
    private final OrderPort orderPort = mock(OrderPort.class);
    private final OrderTicketResends resends = mock(OrderTicketResends.class);
    private final OrderTicketNotifier notifier = mock(OrderTicketNotifier.class);
    private final OrderTicketResendService service = new OrderTicketResendService(orders, orderPort, resends, notifier);
    private final UUID id = UUID.randomUUID();

    @Test
    void embeddedNotificationModeCannotResendAndNothingIsRecorded() {
        Order order = mock(Order.class);
        when(orders.findById(id)).thenReturn(Optional.of(order));
        when(notifier.available()).thenReturn(false);

        assertThatThrownBy(() -> service.resend(id, UUID.randomUUID(), "help")).isInstanceOf(AppException.class)
                .extracting(e -> ((AppException) e).getErrorCode()).isEqualTo(ErrorCode.NOTIFICATIONS_UNAVAILABLE);
        verify(resends, never()).reserve(any(), any(), any(), any(), any());
        verify(notifier, never()).resend(any(), any());
    }

    @Test
    void reasonIsRequiredAndBounded() {
        for (String reason : new String[] {null, "", "   ", "x".repeat(501)}) {
            assertThatThrownBy(() -> service.resend(id, UUID.randomUUID(), reason)).isInstanceOf(AppException.class)
                    .extracting(e -> ((AppException) e).getErrorCode()).isEqualTo(ErrorCode.INVALID_REQUEST);
        }
        assertThat(OrderTicketResendService.REASON_MAX).isEqualTo(500);
    }
}
