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
  ["r3", "HOZO Music Festival - Opening Night", "org-3", -30 * 3600000],
  ["r4", "Saigon Indie Night 2026 - Day 3", "org-1", -2 * 3600000],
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

const reviewVenues = {
  r1: ["Hanoi Opera House", "Main hall", 12, 3],
  r2: ["Skyline Deck", "Rooftop", 20, 2],
  r3: ["Quang truong Lam Vien", "Main hall", 45, 4],
  r4: ["Capital Studio", "Studio A", 30, 1],
};
const review = (performanceId) => {
  const id = performanceId.replace("perf-", "");
  const row = releases.find((release) => release.id === id) ?? releases[0];
  const [venueName, spaceName, days, offerCount] = reviewVenues[id] ?? reviewVenues.r1;
  return {
    id: "rev-" + id,
    performanceId,
    publishAt: null,
    state: "SUBMITTED",
    reason: null,
    summary: {
      title: row.title,
      description: "An evening of live music on a full stage, with a light show and food stalls in the foyer.",
      venueName,
      spaceName,
      startsAt: iso(days * DAY),
      saleStartAt: iso(2 * DAY),
      saleEndAt: iso(days * DAY - 3600000),
      publicVisible: id !== "r4",
      offers: [
        ["VIP Box", 3_000_000],
        ["Orchestra", 1_500_000],
        ["Balcony", 800_000],
        ["Standing", 450_000],
      ]
        .slice(0, offerCount)
        .map(([name, price]) => ({ name, price, active: true, saleStartAt: iso(2 * DAY), saleEndAt: iso(days * DAY - 3600000) })),
    },
  };
};

const liveEvent = (id, title) => ({
  id,
  title,
  description: "Sunset acoustic sets on the Skyline Deck.",
  translations: {},
  artistBio: null,
  ageRating: null,
  refundPolicy: "Refunds up to 7 days before the show.",
  posterUrl: null,
});
const contentRevision = (eventId, title) => ({
  eventId,
  revision: 3,
  state: "SUBMITTED",
  content: {
    title,
    description: "Sunset acoustic sets on the Skyline Deck, now with a second stage and local food stalls.",
    translations: {},
    artistBio: null,
    ageRating: "16+",
    refundPolicy: eventId === "evt-2" ? "Refunds up to 7 days before the show." : "No refunds within 48 hours of the show.",
  },
  posterUrl: null,
  posterChanged: false,
  reason: null,
  submittedAt: iso(-50 * 3600000),
  decidedAt: null,
});
const contentRows = [
  ["evt-2", "org-2", "Acoustic Rooftop Sessions", -50 * 3600000],
  ["evt-3", "org-3", "HOZO Music Festival", -7 * 3600000],
];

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
        ? contentRows.map(([eventId, organizationId, title, offset]) => ({ eventId, organizationId, title, state: "SUBMITTED", revision: 3, submittedAt: iso(offset), reason: null }))
        : [],
    );
  const content = path.match(/^\/api\/admin\/v2\/event-content-revisions\/(evt-\d+)$/);
  if (content) {
    const row = contentRows.find(([eventId]) => eventId === content[1]);
    if (row) return { event: liveEvent(row[0], row[2]), revision: contentRevision(row[0], row[2]) };
  }
  if (path === "/api/admin/insights/catalog")
    return {
      eventsByLifecycle: { DRAFT: 4, SCHEDULED: 3, LIVE: 9, ENDED: 12 },
      performancesByStatus: { ON_SALE: 14, SOLD_OUT: 2, ENDED: 20 },
      totals: { events: 28, performances: 36, organizationsWithPublishedEvent: 6, upcomingPerformances: { next7Days: 5, next30Days: 14 } },
      series: [],
    };
  if (path === "/api/admin/v2/performance-disruption-requests") {
    if (url.searchParams.get("state") !== "REQUESTED") return [];
    const mk = (id, perf, kind, reason, requestedOffset, title, venue, startOffset) => ({
      request: {
        id,
        performanceId: perf,
        kind,
        reason,
        proposedStartsAt: kind === "POSTPONE" ? iso(startOffset + 7 * DAY) : null,
        proposedEndsAt: null,
        proposedDoorsOpenAt: null,
        state: "REQUESTED",
        requestedAt: iso(requestedOffset),
        decidedAt: null,
        decisionReason: null,
        disruptionId: null,
      },
      title,
      venueName: venue,
      startsAt: iso(startOffset),
      endsAt: iso(startOffset + 3 * 3600000),
      timezone: "Asia/Ho_Chi_Minh",
      performanceStatus: "ON_SALE",
    });
    return [
      mk("req-1", "evt-1-p1", "POSTPONE", "Lead singer is ill and needs a week to recover.", -3 * 3600000, "Saigon Indie Night 2026 - Day 1", "Capital Studio", DAY),
      mk("req-2", "evt-2-p1", "CANCEL", "The venue lost its licence for the evening.", -26 * 3600000, "Acoustic Rooftop Sessions", "Skyline Deck", 5 * DAY),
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
