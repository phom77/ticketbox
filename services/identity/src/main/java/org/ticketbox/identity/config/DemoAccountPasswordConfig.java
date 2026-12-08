package org.ticketbox.identity.config;

import org.springframework.beans.factory.SmartInitializingSingleton;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.ticketbox.identity.account.application.DemoAccountPasswords;

@Configuration(proxyBeanMethods = false)
class DemoAccountPasswordConfig {
    /** Runs before the web server starts, so the documented password is never served. */
    @Bean
    SmartInitializingSingleton demoAccountPasswordReplacement(
            DemoAccountPasswords accounts, @Value("${ticketbox.demo-accounts.password:}") String password) {
        if (!password.isEmpty() && (password.isBlank() || password.length() < 8)) {
            throw new IllegalArgumentException("DEMO_ACCOUNTS_PASSWORD must have at least 8 characters");
        }
        return () -> {
            if (!password.isEmpty()) {
                accounts.replace(password);
            }
        };
    }
}
