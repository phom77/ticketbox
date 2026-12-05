// API fixtures for the Organizer Reports screens (Sales, Operations, Reconciliation, Statements).
// Shapes mirror frontend/src/api/{sales,operations,reconciliation,statements}.ts.
// ORG_FIXTURE=full (default, all grants) or events (EVENTS only: no money, no finance views).
//   node scripts/design/screenshot.mjs --role=ORGANIZER --fixtures=scripts/design/fixtures/organizer-reports.mjs \
//     "/organizer/reports?view=sales" "/organizer/reports?view=operations" \
//     "/organizer/reports?view=reconciliation" "/organizer/reports?view=statements"
const DAY = 86400000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const dayOf = (offsetMs) => iso(offsetMs).slice(0, 10);
const mode = process.env.ORG_FIXTURE ?? "full";
const finance = mode === "full";
const grants = finance
  ? ["MEMBERS", "EVENTS", "FINANCE", "ADMISSION"]
  : ["EVENTS"];

const money = (tickets, refunded) =>
  finance
    ? {
        grossSales: (tickets + refunded) * 650000,
        refunds: refunded * 650000,
        netSales: tickets * 650000,
      }
    : {};
const figures = (net, refunded, orders) => ({
  ticketsSold: net + refunded,
  ticketsRefunded: refunded,
  netTickets: net,
  orders,
  ...money(net, refunded),
});
const performances = [
  ["p1", "e1", "Saigon Indie Night 2026", "Night 1", 4, 1180, 1500],
  ["p2", "e1", "Saigon Indie Night 2026", "Night 2", 5, 960, 1500],
  ["p3", "e2", "Acoustic Rooftop Sessions", "Evening set", 9, 240, 400],
];
const page = (content, extra = {}) => ({
  content,
  totalElements: content.length,
  totalPages: 1,
  number: 0,
  page: 0,
  size: 20,
  ...extra,
});
const operationsRow = (id, eventId, title, status, extra = {}) => ({
  id,
  eventId,
  title,
  organizationId: "org-1",
  legacyConcertId: null,
  venueName: "Capital Studio",
  spaceName: "Main hall",
  startsAt: iso(4 * DAY),
  endsAt: iso(4 * DAY + 3 * 3600000),
  timezone: "Asia/Ho_Chi_Minh",
  status,
  salesSuspended: false,
  publicVisible: true,
  saleStartAt: iso(-10 * DAY),
  saleEndAt: iso(4 * DAY),
  publicationStatus: "RELEASED",
  ticketingAcknowledged: true,
  checkinAcknowledged: true,
  lifecycle: "LIVE",
  sales: "ON_SALE",
  ...extra,
});
const reconRow = (n, state, order, extra = {}) => ({
  intentId: "i" + n,
  orderId: "o" + n,
  referenceCode: "TB-" + (1000 + n),
  organizationId: "org-1",
  concertTitle: n % 2 ? "Saigon Indie Night 2026" : "Acoustic Rooftop Sessions",
  provider: n % 2 ? "MOMO" : "VNPAY",
  paymentState: state,
  orderStatus: order,
  requestedAmount: 1300000,
  transactionId: state === "CREATED" ? null : "TX" + (900000 + n),
  collectedAmount: state === "SUCCEEDED" ? 1300000 : null,
  attemptedAt: iso(-n * 3600000 * 5),
  verifiedAt: state === "SUCCEEDED" ? iso(-n * 3600000 * 5 + 60000) : null,
  refundAmount: n === 3 ? 650000 : null,
  refundReference: n === 3 ? "RF-77" : null,
  receivedAt: state === "SUCCEEDED" ? iso(-n * 3600000 * 5 + 120000) : null,
  ...extra,
});
const statementTotals = (net, unreconciled) => ({
  grossSales: net + 1300000,
  refunds: 1300000,
  netSales: net,
  saleOrders: 120,
  refundOrders: 2,
  ticketsSold: 800,
  ticketsRefunded: 2,
  verifiedCollected: net,
  verifiedRefunded: 1300000,
  unreconciledOrders: unreconciled,
});

export function fixture(url) {
  const path = url.pathname;
  const params = url.searchParams;
  if (path === "/api/organizations")
    return [{ id: "org-1", name: "Saigon Sound Collective", grants }];
  if (path.endsWith("/profile"))
    return {
      displayName: "Saigon Sound Collective",
      legalName: "Saigon Sound Collective Co., Ltd.",
      taxCode: "0312345678",
      billingAddress: "1 Nguyen Hue, District 1, Ho Chi Minh City",
      reportingTimezone: "Asia/Ho_Chi_Minh",
      reportingCurrency: "VND",
    };
  if (path === "/api/organizer/sales/summary") {
    const base = {
      scope: { type: "ORGANIZATION", name: "Saigon Sound Collective" },
      from: params.get("from"),
      to: params.get("to"),
      timezone: "Asia/Ho_Chi_Minh",
      provisional: true,
      capacity: 3400,
      sellThrough: 63.2,
    };
    return {
      ...base,
      ...figures(2150, 30, 412),
      ...(params.get("compare")
        ? {
            previous: {
              ...base,
              ...figures(1820, 44, 371),
              sellThrough: undefined,
            },
          }
        : {}),
    };
  }
  if (path === "/api/organizer/sales/trend") {
    const groupBy = params.get("groupBy") ?? "day";
    const buckets = Array.from({ length: 7 }, (_, index) => ({
      start: dayOf((index - 6) * DAY),
      ...figures(
        180 + ((index * 53) % 170),
        index % 3,
        25 + ((index * 7) % 30),
      ),
    }));
    return {
      groupBy,
      timezone: "Asia/Ho_Chi_Minh",
      from: params.get("from"),
      to: params.get("to"),
      provisional: true,
      buckets,
    };
  }
  if (path === "/api/organizer/sales/breakdown") {
    const by = params.get("by");
    const rows =
      by === "offer"
        ? [
            ["GA", "General admission", 1300, 20],
            ["VIP", "VIP standing", 640, 6],
            ["EB", "Early bird", 210, 4],
          ].map(([key, label, net, refunded]) => ({
            key,
            label,
            provisional: false,
            ...figures(net, refunded, Math.round(net / 2.4)),
          }))
        : performances.map(
            ([performanceId, eventId, title, label, days, net, capacity]) => ({
              key: performanceId,
              performanceId,
              eventId,
              label: title,
              performanceTitle: label,
              startsAt: iso(days * DAY),
              provisional: true,
              capacity,
              sellThrough: Math.round((net / capacity) * 1000) / 10,
              ...figures(net, 12, Math.round(net / 2.4)),
            }),
          );
    return {
      by,
      timezone: "Asia/Ho_Chi_Minh",
      from: params.get("from"),
      to: params.get("to"),
      provisional: true,
      rows,
    };
  }
  if (path === "/api/organizer/sales/events")
    return {
      content: [
        {
          eventId: "e1",
          title: "Saigon Indie Night 2026",
          performances: performances
            .filter((row) => row[1] === "e1")
            .map(([id, , , title, days]) => ({
              id,
              title,
              startsAt: iso(days * DAY),
              timezone: "Asia/Ho_Chi_Minh",
            })),
        },
        { eventId: "e2", title: "Acoustic Rooftop Sessions", performances: [] },
      ],
      page: 0,
      size: 20,
      hasMore: false,
    };
  if (path === "/api/organizer/exchange-rate/usd") return null;
  if (path === "/api/organizer/manage/v2/operations-report")
    return page(
      [
        operationsRow("p1", "e1", "Saigon Indie Night 2026", "ON_SALE_NOW"),
        operationsRow("p2", "e1", "Saigon Indie Night 2026", "ON_SALE", {
          salesSuspended: true,
          checkinAcknowledged: false,
          startsAt: iso(5 * DAY),
        }),
        operationsRow("p3", "e2", "Acoustic Rooftop Sessions", "UPCOMING", {
          publicationStatus: "SCHEDULED",
          ticketingAcknowledged: false,
          checkinAcknowledged: null,
          startsAt: iso(9 * DAY),
        }),
        operationsRow("p4", "e3", "Winter Jazz Evenings", "DRAFT", {
          publicationStatus: "CHANGES_REQUESTED",
          ticketingAcknowledged: null,
          checkinAcknowledged: null,
          startsAt: null,
        }),
      ],
      { totalElements: 4 },
    );
  if (path === "/api/organizer/manage/v2/event-directory")
    return page([
      { id: "e1", title: "Saigon Indie Night 2026" },
      { id: "e2", title: "Acoustic Rooftop Sessions" },
    ]);
  if (
    path === "/api/organizer/manage/v2/concerts" ||
    path.startsWith("/api/organizer/manage/concerts")
  )
    return page([
      { id: "e1", title: "Saigon Indie Night 2026" },
      { id: "e2", title: "Acoustic Rooftop Sessions" },
    ]);
  if (path === "/api/organizer/reconciliation")
    return {
      content: [
        reconRow(1, "SUCCEEDED", "PAID"),
        reconRow(2, "SETTLEMENT_PENDING", "PAID"),
        reconRow(3, "SUCCEEDED", "PAID"),
        reconRow(4, "READY", "AWAITING_PAYMENT"),
        reconRow(5, "RECONCILIATION_REQUIRED", "EXPIRED"),
        reconRow(6, "FAILED", "CANCELLED"),
      ],
      totals: {
        transactions: 6,
        paidOrderSales: 3900000,
        verifiedCollections: 2600000,
        missingSnapshots: 3,
        latestSnapshot: iso(-3600000),
      },
      page: 0,
      size: 20,
    };
  if (path === "/api/organizer/statements/eligible")
    return {
      content: [
        {
          scopeType: "EVENT",
          scopeId: "e9",
          eventId: "e9",
          title: "Mekong Folk Revival",
          eventTitle: "Mekong Folk Revival",
          endsAt: iso(-12 * DAY),
          performanceCount: 3,
          ticketsSold: 1200,
          netSales: 780000000,
          outOfDate: false,
          detailsChanged: false,
        },
        {
          scopeType: "PERFORMANCE",
          scopeId: "p8",
          eventId: "e8",
          title: "Winter Jazz Evenings, night 1",
          eventTitle: "Winter Jazz Evenings",
          endsAt: iso(-30 * DAY),
          performanceCount: 1,
          ticketsSold: 410,
          netSales: 266500000,
          statementId: "s1",
          statementNumber: "TBS-2026-000001",
          statementRevision: 1,
          outOfDate: true,
          detailsChanged: false,
        },
      ],
      page: 0,
      size: 20,
      hasMore: false,
    };
  if (path === "/api/organizer/statements")
    return {
      content: [
        {
          id: "s1",
          scopeType: "PERFORMANCE",
          scopeId: "p8",
          eventId: "e8",
          number: "TBS-2026-000001",
          revision: 1,
          status: "CURRENT",
          timezone: "Asia/Ho_Chi_Minh",
          cutoffAt: iso(-29 * DAY),
          issuedAt: iso(-29 * DAY),
          organization: {
            displayName: "Saigon Sound Collective",
            logoIncluded: false,
          },
          scope: {
            title: "Winter Jazz Evenings, night 1",
            performanceCount: 1,
          },
          totals: statementTotals(266500000, 3),
          lines: [],
          outOfDate: true,
          detailsChanged: false,
        },
        {
          id: "s0",
          scopeType: "EVENT",
          scopeId: "e7",
          eventId: "e7",
          number: "TBS-2026-000000",
          revision: 1,
          status: "CURRENT",
          timezone: "Asia/Ho_Chi_Minh",
          cutoffAt: iso(-60 * DAY),
          issuedAt: iso(-60 * DAY),
          organization: {
            displayName: "Saigon Sound Collective",
            logoIncluded: false,
          },
          scope: { title: "Hanoi Autumn Sessions", performanceCount: 2 },
          totals: statementTotals(540000000, 0),
          lines: [],
          outOfDate: false,
          detailsChanged: false,
        },
      ],
      page: 0,
      size: 20,
      hasMore: false,
    };
  return undefined;
}
