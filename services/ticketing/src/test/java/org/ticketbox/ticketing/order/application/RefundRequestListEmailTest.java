package org.ticketbox.ticketing.order.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.ticketbox.ticketing.application.port.identity.UserContactPort;
import org.ticketbox.ticketing.application.port.identity.UserContactView;
import org.ticketbox.ticketing.order.application.port.RefundProviders;
import org.ticketbox.ticketing.order.application.port.RefundRequestNotifier;
import org.ticketbox.ticketing.order.application.port.RefundRequestStore;
import org.ticketbox.ticketing.order.domain.RefundRequest;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/** The platform list asks Identity for buyer emails after its transaction, within a time budget. */
class RefundRequestListEmailTest {
    private final RefundRequestStore store = mock(RefundRequestStore.class);
    private final UserContactPort identity = mock(UserContactPort.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);

    @BeforeEach
    void transaction() {
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
    }

    private RefundRequestService service(long budgetNanos) {
        return new RefundRequestService(store, mock(RefundProviders.class), mock(RefundRequestNotifier.class),
                transactions, Optional.empty(), identity, budgetNanos);
    }

    private void rows(int buyers) {
        List<RefundRequestStore.Row> rows = new ArrayList<>();
        for (int i = 0; i < buyers; i++) {
            var request = RefundRequest.open(UUID.randomUUID(), UUID.randomUUID(), "reason",
                    RefundRequest.Origin.BUYER, OffsetDateTime.now());
            rows.add(new RefundRequestStore.Row(request, "TB-" + i, UUID.randomUUID(), "Event", null, null, "MOMO"));
        }
        when(store.list(any(), any(), any(), org.mockito.ArgumentMatchers.anyInt(), org.mockito.ArgumentMatchers.anyInt()))
                .thenReturn(new RefundRequestStore.Page(rows, 0, 100, buyers, 1));
    }

    @Test
    void asksIdentityOnlyAfterTheReadTransactionHasEnded() {
        rows(2);
        when(identity.findById(any())).thenAnswer(call -> Optional.of(
                new UserContactView(call.getArgument(0), "b@example.com", "B", "AUDIENCE")));

        var content = service(TimeUnit.SECONDS.toNanos(3)).list(null, null, null, 0, 100).content();

        assertThat(content).allSatisfy(row -> assertThat(row.buyerEmail()).isEqualTo("b@example.com"));
        var order = inOrder(transactions, identity);
        order.verify(transactions).commit(any());
        order.verify(identity, times(2)).findById(any());
    }

    @Test
    void stopsLookingUpOnceTheTimeBudgetIsUsed() {
        rows(20);
        when(identity.findById(any())).thenAnswer(call -> {
            Thread.sleep(40);
            return Optional.of(new UserContactView(call.getArgument(0), "b@example.com", "B", "AUDIENCE"));
        });

        var content = service(TimeUnit.MILLISECONDS.toNanos(100)).list(null, null, null, 0, 100).content();

        verify(identity, org.mockito.Mockito.atMost(5)).findById(any());
        verify(identity, org.mockito.Mockito.atLeast(1)).findById(any());
        assertThat(content).hasSize(20);
        assertThat(content.stream().filter(row -> row.buyerEmail() == null).count()).isGreaterThanOrEqualTo(15);
    }

    @Test
    void organizerListNeverAsksIdentity() {
        rows(3);

        service(TimeUnit.SECONDS.toNanos(3)).list(UUID.randomUUID(), null, null, 0, 100);

        verify(identity, never()).findById(any());
    }
}
