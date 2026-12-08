package org.ticketbox.catalog.artistbio.infrastructure;

import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.application.port.Upload;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Set;

/** Checks shared by the artist PDF storage adapters. */
final class ArtistPdfUploads {

    private static final Set<String> ALLOWED_CONTENT_TYPES =
            Set.of("application/pdf", "application/octet-stream");

    record Pdf(byte[] content, String originalFileName, String checksum) {}

    private ArtistPdfUploads() {}

    static Pdf read(Upload file, long maxBytes) {
        validateMetadata(file, maxBytes);
        byte[] content;
        try (InputStream input = file.getInputStream()) {
            content = input.readAllBytes();
        } catch (IOException ex) {
            throw saveFailed();
        }
        requirePdfMagic(content);
        return new Pdf(content, safeOriginalName(file.getOriginalFilename()), checksum(content));
    }

    static AppException saveFailed() {
        return new AppException(
                ErrorCode.INTERNAL_SERVER_ERROR, "error.artist-bio.pdf-save-failed");
    }

    static AppException readFailed() {
        return new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-read-failed");
    }

    static AppException invalidPath() {
        return new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-path-invalid");
    }

    private static void validateMetadata(Upload file, long maxBytes) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-required");
        }
        String name = file.getOriginalFilename();
        if (name == null || !name.toLowerCase(Locale.ROOT).endsWith(".pdf")) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-extension");
        }
        String contentType = file.getContentType();
        if (contentType != null
                && !contentType.isBlank()
                && !ALLOWED_CONTENT_TYPES.contains(contentType.toLowerCase(Locale.ROOT))) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-content-type");
        }
        if (file.getSize() > maxBytes) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-too-large");
        }
    }

    private static void requirePdfMagic(byte[] content) {
        if (content.length < 5
                || !"%PDF-".equals(new String(content, 0, 5, StandardCharsets.US_ASCII))) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.artist-bio.pdf-invalid");
        }
    }

    private static String checksum(byte[] content) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is not available", ex);
        }
    }

    private static String safeOriginalName(String name) {
        String normalized = name == null ? "" : name.replace('\\', '/');
        String fileName = normalized.substring(normalized.lastIndexOf('/') + 1);
        String sanitized = fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        return sanitized.isBlank() ? "artist-profile.pdf" : sanitized;
    }
}
