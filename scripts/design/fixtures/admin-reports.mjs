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

export function fixture(url) {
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
  // The shared fixtures leave the period empty; the reports caption prints it.
  if (body && url.pathname.startsWith("/api/admin/sales/") && "timezone" in body)
    return { ...body, from: url.searchParams.get("from") ?? "2026-11-06", to: url.searchParams.get("to") ?? "2026-12-05" };
  return body;
}
