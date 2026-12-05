// API fixtures for /admin/events/new: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-create-event.mjs /admin/events/new
const organizations = [
  { id: "org-1", name: "Saigon Sound Collective", initialManagerId: "m1", memberCount: 6, status: "ACTIVE", createdAt: "2026-03-02T08:00:00Z" },
  { id: "org-2", name: "TicketBox", initialManagerId: "m2", memberCount: 3, status: "ACTIVE", createdAt: "2026-01-12T08:00:00Z" },
  { id: "org-3", name: "HOZO Live", initialManagerId: "m3", memberCount: 0, status: "INACTIVE", createdAt: "2026-09-20T08:00:00Z" },
  { id: "org-4", name: "Hanoi Philharmonic", initialManagerId: "m4", memberCount: 11, status: "ACTIVE", createdAt: "2025-11-05T08:00:00Z" },
];

export function fixture(url) {
  if (url.pathname === "/api/admin/organizations") return organizations;
  return undefined;
}
