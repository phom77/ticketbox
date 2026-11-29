#!/usr/bin/env node
// Native demo catalogue for a local TicketBox stack. Node 24, no dependencies.
//
//   node scripts/seed/demo.mjs [base-url]          (default http://localhost:18091, or TICKETBOX_URL)
//   docker compose --profile demo run --rm seed
//
// It signs in as the seeded admin and works through the organizer APIs under admin support access (ADR 0008),
// so events go through the same review and release as real ones. Every state of the two admin badges
// (lifecycle and sales) is covered, relative to the time of the run:
//   lifecycle  DRAFT, IN_REVIEW, SCHEDULED, LIVE, ENDED, CANCELLED
//   sales      NOT_ON_SALE, ON_SALE, SOLD_OUT, SALES_CLOSED
// Orders are paid through the MOCK provider by the seeded audience user, and one order carries a refund request.
//
// Re-running is safe: an event whose title already exists for its organization is skipped. Live, Ended and
// Sales closed need real time to pass (the release flow only opens a sale window in the future), so the run
// takes about four minutes; pass --skip-timed to leave those three out. The script turns on the sales permission
// of each organization it uses (PUT /api/admin/organizations/{id}/sales-permission), as an admin would on the
// organization page, so Catalog needs no deployment-wide override.
import { randomUUID } from 'node:crypto';

const args = process.argv.slice(2);
const skipTimed = args.includes('--skip-timed');
const BASE = (args.find((arg) => !arg.startsWith('--')) ?? process.env.TICKETBOX_URL ?? 'http://localhost:18091').replace(/\/$/, '');
const PASSWORD = process.env.TICKETBOX_DEMO_PASSWORD ?? 'password123';
const HOUSE_ORGANIZATION = '00000000-0000-0000-0000-00000000b0c5';
const PARTNERS = ['Riverside Arts', 'Saigon Live'];
const PREFIX = 'Demo: ';
const prefix = '/api/organizer/manage/v2';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts);
const at = (ms) => new Date(Date.now() + ms).toISOString();
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;

async function api(method, path, { token, body, headers = {}, expected = [200, 201, 204] } = {}) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(BASE + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if ([429, 502, 503, 504].includes(response.status) && attempt < 8) {
      await sleep(1000 * (attempt + 1));
      continue;
    }
    const text = await response.text();
    let payload = {};
    let readable = true;
    try {
      payload = text ? JSON.parse(text) : {};
    } catch {
      readable = false; // a proxy error page, reported with its status below
    }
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
    } catch (error) {
      last = error;
    }
    await sleep(every);
  }
  throw new Error('Timed out waiting for ' + label + (last ? ': ' + last.message : ''));
}

const login = async (role) =>
  api('POST', '/api/auth/login', { body: { email: role + '@ticketbox.com', password: PASSWORD } });

const rectangle = (left, top, right, bottom) =>
  [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => ({ x, y }));

/** A running scenario: one event with one performance, driven to a target state. */
class Scenario {
  constructor(context, spec) {
    Object.assign(this, spec);
    this.context = context;
    this.scope = { 'X-Organization-Id': spec.organization.id };
    this.title = PREFIX + spec.name;
  }

  call(method, path, body, expected) {
    return api(method, prefix + path, { token: this.context.admin.accessToken, headers: this.scope, body, expected });
  }

  async exists() {
    const query = new URLSearchParams({ query: this.title, organizationId: this.organization.id, size: '50' });
    const page = await api('GET', '/api/admin/v2/events?' + query, { token: this.context.admin.accessToken });
    return page.content.some((event) => event.title === this.title);
  }

  async create() {
    const event = await this.call('POST', '/events', {
      title: this.title, description: this.description, segment: 'concerts', primaryGenre: this.genre ?? 'vpop', genres: [],
    });
    const venue = await this.call('POST', '/venues', {
      name: this.organization.name + ' Hall', address: '1 Nguyen Hue, District 1, Ho Chi Minh City', spaceName: 'Main room',
    });
    const { sale, doors } = this.window;
    const ends = this.window.end ?? this.window.starts + 3 * HOUR;
    this.event = event;
    this.performance = await this.call('POST', '/events/' + event.id + '/performances', {
      venueSpaceId: venue.spaces[0].id, startsAt: at(this.window.starts), endsAt: at(ends),
      timezone: 'Asia/Ho_Chi_Minh', saleStartAt: at(sale.start), saleEndAt: at(sale.end), maxPerAccount: 4,
      publicVisible: true, ...(doors ? { doorsOpenAt: at(doors) } : {}),
    });
    this.path = '/performances/' + this.performance.id;
    this.saleWindow = { start: this.performance.saleStartAt, end: this.performance.saleEndAt };
  }

  async author() {
    const ids = { floor: randomUUID(), balcony: randomUUID() };
    let layoutVersion = 0;
    let groups;
    if (this.seated) {
      const rows = ['A', 'B'].map((code, rowIndex) => ({
        id: randomUUID(), code, label: code,
        seats: Array.from({ length: 6 }, (_, index) => ({
          id: randomUUID(), label: String(index + 1), x: 58 + index * 6, y: 40 + rowIndex * 12, accessible: index === 0,
          restrictedView: false, blocked: false, segment: code, position: index + 1,
        })),
      }));
      this.seats = rows.flatMap((row) => row.seats.map((seat) => ({ ...seat, rowLabel: row.label })));
      await this.call('PUT', this.path + '/layout', {
        expectedVersion: 0,
        layout: {
          width: 100, height: 80,
          shapes: [{ kind: 'STAGE', label: 'Stage', points: rectangle(30, 5, 70, 18) }],
          sections: [
            { id: ids.floor, code: 'FL', label: 'Floor', kind: 'GA', points: rectangle(5, 24, 47, 73), rows: [] },
            { id: ids.balcony, code: 'BA', label: 'Balcony', kind: 'ASSIGNED', points: rectangle(54, 24, 95, 73), rows },
          ],
        },
      });
      layoutVersion = 1;
      groups = [
        { id: randomUUID(), sectionId: ids.floor, sectionLabel: 'Floor', kind: 'GA', capacity: 50, seats: [] },
        { id: randomUUID(), sectionId: ids.balcony, sectionLabel: 'Balcony', kind: 'ASSIGNED', capacity: this.seats.length,
          seats: this.seats.map((seat) => ({ id: seat.id, rowLabel: seat.rowLabel, seatLabel: seat.label, blocked: false })) },
      ];
    } else {
      groups = [{ id: randomUUID(), sectionId: null, sectionLabel: 'Open floor', kind: 'GA', capacity: this.capacity ?? 100, seats: [] }];
    }
    const offers = groups.map((group) => ({
      id: randomUUID(), groupId: group.id, name: group.kind === 'GA' ? 'General admission' : 'Reserved seat',
      price: group.kind === 'GA' ? this.price ?? 450000 : 900000, currency: 'VND',
      saleStartAt: this.saleWindow.start, saleEndAt: this.saleWindow.end, active: true,
    }));
    const sale = await this.call('PUT', this.path + '/sale', { expectedSaleVersion: 0, groups, offers });
    Object.assign(this, { offers, groups, saleVersion: sale.version, layoutVersion });
  }

  async submit(publishAt) {
    const status = await this.call('POST', this.path + '/publication', {
      expectedSaleVersion: this.saleVersion, expectedLayoutVersion: this.layoutVersion,
      expectedEventDraftVersion: this.event.draftVersion, expectedScheduleDraftVersion: this.performance.draftVersion,
      publishAt,
    });
    this.review = status.review;
  }

  approve() {
    return api('POST', '/api/admin/v2/performance-reviews/' + this.performance.id, {
      token: this.context.admin.accessToken, body: { revision: this.review.id, action: 'APPROVE' },
    });
  }

  waitForSync() {
    return until(this.title + ' to reach Ticketing and Check-in', async () => {
      const status = await this.call('GET', this.path + '/publication');
      return status.ticketingAcknowledged && status.checkinAcknowledged;
    }, { seconds: 240 });
  }

  /** Buys through the public checkout as the audience user; retries until the sale window closes. */
  async buy(label, items) {
    const { buyer } = this.context;
    const id = this.performance.id;
    const closes = Date.parse(this.saleWindow.end) - 3 * SECOND;
    const sale = '/api/v2/performances/' + id;
    const queue = '/api/queue/concerts/' + id;
    for (;;) {
      try {
        await api('POST', queue + '/join', { token: buyer.accessToken });
        const token = await until('a queue pass', async () =>
          (await api('GET', queue + '/status', { token: buyer.accessToken })).queueAccessToken, { seconds: 30, every: 1000 });
        const hold = await api('PUT', sale + '/hold', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { layoutVersion: this.seated ? this.layoutVersion : null, holdVersion: 0, items },
        });
        const order = await api('POST', sale + '/orders', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { holdVersion: hold.version },
        });
        await this.pay(order.id);
        log('  order', label, order.referenceCode ?? order.id);
        return order;
      } catch (error) {
        if (Date.now() > closes) throw error;
        await sleep(3000);
      }
    }
  }

  async pay(orderId) {
    const { buyer } = this.context;
    await until('payment initiation', () =>
      api('POST', '/api/payments/' + orderId + '/initiate', { token: buyer.accessToken, body: { provider: 'MOCK' }, expected: [200, 202] }));
    await until('the payment to be ready', async () =>
      (await api('GET', '/api/payments/' + orderId + '/status', { token: buyer.accessToken })).attemptState === 'READY');
    await until('the order to be paid', async () => {
      await api('POST', '/api/mock-payments/' + orderId + '/success', { token: buyer.accessToken });
      return (await api('GET', '/api/orders/' + orderId, { token: buyer.accessToken })).status === 'PAID';
    });
  }

  async cancel() {
    const action = randomUUID();
    await api('POST', '/api/admin/v2/performances/' + this.performance.id + '/disruption', {
      token: this.context.admin.accessToken, body: { actionId: action, kind: 'CANCEL', reason: 'Demo: headline act unavailable' },
    });
  }

  async run() {
    if (await this.exists()) return log('exists, skipped:', this.title);
    log('start:', this.title, '(' + this.organization.name + ')');
    await this.create();
    if (this.stage === 'draft') return log('  draft saved');
    await this.author();
    if (this.stage === 'review') {
      await this.submit(at(DAY));
      return log('  submitted for release review');
    }
    if (this.stage === 'pending-release') {
      await this.submit(at(2 * DAY));
      await this.approve();
      return log('  approved, release scheduled in two days');
    }
    await this.submit(at(12 * SECOND));
    await this.approve();
    await this.waitForSync();
    await this.afterRelease?.(this);
    log('  done:', this.title);
  }
}

async function main() {
  await until('the gateway', () => api('GET', '/api/health'), { seconds: 180, every: 3000 });
  const admin = await login('admin');
  const buyer = await login('audience');
  const manager = await login('organizer');
  const context = { admin, buyer };
  const organizations = await api('GET', '/api/organizations', { token: admin.accessToken });
  const found = organizations.find((organization) => organization.id === HOUSE_ORGANIZATION);
  const house = found && { id: found.id, name: found.name ?? 'TicketBox' };
  if (!house) throw new Error('The TicketBox organization is missing: apply Identity migration V15 (rebuild Identity).');
  const partners = [];
  for (const name of PARTNERS) {
    let organization = organizations.find((candidate) => candidate.name === name);
    if (!organization) {
      const created = await api('POST', '/api/admin/organizations', {
        token: admin.accessToken, body: { name, initialManagerId: manager.user.id }, expected: [201],
      });
      organization = { id: created.id, name };
      log('created organization', name);
    }
    partners.push({ id: organization.id, name });
  }
  const [riverside, saigon] = partners;
  for (const organization of [house, ...partners]) {
    const path = '/api/admin/organizations/' + organization.id + '/sales-permission';
    const permission = await api('GET', path, { token: admin.accessToken });
    if (!permission.enabled) {
      await api('PUT', path, { token: admin.accessToken, body: { enabled: true } });
      log('sales permission turned on for', organization.name);
    }
  }

  // Windows are relative to each scenario's own start. A sale window must open after the release (the review
  // refuses a sale that has already started), so shows that are live, ended or sales-closed wait for the clock.
  const open = { sale: { start: 60 * SECOND, end: 20 * DAY }, starts: 21 * DAY };
  // Release reviews need a publication time before the sale opens, so shows kept in review open it days away.
  const later = { sale: { start: 3 * DAY, end: 13 * DAY }, starts: 14 * DAY };
  const closing = (starts, end) => ({ sale: { start: 60 * SECOND, end: 150 * SECOND }, starts, end });
  const spec = (organization, name, extra) => new Scenario(context, { organization, name, description: 'Demo catalogue event: ' + name + '.', window: open, ...extra });
  const scenarios = [
    spec(house, 'Hanoi Night Market Live', { stage: 'draft' }),
    spec(saigon, 'Autumn Chamber Series', { stage: 'review', window: later }),
    spec(saigon, 'New Year Countdown Gala', { stage: 'pending-release', window: later }),
    spec(riverside, 'Spring Jazz Weekend', { window: later }),
    spec(house, 'Mid-Autumn Orchestra', {
      afterRelease: async (s) => {
        const order = await s.buy('(on sale)', [{ offerId: s.offers[0].id, quantity: 2 }]);
        await api('POST', '/api/orders/' + order.id + '/refund-requests', {
          token: context.buyer.accessToken, body: { reason: 'Demo: cannot attend any more' },
        });
        log('  refund request filed for', order.referenceCode ?? order.id);
      },
    }),
    spec(riverside, 'Harbour Lights Concert', {
      seated: true,
      afterRelease: async (s) => {
        const seat = s.seats[0];
        await s.buy('(seated)', [{ offerId: s.offers[1].id, seatId: seat.id }, { offerId: s.offers[0].id, quantity: 1 }]);
      },
    }),
    spec(saigon, 'Indie Rooftop Night', { // sells its whole stock

      capacity: 2, window: { sale: { start: 60 * SECOND, end: 9 * DAY }, starts: 10 * DAY },
      afterRelease: (s) => s.buy('(sells out)', [{ offerId: s.offers[0].id, quantity: 2 }]),
    }),
    spec(house, 'Winter Festival Preview', {
      window: later,
      afterRelease: (s) => s.cancel(),
    }),
    ...(skipTimed ? [] : [
      spec(house, 'Final Rehearsal Concert', {
        window: closing(5 * DAY, 5 * DAY + 3 * HOUR),
        afterRelease: (s) => s.buy('(sale closes before the show)', [{ offerId: s.offers[0].id, quantity: 1 }]),
      }),
      spec(riverside, 'Open Air Sessions', {
        window: closing(155 * SECOND, 4 * HOUR),
        afterRelease: (s) => s.buy('(live)', [{ offerId: s.offers[0].id, quantity: 1 }]),
      }),
      spec(house, 'Opening Night Showcase', {
        window: closing(155 * SECOND, 215 * SECOND),
        afterRelease: (s) => s.buy('(ended)', [{ offerId: s.offers[0].id, quantity: 1 }]),
      }),
    ]),
  ];
  // Live and ended shows open their sale a minute after the release, so everything runs side by side.
  const results = await Promise.allSettled(scenarios.map((scenario) => scenario.run()));
  const failed = results.flatMap((result, index) => result.status === 'rejected' ? [scenarios[index].title + ': ' + result.reason.message] : []);
  for (const failure of failed) console.error('FAILED', failure);

  // Report what the admin screens now show. Sold out and the aging badges settle as services catch up.
  // Known gap: Catalog never stores SOLD_OUT for a native performance (stock lives in Ticketing and sends no
  // sold-out signal), so the Sold out badge cannot appear from API-created data. "Indie Rooftop Night" still
  // sells its whole stock so the public page shows it, and SOLD_OUT is not required here.
  const wanted = skipTimed
    ? ['DRAFT', 'IN_REVIEW', 'SCHEDULED', 'CANCELLED', 'ON_SALE', 'NOT_ON_SALE']
    : ['DRAFT', 'IN_REVIEW', 'SCHEDULED', 'LIVE', 'ENDED', 'CANCELLED', 'ON_SALE', 'SALES_CLOSED', 'NOT_ON_SALE'];
  const read = async () => {
    const page = await api('GET', '/api/admin/v2/events?size=100', { token: admin.accessToken });
    return page.content.filter((event) => event.title.startsWith(PREFIX));
  };
  let events = await read();
  const covered = (rows) => new Set(rows.flatMap((event) => [event.lifecycle, event.sales]));
  for (let attempt = 0; attempt < 100 && wanted.some((state) => !covered(events).has(state)); attempt++) {
    await sleep(3000);
    events = await read();
  }
  const names = new Map([[house.id, house.name], ...partners.map((organization) => [organization.id, organization.name])]);
  console.log('\nEvent                                  Organization    Lifecycle   Sales');
  for (const event of events) {
    console.log(event.title.padEnd(38), (names.get(event.organizationId) ?? 'No organization').padEnd(15), event.lifecycle.padEnd(11), event.sales);
  }
  const missing = wanted.filter((state) => !covered(events).has(state));
  if (!covered(events).has('SOLD_OUT')) console.log('\nNote: Sold out is not shown (see the known gap in docs/development.md).');
  if (missing.length) console.error('\nNot represented yet: ' + missing.join(', '));
  if (failed.length || missing.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
