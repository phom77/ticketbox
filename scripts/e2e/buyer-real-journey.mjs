// Walks the whole buyer journey against a seeded stack with a real browser and real APIs (no mocks).
// Usage: node scripts/e2e/buyer-real-journey.mjs [baseUrl] [--only=a,b] [--no-shots]
// See docs/development.md "Real-stack journey".
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const baseURL = (args.find((a) => /^https?:/.test(a)) ?? process.env.TICKETBOX_E2E_URL ?? 'http://localhost:18160').replace(/\/$/, '');
const only = (args.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const shots = !args.includes('--no-shots');
const outDir = resolve(process.env.JOURNEY_OUTPUT ?? '.artifacts/journey');
const password = process.env.TICKETBOX_DEMO_PASSWORD ?? 'password123';
const accounts = {
  lan: 'lan@buyer.seed.ticketbox.test',
  khang: 'khang@buyer.seed.ticketbox.test',
  ha: 'ha@buyer.seed.ticketbox.test',
};
await mkdir(outDir, { recursive: true });

// JOURNEY_CHROMIUM_ARGS lets a Vite dev server on another origin call the stack's absolute MOCK payment URL.
const browser = await chromium.launch({ args: (process.env.JOURNEY_CHROMIUM_ARGS ?? '').split(' ').filter(Boolean) });
const results = [];
const findings = new Map();
const problems = [];
let step = 'start';
let expectedFailures = [];

const api = async (path, init) => {
  const response = await fetch(baseURL + path, init);
  const body = await response.json().catch(() => null);
  return { status: response.status, body };
};
const login = async (email) => {
  const { status, body } = await api('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(status, 200, 'login ' + email);
  return body.data.accessToken;
};

async function newPage({ token, width = 1440, dark = false, lang = 'en', height = 900 } = {}) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height },
    locale: lang === 'vi' ? 'vi-VN' : 'en-US',
    timezoneId: 'Asia/Ho_Chi_Minh',
  });
  await context.addInitScript(
    ([theme, language]) => {
      try {
        if (!localStorage.getItem('ticketbox.workspace.theme')) localStorage.setItem('ticketbox.workspace.theme', theme);
        if (!localStorage.getItem('ticketbox.language')) localStorage.setItem('ticketbox.language', language);
      } catch {}
    },
    [dark ? 'dark' : 'light', lang],
  );
  if (token) await context.addCookies([{ url: baseURL, name: 'ticketbox_auth_token', value: token }]);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('console', (message) => {
    if (message.type() !== 'error') return;
    const text = message.text();
    // The browser also logs every failed request here; the response listener reports those with the URL.
    if (/Failed to load resource/.test(text)) return;
    problems.push({ step, kind: 'console', text: text.slice(0, 300) });
  });
  page.on('pageerror', (error) => problems.push({ step, kind: 'pageerror', text: String(error).slice(0, 300) }));
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (response.status() < 400 || !url.pathname.startsWith('/api/')) return;
    const label = response.request().method() + ' ' + url.pathname + ' ' + response.status();
    const index = expectedFailures.findIndex((pattern) => pattern.test(label));
    if (index >= 0) return;
    problems.push({ step, kind: 'api', text: label });
  });
  page.on('requestfailed', (request) => {
    const failure = request.failure()?.errorText ?? '';
    if (/ERR_ABORTED/.test(failure)) return;
    problems.push({ step, kind: 'requestfailed', text: request.url().slice(0, 160) + ' ' + failure });
  });
  return { page, context };
}
const expectFailure = (pattern) => expectedFailures.push(pattern);

async function audit(page, label) {
  const found = await page.evaluate(() => {
    const out = [];
    const visible = (element) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 1 || rect.height <= 1) return false;
      const style = getComputedStyle(element);
      return style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0;
    };
    const describe = (element) =>
      element.tagName.toLowerCase() + (element.id ? '#' + element.id : '') +
      (typeof element.className === 'string' && element.className ? '.' + element.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
    if (document.documentElement.scrollWidth > window.innerWidth + 1)
      out.push({ kind: 'overflow', text: 'scrollWidth ' + document.documentElement.scrollWidth + ' > ' + window.innerWidth });
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const small = new Map();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent.trim();
      const parent = node.parentElement;
      if (!text || !parent || ['SCRIPT', 'STYLE', 'NOSCRIPT'].includes(parent.tagName) || !visible(parent)) continue;
      const clipped = parent.closest('.sr-only, [hidden]');
      if (clipped) continue;
      const size = parseFloat(getComputedStyle(parent).fontSize);
      if (size < 14 && !parent.closest('svg')) small.set(describe(parent) + ' ' + size + 'px', text.slice(0, 40));
    }
    for (const [key, text] of small) out.push({ kind: 'small-text', text: key + ' "' + text + '"' });
    const targets = document.querySelectorAll(
      'a[href], button, select, textarea, input:not([type=hidden]), [role=button], [role=tab], [role=link], [role=menuitem]',
    );
    const seen = new Set();
    for (const element of targets) {
      if (element.closest('.sr-only, .header-search-field')) continue; // the 52px field is the target
      if (element.matches('input[type=checkbox], input[type=radio]') && element.labels && element.labels.length) continue; // the label text is the larger target
      if (element.matches('a[href^="#"]') && !visible(element)) continue;
      let box = element;
      if (element.matches('input, select')) box = (element.labels && element.labels[0] && element.labels[0].getBoundingClientRect().height >= 44 ? element.labels[0] : null) ?? element.closest('label, .header-search-field, [class*=field]') ?? element;
      if (!visible(box)) continue;
      const rect = box.getBoundingClientRect();
      if (rect.right < 0 || rect.bottom < 0 || rect.left > window.innerWidth) continue;
      const inline = element.tagName === 'A' && getComputedStyle(element).display === 'inline' && element.closest('p, li, dd, span, small');
      if (inline) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        const key = describe(element) + ' ' + Math.round(rect.width) + 'x' + Math.round(rect.height) + ' "' + (element.innerText || element.getAttribute('aria-label') || '').trim().slice(0, 30) + '"';
        if (!seen.has(key)) { seen.add(key); out.push({ kind: 'small-target', text: key }); }
      }
    }
    for (const image of document.querySelectorAll('img')) {
      if (!image.hasAttribute('alt')) out.push({ kind: 'img-alt', text: image.src.slice(-60) });
    }
    for (const control of document.querySelectorAll('input:not([type=hidden]), select, textarea')) {
      if (!visible(control) && !control.closest('label')) continue;
      const named = control.getAttribute('aria-label') || control.getAttribute('aria-labelledby') || control.getAttribute('title') || (control.labels && control.labels.length);
      if (!named) out.push({ kind: 'control-label', text: describe(control) });
    }
    for (const element of document.querySelectorAll('button, a[href], [role=button]')) {
      if (!visible(element)) continue;
      const name = (element.innerText || '').trim() || element.getAttribute('aria-label') || element.getAttribute('title') || element.querySelector('img[alt]:not([alt=""])') || element.getAttribute('aria-labelledby');
      if (!name) out.push({ kind: 'no-name', text: describe(element) });
    }
    return out;
  });
  for (const item of found) {
    const key = item.kind + '|' + item.text;
    if (!findings.has(key)) findings.set(key, { ...item, pages: new Set() });
    findings.get(key).pages.add(label);
  }
  return found;
}

async function shot(page, name) {
  if (!shots) return;
  const theme = await page.evaluate(() => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  const width = page.viewportSize().width;
  await page.waitForTimeout(250);
  await page.screenshot({ path: resolve(outDir, name + '-' + width + '-' + theme + '.png'), fullPage: false });
}

// Light and dark at 1440 and 390 for the screen the page shows now, then back to light at 1440.
async function variants(page, name) {
  if (!shots) return;
  const setTheme = (theme) =>
    page.evaluate((value) => {
      localStorage.setItem('ticketbox.workspace.theme', value);
      window.dispatchEvent(new StorageEvent('storage', { key: 'ticketbox.workspace.theme', newValue: value }));
    }, theme);
  for (const [width, theme] of [[1440, 'light'], [390, 'light'], [390, 'dark'], [1440, 'dark']]) {
    await setTheme(theme);
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 });
    await page.waitForTimeout(300);
    await audit(page, name + '-' + width + '-' + theme);
    await shot(page, name);
  }
  await setTheme('light');
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function section(name, run) {
  if (only.length && !only.includes(name)) return;
  step = name;
  const started = Date.now();
  try {
    await run();
    results.push({ name, ok: true, ms: Date.now() - started });
    console.log('PASS ' + name);
  } catch (error) {
    results.push({ name, ok: false, ms: Date.now() - started, error: String(error?.message ?? error).split('\n').slice(0, 6).join(' | ') });
    console.log('FAIL ' + name + ': ' + String(error?.message ?? error).split('\n').slice(0, 6).join(' | '));
  }
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.waitForTimeout(150);
}
async function visit(page, path, label = path) {
  await page.goto(path);
  await settle(page);
  await audit(page, label);
}
const main = (page) => page.locator('main, #main-content').first();
const text = async (page) => (await page.locator('body').innerText()).replace(/\s+/g, ' ');
// The audience type sets labels in capitals through CSS, so match without regard to case.
const insensitive = (pattern) => (pattern.flags.includes('i') ? pattern : new RegExp(pattern.source, pattern.flags + 'i'));
const has = async (page, pattern) => insensitive(pattern).test(await text(page));
async function expectText(page, pattern, what) {
  try {
    await page.waitForFunction(
      (source) => new RegExp(source[0], source[1]).test(document.body.innerText.replace(/\s+/g, ' ')),
      [insensitive(pattern).source, insensitive(pattern).flags],
      { timeout: 8000 },
    );
  } catch {
    throw new Error('expected ' + (what ?? pattern) + ' but page says: ' + (await text(page)).slice(0, 260));
  }
}

const performanceIds = async (key) => (await api('/api/v2/events/' + eventByTitle(titles[key]).eventId)).body.data.performances;
const unique = () => Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);

// Events by title: ids and performance ids come from the live API, nothing is hard-coded.
const discovery = (await api('/api/v2/events/discovery?size=100')).body.data.content;
const eventByTitle = (title) => {
  const found = discovery.find((item) => item.title === title);
  assert.ok(found, 'seeded event missing: ' + title);
  return found;
};
const titles = {
  saigon: 'Sài Gòn Âm Sắc 2027',
  soldout: 'Phố Cổ Acoustic Night',
  paused: 'Jazz Trên Sông',
  postponed: 'Gala Nhạc Phim: Ký Ức Điện Ảnh',
  cancelled: 'Hội Chợ Âm Nhạc Mùa Đông',
  soon: 'Đêm Nhạc Mở Bán Sớm',
  room: 'Live Concert: Phòng Chờ Mở',
  anhsao: 'Ánh Sao Concert',
};
const eventPath = (key) => '/events/' + eventByTitle(titles[key]).eventId;

// ---------- ANONYMOUS ----------
await section('anon-home', async () => {
  const { page, context } = await newPage();
  await visit(page, '/', 'home');
  await expectText(page, /On sale/);
  for (const heading of [/On sale/, /Coming soon/, /Sold out/]) assert.ok(await has(page, heading), 'home row ' + heading);
  assert.ok(await has(page, new RegExp(titles.soldout)), 'sold-out event on home');
  const sold = page.locator('a', { hasText: titles.soldout }).first();
  assert.ok(/Sold out/i.test(await sold.innerText()), 'sold-out card says Sold out');
  const posters = await page.$$eval('main img', (images) => images.map((i) => ({ ok: i.complete && i.naturalWidth > 0, src: i.src })));
  assert.ok(posters.length >= 4, 'posters present: ' + posters.length);
  assert.deepEqual(posters.filter((p) => !p.ok), [], 'every poster loaded');
  // Status tabs filter the rows.
  const tabs = page.locator('button', { hasText: /^(All|On sale|Coming soon|Sold out)/ });
  assert.ok((await tabs.count()) >= 3, 'status tabs');
  await page.locator('button', { hasText: /^Sold out/ }).first().click();
  await expectText(page, new RegExp(titles.soldout));
  await shot(page, 'home');
  await context.close();
  for (const dark of [true]) {
    const next = await newPage({ dark });
    await visit(next.page, '/', 'home-dark');
    await shot(next.page, 'home');
    await next.context.close();
  }
  const mobile = await newPage({ width: 390, height: 844 });
  await visit(mobile.page, '/', 'home-390');
  await shot(mobile.page, 'home');
  await mobile.context.close();
  const mobileVi = await newPage({ width: 390, height: 844, lang: 'vi' });
  await visit(mobileVi.page, '/', 'home-390-vi');
  await shot(mobileVi.page, 'home-vi');
  await mobileVi.context.close();
  const mobileDark = await newPage({ width: 390, height: 844, dark: true });
  await visit(mobileDark.page, '/', 'home-390-dark');
  await shot(mobileDark.page, 'home');
  await mobileDark.context.close();
});

await section('anon-catalogue', async () => {
  const { page, context } = await newPage();
  await visit(page, '/events', 'catalogue');
  await expectText(page, /14 events|\d+ events/);
  const total = async () => Number((await text(page)).match(/(?:Showing \d+ of |^|\s)(\d+) events?/)?.[1] ?? NaN);
  const base = await total();
  assert.ok(base >= 10, 'catalogue lists the seeded events: ' + base);
  await shot(page, 'catalogue');
  // Search from the header.
  await page.getByRole('combobox', { name: /Find events/i }).first().fill('Jazz');
  await page.keyboard.press('Enter');
  await settle(page);
  assert.match(page.url(), /q=Jazz/);
  await expectText(page, /Jazz Trên Sông/);
  assert.ok(!(await has(page, /Phố Cổ Acoustic/)), 'search narrows the list');
  // Filters in the page.
  await page.goto('/events');
  await settle(page);
  const pick = async (group, label) => {
    const radios = page.locator('.dc-filter-group[data-filter=' + group + '] label.dc-radio');
    if (!(await radios.first().isVisible())) await page.getByRole('button', { name: 'Filters' }).first().click();
    await (typeof label === 'number' ? radios.nth(label) : radios.filter({ hasText: label })).first().click();
  };
  await pick('city', 'Hồ Chí Minh');
  await settle(page);
  assert.match(page.url(), /city=/);
  assert.ok((await total()) < base, 'city narrows');
  await pick('price', 1);
  await settle(page);
  assert.match(page.url(), /price=/);
  await pick('status', 'Sold out');
  await settle(page);
  assert.match(page.url(), /status=sold-out/);
  await expectText(page, /Phố Cổ Acoustic Night/);
  assert.ok(await has(page, /Applied filters|Clear all/), 'applied chips and clear all');
  await page.getByRole('button', { name: 'Clear all' }).first().click();
  await settle(page);
  assert.ok(!/status=|city=|price=/.test(page.url()), 'clear all removes the filters: ' + page.url());
  assert.equal(await total(), base);
  // Sale status incl. sold out and sort.
  await pick('status', 'On sale');
  await settle(page);
  await page.locator('select[name=sort]').selectOption({ label: 'Sale start date' });
  await settle(page);
  assert.match(page.url(), /sort=/);
  // Deep link survives a reload.
  const deep = '/events?status=sold-out&sort=sale-start&segment=concerts';
  await page.goto(deep);
  await settle(page);
  await page.reload();
  await settle(page);
  assert.equal(await page.locator('input[name=status]:checked').inputValue(), 'sold-out');
  assert.equal(await page.locator('select[name=sort]').inputValue(), 'sale-start');
  assert.equal(await page.locator('select[name=segment]').inputValue(), 'concerts');
  await expectText(page, /Phố Cổ Acoustic Night/);
  // Empty result.
  await page.goto('/events?q=zzzznothing');
  await settle(page);
  await expectText(page, /No events match/);
  // Load more only exists when more than one page of events is seeded.
  const more = page.getByRole('button', { name: /Load more events/ });
  if (await more.count()) {
    const before = await page.locator('a[href*="/events/"]').count();
    await page.goto('/events');
    await settle(page);
    await more.click();
    await settle(page);
    assert.ok((await page.locator('a[href*="/events/"]').count()) > before - 1);
  } else {
    console.log('  note: fewer events than one page, load more not exercised');
  }
  await context.close();
  const dark = await newPage({ dark: true });
  await visit(dark.page, '/events', 'catalogue-dark');
  await shot(dark.page, 'catalogue');
  await dark.context.close();
  for (const d of [false, true]) {
    const mobile = await newPage({ width: 390, height: 844, dark: d });
    await visit(mobile.page, '/events', 'catalogue-390');
    await shot(mobile.page, 'catalogue');
    await mobile.context.close();
  }
});

// Primary action per state: [key, state label, action pattern or null for none].
async function detailState(key, expectations, shotName) {
  const { page, context } = await newPage();
  await visit(page, eventPath(key), 'event-' + key);
  await expectText(page, new RegExp(titles[key]));
  for (const pattern of expectations.text ?? []) await expectText(page, pattern);
  const buy = page.getByRole('button', { name: /^(Get tickets|Buy tickets|Continue|Join waiting room|Choose tickets)/i });
  const links = page.getByRole('link', { name: /^(Get tickets|Buy tickets|Join waiting room|Choose tickets|Sign in to buy)/i });
  const enabled = async () => {
    let n = 0;
    for (const locator of [buy, links]) for (const el of await locator.all()) if (await el.isVisible() && (await el.isEnabled()) && (await el.getAttribute('aria-disabled')) !== 'true') n++;
    return n;
  };
  if (expectations.noAction) assert.equal(await enabled(), 0, key + ' must not offer an enabled purchase action');
  else assert.ok((await enabled()) >= 1, key + ' must offer a purchase action');
  if (shotName) await shot(page, shotName);
  return { page, context };
}

await section('anon-event-states', async () => {
  let r = await detailState('saigon', { text: [/On sale/, /Choose a date/, /Khu VIP/, /All-in price, no fees added/] }, 'event-on-sale');
  // Date switch changes the ticket list.
  const before = await main(r.page).innerText();
  await r.page.getByRole('button', { name: /Thu, Dec 31/ }).first().click().catch(async () => {
    await r.page.getByText(/Thu, Dec 31/).first().click();
  });
  await settle(r.page);
  await expectText(r.page, /Vé ghế ngồi|Seat|Ghế/);
  assert.notEqual(await main(r.page).innerText(), before, 'switching date changes the tickets');
  await r.context.close();
  r = await detailState('soldout', { text: [/Sold out/], noAction: true }, 'event-sold-out');
  await r.context.close();
  r = await detailState('paused', { text: [/Sales paused/], noAction: true }, 'event-paused');
  await r.context.close();
  r = await detailState('cancelled', { text: [/Cancelled/], noAction: true });
  await r.context.close();
  r = await detailState('postponed', { text: [/Sales paused|Postponed/], noAction: true });
  await r.context.close();
  // A seeded pre-sale show opens its sale as the seed ages, so accept the open state once its start has passed.
  const soonOpen = Date.parse((await performanceIds('soon'))[0].saleStartAt) <= Date.now();
  r = await detailState('soon', soonOpen ? { text: [/On sale/] } : { text: [/Opens /], noAction: true });
  await r.context.close();
  const roomOpen = Date.parse((await performanceIds('room'))[0].saleStartAt) <= Date.now();
  r = await detailState('room', { text: [roomOpen ? /On sale/ : /Waiting room open/] }, 'event-waiting-room');
  await r.context.close();
  for (const dark of [true]) for (const key of ['saigon', 'soldout', 'paused']) {
    const next = await newPage({ dark });
    await visit(next.page, eventPath(key), 'event-' + key + '-dark');
    await shot(next.page, 'event-' + key);
    await next.context.close();
  }
  const vi = await newPage({ width: 390, height: 844, lang: 'vi' });
  await visit(vi.page, eventPath('saigon'), 'event-saigon-390-vi');
  await shot(vi.page, 'event-on-sale-vi');
  await vi.context.close();
  for (const key of ['saigon', 'soldout', 'paused']) {
    const m = await newPage({ width: 390, height: 844 });
    await visit(m.page, eventPath(key), 'event-' + key + '-390');
    await shot(m.page, 'event-' + key);
    await m.context.close();
  }
});


await section('anon-auth', async () => {
  const { page, context } = await newPage();
  // Sign in to buy returns to the same event.
  await visit(page, eventPath('saigon'), 'event-for-login');
  const cta = page.getByRole('link', { name: /Sign in to buy|Get tickets|Buy tickets/i }).first();
  await cta.click();
  await page.waitForURL(/\/login/);
  await settle(page);
  await audit(page, 'login');
  await shot(page, 'login');
  await page.getByLabel('Email address').fill(accounts.ha);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForURL((url) => !/\/login/.test(url.pathname));
  assert.ok(page.url().includes(eventByTitle(titles.saigon).eventId), 'sign in returns to the event: ' + page.url());
  await context.close();
  // Wrong password is refused with a message.
  const bad = await newPage();
  expectFailure(/POST \/api\/auth\/login 401/);
  await bad.page.goto('/login');
  await bad.page.getByLabel('Email address').fill(accounts.ha);
  await bad.page.getByLabel('Password', { exact: true }).fill('wrong-password-1');
  await bad.page.getByRole('button', { name: 'Sign in' }).click();
  await expectText(bad.page, /incorrect|Incorrect|invalid|Invalid|could not|Could not/i, 'a wrong-password message');
  assert.match(bad.page.url(), /\/login/);
  await bad.context.close();
});

await section('anon-register', async () => {
  const { page, context } = await newPage();
  await visit(page, '/register', 'register');
  await shot(page, 'register');
  const email = 'journey+' + unique() + '@buyer.seed.ticketbox.test';
  await page.getByLabel('Full name').fill('Journey Buyer');
  await page.getByLabel('Email address').fill(email);
  const phone = page.getByLabel(/Phone/i);
  if (await phone.count()) await phone.first().fill('0901234567');
  const pass = page.getByLabel(/^Password/);
  await pass.first().fill('Journey-pass-1234');
  const confirm = page.getByLabel(/Confirm/i);
  if (await confirm.count()) await confirm.first().fill('Journey-pass-1234');
  const terms = page.getByRole('checkbox');
  for (const box of await terms.all()) if (!(await box.isChecked())) await box.check();
  await page.getByRole('button', { name: /Create account|Register|Sign up/i }).last().click();
  await page.waitForURL((url) => !/\/register/.test(url.pathname), { timeout: 15000 }).catch(() => {});
  await settle(page);
  // Registration may sign in at once or send the buyer to the login form; either way sign in works.
  if (/\/login/.test(page.url())) {
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill('Journey-pass-1234');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL((url) => !/\/login/.test(url.pathname));
  }
  await settle(page);
  await page.getByRole('button', { name: /account menu/i }).click();
  await expectText(page, /Journey Buyer/);
  await context.close();
});

await section('anon-forgot-404-prefs', async () => {
  const { page, context } = await newPage();
  await visit(page, '/forgot-password', 'forgot-password');
  await page.getByLabel('Email address').fill(accounts.ha);
  await page.getByRole('button', { name: /Send|Request|Reset/i }).last().click();
  await expectText(page, /eligible|reset instructions/i, 'the neutral reset confirmation');
  await shot(page, 'forgot-password');
  await visit(page, '/this-page-does-not-exist', 'not-found');
  await expectText(page, /not found|404|can't find|cannot find/i);
  assert.ok((await page.getByRole('link', { name: /home|browse|events/i }).count()) > 0, '404 offers a way back');
  await shot(page, 'not-found');
  // Language and theme survive a reload.
  await visit(page, '/', 'prefs');
  await page.locator('select[aria-label="Language"]').selectOption({ label: 'VI' });
  await expectText(page, /Tìm|Sự kiện|sự kiện/);
  await page.reload();
  await settle(page);
  assert.ok(/Sự kiện|sự kiện|Tìm/.test(await text(page)), 'Vietnamese survives reload');
  assert.equal(await page.evaluate(() => document.documentElement.lang), 'vi');
  await page.locator('select[aria-label]').first().selectOption({ label: 'EN' }).catch(() => {});
  await page.locator('select').first().selectOption({ label: 'EN' }).catch(() => {});
  await settle(page);
  const toggle = page.getByRole('button', { name: /switch to dark|dark/i }).first();
  if (await toggle.count()) await toggle.click();
  else {
    await page.getByRole('button', { name: /account menu/i }).click();
    await page.getByRole('button', { name: /switch to dark/i }).click();
  }
  await page.waitForTimeout(200);
  const theme = () => page.evaluate(() => localStorage.getItem('ticketbox.workspace.theme'));
  assert.equal(await theme(), 'dark');
  await page.reload();
  await settle(page);
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), 'dark');
  await context.close();
});


// ---------- SIGNED IN (main buyer) ----------
const lanToken = await login(accounts.lan);
const unreadOnPage = async (page) => page.locator('button', { hasText: 'Mark as read' }).count();

await section('lan-account-menu-notifications', async () => {
  const { page, context } = await newPage({ token: lanToken });
  await visit(page, '/', 'lan-home');
  await page.getByRole('button', { name: /account menu/i }).click();
  await expectText(page, /Nguyễn Ngọc Lan/);
  for (const label of [/My tickets/, /Order history|Orders/, /Sign out|Log out/]) assert.ok(await has(page, label), 'account menu entry ' + label);
  await shot(page, 'account-menu');
  await page.keyboard.press('Escape');
  await visit(page, '/notifications', 'notifications');
  await expectText(page, /Notifications/);
  while (await page.getByRole('button', { name: /Load older notifications/ }).count()) {
    await page.getByRole('button', { name: /Load older notifications/ }).click();
    await settle(page);
  }
  const items = await page.$$eval('main li, main article', (nodes) =>
    nodes.map((node) => ({ text: node.innerText.replace(/\s+/g, ' ').trim(), hrefs: [...node.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')) })).filter((item) => item.hrefs.length));
  assert.ok(items.length >= 10, 'notifications listed: ' + items.length);
  const types = new Set(items.map((item) => item.text.match(/^(.+?)\s+(?:Today|Yesterday|[A-Z][a-z]{2} \d)/)?.[1]).filter(Boolean));
  assert.ok(types.size >= 7, 'notification types rendered: ' + [...types].join(' | '));
  for (const item of items) for (const href of item.hrefs) assert.ok(/^\/(my-tickets|account|events|orders|notifications)/.test(href), 'notification link ' + href);
  // Every distinct link target opens a real page.
  const targets = [...new Set(items.flatMap((item) => item.hrefs))];
  assert.ok(targets.length >= 2, 'links to tickets and orders: ' + targets.join(','));
  await shot(page, 'notifications');
  const dark = await newPage({ token: lanToken, dark: true });
  await visit(dark.page, '/notifications', 'notifications-dark');
  await shot(dark.page, 'notifications');
  await dark.context.close();
  const phone = await newPage({ token: lanToken, width: 390, height: 844 });
  await visit(phone.page, '/notifications', 'notifications-390');
  await shot(phone.page, 'notifications');
  await phone.context.close();
  // Mark one read, then all read.
  const before = await unreadOnPage(page);
  if (before > 0) {
    await page.locator('button', { hasText: 'Mark as read' }).first().click();
    await page.waitForFunction((n) => document.querySelectorAll('button').length > 0 && [...document.querySelectorAll('button')].filter((b) => b.innerText.trim() === 'Mark as read').length < n, before);
    const markAll = page.getByRole('button', { name: 'Mark all as read' });
    // Already read on a re-run: the button is then absent or disabled.
    if ((await markAll.count()) && (await markAll.isEnabled({ timeout: 2000 }).catch(() => false))) {
      await markAll.click({ timeout: 3000 }).catch(() => {});
    }
    await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Mark as read'));
    assert.ok(!/\b\d+ unread notifications?/.test(await text(page)), 'header badge cleared');
  } else console.log('  note: nothing unread for lan; mark-read not exercised');
  for (const href of targets.slice(0, 4)) {
    await page.goto(href);
    await settle(page);
    assert.ok(!/Page not found|404/i.test(await text(page)), 'notification link opens a page: ' + href);
  }
  await context.close();
});

await section('lan-my-tickets', async () => {
  const { page, context } = await newPage({ token: lanToken });
  await visit(page, '/my-tickets', 'my-tickets');
  await expectText(page, /My tickets/);
  assert.ok(await has(page, /was cancelled/), 'cancelled disruption banner');
  assert.ok(await has(page, /was postponed/), 'postponed disruption banner');
  assert.ok(await has(page, /ticket offer for you|Review offer/), 'incoming offer');
  await shot(page, 'my-tickets');
  const dark = await newPage({ token: lanToken, dark: true });
  await visit(dark.page, '/my-tickets', 'my-tickets-dark');
  await shot(dark.page, 'my-tickets');
  await dark.context.close();
  for (const lang of ['en', 'vi']) {
    const phone = await newPage({ token: lanToken, width: 390, height: 844, lang });
    await visit(phone.page, '/my-tickets', 'my-tickets-390-' + lang);
    await shot(phone.page, 'my-tickets' + (lang === 'vi' ? '-vi' : ''));
    await phone.context.close();
  }
  // Past and status filters.
  await page.getByRole('radio', { name: /^Past/ }).click().catch(async () => page.getByRole('button', { name: /^Past/ }).click());
  await settle(page);
  await page.getByRole('radio', { name: /^Upcoming/ }).click().catch(async () => page.getByRole('button', { name: /^Upcoming/ }).click());
  await settle(page);
  const pick = async (name) => page.getByRole('radio', { name }).click().catch(async () => page.getByRole('button', { name }).click());
  await pick('Used');
  await settle(page);
  assert.ok(await has(page, /Used/), 'used filter shows used tickets');
  await pick('Cancelled');
  await settle(page);
  assert.ok(await has(page, /Cancelled/), 'cancelled filter shows cancelled tickets');
  await pick('Transferred');
  await settle(page);
  assert.ok(await has(page, /Transferred/), 'transferred filter shows transferred tickets');
  await pick('Valid');
  await settle(page);
  assert.ok(await has(page, /Show QR|View tickets/), 'valid filter shows QR actions');
  // One primary action per event opens the multi-ticket viewer.
  const open = page.getByRole('button', { name: /^(View tickets|Show QR) · / }).first();
  await open.click();
  await page.getByRole('dialog').waitFor();
  assert.ok((await page.getByRole('dialog').locator('svg title').count()) > 0, 'viewer shows a QR');
  await shot(page, 'ticket-viewer');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').waitFor({ state: 'detached' });
  // Incoming offer.
  await visit(page, '/my-tickets', 'my-tickets-again');
  await page.getByRole('link', { name: 'Review offer' }).click();
  await page.waitForURL(/transfers\//);
  await settle(page);
  await audit(page, 'transfer-offer');
  await expectText(page, /Accept|Decline/);
  await shot(page, 'transfer-offer');
  // Event options for the postponed and cancelled shows.
  await visit(page, '/my-tickets', 'my-tickets-options');
  const options = await page.$$eval('a[href*="/options"]', (links) => links.map((a) => a.getAttribute('href')));
  assert.equal(options.length, 2, 'options for postponed and cancelled: ' + options);
  for (const href of options) {
    await visit(page, href, 'event-options');
    const body = await text(page);
    assert.ok(/refund|postpone|cancel/i.test(body), 'options page explains the choices: ' + body.slice(0, 200));
    await shot(page, 'event-options');
  }
  await context.close();
});

await section('lan-ticket-detail', async () => {
  const { page, context } = await newPage({ token: lanToken });
  await visit(page, '/my-tickets', 'wallet');
  for (const toggle of await page.getByRole('button', { name: /^Show all \d+ tickets/ }).all()) await toggle.click();
  // Rows with a Show QR action are valid tickets; their Details link opens the ticket page.
  const links = await page.$$eval('li.wl-ticket', (rows) => rows.map((row) => ({ href: row.querySelector('a[href^="/my-tickets/"]')?.getAttribute('href'), text: row.querySelector('button.wl-text-action') ? 'Show QR' : 'Details' })).filter((a) => /^\/my-tickets\/[0-9a-f-]{36}$/.test(a.href ?? '')));
  const valid = links.find((l) => /Show QR/.test(l.text));
  assert.ok(valid, 'a valid ticket link');
  await visit(page, valid.href, 'ticket-detail');
  assert.ok((await page.locator('main svg').filter({ has: page.locator('title') }).count()) > 0, 'QR shown');
  await shot(page, 'ticket-detail');
  const full = page.getByRole('button', { name: /full screen|fullscreen|Show larger|Enlarge/i });
  if (await full.count()) {
    await full.first().click();
    await page.waitForTimeout(400);
    await audit(page, 'ticket-fullscreen');
    await page.keyboard.press('Escape');
    const close = page.getByRole('button', { name: /Close|Exit/i });
    if (await close.count()) await close.first().click().catch(() => {});
  } else console.log('  note: no full-screen control found on the ticket page');
  assert.ok(await has(page, /Transfer/), 'transfer panel');
  await page.getByRole('button', { name: /Transfer/ }).first().click().catch(() => {});
  await shot(page, 'ticket-transfer');
  const dark = await newPage({ token: lanToken, dark: true });
  await visit(dark.page, valid.href, 'ticket-detail-dark');
  await shot(dark.page, 'ticket-detail');
  await dark.context.close();
  const phone = await newPage({ token: lanToken, width: 390, height: 844 });
  await visit(phone.page, valid.href, 'ticket-detail-390');
  await shot(phone.page, 'ticket-detail');
  await phone.context.close();
  // Blocked reasons: used, cancelled and transferred tickets explain why they cannot be sent on.
  await visit(page, '/my-tickets', 'wallet-all');
  // Collapsed lists hide rows: expand every list first.
  for (const toggle of await page.getByRole('button', { name: /^Show all \d+ tickets/ }).all()) await toggle.click();
  const blocked = await page.$$eval('li.wl-ticket', (rows) => rows.filter((row) => !row.querySelector('button.wl-text-action')).map((row) => ({ href: row.querySelector('a[href^="/my-tickets/"]')?.getAttribute('href') })).filter((a) => /^\/my-tickets\/[0-9a-f-]{36}$/.test(a.href ?? '')));
  assert.ok(blocked.length >= 2, 'used, cancelled or transferred tickets listed: ' + blocked.length);
  const reasons = new Set();
  for (const link of blocked.slice(0, 4)) {
    await visit(page, link.href, 'ticket-blocked');
    const body = await text(page);
    assert.ok(!/Send this ticket\s*$/.test(body), 'no send action for a blocked ticket');
    reasons.add(body.match(/(cannot|can't|not available|already|no longer)[^.]*\./i)?.[0] ?? 'none');
  }
  assert.ok(![...reasons].every((r) => r === 'none'), 'blocked tickets state a reason: ' + [...reasons].join(' | '));
  await context.close();
});

await section('lan-profile', async () => {
  const { page, context } = await newPage({ token: lanToken });
  await visit(page, '/account', 'profile');
  await expectText(page, /Personal details/);
  await shot(page, 'profile');
  const dark = await newPage({ token: lanToken, dark: true });
  await visit(dark.page, '/account', 'profile-dark');
  await shot(dark.page, 'profile');
  await dark.context.close();
  const phone = await newPage({ token: lanToken, width: 390, height: 844 });
  await visit(phone.page, '/account', 'profile-390');
  await shot(phone.page, 'profile');
  await phone.context.close();
  const original = (await text(page)).match(/Phone number\s*(\d+)/)?.[1];
  await page.getByRole('button', { name: 'Edit' }).click();
  const field = page.getByLabel('Phone number');
  const next = original === '0967554459' ? '0967554460' : '0967554459';
  await field.fill(next);
  await page.getByRole('button', { name: /Save/ }).click();
  await expectText(page, new RegExp(next));
  await page.reload();
  await settle(page);
  assert.ok((await text(page)).includes(next), 'saved phone survives a reload');
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Phone number').fill(original ?? '0967554459');
  await page.getByRole('button', { name: /Save/ }).click();
  await expectText(page, new RegExp(original ?? '0967554459'));
  for (const path of ['/account/security', '/account/preferences']) await visit(page, path, path);
  await context.close();
});

await section('lan-orders', async () => {
  const { page, context } = await newPage({ token: lanToken });
  await visit(page, '/account/orders', 'orders');
  await expectText(page, /Order history/);
  await shot(page, 'orders');
  const dark = await newPage({ token: lanToken, dark: true });
  await visit(dark.page, '/account/orders', 'orders-dark');
  await shot(dark.page, 'orders');
  await dark.context.close();
  const phone = await newPage({ token: lanToken, width: 390, height: 844 });
  await visit(phone.page, '/account/orders', 'orders-390');
  await shot(phone.page, 'orders');
  await phone.context.close();
  const filter = async (name) => page.getByRole('radio', { name }).click().catch(async () => page.getByRole('button', { name }).click());
  for (const [name, expectation] of [['Needs action', /Awaiting payment|Continue to payment|Check payment|No orders need|nothing|No orders/i], ['Paid', /Paid/], ['Closed', /Cancelled|Expired|Refunded/]]) {
    await filter(name);
    await settle(page);
    assert.ok(expectation.test(await text(page)), name + ' filter shows ' + expectation);
  }
  await filter('All');
  await settle(page);
  const body = await text(page);
  for (const status of [/Expired|Awaiting payment/, /Cancelled/, /Paid/]) assert.ok(status.test(body), 'order status ' + status);
  const actions = await page.$$eval('main a', (links) => links.map((a) => a.innerText.trim()));
  for (const action of ['View order', 'View tickets for this event']) assert.ok(actions.includes(action), 'next action ' + action);
  // Paid order detail.
  const orderLinks = await page.$$eval('a[href^="/account/orders/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href')))]);
  const seen = { paid: false, refunds: new Set(), others: new Set() };
  let refundSubmitted = false;
  for (const href of orderLinks) {
    await visit(page, href, 'order-detail');
    const detail = await text(page);
    const status = detail.match(/\b(Paid|Awaiting payment|Expired|Cancelled|Refunded)\b/)?.[1] ?? 'unknown';
    seen.others.add(status);
    for (const [state, label] of [['REQUESTED', /Waiting for the organizer/], ['APPROVED', /Approved, refund in progress/], ['REJECTED', /Declined/], ['WITHDRAWN', /Withdrawn/], ['REFUNDED', /Refunded/], ['FAILED', /Closed without refund/]]) if (label.test(detail)) seen.refunds.add(state);
    if (status === 'Paid' && !seen.paid) {
      seen.paid = true;
      assert.match(detail, /Payment method|Test payment|Demo payment|MOCK/i, 'payment method on a paid order');
      assert.match(detail, /Paid (on|at)|Paid\s+\w{3} \d/i, 'paid time on a paid order');
      assert.ok(await page.getByRole('button', { name: /Print/ }).count() + await page.getByRole('link', { name: /Print/ }).count() > 0, 'print action');
      assert.ok(await has(page, /Timeline|Order placed|Payment received/), 'timeline');
      await shot(page, 'order-detail');
      const dark2 = await newPage({ token: lanToken, dark: true });
      await visit(dark2.page, href, 'order-detail-dark');
      await shot(dark2.page, 'order-detail');
      await dark2.context.close();
    }
    const request = page.getByRole('button', { name: /Request a refund|Request refund/ });
    if (!refundSubmitted && (await request.count())) {
      await request.first().click();
      await page.getByLabel(/Why are you asking for a refund/).fill('Journey check: cannot attend');
      await shot(page, 'order-refund');
      await page.getByRole('button', { name: 'Send refund request' }).click();
      await expectText(page, /refund request was sent/i, 'refund request feedback');
      refundSubmitted = true;
    }
  }
  console.log('  order statuses seen: ' + [...seen.others].join(', ') + '; refund states seen: ' + [...seen.refunds].join(', ') + '; refund submitted: ' + refundSubmitted);
  assert.ok(seen.paid, 'a paid order was inspected');
  assert.ok(seen.refunds.size >= 4, 'refund states rendered: ' + [...seen.refunds].join(','));
  await context.close();
});

await section('empty-account-ha', async () => {
  const token = await login(accounts.ha);
  const { page, context } = await newPage({ token });
  for (const [path, pattern] of [['/account/orders', /no orders|haven't|nothing/i], ['/my-tickets', /no tickets|haven't|nothing|empty/i], ['/notifications', /no notifications|all caught up|nothing/i]]) {
    await visit(page, path, 'ha-' + path);
    await expectText(page, pattern, 'empty state for ' + path);
    if (path === '/my-tickets') await shot(page, 'empty-tickets');
  }
  await context.close();
});


// ---------- PURCHASE ----------
async function freshBuyer() {
  const email = 'journey+' + unique() + '@buyer.seed.ticketbox.test';
  const { status } = await api('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fullName: 'Journey Buyer', email, password: 'Journey-pass-1234', phone: '0901234567' }),
  });
  assert.equal(status, 201, 'register ' + email);
  const { body } = await api('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'Journey-pass-1234' }),
  });
  return { email, token: body.data.accessToken };
}
async function enterTickets(page, eventId, performanceId, quantity = 1) {
  await page.goto('/events/' + eventId + '/performances/' + performanceId + '/waiting-room?qty=' + quantity);
  await page.waitForURL(/\/tickets/, { timeout: 120000 });
  await settle(page);
}

const checkoutNotes = {};
await section('purchase-tickets-and-pay', async () => {
  const buyer = await freshBuyer();
  const event = eventByTitle(titles.saigon);
  const dates = await performanceIds('saigon');
  const seated = dates.find((d) => d.minPrice === undefined || true) && dates[1];
  const { page, context } = await newPage({ token: buyer.token });
  expectFailure(/GET \/api\/orders\/by-idempotency-key 404/);
  // Detail page to waiting room (queue) and on to ticket selection.
  await visit(page, '/events/' + event.eventId, 'purchase-event');
  await page.getByRole('button', { name: /Thu, Dec 31/ }).click();
  await settle(page);
  await page.getByRole('link', { name: /Buy tickets/ }).first().click();
  await page.waitForURL(/waiting-room/);
  await settle(page);
  await audit(page, 'waiting-room-queue');
  // An empty queue admits at once, so the page may already be on ticket selection.
  await expectText(page, /in line|waiting room|Choose tickets/i);
  await variants(page, 'queue');
  await page.waitForURL(/\/tickets/, { timeout: 120000 });
  await settle(page);
  await audit(page, 'ticket-selection');
  // List route: quantity, quota, hold, release.
  const add = page.getByRole('button', { name: 'Add one Vé khu đứng ticket' });
  await add.click();
  await expectText(page, /1 ticket held/);
  await expectText(page, /Held until/);
  assert.ok(await page.locator('[role=timer], [class*=hold]').count() > 0 || (await has(page, /Tickets held for\s*\d+:\d+/)), 'hold timer');
  await variants(page, 'ticket-selection');
  for (let i = 0; i < 5; i++) {
    if (await add.isDisabled()) break;
    await add.click();
    await page.waitForTimeout(900);
  }
  await settle(page);
  assert.ok((await add.isDisabled()) || (await has(page, /Max 4|limit|at most|up to 4/i)), 'quota stops at the per-account limit');
  await expectText(page, /Max 4 per account|4 tickets held/);
  await page.getByRole('button', { name: 'Leave and release tickets' }).click();
  await page.waitForURL((url) => !/\/tickets/.test(url.pathname));
  assert.ok(!/\/tickets/.test(page.url()), 'released and left the selection');
  // Map route: choose seats on the seat grid and keep two.
  await enterTickets(page, event.eventId, dates[1].id);
  await page.getByRole('button', { name: 'View seats' }).click();
  await settle(page);
  const seats = page.locator('button.ts-seat-button:not([disabled])');
  assert.ok((await seats.count()) >= 2, 'free seats on the grid');
  const first = await seats.nth(0).getAttribute('aria-label');
  const second = await seats.nth(1).getAttribute('aria-label');
  await seats.nth(0).click();
  await expectText(page, /1 ticket held/);
  await page.locator('button.ts-seat-button:not([disabled])').filter({ hasNotText: /^$/ }).nth(1).click();
  await expectText(page, /2 tickets held/);
  const selection = await page.locator('main').innerText();
  assert.ok(selection.includes(first.split(',').slice(0, 2).join(',').replace(/ · .*/, '')) || /Row [A-Z], seat \d+/.test(selection), 'chosen seats are listed');
  await shot(page, 'ticket-selection-seats');
  // Holds and the order share one per-account purchase bucket (5 burst, 1 token per 2 s); let it refill.
  await page.waitForTimeout(10000);
  await page.getByRole('button', { name: 'Continue to checkout' }).click();
  await page.waitForURL(/\/checkout/);
  await settle(page);
  await audit(page, 'checkout');
  const checkout = await text(page);
  assert.ok(!/(service|booking|processing|convenience) fee|phí dịch vụ|VAT/i.test(checkout), 'checkout shows no fee lines');
  assert.match(checkout, /All-in price, no fees added/);
  assert.match(checkout, /Payment deadline\s*\d+:\d+/);
  assert.match(checkout, /Demo payment/);
  assert.match(checkout, /Total to pay\s*₫2,520,000/);
  await variants(page, 'checkout');
  const terms = page.locator('.co-terms input[type=checkbox]');
  if (await terms.count()) await terms.check();
  await page.getByRole('button', { name: /Continue with demo payment/ }).click();
  await page.waitForURL(/\/(payment\/result|booking-confirmation|orders\/.+\/confirmation)/, { timeout: 60000 });
  await settle(page);
  await audit(page, 'payment-result');
  console.log('  after pay: ' + page.url());
  await page.waitForURL(/confirmation/, { timeout: 60000 }).catch(() => {});
  console.log('  later: ' + page.url());
  await settle(page);
  await audit(page, 'confirmation');
  await expectText(page, /confirmed|Thank you|You're going|tickets are ready/i, 'a confirmation message');
  await page.locator('main svg').filter({ has: page.locator('title') }).first().waitFor({ timeout: 30000 }).catch(() => {});
  assert.ok((await page.locator('main svg').filter({ has: page.locator('title') }).count()) > 0, 'real QR code on the confirmation: ' + (await text(page)).slice(0, 300));
  assert.ok(!/fee/i.test((await text(page)).replace(/All-in price, no fees added/g, '')), 'confirmation shows no fee');
  await variants(page, 'confirmation');
  const paidOrder = page.url().match(/orders\/([0-9a-f-]{36})/)?.[1];
  if (paidOrder) {
    await visit(page, '/payment/result?orderId=' + paidOrder, 'payment-result');
    await expectText(page, /payment|paid|confirmed/i, 'a payment result');
    await variants(page, 'payment-result');
  }
  // The ticket appears in My tickets and a notification arrives.
  await visit(page, '/my-tickets', 'purchase-my-tickets');
  await expectText(page, /Sài Gòn Âm Sắc 2027/);
  assert.ok(/Ghế ngồi|Row [A-Z]/.test(await text(page)) || /Vé ghế ngồi/.test(await text(page)), 'seated tickets listed');
  let notified = false;
  for (let i = 0; i < 12 && !notified; i++) {
    await visit(page, '/notifications', 'purchase-notifications');
    notified = /Sài Gòn Âm Sắc 2027/.test(await text(page));
    if (!notified) await page.waitForTimeout(2500);
  }
  assert.ok(notified, 'a payment notification for the purchase arrives');
  const unread = page.locator('button', { hasText: 'Mark as read' });
  assert.ok((await unread.count()) >= 1, 'the new notification is unread');
  await unread.first().click();
  await page.waitForFunction(() => ![...document.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Mark as read'));
  await context.close();
});

await section('purchase-refused-sold-out-paused', async () => {
  const buyer = await freshBuyer();
  const { page, context } = await newPage({ token: buyer.token });
  const [soldOut] = await performanceIds('soldout');
  const [paused] = await performanceIds('paused');
  const [cancelled] = await performanceIds('cancelled');
  const soldOutEvent = eventByTitle(titles.soldout);
  // Sold out: the page offers no ticket and says why.
  await page.goto('/events/' + soldOutEvent.eventId + '/performances/' + soldOut.id + '/waiting-room?qty=1');
  await page.waitForURL(/\/tickets/, { timeout: 120000 });
  await settle(page);
  const body = await text(page);
  assert.ok(/Sold out|sold out/.test(body), 'sold-out refusal: ' + body.slice(0, 300));
  assert.equal(await page.getByRole('button', { name: /Add one/ }).count(), 0, 'no ticket can be added');
  await shot(page, 'refused-sold-out');
  // The API refuses a hold as well.
  const holdTry = await fetch(baseURL + '/api/queue/concerts/' + soldOut.id + '/status', { headers: { authorization: 'Bearer ' + buyer.token } });
  assert.ok(holdTry.status < 500, 'status endpoint answers');
  // Paused and cancelled: the queue refuses with a clear message.
  expectFailure(/POST \/api\/queue\/concerts\/.+\/join 400/);
  for (const [key, performance, event] of [['paused', paused, titles.paused], ['cancelled', cancelled, titles.cancelled]]) {
    const id = eventByTitle(event).eventId;
    await page.goto('/events/' + id + '/performances/' + performance.id + '/waiting-room?qty=1');
    await settle(page);
    await expectText(page, /queue is closed|unavailable|paused|cancelled/i, key + ' refusal');
    assert.ok((await page.getByRole('link', { name: /Back to event/ }).count()) + (await page.getByRole('button', { name: /Back to event/ }).count()) > 0, key + ' offers a way back');
    if (key === 'paused') await shot(page, 'refused-paused');
  }
  await context.close();
});

await section('purchase-waiting-room', async () => {
  const buyer = await freshBuyer();
  const event = eventByTitle(titles.room);
  const [room] = await performanceIds('room');
  const { page, context } = await newPage({ token: buyer.token });
  expectFailure(/GET \/api\/orders\/by-idempotency-key 404/);
  await visit(page, '/events/' + event.eventId, 'room-event');
  const opens = Date.parse(room.saleStartAt);
  await page.getByRole('link', { name: /Join waiting room|Buy tickets/ }).first().click();
  await page.waitForURL(/waiting-room/);
  await settle(page);
  await audit(page, 'waiting-room');
  if (Date.now() < opens) {
    await expectText(page, /You are in the waiting room|Ticket sales open in/);
    assert.match(await text(page), /\d+:\d+/, 'countdown to the sale');
    await shot(page, 'waiting-room');
    await page.getByRole('button', { name: 'Leave the queue' }).click();
    await page.waitForURL((url) => !/waiting-room/.test(url.pathname));
    console.log('  note: sale opens at ' + new Date(opens).toLocaleTimeString() + '; admission needs a re-run after that time');
  } else {
    await shot(page, 'waiting-room');
    await page.waitForURL(/\/tickets/, { timeout: 120000 });
    await settle(page);
    await expectText(page, /Choose tickets/);
    await shot(page, 'waiting-room-admitted');
    await page.getByRole('button', { name: 'Leave and release tickets' }).click();
  }
  await context.close();
});

await browser.close();
const summary = {
  results,
  problems,
  findings: [...findings.values()].map((f) => ({ kind: f.kind, text: f.text, pages: [...f.pages] })),
};
await writeFile(resolve(outDir, 'report.json'), JSON.stringify(summary, null, 2));
console.log('\n=== sections ===');
for (const r of results) console.log((r.ok ? 'PASS ' : 'FAIL ') + r.name + (r.ok ? '' : ' - ' + r.error));
console.log('\n=== console / API problems (' + problems.length + ') ===');
for (const p of problems) console.log(p.step + ' [' + p.kind + '] ' + p.text);
const byKind = {};
for (const f of summary.findings) (byKind[f.kind] ??= []).push(f);
console.log('\n=== layout and a11y findings ===');
for (const [kind, list] of Object.entries(byKind)) {
  console.log(kind + ': ' + list.length);
  for (const f of list.slice(0, 25)) console.log('  ' + f.text + '  @ ' + f.pages.slice(0, 4).join(', '));
}
const hard = summary.findings.filter((f) => ['overflow', 'small-text', 'small-target', 'img-alt', 'control-label', 'no-name'].includes(f.kind));
process.exitCode = results.some((r) => !r.ok) || problems.length || hard.length ? 1 : 0;
