package org.ticketbox.identity.web;

import org.springframework.core.env.Environment;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;
import org.ticketbox.identity.web.security.SessionAccess;

import java.util.List;

/** Plain-language health of Identity integrations for platform administrators: no names, hosts or secrets. */
@RestController
public class SystemStatusController {
    private final Environment environment;
    private final SessionAccess sessions;

    public SystemStatusController(Environment environment, SessionAccess sessions) {
        this.environment = environment;
        this.sessions = sessions;
    }

    public record Check(String code, String state) {}

    public record Status(String service, List<Check> checks) {}

    @GetMapping("/api/admin/system-status/identity")
    public ResponseEntity<ApiResponse<Status>> status(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        sessions.requirePlatformAdmin(authorization);
        var checks = List.of(
                new Check("PASSWORD_RESET", state(isLongEnough("ticketbox.reset.key", 32))),
                new Check("LOGO_STORAGE", state(present("ticketbox.cloudinary.cloud-name", "ticketbox.cloudinary.api-key",
                        "ticketbox.cloudinary.api-secret"))));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(new Status("identity", checks)));
    }

    private static String state(boolean configured) {
        return configured ? "OK" : "NOT_CONFIGURED";
    }

    private boolean isLongEnough(String property, int bytes) {
        String value = environment.getProperty(property);
        return value != null && value.getBytes(java.nio.charset.StandardCharsets.UTF_8).length >= bytes;
    }

    private boolean present(String... properties) {
        for (String property : properties) {
            String value = environment.getProperty(property);
            if (value == null || value.isBlank()) return false;
        }
        return true;
    }
}
