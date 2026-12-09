#!/usr/bin/env node
// Buyer showcase seed for a local TicketBox stack. Node 24, no dependencies.
//
//   node scripts/seed/buyer.mjs [base-url] [--project=NAME] [--env-file=PATH]
//
// Run it after demo.mjs (and optionally bulk.mjs and organizer.mjs). It makes every buyer-facing state demonstrable
// through the real APIs: an event on sale with several dates (general admission, zones and a reserved-seating map),
// a performance that really sells out (and Catalog's SOLD_OUT badge, driven by Ticketing's availability signal), a
// paused sale, a postponed and a cancelled event with paid orders, sales that open later (waiting room closed and
// open), and three buyer accounts: one with every order, ticket, transfer, refund and notification state, one that
// takes part in the transfers, and one with nothing at all (empty states). A failed MOCK payment leaves the order
// awaiting payment with a FAILED attempt (Ticketing has no PAYMENT_FAILED transition), which is the state seeded. One organizer-owned event waits in release
// review so the organizer can open its preview.
//
// SQL through "docker compose exec" is used only where no API exists, and only on a LOCAL stack: (1) poster_url of
// the seeded events (Cloudinary is not configured locally, so posters are the SVG files in frontend/public/seed-posters,
// served by the web image), (2) ending the 15-minute payment window of one order so the "expired" state exists, and
// (3) reading the id of the refund case that an approved refund request opened. Pass --project=NAME (or
// TICKETBOX_COMPOSE_PROJECT, TICKETBOX_COMPOSE_ENV_FILE, TICKETBOX_COMPOSE_FILES) so that SQL reaches the same
// Compose project as the base URL.
//
// Re-running skips what exists (events by title, accounts, the order set of the main buyer) and tops up the one state
// that ages by itself: an order that is awaiting payment. A run that failed halfway is not repaired: remove the
// volumes ("docker compose down -v") and start again. Logins use TICKETBOX_DEMO_PASSWORD (default password123).
// The manifest goes to .artifacts/seed/buyer-manifest.json.
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => args.find((arg) => arg.startsWith('--' + name + '='))?.split('=')[1];
const BASE = (args.find((arg) => !arg.startsWith('--')) ?? process.env.TICKETBOX_URL ?? 'http://localhost:18091').replace(/\/$/, '');
const PASSWORD = process.env.TICKETBOX_DEMO_PASSWORD ?? 'password123';
const MANIFEST = '.artifacts/seed/buyer-manifest.json';
const DOMAIN = 'buyer.seed.ticketbox.test';
const ORGANIZATION_NAME = 'Sao Việt Live';
const prefix = '/api/organizer/manage/v2';
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts);
const at = (ms) => new Date(Date.now() + ms).toISOString();
const problems = [];

async function api(method, path, { token, body, headers = {}, expected = [200, 201, 202, 204] } = {}) {
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      if (attempt < 8) { await sleep(1000 * (attempt + 1)); continue; }
      throw error;
    }
    if ([429, 502, 503, 504].includes(response.status) && !expected.includes(response.status) && attempt < 10) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    const text = await response.text();
    let payload = {};
    let readable = true;
    try { payload = text ? JSON.parse(text) : {}; } catch { readable = false; }
    if (!expected.includes(response.status) || !readable) {
      const error = new Error(method + ' ' + path + ' -> ' + response.status + ' ' + text.slice(0, 300));
      error.status = response.status;
      throw error;
    }
    return payload.data ?? payload;
  }
}

async function until(label, check, { seconds = 120, every = 2000 } = {}) {
  const deadline = Date.now() + seconds * 1000;
  let last;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) { last = error; }
    await sleep(every);
  }
  throw new Error('Timed out waiting for ' + label + (last ? ': ' + last.message : ''));
}

/** Runs a step that may fail without stopping the seed; the failure is reported at the end. */
async function attempt(label, task) {
  try {
    return await task();
  } catch (error) {
    problems.push(label + ': ' + error.message.slice(0, 240));
    log('  problem in', label + ':', error.message.slice(0, 200));
    return undefined;
  }
}

// ---------------------------------------------------------------- SQL (local only)

const COMPOSE_PROJECT = flag('project') ?? process.env.TICKETBOX_COMPOSE_PROJECT;
const COMPOSE_ENV_FILE = flag('env-file') ?? process.env.TICKETBOX_COMPOSE_ENV_FILE;
const COMPOSE_FILES = (process.env.TICKETBOX_COMPOSE_FILES ?? '').split(',').filter(Boolean);
const COMPOSE = ['compose', ...(COMPOSE_PROJECT ? ['-p', COMPOSE_PROJECT] : []), ...(COMPOSE_ENV_FILE ? ['--env-file', COMPOSE_ENV_FILE] : []),
  ...COMPOSE_FILES.flatMap((file) => ['-f', file])];

function sql(service, statement) {
  const result = spawnSync('docker', [...COMPOSE, 'exec', '-T', service + '-db', 'sh', '-c',
    'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -q'], { input: statement, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(service + ' SQL failed: ' + (result.stderr || result.stdout));
  return result.stdout.trim();
}
const literal = (value) => value === null ? 'NULL' : "'" + String(value).replace(/'/g, "''") + "'";

const POSTERS = ['saigon-am-sac', 'pho-co-acoustic', 'jazz-tren-song', 'nhac-phim-ky-uc', 'mua-dong-festival', 'mo-ban-som',
  'phong-cho-live', 'anh-sao-concert', 'dem-tho-nhac', 'hoa-nhac-giao-huong'];

// ---------------------------------------------------------------- data

const rectangle = (left, top, right, bottom) =>
  [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => ({ x, y }));

const ACCOUNTS = {
  lan: { email: 'lan@' + DOMAIN, name: 'Nguyễn Ngọc Lan', note: 'Main buyer: orders, tickets, transfers, refunds and notifications in every state' },
  khang: { email: 'khang@' + DOMAIN, name: 'Trần Quốc Khang', note: 'Takes part in the transfers, bought out the sold-out show, waits in the open waiting room' },
  ha: { email: 'ha@' + DOMAIN, name: 'Phạm Thu Hà', note: 'No orders, tickets or notifications (empty states)' },
};

/**
 * One event per entry. perf: mode ga | zones | seated; show = days until the show; saleIn = ms until the sale opens
 * (default a minute: the release flow only opens sales in the future); capacity applies to ga.
 */
const SHOWS = [
  { key: 'saigon', title: 'Sài Gòn Âm Sắc 2027', poster: 'saigon-am-sac', genre: 'vpop',
    about: 'Ba đêm nhạc tại Sài Gòn: khu đứng, khu theo giá và sơ đồ ghế ngồi đánh số.',
    perfs: [{ mode: 'zones', show: 21, price: 550000 }, { mode: 'seated', show: 22, price: 700000 }, { mode: 'ga', show: 28, price: 450000, capacity: 600 }] },
  { key: 'soldout', title: 'Phố Cổ Acoustic Night', poster: 'pho-co-acoustic', genre: 'acoustic',
    about: 'Một đêm acoustic nhỏ trong quán cà phê phố cổ, chỉ vài chỗ ngồi.',
    perfs: [{ mode: 'ga', show: 12, price: 350000, capacity: 4 }] },
  { key: 'paused', title: 'Jazz Trên Sông', poster: 'jazz-tren-song', genre: 'jazz',
    about: 'Jazz trên du thuyền sông Sài Gòn.', perfs: [{ mode: 'ga', show: 16, price: 480000, capacity: 200 }] },
  { key: 'postponed', title: 'Gala Nhạc Phim: Ký Ức Điện Ảnh', poster: 'nhac-phim-ky-uc', genre: 'classical',
    about: 'Dàn nhạc giao hưởng chơi lại những bản nhạc phim kinh điển.', perfs: [{ mode: 'ga', show: 20, price: 520000, capacity: 300 }] },
  { key: 'cancelled', title: 'Hội Chợ Âm Nhạc Mùa Đông', poster: 'mua-dong-festival', genre: 'music-festival', segment: 'festivals',
    about: 'Lễ hội ngoài trời với nhiều sân khấu.', perfs: [{ mode: 'ga', show: 18, price: 390000, capacity: 500 }] },
  { key: 'soon', title: 'Đêm Nhạc Mở Bán Sớm', poster: 'mo-ban-som', genre: 'edm',
    about: 'Vé sẽ mở bán trong vài giờ tới; phòng chờ chưa mở.', perfs: [{ mode: 'ga', show: 40, price: 600000, capacity: 800, saleIn: 6 * HOUR }] },
  { key: 'room', title: 'Live Concert: Phòng Chờ Mở', poster: 'phong-cho-live', genre: 'rock',
    about: 'Vé mở bán sau chưa đầy một giờ: phòng chờ đã mở để người mua xếp hàng trước.', perfs: [{ mode: 'ga', show: 30, price: 650000, capacity: 300, saleIn: 45 * MINUTE }] },
  { key: 'anhsao', title: 'Ánh Sao Concert', poster: 'anh-sao-concert', genre: 'vpop',
    about: 'Đêm nhạc lớn: nơi tài khoản mẫu có đủ trạng thái đơn hàng, vé, chuyển nhượng và hoàn vé.',
    perfs: [{ mode: 'ga', show: 14, price: 450000, capacity: 500, maxPerAccount: 20 }] },
  { key: 'preview', title: 'Đêm Thơ và Nhạc', poster: 'dem-tho-nhac', genre: 'acoustic', stage: 'review',
    about: 'Sự kiện đang chờ duyệt phát hành: nhà tổ chức xem trước được trang người mua.', perfs: [{ mode: 'ga', show: 45, price: 300000, capacity: 150, saleIn: 3 * DAY }] },
];

// ---------------------------------------------------------------- show lifecycle (organizer + admin APIs)

class Show {
  constructor(ctx, spec) {
    Object.assign(this, spec);
    this.ctx = ctx;
    this.scope = { 'X-Organization-Id': ctx.organization.id };
    this.perfs = spec.perfs.map((perf, index) => ({ ...perf, index }));
  }

  call(method, path, body, expected) {
    return api(method, prefix + path, { token: this.ctx.admin.accessToken, headers: this.scope, body, expected });
  }

  organizerCall(method, path, body, expected) {
    return api(method, prefix + path, { token: this.ctx.organizer.accessToken, headers: this.scope, body, expected });
  }

  async find() {
    const query = new URLSearchParams({ query: this.title, organizationId: this.ctx.organization.id, size: '50' });
    const page = await api('GET', '/api/admin/v2/events?' + query, { token: this.ctx.admin.accessToken });
    return page.content.find((event) => event.title === this.title);
  }

  async create() {
    this.event = await this.call('POST', '/events', {
      title: this.title, segment: this.segment ?? 'concerts', primaryGenre: this.genre, genres: [],
      description: this.about, ageRating: 'ALL',
      refundPolicy: 'Hoàn vé đến 7 ngày trước giờ mở cửa. Sau thời hạn này vé không được hoàn.',
    });
    for (const perf of this.perfs) await this.createPerformance(perf);
  }

  async createPerformance(perf) {
    const venue = await this.ctx.venue();
    const startsAt = new Date(Date.now() + perf.show * DAY);
    startsAt.setUTCHours(12, 0, 0, 0); // 19:00 in Viet Nam
    const ends = new Date(startsAt.getTime() + 3 * HOUR);
    perf.performance = await this.call('POST', '/events/' + this.event.id + '/performances', {
      venueSpaceId: venue.spaces[0].id, startsAt: startsAt.toISOString(), endsAt: ends.toISOString(),
      doorsOpenAt: new Date(startsAt.getTime() - HOUR).toISOString(), timezone: 'Asia/Ho_Chi_Minh',
      saleStartAt: at(perf.saleIn ?? MINUTE + 15 * SECOND), saleEndAt: new Date(startsAt.getTime() - 2 * HOUR).toISOString(),
      maxPerAccount: perf.maxPerAccount ?? 4, publicVisible: true,
    });
    perf.id = perf.performance.id;
    perf.path = '/performances/' + perf.id;
    perf.window = { start: perf.performance.saleStartAt, end: perf.performance.saleEndAt };
    await this.author(perf);
  }

  async author(perf) {
    let layoutVersion = 0;
    const groups = [];
    if (perf.mode === 'seated') {
      const floor = randomUUID(), reserved = randomUUID();
      const rows = ['A', 'B', 'C', 'D'].map((code, rowIndex) => ({
        id: randomUUID(), code, label: code,
        seats: Array.from({ length: 10 }, (_, index) => ({
          id: randomUUID(), label: String(index + 1), x: 54 + index * 4, y: 30 + rowIndex * 9, accessible: index === 0,
          restrictedView: false, blocked: false, segment: code, position: index + 1,
        })),
      }));
      perf.seats = rows.flatMap((row) => row.seats.map((seat) => ({ ...seat, rowLabel: row.label })));
      await this.call('PUT', perf.path + '/layout', {
        expectedVersion: 0,
        layout: {
          width: 100, height: 80,
          shapes: [{ kind: 'STAGE', label: 'Sân khấu', points: rectangle(30, 4, 70, 16) }],
          sections: [
            { id: floor, code: 'FL', label: 'Khu đứng', kind: 'GA', points: rectangle(4, 22, 46, 76), rows: [] },
            { id: reserved, code: 'RS', label: 'Ghế ngồi', kind: 'ASSIGNED', points: rectangle(50, 22, 96, 76), rows },
          ],
        },
      });
      layoutVersion = 1;
      groups.push(
        { id: randomUUID(), sectionId: floor, sectionLabel: 'Khu đứng', kind: 'GA', capacity: 150, seats: [], offer: ['Vé khu đứng', 1] },
        { id: randomUUID(), sectionId: reserved, sectionLabel: 'Ghế ngồi', kind: 'ASSIGNED', capacity: perf.seats.length,
          seats: perf.seats.map((seat) => ({ id: seat.id, rowLabel: seat.rowLabel, seatLabel: seat.label, blocked: false })),
          offer: ['Vé ghế ngồi', 1.8] },
      );
    } else {
      const tiers = perf.mode === 'zones' ? [['Khu VIP', 2, 60], ['Khu A', 1.4, 150], ['Khu B', 1, 250]] : [['Vé phổ thông', 1, perf.capacity ?? 200]];
      for (const [name, factor, capacity] of tiers) {
        groups.push({ id: randomUUID(), sectionId: null, sectionLabel: name, kind: 'GA', capacity, seats: [], offer: [name, factor] });
      }
    }
    const offers = groups.map((group) => ({
      id: randomUUID(), groupId: group.id, name: group.offer[0], price: Math.round((perf.price * group.offer[1]) / 10000) * 10000,
      currency: 'VND', saleStartAt: perf.window.start, saleEndAt: perf.window.end, active: true,
    }));
    const sale = await this.call('PUT', perf.path + '/sale', { expectedSaleVersion: 0, groups: groups.map(({ offer, ...group }) => group), offers });
    Object.assign(perf, { offers, groups, saleVersion: sale.version, layoutVersion });
  }

  async submit(perf, publishAt) {
    const event = await this.call('GET', '/events/' + this.event.id);
    const current = event.performances?.find((item) => item.id === perf.id) ?? perf.performance;
    const status = await this.call('POST', perf.path + '/publication', {
      expectedSaleVersion: perf.saleVersion, expectedLayoutVersion: perf.layoutVersion,
      expectedEventDraftVersion: event.draftVersion ?? this.event.draftVersion, expectedScheduleDraftVersion: current.draftVersion,
      publishAt,
    });
    perf.review = status.review;
  }

  approve(perf) {
    return api('POST', '/api/admin/v2/performance-reviews/' + perf.id, {
      token: this.ctx.admin.accessToken, body: { revision: perf.review.id, action: 'APPROVE' },
    });
  }

  waitForSync(perf) {
    return until(this.title + ' to reach Ticketing and Check-in', async () => {
      const status = await this.call('GET', perf.path + '/publication');
      return status.ticketingAcknowledged && status.checkinAcknowledged;
    }, { seconds: 400 });
  }

  /** Creates the event, or reloads its performances when it exists, and releases it unless it waits in review. */
  async run() {
    const found = await this.find();
    if (found) {
      await this.reload(found);
      log('exists, skipped:', this.title);
      return { created: false };
    }
    log('create:', this.title);
    await this.create();
    for (const perf of this.perfs) {
      await this.submit(perf, at(this.stage === 'review' ? DAY : 12 * SECOND));
      if (this.stage !== 'review') await this.approve(perf);
    }
    if (this.stage !== 'review') await Promise.all(this.perfs.map((perf) => this.waitForSync(perf)));
    return { created: true };
  }

  /** Reads performance and offer ids back from the public API so that a re-run can buy again. */
  async reload(found) {
    this.event = { id: found.id ?? found.eventId };
    const details = await api('GET', '/api/v2/events/' + this.event.id).catch(() => ({ performances: [] })); // not public yet while in review
    if (details.performances.length) this.perfs = await Promise.all(details.performances.sort((a, b) => a.startsAt.localeCompare(b.startsAt)).map(async (item, index) => {
      const availability = await api('GET', '/api/v2/performances/' + item.id + '/availability').catch(() => null);
      const spec = this.perfs[index] ?? {};
      const assigned = (availability?.groups ?? []).find((group) => group.kind === 'ASSIGNED');
      const seatList = assigned ? (await api('GET', '/api/v2/performances/' + item.id + '/availability/sections/' + assigned.sectionId)).seats.filter((seat) => seat.available) : undefined;
      return { ...spec, seats: seatList, id: item.id, path: '/performances/' + item.id, performance: item, window: { start: item.saleStartAt, end: item.saleEndAt },
        layoutVersion: item.layoutVersion ?? 0, groups: availability?.groups ?? [], offers: (availability?.groups ?? []).flatMap((group) => group.offers.map((offer) => ({ ...offer, groupId: group.id }))) };
    }));
  }
}

// ---------------------------------------------------------------- buyer actions

const waitForSaleOpen = (perf) => until('the sale to open', async () => Date.now() >= Date.parse(perf.window.start) + 3 * SECOND, { seconds: 400, every: 1000 });

async function placeOrder(perf, buyer, items) {
  const sale = '/api/v2/performances/' + perf.id;
  const queue = '/api/queue/concerts/' + perf.id;
  for (let tries = 0; ; tries++) {
    try {
      await api('POST', queue + '/join', { token: buyer.accessToken });
      const token = await until('a queue pass', async () =>
        (await api('GET', queue + '/status', { token: buyer.accessToken })).queueAccessToken, { seconds: 60, every: 1000 });
      const hold = await api('PUT', sale + '/hold', {
        token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
        body: { layoutVersion: perf.layoutVersion || null, holdVersion: 0, items },
      });
      return await api('POST', sale + '/orders', {
        token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
        body: { holdVersion: hold.version },
      });
    } catch (error) {
      if (tries >= 3) throw error;
      await sleep(3000 * (tries + 1));
    }
  }
}

const initiate = async (buyer, orderId) => {
  await until('payment initiation', () =>
    api('POST', '/api/payments/' + orderId + '/initiate', { token: buyer.accessToken, body: { provider: 'MOCK' }, expected: [200, 202] }));
  await until('the payment to be ready', async () =>
    (await api('GET', '/api/payments/' + orderId + '/status', { token: buyer.accessToken })).attemptState === 'READY');
};

async function pay(buyer, orderId) {
  await initiate(buyer, orderId);
  await until('the order to be paid', async () => {
    await api('POST', '/api/mock-payments/' + orderId + '/success', { token: buyer.accessToken, expected: [200, 204, 409] });
    return (await api('GET', '/api/orders/' + orderId, { token: buyer.accessToken })).status === 'PAID';
  });
}

const tickets = async (buyer) => api('GET', '/api/tickets', { token: buyer.accessToken });

/** Buys, optionally pays, and returns the order with the tickets it issued (found as new ids in the wallet). */
async function buy(perf, buyer, items, mode = 'pay') {
  await waitForSaleOpen(perf);
  const known = new Set((await tickets(buyer)).map((ticket) => ticket.id));
  const order = await placeOrder(perf, buyer, items);
  if (mode === 'pay') await pay(buyer, order.id);
  if (mode === 'awaiting') await initiate(buyer, order.id);
  if (mode === 'fail') {
    await initiate(buyer, order.id);
    await until('the payment to fail', async () => {
      await api('POST', '/api/mock-payments/' + order.id + '/fail', { token: buyer.accessToken, expected: [200, 204, 409] });
      return (await api('GET', '/api/payments/' + order.id + '/status', { token: buyer.accessToken })).attemptState === 'FAILED';
    });
  }
  let issued = [];
  if (mode === 'pay') {
    const wanted = items.reduce((sum, item) => sum + (item.quantity ?? 1), 0);
    issued = await until('tickets of order ' + order.id, async () => {
      const fresh = (await tickets(buyer)).filter((ticket) => !known.has(ticket.id));
      return fresh.length >= wanted ? fresh : null;
    }, { seconds: 90, every: 1500 });
  }
  return { order, tickets: issued };
}

const offerItems = (perf, quantity = 1, index = 0) => [{ offerId: perf.offers[index].id, quantity }];

// ---------------------------------------------------------------- refunds and transfers

async function settleCase(ctx, orderId, caseId, amount) {
  const path = '/api/admin/orders/' + orderId + '/refunds';
  const action = (kind, extra = {}) => ({ actionId: randomUUID(), action: kind, detail: 'Hoàn vé theo yêu cầu của người mua', ...extra });
  await until('the refund approval', async () => {
    const result = await api('POST', path, { token: ctx.admin.accessToken, body: action('APPROVE', { caseId }), expected: [200, 409, 503] });
    return result.state === 'APPROVED';
  }, { seconds: 90, every: 2000 });
  await api('POST', path, { token: ctx.admin.accessToken, body: action('CONFIRM', {
    caseId, amount, externalReference: 'SEED-' + orderId.slice(0, 8).toUpperCase(), occurredAt: new Date(Date.now() - 5 * SECOND).toISOString(),
  }) });
}

async function caseOf(orderId) {
  return until('the refund case of ' + orderId, async () => {
    // SQL (local only): no API lists the case id of an organizer-approved request by order.
    const row = sql('payment', 'SELECT request_id, amount FROM refund_reviews WHERE order_id = ' + literal(orderId));
    if (!row) return null;
    const [id, amount] = row.split('|');
    return { id, amount: Number(amount) };
  }, { seconds: 60, every: 2000 });
}

/** Files a refund request for an order and takes it to a target status. */
async function refundRequest(ctx, show, buyer, orderId, target, reason, note) {
  const request = await api('POST', '/api/orders/' + orderId + '/refund-requests', { token: buyer.accessToken, body: { reason }, expected: [201] });
  if (target === 'REQUESTED') return request;
  const decide = (verb, body) => api('POST', '/api/organizer/manage/refund-requests/' + request.id + '/' + verb,
    { token: ctx.organizer.accessToken, headers: show.scope, body });
  if (target === 'WITHDRAWN') {
    await api('POST', '/api/orders/' + orderId + '/refund-requests/' + request.id + '/withdraw', { token: buyer.accessToken });
  } else if (target === 'REJECTED') {
    await decide('reject', { note });
  } else {
    await decide('approve');
    if (target !== 'APPROVED') {
      const found = await caseOf(orderId);
      if (target === 'REFUNDED') await settleCase(ctx, orderId, found.id, found.amount);
      if (target === 'FAILED') {
        await api('POST', '/api/admin/orders/' + orderId + '/refunds', { token: ctx.admin.accessToken, expected: [200, 409], body: {
          actionId: randomUUID(), action: 'ABORT', caseId: found.id, detail: 'Nhà cung cấp thanh toán không thể hoàn tiền cho giao dịch này' } });
      }
    }
  }
  return request;
}

const offerTransfer = (from, ticketId, to) =>
  api('POST', '/api/tickets/' + ticketId + '/transfers', { token: from.accessToken, body: { email: to.email }, expected: [200, 201] });
const decideTransfer = (who, transferId, action) =>
  api('POST', '/api/tickets/transfers/' + transferId + '/' + action, { token: who.accessToken });

// ---------------------------------------------------------------- main

async function account(spec) {
  let session;
  try {
    session = await api('POST', '/api/auth/login', { body: { email: spec.email, password: PASSWORD } });
  } catch (error) {
    if (![400, 401, 404].includes(error.status)) throw error;
    await api('POST', '/api/auth/register', { body: { email: spec.email, password: PASSWORD, fullName: spec.name, phone: '09' + String(10000000 + Math.floor(Math.random() * 89999999)) }, expected: [200, 201] });
    session = await api('POST', '/api/auth/login', { body: { email: spec.email, password: PASSWORD } });
  }
  return Object.assign(session, { email: spec.email });
}

async function setupOrganization(admin, organizer) {
  const organizations = await api('GET', '/api/admin/organizations', { token: admin.accessToken });
  let found = (organizations.content ?? organizations).find((organization) => organization.name === ORGANIZATION_NAME);
  if (!found) {
    found = await api('POST', '/api/admin/organizations', { token: admin.accessToken, body: { name: ORGANIZATION_NAME, initialManagerId: organizer.user.id }, expected: [201] });
    log('created organization', ORGANIZATION_NAME);
  }
  const path = '/api/admin/organizations/' + found.id + '/sales-permission';
  if (!(await api('GET', path, { token: admin.accessToken })).enabled) {
    await api('PUT', path, { token: admin.accessToken, body: { enabled: true } });
  }
  return { id: found.id, name: ORGANIZATION_NAME };
}

async function main() {
  await until('the gateway', () => api('GET', '/api/health'), { seconds: 180, every: 3000 });
  mkdirSync('.artifacts/seed', { recursive: true });
  const admin = await api('POST', '/api/auth/login', { body: { email: 'admin@ticketbox.com', password: PASSWORD } });
  const organizer = await api('POST', '/api/auth/login', { body: { email: 'organizer@ticketbox.com', password: PASSWORD } });
  const buyers = {};
  for (const [key, spec] of Object.entries(ACCOUNTS)) buyers[key] = await account(spec);
  const { lan, khang } = buyers;
  const organization = await setupOrganization(admin, organizer);
  const ctx = { admin, organizer, organization, buyers };
  let venue;
  ctx.venue = () => venue ??= api('POST', prefix + '/venues', {
    token: admin.accessToken, headers: { 'X-Organization-Id': organization.id },
    body: { name: 'Nhà hát Sao Việt', address: '12 Lê Lợi, Quận 1, Hồ Chí Minh', spaceName: 'Sân khấu chính', city: 'Hồ Chí Minh', timezone: 'Asia/Ho_Chi_Minh', capacityHint: 2000 },
  });

  log('events');
  const shows = Object.fromEntries(SHOWS.map((spec) => [spec.key, new Show(ctx, spec)]));
  const results = {};
  for (const show of Object.values(shows)) {
    // Events are created one after another (they share the organization's venue), then released together.
    results[show.key] = await show.run();
  }

  const record = { generatedAt: new Date().toISOString(), baseUrl: BASE, organization, accounts: {}, events: {}, orders: {}, notes: [] };
  const eventId = (show) => show.event.id;
  for (const show of Object.values(shows)) record.events[show.key] = { title: show.title, eventId: eventId(show), performances: show.perfs.map((perf) => perf.id) };

  const has = async (buyer, perf) => (await api('GET', '/api/orders/my', { token: buyer.accessToken })).some((order) => order.concertId === perf.id);
  const lanHas = (perf) => has(lan, perf);

  // --- sold out: the whole stock goes through MOCK checkout, then Ticketing's availability signal reaches Catalog
  if (!(await has(khang, shows.soldout.perfs[0]))) {
    const perf = shows.soldout.perfs[0];
    await attempt('sold out', async () => {
      await buy(perf, khang, offerItems(perf, 4));
      await until('Catalog to show SOLD_OUT', async () => {
        const page = await api('GET', '/api/admin/v2/events?query=' + encodeURIComponent(shows.soldout.title), { token: admin.accessToken });
        return page.content.find((event) => event.title === shows.soldout.title)?.sales === 'SOLD_OUT';
      }, { seconds: 120, every: 3000 });
      log('  Catalog shows SOLD_OUT for', shows.soldout.title);
    });
  }

  // --- paused, postponed and cancelled events each keep a paid order of the main buyer
  const disrupted = [];
  for (const key of ['paused', 'postponed', 'cancelled']) {
    const show = shows[key], perf = show.perfs[0];
    if (await lanHas(perf)) continue;
    await attempt(key, async () => {
      const bought = await buy(perf, lan, offerItems(perf, 1));
      record.orders[key] = bought.order.id;
      if (key === 'paused') {
        await show.organizerCall('POST', perf.path + '/sales/pause', { actionId: randomUUID(), reason: 'Tạm dừng bán vé để kiểm tra lại sơ đồ chỗ sau khi nhà tài trợ đổi vị trí sân khấu.' });
      } else if (key === 'postponed') {
        const starts = new Date(Date.parse(perf.performance.startsAt) + 14 * DAY);
        await api('POST', '/api/admin/v2/performances/' + perf.id + '/disruption', { token: admin.accessToken, body: {
          actionId: randomUUID(), kind: 'POSTPONE', reason: 'Nghệ sĩ khách mời vướng lịch quay phim nên chương trình dời sang hai tuần sau.',
          startsAt: starts.toISOString(), endsAt: new Date(starts.getTime() + 3 * HOUR).toISOString(),
          doorsOpenAt: new Date(starts.getTime() - HOUR).toISOString(), saleStartAt: perf.window.start,
          saleEndAt: new Date(starts.getTime() - 2 * HOUR).toISOString() } });
      } else {
        await api('POST', '/api/admin/v2/performances/' + perf.id + '/disruption', { token: admin.accessToken, body: {
          actionId: randomUUID(), kind: 'CANCEL', reason: 'Đơn vị tổ chức không thể đảm bảo an toàn cho địa điểm ngoài trời do thời tiết xấu.' } });
      }
      disrupted.push(key);
    });
  }
  if (disrupted.includes('postponed')) {
    await attempt('refund request after postponement', async () => {
      await until('the postponement to reach Ticketing', async () => {
        const state = await api('GET', '/api/orders/' + record.orders.postponed + '/refund-request', { token: lan.accessToken });
        return state.canRequest;
      }, { seconds: 90, every: 3000 });
      const request = await api('POST', '/api/orders/' + record.orders.postponed + '/refund-requests', { token: lan.accessToken, body: { reason: 'Tôi không đi được vào ngày mới.' }, expected: [201] });
      record.postponementRefund = request.status;
    });
  }

  // --- the multi-date event: an order on a zone date and on the seated date
  const saigon = shows.saigon;
  if (!(await lanHas(saigon.perfs[0]))) {
    await attempt('Sài Gòn Âm Sắc orders', async () => {
      const zones = saigon.perfs[0], seated = saigon.perfs[1];
      await buy(zones, lan, [{ offerId: zones.offers[0].id, quantity: 2 }]);
      const seats = seated.seats ?? [];
      const reserved = seated.offers.find((offer) => offer.name === 'Vé ghế ngồi');
      const seatIds = seats.length ? seats.slice(0, 2).map((seat) => seat.id) : [];
      if (seatIds.length) await buy(seated, lan, seatIds.map((seatId) => ({ offerId: reserved.id, seatId })));
    });
  }

  // --- the showcase event: orders, tickets, transfers, refunds
  const star = shows.anhsao, starPerf = star.perfs[0], one = offerItems(starPerf, 1);
  let transfers = {};
  if (!(await lanHas(starPerf))) {
    log('main buyer orders');
    const made = {};
    const step = async (label, task) => { made[label] = await attempt(label, task); };
    await step('valid', async () => (await buy(starPerf, lan, offerItems(starPerf, 2))).order.id);
    await step('used', async () => {
      const bought = await buy(starPerf, lan, one);
      await api('PATCH', '/api/admin/tickets/' + bought.tickets[0].id + '/status', { token: admin.accessToken, body: { status: 'USED', reason: 'Seed: checked in at the gate' } });
      return bought.order.id;
    });
    const refunds = [
      ['REFUNDED', 'Tôi chuyển công tác sang thành phố khác.'],
      ['REQUESTED', 'Gia đình có việc đột xuất vào ngày diễn.'],
      ['APPROVED', 'Lịch làm việc thay đổi, tôi không đến được.'],
      ['REJECTED', 'Tôi muốn hoàn vé vì đổi ý.', 'Vé thuộc đợt ưu đãi sớm, không áp dụng hoàn vé theo chính sách của chương trình.'],
      ['WITHDRAWN', 'Mua nhầm ngày, sẽ tự xử lý với người bán.'],
      ['FAILED', 'Tôi muốn hoàn vé vì không đi cùng được.'],
    ];
    made.refunds = {};
    for (const [target, reason, note] of refunds) {
      made.refunds[target] = await attempt('refund ' + target, async () => {
        const bought = await buy(starPerf, lan, one);
        await refundRequest(ctx, star, lan, bought.order.id, target, reason, note);
        return bought.order.id;
      });
    }
    await step('transferred', async () => {
      const bought = await buy(starPerf, lan, one);
      const transfer = await offerTransfer(lan, bought.tickets[0].id, khang);
      await decideTransfer(khang, transfer.id, 'accept');
      return bought.order.id;
    });
    await step('pendingOutgoing', async () => {
      const bought = await buy(starPerf, lan, one);
      await offerTransfer(lan, bought.tickets[0].id, khang);
      return bought.order.id;
    });
    await step('incoming', async () => {
      const bought = await buy(starPerf, khang, offerItems(starPerf, 2));
      const received = await offerTransfer(khang, bought.tickets[0].id, lan);
      await decideTransfer(lan, received.id, 'accept'); // lan now holds a received ticket
      await offerTransfer(khang, bought.tickets[1].id, lan); // and one offer is still waiting for an answer
      return bought.order.id;
    });
    await step('cancelledByBuyer', async () => {
      const bought = await buy(starPerf, lan, one, 'none');
      await api('DELETE', '/api/orders/' + bought.order.id, { token: lan.accessToken });
      return bought.order.id;
    });
    // Ticketing never moves an order to PAYMENT_FAILED: a failed MOCK attempt leaves the order awaiting payment with a FAILED attempt.
    await step('paymentFailed', async () => (await buy(starPerf, lan, one, 'fail')).order.id);
    await step('expired', async () => {
      const bought = await buy(starPerf, lan, one, 'awaiting');
      // SQL (local only): the unpaid-order window is at least 5 minutes and cannot be shortened per order, so the
      // window is ended directly; the expiry worker then expires the order through the normal path.
      const past = "now() - interval '2 minutes'";
      sql('ticketing', "UPDATE orders SET expires_at = " + past + " WHERE id = " + literal(bought.order.id) + " AND status = 'AWAITING_PAYMENT';\n"
        + "UPDATE order_events SET payload = jsonb_set(payload, '{expires_at}', to_jsonb(" + past + ")) WHERE order_id = " + literal(bought.order.id) + " AND event_type = 'OrderCreated';");
      await until('the order to expire', async () => (await api('GET', '/api/orders/' + bought.order.id, { token: lan.accessToken })).status === 'EXPIRED', { seconds: 150, every: 5000 });
      return bought.order.id;
    });
    record.orders.showcase = made;
  }
  // The awaiting-payment window is 15 minutes, so a re-run tops this order up when the last one has aged out.
  const current = await api('GET', '/api/orders/my', { token: lan.accessToken });
  const waiting = [];
  for (const order of current.filter((item) => item.status === 'AWAITING_PAYMENT' && Date.parse(item.expiresAt) > Date.now() + 2 * MINUTE)) {
    if ((await api('GET', '/api/payments/' + order.id + '/status', { token: lan.accessToken })).attemptState === 'READY') waiting.push(order);
  }
  if (!waiting.length) {
    await attempt('awaiting payment', async () => {
      record.orders.awaitingPayment = (await buy(starPerf, lan, one, 'awaiting')).order.id;
    });
  }

  // --- reminders for the showcase performance
  await attempt('reminder', () => api('POST', '/api/admin/concerts/' + starPerf.id + '/reminders/send', { token: admin.accessToken }));

  // --- the open waiting room: the second buyer joins so the counts are not empty
  const room = shows.room.perfs[0];
  record.waitingRoom = await attempt('waiting room', () => api('POST', '/api/queue/concerts/' + room.id + '/join', { token: khang.accessToken })
    .then((status) => ({ performanceId: room.id, status: status.status, waitingRoomCount: status.waitingRoomCount })));

  // --- notifications: wait for the broker, then mark about half of them as read
  const wanted = ['PAYMENT_SUCCEEDED', 'ORDER_REFUNDED', 'REFUND_REQUEST_RECEIVED', 'REFUND_REQUEST_APPROVED', 'REFUND_REQUEST_REJECTED',
    'EVENT_CANCELLED', 'EVENT_POSTPONED', 'TICKET_TRANSFER_OFFERED', 'TICKET_TRANSFER_ACCEPTED', 'CONCERT_REMINDER'];
  const inbox = async (who) => (await api('GET', '/api/notifications?page=0&size=100', { token: who.accessToken })).content ?? [];
  let notifications = [];
  await attempt('notifications', async () => {
    await until('notifications', async () => {
      notifications = await inbox(lan);
      return wanted.every((type) => notifications.some((item) => item.eventType === type));
    }, { seconds: 150, every: 5000 });
  });
  notifications = await inbox(lan);
  const unread = notifications.filter((item) => !item.read);
  const untouched = unread.length === notifications.length; // a re-run leaves the read state alone
  for (const [index, item] of (untouched ? unread : []).entries()) {
    if (index % 2 === 0) await api('PATCH', '/api/notifications/' + item.id + '/read', { token: lan.accessToken });
  }
  const khangNotifications = await inbox(khang);
  if (khangNotifications.length) await api('PATCH', '/api/notifications/' + khangNotifications[0].id + '/read', { token: khang.accessToken });

  // --- posters (SQL, local only)
  const posterList = "ARRAY[" + POSTERS.map((name) => literal('/seed-posters/' + name + '.svg')).join(',') + "]";
  const own = Object.values(shows).map((show) => "(" + literal(eventId(show)) + ", " + literal('/seed-posters/' + show.poster + '.svg') + ")").join(',');
  sql('catalog', 'BEGIN;\n'
    + 'UPDATE events e SET poster_url = v.url FROM (VALUES ' + own + ') AS v(id, url) WHERE e.id = v.id::uuid;\n'
    + 'UPDATE events SET poster_url = (' + posterList + ')[1 + abs(hashtext(id::text)) % ' + POSTERS.length + '] WHERE poster_url IS NULL;\n'
    + 'COMMIT;');

  // --- organizer preview
  const preview = shows.preview;
  await attempt('organizer preview', async () => {
    const detail = await api('GET', prefix + '/events/' + eventId(preview) + '/preview', { token: organizer.accessToken, headers: preview.scope });
    record.organizerPreview = { eventId: eventId(preview), title: detail.title, path: '/organizer/events/' + eventId(preview) + '/preview', login: 'organizer@ticketbox.com' };
  });

  // --- summary from the API as the buyers see it
  const orders = await api('GET', '/api/orders/my', { token: lan.accessToken });
  const wallet = await tickets(lan);
  const transferList = await api('GET', '/api/tickets/transfers', { token: lan.accessToken });
  const count = (list, pick) => Object.entries(list.reduce((sum, item) => ({ ...sum, [pick(item)]: (sum[pick(item)] ?? 0) + 1 }), {})).map(([key, value]) => key + ' ' + value).join(', ');
  const refundStates = [];
  for (const order of orders.filter((item) => ['PAID', 'REFUNDED'].includes(item.status))) {
    const state = await api('GET', '/api/orders/' + order.id + '/refund-request', { token: lan.accessToken });
    if (state.request) refundStates.push(state.request.origin + ':' + state.request.status);
  }
  const discovery = await api('GET', '/api/v2/events/discovery?size=100');
  const lanNotifications = await inbox(lan);
  const summary = {
    orders: count(orders, (order) => order.status),
    tickets: count(wallet, (ticket) => ticket.status),
    transfers: count(transferList, (transfer) => transfer.role + ' ' + transfer.status),
    refundRequests: refundStates.sort().join(', '),
    notifications: count(lanNotifications, (item) => item.eventType) + ' | unread ' + lanNotifications.filter((item) => !item.read).length,
    catalog: count(discovery.content.filter((event) => Object.values(shows).some((show) => show.title === event.title)), (event) => event.status + (event.salesSuspended ? ' (paused)' : '')),
    emptyBuyer: { orders: (await api('GET', '/api/orders/my', { token: buyers.ha.accessToken })).length, tickets: (await tickets(buyers.ha)).length },
  };
  record.summary = summary;
  record.accounts = Object.fromEntries(Object.entries(ACCOUNTS).map(([key, spec]) => [key, { email: spec.email, note: spec.note }]));
  record.problems = problems;
  writeFileSync(MANIFEST, JSON.stringify(record, null, 2));

  console.log('\nBuyer showcase ready at ' + BASE + ' (password: ' + PASSWORD + ')\n');
  for (const spec of Object.values(ACCOUNTS)) console.log('  ' + spec.email.padEnd(34) + spec.note);
  console.log('\nMain buyer as the API reports it:');
  for (const [key, value] of Object.entries(summary)) console.log('  ' + key.padEnd(15) + (typeof value === 'string' ? value : JSON.stringify(value)));
  if (record.organizerPreview) console.log('\nOrganizer preview: ' + record.organizerPreview.path + ' (sign in as organizer@ticketbox.com)');
  console.log('Manifest: ' + MANIFEST);
  if (problems.length) {
    console.error('\nNot created:');
    for (const problem of problems) console.error('  ' + problem);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
