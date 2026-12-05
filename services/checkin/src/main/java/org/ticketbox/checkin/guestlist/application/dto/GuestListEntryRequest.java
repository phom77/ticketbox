package org.ticketbox.checkin.guestlist.application.dto;

/** One guest to add by hand; the fields follow the CSV columns phone, full_name, category, sponsor_name, notes. */
public record GuestListEntryRequest(
        String phone, String fullName, String category, String sponsor, String notes) {}
