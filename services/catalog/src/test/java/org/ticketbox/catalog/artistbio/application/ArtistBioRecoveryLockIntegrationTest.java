package org.ticketbox.catalog.artistbio.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.atLeastOnce;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import net.javacrumbs.shedlock.core.LockConfiguration;
import net.javacrumbs.shedlock.core.LockProvider;
import net.javacrumbs.shedlock.core.SimpleLock;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.ticketbox.catalog.artistbio.application.port.ArtistPdfJobRepository;
import org.ticketbox.catalog.artistbio.domain.ArtistPdfJob;

import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Optional;

/** With several replicas, only the holder of the database lock runs the biography recovery. */
@Testcontainers
@SpringBootTest(properties = {
        "ticketbox.security.jwt.secret=recovery-lock-fixture-secret-with-at-least-sixty-four-characters",
        "split.token=recovery-lock-fixture-service-token-32-chars",
        "ticketbox.ai.recovery.fixed-delay-ms=3600000"
})
class ArtistBioRecoveryLockIntegrationTest {
    @Container
    private static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.user", POSTGRES::getUsername);
        registry.add("spring.flyway.password", POSTGRES::getPassword);
    }

    @Autowired private ArtistBioJobService service;
    @Autowired private LockProvider locks;
    @MockBean private ArtistPdfJobRepository jobs;

    @Test
    void recoveryIsSkippedWhileAnotherReplicaHoldsTheLock() throws InterruptedException {
        SimpleLock otherReplica = lockAsAnotherReplica();
        clearInvocations(jobs);

        service.recoverStalledJobs();

        verifyNoInteractions(jobs);

        otherReplica.unlock();
        service.recoverStalledJobs();

        verify(jobs, atLeastOnce()).findByStatusAndCreatedAtBefore(
                any(ArtistPdfJob.Status.class), any(OffsetDateTime.class));
    }

    /** The run at startup keeps the lock for a few seconds, so wait for it to be free. */
    private SimpleLock lockAsAnotherReplica() throws InterruptedException {
        Instant deadline = Instant.now().plusSeconds(30);
        Optional<SimpleLock> lock = Optional.empty();
        while (lock.isEmpty() && Instant.now().isBefore(deadline)) {
            lock = locks.lock(new LockConfiguration(
                    Instant.now(), "artistBioRecovery", Duration.ofMinutes(5), Duration.ZERO));
            if (lock.isEmpty()) Thread.sleep(200);
        }
        assertThat(lock).isPresent();
        return lock.orElseThrow();
    }
}
