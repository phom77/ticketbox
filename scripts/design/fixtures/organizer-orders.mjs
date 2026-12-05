// API fixtures for the Organizer orders, order page and refund requests screens. Everything else comes from
// organizer-shell.mjs.
//   node scripts/design/screenshot.mjs --role=ORGANIZER --fixtures=scripts/design/fixtures/organizer-orders.mjs \
//     /organizer/orders "/organizer/orders?from=2026-11-06&to=2026-12-05" /organizer/orders/ord-1 /organizer/refund-requests
import { fixture as shell } from "./organizer-shell.mjs";

const events = [
  ["Saigon Indie Night 2026", "2026-12-12T13:00:00Z"],
  ["Acoustic Rooftop Sessions", "2026-12-20T12:30:00Z"],
  ["Mekong Folk Revival", "2027-01-08T10:00:00Z"],
];
const statuses = ["PAID", "PAID", "AWAITING_PAYMENT", "PAID", "PAYMENT_FAILED", "REFUNDED", "EXPIRED", "PAID"];
const orders = statuses.map((status, index) => {
  const [concertTitle, performanceStartsAt] = events[index % events.length];
  const quantity = (index % 3) + 1;
  const unitPrice = 450000 + (index % 4) * 150000;
  return {
    id: `ord-${index + 1}`,
    referenceCode: `TB-2026-${48210 + index * 7}`,
    concertId: `p${(index % events.length) + 1}`,
    concertTitle,
    performanceStartsAt,
    performanceVenueName: "Saigon Opera House",
    status,
    currency: "VND",
    totalAmount: quantity * unitPrice,
    paymentUrl: null,
    expiresAt: "2026-12-04T10:30:00Z",
    createdAt: `2026-12-0${(index % 4) + 1}T0${index}:15:00Z`,
    paidAt: status === "PAID" ? `2026-12-0${(index % 4) + 1}T0${index}:19:00Z` : null,
    items: [
      { id: `item-${index}`, ticketTypeId: "tt-1", ticketTypeName: index % 2 ? "General admission" : "VIP", quantity, unitPrice, subtotal: quantity * unitPrice },
    ],
  };
});
const pageOf = (content, total = content.length, size = 20) => ({
  content, page: 0, size, totalElements: total, totalPages: Math.max(1, Math.ceil(total / size)),
});

const refunds = [
  ["REQUESTED", "BUYER", "I cannot attend because of travel.", null, false],
  ["REQUESTED", "BUYER", "Double booking by mistake.", null, true],
  ["APPROVED", "BUYER", "Illness.", null, false],
  ["REJECTED", "BUYER", "Changed my mind.", "The event is less than 24 hours away.", false],
  ["REFUNDED", "POSTPONEMENT", "Postponed event.", null, false],
].map(([status, origin, reason, decisionNote, awaitingCase], index) => ({
  id: `rr-${index + 1}`,
  orderId: `ord-${index + 1}`,
  orderReference: orders[index].referenceCode,
  concertId: orders[index].concertId,
  concertTitle: orders[index].concertTitle,
  amount: orders[index].totalAmount,
  currency: "VND",
  status, origin, reason, decisionNote, awaitingCase,
  createdAt: `2026-12-0${index + 1}T08:00:00Z`,
  decidedAt: null,
}));

const support = {
  payment: {
    attempt: { state: "SUCCEEDED", provider: "MOMO", requestedAmount: orders[0].totalAmount, transactionId: "MM-20261201-883412", verifiedAt: "2026-12-01T00:19:30Z" },
    cases: [{ id: "case-1", state: "REQUESTED", amount: orders[0].totalAmount, externalReference: null, recordedAt: "2026-12-03T09:00:00Z", requestedBy: null, approvedBy: null, origin: "BUYER" }],
  },
  tickets: [
    { id: "tk-1", referenceCode: "TK-9F2A-0001", status: "VALID", issuedAt: "2026-12-01T00:20:00Z" },
    { id: "tk-2", referenceCode: "TK-9F2A-0002", status: "USED", issuedAt: "2026-12-01T00:20:00Z" },
  ],
  delivery: [{ id: "n1", status: "SENT", updatedAt: "2026-12-01T00:21:00Z" }],
};

export function fixture(url) {
  const path = url.pathname;
  const params = url.searchParams;
  if (path === "/api/organizer/manage/orders") {
    const status = params.get("status");
    return pageOf(orders.filter((o) => !status || o.status === status), status ? orders.filter((o) => o.status === status).length : 57);
  }
  const detail = path.match(/^\/api\/organizer\/manage\/orders\/([^/]+)(?:\/support\/(\w+))?$/);
  if (detail) {
    const order = orders.find((o) => o.id === detail[1]);
    if (!order) return { __status: 404 };
    return detail[2] ? support[detail[2]] : order;
  }
  if (path === "/api/organizer/manage/refund-requests") {
    const wanted = params.getAll("status");
    const rows = refunds.filter((r) => !wanted.length || wanted.includes(r.status));
    return pageOf(rows, rows.length, Number(params.get("size") ?? 20));
  }
  return shell(url);
}
