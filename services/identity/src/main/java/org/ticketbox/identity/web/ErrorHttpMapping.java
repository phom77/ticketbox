package org.ticketbox.identity.web;

import org.springframework.http.HttpStatus;
import org.ticketbox.identity.application.error.ErrorCode;

public final class ErrorHttpMapping {
    private ErrorHttpMapping() {}

    public static HttpStatus status(ErrorCode code) {
        return switch (code) {
            case INVALID_REQUEST -> HttpStatus.BAD_REQUEST;
            case VALIDATION_FAILED -> HttpStatus.BAD_REQUEST;
            case UNAUTHENTICATED -> HttpStatus.UNAUTHORIZED;
            case FORBIDDEN -> HttpStatus.FORBIDDEN;
            case CONFLICT -> HttpStatus.CONFLICT;
            case RESOURCE_NOT_FOUND -> HttpStatus.NOT_FOUND;
            case INTERNAL_SERVER_ERROR -> HttpStatus.INTERNAL_SERVER_ERROR;
            case SELF_DEACTIVATION, LAST_MANAGER -> HttpStatus.CONFLICT;
            case EMAIL_ALREADY_EXISTS -> HttpStatus.CONFLICT;
            case IMAGE_STORAGE_UNAVAILABLE -> HttpStatus.SERVICE_UNAVAILABLE;
        };
    }
}
