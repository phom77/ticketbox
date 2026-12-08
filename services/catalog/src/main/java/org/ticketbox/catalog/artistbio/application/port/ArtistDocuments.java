package org.ticketbox.catalog.artistbio.application.port;

import org.ticketbox.catalog.application.port.Upload;

import java.util.UUID;

/**
 * Stored artist biography PDFs. A reference is opaque to use cases: it is what the job records and
 * what the storage adapter reads back.
 */
public interface ArtistDocuments {
    StoredArtistPdf store(UUID concertId, Upload file);

    /** Stores under `events/<eventId>` so event and concert ids can never share a directory. */
    StoredArtistPdf storeForEvent(UUID eventId, Upload file);

    /** Rejects a reference outside this storage. */
    boolean exists(String reference);

    /** Rejects a reference outside this storage. */
    byte[] read(String reference);

    /** Does nothing for a reference outside this storage. */
    void deleteQuietly(String reference);
}
