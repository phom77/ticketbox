// API fixtures for the Organizer workspace shell, dashboard and access-state screenshots.
// ORG_FIXTURE selects the membership set: full (default), events (EVENTS only, another org has FINANCE),
// support (admin acting as support) or none (no memberships).
//   ORG_FIXTURE=full node scripts/design/screenshot.mjs --role=ORGANIZER \
//     --fixtures=scripts/design/fixtures/organizer-shell.mjs /organizer
const DAY = 86400000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const mode = process.env.ORG_FIXTURE ?? "full";
const ALL = ["MEMBERS", "EVENTS", "FINANCE", "ADMISSION"];

const memberships = {
  full: [
    { id: "org-1", name: "Saigon Sound Collective", grants: ALL },
    { id: "org-2", name: "HOZO Live", grants: ["EVENTS"] },
  ],
  events: [
    { id: "org-2", name: "HOZO Live", grants: ["EVENTS"] },
    { id: "org-1", name: "Saigon Sound Collective", grants: ["FINANCE", "EVENTS"] },
  ],
  support: [
    { id: "org-1", name: "Saigon Sound Collective", grants: ALL, support: true },
    { id: "org-2", name: "HOZO Live", grants: ALL, support: true },
  ],
  none: [],
}[mode];
const grants = (memberships[0] ?? { grants: [] }).grants;
const finance = grants.includes("FINANCE");

const page = (content, totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: 1,
  number: 0,
  page: 0,
  size: 20,
});
const figures = (tickets, orders) => ({
  ticketsSold: tickets + 12,
  ticketsRefunded: 12,
  netTickets: tickets,
  orders,
  ...(finance
    ? { grossSales: tickets * 650000 + 7800000, refunds: 7800000, netSales: tickets * 650000 }
    : {}),
});
const eventRow = (id, title, status, extra = {}) => ({
  id,
  title,
  description: null,
  category: "Live concert",
  organizationId: "org-1",
  legacyConcertId: null,
  performanceCount: 2,
  preparing: status === "DRAFT",
  changesRequested: status === "CHANGES_REQUESTED",
  nextStartsAt: iso(9 * DAY),
  actionPerformanceId: id + "-p1",
  changeReason: null,
  posterUrl: null,
  status,
  contentChangeInReview: false,
  lifecycle: "LIVE",
  sales: "ON_SALE",
  ...extra,
});
const onSale = [
  ["p1", "e1", "Saigon Indie Night 2026", 4, 1180, 1500],
  ["p2", "e2", "Acoustic Rooftop Sessions", 9, 240, 400],
].map(([performanceId, eventId, title, days, netTickets, capacity]) => ({
  performanceId,
  eventId,
  title,
  startsAt: iso(days * DAY),
  netTickets,
  capacity,
  sellThrough: netTickets / capacity,
}));

export function fixture(url) {
  const path = url.pathname;
  const params = url.searchParams;
  if (path === "/api/organizations") return memberships;
  if (path === "/api/organizer/manage/v2/event-directory") {
    const status = params.get("status");
    if (status === "CHANGES_REQUESTED")
      return page(
        params.get("size") === "1"
          ? []
          : [eventRow("e3", "Winter Jazz Evenings", status, { changeReason: "Update the venue map" })],
        2,
      );
    if (status === "PREPARING") return page([eventRow("e4", "Mekong Folk Revival", "DRAFT")]);
    return page([eventRow("e1", "Saigon Indie Night 2026", "LIVE")]);
  }
  if (path === "/api/organizer/manage/refund-requests") return page([], 4);
  if (path === "/api/organizer/sales/summary")
    return {
      scope: { type: "ORGANIZATION", name: "Saigon Sound Collective" },
      from: iso(-7 * DAY),
      to: iso(0),
      timezone: "Asia/Ho_Chi_Minh",
      provisional: false,
      ...figures(params.get("from") && now - Date.parse(params.get("from")) < 2 * DAY ? 38 : 264, 21),
    };
  if (path === "/api/organizer/sales/on-sale") return onSale;
  if (path === "/api/organizer/sales/upcoming") return onSale;
  if (path === "/api/organizer/exchange-rate/usd") return null;
  if (path.endsWith("/invitations/email")) return [];
  if (path.endsWith("/checkin-summary"))
    return {
      concertId: path.split("/")[4],
      totalTickets: 1180,
      validTickets: 900,
      usedTickets: 280,
      cancelledTickets: 0,
      transferredTickets: 0,
      checkedIn: 280,
      onlineCheckins: 260,
      offlineCheckins: 20,
      latestCheckedAt: iso(-3600000),
      datasetUpdatedAt: iso(-60000),
      gates: [],
      guestsTotal: 0,
      guestsCheckedIn: 0,
    };
  return undefined;
}
