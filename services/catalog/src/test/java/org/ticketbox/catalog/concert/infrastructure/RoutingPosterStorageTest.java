package org.ticketbox.catalog.concert.infrastructure;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.util.unit.DataSize;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.concert.application.port.PosterImageStore;
import org.ticketbox.catalog.concert.application.port.PosterStorage.StoredPoster;
import org.ticketbox.catalog.config.CloudinaryProperties;
import org.ticketbox.catalog.support.TestUpload;

class RoutingPosterStorageTest {
    private final Map<UUID, PosterImageStore.PosterImage> rows = new HashMap<>();
    private final CloudinaryPosterStorage cloudinary = mock(CloudinaryPosterStorage.class);
    private RoutingPosterStorage storage;

    @BeforeEach
    void setUp() {
        PosterImageStore images = new PosterImageStore() {
            public void save(UUID id, String type, byte[] content) {
                rows.put(id, new PosterImage(type, content));
            }

            public Optional<PosterImage> find(UUID id) {
                return Optional.ofNullable(rows.get(id));
            }

            public void delete(UUID id) {
                rows.remove(id);
            }
        };
        var properties = new CloudinaryProperties("", "", "", "folder", DataSize.ofMegabytes(5));
        storage = new RoutingPosterStorage(cloudinary, new DatabasePosterStorage(images, properties));
    }

    private static TestUpload png(byte[] body) {
        byte[] bytes = new byte[8 + body.length];
        System.arraycopy(new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A}, 0, bytes, 0, 8);
        System.arraycopy(body, 0, bytes, 8, body.length);
        return new TestUpload("file", "p.png", "image/png", bytes);
    }

    @Test
    void storesInTheDatabaseWhenCloudinaryIsNotConfigured() {
        when(cloudinary.isConfigured()).thenReturn(false);

        StoredPoster stored = storage.uploadEventPoster(UUID.randomUUID(), png(new byte[] {1, 2}));

        assertTrue(stored.secureUrl().startsWith("/api/v2/events/posters/"));
        UUID id = UUID.fromString(stored.secureUrl().substring("/api/v2/events/posters/".length()));
        assertEquals("db:" + id, stored.publicId());
        assertEquals("image/png", rows.get(id).contentType());
        assertArrayEquals(new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2}, rows.get(id).content());
    }

    @Test
    void legacyConcertPostersUseTheSameFallback() {
        when(cloudinary.isConfigured()).thenReturn(false);
        assertEquals(1, storeAndCount());
    }

    private int storeAndCount() {
        storage.upload(UUID.randomUUID(), png(new byte[] {3}));
        return rows.size();
    }

    @Test
    void usesCloudinaryWhenConfigured() {
        when(cloudinary.isConfigured()).thenReturn(true);
        UUID event = UUID.randomUUID();
        var remote = new StoredPoster("https://cdn/x.png", "folder/x");
        var file = png(new byte[] {1});
        when(cloudinary.uploadEventPoster(event, file)).thenReturn(remote);

        assertEquals(remote, storage.uploadEventPoster(event, file));
        assertTrue(rows.isEmpty());
    }

    @Test
    void rejectsSpoofedTypesAndOversizedFiles() {
        when(cloudinary.isConfigured()).thenReturn(false);
        var spoofed = new TestUpload("file", "p.png", "image/png", "not-an-image".getBytes());
        assertThrows(AppException.class, () -> storage.upload(UUID.randomUUID(), spoofed));
        var gif = new TestUpload("file", "p.gif", "image/gif", new byte[] {1, 2, 3});
        assertThrows(AppException.class, () -> storage.upload(UUID.randomUUID(), gif));
        var huge = new TestUpload("file", "p.png", "image/png", new byte[5 * 1024 * 1024 + 1]);
        assertThrows(AppException.class, () -> storage.upload(UUID.randomUUID(), huge));
        assertTrue(rows.isEmpty());
    }

    @Test
    void deletesOwnImagesLocallyAndOthersThroughCloudinary() {
        when(cloudinary.isConfigured()).thenReturn(false);
        StoredPoster stored = storage.upload(UUID.randomUUID(), png(new byte[] {1}));

        storage.deleteBestEffort(stored.publicId());
        assertFalse(rows.containsKey(UUID.fromString(stored.publicId().substring(3))));

        storage.deleteBestEffort("folder/remote");
        verify(cloudinary).deleteBestEffort("folder/remote");
    }
}
