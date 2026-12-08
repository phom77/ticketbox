package org.ticketbox.checkin.guestlist.infrastructure.batch;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.ticketbox.checkin.config.GuestListImportProperties;
import org.ticketbox.checkin.guestlist.application.port.GuestListFiles.IncomingFile;
import org.ticketbox.checkin.support.TestUpload;

import java.nio.file.Path;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

class GuestListFileStorageTest {

    @TempDir Path root;

    @Test
    void queuedFileIsScannedClaimedAndArchived() throws Exception {
        GuestListImportProperties properties = new GuestListImportProperties();
        properties.setRootDir(root.toString());
        properties.setStableAge(Duration.ZERO);
        GuestListFileStorage storage = new GuestListFileStorage(properties);
        storage.initialize();
        UUID concertId = UUID.randomUUID();
        String queued =
                storage.storeScheduledUpload(
                        concertId,
                        new TestUpload("file", "guests.csv", "text/csv", new byte[] {'a'}));

        assertThat(storage.stableIncomingFiles(Instant.now().plusSeconds(1)))
                .containsExactly(
                        new IncomingFile(
                                concertId,
                                queued,
                                Path.of(queued).getFileName().toString()));

        String claimed = storage.claimScheduledFile(concertId, queued);
        String archived = storage.archive(claimed, concertId, false);

        assertThat(storage.exists(queued)).isFalse();
        assertThat(storage.exists(claimed)).isFalse();
        assertThat(Path.of(archived))
                .startsWith(root.resolve("archive/success/" + concertId))
                .hasContent("a");
    }
}
