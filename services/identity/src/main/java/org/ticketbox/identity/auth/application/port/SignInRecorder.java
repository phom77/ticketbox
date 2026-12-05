package org.ticketbox.identity.auth.application.port;

import java.util.UUID;

/** Stores the time of an account's successful sign-in. */
public interface SignInRecorder {
    void record(UUID accountId);
}
