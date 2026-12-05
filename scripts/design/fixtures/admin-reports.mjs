// API fixtures for the admin Reports screenshots (Sales, Operations, Reconciliation). Extends the dashboard fixtures.
// Used with: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-reports.mjs /admin/reports?view=...
import { fixture as dashboard } from "./admin-dashboard-events.mjs";

const HOUR = 3600000;
const iso = (offset) => new Date(Date.now() + offset).toISOString();
const states = ["SUCCEEDED", "SUCCEEDED", "SETTLEMENT_PENDING", "FAILED", "UNKNOWN", "SUCCEEDED"];
const rows = Array.from({ length: 6 }, (_, index) => ({
  intentId: `intent-${index + 1}`,
  orderId: `order-${index + 1}`,
  referenceCode: `TB-${48210 + index}`,
  organizationId: "org-1",
  concertTitle: ["Saigon Indie Night 2026", "HOZO Music Festival", "Acoustic Rooftop Sessions"][index % 3],
  provider: ["MOMO", "VNPAY", "MOCK"][index % 3],
  paymentState: states[index],
  orderStatus: ["PAID", "PAID", "AWAITING_PAYMENT", "CANCELLED", null, "PAID"][index],
  requestedAmount: 1_300_000 + index * 250_000,
  transactionId: index === 4 ? null : `TXN${900100 + index}`,
  collectedAmount: states[index] === "SUCCEEDED" ? 1_300_000 + index * 250_000 : null,
  attemptedAt: iso(-index * 5 * HOUR),
  verifiedAt: states[index] === "SUCCEEDED" ? iso(-index * 5 * HOUR + 120000) : null,
  refundAmount: index === 5 ? 650_000 : null,
  refundReference: index === 5 ? "RF-2210" : null,
  receivedAt: index === 4 ? null : iso(-index * 5 * HOUR + 600000),
}));

const DAY = 86400000;
const catalog = (url) => {
  const weekly = url.searchParams.get("groupBy") === "week";
  const size = weekly ? 5 : 30;
  const end = Date.parse("2026-12-05T00:00:00Z");
  return {
    timezone: "Asia/Ho_Chi_Minh",
    from: url.searchParams.get("from") ?? "2026-11-06",
    to: url.searchParams.get("to") ?? "2026-12-05",
    groupBy: weekly ? "WEEK" : "DAY",
    generatedAt: new Date(end).toISOString(),
    eventsByLifecycle: { DRAFT: 7, IN_REVIEW: 3, CHANGES_REQUESTED: 2, SCHEDULED: 9, ON_SALE: 14, SOLD_OUT: 3, PAST: 26, CANCELLED: 2 },
    performancesByStatus: { DRAFT: 11, IN_REVIEW: 4, CHANGES_REQUESTED: 2, SCHEDULED: 18, ON_SALE: 31, SOLD_OUT: 6, PAST: 74, CANCELLED: 3 },
    totals: { events: 66, performances: 149, organizationsWithPublishedEvent: 8, upcomingPerformances: { next7Days: 6, next30Days: 27 } },
    series: Array.from({ length: size }, (_, index) => ({
      bucketStart: new Date(end - (size - 1 - index) * (weekly ? 7 : 1) * DAY).toISOString().slice(0, 10),
      eventsCreated: (index * 5) % 4 + (weekly ? 3 : 0),
      eventsPublished: (index * 2) % 3 + (weekly ? 2 : 0),
      performancesStarting: (index * 7) % 5 + (weekly ? 4 : 1),
    })),
  };
};

export function fixture(url) {
  if (url.pathname === "/api/admin/insights/catalog") return catalog(url);
  if (url.pathname === "/api/admin/reconciliation")
    return {
      content: rows,
      totals: {
        transactions: rows.length,
        paidOrderSales: 612_400_000,
        verifiedCollections: 604_900_000,
        missingSnapshots: 1,
        latestSnapshot: iso(-HOUR),
      },
      page: 0,
      size: 20,
    };
  const body = dashboard(url);
  if (body && url.pathname === "/api/admin/sales/trend")
    return {
      ...body,
      buckets: body.buckets.map((bucket, index) => {
        const refunds = index % 6 === 4 ? 6_500_000 : index % 5 === 0 ? 2_600_000 : 0;
        const refundedTickets = Math.round(refunds / 650_000);
        const gross = bucket.netSales + bucket.refunds;
        return {
          ...bucket,
          refunds,
          grossSales: gross,
          netSales: gross - refunds,
          ticketsRefunded: refundedTickets,
          netTickets: bucket.ticketsSold - refundedTickets,
        };
      }),
    };
  // The shared fixtures leave the period empty; the reports caption prints it.
  if (body && url.pathname.startsWith("/api/admin/sales/") && "timezone" in body)
    return { ...body, from: url.searchParams.get("from") ?? "2026-11-06", to: url.searchParams.get("to") ?? "2026-12-05" };
  return body;
}
