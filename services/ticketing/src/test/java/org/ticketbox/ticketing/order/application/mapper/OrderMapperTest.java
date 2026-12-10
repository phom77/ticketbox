package org.ticketbox.ticketing.order.application.mapper;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.ticketbox.ticketing.order.domain.Money;
import org.ticketbox.ticketing.order.domain.Order;

class OrderMapperTest {
    private final OrderMapper mapper = new OrderMapperImpl();

    private static Order order() {
        return Order.awaitingPayment(UUID.randomUUID(), UUID.randomUUID(), new Money(BigDecimal.valueOf(500000)),
                "key", OffsetDateTime.now().plusMinutes(15));
    }

    @Test
    void buyerResponseCarriesCurrencyButNoProviderOrPaymentTimeBeforePayment() {
        var response = mapper.toResponse(order(), List.of(), "Show");

        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.provider()).isNull();
        assertThat(response.paidAt()).isNull();
    }

    @Test
    void buyerResponseCarriesProviderAndPaymentTimeOncePaid() {
        var paid = order();
        var now = OffsetDateTime.now();
        paid.pay(Order.PaymentProvider.VNPAY, "ref-1", now.minusMinutes(1));

        var response = mapper.toResponse(paid, List.of(), "Show");

        assertThat(response.currency()).isEqualTo("VND");
        assertThat(response.provider()).isEqualTo("VNPAY");
        assertThat(response.paidAt()).isEqualTo(paid.getPaidAt());
        assertThat(response.buyerId()).isNull();
    }
}
