// API fixtures for the review queue and live operations screenshots (builds on the dashboard fixtures).
// Used with: node scripts/design/screenshot.mjs --fixtures=scripts/design/fixtures/admin-review-live-ops.mjs
import { fixture as base } from "./admin-dashboard-events.mjs";

const DAY = 86400000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const paged = (content) => ({ content, totalElements: content.length, totalPages: 1, number: 0, page: 0, size: 100 });

const releases = [
  ["r1", "Neon Symphony Orchestra", "org-4", -18 * 3600000],
  ["r2", "Winter Jazz Evenings - Day 2", "org-2", -5 * 3600000],
].map(([id, title, organizationId, offset]) => ({
  id,
  revision: "v-" + id,
  model: "PERFORMANCE",
  eventId: "evt-" + id,
  performanceId: "perf-" + id,
  legacyConcertId: null,
  organizationId,
  title,
  status: "SUBMITTED",
  submittedAt: iso(offset),
  publishAt: null,
  reason: null,
}));

const review = (id) => ({
  id: "rev-" + id,
  performanceId: id,
  publishAt: null,
  state: "SUBMITTED",
  reason: null,
  summary: {
    title: "Neon Symphony Orchestra",
    description: "An evening of film scores performed live, with the orchestra on a full stage and a light show.",
    venueName: "Hanoi Opera House",
    spaceName: "Main hall",
    startsAt: iso(14 * DAY),
    saleStartAt: iso(2 * DAY),
    saleEndAt: iso(14 * DAY - 3600000),
    publicVisible: true,
    offers: [
      ["VIP Box", 3_000_000],
      ["Orchestra", 1_500_000],
      ["Balcony", 800_000],
    ].map(([name, price]) => ({ name, price, active: true, saleStartAt: iso(2 * DAY), saleEndAt: iso(14 * DAY - 3600000) })),
  },
});

const liveEvent = {
  id: "evt-2",
  title: "Acoustic Rooftop Sessions",
  description: "Sunset acoustic sets on the Skyline Deck.",
  translations: {},
  artistBio: null,
  ageRating: null,
  refundPolicy: "Refunds up to 7 days before the show.",
  posterUrl: null,
};
const contentRevision = {
  eventId: "evt-2",
  revision: 3,
  state: "SUBMITTED",
  content: {
    title: "Acoustic Rooftop Sessions",
    description: "Sunset acoustic sets on the Skyline Deck, now with a second stage and local food stalls.",
    translations: {},
    artistBio: null,
    ageRating: "16+",
    refundPolicy: "Refunds up to 7 days before the show.",
  },
  posterUrl: null,
  posterChanged: false,
  reason: null,
  submittedAt: iso(-50 * 3600000),
  decidedAt: null,
};

const operating = {
  id: "evt-1-p1",
  title: "Saigon Indie Night 2026 - Day 1",
  venueName: "Capital Studio",
  spaceName: "Main hall",
  startsAt: iso(DAY),
  endsAt: iso(DAY + 3 * 3600000),
  doorsOpenAt: iso(DAY - 3600000),
  timezone: "Asia/Ho_Chi_Minh",
  saleStartAt: iso(-20 * DAY),
  saleEndAt: iso(DAY - 3600000),
  status: "ON_SALE",
  salesSuspended: false,
  ticketingAcknowledged: true,
  checkinAcknowledged: true,
  lifecycle: "SCHEDULED",
  sales: "ON_SALE",
};

export function fixture(url) {
  const path = url.pathname;
  if (path === "/api/admin/v2/review-directory") {
    if (url.searchParams.get("status") === "SUBMITTED") return paged(releases);
    return base(url);
  }
  const perf = path.match(/^\/api\/admin\/v2\/performance-reviews\/(.+)$/);
  if (perf) return review(decodeURIComponent(perf[1]));
  if (path === "/api/admin/v2/event-content-revisions")
    return paged(
      url.searchParams.get("state") === "SUBMITTED"
        ? [{ eventId: "evt-2", organizationId: "org-2", title: "Acoustic Rooftop Sessions", state: "SUBMITTED", revision: 3, submittedAt: iso(-50 * 3600000), reason: null }]
        : [],
    );
  if (path === "/api/admin/v2/event-content-revisions/evt-2") return { event: liveEvent, revision: contentRevision };
  if (path === "/api/admin/v2/performance-disruption-requests") {
    if (url.searchParams.get("state") !== "REQUESTED") return [];
    return [
      {
        request: {
          id: "req-1",
          performanceId: "evt-1-p1",
          kind: "POSTPONE",
          reason: "Lead singer is ill and needs a week to recover.",
          proposedStartsAt: iso(8 * DAY),
          proposedEndsAt: iso(8 * DAY + 3 * 3600000),
          proposedDoorsOpenAt: null,
          state: "REQUESTED",
          requestedAt: iso(-3 * 3600000),
          decidedAt: null,
          decisionReason: null,
          disruptionId: null,
        },
        title: "Saigon Indie Night 2026 - Day 1",
        venueName: "Capital Studio",
        startsAt: iso(DAY),
        endsAt: iso(DAY + 3 * 3600000),
        timezone: "Asia/Ho_Chi_Minh",
        performanceStatus: "ON_SALE",
      },
    ];
  }
  if (path === "/api/admin/v2/performances/evt-1-p1") return operating;
  if (path === "/api/admin/v2/performances/evt-1-p1/disruption/impact")
    return {
      content: Array.from({ length: 6 }, (_, index) => ({
        orderId: "order-" + (index + 1),
        referenceCode: "TB-" + (48210 + index),
        status: index === 2 ? "AWAITING_PAYMENT" : "PAID",
        paymentState: index === 2 ? "PENDING" : "SUCCEEDED",
        amount: 1_300_000 + index * 250_000,
        casePrepared: index === 4,
      })),
      page: 0,
      size: 10,
      totalElements: 6,
      totalPages: 1,
    };
  if (path === "/api/admin/v2/performances/evt-1-p1/disruption") return null;
  return base(url);
}
