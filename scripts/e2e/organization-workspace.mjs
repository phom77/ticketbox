import { selectWorkspaceOption } from './select-workspace-option.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseURL = process.env.TICKETBOX_E2E_URL ?? 'http://localhost:18092';
const output = process.env.ORGANIZATION_UI_OUTPUT ?? '.artifacts/e2e/organization-workspace';
await mkdir(output, { recursive: true });

const suffix = randomUUID().slice(0, 8);
const firstName = `Buổi diễn A ${suffix}`;
const secondName = `Buổi diễn B ${suffix}`;
const browser = await chromium.launch({ headless: true });

async function session(email, viewport = { width: 1440, height: 900 }) {
  const context = await browser.newContext({ baseURL, locale: 'vi-VN', viewport });
  const origin = new URL(baseURL).origin;
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  const page = await context.newPage();
  const login = async () => {
    const response = await context.request.post('/api/auth/login', {
      data: { email: email.includes('@') ? email : `${email}@ticketbox.com`, password: 'password123' },
    });
    assert.equal(response.status(), 200);
    const { accessToken, user } = (await response.json()).data;
    await context.addCookies([{ name: 'ticketbox_auth_token', value: accessToken, url: baseURL }]);
    return { accessToken, user };
  };
  return { context, page, login, ...(email ? await login() : {}) };
}

function compose(...args) {
  return execFileSync('docker', ['compose', '-p', process.env.E2E_PROJECT ?? 'ticketbox-e2e-split',
    '-f', 'compose.yaml', ...args], { encoding: 'utf8' });
}

function claimLink(email) {
  const serviceToken = process.env.SPLIT_SERVICE_TOKEN ?? 'ticketbox-local-split-service-token-change-before-deploy';
  const result = JSON.parse(compose('exec', '-T', 'smtp', 'node', '-e', `
    fetch('http://identity:8080/internal/split/organization-links/claim', {
      method: 'POST', headers: { 'X-Service-Token': process.argv[1] }
    }).then(response => response.json()).then(result => process.stdout.write(JSON.stringify(result)))
  `, serviceToken));
  assert.equal(result.email, email);
  return '/partner/activate#token=' + result.token;
}

async function onboard(admin, name, email) {
  const partner = await session('');
  await admin.page.goto('/admin/organizations');
  await admin.page.getByRole('button', { name: 'Tạo liên kết đăng ký riêng' }).click();
  const link = admin.page.getByLabel('Liên kết đăng ký riêng');
  await link.waitFor();
  await partner.page.goto(await link.inputValue());
  await partner.page.getByLabel('Tổ chức', { exact: true }).fill(name);
  await partner.page.getByLabel('Người quản lý', { exact: true }).fill(name);
  await partner.page.getByLabel('Email công việc').fill(email);
  await partner.page.getByLabel('Sự kiện đầu tiên').fill('Một buổi diễn thử nghiệm');
  await partner.page.getByRole('button', { name: 'Gửi hồ sơ' }).click();
  await partner.page.getByText('Đã gửi hồ sơ đăng ký.').waitFor();

  await admin.page.reload();
  await admin.page.getByRole('tab', { name: 'Đơn đăng ký' }).click();
  await admin.page.getByRole('row').filter({ hasText: name }).getByRole('button', { name: 'Duyệt', exact: true }).click();
  await admin.page.getByRole('alertdialog').getByRole('button', { name: 'Duyệt', exact: true }).click();
  await admin.page.getByRole('row').filter({ hasText: name }).getByText('Đã duyệt').waitFor();
  await partner.page.goto(claimLink(email));
  await partner.page.getByLabel('Mật khẩu', { exact: true }).fill('password123');
  await partner.page.getByRole('button', { name: 'Kích hoạt tài khoản nhà tổ chức' }).click();
  await partner.page.getByText('Quyền nhà tổ chức đã được kích hoạt.').waitFor();
  await partner.context.close();
  return session(email);
}

async function fits(page, label) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, label);
}

try {
  const admin = await session('admin');
  const buyer = await session('audience', { width: 390, height: 900 });
  await buyer.page.goto('/organizer');
  await buyer.page.waitForURL((url) => url.pathname === '/');
  await buyer.page.goto('/partner/apply');
  await buyer.page.waitForURL((url) => url.pathname === '/');
  const unauthorized = await buyer.context.request.get('/api/organizations', {
    headers: { Authorization: `Bearer ${buyer.accessToken}` },
  });
  assert.equal(unauthorized.status(), 403);
  let organizer;
  const memberEmail = `partner-b-${suffix}@example.test`;
  compose('stop', 'notification');
  try {
    organizer = await onboard(admin, firstName, `partner-a-${suffix}@example.test`);
    const member = await onboard(admin, secondName, memberEmail);
    await organizer.page.goto('/organizer');
    await organizer.page.getByRole('heading', { name: firstName, exact: true }).waitFor();
    await organizer.page.goto('/organizer/members');
    await organizer.page.getByRole('button', { name: 'Mời thành viên', exact: true }).click();
    await organizer.page.getByLabel('Email công việc, mỗi dòng một địa chỉ').fill(memberEmail + '\ninvalid');
    await organizer.page.getByRole('checkbox', { name: 'Xem đơn hàng và doanh thu' }).first().check();
    await organizer.page.getByRole('button', { name: 'Tạo lời mời' }).click();
    const results = organizer.page.getByRole('dialog');
    await results.getByText('Email không hợp lệ', { exact: true }).waitFor();
    await results.getByText('Email đang chờ gửi', { exact: true }).waitFor();
    await organizer.page.screenshot({ path: `${output}/members-desktop.png`, animations: 'disabled' });

    await member.page.goto(claimLink(memberEmail));
    await member.page.getByRole('button', { name: 'Tham gia tổ chức' }).click();
    await member.page.getByText('Quyền nhà tổ chức đã được kích hoạt.').waitFor();
    await member.page.getByRole('link', { name: /Không gian nhà tổ chức/ }).click();
    const selection = member.page.getByLabel('Tổ chức đang làm việc');
    await selectWorkspaceOption(selection, { label: firstName });
    await member.page.getByRole('heading', { name: firstName, exact: true }).waitFor();
    const navigation = member.page.getByRole('navigation', { name: 'Điều hướng không gian làm việc' }).first();
    const eventsLink = navigation.getByRole('link', { name: 'Sự kiện', exact: true });
    assert.equal(await eventsLink.count(), 0);
    await navigation.getByRole('link', { name: 'Báo cáo', exact: true }).waitFor();
    await member.page.goto('/organizer/events');
    await member.page.getByText('Cần quyền quản lý sự kiện', { exact: true }).waitFor();
    for (const width of [1440, 834, 390]) {
      await member.page.setViewportSize({ width, height: 900 });
      await selectWorkspaceOption(selection, { label: secondName });
      await member.page.getByRole('heading', { name: secondName, exact: true }).waitFor();
      if (width <= 1150) await member.page.getByRole('button', { name: 'Mở điều hướng' }).click();
      await member.page.getByRole('navigation', { name: 'Điều hướng không gian làm việc' }).last().getByRole('link', { name: 'Sự kiện', exact: true }).waitFor();
      if (width <= 1150) await member.page.keyboard.press('Escape');
      await fits(member.page, `Organization workspace at ${width}px`);
      await member.page.screenshot({ path: `${output}/overview-${width}.png`, animations: 'disabled' });
      await selectWorkspaceOption(selection, { label: firstName });
      await member.page.getByRole('heading', { name: firstName, exact: true }).waitFor();
      if (width <= 1150) await member.page.getByRole('button', { name: 'Mở điều hướng' }).click();
      assert.equal(await member.page.getByRole('link', { name: 'Sự kiện', exact: true }).count(), 0);
      if (width <= 1150) await member.page.keyboard.press('Escape');
    }
  } finally {
    compose('start', 'notification');
  }
  // The legacy concert draft, publication and platform hold journey that followed was retired with organizer legacy
  // concert writes; native events are covered by performance-sales.py, organizer-wave1.mjs and organizer-final.mjs.

  console.log('Organization approval, invitation, grant guards and switching passed at 1440, 834 and 390 px.');
} finally {
  await browser.close();
}
