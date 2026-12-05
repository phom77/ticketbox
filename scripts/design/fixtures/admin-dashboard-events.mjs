// API fixtures for the admin dashboard, events directory and event workspace screenshots.
// Used with: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-dashboard-events.mjs
const DAY = 86400000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const paged = (content, extra = {}) => ({
  content,
  totalElements: extra.totalElements ?? content.length,
  totalPages: extra.totalPages ?? 1,
  number: 0,
  page: 0,
  size: 100,
});

const organizations = [
  { id: "org-1", name: "Saigon Sound Collective", initialManagerId: "m1" },
  { id: "org-2", name: "TicketBox House", initialManagerId: "m2" },
  { id: "org-3", name: "HOZO Live", initialManagerId: "m3" },
  { id: "org-4", name: "Hanoi Philharmonic", initialManagerId: "m4" },
];

const eventBase = {
  description:
    "Two-night showcase of Vietnam's independent bands at Capital Studio, with full stage production and RFID gate check-in.",
  category: "Live concert",
  legacyConcertId: null,
  preparing: false,
  changesRequested: false,
  actionPerformanceId: null,
  changeReason: null,
  posterUrl: null,
  contentChangeInReview: false,
};
const events = [
  ["evt-1", "Saigon Indie Night 2026", "org-1", 2, 1, "LIVE", "ON_SALE"],
  ["evt-2", "Acoustic Rooftop Sessions", "org-2", 1, 2, "LIVE", "ON_SALE"],
  ["evt-3", "HOZO Music Festival", "org-3", 3, 3, "SCHEDULED", "ON_SALE"],
  ["evt-4", "Neon Symphony Orchestra", "org-4", 1, 8, "IN_REVIEW", "NOT_ON_SALE"],
  ["evt-5", "Winter Jazz Evenings", "org-2", 4, 12, "SCHEDULED", "SOLD_OUT"],
  ["evt-6", "Mekong Folk Revival", null, 1, null, "DRAFT", "NOT_ON_SALE"],
].map(([id, title, organizationId, performanceCount, days, lifecycle, sales]) => ({
  ...eventBase,
  id,
  title,
  organizationId,
  performanceCount,
  nextStartsAt: days === null ? null : iso(days * DAY),
  status: sales,
  lifecycle,
  sales,
}));

const venues = [
  ["Capital Studio", "Main hall"],
  ["Skyline Deck", "Rooftop"],
  ["Nguyen Hue Promenade", "Open air"],
];
const performancesFor = (event) =>
  Array.from({ length: event.performanceCount }, (_, index) => ({
    id: `${event.id}-p${index + 1}`,
    eventId: event.id,
    title: event.performanceCount > 1 ? `${event.title} - Day ${index + 1}` : event.title,
    organizationId: event.organizationId,
    legacyConcertId: null,
    venueName: venues[index % venues.length][0],
    spaceName: venues[index % venues.length][1],
    startsAt: iso(((event.nextStartsAt ? 1 : 30) + index) * DAY),
    endsAt: null,
    timezone: "Asia/Ho_Chi_Minh",
    status: event.status,
    salesSuspended: false,
    publicVisible: true,
    saleStartAt: iso(-20 * DAY),
    saleEndAt: iso((index + 3) * DAY),
    publicationStatus: "APPROVED",
    ticketingAcknowledged: true,
    checkinAcknowledged: true,
    lifecycle: event.lifecycle,
    sales: event.sales,
  }));
const allPerformances = events.slice(0, 5).flatMap(performancesFor);

const figures = (netSales, netTickets, orders, refunds) => ({
  ticketsSold: netTickets + 40,
  ticketsRefunded: 40,
  netTickets,
  orders,
  grossSales: netSales + refunds,
  refunds,
  netSales,
});
const scope = { type: "PLATFORM" };
const range = { from: "", to: "", timezone: "Asia/Ho_Chi_Minh", provisional: false };

function trend(url) {
  const hourly = url.searchParams.get("groupBy") === "hour";
  const span = Date.parse(url.searchParams.get("to") ?? "") - Date.parse(url.searchParams.get("from") ?? "");
  const days = Number.isFinite(span) && span > 0 ? Math.min(60, Math.round(span / DAY) + 1) : 7;
  const size = hourly ? 12 : days;
  const buckets = Array.from({ length: size }, (_, index) => {
    const sales = 18_000_000 + ((index * 7919) % 11) * 4_500_000;
    const start = new Date(now - (size - index) * (hourly ? 3600000 : DAY));
    return {
      start: start.toISOString().slice(0, 19),
      ...figures(sales, Math.round(sales / 650_000), Math.round(sales / 1_300_000), 1_200_000),
    };
  });
  return { groupBy: hourly ? "hour" : "day", ...range, buckets };
}

const orders = Array.from({ length: 8 }, (_, index) => ({
  id: `order-${index + 1}`,
  referenceCode: `TB-${48210 + index}`,
  concertId: "evt-1-p1",
  concertTitle: "Saigon Indie Night 2026",
  status: ["PAID", "PAID", "AWAITING_PAYMENT", "PAID", "EXPIRED", "PAID", "REFUNDED", "PAID"][index],
  totalAmount: 1_300_000 + index * 250_000,
  currency: index === 3 ? "USD" : "VND",
  paymentUrl: null,
  expiresAt: iso(DAY),
  createdAt: iso(-index * 7 * 3600000),
  items: [],
}));
if (orders[3]) orders[3].totalAmount = 85;

export function fixture(url) {
  const path = url.pathname;
  if (path === "/api/admin/organizations") return organizations;
  if (path === "/api/admin/sales/summary")
    return {
      scope,
      ...range,
      ...figures(612_400_000, 4812, 1940, 18_300_000),
      previous: { scope, ...range, ...figures(548_100_000, 4350, 1830, 21_900_000) },
    };
  if (path === "/api/admin/sales/trend") return trend(url);
  if (path === "/api/admin/sales/breakdown" && url.searchParams.get("by") === "organization")
    return {
      by: "organization",
      ...range,
      rows: [
        ["org-1", 3210, 288_000_000],
        ["org-3", 1475, 168_000_000],
        ["org-2", 1530, 156_400_000],
      ].map(([key, tickets, sales]) => ({ key, label: key, provisional: false, ...figures(sales, tickets, Math.round(tickets / 2.4), 0) })),
    };
  if (path === "/api/admin/sales/breakdown" && url.searchParams.get("by") === "provider")
    return {
      by: "provider",
      ...range,
      rows: [
        ["MOMO", 2580, 331_000_000],
        ["VNPAY", 1960, 252_400_000],
        ["MOCK", 272, 29_000_000],
      ].map(([key, tickets, sales]) => ({ key, label: key, provisional: false, ...figures(sales, tickets, Math.round(tickets / 2.4), 0) })),
    };
  if (path === "/api/admin/organizations/stats")
    return [
      { organizationId: "org-1", liveEvents: 2, orders: 1340, netSales: 288_000_000 },
      { organizationId: "org-2", liveEvents: 1, orders: 640, netSales: 156_400_000 },
      { organizationId: "org-3", liveEvents: 1, orders: 610, netSales: 168_000_000 },
      { organizationId: "org-4", liveEvents: 0, orders: 0, netSales: 0 },
    ];
  if (path === "/api/admin/sales/breakdown")
    return {
      by: "event",
      ...range,
      rows: [
        ["evt-1", "Saigon Indie Night 2026", 2846, 214_000_000],
        ["evt-3", "HOZO Music Festival", 1475, 168_000_000],
        ["evt-2", "Acoustic Rooftop Sessions", 620, 74_000_000],
        ["evt-5", "Winter Jazz Evenings", 910, 96_000_000],
        ["evt-4", "Neon Symphony Orchestra", 0, 0],
      ].map(([eventId, label, tickets, sales]) => ({
        eventId,
        label,
        provisional: false,
        ...figures(sales, tickets, Math.round(tickets / 2.4), 0),
      })),
    };
  if (path === "/api/admin/insights/sell-through") {
    const ids = url.searchParams.getAll("performanceIds");
    return ids.map((performanceId, index) => {
      const capacity = [3300, 675, 2300, 1200, 500][index % 5];
      const sold = Math.round(capacity * [0.86, 0.92, 0.64, 0.4, 1][index % 5]);
      return { performanceId, capacity, sold, held: 0, sellThrough: sold / capacity, soldLast7Days: [318, 94, 210, 60, 12][index % 5] * 7 };
    });
  }
  if (path === "/api/admin/insights/catalog")
    return {
      timezone: "Asia/Ho_Chi_Minh",
      from: "",
      to: "",
      groupBy: "DAY",
      generatedAt: new Date(now).toISOString(),
      eventsByLifecycle: { DRAFT: 6, IN_REVIEW: 2, CHANGES_REQUESTED: 1, SCHEDULED: 9, ON_SALE: 14, SOLD_OUT: 3, PAST: 27, CANCELLED: 2 },
      performancesByStatus: { DRAFT: 8, IN_REVIEW: 3, CHANGES_REQUESTED: 1, SCHEDULED: 18, ON_SALE: 31, SOLD_OUT: 5, PAST: 64, CANCELLED: 3 },
      totals: { events: 64, performances: 133, organizationsWithPublishedEvent: 11, upcomingPerformances: { next7Days: 12, next30Days: 41 } },
      series: [],
    };
  if (path === "/api/admin/insights/payment-health")
    return {
      from: "",
      to: "",
      timezone: "Asia/Ho_Chi_Minh",
      providers: [
        ["MOMO", 1145, 1045, 34, 1, 65],
        ["VNPAY", 892, 794, 36, 2, 60],
        ["MOCK", 106, 101, 3, 0, 2],
      ].map(([provider, initiated, ok, failed, unknown, abandoned]) => ({
        provider,
        initiated: { count: initiated, amount: 0 },
        succeeded: { count: ok, amount: 0 },
        failed: { count: failed, amount: 0 },
        unknown: { count: unknown, amount: 0 },
        abandoned: { count: abandoned, amount: 0 },
      })),
    };
  if (path === "/api/admin/v2/operations-report") {
    const status = url.searchParams.get("status");
    const size = Number(url.searchParams.get("size") ?? 100);
    if (status === "SOLD_OUT") return paged(allPerformances.filter((row) => row.sales === "SOLD_OUT"));
    const rows = status === "UPCOMING" ? allPerformances.slice(5) : allPerformances.slice(0, 5);
    const within24h = Date.parse(url.searchParams.get("to") ?? "") - Date.now() <= 25 * 3600000;
    const picked = within24h ? rows.slice(0, 3) : rows;
    return { ...paged(picked.slice(0, size)), totalElements: picked.length };
  }
  if (path === "/api/admin/v2/events") {
    const query = (url.searchParams.get("query") ?? "").toLowerCase();
    const organizationId = url.searchParams.get("organizationId");
    return paged(
      events.filter(
        (event) =>
          event.title.toLowerCase().includes(query) &&
          (!organizationId || event.organizationId === organizationId),
      ),
    );
  }
  const detail = path.match(/^\/api\/admin\/v2\/events\/([^/]+)$/);
  if (detail) {
    const event = events.find((item) => item.id === decodeURIComponent(detail[1])) ?? events[0];
    return { ...event, performances: performancesFor(event) };
  }
  if (path === "/api/admin/v2/review-directory") {
    const eventId = url.searchParams.get("eventId");
    if (eventId)
      return paged([
        { id: "r1", revision: "v1", model: "PERFORMANCE", eventId, performanceId: "p1", legacyConcertId: null, organizationId: "org-1", title: "Day 1", status: "RELEASED", submittedAt: iso(-20 * DAY), publishAt: iso(-18 * DAY), reason: null },
      ]);
    return paged([
      { submittedAt: iso(-27 * 3600000), title: "Neon Symphony Orchestra" },
      { submittedAt: iso(-4 * 3600000), title: "Winter Jazz Evenings" },
    ]);
  }
  if (path === "/api/admin/v2/event-content-revisions")
    return paged([{ submittedAt: iso(-50 * 3600000) }]);
  if (path === "/api/admin/v2/performance-disruption-requests")
    return [{ request: { requestedAt: iso(-3 * 3600000) } }];
  if (path === "/api/admin/refund-requests") return paged([{ createdAt: iso(-4 * DAY) }]);
  if (path.startsWith("/api/admin/business-settings/")) return [];
  if (path === "/api/admin/orders/support/queue") {
    const kind = url.searchParams.get("kind");
    return kind === "UNKNOWN_PAYMENT"
      ? paged([{ updatedAt: iso(-2 * 3600000) }, { updatedAt: iso(-9 * 3600000) }])
      : paged([]);
  }
  if (path === "/api/admin/orders") return orders;
  return undefined;
}
