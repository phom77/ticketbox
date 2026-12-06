// Admin workspace walkthrough against a live isolated stack (see docs/development.md). Assertions only.
// TICKETBOX_E2E_URL must use the host listed in APP_ALLOWED_ORIGINS (for example http://localhost:18130).
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';

const baseURL = process.env.TICKETBOX_E2E_URL ?? 'http://localhost:18130';
const suffix = randomUUID().slice(0, 8);
const organizationName = 'Admin walkthrough ' + suffix;
const browser = await chromium.launch();

async function login(context, role) {
  const response = await context.request.post('/api/auth/login', {
    data: { email: role + '@ticketbox.com', password: 'password123' },
  });
  assert.equal(response.status(), 200);
  return (await response.json()).data;
}
const bearer = (session) => ({ Authorization: 'Bearer ' + session.accessToken });

const failures = [];
function watch(page) {
  page.on('response', (response) => {
    const url = new URL(response.url());
    if (!url.pathname.startsWith('/api/') || response.status() < 400) return;
    // An organization without a profile answers 404 by design.
    if (response.status() === 404 && url.pathname.endsWith('/profile')) return;
    failures.push(response.status() + ' ' + response.request().method() + ' ' + url.pathname);
  });
}

async function noErrors(page, label) {
  await page.waitForLoadState('networkidle');
  assert.equal(await page.getByRole('alert').count(), 0, label + ' shows an error alert');
  assert.deepEqual(failures.splice(0), [], label + ' made failing API requests');
}

async function run(width) {
  const context = await browser.newContext({ baseURL, locale: 'en-US', viewport: { width, height: 900 } });
  const compact = width < 700;
  try {
    const admin = await login(context, 'admin');
    const organizer = await login(context, 'organizer');
    const owner = await context.request.post('/api/admin/organizations', {
      headers: bearer(admin), data: { name: organizationName + ' ' + width, initialManagerId: organizer.user.id },
    });
    assert.equal(owner.status(), 201);
    const organization = (await owner.json()).data;
    const name = organizationName + ' ' + width;
    await context.addCookies([{ name: 'ticketbox_auth_token', value: admin.accessToken, url: baseURL }]);
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);
    watch(page);

    // Workspace navigation: every destination is reachable (a drawer on narrow screens, otherwise the bar with More).
    await page.goto('/admin');
    if (compact) await page.getByRole('button', { name: 'Open navigation' }).click();
    const scope = compact ? page.getByRole('dialog', { name: 'Workspace navigation' }) : page;
    const navigation = scope.getByRole('navigation', { name: 'Workspace navigation' });
    await navigation.waitFor();
    const more = navigation.getByRole('button', { name: 'More' });
    const inBar = [];
    const overflow = [];
    for (const label of ['Dashboard', 'Events', 'Reviews', 'Live ops', 'Orders', 'Support', 'Refund requests', 'Reports',
      'Organizations', 'Users', 'Notifications', 'Settings']) {
      const link = navigation.getByRole('link', { name: new RegExp('^' + label) }).first();
      (await link.isVisible() ? inBar : overflow).push(label);
    }
    if (overflow.length) {
      assert.ok(!compact && (await more.count()), overflow.join(', ') + ' are not in the navigation');
      await more.click();
      for (const label of overflow) await page.getByRole('menuitem', { name: new RegExp('^' + label) }).waitFor();
      await page.keyboard.press('Escape');
    }
    assert.ok(inBar.includes('Dashboard') && inBar.includes('Orders'), 'primary destinations are in the bar');
    if (compact) await page.keyboard.press('Escape');

    // Retired legacy screens redirect to the events list.
    for (const legacy of ['/admin/concerts', '/admin/ticket-types']) {
      await page.goto(legacy);
      await page.waitForURL('**/admin/events');
    }

    // Overview "Needs action" board lists waiting queues with counts, or one quiet "All clear" line.
    await page.goto('/admin');
    await page.getByRole('heading', { name: 'Needs action', exact: true }).waitFor();
    const board = page.locator('section.tb-card').filter({ has: page.getByRole('heading', { name: 'Needs action', exact: true }) });
    await board.locator('.tb-list-item').first().or(board.getByText('All clear.')).waitFor();
    for (const count of await board.locator('.tb-list-trailing').allInnerTexts()) assert.match(count, /^[\d,.]+$/);

    // Create an event for an approved organization in support mode.
    await page.goto('/admin/events/new');
    await page.getByRole('searchbox', { name: 'Search organizations' }).fill(name);
    await page.getByRole('button', { name: 'Choose ' + name, exact: true }).click();
    await page.getByRole('button', { name: /Continue in organizer workspace/ }).click();
    await page.waitForURL((url) => url.pathname === '/organizer/events/new');
    const banner = page.getByRole('status').filter({ hasText: 'Acting for ' + name + ' as TicketBox support' });
    await banner.waitFor();
    const title = 'Admin draft ' + suffix + ' ' + width;
    await page.getByLabel('Title', { exact: true }).fill(title);
    await page.getByRole('button', { name: 'Save and continue' }).click();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    const eventId = new URL(page.url()).pathname.split('/').at(-1);
    failures.splice(0);

    // The admin event workspace opens the same event in support mode.
    await page.goto('/admin/events/' + eventId);
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    await page.getByRole('link', { name: 'Edit in organizer workspace' }).first().click();
    await page.waitForURL((url) => url.pathname === '/organizer/events/' + eventId);
    await banner.waitFor();
    await page.getByRole('heading', { name: title, exact: true }).waitFor();
    failures.splice(0);

    // The organization lists that support session.
    const sessions = await context.request.get('/api/admin/organizations/' + organization.id + '/support-sessions', {
      headers: bearer(admin),
    });
    assert.equal(sessions.status(), 200);
    assert.ok((await sessions.json()).data.length >= 1, 'support session recorded');
    await page.goto('/admin/organizations/' + organization.id + '?tab=sessions');
    await page.getByRole('heading', { name: name, exact: true }).waitFor();
    await page.getByRole('heading', { name: 'Support sessions', exact: true }).waitFor();
    await page.getByRole('table', { name: 'Support sessions' }).locator('tbody tr').first().waitFor();
    await noErrors(page, 'Organization detail');

    // Platform sales: totals and CSV export.
    await page.goto('/admin/reports?view=sales');
    await page.getByRole('heading', { name: 'Reports', exact: true }).waitFor();
    for (const label of ['Net sales', 'Gross sales', 'Orders']) await page.locator('main').getByText(label, { exact: true }).first().waitFor();
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click(),
    ]);
    assert.ok(download.suggestedFilename().endsWith('.csv'));
    const day = new Date().toISOString().slice(0, 10);
    const exported = await context.request.get('/api/admin/sales/export?from=' + day + '&to=' + day + '&format=csv', {
      headers: bearer(admin),
    });
    assert.equal(exported.status(), 200);
    await noErrors(page, 'Sales report');

    // Refund requests and the review queue tabs load without errors.
    await page.goto('/admin/refund-requests');
    await page.getByRole('heading', { level: 1 }).waitFor();
    await noErrors(page, 'Refund requests');
    await page.goto('/admin/event-review');
    await page.getByRole('heading', { name: 'Review queue', exact: true }).waitFor();
    for (const tab of ['Releases', 'Content changes', 'Schedule requests']) {
      const button = page.getByRole('radiogroup', { name: 'Review types' }).getByRole('radio', { name: new RegExp('^' + tab) });
      await button.click();
      await button.and(page.locator('[aria-checked="true"]')).waitFor();
      await noErrors(page, 'Review queue ' + tab);
    }

    // An organizer is kept out of platform sales and other organizations.
    const forbidden = await context.request.get('/api/admin/sales/summary?from=' + day + '&to=' + day, {
      headers: bearer(organizer),
    });
    assert.equal(forbidden.status(), 403);
    // A second organization with its own manager (the role is set directly, as split.py does).
    const rival = await context.request.post('/api/auth/register', {
      data: { email: 'rival-' + suffix + '-' + width + '@example.test', fullName: 'Rival organizer', password: 'fixture-organizer-pass' },
    });
    assert.equal(rival.status(), 201);
    const rivalId = (await rival.json()).data.id;
    execFileSync('docker', ['compose', '-p', process.env.E2E_PROJECT ?? 'ticketbox-e2e', '-f', 'compose.yaml', 'exec', '-T', 'identity-db',
      'psql', '-U', 'identity_owner', '-d', 'ticketbox_identity', '-v', 'ON_ERROR_STOP=1', '-c',
      "UPDATE users SET role='ORGANIZER' WHERE id='" + rivalId + "'"], { stdio: 'pipe' });
    const other = await context.request.post('/api/admin/organizations', {
      headers: bearer(admin), data: { name: 'Unrelated ' + suffix + ' ' + width, initialManagerId: rivalId },
    });
    assert.equal(other.status(), 201);
    const otherId = (await other.json()).data.id;
    const visible = await context.request.get('/api/organizations', { headers: bearer(organizer) });
    assert.equal(visible.status(), 200);
    const rows = (await visible.json()).data;
    assert.ok(rows.some((row) => row.id === organization.id));
    assert.ok(!rows.some((row) => row.id === otherId), 'organizer sees an unrelated organization');
    assert.ok(rows.every((row) => row.support !== true), 'organizer sees support memberships');
    const adminRows = (await (await context.request.get('/api/organizations', { headers: bearer(admin) })).json()).data;
    assert.ok(adminRows.some((row) => row.id === otherId && row.support === true));
    assert.ok(adminRows.some((row) => row.id === organization.id && row.support === true));
  } finally {
    await context.close();
  }
}

try {
  await run(1440);
  await run(390);
  console.log('Admin navigation, redirects, needs-action board, support-mode event creation, support sessions, platform sales, queues and organizer isolation passed at 1440 and 390 px.');
} finally {
  await browser.close();
}
