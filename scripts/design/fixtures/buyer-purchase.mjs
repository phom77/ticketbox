// API fixtures for the buyer purchase screens (waiting room, choose tickets, checkout, payment result, confirmation).
// Shapes mirror frontend/src/api/{queue,performances,orders,tickets}.ts. The scenario comes from PURCHASE_SCENARIO:
//   queue-open | queue-waiting | queue-closed | admitted | checkout | checkout-failed | result-checking | result-review | confirmation
//   PURCHASE_SCENARIO=queue-waiting node scripts/design/screenshot.mjs --role=AUDIENCE \
//     --fixtures=scripts/design/fixtures/buyer-purchase.mjs /events/ev-1/performances/pf-1/waiting-room
const scenario = process.env.PURCHASE_SCENARIO || "queue-waiting";
const minutes = (value) => new Date(Date.now() + value * 60_000).toISOString();
const eventId = "ev-1";
const performanceId = "pf-1";
const orderId = "ord-1";

const performance = {
  id: performanceId, eventId, venueName: "Saigon Opera House", venueAddress: "7 Công Trường Lam Sơn, Quận 1",
  spaceName: "Main hall", doorsOpenAt: minutes(60 * 24 * 14 - 60), maxPerAccount: 6,
  startsAt: minutes(60 * 24 * 14), endsAt: minutes(60 * 24 * 14 + 180), timezone: "Asia/Ho_Chi_Minh",
  status: "ON_SALE", salesSuspended: false,
  saleStartAt: scenario === "queue-open" ? minutes(7) : minutes(-60), saleEndAt: minutes(60 * 24 * 13),
  saleVersion: 3, layoutVersion: 1, legacyConcertId: null,
};
const event = {
  id: eventId, title: "Saigon Indie Night 2026", description: "Three bands, one night.",
  currency: "VND", city: "Ho Chi Minh City", segment: "concerts", primaryGenre: "indie", genres: [],
  performanceCount: 1, performances: [performance], posterUrl: null, artistBio: null, ageRating: "16+",
  refundPolicy: "Full refunds can be requested up to 48 hours before doors open. After that, refunds are reviewed by the organizer.",
};
const status = (value, fields = {}) => ({
  status: value, position: null, peopleAhead: null, estimatedWaitSeconds: null, queueAccessToken: null,
  sessionExpiresAt: null, waitingRoomCount: 1840, queueSize: 1312, activeShoppers: 60, ...fields,
});
const queue = {
  "queue-open": status("WAITING_ROOM"),
  "queue-waiting": status("WAITING", { position: 412, peopleAhead: 411, estimatedWaitSeconds: 540, pollAfterMs: 20_000 }),
  "queue-closed": status("EXPIRED"),
}[scenario] ?? status("ADMITTED", { queueAccessToken: "fixture-token", sessionExpiresAt: minutes(10) });

const layout = {
  version: 1, width: 800, height: 520, backgroundUrl: null,
  shapes: [{ kind: "STAGE", label: "STAGE", points: [{ x: 220, y: 20 }, { x: 580, y: 20 }, { x: 580, y: 80 }, { x: 220, y: 80 }] }],
  sections: [
    { id: "s-vip", code: "VIP", label: "VIP", kind: "ASSIGNED", points: [{ x: 200, y: 110 }, { x: 600, y: 110 }, { x: 640, y: 230 }, { x: 160, y: 230 }] },
    { id: "s-std", code: "STD", label: "Standard", kind: "GA", points: [{ x: 140, y: 250 }, { x: 660, y: 250 }, { x: 700, y: 370 }, { x: 100, y: 370 }] },
    { id: "s-bal", code: "BAL", label: "Balcony", kind: "GA", points: [{ x: 80, y: 390 }, { x: 720, y: 390 }, { x: 760, y: 490 }, { x: 40, y: 490 }] },
  ],
};
const rows = ["A", "B", "C"].map((label, r) => ({
  id: "r-" + label, code: label, label,
  seats: Array.from({ length: 8 }, (_, n) => ({
    id: "seat-" + label + (n + 1), label: String(n + 1), accessible: r === 0 && n === 0, restrictedView: false,
    segment: "A", position: n, blocked: false, x: 230 + n * 46, y: 135 + r * 30,
  })),
}));
const availability = {
  layoutVersion: 1, saleVersion: 3, currency: "VND",
  groups: [
    { id: "g-vip", sectionId: "s-vip", sectionLabel: "VIP", kind: "ASSIGNED", available: 22,
      offers: [{ id: "o-vip", name: "VIP", price: 2_200_000, currency: "VND", active: true, description: "Front-section seats and a free welcome drink." }] },
    { id: "g-std", sectionId: "s-std", sectionLabel: "Standard", kind: "GA", available: 5,
      offers: [{ id: "o-std", name: "Standard", price: 1_250_000, currency: "VND", active: true }] },
    { id: "g-bal", sectionId: "s-bal", sectionLabel: "Balcony", kind: "GA", available: 0,
      offers: [{ id: "o-bal", name: "Balcony", price: 650_000, currency: "VND", active: true }] },
  ],
};
const hold = {
  version: 2, expiresAt: minutes(8), totalAmount: 4_400_000, currency: "VND",
  items: ["A2", "A3"].map((id) => ({
    offerId: "o-vip", seatId: "seat-" + id, quantity: 1, unitPrice: 2_200_000, offerName: "VIP",
    sectionLabel: "VIP", rowLabel: id[0], seatLabel: id.slice(1),
  })),
};
const orderBase = {
  id: orderId, referenceCode: "DH-005107", concertId: performanceId, concertTitle: event.title, performanceId, eventId,
  performanceTitle: event.title, performanceVenueName: performance.venueName, performanceStartsAt: performance.startsAt,
  status: "AWAITING_PAYMENT", totalAmount: 4_400_000, currency: "VND", paymentUrl: null, expiresAt: minutes(13),
  createdAt: minutes(-2), provider: null, paidAt: null,
  items: hold.items.map((item, index) => ({
    id: "it-" + index, ticketTypeId: item.offerId, ticketTypeName: "VIP", quantity: 1, unitPrice: 2_200_000, subtotal: 2_200_000,
    seatId: item.seatId, sectionLabel: "VIP", rowLabel: item.rowLabel, seatLabel: item.seatLabel,
  })),
};
const order = scenario === "confirmation" ? { ...orderBase, status: "PAID", provider: "VNPAY", paidAt: minutes(-1) }
  : scenario === "checkout-failed" ? { ...orderBase, status: "AWAITING_PAYMENT" } : orderBase;
const attempt = scenario === "checkout-failed" ? "FAILED" : scenario === "result-review" ? "REVIEW_REQUIRED" : scenario === "result-checking" ? "PROCESSING" : "READY";
const tickets = hold.items.map((item, index) => ({
  id: "tk-" + index, referenceCode: "TB-7K2M" + index, concertId: performanceId, concertTitle: event.title,
  ticketTypeId: "o-vip", ticketTypeName: "VIP", qrCode: "tb:ticket:fixture:" + index, status: "VALID", issuedAt: minutes(-1),
  performanceId, eventId, performanceVenueName: performance.venueName, performanceStartsAt: performance.startsAt,
  sectionLabel: "VIP", rowLabel: item.rowLabel, seatLabel: item.seatLabel,
}));

export function fixture(url) {
  const path = url.pathname;
  if (path === "/api/auth/me") return { id: "buyer-1", email: "audience@ticketbox.com", fullName: "Khanh Le", role: "AUDIENCE" };
  if (path === "/api/users/me/profile") return { phone: "+84 90 123 4567" };
  if (path === "/api/v2/events/summaries") return [{ id: eventId, title: event.title, posterUrl: null }];
  if (path === "/api/v2/events/" + eventId) return event;
  if (path.endsWith("/queue/concerts/" + performanceId) || path.includes("/api/queue/")) return queue;
  if (path.endsWith("/layout")) return layout;
  if (path.includes("/layout/sections/")) return { version: 1, section: { ...layout.sections[0], rows } };
  if (path.endsWith("/availability")) return availability;
  if (path.includes("/availability/sections/"))
    return { layoutVersion: 1, saleVersion: 3, sectionId: "s-vip", seats: rows.flatMap((row) => row.seats.map((seat) => ({ id: seat.id, available: !hold.items.some((i) => i.seatId === seat.id) && seat.id !== "seat-B4", groupId: "g-vip" }))) };
  if (path.endsWith("/hold")) return hold;
  if (path === "/api/payments/providers") return ["VNPAY", "MOMO"];
  if (path.startsWith("/api/payments/") && path.endsWith("/status"))
    return { orderId, orderStatus: order.status, provider: "VNPAY", attemptId: "att-1", attemptState: attempt, paymentUrl: null };
  if (path === "/api/orders/my") return [order];
  if (path === "/api/orders/by-idempotency-key" || path.startsWith("/api/orders/")) return order;
  if (path === "/api/tickets") return tickets;
  return undefined;
}
