package org.ticketbox.catalog.concert.infrastructure;

import java.io.IOException;
import java.util.Set;
import org.ticketbox.catalog.application.error.AppException;
import org.ticketbox.catalog.application.error.ErrorCode;
import org.ticketbox.catalog.application.port.Upload;

/** Size, declared type and magic-byte checks shared by the poster storage adapters. */
final class PosterUploads {
    private static final Set<String> ALLOWED_CONTENT_TYPES = Set.of("image/jpeg", "image/png", "image/webp");

    private PosterUploads() {}

    static byte[] validateAndRead(Upload file, long maxBytes) {
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.poster.required");
        }
        if (file.getSize() > maxBytes) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.poster.too-large");
        }
        if (!ALLOWED_CONTENT_TYPES.contains(file.getContentType())) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.poster.unsupported-type");
        }
        try {
            byte[] bytes = file.getBytes();
            if (!matchesSignature(bytes, file.getContentType())) {
                throw new AppException(ErrorCode.INVALID_REQUEST, "error.poster.type-mismatch");
            }
            return bytes;
        } catch (IOException exception) {
            throw new AppException(ErrorCode.INVALID_REQUEST, "error.poster.read-failed");
        }
    }

    private static boolean matchesSignature(byte[] bytes, String contentType) {
        return switch (contentType) {
            case "image/jpeg" -> bytes.length >= 3
                    && unsigned(bytes[0]) == 0xFF
                    && unsigned(bytes[1]) == 0xD8
                    && unsigned(bytes[2]) == 0xFF;
            case "image/png" -> bytes.length >= 8
                    && unsigned(bytes[0]) == 0x89
                    && bytes[1] == 0x50
                    && bytes[2] == 0x4E
                    && bytes[3] == 0x47
                    && bytes[4] == 0x0D
                    && bytes[5] == 0x0A
                    && bytes[6] == 0x1A
                    && bytes[7] == 0x0A;
            case "image/webp" -> bytes.length >= 12
                    && bytes[0] == 'R'
                    && bytes[1] == 'I'
                    && bytes[2] == 'F'
                    && bytes[3] == 'F'
                    && bytes[8] == 'W'
                    && bytes[9] == 'E'
                    && bytes[10] == 'B'
                    && bytes[11] == 'P';
            default -> false;
        };
    }

    private static int unsigned(byte value) {
        return value & 0xFF;
    }
}
