// API fixtures for the admin orders screens, used by scripts/design/screenshot.mjs:
//   node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-orders.mjs \
//     /admin/orders /admin/orders?support=UNKNOWN_PAYMENT /admin/orders/<id>
// Orders with an id from `orders` open a full order page; other order ids answer 404.

const events = [
  ["Saigon Jazz Night", "2026-12-12T13:00:00Z"],
  ["Hanoi Symphony Gala", "2026-12-20T12:30:00Z"],
  ["Da Nang Beach Festival", "2027-01-08T10:00:00Z"],
  ["Mekong Indie Showcase", "2026-12-28T14:00:00Z"],
];
const statuses = ["PAID", "PAID", "AWAITING_PAYMENT", "PAID", "PAYMENT_FAILED", "REFUNDED", "EXPIRED", "PAID"];
const providers = ["MOMO", "VNPAY", "MOCK", "MOMO", "VNPAY", "MOMO", "MOCK", "VNPAY"];

const orders = statuses.map((status, index) => {
  const [concertTitle, performanceStartsAt] = events[index % events.length];
  const quantity = (index % 3) + 1;
  const unitPrice = 450000 + (index % 4) * 150000;
  return {
    id: `ord-${index + 1}`,
    referenceCode: `TB-2026-${String(48210 + index * 7)}`,
    concertId: `concert-${(index % events.length) + 1}`,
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
    provider: providers[index],
    buyerId: "buyer-1",
    items: [
      {
        id: `item-${index}-1`,
        ticketTypeId: "tt-1",
        ticketTypeName: index % 2 ? "General admission" : "VIP",
        quantity,
        unitPrice,
        subtotal: quantity * unitPrice,
      },
    ],
  };
});

const buyer = {
  id: "buyer-1",
  fullName: "Nguyen Thu Ha",
  email: "ha.nguyen@example.com",
  phone: "+84 912 345 678",
};

const sections = {
  payment: {
    attempt: {
      state: "SUCCEEDED",
      provider: "MOMO",
      requestedAmount: orders[0].totalAmount,
      transactionId: "MM-20261201-883412",
      verifiedAt: "2026-12-01T00:19:30Z",
    },
    cases: [
      {
        id: "case-1",
        state: "REQUESTED",
        amount: orders[0].totalAmount,
        externalReference: null,
        recordedAt: "2026-12-03T09:00:00Z",
        requestedBy: "admin-2",
        approvedBy: null,
        origin: "BUYER",
      },
    ],
  },
  tickets: [
    { id: "tk-1", referenceCode: "TK-9F2A-0001", status: "VALID", issuedAt: "2026-12-01T00:20:00Z" },
    { id: "tk-2", referenceCode: "TK-9F2A-0002", status: "USED", issuedAt: "2026-12-01T00:20:00Z" },
    { id: "tk-3", referenceCode: "TK-9F2A-0003", status: "CANCELLED", issuedAt: "2026-12-01T00:20:00Z" },
  ],
  delivery: [
    { id: "n-1", status: "FAILED", updatedAt: "2026-12-01T00:21:00Z" },
    { id: "n-2", status: "SENT", updatedAt: "2026-12-01T01:05:00Z" },
  ],
};

const timeline = [
  { at: "2026-12-01T00:15:00Z", kind: "ORDER_CREATED" },
  { at: "2026-12-01T00:16:00Z", kind: "PAYMENT_INITIATED", detail: "MOMO" },
  { at: "2026-12-01T00:19:30Z", kind: "PAID", detail: "MOMO" },
  { at: "2026-12-01T00:20:00Z", kind: "TICKETS_ISSUED", detail: "3 tickets" },
  { at: "2026-12-01T00:21:00Z", kind: "EMAIL", detail: "FAILED" },
  { at: "2026-12-02T08:00:00Z", kind: "TICKET_STATUS_CHANGED", detail: "TK-9F2A-0003 VALID -> CANCELLED: duplicate scan", actor: "ADMIN" },
  { at: "2026-12-03T09:00:00Z", kind: "REFUND_CASE", detail: "REQUESTED 1050000", actor: "ADMIN" },
];

const queue = {
  UNKNOWN_PAYMENT: [0, 4].map((index) => ({
    orderId: orders[index].id,
    referenceCode: orders[index].referenceCode,
    sourceId: `s-up-${index}`,
    state: index ? "REVIEW_REQUIRED" : "UNKNOWN",
    updatedAt: `2026-12-03T0${index + 4}:00:00Z`,
    retryable: true,
  })),
  MISSING_TICKETS: [3].map((index) => ({
    orderId: orders[index].id,
    referenceCode: orders[index].referenceCode,
    sourceId: "s-mt-3",
    state: "SUCCEEDED",
    updatedAt: "2026-12-03T06:00:00Z",
    retryable: false,
  })),
  PENDING_REFUND: [5].map((index) => ({
    orderId: orders[index].id,
    referenceCode: orders[index].referenceCode,
    sourceId: "s-pr-5",
    state: "SETTLEMENT_PENDING",
    updatedAt: "2026-12-02T06:00:00Z",
    retryable: false,
  })),
  FAILED_EMAIL: [0, 7].map((index) => ({
    orderId: orders[index].id,
    referenceCode: orders[index].referenceCode,
    sourceId: `s-fe-${index}`,
    state: "FAILED",
    updatedAt: "2026-12-03T07:00:00Z",
    retryable: true,
  })),
};

export function fixture(url) {
  const path = url.pathname;
  if (path === "/api/admin/orders/support/queue") {
    const content = queue[url.searchParams.get("kind")] ?? [];
    return { content, page: 0, size: 10, totalElements: content.length, totalPages: 1 };
  }
  if (path === "/api/admin/orders") {
    const status = url.searchParams.get("status");
    const content = status ? orders.filter((order) => order.status === status) : orders;
    return { content, page: 0, size: 20, totalElements: content.length === orders.length ? 48 : content.length, totalPages: 3 };
  }
  if (path.startsWith("/api/admin/users/")) return buyer;
  const match = /^\/api\/admin\/orders\/([^/]+)(?:\/(timeline|support\/(payment|tickets|delivery)))?$/.exec(path);
  if (match) {
    const order = orders.find((candidate) => candidate.id === match[1]);
    if (!order) return undefined;
    if (match[2] === "timeline") return timeline;
    if (match[3]) return sections[match[3]];
    return order;
  }
  return undefined;
}
