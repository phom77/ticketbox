// API fixtures for the admin Settings and Notifications screenshots.
// Used with: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-settings-notifications.mjs
const HOUR = 3600000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const num = (key, value, min, max, extra = {}) => ({ key, value, default: value, min, max, ...extra });
const settings = {
  ticketing: [
    num("order.unpaidExpiry", 15, 5, 60),
    num("queue.shoppingSession", 10, 5, 30),
    num("queue.openBefore", 1, 0, 24),
    num("queue.admissionCapacity", 50, 1, 500),
    num("queue.globalAdmissionCapacity", 500, 1, 5000),
    num("refunds.escalationDays", 3, 1, 30, { updatedBy: "Minh Tran", updatedAt: iso(-30 * HOUR) }),
  ],
  notification: [
    { key: "email.senderName", value: "TicketBox", default: "TicketBox", maxLength: 80 },
    { key: "email.senderAddress", value: "no-reply@ticketbox.example", default: "", maxLength: 254 },
  ],
  catalog: [
    { key: "site.supportUrl", value: "https://help.ticketbox.example", default: "", maxLength: 300 },
    { key: "site.termsUrl", value: "", default: "", maxLength: 300 },
  ],
};
const checks = {
  identity: ["PASSWORD_RESET:OK", "LOGO_STORAGE:OK"],
  catalog: ["POSTER_STORAGE:OK", "ARTIST_BIO_AI:NOT_CONFIGURED"],
  notification: ["EMAIL_DELIVERY:DEGRADED"],
  payment: ["PAYMENT_PROVIDER_MOCK:OK", "PAYMENT_PROVIDER_MOMO:OK", "PAYMENT_PROVIDER_VNPAY:NOT_CONFIGURED"],
};
const base = { body: "", sentAt: null, readAt: null, read: false };
const mk = (id, eventType, subject, channel, status, ref, minutesAgo, lastError) => ({
  ...base, id, eventType, subject, channel, status, referenceId: ref, lastError, createdAt: iso(-minutesAgo * 60000),
});
const notifications = [
  mk("n1", "PAYMENT_SUCCEEDED", "Your tickets for HOZO Music Festival", "EMAIL", "FAILED", "r1", 12, "Mailbox full"),
  mk("n2", "PAYMENT_SUCCEEDED", "Your tickets for HOZO Music Festival", "APP", "SENT", "r1", 12),
  mk("n3", "ORDER_REFUNDED", "Refund issued for TB-48210", "EMAIL", "SENT", "r2", 95),
  mk("n4", "EVENT_POSTPONED", "Acoustic Rooftop Sessions moved to a new date", "EMAIL", "FAILED", "r3", 240, "Recipient address rejected"),
  mk("n5", "EVENT_POSTPONED", "Acoustic Rooftop Sessions moved to a new date", "APP", "PENDING", "r3", 240),
  mk("n6", "CONCERT_REMINDER", "Reminder: Saigon Indie Night tomorrow", "EMAIL", "SENT", "r4", 600),
];

export function fixture(url) {
  const path = url.pathname;
  const business = path.match(/^\/api\/admin\/business-settings\/(.+)$/);
  if (business) return settings[business[1]];
  const status = path.match(/^\/api\/admin\/system-status\/(.+)$/);
  if (status)
    return { service: status[1], checks: checks[status[1]].map((entry) => { const [code, state] = entry.split(":"); return { code, state }; }) };
  if (path === "/api/admin/exchange-rates/usd")
    return {
      current: { vndPerUsd: 25400, effectiveFrom: "2026-12-01" },
      history: [
        { id: "x2", vndPerUsd: 25400, effectiveFrom: "2026-12-01", createdAt: iso(-100 * HOUR) },
        { id: "x1", vndPerUsd: 25150, effectiveFrom: "2026-10-01", createdAt: iso(-1500 * HOUR) },
      ],
    };
  if (path === "/api/admin/notifications")
    return { content: notifications, totalElements: notifications.length, totalPages: 1, number: 0, page: 0, size: 50 };
  return undefined;
}
