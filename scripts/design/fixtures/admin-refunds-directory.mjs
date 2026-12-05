// API fixtures for the admin refund requests, organizations and users screenshots.
// Used with: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-refunds-directory.mjs
const DAY = 86400000;
const HOUR = 3600000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const paged = (content, size = 20) => ({
  content,
  totalElements: content.length,
  totalPages: 1,
  number: 0,
  page: 0,
  size,
});

const organizations = [
  ["org-1", "Saigon Sound Collective", "ACTIVE", 6, 400],
  ["org-2", "TicketBox House", "ACTIVE", 4, 320],
  ["org-3", "HOZO Live", "ACTIVE", 9, 210],
  ["org-4", "Hanoi Philharmonic", "INACTIVE", 2, 90],
].map(([id, name, status, memberCount, days]) => ({
  id,
  name,
  status,
  memberCount,
  initialManagerId: "m-" + id,
  createdAt: iso(-days * DAY),
}));
const stats = [
  { organizationId: "org-1", liveEvents: 2, orders: 1340, netSales: 288_000_000 },
  { organizationId: "org-2", liveEvents: 1, orders: 640, netSales: 156_400_000 },
  { organizationId: "org-3", liveEvents: 1, orders: 610, netSales: 168_000_000 },
  { organizationId: "org-4", liveEvents: 0, orders: 0, netSales: 0 },
];
const applications = [
  { id: "a1", organizationName: "Da Nang Beats", managerName: "Linh Pham", email: "linh@danangbeats.example", firstEvent: "Beach Opening Night", organizationId: null, activationPending: false },
  { id: "a2", organizationName: "Hue Heritage Stage", managerName: "Quang Le", email: "quang@huestage.example", firstEvent: "Royal Evenings", organizationId: "org-9", activationPending: true },
];
const members = [
  { accountId: "u1", grants: ["MEMBERS", "EVENTS", "FINANCE"], active: true, email: "an@saigonsound.example", fullName: "An Nguyen", role: "ORGANIZER" },
  { accountId: "u2", grants: ["EVENTS"], active: true, email: "binh@saigonsound.example", fullName: "Binh Tran", role: "ORGANIZER" },
  { accountId: "u3", grants: [], active: false, email: "chi@saigonsound.example", fullName: "Chi Vo", role: "AUDIENCE" },
];

const people = [
  ["u-admin", "Minh Tran", "ADMIN", true, -2 * HOUR, []],
  ["u-2", "Lan Pham", "ORGANIZER", true, -5 * HOUR, ["Saigon Sound Collective", "HOZO Live", "TicketBox House"]],
  ["u-3", "Duc Hoang", "STAFF", true, -3 * DAY, ["HOZO Live"]],
  ["u-4", "Mai Nguyen", "AUDIENCE", true, -9 * DAY, []],
  ["u-5", "Old Account", "STAFF", false, -120 * DAY, []],
].map(([id, fullName, role, active, signIn, orgs]) => ({
  id,
  fullName,
  email: fullName.toLowerCase().replace(/ /g, ".") + "@example.test",
  phone: null,
  role,
  active,
  isActive: active,
  lastSignInAt: iso(signIn),
  organizations: orgs.map((name, index) => ({ id: "o" + index, name, role: ["MANAGER", "STAFF", "MEMBER"][index % 3] })),
  organizationCount: orgs.length,
}));

const refunds = [
  ["r1", "TB-48210", "Saigon Indie Night 2026", 2_600_000, "VND", "buyer1@example.test", "MOMO", "Cannot attend because of travel", -4 * DAY],
  ["r2", "TB-48224", "HOZO Music Festival", 1_300_000, "VND", "buyer2@example.test", "VNPAY", "Duplicate purchase", -30 * HOUR],
  ["r3", "TB-48231", "Acoustic Rooftop Sessions", 85, "USD", "buyer3@example.test", "MOCK", "Wrong date selected", -3 * HOUR],
].map(([id, ref, title, amount, currency, buyerEmail, provider, reason, created]) => ({
  id,
  orderId: "order-" + id,
  orderReference: ref,
  concertId: "c-" + id,
  concertTitle: title,
  amount,
  currency,
  buyerEmail,
  provider,
  status: "REQUESTED",
  origin: "BUYER",
  reason,
  createdAt: iso(created),
  awaitingCase: false,
}));

export function fixture(url) {
  const path = url.pathname;
  if (path === "/api/admin/organizations") return organizations;
  if (path === "/api/admin/organizations/stats") return stats;
  if (path === "/api/admin/organizations/applications") return applications;
  const org = path.match(/^\/api\/admin\/organizations\/([^/]+)\/(.+)$/);
  if (org) {
    if (org[2] === "members") return members;
    if (org[2] === "invitations/email") return [];
    if (org[2] === "support-sessions")
      return [{ id: "s1", adminId: "admin-1", adminName: "Minh Tran", adminEmail: "admin@example.test", startedAt: iso(-2 * DAY), lastSeenAt: iso(-2 * DAY + HOUR) }];
    if (org[2] === "profile")
      return { contactEmail: "hello@saigonsound.example", contactPhone: "+84 28 1234 5678", website: "https://saigonsound.example", legalName: "Saigon Sound Collective JSC", taxCode: "0312345678", billingAddress: "12 Nguyen Hue, District 1, Ho Chi Minh City", reportingTimezone: "Asia/Ho_Chi_Minh", reportingCurrency: "VND" };
    if (org[2] === "sales-permission")
      return { enabled: true, effective: true, updatedAt: iso(-10 * DAY), updatedBy: "Minh Tran" };
  }
  if (path === "/api/admin/v2/events") return paged([]);
  if (path === "/api/admin/users") return paged(people);
  if (path === "/api/admin/refund-requests") return paged(refunds);
  return undefined;
}
