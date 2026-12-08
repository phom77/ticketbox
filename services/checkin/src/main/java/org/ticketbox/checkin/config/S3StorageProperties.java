package org.ticketbox.checkin.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Object storage settings, used when {@code ticketbox.storage.type} is {@code s3}. Region and
 * endpoint are optional; an endpoint is only needed for an S3-compatible server.
 */
@ConfigurationProperties(prefix = "ticketbox.storage.s3")
public record S3StorageProperties(String bucket, String region, String endpoint) {}
