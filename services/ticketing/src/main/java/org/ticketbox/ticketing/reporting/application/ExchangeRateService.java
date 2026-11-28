package org.ticketbox.ticketing.reporting.application;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.ticketing.application.error.AppException;
import org.ticketbox.ticketing.application.error.ErrorCode;
import org.ticketbox.ticketing.reporting.application.port.ExchangeRateStore;
import org.ticketbox.ticketing.reporting.application.port.ExchangeRateStore.Rate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;

/** Reads and sets the USD display rate. The rate never changes stored VND amounts. */
@Service
public class ExchangeRateService {
    static final ZoneId PLATFORM_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    static final BigDecimal MIN = BigDecimal.ONE;
    static final BigDecimal MAX = new BigDecimal("1000000");

    private final ExchangeRateStore store;

    public ExchangeRateService(ExchangeRateStore store) {
        this.store = store;
    }

    /** The rate in force today, or null when none has been set. */
    @Transactional(readOnly = true)
    public Rate current() {
        return store.current(LocalDate.now(PLATFORM_ZONE));
    }

    @Transactional(readOnly = true)
    public List<Rate> history() {
        return store.history(50);
    }

    @Transactional
    public Rate set(BigDecimal vndPerUsd, LocalDate effectiveFrom, UUID actor) {
        if (vndPerUsd == null || effectiveFrom == null || vndPerUsd.stripTrailingZeros().scale() > 2
                || vndPerUsd.compareTo(MIN) < 0 || vndPerUsd.compareTo(MAX) > 0) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.exchange-rate.invalid");
        }
        return store.insert(vndPerUsd.setScale(2, java.math.RoundingMode.UNNECESSARY), effectiveFrom, actor);
    }
}
