#!/usr/bin/env node
// Bulk seed for a local TicketBox stack: many organizers, buyers, events and orders for UI, pagination and report
// testing. Node 24, no dependencies. It works on top of whatever the stack already holds.
//
//   node scripts/seed/bulk.mjs [base-url] [--events=N] [--no-backdate] [--backdate-only]
//
// Phase 1 (APIs): registers buyers and organizer managers, creates organizations with sales permission, then creates
// events across every segment and drives each to a target state through the organizer, review and checkout APIs
// (MOCK payments), exactly as demo.mjs does. Events land in: draft, in review, scheduled release, on sale, sold out,
// sales closed, live, ended and cancelled.
// Phase 2 (SQL, local only): the release flow only allows sale windows in the future, so every sale happens "now".
// To give reports a history, the script then moves each seeded performance's schedule and its orders back in time
// across the owning databases (Catalog, Ticketing, Check-in, Payment) through "docker compose exec". Past events end
// up 1-120 days ago and on-sale events get orders spread over the last weeks. Only rows created by this run move.
//
// Re-running skips events whose title already exists for the organization and reuses accounts.
// Seeded accounts use the password "password123" (TICKETBOX_DEMO_PASSWORD).
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => args.find((arg) => arg.startsWith('--' + name + '='))?.split('=')[1];
const BASE = (args.find((arg) => !arg.startsWith('--')) ?? process.env.TICKETBOX_URL ?? 'http://localhost:18091').replace(/\/$/, '');
const PASSWORD = process.env.TICKETBOX_DEMO_PASSWORD ?? 'password123';
const EVENT_LIMIT = Number(flag('events') ?? 1e9);
const BACKDATE = !args.includes('--no-backdate');
const MANIFEST = '.artifacts/seed/bulk-manifest.json';
const prefix = '/api/organizer/manage/v2';
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts);
const at = (ms) => new Date(Date.now() + ms).toISOString();

// Deterministic choices, so a re-run produces the same catalogue and skips it.
let seed = 20261202;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (low, high) => low + Math.floor(random() * (high - low + 1));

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
    if ([429, 502, 503, 504].includes(response.status) && attempt < 10) {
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

/** Runs tasks with at most "limit" in flight. */
async function pool(items, limit, task) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      try { results[index] = { ok: true, value: await task(items[index], index) }; }
      catch (error) { results[index] = { ok: false, error }; }
    }
  }));
  return results;
}

// ---------------------------------------------------------------- accounts

const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Hoàng', 'Thanh', 'Đức', 'Quốc', 'Gia', 'Bảo', 'Thu', 'Hải'];
const GIVEN = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hiếu', 'Hùng', 'Khoa', 'Lan', 'Linh', 'Long', 'Mai', 'Nam', 'Nhung',
  'Phong', 'Phúc', 'Quân', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Trang', 'Trí', 'Tuấn', 'Uyên', 'Vy', 'Yến', 'Khánh', 'Duy'];
const personName = () => pick(FAMILY) + ' ' + pick(MIDDLE) + ' ' + pick(GIVEN);

async function account(email, fullName, role) {
  let session;
  try {
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  } catch (error) {
    if (![400, 401, 404].includes(error.status)) throw error;
    const phone = '09' + String(between(10000000, 99999999));
    await api('POST', '/api/auth/register', { body: { email, password: PASSWORD, fullName, phone }, expected: [200, 201] });
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  }
  if (role && session.user.role !== role) {
    // Organizer accounts normally come from an emailed activation link, which the local mail sink drops, and the admin
    // role API only switches internal roles. A local seed sets the role in the Identity database directly.
    sql('identity', 'UPDATE users SET role = ' + literal(role) + ' WHERE id = ' + literal(session.user.id) + ';');
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  }
  return session;
}

const ORGANIZATIONS = [
  { name: 'Sóng Music Entertainment', slug: 'songmusic', city: 'Hồ Chí Minh' },
  { name: 'Hanoi Philharmonic Society', slug: 'hanoiphil', city: 'Hà Nội' },
  { name: 'Lotus Festival Group', slug: 'lotusfest', city: 'Đà Nẵng' },
  { name: 'Saigon Sports Arena', slug: 'sgsports', city: 'Hồ Chí Minh' },
  { name: 'Nhà Hát Tuổi Trẻ', slug: 'tuoitre', city: 'Hà Nội' },
  { name: 'Coastal Live Nha Trang', slug: 'coastal', city: 'Nha Trang' },
  { name: 'Đà Lạt Highland Events', slug: 'highland', city: 'Đà Lạt' },
  { name: 'Little Stars Family Shows', slug: 'littlestars', city: 'Hồ Chí Minh' },
];

const VENUES = {
  'Hồ Chí Minh': [
    ['Nhà hát Hòa Bình', '240 Đường 3 Tháng 2, Quận 10'], ['SECC Hall B', '799 Nguyễn Văn Linh, Quận 7'],
    ['Nhà hát Thành phố', '7 Công Trường Lam Sơn, Quận 1'], ['Sân vận động Quân khu 7', '202 Hoàng Văn Thụ, Tân Bình'],
  ],
  'Hà Nội': [
    ['Nhà hát Lớn Hà Nội', '1 Tràng Tiền, Hoàn Kiếm'], ['Cung Điền kinh Mỹ Đình', 'Lê Đức Thọ, Nam Từ Liêm'],
    ['Trung tâm Hội nghị Quốc gia', '57 Phạm Hùng, Nam Từ Liêm'],
  ],
  'Đà Nẵng': [['Cung Thể thao Tiên Sơn', 'Phan Đăng Lưu, Hải Châu'], ['Công viên Biển Đông', 'Võ Nguyên Giáp, Sơn Trà']],
  'Nha Trang': [['Quảng trường 2 Tháng 4', 'Trần Phú, Lộc Thọ'], ['Nhà hát Đó', 'Trần Phú, Vĩnh Nguyên']],
  'Đà Lạt': [['Quảng trường Lâm Viên', 'Trần Quốc Toản, Phường 1'], ['Dalat Palace Garden', '2 Trần Phú, Phường 3']],
};

// segment, genre, title
const CATALOGUE = [
  ['concerts', 'vpop', 'Mỹ Tâm Live Concert: Tri Âm'], ['concerts', 'vpop', 'Sơn Tùng M-TP Sky Tour 2026'],
  ['concerts', 'ballad', 'Hà Anh Tuấn: Chuyện Những Người Yêu Xa'], ['concerts', 'indie', 'Ngọt Band: Gần Như Là Mãi Mãi'],
  ['concerts', 'indie', 'Chillies Acoustic Night'], ['concerts', 'rap-hip-hop', 'Rap Việt All-Stars Showcase'],
  ['concerts', 'edm', 'Monsoon Bass Festival Night'], ['concerts', 'rock', 'Bức Tường Tribute: Đất Việt'],
  ['concerts', 'bolero', 'Đêm Nhạc Bolero Trữ Tình'], ['concerts', 'jazz', 'Saigon Jazz Weekend: Blue Notes'],
  ['concerts', 'classical', 'Beethoven Symphony No. 9'], ['concerts', 'classical', 'Mozart by Candlelight'],
  ['concerts', 'kpop', 'K-Wave Fan Concert Hà Nội'], ['concerts', 'international-pop', 'Pop Anthems Live in Saigon'],
  ['concerts', 'rnb-soul', 'Soul Sunday Sessions'], ['concerts', 'acoustic', 'Acoustic Rooftop Sunset'],
  ['concerts', 'traditional-music', 'Nhạc Cụ Dân Tộc: Hồn Việt'], ['concerts', 'vpop', 'Đen Vâu: Show Của Đen'],
  ['concerts', 'ballad', 'Đêm Tình Ca Trịnh Công Sơn'], ['concerts', 'jazz', 'Late Night Jazz Trio'],
  ['concerts', 'edm', 'Neon Lights Countdown 2027'], ['concerts', 'indie', 'Cá Hồi Hoang: Hành Tinh Ánh Sáng'],
  ['concerts', 'classical', 'Tchaikovsky: The Nutcracker Suite'], ['concerts', 'vpop', 'Hoàng Thùy Linh: LINK Tour'],
  ['festivals', 'music-festival', 'Monsoon Music Festival 2026'], ['festivals', 'music-festival', 'Coastal Beats Festival'],
  ['festivals', 'cultural-festival', 'Lễ Hội Áo Dài Sài Gòn'], ['festivals', 'food-festival', 'Hanoi Street Food Fest'],
  ['festivals', 'film-festival', 'Đà Lạt Indie Film Days'], ['festivals', 'art-festival', 'Hội An Lantern Art Week'],
  ['festivals', 'music-festival', 'Highland Folk Festival'], ['festivals', 'food-festival', 'Coffee & Craft Beer Weekend'],
  ['sports', 'football', 'V.League: Hà Nội FC vs Công an Hà Nội'], ['sports', 'football', 'Siêu Cúp Quốc Gia 2026'],
  ['sports', 'esports', 'Liên Quân Mobile Pro League Finals'], ['sports', 'running', 'Saigon Night Run 21K'],
  ['sports', 'combat-sports', 'Lion Championship: Đêm Võ Thuật'], ['sports', 'basketball', 'VBA Finals Game 3'],
  ['sports', 'volleyball', 'Giải Bóng Chuyền Nữ Quốc Tế'], ['sports', 'tennis-badminton', 'Vietnam Open Badminton'],
  ['sports', 'motorsport', 'Drift Show Đà Nẵng'], ['sports', 'running', 'Đà Lạt Ultra Trail Expo'],
  ['arts-theater-comedy', 'theater', 'Kịch: Tôi Và Chúng Ta'], ['arts-theater-comedy', 'stand-up', 'Saigon Tếu Stand-up Night'],
  ['arts-theater-comedy', 'musical', 'Musical: Lá Đỏ'], ['arts-theater-comedy', 'dance', 'Ballet: Hồ Thiên Nga'],
  ['arts-theater-comedy', 'cai-luong', 'Cải Lương: Tiếng Trống Mê Linh'], ['arts-theater-comedy', 'water-puppetry', 'Múa Rối Nước Thăng Long'],
  ['arts-theater-comedy', 'opera', 'Opera: Madama Butterfly'], ['arts-theater-comedy', 'comedy-show', 'Hài Kịch Cuối Tuần'],
  ['arts-theater-comedy', 'exhibition', 'Van Gogh Immersive Experience'], ['arts-theater-comedy', 'cheo-tuong', 'Chèo: Quan Âm Thị Kính'],
  ['arts-theater-comedy', 'theater', 'Kịch: Dưới Bóng Cây Bồ Đề'], ['arts-theater-comedy', 'stand-up', 'Open Mic Comedy Hà Nội'],
  ['family', 'kids-show', 'Peppa & Friends Live Show'], ['family', 'circus-magic', 'Rạp Xiếc Trung Ương: Ảo Thuật Gia'],
  ['family', 'family-concert', 'Disney Melodies Family Concert'], ['family', 'workshop-kids', 'Lego Builders Workshop'],
  ['family', 'kids-show', 'Ngày Hội Thiếu Nhi Vui Khỏe'], ['family', 'circus-magic', 'Cirque de Lune'],
  ['other', 'talk-conference', 'Vietnam Tech Summit 2026'], ['other', 'workshop', 'Workshop Pha Chế Cà Phê'],
  ['other', 'meetup', 'Startup Founders Meetup'], ['other', 'talk-conference', 'Women in Business Forum'],
  ['other', 'workshop', 'Pottery & Painting Evening'], ['other', 'meetup', 'Board Game Night Sài Gòn'],
  ['concerts', 'rock', 'Ngũ Cung: Rock Dân Gian'], ['concerts', 'rap-hip-hop', 'Underground Cypher Night'],
  ['concerts', 'acoustic', 'Hát Cho Nhau Nghe'], ['festivals', 'cultural-festival', 'Tết Trung Thu Phố Cổ'],
  ['sports', 'esports', 'Valorant Vietnam Masters'], ['arts-theater-comedy', 'musical', 'Musical: Chú Cuội'],
];

// target state -> share of the catalogue. Order matters for the deterministic assignment.
const STATES = [
  ['onsale', 26], ['ended', 22], ['draft', 9], ['review', 6], ['pending', 4], ['soldout', 3],
  ['closed', 3], ['live', 2], ['cancelled', 3], ['cancelled-paid', 2],
];

function plan() {
  const states = STATES.flatMap(([state, count]) => Array(count).fill(state));
  return CATALOGUE.slice(0, Math.min(EVENT_LIMIT, CATALOGUE.length)).map(([segment, genre, title], index) => {
    const organization = ORGANIZATIONS[index % ORGANIZATIONS.length];
    const state = states[(index * 7) % states.length] ?? 'onsale';
    return {
      title, segment, genre, organization, state,
      seated: ['concerts', 'arts-theater-comedy'].includes(segment) && random() < 0.4,
      basePrice: pick([150000, 250000, 300000, 450000, 500000, 650000, 800000, 1200000]),
      city: random() < 0.6 ? organization.city : pick(Object.keys(VENUES)),
      // when the show is, relative to now, after phase 2: past shows days ago, upcoming shows days ahead
      daysAgo: between(1, 120),
      daysAhead: between(4, 150),
      orders: state === 'ended' ? between(6, 22) : state === 'onsale' ? between(3, 16)
        : state === 'closed' || state === 'live' ? between(4, 10) : state === 'cancelled-paid' ? between(3, 6) : 0,
    };
  });
}

// ---------------------------------------------------------------- scenario

const rectangle = (left, top, right, bottom) =>
  [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => ({ x, y }));

class Scenario {
  constructor(context, spec) {
    Object.assign(this, spec);
    this.context = context;
    this.scope = { 'X-Organization-Id': spec.organization.id };
    this.usedSeats = new Set();
  }

  call(method, path, body, expected) {
    return api(method, prefix + path, { token: this.context.admin.accessToken, headers: this.scope, body, expected });
  }

  async exists() {
    const query = new URLSearchParams({ query: this.title, organizationId: this.organization.id, size: '50' });
    const page = await api('GET', '/api/admin/v2/events?' + query, { token: this.context.admin.accessToken });
    return page.content.some((event) => event.title === this.title);
  }

  async venue() {
    const key = this.organization.id + '|' + this.city;
    const cache = this.context.venues;
    if (!cache.has(key)) {
      const [name, address] = pick(VENUES[this.city]);
      cache.set(key, this.call('POST', '/venues', {
        name, address: address + ', ' + this.city, spaceName: 'Main hall', city: this.city,
        timezone: 'Asia/Ho_Chi_Minh', capacityHint: between(300, 5000),
      }));
    }
    return cache.get(key);
  }

  async create() {
    this.event = await this.call('POST', '/events', {
      title: this.title, segment: this.segment, primaryGenre: this.genre, genres: [],
      description: this.title + ' — ' + pick([
        'An unforgettable night with the best artists of the season.',
        'Join thousands of fans for a show produced with full stage, light and sound.',
        'A carefully curated programme for audiences of every age.',
        'Limited capacity: book early to get the best seats.',
      ]),
      ageRating: pick(['ALL', '13+', '16+', '18+']),
      refundPolicy: 'Refunds are available up to 7 days before the event.',
    });
    const venue = await this.venue();
    // Upcoming shows keep their real dates. Shows that receive orders sell first (the sale must open in the future)
    // and are moved back by phase 2.
    const starts = this.orders > 0 && this.state !== 'onsale' ? 30 * DAY : this.daysAhead * DAY;
    const startsAt = new Date(Date.now() + starts);
    startsAt.setUTCHours(between(11, 13), pick([0, 30]), 0, 0); // 18:00-20:30 in Viet Nam
    const ends = new Date(startsAt.getTime() + between(2, 4) * HOUR);
    const doors = new Date(startsAt.getTime() - HOUR);
    const opensIn = ['review', 'pending'].includes(this.state) ? 3 * DAY : MINUTE + 15 * SECOND;
    this.performance = await this.call('POST', '/events/' + this.event.id + '/performances', {
      venueSpaceId: venue.spaces[0].id, startsAt: startsAt.toISOString(), endsAt: ends.toISOString(),
      doorsOpenAt: doors.toISOString(), timezone: 'Asia/Ho_Chi_Minh', saleStartAt: at(opensIn),
      saleEndAt: new Date(startsAt.getTime() - 2 * HOUR).toISOString(), maxPerAccount: 6, publicVisible: true,
    });
    this.path = '/performances/' + this.performance.id;
    this.saleWindow = { start: this.performance.saleStartAt, end: this.performance.saleEndAt };
  }

  async author() {
    const tiers = this.state === 'soldout'
      ? [['General admission', 1, 6]]
      : [['Standard', 1, between(150, 400)], ['VIP', 2.2, between(40, 120)], ['Early bird', 0.8, between(50, 150)]]
        .slice(0, between(1, 3));
    let layoutVersion = 0;
    const groups = [];
    if (this.seated && this.state !== 'soldout') {
      const floor = randomUUID(), balcony = randomUUID();
      const rows = ['A', 'B', 'C', 'D', 'E', 'F'].map((code, rowIndex) => ({
        id: randomUUID(), code, label: code,
        seats: Array.from({ length: 12 }, (_, index) => ({
          id: randomUUID(), label: String(index + 1), x: 52 + index * 3.6, y: 28 + rowIndex * 7, accessible: index === 0,
          restrictedView: false, blocked: false, segment: code, position: index + 1,
        })),
      }));
      this.seats = rows.flatMap((row) => row.seats.map((seat) => ({ ...seat, rowLabel: row.label })));
      await this.call('PUT', this.path + '/layout', {
        expectedVersion: 0,
        layout: {
          width: 100, height: 80,
          shapes: [{ kind: 'STAGE', label: 'Stage', points: rectangle(30, 4, 70, 16) }],
          sections: [
            { id: floor, code: 'FL', label: 'Floor', kind: 'GA', points: rectangle(4, 22, 46, 76), rows: [] },
            { id: balcony, code: 'RS', label: 'Reserved', kind: 'ASSIGNED', points: rectangle(50, 22, 96, 76), rows },
          ],
        },
      });
      layoutVersion = 1;
      groups.push(
        { id: randomUUID(), sectionId: floor, sectionLabel: 'Floor', kind: 'GA', capacity: between(150, 300), seats: [],
          offer: ['Floor standing', 1] },
        { id: randomUUID(), sectionId: balcony, sectionLabel: 'Reserved', kind: 'ASSIGNED', capacity: this.seats.length,
          seats: this.seats.map((seat) => ({ id: seat.id, rowLabel: seat.rowLabel, seatLabel: seat.label, blocked: false })),
          offer: ['Reserved seat', 1.8] },
      );
    } else {
      for (const [name, factor, capacity] of tiers) {
        groups.push({ id: randomUUID(), sectionId: null, sectionLabel: name + ' zone', kind: 'GA', capacity, seats: [], offer: [name, factor] });
      }
    }
    const offers = groups.map((group) => ({
      id: randomUUID(), groupId: group.id, name: group.offer[0],
      price: Math.round((this.basePrice * group.offer[1]) / 10000) * 10000, currency: 'VND',
      saleStartAt: this.saleWindow.start, saleEndAt: this.saleWindow.end, active: true,
    }));
    const sale = await this.call('PUT', this.path + '/sale', {
      expectedSaleVersion: 0, groups: groups.map(({ offer, ...group }) => group), offers,
    });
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
    }, { seconds: 300 });
  }

  items() {
    if (this.state === 'soldout') return [{ offerId: this.offers[0].id, quantity: 2 }];
    const items = [];
    const seated = this.groups.find((group) => group.kind === 'ASSIGNED');
    if (seated && random() < 0.6) {
      const free = this.seats.filter((seat) => !this.usedSeats.has(seat.id));
      const offer = this.offers.find((candidate) => candidate.groupId === seated.id);
      const start = between(0, Math.max(0, free.length - 4));
      for (const seat of free.slice(start, start + between(1, 4))) {
        this.usedSeats.add(seat.id);
        items.push({ offerId: offer.id, seatId: seat.id });
      }
      if (items.length) return items;
    }
    const ga = this.offers.filter((offer) => this.groups.find((group) => group.id === offer.groupId).kind === 'GA');
    const offer = pick(ga);
    items.push({ offerId: offer.id, quantity: pick([1, 1, 2, 2, 2, 3, 4]) });
    if (ga.length > 1 && random() < 0.2) {
      const other = ga.find((candidate) => candidate !== offer);
      items.push({ offerId: other.id, quantity: 1 });
    }
    return items;
  }

  /** One checkout as one buyer: queue, hold, order, then MOCK payment unless left unpaid. */
  async buy(buyer, { pay = true, refund = false } = {}) {
    const id = this.performance.id;
    const sale = '/api/v2/performances/' + id;
    const queue = '/api/queue/concerts/' + id;
    const items = this.items();
    for (let attempt = 0; ; attempt++) {
      try {
        await api('POST', queue + '/join', { token: buyer.accessToken });
        const token = await until('a queue pass', async () =>
          (await api('GET', queue + '/status', { token: buyer.accessToken })).queueAccessToken, { seconds: 60, every: 1000 });
        const hold = await api('PUT', sale + '/hold', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { layoutVersion: this.layoutVersion || null, holdVersion: 0, items },
        });
        const order = await api('POST', sale + '/orders', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { holdVersion: hold.version },
        });
        if (pay) await this.pay(buyer, order.id);
        if (pay && refund) {
          await api('POST', '/api/orders/' + order.id + '/refund-requests', {
            token: buyer.accessToken, body: { reason: pick(['Cannot attend any more', 'Bought the wrong date', 'Schedule conflict']) },
          });
        }
        return order;
      } catch (error) {
        if (attempt >= 3 || Date.now() > Date.parse(this.saleWindow.end) - 5 * SECOND) throw error;
        await sleep(3000 * (attempt + 1));
      }
    }
  }

  async pay(buyer, orderId) {
    await until('payment initiation', () =>
      api('POST', '/api/payments/' + orderId + '/initiate', { token: buyer.accessToken, body: { provider: 'MOCK' }, expected: [200, 202] }));
    await until('the payment to be ready', async () =>
      (await api('GET', '/api/payments/' + orderId + '/status', { token: buyer.accessToken })).attemptState === 'READY');
    await until('the order to be paid', async () => {
      await api('POST', '/api/mock-payments/' + orderId + '/success', { token: buyer.accessToken });
      return (await api('GET', '/api/orders/' + orderId, { token: buyer.accessToken })).status === 'PAID';
    });
  }

  async sell() {
    const buyers = [...this.context.buyers].sort(() => random() - 0.5);
    const count = this.state === 'soldout' ? 3 : this.orders;
    const plans = Array.from({ length: count }, (_, index) => ({
      buyer: buyers[index % buyers.length],
      pay: this.state === 'soldout' || random() > 0.12,
      refund: this.state === 'onsale' && random() < 0.08,
    }));
    await until('the sale to open', async () => Date.now() >= Date.parse(this.saleWindow.start) + 2 * SECOND,
      { seconds: 300, every: 1000 });
    const results = await pool(plans, 3, (plan) => this.buy(plan.buyer, plan));
    const done = results.filter((result) => result.ok).length;
    const failed = results.filter((result) => !result.ok);
    if (failed.length) log('  ', this.title, failed.length, 'checkout(s) failed:', failed[0].error.message.slice(0, 160));
    this.sold = done;
  }

  async cancel() {
    await api('POST', '/api/admin/v2/performances/' + this.performance.id + '/disruption', {
      token: this.context.admin.accessToken,
      body: { actionId: randomUUID(), kind: 'CANCEL', reason: pick(['Headline act unavailable', 'Venue closed for safety inspection', 'Severe weather warning']) },
    });
  }

  async run() {
    if (await this.exists()) { log('exists, skipped:', this.title); return null; }
    await this.create();
    if (this.state !== 'draft') {
      await this.author();
      if (this.state === 'review') await this.submit(at(DAY));
      else if (this.state === 'pending') { await this.submit(at(2 * DAY)); await this.approve(); }
      else {
        await this.submit(at(12 * SECOND));
        await this.approve();
        await this.waitForSync();
        if (this.orders > 0 || this.state === 'soldout') await this.sell();
        if (this.state.startsWith('cancelled')) await this.cancel();
      }
    }
    log('done:', this.state.padEnd(14), this.title, this.sold ? '(' + this.sold + ' orders)' : '');
    return {
      performanceId: this.performance.id, eventId: this.event.id, title: this.title, state: this.state,
      daysAgo: this.daysAgo, daysAhead: this.daysAhead, organizationId: this.organization.id,
    };
  }
}

// ---------------------------------------------------------------- phase 2: history

// An isolated Compose project is selected with --project=NAME or TICKETBOX_COMPOSE_PROJECT, and extra Compose files
// with TICKETBOX_COMPOSE_FILES (comma separated). Without them, "docker compose" uses the project of the working directory.
const COMPOSE_PROJECT = flag('project') ?? process.env.TICKETBOX_COMPOSE_PROJECT;
const COMPOSE_FILES = (process.env.TICKETBOX_COMPOSE_FILES ?? '').split(',').filter(Boolean);
const COMPOSE = ['compose', ...(COMPOSE_PROJECT ? ['-p', COMPOSE_PROJECT] : []), ...COMPOSE_FILES.flatMap((file) => ['-f', file])];

function sql(service, statement) {
  const result = spawnSync('docker', [...COMPOSE, 'exec', '-T', service + '-db', 'sh', '-c',
    'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -F "|" -q'], { input: statement, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(service + ' SQL failed: ' + (result.stderr || result.stdout));
  return result.stdout.trim();
}

// Orders are event-sourced and their event payloads carry timestamps of their own: move those with the order, so a
// replay rebuilds the same order row.
const ALIGN_PAYLOADS = String.raw`CREATE FUNCTION pg_temp.shift_json(j jsonb, d interval) RETURNS jsonb LANGUAGE sql AS $f$
  SELECT coalesce(jsonb_object_agg(k, CASE
    WHEN k = 'items' AND jsonb_typeof(v) = 'array' THEN (SELECT coalesce(jsonb_agg(pg_temp.shift_json(i, d) ORDER BY n), '[]'::jsonb)
                                                         FROM jsonb_array_elements(v) WITH ORDINALITY AS a(i, n))
    WHEN k LIKE '%\_at' AND k <> 'performance_starts_at' AND jsonb_typeof(v) = 'string' THEN to_jsonb((v #>> '{}')::timestamptz + d)
    ELSE v END), '{}'::jsonb)
  FROM jsonb_each(j) AS e(k, v)
$f$;
CREATE TEMP TABLE payload_shift AS
  SELECT e.order_id, r.created_at - (e.payload ->> 'created_at')::timestamptz AS d, r.performance_starts_at AS starts
  FROM order_events e JOIN orders r ON r.id = e.order_id
  WHERE e.event_type = 'OrderCreated' AND e.order_id IN (SELECT id FROM order_shift);
UPDATE order_events x SET payload = CASE WHEN x.payload ? 'performance_starts_at'
    THEN jsonb_set(pg_temp.shift_json(x.payload, p.d), '{performance_starts_at}', to_jsonb(p.starts))
    ELSE pg_temp.shift_json(x.payload, p.d) END
  FROM payload_shift p WHERE x.order_id = p.order_id AND p.d <> interval '0';
UPDATE orders x SET expires_at = (e.payload ->> 'expires_at')::timestamptz
  FROM order_events e WHERE e.order_id = x.id AND e.event_type = 'OrderCreated' AND x.id IN (SELECT id FROM order_shift)
  AND x.status = 'AWAITING_PAYMENT';`;

const literal = (value) => value === null ? 'NULL' : "'" + String(value).replace(/'/g, "''") + "'";
const iso = (ms) => new Date(ms).toISOString();

/**
 * Moves each performance's schedule and orders. Every value is written as an absolute target (new show time, new sale
 * window, a moment for each order), so applying it twice gives the same result. Each order moves to a random moment
 * inside the new sale window that is already in the past; rows that belong to the order keep their offset from it.
 */
function backdate(records) {
  const now = Date.now();
  const perf = [];
  const at20 = (ms) => { const d = new Date(ms); d.setUTCHours(13, 0, 0, 0); return d.getTime(); };
  for (const record of records) {
    const row = sql('catalog', 'SELECT extract(epoch FROM starts_at)*1000, extract(epoch FROM ends_at - starts_at)*1000, '
      + 'extract(epoch FROM sale_end_at)*1000 FROM performances WHERE id = ' + literal(record.performanceId));
    if (!row) continue;
    const [startsMs, durationMs, saleEndMs] = row.split('|').map(Number);
    let starts = startsMs, saleStart, saleEnd = saleEndMs;
    switch (record.state) {
      case 'ended':
        starts = at20(now - record.daysAgo * DAY);
        saleStart = starts - between(20, 60) * DAY;
        saleEnd = starts - 2 * HOUR;
        break;
      case 'live':
        starts = now - between(30, 90) * MINUTE;
        saleStart = now - between(15, 40) * DAY;
        saleEnd = now - 3 * HOUR;
        break;
      case 'closed': // the show is still ahead, the sale has ended
        starts = at20(now + between(1, 3) * DAY);
        saleStart = starts - between(25, 45) * DAY;
        saleEnd = now - between(2, 20) * HOUR;
        break;
      case 'cancelled-paid':
        saleStart = now - between(10, 30) * DAY;
        break;
      case 'onsale':
      case 'soldout':
        saleStart = now - between(5, 45) * DAY;
        break;
      default:
        continue;
    }
    perf.push({ ...record, starts, ends: starts + durationMs, saleStart, saleEnd });
  }
  if (!perf.length) return;

  const ts = (ms) => literal(iso(ms)) + '::timestamptz';
  const shiftTable = 'CREATE TEMP TABLE shift(id uuid, event_id uuid, starts timestamptz, ends timestamptz, '
    + 'sale_start timestamptz, sale_end timestamptz);\nINSERT INTO shift VALUES '
    + perf.map((p) => '(' + [literal(p.performanceId) + '::uuid', literal(p.eventId) + '::uuid', ts(p.starts), ts(p.ends),
      ts(p.saleStart), ts(p.saleEnd)].join(',') + ')').join(',\n') + ';\n';

  const ids = perf.map((p) => literal(p.performanceId)).join(',');
  const rows = sql('ticketing', 'SELECT id, concert_id FROM orders WHERE concert_id IN (' + ids + ')');
  const orders = rows ? rows.split('\n').map((line) => {
    const [id, performanceId] = line.split('|');
    const p = perf.find((candidate) => candidate.performanceId === performanceId);
    const high = Math.min(p.saleEnd, now - 10 * MINUTE);
    // weighted toward the end of the window: most tickets sell close to the show
    return { id, target: p.saleStart + (high - p.saleStart) * Math.sqrt(random()) };
  }) : [];
  const orderTable = 'CREATE TEMP TABLE order_shift(id uuid, target timestamptz);\n'
    + (orders.length ? 'INSERT INTO order_shift VALUES ' + orders.map((o) => '(' + literal(o.id) + '::uuid,' + ts(o.target) + ')').join(',') + ';\n' : '');
  // moves column "c" of alias "x" with the order: target + (c - reference)
  const move = (columns, reference) => columns.map((c) => c + ' = o.target + (x.' + c + ' - ' + reference + ')').join(', ');

  sql('catalog', 'BEGIN;\n' + shiftTable + [
    'UPDATE performances p SET starts_at = s.starts, ends_at = s.ends, doors_open_at = s.starts - interval \'1 hour\', '
      + 'sale_start_at = s.sale_start, sale_end_at = s.sale_end FROM shift s WHERE p.id = s.id;',
    'UPDATE performance_sale_offers p SET sale_start_at = s.sale_start, sale_end_at = s.sale_end FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE performance_publication_reviews p SET submitted_at = s.sale_start - interval \'3 days\', decided_at = s.sale_start - interval \'2 days\', '
      + 'publish_at = s.sale_start - interval \'1 day\' FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE performance_sale_publications p SET published_at = s.sale_start - interval \'1 day\' FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE events e SET created_at = s.sale_start - interval \'5 days\' FROM shift s WHERE e.id = s.event_id;',
  ].join('\n') + '\nCOMMIT;');

  // Ticketing: rows that hang off an order first (they need the order's current created_at), then the orders.
  sql('ticketing', 'BEGIN;\n' + shiftTable + orderTable + [
    'UPDATE concerts c SET event_date = s.starts, doors_open_at = s.starts - interval \'1 hour\', sale_start_at = s.sale_start, '
      + 'sale_end_at = s.sale_end, created_at = s.sale_start - interval \'1 day\', public_release_at = s.sale_start - interval \'1 day\' '
      + 'FROM shift s WHERE c.id = s.id;',
    'UPDATE performance_sales p SET ends_at = s.ends FROM shift s WHERE p.id = s.id;',
    'UPDATE performance_offers p SET sale_start_at = s.sale_start, sale_end_at = s.sale_end FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE order_items x SET ' + move(['created_at', 'updated_at'], 'r.created_at') + ' FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;',
    'UPDATE order_events x SET ' + move(['recorded_at'], 'r.created_at') + ' FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;',
    'UPDATE sales_ledger x SET ' + move(['occurred_at', 'recorded_at'], 'r.created_at')
      + " FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id AND x.kind = 'SALE';",
    'UPDATE tickets x SET ' + move(['created_at', 'updated_at', 'issued_at'], 'r.created_at')
      + ' FROM order_items i, order_shift o, orders r WHERE x.order_item_id = i.id AND i.order_id = o.id AND r.id = o.id;',
    'UPDATE ticketing_payment_intents x SET ' + move(['created_at', 'updated_at', 'effective_at', 'expires_at'], 'r.created_at')
      + ' FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;',
    'UPDATE refund_requests x SET ' + move(['created_at'], 'r.created_at') + " + interval '2 days' FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;",
    'UPDATE orders x SET ' + move(['updated_at', 'paid_at', 'expires_at'], 'x.created_at') + ', created_at = o.target, '
      + 'performance_starts_at = s.starts FROM order_shift o, shift s WHERE x.id = o.id AND s.id = x.concert_id;',
    ALIGN_PAYLOADS,
  ].join('\n') + '\nCOMMIT;');

  // Admission at past shows: most valid tickets were scanned around the doors opening.
  const past = perf.filter((p) => p.state === 'ended' || p.state === 'live').map((p) => literal(p.performanceId)).join(',');
  const used = past ? sql('ticketing', 'BEGIN;\n'
    + "WITH chosen AS (SELECT t.id, c.event_date + make_interval(mins => (random()*80)::int - 55) AS used_at "
    + 'FROM tickets t JOIN concerts c ON c.id = t.concert_id '
    + "WHERE t.concert_id IN (" + past + ") AND t.status = 'VALID' AND random() < 0.82) "
    + "UPDATE tickets t SET status = 'USED', used_at = c.used_at, updated_at = c.used_at FROM chosen c WHERE t.id = c.id "
    + "RETURNING t.id || ',' || c.used_at;\nCOMMIT;") : '';
  const usedRows = used.split('\n').filter((line) => /^[0-9a-f-]{36},/.test(line)).map((line) => line.split(','));

  // Check-in and Payment rows have no order timestamp of their own to anchor on, so each keeps its offset from its
  // own earliest row, placed at the order's target moment.
  const itemRows = orders.length ? sql('ticketing', 'SELECT i.id, i.order_id FROM order_items i WHERE i.order_id IN ('
    + orders.map((o) => literal(o.id)).join(',') + ')') : '';
  const targetOf = new Map(orders.map((o) => [o.id, o.target]));
  const items = itemRows ? itemRows.split('\n').map((line) => line.split('|')) : [];
  sql('checkin', 'BEGIN;\n' + shiftTable
    + 'CREATE TEMP TABLE order_shift(id uuid, target timestamptz);\n'
    + (items.length ? 'INSERT INTO order_shift VALUES ' + items.map(([id, orderId]) => '(' + literal(id) + '::uuid,' + ts(targetOf.get(orderId) + 5 * SECOND) + ')').join(',') + ';\n' : '')
    + 'CREATE TEMP TABLE used(id uuid, used_at timestamptz);\n'
    + (usedRows.length ? 'INSERT INTO used VALUES ' + usedRows.map(([id, when]) => '(' + literal(id) + '::uuid,' + literal(when) + '::timestamptz)').join(',') + ';\n' : '')
    + [
      'UPDATE concerts c SET event_date = s.starts, doors_open_at = s.starts - interval \'1 hour\', sale_start_at = s.sale_start, '
        + 'sale_end_at = s.sale_end FROM shift s WHERE c.id = s.id;',
      'UPDATE tickets x SET ' + move(['updated_at', 'issued_at'], 'x.created_at') + ', created_at = o.target FROM order_shift o WHERE x.order_item_id = o.id;',
      "UPDATE tickets x SET status = 'USED', used_at = u.used_at FROM used u WHERE x.id = u.id;",
    ].join('\n') + '\nCOMMIT;');

  sql('payment', 'BEGIN;\n' + orderTable
    + 'UPDATE payment_attempts x SET ' + move(['updated_at', 'verified_at', 'expires_at', 'created_at'], 'f.first')
    + ' FROM order_shift o, (SELECT order_id, min(created_at) AS first FROM payment_attempts GROUP BY order_id) f '
    + 'WHERE x.order_id = o.id AND f.order_id = o.id;\nCOMMIT;');

  log('history applied:', perf.length, 'performances,', orders.length, 'orders moved,', usedRows.length, 'tickets marked as scanned');
}

// ---------------------------------------------------------------- main

async function main() {
  await until('the gateway', () => api('GET', '/api/health'), { seconds: 180, every: 3000 });
  const admin = await api('POST', '/api/auth/login', { body: { email: 'admin@ticketbox.com', password: PASSWORD } });
  const previous = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { applied: [], pending: [] };

  if (args.includes('--backdate-only')) {
    backdate(previous.pending);
    writeFileSync(MANIFEST, JSON.stringify({ applied: [...previous.applied, ...previous.pending], pending: [] }, null, 2));
    return;
  }

  log('accounts');
  const buyerSpecs = Array.from({ length: 80 }, (_, index) => ({
    email: 'buyer' + String(index + 1).padStart(2, '0') + '@seed.ticketbox.test', name: personName(),
  }));
  const buyerResults = await pool(buyerSpecs, 8, (spec) => account(spec.email, spec.name));
  const buyers = buyerResults.filter((result) => result.ok).map((result) => result.value);
  if (buyers.length < buyerSpecs.length) log('  some buyers failed:', buyerResults.find((result) => !result.ok).error.message);

  const existing = await api('GET', '/api/admin/organizations', { token: admin.accessToken });
  for (const organization of ORGANIZATIONS) {
    const manager = await account('manager@' + organization.slug + '.seed.ticketbox.test', personName(), 'ORGANIZER');
    let found = existing.find((candidate) => candidate.name === organization.name);
    if (!found) {
      const created = await api('POST', '/api/admin/organizations', {
        token: admin.accessToken, body: { name: organization.name, initialManagerId: manager.user.id }, expected: [201],
      });
      found = { id: created.id };
      log('  created organization', organization.name);
    }
    organization.id = found.id;
    const path = '/api/admin/organizations/' + organization.id + '/sales-permission';
    const permission = await api('GET', path, { token: admin.accessToken });
    if (!permission.enabled) await api('PUT', path, { token: admin.accessToken, body: { enabled: true } });
  }
  log('  ' + buyers.length + ' buyers, ' + ORGANIZATIONS.length + ' organizations ready');

  const context = { admin, buyers, venues: new Map() };
  const specs = plan();
  const scenarios = specs.map((spec) => new Scenario(context, spec));
  log('events:', scenarios.length);
  const results = await pool(scenarios, 10, (scenario) => scenario.run());
  const failures = results.flatMap((result, index) => result.ok ? [] : [scenarios[index].title + ': ' + result.error.message]);
  for (const failure of failures) console.error('FAILED', failure);
  const created = results.filter((result) => result.ok && result.value).map((result) => result.value);

  mkdirSync('.artifacts/seed', { recursive: true });
  const pending = [...previous.pending, ...created];
  writeFileSync(MANIFEST, JSON.stringify({ applied: previous.applied, pending }, null, 2));
  if (BACKDATE && pending.length) {
    log('moving seeded history back in time');
    backdate(pending);
    writeFileSync(MANIFEST, JSON.stringify({ applied: [...previous.applied, ...pending], pending: [] }, null, 2));
  }
  log('finished:', created.length, 'events created,', failures.length, 'failed');
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
