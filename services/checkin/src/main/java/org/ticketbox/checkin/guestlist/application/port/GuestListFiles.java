package org.ticketbox.checkin.guestlist.application.port;

import org.ticketbox.checkin.application.port.Upload;

import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Guest-list CSV files and error reports. A reference is opaque to callers: it is what the batch log
 * records and what the storage adapter reads back.
 */
public interface GuestListFiles {
    /** A file waiting for the scheduled import. */
    record IncomingFile(UUID concertId, String reference, String fileName) {}

    String storeUpload(UUID concertId, Upload file) throws IOException;

    String storeScheduledUpload(UUID concertId, Upload file) throws IOException;

    /** CSV files in the incoming area that have been unchanged for the stable age. */
    List<IncomingFile> stableIncomingFiles(Instant now) throws IOException;

    /** Moves an incoming file to processing. Fails when another worker already claimed it. */
    String claimScheduledFile(UUID concertId, String source) throws IOException;

    String archive(String source, UUID concertId, boolean partial) throws IOException;

    String quarantine(String source, UUID concertId) throws IOException;

    void deleteQuietly(String reference);

    boolean exists(String reference) throws IOException;

    InputStream open(String reference) throws IOException;

    long size(String reference) throws IOException;

    String checksum(String reference) throws IOException;

    /** Returns the reference of the written report. */
    String writeErrorReport(UUID concertId, UUID batchLogId, boolean failed, byte[] content)
            throws IOException;
}
