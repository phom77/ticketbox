// API fixtures for the buyer discovery and access screens, used by scripts/design/screenshot.mjs:
//   node scripts/design/screenshot.mjs --role=AUDIENCE --fixtures=scripts/design/fixtures/buyer-discover.mjs /notifications
// Shapes mirror the real responses (types in frontend/src/api/notifications.ts and auth). Event discovery,
// facets and event detail are not mocked here: point the dev server at a seeded Compose stack for those
// so the pages show real events in every sale state.

const hoursAgo = (hours) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

const notice = (index, eventType, subject, body, hours, read) => ({
  id: `notice-${index}`,
  channel: "APP",
  eventType,
  subject,
  body,
  status: "SENT",
  sentAt: hoursAgo(hours),
  readAt: read ? hoursAgo(hours - 1) : null,
  read,
  createdAt: hoursAgo(hours),
});

const notices = [
  notice(
    1,
    "PAYMENT_SUCCEEDED",
    "Your tickets are ready",
    "Order TB-2026-48210 is paid. Your tickets are in My Tickets.",
    0.2,
    false,
  ),
  notice(
    2,
    "TICKET_TRANSFER_OFFERED",
    "Lan Pham sent you a ticket",
    "Accept or decline the transfer before it expires.",
    1,
    false,
  ),
  notice(
    3,
    "CONCERT_REMINDER",
    "Doors open tonight",
    "Your event starts at 20:00. Doors open at 19:00.",
    3,
    true,
  ),
  notice(
    4,
    "EVENT_POSTPONED",
    "New date for your event",
    "The organizer moved the event to a later date. Your tickets stay valid.",
    30,
    true,
  ),
  notice(
    5,
    "ORDER_REFUNDED",
    "Refund issued",
    "Your refund was sent to the original payment method.",
    50,
    true,
  ),
  notice(
    6,
    "REFUND_REQUEST_APPROVED",
    "Refund request approved",
    "We approved your refund request for the cancelled event.",
    80,
    true,
  ),
  notice(
    7,
    "EVENT_CANCELLED",
    "Event cancelled",
    "The event was cancelled. We will refund your order.",
    120,
    true,
  ),
];

export function fixture(url) {
  if (url.pathname === "/api/auth/me")
    return {
      id: "buyer-1",
      email: "ha.nguyen@example.test",
      fullName: "Nguyen Thu Ha",
      role: "AUDIENCE",
    };
  if (url.pathname === "/api/notifications/unread-count") return { count: 2 };
  if (url.pathname === "/api/notifications") {
    const page = Number(url.searchParams.get("page") ?? 0);
    return {
      content: page === 0 ? notices : [],
      totalElements: notices.length,
      totalPages: 1,
      number: page,
      size: 50,
      first: page === 0,
      last: true,
    };
  }
  return undefined;
}
