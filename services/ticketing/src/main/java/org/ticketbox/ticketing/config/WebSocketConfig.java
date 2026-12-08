package org.ticketbox.ticketing.config;

import jakarta.annotation.PreDestroy;

import lombok.RequiredArgsConstructor;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.ticketbox.ticketing.queue.web.websocket.JwtStompChannelInterceptor;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private static final long HEARTBEAT_MS = 10_000;

    private final JwtStompChannelInterceptor jwtStompChannelInterceptor;

    /**
     * Not a bean: the {@code @Scheduled} jobs run on the broker's scheduler, so a slow job there
     * must not delay heartbeats, and another TaskScheduler bean would move those jobs.
     */
    private final ThreadPoolTaskScheduler heartbeatScheduler = heartbeatScheduler();

    @Value(
            "${ticketbox.web.allowed-origins:http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081,http://127.0.0.1:8081}")
    private String[] allowedOrigins;

    private static ThreadPoolTaskScheduler heartbeatScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("queue-heartbeat-");
        scheduler.initialize();
        return scheduler;
    }

    @PreDestroy
    void stopHeartbeats() {
        heartbeatScheduler.shutdown();
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // Heartbeats keep an idle waiting-room connection open through the gateway read timeout.
        registry.enableSimpleBroker("/topic", "/queue")
                .setTaskScheduler(heartbeatScheduler)
                .setHeartbeatValue(new long[] {HEARTBEAT_MS, HEARTBEAT_MS});
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws").setAllowedOriginPatterns(allowedOrigins);
    }

    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.taskExecutor().corePoolSize(4).maxPoolSize(8).queueCapacity(4096);
        registration.interceptors(jwtStompChannelInterceptor);
    }

    @Override
    public void configureClientOutboundChannel(ChannelRegistration registration) {
        registration.taskExecutor().corePoolSize(4).maxPoolSize(8).queueCapacity(8192);
        registration.interceptors(jwtStompChannelInterceptor.outbound());
    }

    @Override
    public void configureWebSocketTransport(
            org.springframework.web.socket.config.annotation.WebSocketTransportRegistration
                    registration) {
        registration
                .setMessageSizeLimit(16384)
                .setSendBufferSizeLimit(65536)
                .setSendTimeLimit(10000);
    }
}
