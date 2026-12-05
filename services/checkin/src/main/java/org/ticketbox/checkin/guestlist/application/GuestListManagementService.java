package org.ticketbox.checkin.guestlist.application;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.ticketbox.checkin.application.error.AppException;
import org.ticketbox.checkin.application.error.ErrorCode;
import org.ticketbox.checkin.guestlist.application.dto.GuestListEntryRequest;
import org.ticketbox.checkin.guestlist.domain.GuestList;
import org.ticketbox.checkin.guestlist.domain.PhoneNormalizer;
import org.ticketbox.checkin.guestlist.application.dto.GuestListEntryResponse;
import org.ticketbox.checkin.guestlist.application.port.GuestListRepository;

import java.time.OffsetDateTime;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class GuestListManagementService {

    private final GuestListRepository guestListRepository;
    private final GuestListAccessService accessService;
    private final PhoneNormalizer phoneNormalizer;

    public GuestListManagementService(
            GuestListRepository guestListRepository,
            GuestListAccessService accessService,
            PhoneNormalizer phoneNormalizer) {
        this.guestListRepository = guestListRepository;
        this.accessService = accessService;
        this.phoneNormalizer = phoneNormalizer;
    }

    /**
     * Adds one guest with the same field rules as a CSV import row. A phone already on the list is refused
     * (an import row would overwrite it) so a manual entry never silently replaces another guest.
     */
    @Transactional
    public GuestListEntryResponse add(UUID concertId, UUID organizationId, GuestListEntryRequest request) {
        accessService.requireAccess(concertId, organizationId, false);
        String phone = phoneNormalizer.normalize(request.phone());
        String fullName = trimToNull(request.fullName());
        String category = trimToNull(request.category());
        String sponsor = trimToNull(request.sponsor());
        String notes = trimToNull(request.notes());
        if (phone == null) invalid("error.guest.phone-invalid");
        if (fullName == null) invalid("error.guest.full-name-required");
        if (fullName.length() > 255) invalid("error.guest.full-name-too-long");
        if (category != null && category.length() > 100) invalid("error.guest.category-too-long");
        if (sponsor != null && sponsor.length() > 255) invalid("error.guest.sponsor-too-long");
        if (guestListRepository.findByConcertIdAndPhone(concertId, phone).isPresent()) {
            throw new AppException(ErrorCode.CONFLICT, "error.guest.duplicate-phone");
        }
        GuestList guest = new GuestList();
        guest.setConcertId(concertId);
        guest.setPhone(phone);
        guest.setFullName(fullName);
        guest.setCategory(category);
        guest.setSponsorName(sponsor);
        guest.setNotes(notes);
        guest.setActive(true);
        guest.setImportedAt(OffsetDateTime.now());
        try {
            guestListRepository.save(guest);
            guestListRepository.flush();
        } catch (org.springframework.dao.DataIntegrityViolationException race) {
            throw new AppException(ErrorCode.CONFLICT, "error.guest.duplicate-phone");
        }
        return toResponse(guest);
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static void invalid(String messageKey) {
        throw new AppException(ErrorCode.INVALID_REQUEST, messageKey);
    }

    private static GuestListEntryResponse toResponse(GuestList guest) {
        return new GuestListEntryResponse(
                guest.getId(), guest.getConcertId(), guest.getPhone(), guest.getFullName(),
                guest.getCategory(), guest.getSponsorName(), guest.getNotes(), guest.isActive(),
                guest.getImportedAt(), guest.getBatchFile(), guest.getCheckedInAt(), guest.getCheckinGate());
    }

    public Page<GuestListEntryResponse> list(
            UUID concertId, UUID userId, boolean admin, Pageable pageable) {
        return list(concertId, userId, admin, null, false, pageable);
    }

    public Page<GuestListEntryResponse> list(UUID concertId, UUID userId, boolean admin,
            String query, boolean activeOnly, Pageable pageable) {
        accessService.requireAccess(concertId, userId, admin);
        return guestListRepository
                .search(concertId, query == null ? "" : query.strip(), activeOnly, pageable)
                .map(GuestListManagementService::toResponse);
    }
}
