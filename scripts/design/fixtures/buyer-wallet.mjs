// API fixtures for the buyer wallet, transfer, order and account screens (response shapes copied from
// frontend/src/api/{tickets,orders,refundRequests}.ts), used by scripts/design/screenshot.mjs:
//   node scripts/design/screenshot.mjs --role=AUDIENCE --fixtures=scripts/design/fixtures/buyer-wallet.mjs \
//     /my-tickets /my-tickets/tk-valid /my-tickets/transfers/tr-RECEIVED-PENDING /account/orders ...
// Ids carry the state: tickets tk-valid|tk-used|tk-cancelled|tk-transferred|tk-pending|tk-blocked;
// transfers tr-<ROLE>-<STATUS>; orders ord-paid|ord-awaiting|ord-refund-<STATUS>|ord-refunded;
// event options concert-cancel|concert-postpone.

const day = 86_400_000;
const at = (offset) => new Date(Date.now() + offset * day).toISOString();
const venue = "Saigon Opera House";
const past = { concertId: "concert-2", concertTitle: "Hanoi Symphony Gala", eventId: "event-2", performanceId: "perf-2", performanceStartsAt: at(-20) };

const ticket = (id, status, extra = {}) => ({
  id,
  referenceCode: "TB-T-" + id.toUpperCase().slice(3, 9),
  concertId: "concert-1",
  concertTitle: "Saigon Jazz Night",
  ticketTypeId: "tt-vip",
  ticketTypeName: "VIP",
  qrCode: "ticketbox-fixture-" + id,
  status,
  issuedAt: at(-6),
  performanceId: "perf-1",
  eventId: "event-1",
  performanceVenueName: venue,
  performanceStartsAt: at(12),
  sectionLabel: "Orchestra",
  rowLabel: "B",
  seatLabel: "14",
  ...extra,
});
const tickets = [
  ticket("tk-valid", "VALID"),
  ticket("tk-pending", "VALID", { seatLabel: "15" }),
  ticket("tk-blocked", "VALID", { seatLabel: "16" }),
  ticket("tk-used", "USED", { ...past, seatLabel: "3" }),
  ticket("tk-cancelled", "CANCELLED", { ...past, seatLabel: "4" }),
  ticket("tk-transferred", "TRANSFERRED", { ...past, seatLabel: "5" }),
];

const transfer = (role, status) => ({
  id: "tr-" + role + "-" + status,
  ticketId: "tk-valid",
  orderId: "ord-paid",
  role,
  status,
  otherPartyName: "Linh Tran",
  concertId: "concert-1",
  concertTitle: "Saigon Jazz Night",
  eventDate: at(12),
  ticketTypeName: "VIP",
  venueName: venue,
  sectionLabel: "Orchestra",
  rowLabel: "B",
  seatLabel: "14",
  createdAt: at(-1),
  expiresAt: at(status === "EXPIRED" ? -0.1 : 2),
  decidedAt: status === "PENDING" ? null : at(-0.2),
  newTicketId: role === "RECEIVED" && status === "ACCEPTED" ? "tk-valid" : null,
});

const item = (id, name, quantity, unitPrice, seat) => ({
  id,
  ticketTypeId: "tt-" + id,
  ticketTypeName: name,
  quantity,
  unitPrice,
  subtotal: quantity * unitPrice,
  ...seat,
});
const order = (id, status, extra = {}) => ({
  id,
  referenceCode: "TB-2026-" + id.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(3, 9),
  concertId: "concert-1",
  concertTitle: "Saigon Jazz Night",
  performanceId: "perf-1",
  eventId: "event-1",
  performanceTitle: "Saigon Jazz Night",
  performanceVenueName: venue,
  performanceStartsAt: at(12),
  status,
  totalAmount: 2_400_000,
  paymentUrl: null,
  expiresAt: at(status === "AWAITING_PAYMENT" ? 0.01 : -5),
  createdAt: at(-5),
  currency: "VND",
  paidAt: ["PAID", "REFUNDED"].includes(status) ? at(-5) : null,
  provider: ["PAID", "REFUNDED"].includes(status) ? "MOMO" : null,
  items: [item("vip", "VIP", 2, 1_200_000, { sectionLabel: "Orchestra", rowLabel: "B", seatLabel: "14" })],
  ...extra,
});
const orders = [
  order("ord-awaiting", "AWAITING_PAYMENT", { totalAmount: 1_200_000, items: [item("ga", "General admission", 2, 600_000)] }),
  order("ord-paid", "PAID"),
  order("ord-refunded", "REFUNDED", { ...past, performanceTitle: "Hanoi Symphony Gala" }),
  order("ord-expired", "EXPIRED", { ...past, performanceTitle: "Hanoi Symphony Gala" }),
];

const refundRequest = (status, origin = "BUYER") => ({
  id: "rr-1",
  orderId: "ord-paid",
  status,
  origin,
  reason: "I can no longer attend because of a work trip.",
  decisionNote: status === "REJECTED" ? "The refund window for this event has closed." : null,
  createdAt: at(-1),
  decidedAt: status === "REQUESTED" ? null : at(-0.5),
  canWithdraw: status === "REQUESTED",
});
function refundState(id) {
  if (id.startsWith("ord-refund-")) {
    const status = id.slice(11);
    const open = ["REQUESTED", "APPROVED"].includes(status);
    return { canRequest: false, blockedReason: open ? "REQUEST_OPEN" : null, request: refundRequest(status) };
  }
  if (id === "ord-refunded") return { canRequest: false, blockedReason: "REFUND_IN_PROGRESS", request: refundRequest("REFUNDED") };
  return { canRequest: true, deadline: at(10), origin: "BUYER", request: null };
}

const summaries = [
  { id: "event-1", title: "Saigon Jazz Night", posterUrl: null },
  { id: "concert-1", title: "Saigon Jazz Night", posterUrl: null },
  { id: "event-2", title: "Hanoi Symphony Gala", posterUrl: null },
  { id: "concert-2", title: "Hanoi Symphony Gala", posterUrl: null },
];

export function fixture(url) {
  const path = url.pathname;
  let match;
  if (path === "/api/auth/me") return { id: "buyer-1", email: "minh.anh@example.test", fullName: "Minh Anh Nguyen", role: "AUDIENCE" };
  if (path === "/api/users/me/profile") return { id: "buyer-1", email: "minh.anh@example.test", fullName: "Minh Anh Nguyen", role: "AUDIENCE", phone: "+84 90 123 4567" };
  if (path === "/api/v2/events/summaries") return summaries;
  if (path === "/api/tickets") return tickets;
  if (path === "/api/tickets/transfers") return [transfer("RECEIVED", "PENDING")];
  if ((match = path.match(/^\/api\/tickets\/transfers\/tr-(SENT|RECEIVED)-(\w+)$/))) return transfer(match[1], match[2]);
  if (path === "/api/tickets/disruptions")
    return [{ concertId: "concert-1", concertTitle: "Saigon Jazz Night", kind: "POSTPONE", newEventDate: at(40) }];
  if ((match = path.match(/^\/api\/tickets\/events\/(concert-cancel|concert-postpone)\/options$/))) {
    const cancel = match[1] === "concert-cancel";
    return {
      disruption: { concertId: match[1], concertTitle: "Saigon Jazz Night", kind: cancel ? "CANCEL" : "POSTPONE", newEventDate: cancel ? null : at(40) },
      orders: [
        { orderId: "ord-paid", referenceCode: "TB-2026-PAID", amount: 2_400_000, currency: "VND", status: "PAID", refundStage: cancel ? "APPROVED" : "PENDING", canRequest: !cancel, request: null },
        { orderId: "ord-refunded", referenceCode: "TB-2026-REFUND", amount: 1_200_000, currency: "VND", status: "REFUNDED", refundStage: "REFUNDED", canRequest: false, request: null },
      ],
    };
  }
  if ((match = path.match(/^\/api\/tickets\/(tk-[\w-]+)\/transfer-state$/))) {
    if (match[1] === "tk-pending") return { canTransfer: false, cutoffAt: at(11), pending: transfer("SENT", "PENDING") };
    if (match[1] === "tk-blocked") return { canTransfer: false, blockedReason: "CUTOFF", cutoffAt: at(-1) };
    if (match[1] === "tk-valid") return { canTransfer: true, cutoffAt: at(11) };
    return { canTransfer: false };
  }
  if ((match = path.match(/^\/api\/tickets\/(tk-[\w-]+)$/))) return tickets.find((entry) => entry.id === match[1]);
  if (path === "/api/orders/my") return orders;
  if ((match = path.match(/^\/api\/orders\/([\w-]+)\/refund-request$/))) return refundState(match[1]);
  if ((match = path.match(/^\/api\/orders\/([\w-]+)$/))) {
    const id = match[1];
    return orders.find((entry) => entry.id === id) ?? order(id, "PAID");
  }
  if ((match = path.match(/^\/api\/payments\/([\w-]+)\/status$/))) return { orderId: match[1], status: "SUCCEEDED", provider: "MOMO" };
  return undefined;
}
