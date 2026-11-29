package org.ticketbox.ticketing.settings.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.ticketing.payment.application.port.PaymentGatewayClient;
import org.ticketbox.ticketing.web.ApiResponse;

import java.util.List;

/** Plain-language health of payment providers, read through the service-token client. No hosts or secrets. */
@RestController
public class PaymentSystemStatusController {
    private final PaymentGatewayClient payment;

    public PaymentSystemStatusController(PaymentGatewayClient payment) {
        this.payment = payment;
    }

    public record Check(String code, String state) {}

    public record Status(String service, List<Check> checks) {}

    @GetMapping("/api/admin/system-status/payment")
    public ResponseEntity<ApiResponse<Status>> status() {
        List<Check> checks;
        try {
            var available = payment.availableProviders();
            checks = List.of(check("PAYMENT_PROVIDER_MOCK", available, "MOCK"),
                    check("PAYMENT_PROVIDER_MOMO", available, "MOMO"),
                    check("PAYMENT_PROVIDER_VNPAY", available, "VNPAY"));
        } catch (RuntimeException unavailable) {
            checks = List.of(new Check("PAYMENT_SERVICE", "DEGRADED"));
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(new Status("payment", checks)));
    }

    private static Check check(String code, List<String> available, String provider) {
        return new Check(code, available.contains(provider) ? "OK" : "NOT_CONFIGURED");
    }
}
