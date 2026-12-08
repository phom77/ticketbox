package org.ticketbox.catalog.artistbio.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.port.Upload;
import org.ticketbox.catalog.artistbio.application.port.ArtistDocuments;
import org.ticketbox.catalog.artistbio.application.port.StoredArtistPdf;
import org.ticketbox.catalog.config.AiProperties;
import org.ticketbox.catalog.config.S3StorageProperties;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.services.s3.S3Client;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

@Testcontainers
class ArtistPdfObjectStorageTest {

    private static final String BUCKET = "ticketbox-test";
    private static final byte[] PDF = "%PDF-1.4 test".getBytes(StandardCharsets.US_ASCII);

    @Container
    private static final GenericContainer<?> SERVER =
            new GenericContainer<>("adobe/s3mock:4.12.4")
                    .withExposedPorts(9090)
                    .withEnv("COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS", BUCKET)
                    .waitingFor(Wait.forListeningPort());

    @Test
    void anotherReplicaReadsAndDeletesTheStoredPdf() {
        StoredArtistPdf stored = storage(endpoint()).storeForEvent(UUID.randomUUID(), upload());
        ArtistDocuments other = storage(endpoint());

        assertThat(stored.reference()).startsWith("artist-bio/events/").endsWith(".pdf");
        assertThat(other.exists(stored.reference())).isTrue();
        assertThat(other.read(stored.reference())).isEqualTo(PDF);

        other.deleteQuietly(stored.reference());
        assertThat(other.exists(stored.reference())).isFalse();
        assertThatThrownBy(() -> other.read(stored.reference())).isInstanceOf(AppException.class);
    }

    @Test
    void referencesOutsideTheStorageAreRejected() {
        assertThatThrownBy(() -> storage(endpoint()).read("/app/data/artist-bio/a.pdf"))
                .isInstanceOf(AppException.class)
                .hasMessage("error.artist-bio.pdf-path-invalid");
    }

    @Test
    void unreachableStorageFailsTheUpload() {
        assertThatThrownBy(() -> storage("http://127.0.0.1:1").store(UUID.randomUUID(), upload()))
                .isInstanceOf(AppException.class)
                .hasMessage("error.artist-bio.pdf-save-failed");
    }

    @Test
    void configurationSelectsTheAdapter() {
        ApplicationContextRunner runner =
                new ApplicationContextRunner()
                        .withBean(AiProperties.class)
                        .withUserConfiguration(
                                ArtistPdfFileStorage.class, ArtistPdfObjectStorage.class);

        runner.run(
                context ->
                        assertThat(context.getBean(ArtistDocuments.class))
                                .isInstanceOf(ArtistPdfFileStorage.class));
        // Building the client sends no request.
        runner.withPropertyValues(
                        "ticketbox.storage.type=s3",
                        "ticketbox.storage.s3.bucket=" + BUCKET,
                        "ticketbox.storage.s3.endpoint=http://127.0.0.1:1")
                .run(
                        context ->
                                assertThat(context.getBean(ArtistDocuments.class))
                                        .isInstanceOf(ArtistPdfObjectStorage.class));
    }

    private static String endpoint() {
        return "http://" + SERVER.getHost() + ":" + SERVER.getMappedPort(9090);
    }

    private static ArtistPdfObjectStorage storage(String endpoint) {
        S3Client client =
                S3Clients.builder(new S3StorageProperties(BUCKET, "", endpoint))
                        .credentialsProvider(
                                StaticCredentialsProvider.create(
                                        AwsBasicCredentials.create("test", "test")))
                        .build();
        return new ArtistPdfObjectStorage(new AiProperties(), BUCKET, client);
    }

    private static Upload upload() {
        return new Upload() {
            public boolean isEmpty() {
                return false;
            }

            public String getOriginalFilename() {
                return "artist.pdf";
            }

            public String getContentType() {
                return "application/pdf";
            }

            public long getSize() {
                return PDF.length;
            }

            public byte[] getBytes() {
                return PDF.clone();
            }

            public InputStream getInputStream() {
                return new ByteArrayInputStream(PDF);
            }
        };
    }
}
