import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

// Organizer workspace appearance: theme choice and persistence, language, top bar spacing and responsive overflow.
// The Admin shell is covered by admin-workspace.mjs.
const baseURL = process.env.TICKETBOX_E2E_URL ?? 'http://localhost:18105';
const output = process.env.E2E_REPORT_DIRECTORY;

const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    baseURL, colorScheme: 'light', locale: 'en-US', reducedMotion: 'reduce', viewport: { width: 1440, height: 900 },
  });
  async function login(email) {
    const response = await context.request.post('/api/auth/login', { data: { email, password: 'password123' } });
    assert.equal(response.status(), 200);
    return (await response.json()).data;
  }
  const admin = await login('admin@ticketbox.com');
  const { user, accessToken } = await login(process.env.ORGANIZER_EMAIL ?? 'organizer@ticketbox.com');
  await context.addCookies([{ name: 'ticketbox_auth_token', value: accessToken, url: baseURL }]);
  const memberships = await context.request.get('/api/organizations', { headers: { Authorization: 'Bearer ' + accessToken } });
  assert.equal(memberships.status(), 200);
  const grants = ['MEMBERS', 'FINANCE', 'EVENTS'];
  let org = (await memberships.json()).data.find((entry) => grants.every((grant) => entry.grants.includes(grant)));
  if (!org) {
    const fixture = await context.request.post('/api/admin/organizations', {
      headers: { Authorization: 'Bearer ' + admin.accessToken },
      data: { name: 'Workspace appearance fixture', initialManagerId: user.id },
    });
    assert.equal(fixture.status(), 201);
    org = (await fixture.json()).data;
  }
  const page = await context.newPage();
  page.setDefaultTimeout(7000);
  await page.addInitScript(({ user, org }) => sessionStorage.setItem('ticketbox.organization.' + user, org),
    { user: user.id, org: org.id });
  const shell = page.locator('.tb-shell');

  // Theme: chosen in Settings, kept in this browser, and applied to every workspace page.
  await page.goto('/organizer/settings');
  await page.getByRole('button', { name: 'Display preferences' }).click();
  await page.getByRole('radio', { name: 'Dark' }).check();
  assert.equal(await shell.getAttribute('data-theme'), 'dark');
  await page.reload();
  assert.equal(await shell.getAttribute('data-theme'), 'dark');
  for (const route of ['/organizer', '/organizer/events', '/organizer/orders', '/organizer/members']) {
    await page.goto(route);
    await shell.getByRole('heading', { level: 1 }).first().waitFor();
    assert.equal(await shell.getAttribute('data-theme'), 'dark', route + ' follows the saved theme');
  }

  // Readable base text and use of the available width on a very wide screen.
  await page.setViewportSize({ width: 2560, height: 1080 });
  await page.goto('/organizer/reports');
  await shell.getByRole('heading', { level: 1 }).first().waitFor();
  const desktop = await page.evaluate(() => {
    const content = document.querySelector('main');
    return { fontSize: Number.parseFloat(getComputedStyle(content).fontSize), width: content.getBoundingClientRect().width };
  });
  assert.ok(desktop.fontSize >= 15, 'Workspace text should have a legible base size');
  assert.ok(desktop.width >= 1200, 'The workspace should use the available width');

  // Language: a keyboard-operable combobox in the account menu, applied at once.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/organizer/settings');
  await page.getByRole('button', { name: /^Account menu/ }).click();
  const language = page.getByRole('combobox', { name: 'Language' });
  assert.notEqual(await language.evaluate((node) => node.tagName), 'SELECT');
  await language.press('Enter');
  await page.getByRole('option', { name: 'English', exact: true }).waitFor();
  await page.getByRole('option', { name: 'Tiếng Việt', exact: true }).click();
  await page.getByRole('heading', { name: 'Cài đặt tổ chức', exact: true }).waitFor();
  await page.getByRole('combobox', { name: 'Ngôn ngữ' }).press('Enter');
  await page.getByRole('option', { name: 'English', exact: true }).click();
  await page.getByRole('heading', { name: 'Organization settings', exact: true }).waitFor();

  // The organization switcher and the account controls never overlap while the top bar compresses.
  await page.goto('/organizer/events');
  const organization = page.getByRole('combobox', { name: 'Active organization' });
  const account = page.getByRole('button', { name: /^Account menu/ });
  for (const width of [1151, 1200, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    const [organizationBox, accountBox] = await Promise.all([organization.boundingBox(), account.boundingBox()]);
    assert.ok(organizationBox && accountBox && organizationBox.x + organizationBox.width <= accountBox.x,
      `Organization and account controls overlap at ${width}px`);
  }

  if (output) await mkdir(output, { recursive: true });
  for (const [name, route] of [
    ['reports', '/organizer/reports'], ['members', '/organizer/members'],
    ['events', '/organizer/events'], ['orders', '/organizer/orders'], ['settings', '/organizer/settings'],
  ]) {
    await page.goto(route);
    await shell.getByRole('heading', { level: 1 }).first().waitFor();
    for (const width of [2560, 834, 390]) {
      await page.setViewportSize({ width, height: 1000 });
      await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth, null, { timeout: 3000 })
        .catch(() => assert.fail(`${name} overflows at ${width}px`));
      await organization.waitFor();
      if (output) await page.screenshot({ path: `${output}/${name}-dark-${width}.png`, animations: 'disabled', fullPage: true });
    }
  }

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/organizer/settings');
  await page.getByRole('button', { name: 'Display preferences' }).click();
  await page.getByRole('radio', { name: 'Light' }).check();
  assert.equal(await shell.getAttribute('data-theme'), 'light');
  await page.goto('/organizer');
  assert.equal(await shell.getAttribute('data-theme'), 'light');
  console.log('Organizer theme, language, top bar spacing and responsive pages passed.');
} finally {
  await browser.close();
}
