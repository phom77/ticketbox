package org.ticketbox.checkin.guestlist.infrastructure.batch;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.GenericContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.containers.wait.strategy.Wait;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.checkin.application.error.AppException;
import org.ticketbox.checkin.config.GuestListImportProperties;
import org.ticketbox.checkin.config.S3StorageProperties;
import org.ticketbox.checkin.guestlist.application.GuestListAccessService;
import org.ticketbox.checkin.guestlist.application.GuestListImportService;
import org.ticketbox.checkin.guestlist.application.port.BatchLogRepository;
import org.ticketbox.checkin.guestlist.application.port.GuestListFiles;
import org.ticketbox.checkin.guestlist.application.port.GuestListJobs;
import org.ticketbox.checkin.guestlist.application.port.GuestListMessages;
import org.ticketbox.checkin.guestlist.domain.BatchLog;
import org.ticketbox.checkin.support.TestUpload;

import software.amazon.awssdk.auth.credentials.AwsBasicCredentials;
import software.amazon.awssdk.auth.credentials.StaticCredentialsProvider;
import software.amazon.awssdk.core.sync.RequestBody;
import software.amazon.awssdk.services.s3.S3Client;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

@Testcontainers
@DirtiesContext // Close the context before its containers stop.
@SpringBootTest(
        properties = {
            "ticketbox.security.jwt.secret=local-object-storage-tests-secret-at-least-sixty-four-characters",
            "split.token=local-object-storage-tests-service-token",
            "split.identity-url=http://identity-test.invalid",
            "ticketbox.guest-list.cron=-",
            "ticketbox.guest-list.stable-age=0s",
            "ticketbox.storage.type=s3",
            "ticketbox.storage.s3.bucket=ticketbox-test"
        })
class GuestListObjectStorageIntegrationTest {

    private static final String BUCKET = "ticketbox-test";
    private static final String HEADER = "phone,full_name,category,sponsor_name,notes\n";

    @Container
    private static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    @Container
    private static final GenericContainer<?> SERVER =
            new GenericContainer<>("adobe/s3mock:4.12.4")
                    .withExposedPorts(9090)
                    .withEnv("COM_ADOBE_TESTING_S3MOCK_STORE_INITIAL_BUCKETS", BUCKET)
                    .waitingFor(Wait.forListeningPort());

    @Autowired GuestListImportService imports;
    @Autowired GuestListFiles files;
    @Autowired BatchLogRepository batches;
    @Autowired GuestListAccessService access;
    @Autowired GuestListMessages messages;
    @Autowired JdbcTemplate jdbc;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
        registry.add(
                "ticketbox.storage.s3.endpoint",
                GuestListObjectStorageIntegrationTest::endpoint);
    }

    /** System properties come first in the default chain, ahead of any real credentials. */
    @BeforeAll
    static void fakeCredentials() {
        System.setProperty("aws.accessKeyId", "test");
        System.setProperty("aws.secretAccessKey", "test");
    }

    @AfterAll
    static void clearCredentials() {
        System.clearProperty("aws.accessKeyId");
        System.clearProperty("aws.secretAccessKey");
    }

    @Test
    void fileQueuedByOneReplicaIsImportedAndArchivedByAnother() throws Exception {
        assertThat(files).isInstanceOf(GuestListObjectStorage.class);
        UUID concertId = concert();
        String queued =
                replica(endpoint())
                        .storeScheduledUpload(
                                concertId,
                                csv(HEADER + "0901234567,Guest,,,\nnot-a-phone,Other,,,"));

        imports.importAvailableFiles();

        BatchLog log =
                completed(
                        jdbc.queryForObject(
                                "SELECT id FROM batch_logs WHERE concert_id=?",
                                UUID.class,
                                concertId));
        assertThat(log.getStatus()).isEqualTo(BatchLog.Status.PARTIAL);
        assertThat(log.getSuccessRows()).isOne();
        assertThat(log.getFilePath()).startsWith("guest-list/archive/partial/" + concertId);
        assertThat(files.exists(log.getFilePath())).isTrue();
        assertThat(files.exists(queued)).isFalse();
        assertThat(text(log.getErrorReportPath())).startsWith("row_number,phone,error");
    }

    @Test
    void uploadIsImportedAndAMalformedOneIsQuarantined() throws Exception {
        UUID concertId = concert();
        BatchLog good = upload(concertId, HEADER + "0901234567,Guest,,,");
        BatchLog done = completed(good.getId());
        assertThat(done.getStatus()).isEqualTo(BatchLog.Status.SUCCESS);
        assertThat(done.getFilePath()).startsWith("guest-list/archive/success/" + concertId);

        BatchLog failed = completed(upload(concertId, "name\nGuest").getId());
        assertThat(failed.getStatus()).isEqualTo(BatchLog.Status.FAILED);
        assertThat(failed.getFilePath()).startsWith("guest-list/error/" + concertId);
        assertThat(files.exists("guest-list/error/" + concertId + "/" + failed.getId() + "-errors.csv"))
                .isTrue();
    }

    @Test
    void onlyOneReplicaClaimsAQueuedFile() throws Exception {
        UUID concertId = UUID.randomUUID();
        GuestListObjectStorage storage = replica(endpoint());
        String queued = storage.storeScheduledUpload(concertId, csv("phone,full_name"));
        String marker =
                "guest-list/claims/"
                        + concertId
                        + queued.substring(queued.lastIndexOf('/'));

        // Another replica holds the claim.
        client(endpoint())
                .putObject(request -> request.bucket(BUCKET).key(marker), RequestBody.empty());
        assertThatThrownBy(() -> storage.claimScheduledFile(concertId, queued))
                .isInstanceOf(IOException.class);
        assertThat(storage.exists(queued)).isTrue();

        storage.deleteQuietly(marker);
        assertThat(storage.claimScheduledFile(concertId, queued))
                .startsWith("guest-list/processing/" + concertId);
        assertThatThrownBy(() -> storage.claimScheduledFile(concertId, queued))
                .isInstanceOf(IOException.class);
        assertThat(storage.stableIncomingFiles(Instant.now().plusSeconds(60)))
                .noneMatch(file -> file.concertId().equals(concertId));
    }

    @Test
    void unreachableStorageFailsTheUploadWithoutRecordingAJob() {
        UUID concertId = concert();
        GuestListJobs noJobs = log -> {};
        GuestListImportService offline =
                new GuestListImportService(
                        batches,
                        replica("http://127.0.0.1:1"),
                        new GuestListImportProperties(),
                        noJobs,
                        access,
                        messages);

        assertThatThrownBy(
                        () ->
                                offline.submitUpload(
                                        concertId,
                                        csv("phone,full_name"),
                                        UUID.randomUUID(),
                                        true))
                .isInstanceOf(AppException.class)
                .hasMessage("error.guest-import.csv-save-failed");
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM batch_logs WHERE concert_id=?",
                                Integer.class,
                                concertId))
                .isZero();
    }

    private BatchLog upload(UUID concertId, String content) {
        return imports.submitUpload(concertId, csv(content), UUID.randomUUID(), true);
    }

    private UUID concert() {
        UUID id = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO concerts (id,title,venue_name,venue_address,event_date,created_by)"
                        + " VALUES (?,'Show','Venue','Address',now(),?)",
                id,
                UUID.randomUUID());
        return id;
    }

    private BatchLog completed(UUID id) throws InterruptedException {
        Instant deadline = Instant.now().plus(Duration.ofSeconds(30));
        BatchLog log = batches.findById(id).orElseThrow();
        while (log.getCompletedAt() == null && Instant.now().isBefore(deadline)) {
            Thread.sleep(100);
            log = batches.findById(id).orElseThrow();
        }
        assertThat(log.getCompletedAt()).isNotNull();
        return log;
    }

    private String text(String reference) throws IOException {
        try (InputStream input = files.open(reference)) {
            return new String(input.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    private static TestUpload csv(String content) {
        return new TestUpload(
                "file", "guests.csv", "text/csv", content.getBytes(StandardCharsets.UTF_8));
    }

    private static String endpoint() {
        return "http://" + SERVER.getHost() + ":" + SERVER.getMappedPort(9090);
    }

    private static S3Client client(String endpoint) {
        return S3Clients.builder(new S3StorageProperties(BUCKET, "", endpoint))
                .credentialsProvider(
                        StaticCredentialsProvider.create(
                                AwsBasicCredentials.create("test", "test")))
                .build();
    }

    private static GuestListObjectStorage replica(String endpoint) {
        GuestListImportProperties properties = new GuestListImportProperties();
        properties.setStableAge(Duration.ZERO);
        return new GuestListObjectStorage(properties, BUCKET, client(endpoint));
    }
}
