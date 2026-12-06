// API fixtures for the Organizer workspace shell, dashboard and access-state screenshots.
// ORG_FIXTURE selects the membership set: full (default), events (EVENTS only, another org has FINANCE),
// noevents (FINANCE and MEMBERS, no EVENTS),
// support (admin acting as support) or none (no memberships).
//   ORG_FIXTURE=full node scripts/design/screenshot.mjs --role=ORGANIZER \
//     --fixtures=scripts/design/fixtures/organizer-shell.mjs /organizer
const DAY = 86400000;
const now = Date.now();
const iso = (offsetMs) => new Date(now + offsetMs).toISOString();
const mode = process.env.ORG_FIXTURE ?? "full";
const ALL = ["MEMBERS", "EVENTS", "FINANCE", "ADMISSION"];

const memberships = {
  full: [
    { id: "org-1", name: "Saigon Sound Collective", grants: ALL },
    { id: "org-2", name: "HOZO Live", grants: ["EVENTS"] },
  ],
  events: [
    { id: "org-2", name: "HOZO Live", grants: ["EVENTS"] },
    { id: "org-1", name: "Saigon Sound Collective", grants: ["FINANCE", "EVENTS"] },
  ],
  noevents: [
    { id: "org-1", name: "Saigon Sound Collective", grants: ["FINANCE", "MEMBERS"] },
    { id: "org-2", name: "HOZO Live", grants: ["EVENTS"] },
  ],
  support: [
    { id: "org-1", name: "Saigon Sound Collective", grants: ALL, support: true },
    { id: "org-2", name: "HOZO Live", grants: ALL, support: true },
  ],
  none: [],
}[mode];
const grants = (memberships[0] ?? { grants: [] }).grants;
const finance = grants.includes("FINANCE");

const page = (content, totalElements = content.length) => ({
  content,
  totalElements,
  totalPages: 1,
  number: 0,
  page: 0,
  size: 20,
});
const figures = (tickets, orders) => ({
  ticketsSold: tickets + 12,
  ticketsRefunded: 12,
  netTickets: tickets,
  orders,
  ...(finance
    ? { grossSales: tickets * 650000 + 7800000, refunds: 7800000, netSales: tickets * 650000 }
    : {}),
});
const eventRow = (id, title, status, extra = {}) => ({
  id,
  title,
  description: null,
  category: "Live concert",
  organizationId: "org-1",
  legacyConcertId: null,
  performanceCount: 2,
  preparing: status === "DRAFT",
  changesRequested: status === "CHANGES_REQUESTED",
  nextStartsAt: iso(9 * DAY),
  actionPerformanceId: id + "-p1",
  changeReason: null,
  posterUrl: null,
  status,
  contentChangeInReview: false,
  lifecycle: "LIVE",
  sales: "ON_SALE",
  ...extra,
});
const onSale = [
  ["p1", "e1", "Saigon Indie Night 2026", 4, 1180, 1500],
  ["p2", "e2", "Acoustic Rooftop Sessions", 9, 240, 400],
].map(([performanceId, eventId, title, days, netTickets, capacity]) => ({
  performanceId,
  eventId,
  title,
  startsAt: iso(days * DAY),
  netTickets,
  capacity,
  sellThrough: (netTickets / capacity) * 100,
}));

// Shapes of ManagedEvent and Venue (api/performanceManagement.ts): a draft event with one draft performance.
const venue = {
  id: "v1",
  name: "Capital Studio",
  address: "1 Nguyen Hue, District 1",
  city: "Ho Chi Minh City",
  timezone: "Asia/Ho_Chi_Minh",
  capacityHint: 1500,
  version: 1,
  spaces: [{ id: "sp1", name: "Main hall" }],
};
// ORG_EVENT=released: the performance is on sale and the event has a pending content revision.
const released = process.env.ORG_EVENT === "released";
const managedEvent = (id) => ({
  id,
  title: "Saigon Indie Night 2026",
  description: "Two-night showcase of independent bands.",
  segment: "music",
  primaryGenre: "indie",
  genres: [],
  category: "music",
  posterUrl: null,
  artistBio: null,
  ageRating: "ALL",
  refundPolicy: null,
  draftVersion: 1,
  contentVersion: 1,
  performances: [
    {
      id: id + "-p1",
      eventId: id,
      venueName: venue.name,
      venueAddress: venue.address,
      spaceName: "Main hall",
      venueSpaceId: "sp1",
      doorsOpenAt: iso(9 * DAY - 3600000),
      maxPerAccount: 6,
      startsAt: iso(9 * DAY),
      endsAt: iso(9 * DAY + 3 * 3600000),
      timezone: "Asia/Ho_Chi_Minh",
      status: released ? "ON_SALE" : "DRAFT",
      salesSuspended: false,
      saleStartAt: released ? iso(-5 * DAY) : null,
      saleEndAt: iso(9 * DAY),
      saleVersion: 0,
      layoutVersion: null,
      legacyConcertId: null,
      draftVersion: 1,
      publicVisible: false,
    },
  ],
});

// ORG_TICKETS=1: a saved map (stage, standing floor, one seated stand) with a priced sale draft.
const withTickets = process.env.ORG_TICKETS === "1";
const rect = (x, y, w, h) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const seatsOf = (row, count) =>
  Array.from({ length: count }, (_, index) => ({
    id: `s-${row}-${index + 1}`,
    label: String(index + 1),
    x: 640 + index * 40,
    y: 520 + (row.charCodeAt(0) - 65) * 44,
    accessible: false,
    restrictedView: false,
    segment: "",
    position: index,
    blocked: false,
  }));
const savedLayout = {
  version: 3,
  layout: {
    width: 1200,
    height: 800,
    backgroundUrl: null,
    shapes: [{ kind: "STAGE", label: "Stage", points: rect(300, 40, 600, 90) }],
    sections: [
      { id: "floor", code: "FLOOR", label: "Standing floor", kind: "GA", points: rect(300, 170, 600, 260), rows: [] },
      {
        id: "stand",
        code: "STAND",
        label: "Seated stand",
        kind: "ASSIGNED",
        points: rect(600, 480, 360, 200),
        rows: ["A", "B", "C"].map((label) => ({ id: "row-" + label, code: label, label, seats: seatsOf(label, 8) })),
      },
    ],
  },
};
const savedSale = {
  version: 4,
  groups: [
    { id: "g-floor", sectionId: "floor", sectionLabel: "Standing floor", kind: "GA", capacity: 900, seats: [] },
    {
      id: "g-stand",
      sectionId: "stand",
      sectionLabel: "Seated stand",
      kind: "ASSIGNED",
      capacity: 24,
      seats: ["A", "B", "C"].flatMap((row) => seatsOf(row, 8).map((seat) => ({ id: seat.id, rowLabel: row, seatLabel: seat.label, blocked: false }))),
    },
  ],
  offers: [
    { id: "o1", groupId: "g-floor", name: "Early bird", price: 450000, currency: "VND", saleStartAt: iso(-5 * DAY), saleEndAt: iso(2 * DAY), active: true, description: null, minPerOrder: 1 },
    { id: "o2", groupId: "g-floor", name: "Standard", price: 650000, currency: "VND", saleStartAt: iso(-5 * DAY), saleEndAt: iso(9 * DAY), active: true, description: "Standing entry", minPerOrder: 2 },
    { id: "o3", groupId: "g-stand", name: "Seated", price: 1200000, currency: "VND", saleStartAt: iso(-5 * DAY), saleEndAt: iso(9 * DAY), active: true, description: null, minPerOrder: 1 },
  ],
};

export function fixture(url) {
  const path = url.pathname;
  const params = url.searchParams;
  if (path === "/api/organizer/manage/v2/venues") return [venue];
  if (/\/venues\/[^/]+\/templates$/.test(path)) return [];
  const draft = path.match(/^\/api\/organizer\/manage\/v2\/performances\/[^/]+\/(layout|sale|publication)$/);
  if (draft?.[1] === "layout") return withTickets ? savedLayout : { version: 0, layout: null };
  if (draft?.[1] === "sale") return withTickets ? savedSale : { version: 0, groups: [], offers: [] };
  if (draft?.[1] === "publication")
    return released
      ? { status: "RELEASED", saleVersion: 4, ticketingAcknowledged: true, checkinAcknowledged: true, review: { id: "r1", performanceId: "e1-p1", publishAt: iso(-5 * DAY), state: "RELEASED", reason: null, summary: {} } }
      : { status: "DRAFT", saleVersion: 0, ticketingAcknowledged: false, checkinAcknowledged: false, review: null };
  if (/\/performances\/[^/]+\/sales$/.test(path))
    return { status: "ON_SALE", salesSuspended: false, ticketingAcknowledged: true, pause: null, request: null, disruption: null };
  if (/\/performances\/[^/]+\/staff$/.test(path)) return [{ staffId: "s1", grantedAt: iso(-DAY) }];
  if (/\/admission-staff$/.test(path))
    return [
      { accountId: "s1", email: "minh@saigonsound.vn", fullName: "Minh Anh" },
      { accountId: "s2", email: "linh@saigonsound.vn", fullName: "Linh Tran" },
    ];
  if (path.endsWith("/checkins"))
    return { content: [{ id: "a1", ticketId: "t1abcdef", concertId: "e1-p1", staffId: "s1", checkedAt: iso(-120000), syncAt: null, offline: false, gate: "North", ticketStatus: "USED", referenceCode: "VE-1042", ticketTypeName: "Standard" }], totalElements: 1, totalPages: 1, number: 0, size: 10, first: true, last: true, empty: false };
  if (path.endsWith("/guest-lists"))
    return { content: [{ id: "g1", concertId: "e1-p1", phone: "0901234567", fullName: "Nguyen Van An", category: "VIP", sponsorName: "Sao Viet", notes: null, active: true, importedAt: iso(-DAY), batchFile: "guests.csv", checkedInAt: null, checkinGate: null }], totalElements: 1, totalPages: 1, number: 0, size: 20, first: true, last: true, empty: false };
  if (path.endsWith("/batch-logs"))
    return { content: [{ id: "b1", jobName: "guest-import", concertId: "e1-p1", source: "UPLOAD", fileName: "guests.csv", checksum: null, status: "SUCCESS", startedAt: iso(-DAY), completedAt: iso(-DAY + 4000), totalRows: 12, successRows: 11, errorRows: 1, errorDetail: null, filePath: null, errorReportPath: null }], totalElements: 1, totalPages: 1, number: 0, size: 20, first: true, last: true, empty: false };
  const preview = path.match(/\/events\/([^/]+)\/preview$/);
  if (preview) return managedEvent(preview[1]);
  const content = path.match(/^\/api\/organizer\/manage\/v2\/events\/([^/]+)\/content$/);
  if (content)
    return {
      event: managedEvent(content[1]),
      revision: released
        ? {
            eventId: content[1],
            revision: 2,
            state: "CHANGES_REQUESTED",
            content: {
              title: "Saigon Indie Night 2026: Extended Edition",
              description: "Two-night showcase of independent bands, now with a late set.",
              translations: {},
              artistBio: null,
              ageRating: "ALL",
              refundPolicy: null,
              classification: { segment: "music", primaryGenre: "indie", secondaryGenres: [] },
            },
            posterUrl: null,
            posterChanged: false,
            reason: "Please shorten the description to two sentences.",
            submittedAt: iso(-DAY),
            decidedAt: iso(-3600000),
          }
        : null,
    };
  const managed = path.match(/^\/api\/organizer\/manage\/v2\/events\/([^/]+)$/);
  if (managed) return managedEvent(managed[1]);
  if (path === "/api/organizations") return memberships;
  if (path === "/api/organizer/manage/v2/event-directory") {
    const status = params.get("status");
    if (status === "CHANGES_REQUESTED")
      return page(
        params.get("size") === "1"
          ? []
          : [eventRow("e3", "Winter Jazz Evenings", status, { changeReason: "Update the venue map" })],
        2,
      );
    if (status === "PREPARING") return page([eventRow("e4", "Mekong Folk Revival", "DRAFT")]);
    const q = (params.get("q") ?? "").toLowerCase();
    const rows = [
      eventRow("e1", "Saigon Indie Night 2026", "ON_SALE", { lifecycle: "LIVE", sales: "ON_SALE", performanceCount: 2 }),
      eventRow("e2", "Acoustic Rooftop Sessions", "ON_SALE", { lifecycle: "LIVE", sales: "ON_SALE", performanceCount: 4, contentChangeInReview: true }),
      eventRow("e3", "Winter Jazz Evenings", "CHANGES_REQUESTED", { lifecycle: "DRAFT", sales: "NOT_ON_SALE", changeReason: "Update the venue map" }),
      eventRow("e4", "Mekong Folk Revival", "DRAFT", { lifecycle: "DRAFT", sales: "NOT_ON_SALE", performanceCount: 0, nextStartsAt: null }),
    ].filter((row) => !q || row.title.toLowerCase().includes(q));
    if (process.env.ORG_EMPTY === "1") return page([]);
    return page(rows);
  }
  if (path === "/api/organizer/manage/refund-requests") return page([], 4);
  if (path === "/api/organizer/sales/summary") {
    const tickets = params.get("from") && now - Date.parse(params.get("from")) < 2 * DAY ? 38 : 264;
    return {
      scope: { type: "ORGANIZATION", name: "Saigon Sound Collective" },
      from: iso(-7 * DAY),
      to: iso(0),
      timezone: "Asia/Ho_Chi_Minh",
      provisional: false,
      ...figures(tickets, 21),
      ...(params.get("compare") === "previous" ? { previous: { scope: { type: "ORGANIZATION" }, from: iso(-14 * DAY), to: iso(-7 * DAY), timezone: "Asia/Ho_Chi_Minh", provisional: false, ...figures(Math.round(tickets * 0.8), 18) } } : {}),
    };
  }
  if (path === "/api/organizer/sales/trend") {
    const days = 7;
    return {
      groupBy: "day",
      timezone: "Asia/Ho_Chi_Minh",
      from: iso(-days * DAY),
      to: iso(0),
      provisional: false,
      buckets: Array.from({ length: days }, (_, index) => ({
        start: new Date(now - (days - 1 - index) * DAY).toISOString().slice(0, 10),
        ...figures([22, 31, 18, 44, 52, 38, 59][index], 3 + index),
      })),
    };
  }
  if (path === "/api/organizer/sales/events/progress")
    return (params.get("eventIds") ?? "").split(",").filter(Boolean).map((eventId, index) => ({
      eventId,
      netTickets: [1180, 240, 0, 60][index % 4],
      ...(index % 4 === 2 ? {} : { capacity: [1500, 400, 0, 200][index % 4] || undefined, sellThrough: 50 }),
    }));
  if (path === "/api/organizer/manage/v2/operations-report") return page([]);
  if (/^\/api\/organizations\/[^/]+\/profile$/.test(path))
    return {
      organizationId: "org-1",
      displayName: "Saigon Sound Collective",
      contactEmail: "hello@saigonsound.test",
      reportingTimezone: "Asia/Ho_Chi_Minh",
      reportingCurrency: "VND",
      version: 1,
      canEditProfile: true,
      canEditStatementDetails: true,
    };
  if (/^\/api\/organizations\/[^/]+\/members$/.test(path))
    return [{ accountId: "a1", grants: ALL, active: true, email: "owner@test", fullName: "Owner", role: "ORGANIZER" }];
  if (path === "/api/organizer/sales/on-sale") return onSale;
  if (path === "/api/organizer/sales/upcoming") return onSale;
  if (path === "/api/organizer/exchange-rate/usd") return null;
  if (path.endsWith("/invitations/email"))
    return mode === "full"
      ? [
          { id: "i1", email: "huong.le@saigonsound.vn", expiresAt: iso(5 * DAY), delivered: true },
          { id: "i2", email: "khoa.vo@saigonsound.vn", expiresAt: iso(6 * DAY), delivered: false },
        ]
      : [];
  if (/^\/api\/organizations\/[^/]+\/members$/.test(path))
    return [
      { accountId: "admin-1", grants: ALL, active: true, membershipActive: true, email: "admin@example.test", fullName: "Lan Pham", role: "ORGANIZER" },
      { accountId: "m2", grants: ["EVENTS", "ADMISSION"], active: true, membershipActive: true, email: "thao.nguyen@saigonsound.vn", fullName: "Thao Nguyen", role: "ORGANIZER" },
      { accountId: "m3", grants: ["FINANCE"], active: true, membershipActive: false, email: "duc.tran@saigonsound.vn", fullName: "Duc Tran", role: "ORGANIZER" },
      { accountId: "m4", grants: ["EVENTS"], active: false, membershipActive: true, email: "mai.pham@saigonsound.vn", fullName: "Mai Pham", role: "ORGANIZER" },
    ];
  if (/^\/api\/organizations\/[^/]+\/profile$/.test(path))
    return {
      organizationId: "org-1",
      displayName: "Saigon Sound Collective",
      contactEmail: "hello@saigonsound.vn",
      contactPhone: "+84 28 3822 0000",
      website: "https://saigonsound.vn",
      legalName: "Saigon Sound Collective Co., Ltd.",
      taxCode: "0312345678",
      billingAddress: "12 Nguyen Hue, District 1, Ho Chi Minh City",
      reportingTimezone: "Asia/Ho_Chi_Minh",
      reportingCurrency: "VND",
      version: 3,
      canEditProfile: grants.includes("MEMBERS"),
      canEditStatementDetails: grants.includes("MEMBERS") || finance,
    };
  if (path.endsWith("/checkin-summary"))
    return {
      concertId: path.split("/")[4],
      totalTickets: 1180,
      validTickets: 900,
      usedTickets: 280,
      cancelledTickets: 0,
      transferredTickets: 0,
      checkedIn: 280,
      onlineCheckins: 260,
      offlineCheckins: 20,
      latestCheckedAt: iso(-3600000),
      datasetUpdatedAt: iso(-60000),
      gates: [{ gate: "North", checkedIn: 180 }, { gate: null, checkedIn: 100 }],
      guestsTotal: 12,
      guestsCheckedIn: 3,
    };
  return undefined;
}
