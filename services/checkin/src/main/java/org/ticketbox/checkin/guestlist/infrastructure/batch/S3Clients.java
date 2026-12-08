package org.ticketbox.checkin.guestlist.infrastructure.batch;

import org.ticketbox.checkin.config.S3StorageProperties;

import software.amazon.awssdk.core.checksums.RequestChecksumCalculation;
import software.amazon.awssdk.core.checksums.ResponseChecksumValidation;
import software.amazon.awssdk.regions.Region;
import software.amazon.awssdk.services.s3.S3Client;
import software.amazon.awssdk.services.s3.S3ClientBuilder;

import java.net.URI;
import java.time.Duration;

/** Builds the S3 client. Credentials come from the AWS default provider chain. */
final class S3Clients {

    private S3Clients() {}

    static S3ClientBuilder builder(S3StorageProperties properties) {
        if (isBlank(properties.bucket())) {
            throw new IllegalStateException(
                    "ticketbox.storage.s3.bucket is required when ticketbox.storage.type is s3");
        }
        S3ClientBuilder builder =
                S3Client.builder()
                        .overrideConfiguration(
                                configuration ->
                                        configuration
                                                .apiCallAttemptTimeout(Duration.ofSeconds(20))
                                                .apiCallTimeout(Duration.ofSeconds(60)));
        if (!isBlank(properties.region())) {
            builder.region(Region.of(properties.region()));
        }
        if (!isBlank(properties.endpoint())) {
            // S3-compatible servers: path-style addressing and no optional checksum trailers.
            builder.endpointOverride(URI.create(properties.endpoint()))
                    .forcePathStyle(true)
                    .requestChecksumCalculation(RequestChecksumCalculation.WHEN_REQUIRED)
                    .responseChecksumValidation(ResponseChecksumValidation.WHEN_REQUIRED);
            if (isBlank(properties.region())) {
                builder.region(Region.US_EAST_1);
            }
        }
        return builder;
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
