#!/usr/bin/env node
// Organizer showcase seed for a local TicketBox stack. Node 24, no dependencies.
//
//   node scripts/seed/organizer.mjs [base-url] [--project=NAME] [--env-file=PATH] [--scale=0.5] [--no-backdate]
//
// Run it after demo.mjs and bulk.mjs. It builds one showcase organization ("Hồng Phúc Entertainment") whose manager
// can open every Organizer screen and see every state: events in each lifecycle and sales state, a multi-date event,
// zones and reserved seating, about 90 days of orders, refund requests in every reachable status, settlement
// statements (issued, re-issued, out of date, not issued), guest lists, gate check-ins, members with every grant
// combination, pending invitations, a second organization with limited grants and an organizer without any
// organization.
//
// Everything goes through the real APIs first: organizer, admin review, checkout with MOCK payments, refund cases,
// statements, guest-list import and the admin batch run, invitations. SQL through "docker compose exec" is used only
// where no API exists, and only on a LOCAL stack: (1) promoting accounts to the ORGANIZER or ADMIN role (activation
// links go to the local mail sink), (2) moving schedules, orders and refunds back in time, because a release only
// opens sales in the future. Both are marked "SQL" below.
//
// Isolated Compose project: pass --project=NAME (or TICKETBOX_COMPOSE_PROJECT), and optionally --env-file=PATH
// (TICKETBOX_COMPOSE_ENV_FILE) and TICKETBOX_COMPOSE_FILES (comma separated extra files) so that "docker compose exec"
// reaches the same project that serves the base URL. Never run it against a stack you want to keep clean.
//
// Re-running skips what exists (events by title, accounts, members, statements, guest lists, check-ins). A run that
// failed halfway is not repaired: remove the volumes ("docker compose down -v") and start again.
// Passwords come from TICKETBOX_DEMO_PASSWORD (default password123). The manifest goes to
// .artifacts/seed/organizer-manifest.json.
import { randomUUID } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';

const args = process.argv.slice(2);
const flag = (name) => args.find((arg) => arg.startsWith('--' + name + '='))?.split('=')[1];
const BASE = (args.find((arg) => !arg.startsWith('--')) ?? process.env.TICKETBOX_URL ?? 'http://localhost:18091').replace(/\/$/, '');
const PASSWORD = process.env.TICKETBOX_DEMO_PASSWORD ?? 'password123';
const SCALE = Number(flag('scale') ?? 1);
const BACKDATE = !args.includes('--no-backdate');
const MANIFEST = '.artifacts/seed/organizer-manifest.json';
const DOMAIN = 'organizer.seed.ticketbox.test';
const ORGANIZATION_NAME = 'Hồng Phúc Entertainment';
const SECOND_ORGANIZATION_NAME = 'Nhà Hát Kịch Nhỏ Sài Gòn';
const prefix = '/api/organizer/manage/v2';
const SECOND = 1000, MINUTE = 60 * SECOND, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...parts) => console.log(new Date().toISOString().slice(11, 19), ...parts);
const at = (ms) => new Date(Date.now() + ms).toISOString();

let seed = 20261205;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list) => list[Math.floor(random() * list.length)];
const between = (low, high) => low + Math.floor(random() * (high - low + 1));

async function api(method, path, { token, body, headers = {}, form, expected = [200, 201, 202, 204] } = {}) {
  for (let attempt = 0; ; attempt++) {
    let response;
    try {
      response = await fetch(BASE + path, {
        method,
        headers: { ...(form ? {} : { 'Content-Type': 'application/json' }), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
        body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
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
const iso = (ms) => new Date(ms).toISOString();

// ---------------------------------------------------------------- data

const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Hoàng', 'Thanh', 'Đức', 'Quốc', 'Gia', 'Bảo', 'Thu', 'Hải'];
const GIVEN = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hiếu', 'Hùng', 'Khoa', 'Lan', 'Linh', 'Long', 'Mai', 'Nam', 'Nhung',
  'Phong', 'Phúc', 'Quân', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Trang', 'Trí', 'Tuấn', 'Uyên', 'Vy', 'Yến', 'Khánh', 'Duy'];
const personName = () => pick(FAMILY) + ' ' + pick(MIDDLE) + ' ' + pick(GIVEN);
const phone = () => pick(['090', '091', '093', '097', '098', '032', '076']) + String(between(1000000, 9999999));

const VENUES = [
  ['Nhà hát Hòa Bình', '240 Đường 3 Tháng 2, Quận 10, Hồ Chí Minh'],
  ['Nhà hát Thành phố', '7 Công Trường Lam Sơn, Quận 1, Hồ Chí Minh'],
  ['SECC Hall B', '799 Nguyễn Văn Linh, Quận 7, Hồ Chí Minh'],
  ['Sân khấu Lan Anh', '291 Cách Mạng Tháng Tám, Quận 10, Hồ Chí Minh'],
];

/**
 * One show per entry. A performance: stage = draft | review | changes | scheduled | released; phase (released only)
 * = onsale | soldout | closed | live | ended | cancelled. saleAgo and show are days relative to now once the history
 * has been applied (show < 0 is in the past).
 */
const SHOWS = [
  { key: 'draft-empty', title: 'Lễ Hội Âm Nhạc Mùa Thu', segment: 'festivals', genre: 'music-festival', perfs: [] },
  { key: 'draft', title: 'Đêm Nhạc Không Gian Mở', segment: 'concerts', genre: 'acoustic', perfs: [{ stage: 'draft', show: 48 }] },
  { key: 'review', title: 'Hòa Nhạc Giao Hưởng Chào Năm Mới', segment: 'concerts', genre: 'classical',
    perfs: [{ stage: 'review', mode: 'seated', show: 40, price: 600000 }] },
  { key: 'changes', title: 'Hài Độc Thoại: Chuyện Thường Ngày', segment: 'arts-theater-comedy', genre: 'stand-up',
    perfs: [{ stage: 'changes', mode: 'zones', show: 35, price: 350000, reason: 'Vui lòng bổ sung giá vé cho khu VIP và chính sách hoàn vé rõ hơn trước khi gửi duyệt lại.' }] },
  { key: 'scheduled', title: 'Countdown Party 2027', segment: 'concerts', genre: 'edm',
    perfs: [{ stage: 'scheduled', mode: 'zones', show: 24, price: 450000 }] },
  { key: 'onsale', title: 'Acoustic Night: Sài Gòn Mưa', segment: 'concerts', genre: 'acoustic',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'zones', saleAgo: 70, show: 20, orders: 38, price: 350000 }] },
  { key: 'seated', title: 'Ballet Hồ Thiên Nga - Đêm Nhà Hát Lớn', segment: 'arts-theater-comedy', genre: 'dance',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'seated', saleAgo: 45, show: 30, orders: 26, price: 500000 }] },
  { key: 'paused', title: 'Rock Việt Fest: Cháy Hết Mình', segment: 'concerts', genre: 'rock',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'zones', saleAgo: 30, show: 14, orders: 18, price: 450000, pause: 'Tạm dừng bán vé để kiểm tra lại sơ đồ khu đứng sau khi nhà tài trợ đổi vị trí sân khấu.' }] },
  { key: 'postpone', title: 'Gala Nhạc Phim: Ký Ức Điện Ảnh', segment: 'concerts', genre: 'classical',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'ga', saleAgo: 20, show: 25, orders: 10, price: 400000, postpone: 'Nghệ sĩ khách mời vướng lịch quay phim, đề xuất dời show sang hai tuần sau.' }] },
  { key: 'revision', title: 'Liveshow Ánh Sáng Thành Phố', segment: 'concerts', genre: 'vpop',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'zones', saleAgo: 55, show: 12, orders: 20, price: 550000, revision: true }] },
  { key: 'soldout', title: 'Underground Night (hết vé)', segment: 'concerts', genre: 'rap-hip-hop',
    perfs: [{ stage: 'released', phase: 'soldout', mode: 'ga', saleAgo: 15, show: 9, price: 300000 }] },
  { key: 'closed', title: 'Hòa Nhạc Phố Cổ: Đêm Cuối', segment: 'concerts', genre: 'jazz',
    perfs: [{ stage: 'released', phase: 'closed', mode: 'ga', saleAgo: 40, show: 2, orders: 12, price: 380000 }] },
  { key: 'live', title: 'Đại Nhạc Hội Mùa Hè', segment: 'festivals', genre: 'music-festival',
    perfs: [{ stage: 'released', phase: 'live', mode: 'zones', saleAgo: 60, show: 0, orders: 30, price: 420000 }] },
  { key: 'ended-1', title: 'Đêm Nhạc Trịnh: Biển Nhớ', segment: 'concerts', genre: 'ballad',
    perfs: [{ stage: 'released', phase: 'ended', mode: 'zones', saleAgo: 80, show: -8, orders: 34, price: 400000 }] },
  { key: 'ended-2', title: 'Stand-up Comedy: Cười Là Chết', segment: 'arts-theater-comedy', genre: 'stand-up',
    perfs: [{ stage: 'released', phase: 'ended', mode: 'ga', saleAgo: 75, show: -21, orders: 22, price: 250000 }] },
  { key: 'ended-3', title: 'Nhạc Hội Sinh Viên 2026', segment: 'festivals', genre: 'music-festival',
    perfs: [{ stage: 'released', phase: 'ended', mode: 'zones', saleAgo: 88, show: -40, orders: 26, price: 300000 }] },
  { key: 'ended-4', title: 'Jazz Cuối Tuần: Blue Saigon', segment: 'concerts', genre: 'jazz',
    perfs: [{ stage: 'released', phase: 'ended', mode: 'ga', saleAgo: 30, show: -3, orders: 14, price: 450000 }] },
  { key: 'ended-5', title: 'Đêm Nhạc Bolero Trữ Tình', segment: 'concerts', genre: 'bolero',
    perfs: [{ stage: 'released', phase: 'ended', mode: 'ga', saleAgo: 85, show: -60, orders: 18, price: 280000 }] },
  { key: 'cancelled', title: 'Lễ Hội Ẩm Thực Đêm (đã hủy)', segment: 'festivals', genre: 'food-festival',
    perfs: [{ stage: 'released', phase: 'cancelled', mode: 'ga', saleAgo: 25, show: 18, orders: 5, price: 200000 }] },
  { key: 'residency', title: 'Saigon Jazz Residency', segment: 'concerts', genre: 'jazz', perfs: [
    { stage: 'released', phase: 'ended', mode: 'ga', saleAgo: 86, show: -62, orders: 14, price: 420000 },
    { stage: 'released', phase: 'ended', mode: 'zones', saleAgo: 55, show: -28, orders: 12, price: 420000 },
    { stage: 'released', phase: 'onsale', mode: 'zones', saleAgo: 25, show: 7, orders: 12, price: 450000 },
    { stage: 'released', phase: 'onsale', mode: 'seated', saleAgo: 12, show: 21, orders: 8, price: 520000 },
    { stage: 'draft', show: 50 },
  ] },
];

const SECOND_SHOWS = [
  { key: 'second-onsale', org: 'second', title: 'Kịch Ngắn: Hẹn Nhau Ở Phố', segment: 'arts-theater-comedy', genre: 'theater',
    perfs: [{ stage: 'released', phase: 'onsale', mode: 'ga', saleAgo: 14, show: 16, orders: 6, price: 220000 }] },
  { key: 'second-draft', org: 'second', title: 'Kịch Thiếu Nhi: Chú Mèo Đi Hia', segment: 'family', genre: 'kids-show', perfs: [] },
];

// ---------------------------------------------------------------- a generated logo (PNG, 256x256, no dependencies)

function logoPng() {
  const size = 256;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - 128, dy = y - 128, distance = Math.sqrt(dx * dx + dy * dy);
      let color = [18 + Math.round((y / size) * 30), 74 + Math.round((x / size) * 40), 98 + Math.round((y / size) * 50)];
      if (distance < 96 && distance > 84) color = [255, 255, 255];
      else if (distance <= 70 && Math.abs(dx) < 42 && (Math.abs(dx) > 26 || Math.abs(dy) < 8)) color = [255, 196, 64];
      raw.set(color, y * (size * 3 + 1) + 1 + x * 3);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0); header.writeUInt32BE(size, 4); header[8] = 8; header[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

// ---------------------------------------------------------------- accounts

async function account(email, fullName, role) {
  let session;
  try {
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  } catch (error) {
    if (![400, 401, 404].includes(error.status)) throw error;
    await api('POST', '/api/auth/register', { body: { email, password: PASSWORD, fullName, phone: phone() }, expected: [200, 201] });
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  }
  if (role && session.user.role !== role) {
    // SQL (local only): organizer accounts normally come from an emailed activation link, which the local mail sink
    // drops, and the admin role API only switches internal roles.
    sql('identity', 'UPDATE users SET role = ' + literal(role) + ' WHERE id = ' + literal(session.user.id) + ';');
    session = await api('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  }
  return session;
}

const MEMBER_ACCOUNTS = [
  { key: 'events', label: 'EVENTS only', grants: ['EVENTS'], name: 'Trần Minh Khoa' },
  { key: 'finance', label: 'FINANCE only', grants: ['FINANCE'], name: 'Lê Thu Trang' },
  { key: 'eventsfinance', label: 'EVENTS + FINANCE', grants: ['EVENTS', 'FINANCE'], name: 'Phạm Quốc Bảo' },
  { key: 'members', label: 'MEMBERS only', grants: ['MEMBERS'], name: 'Vũ Ngọc Mai' },
  { key: 'gate', label: 'ADMISSION only (gate staff, role STAFF)', grants: ['ADMISSION'], name: 'Đặng Hải Long', role: 'STAFF' },
  { key: 'former', label: 'EVENTS, then deactivated', grants: ['EVENTS'], name: 'Bùi Gia Hưng' },
];
const PENDING_INVITES = [
  { email: 'sound.engineer@partner.seed.ticketbox.test', grants: ['EVENTS'] },
  { email: 'accountant@partner.seed.ticketbox.test', grants: ['FINANCE'] },
  { email: 'assistant@partner.seed.ticketbox.test', grants: ['EVENTS', 'MEMBERS'] },
];

const memberEmail = (key) => key + '@hongphuc.' + DOMAIN;

async function setupOrganizations(admin) {
  const existing = await api('GET', '/api/admin/organizations', { token: admin.accessToken });
  const manager = await account(memberEmail('manager'), 'Nguyễn Hoàng Phúc', 'ORGANIZER');
  const owner2 = await account('owner@nhahatnho.' + DOMAIN, 'Lý Thanh Vy', 'ORGANIZER');
  const noOrg = await account('noorg@' + DOMAIN, 'Hồ Đức Tâm', 'ORGANIZER');
  const secondAdmin = await account('admin2@' + DOMAIN, 'Quản Trị Phụ', 'ADMIN');
  const make = async (name, initialManager) => {
    let found = existing.find((candidate) => candidate.name === name);
    if (!found) {
      const created = await api('POST', '/api/admin/organizations', {
        token: admin.accessToken, body: { name, initialManagerId: initialManager.user.id }, expected: [201],
      });
      found = { id: created.id };
      log('created organization', name);
    }
    const path = '/api/admin/organizations/' + found.id + '/sales-permission';
    const permission = await api('GET', path, { token: admin.accessToken });
    if (!permission.enabled) await api('PUT', path, { token: admin.accessToken, body: { enabled: true } });
    return { id: found.id, name };
  };
  const main = await make(ORGANIZATION_NAME, manager);
  const second = await make(SECOND_ORGANIZATION_NAME, owner2);
  return { main, second, manager, owner2, noOrg, secondAdmin };
}

async function setupProfile(org, manager) {
  const token = manager.accessToken;
  let profile = await api('GET', '/api/organizations/' + org.id + '/profile', { token });
  if (!profile.contactEmail) {
    profile = await api('PUT', '/api/organizations/' + org.id + '/profile', { token, body: {
      contactEmail: 'lienhe@hongphuc.vn', contactPhone: '028 3822 1234', website: 'https://hongphuc.vn',
      reportingTimezone: 'Asia/Ho_Chi_Minh', reportingCurrency: 'VND', version: profile.version,
    } });
  }
  if (!profile.taxCode) {
    profile = await api('PUT', '/api/organizations/' + org.id + '/profile/statement-details', { token, body: {
      legalName: 'Công ty Cổ phần Truyền thông Giải trí Hồng Phúc', taxCode: '0316789012-001',
      billingAddress: '12 Nguyễn Thị Minh Khai, Phường Bến Nghé, Quận 1, Thành phố Hồ Chí Minh', version: profile.version,
    } });
  }
  let logo = 'set';
  if (!profile.logoUrl) {
    try {
      const form = new FormData();
      form.set('file', new Blob([logoPng()], { type: 'image/png' }), 'logo.png');
      form.set('version', String(profile.version));
      // 503 means the logo store (Cloudinary) is not configured; do not retry it.
      const saved = await api('PUT', '/api/organizations/' + org.id + '/profile/logo', { token, form, expected: [200, 201, 503] });
      if (saved.code === 503) throw new Error('the logo store is not configured');
    } catch (error) {
      logo = 'not saved: ' + error.message.slice(0, 200);
      log('  logo upload failed:', logo);
    }
  }
  return logo;
}

async function setupMembers(ctx) {
  const { admin, org, manager } = ctx;
  const token = manager.accessToken;
  const members = await api('GET', '/api/organizations/' + org.id + '/members', { token });
  const sessions = {};
  for (const spec of MEMBER_ACCOUNTS) {
    // A deactivated member cannot sign in any more: it is already done.
    if (members.some((member) => member.email === memberEmail(spec.key) && member.active === false)) continue;
    // The admission endpoints (/api/v2/staff) need the STAFF role, so gate staff are promoted after they accept.
    let session = await account(memberEmail(spec.key), spec.name, spec.role ? null : 'ORGANIZER');
    if (!members.some((member) => member.accountId === session.user.id)) {
      if (session.user.role !== 'ORGANIZER') session = await account(memberEmail(spec.key), spec.name, 'ORGANIZER');
      const invite = await api('POST', '/api/organizations/' + org.id + '/invitations', {
        token, body: { accountId: session.user.id, grants: spec.grants }, expected: [201],
      });
      await api('POST', '/api/organizations/invitations/accept', { token: session.accessToken, body: { code: invite.code } });
      log('  member', spec.key, spec.grants.join('+'));
    }
    if (spec.role && session.user.role !== spec.role) session = await account(memberEmail(spec.key), spec.name, spec.role);
    sessions[spec.key] = session;
  }
  const former = sessions.former?.user.id;
  const current = (await api('GET', '/api/organizations/' + org.id + '/members', { token })).find((member) => member.accountId === former);
  if (former && current?.membershipActive !== false) {
    // Deactivates the membership in this organization only; the account itself stays active.
    await api('PUT', '/api/organizations/' + org.id + '/members/' + former + '/status', { token, body: { active: false }, expected: [200, 204] });
  }
  const pending = await api('GET', '/api/organizations/' + org.id + '/invitations/email', { token });
  for (const invite of PENDING_INVITES) {
    if (pending.some((link) => link.email === invite.email)) continue;
    await api('POST', '/api/organizations/' + org.id + '/invitations/email', { token, body: { emails: [invite.email], grants: invite.grants } });
    log('  pending invitation', invite.email);
  }
  // The manager also belongs to the second organization with a limited grant, to show the organization switcher
  // and the locked states.
  const owner2 = ctx.owner2.accessToken;
  const second = await api('GET', '/api/organizations/' + ctx.second.id + '/members', { token: owner2 });
  if (!second.some((member) => member.accountId === manager.user.id)) {
    const invite = await api('POST', '/api/organizations/' + ctx.second.id + '/invitations', {
      token: owner2, body: { accountId: manager.user.id, grants: ['EVENTS'] }, expected: [201],
    });
    await api('POST', '/api/organizations/invitations/accept', { token: manager.accessToken, body: { code: invite.code } });
    log('  manager added to', ctx.second.name, 'with EVENTS');
  }
  return sessions;
}

// ---------------------------------------------------------------- shows

const rectangle = (left, top, right, bottom) =>
  [[left, top], [right, top], [right, bottom], [left, bottom]].map(([x, y]) => ({ x, y }));

class Show {
  constructor(ctx, spec) {
    Object.assign(this, spec);
    this.ctx = ctx;
    this.organization = spec.org === 'second' ? ctx.second : ctx.main;
    this.token = spec.org === 'second' ? ctx.owner2.accessToken : ctx.manager.accessToken;
    this.scope = { 'X-Organization-Id': this.organization.id };
    this.problems = [];
    this.perfs = spec.perfs.map((perf, index) => ({ ...perf, index, usedSeats: new Set(), orderRecords: [] }));
  }

  call(method, path, body, expected) {
    return api(method, prefix + path, { token: this.token, headers: this.scope, body, expected });
  }

  admin(method, path, body, expected) {
    return api(method, path, { token: this.ctx.admin.accessToken, body, expected });
  }

  async exists() {
    const query = new URLSearchParams({ query: this.title, organizationId: this.organization.id, size: '50' });
    const page = await this.admin('GET', '/api/admin/v2/events?' + query);
    return page.content.find((event) => event.title === this.title);
  }

  venue() {
    const key = this.organization.id;
    if (!this.ctx.venues.has(key)) {
      const [name, address] = VENUES[this.ctx.venues.size % VENUES.length];
      this.ctx.venues.set(key, this.call('POST', '/venues', {
        name, address, spaceName: 'Sân khấu chính', city: 'Hồ Chí Minh', timezone: 'Asia/Ho_Chi_Minh', capacityHint: 2000,
      }));
    }
    return this.ctx.venues.get(key);
  }

  async create() {
    this.event = await this.call('POST', '/events', {
      title: this.title, segment: this.segment, primaryGenre: this.genre, genres: [],
      description: this.title + ' — ' + pick([
        'Một đêm diễn trọn vẹn với dàn nghệ sĩ hàng đầu, sân khấu, ánh sáng và âm thanh được đầu tư kỹ lưỡng.',
        'Chương trình được dàn dựng công phu dành cho khán giả mọi lứa tuổi, số lượng chỗ có hạn.',
        'Không gian âm nhạc gần gũi, nơi nghệ sĩ và khán giả cùng chia sẻ những câu chuyện của thành phố.',
      ]),
      ageRating: pick(['ALL', '13+', '16+']),
      refundPolicy: 'Hoàn vé đến 7 ngày trước giờ mở cửa. Sau thời hạn này vé không được hoàn.',
    });
  }

  /** Creates a performance and, unless it is a draft, its seating and ticket types. */
  async createPerformance(perf) {
    const venue = await this.venue();
    const future = ['onsale', 'soldout', 'closed', 'cancelled'].includes(perf.phase) || perf.stage !== 'released';
    const startsAt = new Date(Date.now() + (future ? perf.show : 30) * DAY);
    startsAt.setUTCHours(between(11, 13), pick([0, 30]), 0, 0); // 18:00-20:30 in Viet Nam
    const ends = new Date(startsAt.getTime() + between(2, 4) * HOUR);
    const opensIn = perf.stage === 'released' ? MINUTE + 15 * SECOND : 3 * DAY;
    perf.performance = await this.call('POST', '/events/' + this.event.id + '/performances', {
      venueSpaceId: venue.spaces[0].id, startsAt: startsAt.toISOString(), endsAt: ends.toISOString(),
      doorsOpenAt: new Date(startsAt.getTime() - HOUR).toISOString(), timezone: 'Asia/Ho_Chi_Minh', saleStartAt: at(opensIn),
      saleEndAt: new Date(startsAt.getTime() - 2 * HOUR).toISOString(), maxPerAccount: 6, publicVisible: true,
    });
    perf.id = perf.performance.id;
    perf.path = '/performances/' + perf.id;
    perf.window = { start: perf.performance.saleStartAt, end: perf.performance.saleEndAt };
    if (perf.stage !== 'draft') await this.author(perf);
  }

  async author(perf) {
    const price = perf.price ?? 400000;
    let layoutVersion = 0;
    const groups = [];
    if (perf.mode === 'seated') {
      const floor = randomUUID(), reserved = randomUUID();
      const rows = ['A', 'B', 'C', 'D', 'E', 'F'].map((code, rowIndex) => ({
        id: randomUUID(), code, label: code,
        seats: Array.from({ length: 12 }, (_, index) => ({
          id: randomUUID(), label: String(index + 1), x: 52 + index * 3.6, y: 28 + rowIndex * 7, accessible: index === 0,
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
        { id: randomUUID(), sectionId: floor, sectionLabel: 'Khu đứng', kind: 'GA', capacity: 220, seats: [], offer: ['Vé khu đứng', 1] },
        { id: randomUUID(), sectionId: reserved, sectionLabel: 'Ghế ngồi', kind: 'ASSIGNED', capacity: perf.seats.length,
          seats: perf.seats.map((seat) => ({ id: seat.id, rowLabel: seat.rowLabel, seatLabel: seat.label, blocked: false })),
          offer: ['Vé ghế ngồi', 1.8] },
      );
    } else {
      const tiers = perf.phase === 'soldout' ? [['Vé phổ thông', 1, 6]]
        : perf.mode === 'zones' ? [['Khu VIP', 2.2, 120], ['Khu A', 1.4, 250], ['Khu B', 1, 400]]
          : [['Vé phổ thông', 1, 600]];
      for (const [name, factor, capacity] of tiers) {
        groups.push({ id: randomUUID(), sectionId: null, sectionLabel: name, kind: 'GA', capacity, seats: [], offer: [name, factor] });
      }
    }
    const offers = groups.map((group) => ({
      id: randomUUID(), groupId: group.id, name: group.offer[0], price: Math.round((price * group.offer[1]) / 10000) * 10000,
      currency: 'VND', saleStartAt: perf.window.start, saleEndAt: perf.window.end, active: true,
    }));
    const sale = await this.call('PUT', perf.path + '/sale', {
      expectedSaleVersion: 0, groups: groups.map(({ offer, ...group }) => group), offers,
    });
    Object.assign(perf, { offers, groups, saleVersion: sale.version, layoutVersion });
  }

  /** Reads the current draft versions, which move whenever a sibling performance is released. */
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

  decide(perf, action, reason) {
    return this.admin('POST', '/api/admin/v2/performance-reviews/' + perf.id, { revision: perf.review.id, action, ...(reason ? { reason } : {}) });
  }

  waitForSync(perf) {
    return until(this.title + ' to reach Ticketing and Check-in', async () => {
      const status = await this.call('GET', perf.path + '/publication');
      return status.ticketingAcknowledged && status.checkinAcknowledged;
    }, { seconds: 400 });
  }

  items(perf) {
    if (perf.phase === 'soldout') return [{ offerId: perf.offers[0].id, quantity: 2 }];
    const seated = perf.groups.find((group) => group.kind === 'ASSIGNED');
    if (seated && random() < 0.6) {
      const free = perf.seats.filter((seat) => !perf.usedSeats.has(seat.id));
      const offer = perf.offers.find((candidate) => candidate.groupId === seated.id);
      const start = between(0, Math.max(0, free.length - 4));
      const items = [];
      for (const seat of free.slice(start, start + between(1, 4))) {
        perf.usedSeats.add(seat.id);
        items.push({ offerId: offer.id, seatId: seat.id });
      }
      if (items.length) return items;
    }
    const ga = perf.offers.filter((offer) => perf.groups.find((group) => group.id === offer.groupId).kind === 'GA');
    const offer = pick(ga);
    const items = [{ offerId: offer.id, quantity: pick([1, 1, 2, 2, 2, 3, 4]) }];
    if (ga.length > 1 && random() < 0.25) items.push({ offerId: ga.find((candidate) => candidate !== offer).id, quantity: 1 });
    return items;
  }

  /** One checkout as one buyer: queue, hold, order, then MOCK payment unless left unpaid. */
  async buy(perf, buyer, pay) {
    const sale = '/api/v2/performances/' + perf.id;
    const queue = '/api/queue/concerts/' + perf.id;
    const items = this.items(perf);
    for (let attempt = 0; ; attempt++) {
      try {
        await api('POST', queue + '/join', { token: buyer.accessToken });
        const token = await until('a queue pass', async () =>
          (await api('GET', queue + '/status', { token: buyer.accessToken })).queueAccessToken, { seconds: 60, every: 1000 });
        const hold = await api('PUT', sale + '/hold', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { layoutVersion: perf.layoutVersion || null, holdVersion: 0, items },
        });
        const order = await api('POST', sale + '/orders', {
          token: buyer.accessToken, headers: { 'Queue-Access-Token': token, 'Idempotency-Key': randomUUID() },
          body: { holdVersion: hold.version },
        });
        if (pay) await this.pay(buyer, order.id);
        perf.orderRecords.push({ id: order.id, buyer: buyer.email, paid: pay });
        return order;
      } catch (error) {
        if (attempt >= 3 || Date.now() > Date.parse(perf.window.end) - 5 * SECOND) throw error;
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

  async sell(perf) {
    const buyers = [...this.ctx.buyers].sort(() => random() - 0.5);
    const count = perf.phase === 'soldout' ? 3 : Math.max(1, Math.round(perf.orders * SCALE));
    const plans = Array.from({ length: count }, (_, index) => ({
      buyer: buyers[index % buyers.length], pay: perf.phase === 'soldout' || random() > 0.1,
    }));
    await until('the sale to open', async () => Date.now() >= Date.parse(perf.window.start) + 2 * SECOND, { seconds: 400, every: 1000 });
    const results = await pool(plans, 3, (plan) => this.buy(perf, plan.buyer, plan.pay));
    const failed = results.filter((result) => !result.ok);
    if (failed.length) log('  ', this.title, failed.length, 'checkout(s) failed:', failed[0].error.message.slice(0, 160));
  }

  async afterSale(perf) {
    if (perf.pause) {
      await this.call('POST', perf.path + '/sales/pause', { actionId: randomUUID(), reason: perf.pause });
    }
    if (perf.postpone) {
      const starts = new Date(Date.parse(perf.performance.startsAt) + 14 * DAY);
      await this.call('POST', perf.path + '/disruption-requests', {
        kind: 'POSTPONE', reason: perf.postpone, proposedStartsAt: starts.toISOString(),
        proposedEndsAt: new Date(starts.getTime() + 3 * HOUR).toISOString(),
        proposedDoorsOpenAt: new Date(starts.getTime() - HOUR).toISOString(), alsoPause: false,
      });
    }
    if (perf.phase === 'cancelled') {
      await this.admin('POST', '/api/admin/v2/performances/' + perf.id + '/disruption', {
        actionId: randomUUID(), kind: 'CANCEL', reason: 'Đơn vị tổ chức không thể đảm bảo an toàn cho địa điểm ngoài trời do thời tiết xấu.',
      });
    }
  }

  async run() {
    const found = await this.exists();
    if (found) { log('exists, skipped:', this.title); return null; }
    await this.create();
    // Create performances one after the other (they share the event's draft version), then work on them together.
    for (const perf of this.perfs) await this.createPerformance(perf);
    for (const perf of this.perfs) {
      if (perf.stage === 'review') await this.submit(perf, at(DAY));
      else if (perf.stage === 'changes') { await this.submit(perf, at(DAY)); await this.decide(perf, 'REQUEST_CHANGES', perf.reason); }
      else if (perf.stage === 'scheduled') { await this.submit(perf, at(2 * DAY)); await this.decide(perf, 'APPROVE'); }
      else if (perf.stage === 'released') { await this.submit(perf, at(12 * SECOND)); await this.decide(perf, 'APPROVE'); }
    }
    await Promise.all(this.perfs.filter((perf) => perf.stage === 'released').map(async (perf) => {
      await this.waitForSync(perf);
      if (perf.orders > 0 || perf.phase === 'soldout') await this.sell(perf);
      try { await this.afterSale(perf); } catch (error) { this.problems.push(error.message); log('  problem in', this.title + ':', error.message.slice(0, 200)); }
    }));
    log('done:', this.key.padEnd(14), this.title, this.perfs.map((perf) => perf.orderRecords.length).join('+') + ' orders');
    return this.record();
  }

  record() {
    return {
      key: this.key, title: this.title, problems: this.problems, eventId: this.event.id, organizationId: this.organization.id,
      performances: this.perfs.map((perf) => ({
        performanceId: perf.id, stage: perf.stage, phase: perf.phase ?? null, saleAgo: perf.saleAgo ?? null, show: perf.show,
        orders: perf.orderRecords,
      })),
    };
  }
}

// ---------------------------------------------------------------- history (SQL, local only)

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

/**
 * Moves each released performance's schedule, orders and refund requests back in time. Every value is an absolute
 * target, so applying it twice gives the same result. Orders land on moments inside the new sale window that are
 * already in the past; rows that belong to an order keep their offset from it.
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
    let starts = startsMs, saleEnd = saleEndMs;
    if (record.phase === 'ended') { starts = at20(now + record.show * DAY); saleEnd = starts - 2 * HOUR; }
    else if (record.phase === 'live') { starts = now - between(40, 60) * MINUTE; saleEnd = starts - 3 * HOUR; }
    else if (record.phase === 'closed') saleEnd = now - between(3, 8) * HOUR;
    const saleStart = Math.min(now - record.saleAgo * DAY - between(0, 10) * HOUR, saleEnd - HOUR);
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
    // a mix of steady sales and a rush close to the show, so trends have shape
    const weight = random() < 0.55 ? random() : Math.sqrt(random());
    return { id, target: p.saleStart + (high - p.saleStart) * weight };
  }) : [];
  const orderTable = 'CREATE TEMP TABLE order_shift(id uuid, target timestamptz);\n'
    + (orders.length ? 'INSERT INTO order_shift VALUES ' + orders.map((o) => '(' + literal(o.id) + '::uuid,' + ts(o.target) + ')').join(',') + ';\n' : '');
  const move = (columns, reference) => columns.map((c) => c + ' = o.target + (x.' + c + ' - ' + reference + ')').join(', ');
  const early = "now() - interval '1 minute'";

  sql('catalog', 'BEGIN;\n' + shiftTable + [
    'UPDATE performances p SET starts_at = s.starts, ends_at = s.ends, doors_open_at = s.starts - interval \'1 hour\', '
      + 'sale_start_at = s.sale_start, sale_end_at = s.sale_end FROM shift s WHERE p.id = s.id;',
    'UPDATE performance_sale_offers p SET sale_start_at = s.sale_start, sale_end_at = s.sale_end FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE performance_publication_reviews p SET submitted_at = s.sale_start - interval \'3 days\', decided_at = s.sale_start - interval \'2 days\', '
      + 'publish_at = s.sale_start - interval \'1 day\' FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE performance_sale_publications p SET published_at = s.sale_start - interval \'1 day\' FROM shift s WHERE p.performance_id = s.id;',
    'UPDATE events e SET created_at = s.sale_start - interval \'5 days\' FROM shift s WHERE e.id = s.event_id;',
  ].join('\n') + '\nCOMMIT;');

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
    // a refund recorded by the seed happened a couple of days after the sale (never in the future)
    'UPDATE sales_ledger x SET occurred_at = LEAST(o.target + interval \'2 days\', ' + early + '), recorded_at = LEAST(o.target + interval \'2 days\', ' + early + ')'
      + " FROM order_shift o WHERE x.order_id = o.id AND x.kind = 'REFUND';",
    'UPDATE tickets x SET ' + move(['created_at', 'updated_at', 'issued_at'], 'r.created_at')
      + ' FROM order_items i, order_shift o, orders r WHERE x.order_item_id = i.id AND i.order_id = o.id AND r.id = o.id;',
    'UPDATE ticketing_payment_intents x SET ' + move(['created_at', 'updated_at', 'effective_at', 'expires_at'], 'r.created_at')
      + ' FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;',
    'UPDATE refund_requests x SET created_at = LEAST(o.target + (x.created_at - r.created_at) + interval \'2 days\', ' + early + '), '
      + 'decided_at = CASE WHEN x.decided_at IS NULL THEN NULL ELSE LEAST(o.target + (x.decided_at - r.created_at) + interval \'2 days\', ' + early + ') END '
      + 'FROM order_shift o, orders r WHERE x.order_id = o.id AND r.id = o.id;',
    'UPDATE orders x SET ' + move(['updated_at', 'paid_at', 'expires_at'], 'x.created_at') + ', created_at = o.target, '
      + 'performance_starts_at = s.starts FROM order_shift o, shift s WHERE x.id = o.id AND s.id = x.concert_id;',
    ALIGN_PAYLOADS,
  ].join('\n') + '\nCOMMIT;');

  const itemRows = orders.length ? sql('ticketing', 'SELECT i.id, i.order_id FROM order_items i WHERE i.order_id IN ('
    + orders.map((o) => literal(o.id)).join(',') + ')') : '';
  const targetOf = new Map(orders.map((o) => [o.id, o.target]));
  const items = itemRows ? itemRows.split('\n').map((line) => line.split('|')) : [];
  sql('checkin', 'BEGIN;\n' + shiftTable
    + 'CREATE TEMP TABLE order_shift(id uuid, target timestamptz);\n'
    + (items.length ? 'INSERT INTO order_shift VALUES ' + items.map(([id, orderId]) => '(' + literal(id) + '::uuid,' + ts(targetOf.get(orderId) + 5 * SECOND) + ')').join(',') + ';\n' : '')
    + [
      'UPDATE concerts c SET event_date = s.starts, doors_open_at = s.starts - interval \'1 hour\', sale_start_at = s.sale_start, '
        + 'sale_end_at = s.sale_end FROM shift s WHERE c.id = s.id;',
      'UPDATE tickets x SET ' + move(['updated_at', 'issued_at'], 'x.created_at') + ', created_at = o.target FROM order_shift o WHERE x.order_item_id = o.id;',
    ].join('\n') + '\nCOMMIT;');

  sql('payment', 'BEGIN;\n' + orderTable
    + 'UPDATE payment_attempts x SET ' + move(['updated_at', 'verified_at', 'expires_at', 'created_at'], 'f.first')
    + ' FROM order_shift o, (SELECT order_id, min(created_at) AS first FROM payment_attempts GROUP BY order_id) f '
    + 'WHERE x.order_id = o.id AND f.order_id = o.id;\nCOMMIT;');

  log('history applied:', perf.length, 'performances,', orders.length, 'orders moved');
}

// ---------------------------------------------------------------- refunds, statements, guests, check-ins

const MANAGER_SCOPE = (ctx) => ({ 'X-Organization-Id': ctx.main.id });

/** A refund case handled by the platform: the admin approves (a different admin than the one who opened it) and confirms. */
async function settleCase(ctx, orderId, caseId, amount, { approver = ctx.admin, confirm = true } = {}) {
  const path = '/api/admin/orders/' + orderId + '/refunds';
  const action = (kind, extra = {}) => ({ actionId: randomUUID(), action: kind, detail: 'Hoàn vé theo yêu cầu của người mua', ...extra });
  await until('the refund approval', async () => {
    const result = await api('POST', path, { token: approver.accessToken, body: action('APPROVE', { caseId }), expected: [200, 409, 503] });
    return result.state === 'APPROVED';
  }, { seconds: 90, every: 2000 });
  if (!confirm) return;
  await api('POST', path, { token: approver.accessToken, body: action('CONFIRM', {
    caseId, amount, externalReference: 'SEED-' + orderId.slice(0, 8).toUpperCase(), occurredAt: iso(Date.now() - 5 * SECOND),
  }) });
}

/** The Payment case that an approved refund request opened for an order. */
async function caseOf(ctx, orderId) {
  return until('the refund case of ' + orderId, async () => {
    // SQL (local only): no API lists the case id of an organizer-approved request by order.
    const row = sql('payment', 'SELECT request_id, amount FROM refund_reviews WHERE order_id = ' + literal(orderId));
    if (!row) return null;
    const [id, amount] = row.split('|');
    return { id, amount: Number(amount) };
  }, { seconds: 60, every: 2000 });
}

async function refundRequests(ctx, shows) {
  const paid = (key, index = 0) => shows.find((show) => show.key === key).performances.flatMap((p) => p.orders).filter((o) => o.paid)[index];
  const buyerOf = (email) => ctx.buyers.find((buyer) => buyer.email === email);
  const manager = ctx.manager.accessToken;
  const scope = MANAGER_SCOPE(ctx);
  const latest = async (order) => (await api('GET', '/api/orders/' + order.id + '/refund-request', { token: buyerOf(order.buyer).accessToken })).request;
  const decide = (id, verb, body) => api('POST', '/api/organizer/manage/refund-requests/' + id + '/' + verb, { token: manager, headers: scope, body });
  const made = {};
  // Each request is created once and then taken to its target status; a re-run continues where it stopped.
  const handle = async (label, key, index, target, reason, note) => {
    const order = paid(key, index);
    let current = await latest(order);
    if (!current) {
      current = await api('POST', '/api/orders/' + order.id + '/refund-requests', { token: buyerOf(order.buyer).accessToken, body: { reason }, expected: [201] });
    }
    made[label] = current.id;
    if (target === 'REQUESTED') return;
    if (target === 'WITHDRAWN' && current.status === 'REQUESTED') {
      await api('POST', '/api/orders/' + order.id + '/refund-requests/' + current.id + '/withdraw', { token: buyerOf(order.buyer).accessToken });
    } else if (target === 'REJECTED' && current.status === 'REQUESTED') {
      await decide(current.id, 'reject', { note });
    } else if (['APPROVED', 'REFUNDED', 'FAILED'].includes(target)) {
      if (current.status === 'REQUESTED') await decide(current.id, 'approve');
      const pending = (await latest(order)).status === 'APPROVED';
      if (target === 'REFUNDED' && pending) {
        const found = await caseOf(ctx, order.id);
        await settleCase(ctx, order.id, found.id, found.amount);
      }
      if (target === 'FAILED' && pending) {
        const found = await caseOf(ctx, order.id);
        await api('POST', '/api/admin/orders/' + order.id + '/refunds', { token: ctx.admin.accessToken, expected: [200, 409], body: {
          actionId: randomUUID(), action: 'ABORT', caseId: found.id, detail: 'Nhà cung cấp thanh toán không thể hoàn tiền cho giao dịch này' } });
      }
    }
  };
  // REQUESTED requests wait for the organizer: they drive the count in the navigation.
  await handle('requested-1', 'onsale', 0, 'REQUESTED', 'Tôi bị trùng lịch công tác nên không thể tham dự.');
  await handle('requested-2', 'onsale', 1, 'REQUESTED', 'Mua nhầm loại vé, muốn đổi sang show khác.');
  await handle('requested-3', 'seated', 0, 'REQUESTED', 'Gia đình có việc đột xuất vào ngày diễn.');
  await handle('requested-4', 'paused', 0, 'REQUESTED', 'Không còn đi cùng bạn bè nên muốn hoàn vé.');
  await handle('requested-5', 'revision', 0, 'REQUESTED', 'Tôi bị ốm, không thể đến xem được.');
  await handle('withdrawn', 'onsale', 3, 'WITHDRAWN', 'Mua nhầm ngày, sẽ tự xử lý với người bán.');
  await handle('rejected', 'onsale', 4, 'REJECTED', 'Tôi muốn hoàn vé vì đổi ý.',
    'Vé thuộc đợt ưu đãi sớm, không áp dụng hoàn vé theo chính sách của chương trình.');
  await handle('approved', 'seated', 1, 'APPROVED', 'Lịch làm việc thay đổi, tôi không đến được.');
  await handle('refunded', 'onsale', 2, 'REFUNDED', 'Tôi chuyển công tác sang thành phố khác.');
  await handle('failed', 'paused', 1, 'FAILED', 'Tôi muốn hoàn vé vì không đi cùng được.');
  return made;
}

/** A reviewed content change on a released event: staged, submitted, and left waiting for the platform. */
async function contentRevisions(ctx, shows) {
  const show = shows.find((candidate) => candidate.key === 'revision');
  const scope = MANAGER_SCOPE(ctx);
  const call = (method, path, body) => api(method, prefix + '/events/' + show.eventId + path, { token: ctx.manager.accessToken, headers: scope, body });
  const state = await call('GET', '/content');
  if (state.revision?.state === 'SUBMITTED') return;
  const expectedRevision = state.revision?.revision ?? 0;
  const staged = await call('PUT', '/content-revision', {
    title: show.title, description: show.title + ' — chương trình bổ sung thêm phần trình diễn ánh sáng và khách mời đặc biệt ở nửa cuối đêm diễn.',
    segment: 'concerts', primaryGenre: 'vpop', genres: [], ageRating: '16+',
    refundPolicy: 'Hoàn vé đến 7 ngày trước giờ mở cửa.', expectedRevision,
  });
  await call('POST', '/content-revision/submit', { expectedRevision: staged.revision?.revision ?? expectedRevision });
}

const csvOf = (rows) => 'phone,full_name,category,sponsor_name,notes\n' + rows.map((row) => row.join(',')).join('\n') + '\n';
const guestRows = (count, offset) => Array.from({ length: count }, (_, index) => {
  const category = ['Press', 'Press', 'Sponsor', 'Sponsor', 'Artist guest', 'VIP'][(index + offset) % 6];
  const sponsor = category === 'Sponsor' ? pick(['Ngân hàng Á Châu', 'Công ty Bia Sài Gòn', 'Thế Giới Di Động']) : category === 'Press' ? pick(['Báo Tuổi Trẻ', 'Thanh Niên', 'VnExpress', 'Kênh 14']) : '';
  const notes = category === 'Artist guest' ? 'Khách mời của nghệ sĩ' : category === 'Press' ? 'Nhận thẻ báo chí tại quầy' : '';
  return [phone(), personName(), category, sponsor, notes];
});

async function guestLists(ctx, shows) {
  const scope = MANAGER_SCOPE(ctx);
  const targets = [['live', 0, 14], ['ended-1', 0, 12], ['onsale', 0, 10]].map(([key, index, count]) =>
    ({ id: shows.find((show) => show.key === key).performances[index].performanceId, count, key }));
  for (const target of targets) {
    const existing = await api('GET', '/api/organizer/manage/concerts/' + target.id + '/guest-lists?size=1', { token: ctx.manager.accessToken, headers: scope });
    if (existing.totalElements > 0) continue;
    const form = new FormData();
    form.set('file', new Blob([csvOf(guestRows(target.count, target.count))], { type: 'text/csv' }), 'khach-moi-' + target.key + '.csv');
    await api('POST', '/api/organizer/manage/concerts/' + target.id + '/guest-lists/schedule', { token: ctx.manager.accessToken, headers: scope, form, expected: [202] });
  }
  // The admin batch run imports queued files right away instead of waiting for the schedule.
  await api('POST', '/api/admin/batch-jobs/guest-list-import/run', { token: ctx.admin.accessToken, expected: [200, 202, 204] });
  for (const target of targets) {
    await until('guests of ' + target.key, async () => {
      const done = (await api('GET', '/api/organizer/manage/concerts/' + target.id + '/guest-lists?size=1', { token: ctx.manager.accessToken, headers: scope })).totalElements >= target.count;
      // A run triggered right after the uploads can miss them; trigger it again while waiting.
      if (!done) await api('POST', '/api/admin/batch-jobs/guest-list-import/run', { token: ctx.admin.accessToken, expected: [200, 202, 204] });
      return done;
    }, { seconds: 120, every: 3000 });
  }
  return targets;
}

const GATES = ['Cổng A', 'Cổng B', 'Cổng VIP'];

async function checkins(ctx, shows) {
  const scope = MANAGER_SCOPE(ctx);
  const gate = ctx.sessions.gate;
  const staff = { token: gate.accessToken, headers: scope };
  const plan = [['live', 0, 0.7], ['ended-1', 0, 0.86], ['ended-2', 0, 0.8], ['ended-4', 0, 0.88], ['residency', 0, 0.82]];
  const done = [];
  for (const [key, index, ratio] of plan) {
    const id = shows.find((show) => show.key === key).performances[index].performanceId;
    const history = await api('GET', '/api/organizer/manage/v2/performances/' + id + '/checkins?size=1', { token: ctx.manager.accessToken, headers: scope });
    if ((history.totalElements ?? history.content?.length ?? 0) > 0) continue;
    await api('PUT', prefix + '/performances/' + id + '/staff/' + gate.user.id, { token: ctx.manager.accessToken, headers: scope, expected: [200, 204] });
    const tickets = [];
    for (let page = 0; ; page++) {
      const result = await api('GET', '/api/v2/staff/performances/' + id + '/tickets?size=100&page=' + page, staff);
      tickets.push(...result.content);
      if (result.last || result.content.length < 100) break;
    }
    const valid = tickets.filter((ticket) => ticket.status === 'VALID' && ticket.qrCode);
    const starts = Date.parse((await api('GET', '/api/v2/staff/performances/' + id + '/overview', staff)).concert?.eventDate) || null;
    const chosen = valid.filter(() => random() < ratio);
    const latest = Date.now() - 2 * MINUTE;
    const logs = chosen.map((ticket, index) => {
      const base = starts ?? Date.now() - HOUR;
      const checkedAt = Math.min(latest, base - 55 * MINUTE + Math.floor((index / Math.max(1, chosen.length)) * 80 * MINUTE) + between(0, 120) * SECOND);
      return { qrCode: ticket.qrCode, checkedAt: iso(checkedAt), gate: GATES[index % GATES.length], notes: null };
    });
    for (let from = 0; from < logs.length; from += 200) {
      await api('POST', '/api/v2/staff/performances/' + id + '/sync', { ...staff, body: { deviceId: 'cong-' + key, logs: logs.slice(from, from + 200) } });
    }
    // Guests on the list: about half arrive and are checked in at a gate.
    if (['live', 'ended-1'].includes(key)) {
      const guests = await api('GET', '/api/v2/staff/performances/' + id + '/guests?size=50', staff);
      for (const [guestIndex, guest] of guests.content.entries()) {
        if (guestIndex % 2 === 0) await api('POST', '/api/v2/staff/performances/' + id + '/guests/' + guest.guestId + '/check-in', { ...staff, body: { gate: GATES[guestIndex % GATES.length] } });
      }
      // SQL (local only): the API stamps the guest check-in with the current time; for a show that ended days ago,
      // move it to the doors-open window.
      if (key !== 'live') {
        sql('checkin', "UPDATE guest_lists g SET checked_in_at = c.event_date - interval '50 minutes' + make_interval(mins => (random() * 60)::int) "
          + 'FROM concerts c WHERE g.concert_id = c.id AND c.id = ' + literal(id) + ' AND g.checked_in_at IS NOT NULL;');
      }
    }
    done.push({ key, tickets: valid.length, checkedIn: logs.length });
    log('  check-ins', key, logs.length, 'of', valid.length);
  }
  return done;
}

async function statements(ctx, shows) {
  const token = ctx.manager.accessToken;
  const scope = MANAGER_SCOPE(ctx);
  const list = await api('GET', '/api/organizer/statements?size=1', { token, headers: scope });
  if (list.content.length > 0) { log('  statements exist, skipped'); return []; }
  const performance = (key, index = 0) => shows.find((show) => show.key === key).performances[index];
  const eligible = async () => (await api('GET', '/api/organizer/statements/eligible?size=50', { token, headers: scope })).content;
  const wanted = ['ended-1', 'ended-2', 'ended-3', 'ended-4', 'ended-5'].map((key) => performance(key).performanceId);
  await until('ended performances to become eligible', async () => {
    const rows = await eligible();
    return wanted.every((id) => rows.some((row) => row.scopeType === 'PERFORMANCE' && row.scopeId === id));
  }, { seconds: 120, every: 4000 });
  const issue = async (id) => {
    const row = (await eligible()).find((candidate) => candidate.scopeType === 'PERFORMANCE' && candidate.scopeId === id);
    return api('POST', '/api/organizer/statements', { token, headers: scope, body: {
      scopeType: 'PERFORMANCE', scopeId: id, expectedRevision: row.statementRevision ?? 0 }, expected: [201] });
  };
  // A refund after issue, decided by the platform: opened by one admin, approved and confirmed by the other.
  const refundAfterIssue = async (key) => {
    const order = performance(key).orders.find((o) => o.paid);
    const requested = await api('POST', '/api/admin/orders/' + order.id + '/refunds', { token: ctx.admin.accessToken, body: {
      actionId: randomUUID(), action: 'REQUEST', detail: 'Hoàn vé do sự cố thanh toán sau sự kiện' } });
    await settleCase(ctx, order.id, requested.id, requested.amount, { approver: ctx.secondAdmin });
  };
  const issued = [];
  for (const key of ['ended-1', 'ended-2', 'ended-3', 'ended-5']) {
    await issue(performance(key).performanceId);
    issued.push(key);
  }
  await refundAfterIssue('ended-2');
  await until('the statement of ended-2 to be out of date', async () =>
    (await eligible()).some((row) => row.scopeId === performance('ended-2').performanceId && row.outOfDate), { seconds: 60, every: 3000 });
  await issue(performance('ended-2').performanceId); // revision 2
  await refundAfterIssue('ended-3'); // issued, then a refund: left out of date
  return issued;
}

// ---------------------------------------------------------------- main

async function main() {
  await until('the gateway', () => api('GET', '/api/health'), { seconds: 180, every: 3000 });
  mkdirSync('.artifacts/seed', { recursive: true });
  const previous = existsSync(MANIFEST) ? JSON.parse(readFileSync(MANIFEST, 'utf8')) : { shows: [], pending: [], done: {} };
  const save = (manifest) => writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2));
  const admin = await api('POST', '/api/auth/login', { body: { email: 'admin@ticketbox.com', password: PASSWORD } });

  log('organizations and accounts');
  const { main: org, second, manager, owner2, noOrg, secondAdmin } = await setupOrganizations(admin);
  const logo = await setupProfile(org, manager);
  const ctx = { admin, secondAdmin, manager, owner2, main: org, second, venues: new Map(), org };
  ctx.sessions = await setupMembers(ctx);
  const buyerResults = await pool(Array.from({ length: 48 }, (_, index) => index + 1), 8, async (index) => {
    const session = await account('khach' + String(index).padStart(2, '0') + '@' + DOMAIN, personName());
    return Object.assign(session, { email: 'khach' + String(index).padStart(2, '0') + '@' + DOMAIN });
  });
  ctx.buyers = buyerResults.filter((result) => result.ok).map((result) => result.value);
  log('  ' + ctx.buyers.length + ' buyers');

  log('events');
  const scenarios = [...SHOWS, ...SECOND_SHOWS].map((spec) => new Show(ctx, spec));
  const results = await pool(scenarios, 8, (scenario) => scenario.run());
  const failures = results.flatMap((result, index) => result.ok ? [] : [scenarios[index].title + ': ' + result.error.message]);
  for (const failure of failures) console.error('FAILED', failure);
  const created = results.filter((result) => result.ok && result.value).map((result) => result.value);
  for (const show of created) for (const problem of show.problems) failures.push(show.title + ': ' + problem);
  const manifest = {
    ...previous,
    generatedAt: new Date().toISOString(), baseUrl: BASE, logo,
    organizations: { main: org, second }, shows: [...previous.shows, ...created],
    pending: [...previous.pending, ...created.flatMap((show) => show.performances
      .filter((perf) => perf.stage === 'released' && perf.saleAgo !== null)
      .map((perf) => ({ performanceId: perf.performanceId, eventId: show.eventId, phase: perf.phase, saleAgo: perf.saleAgo, show: perf.show })))],
    done: previous.done ?? {},
  };
  save(manifest);
  if (failures.length) { process.exitCode = 1; log('events failed, stopping before the follow-up steps'); return; }

  await contentRevisions(ctx, manifest.shows);
  if (!manifest.done.refunds) {
    log('refund requests');
    manifest.refundRequests = await refundRequests(ctx, manifest.shows);
    manifest.done.refunds = true;
    save(manifest);
  }
  if (BACKDATE && manifest.pending.length) {
    log('moving seeded history back in time');
    backdate(manifest.pending);
    manifest.pending = [];
    save(manifest);
  }
  log('guest lists');
  manifest.guestLists = await guestLists(ctx, manifest.shows);
  // Statements first: their refunds cancel tickets, and a ticket that was already scanned cannot be held for a refund.
  log('statements');
  manifest.statementScopes = await statements(ctx, manifest.shows);
  log('check-ins');
  manifest.checkins = await checkins(ctx, manifest.shows);
  save(manifest);

  console.log('\nOrganizer showcase ready at ' + BASE + ' (password: ' + PASSWORD + ')\n');
  const rows = [
    [memberEmail('manager'), 'Manager of ' + ORGANIZATION_NAME + ' (all grants) and EVENTS member of ' + SECOND_ORGANIZATION_NAME],
    ...MEMBER_ACCOUNTS.map((spec) => [memberEmail(spec.key), spec.label + (spec.key === 'former' ? ' (membership deactivated)' : '')]),
    ['owner@nhahatnho.' + DOMAIN, 'Manager of ' + SECOND_ORGANIZATION_NAME],
    ['noorg@' + DOMAIN, 'Organizer without an organization (no-organization screen)'],
    ['admin2@' + DOMAIN, 'Second platform admin (settles refund cases)'],
    ['admin@ticketbox.com', 'Platform admin (support access to every organization)'],
    ['khach01@' + DOMAIN, 'Buyer (khach01 to khach48)'],
  ];
  for (const [email, role] of rows) console.log('  ' + email.padEnd(56) + role);
  console.log('\nPending invitations: ' + PENDING_INVITES.map((invite) => invite.email + ' [' + invite.grants.join('+') + ']').join(', '));
  console.log('Manifest: ' + MANIFEST);
}

main().catch((error) => {
  console.error(error.stack ?? error.message);
  process.exitCode = 1;
});
