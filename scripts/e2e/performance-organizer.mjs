import { advanceApprovedPerformanceReview, submitPerformanceReview, submitReviewFromPage } from './performance-review-fixture.mjs';
import { selectWorkspaceOption } from './select-workspace-option.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const baseURL = process.env.TICKETBOX_E2E_URL ?? 'http://localhost:18105';
assert.ok(['localhost', '127.0.0.1'].includes(new URL(baseURL).hostname), 'Use an isolated loopback deployment');
const browser = await chromium.launch();
const context = await browser.newContext({ baseURL, locale: 'en-US', reducedMotion: 'reduce', timezoneId: 'America/Los_Angeles', viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
page.setDefaultTimeout(15_000);
const suffix = randomUUID().slice(0, 8);
const organizationName = 'Layout rehearsal ' + suffix;
const title = 'Arena sessions ' + suffix;
const localTime = (hours) => new Date(Date.now() + (hours + 7) * 3_600_000).toISOString().slice(0, 16);
const organizerApi = '/api/organizer/manage/v2';
const screenshotDirectory = process.env.E2E_REPORT_DIRECTORY;
const progress = page.getByRole('list', { name: 'Concert preparation steps' });

async function inspectViewport(stage) {
  for (const width of [1440, 834, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForFunction(() => document.documentElement.scrollWidth <= window.innerWidth, null, { timeout: 3000 })
      .catch(() => assert.fail(`${stage} overflows at ${width}px`));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    if (screenshotDirectory) await page.screenshot({ path: `${screenshotDirectory}/${stage}-${width}.png`, fullPage: true, animations: 'disabled' });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

// The schedule uses a date field (MM/DD/YYYY) and a time combobox; values here are 'YYYY-MM-DDTHH:mm' in venue time.
async function setDateTime(label, value) {
  if (!value) {
    await page.getByLabel(label + ', date', { exact: true }).fill('');
    return;
  }
  const [date, time] = value.split('T');
  const [year, month, day] = date.split('-');
  const [hours, minutes] = time.split(':').map(Number);
  await page.getByLabel(label + ', date', { exact: true }).fill(`${month}/${day}/${year}`);
  const field = page.getByLabel(label + ', time', { exact: true });
  await field.click();
  await field.fill(`${((hours + 11) % 12) + 1}:${String(minutes).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`);
  await field.press('Tab');
}

async function readDateTime(label) {
  const [month, day, year] = (await page.getByLabel(label + ', date', { exact: true }).inputValue()).split('/');
  const [clock, suffix] = (await page.getByLabel(label + ', time', { exact: true }).inputValue()).split(' ');
  const [hours, minutes] = clock.split(':').map(Number);
  const hour = (hours % 12) + (suffix === 'PM' ? 12 : 0);
  return `${year}-${month}-${day}T${String(hour).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

async function fillSchedule(start, end, { doors = '', saleOpen = localTime(1), saleClose = localTime(24) } = {}) {
  await setDateTime('Show starts', start);
  await setDateTime('Show ends', end);
  await setDateTime('Doors open (optional)', doors);
  await setDateTime('Sale opens at', saleOpen);
  await setDateTime('Sale closes at', saleClose);
}


async function login(role) {
  const response = await context.request.post('/api/auth/login', {
    data: { email: role + '@ticketbox.com', password: 'password123' },
  });
  assert.equal(response.status(), 200);
  return (await response.json()).data;
}

const editor = page.getByRole('region', { name: 'Venue layout' });
const canvas = editor.locator('svg[data-layout-canvas]');

async function screenPoint(x, y) {
  return canvas.evaluate((svg, { x, y }) => {
    const point = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM());
    return { x: point.x, y: point.y };
  }, { x, y });
}

async function drag(x, y, nextX, nextY) {
  await canvas.scrollIntoViewIfNeeded();
  const from = await screenPoint(x, y);
  const to = await screenPoint(nextX, nextY);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 6 });
  await page.mouse.up();
}

async function rename(label) {
  await editor.getByLabel('Display name').fill(label);
  await editor.getByRole('button', { name: 'Rename', exact: true }).click();
}

async function draw(kind, label, from, to) {
  await editor.getByRole('button', { name: kind, exact: true }).click();
  await editor.getByRole('button', { name: 'Rectangle', exact: true }).click();
  await drag(...from, ...to);
  await rename(label);
}

try {
  const admin = await login('admin');
  const organizer = await login('organizer');
  const created = await context.request.post('/api/admin/organizations', {
    headers: { Authorization: 'Bearer ' + admin.accessToken },
    data: { name: organizationName, initialManagerId: organizer.user.id },
  });
  assert.equal(created.status(), 201);
  const organization = (await created.json()).data.id;
  await context.addCookies([{ name: 'ticketbox_auth_token', value: organizer.accessToken, url: baseURL }]);
  await page.addInitScript(({ user, organization }) => {
    sessionStorage.setItem('ticketbox.organization.' + user, organization);
  }, { user: organizer.user.id, organization });

  await page.goto('/organizer');
  await page.locator('main').getByRole('link', { name: 'Create concert' }).first().click();
  if (screenshotDirectory) await mkdir(screenshotDirectory, { recursive: true });
  await page.getByLabel('Title', { exact: true }).fill(title);
  // A category and main genre are required before a performance can be submitted for release.
  await page.getByRole('radio', { name: 'Concerts', exact: true }).check();
  await page.getByRole('combobox', { name: 'Main genre' }).click();
  await page.getByRole('option', { name: 'V-Pop', exact: true }).click();
  await inspectViewport('concert-information');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('heading', { name: title }).waitFor();
  await page.reload();
  await page.getByRole('button', { name: 'Add venue', exact: true }).click();
  await page.getByLabel('Venue name').fill('Landmark Arena');
  await page.getByLabel('Address', { exact: true }).fill('Arena Lane');
  await page.getByLabel('Space name').fill('Main hall');
  await page.getByRole('button', { name: 'Save venue' }).click();
  const venuePicker = page.getByRole('combobox', { name: 'Venue / space' });
  await venuePicker.getByText('Landmark Arena · Main hall').waitFor();

  const showStart = localTime(48);
  const showEnd = localTime(52);
  await fillSchedule(showStart, localTime(46), { doors: localTime(47) });
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByText('End time must be after the start time.', { exact: true }).waitFor();
  assert.equal(await page.locator('input[name="endsAt"]').getAttribute('aria-invalid'), 'true');
  await setDateTime('Show ends', showEnd);
  await inspectViewport('schedule');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('heading', { name: 'Tickets and map', exact: true }).waitFor();

  const event = new URL(page.url()).pathname.split('/').at(-1);
  const auth = { Authorization: 'Bearer ' + organizer.accessToken, 'X-Organization-Id': organization };
  async function readEvent() {
    const response = await context.request.get(organizerApi + '/events/' + event, { headers: auth });
    assert.equal(response.status(), 200, await response.text());
    return (await response.json()).data;
  }

  await page.getByRole('link', { name: 'Your events' }).click();
  await page.getByRole('link', { name: new RegExp(title) }).click();
  await progress.getByRole('button', { name: 'Event information' }).click();
  assert.equal(await page.getByLabel('Title', { exact: true }).inputValue(), title);
  await page.getByLabel('Description (optional)').fill('Two shows with different seating options.');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  assert.equal(await readDateTime('Show ends'), showEnd);
  const savedPerformance = (await readEvent()).performances[0];
  const concurrentEdit = await context.request.put(organizerApi + '/performances/' + savedPerformance.id + '/schedule', {
    headers: auth,
    data: { ...savedPerformance, expectedDraftVersion: savedPerformance.draftVersion, maxPerAccount: 5 },
  });
  assert.equal(concurrentEdit.status(), 200, await concurrentEdit.text());
  await page.getByLabel('Ticket limit per account').fill('6');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('button', { name: 'Reload saved draft' }).click();
  await page.waitForFunction(() => document.querySelector('input[name="maxPerAccount"]')?.value === '5');
  await page.getByLabel('Ticket limit per account').fill('6');
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('radio', { name: 'Zones and reserved seats' }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await page.getByRole('button', { name: 'Add seating map' }).click();
  await page.getByRole('heading', { name: 'Seating map', level: 1 }).waitFor();
  assert.ok(await progress.isHidden());
  assert.equal(await editor.getByLabel(/X coordinate|Y coordinate/).count(), 0);
  await editor.getByRole('button', { name: 'Standing zone', exact: true }).click();
  await editor.getByRole('button', { name: 'Freeform outline', exact: true }).click();
  await canvas.scrollIntoViewIfNeeded();
  for (const [x, y] of [[25, 65], [230, 65], [245, 285], [160, 310], [25, 285]]) {
    const point = await screenPoint(x, y);
    await page.mouse.click(point.x, point.y);
  }
  await editor.getByRole('button', { name: 'Finish outline', exact: true }).click();
  await rename('Floor');
  await draw('Seated section', 'Balcony', [300, 65], [490, 310]);
  await editor.getByLabel('Number of rows').fill('2');
  await editor.getByLabel('Seats per row').fill('4');
  await editor.getByLabel('Leave a center aisle').check();
  await inspectViewport('seat-generation');
  await editor.getByRole('button', { name: 'Generate 8 seats' }).click();
  await page.getByRole('button', { name: 'Back to ticket setup' }).click();
  await progress.waitFor();
  await page.getByRole('button', { name: 'Open seating map', exact: true }).click();
  const originalId = await editor.getByRole('combobox', { name: 'Map objects' }).getAttribute('data-value');
  const group = canvas.locator(`[data-map-section="${originalId}"]`);
  const originalSeats = await group.locator('[data-map-seat]').evaluateAll((nodes) => nodes.map(
    (seat) => seat.getAttribute('data-map-seat'),
  ));
  assert.equal(originalSeats.length, 8);
  await drag(310, 76, 325, 90);
  const rightCorner = await canvas.locator('[data-map-handle="resize"] .performance-map-canvas-grip').evaluate((grip) => [
    Number(grip.getAttribute('cx')), Number(grip.getAttribute('cy')),
  ]);
  await drag(...rightCorner, rightCorner[0] + 22, rightCorner[1] + 18);
  assert.deepEqual(await group.locator('[data-map-seat]').evaluateAll((nodes) => nodes.map(
    (seat) => seat.getAttribute('data-map-seat'),
  )), originalSeats);
  await editor.getByRole('button', { name: 'Duplicate', exact: true }).click();
  assert.equal(await canvas.locator('[data-map-section]').count(), 3);
  await editor.getByRole('button', { name: 'Undo', exact: true }).click();
  assert.equal(await canvas.locator('[data-map-section]').count(), 2);
  await editor.getByRole('button', { name: 'Redo', exact: true }).click();
  assert.equal(await canvas.locator('[data-map-section]').count(), 3);
  await editor.getByRole('button', { name: 'Undo', exact: true }).click();

  await editor.getByRole('button', { name: 'Stage', exact: true }).click();
  await editor.getByRole('button', { name: 'Add in available space' }).press('Enter');
  assert.equal(await canvas.locator('[data-map-shape]').count(), 1);
  await editor.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await editor.getByRole('button', { name: 'Fit map', exact: true }).click();
  await selectWorkspaceOption(editor.getByLabel('Map objects'), { value: originalId });
  await inspectViewport('layout-editor');

  await editor.getByText('Import or reuse a map', { exact: true }).click();
  const csv = editor.getByLabel('Import seats from CSV');
  const help = await editor.getByText(/Section codes include/).innerText();
  const code = /include (.+)\./.exec(help)?.[1];
  assert.ok(code);
  await csv.setInputFiles({ name: 'invalid.csv', mimeType: 'text/csv', buffer: Buffer.from(`section,row,seat,x,y
${code},Z,1,,125`) });
  await editor.getByRole('alert').filter({ hasText: 'line 2' }).waitFor();
  await csv.setInputFiles({ name: 'balcony.csv', mimeType: 'text/csv', buffer: Buffer.from(`section,row,seat,x,y
${code},Z,1,350,125
${code},Z,2,365,125`) });
  await editor.getByRole('status').filter({ hasText: 'Imported 2 seats' }).waitFor();
  await editor.getByRole('button', { name: 'Save layout' }).click();
  await editor.getByRole('status').filter({ hasText: 'Saved.' }).waitFor();
  const layoutPath = organizerApi + '/performances/' + savedPerformance.id + '/layout';
  const persistedResponse = await context.request.get(layoutPath, { headers: auth });
  assert.ok(persistedResponse.ok());
  const persisted = (await persistedResponse.json()).data.layout;
  const balcony = persisted.sections.find(section => section.id === originalId);
  assert.deepEqual(balcony.rows[0].seats.map(seat => seat.id), originalSeats.slice(0, 4));
  // The canvas snaps to its grid, so allow a few units of drift from the dragged position.
  assert.ok(Math.abs(balcony.points[0].x - 315) < 12 && Math.abs(balcony.points[0].y - 79) < 12);
  assert.ok(Math.abs(balcony.points[2].x - 527) < 12 && Math.abs(balcony.points[2].y - 342) < 12);
  assert.equal(balcony.rows.length, 3);
  await editor.getByText('Import or reuse a map', { exact: true }).click();
  await editor.getByLabel('Template name', { exact: true }).fill('Arena with standing floor');
  await editor.getByRole('button', { name: 'Save as a venue template' }).click();
  await editor.getByRole('status').filter({ hasText: 'Saved to venue templates.' }).waitFor();
  await page.getByRole('button', { name: 'Continue to tickets' }).click();

  const sale = page.getByRole('region', { name: 'Sale configuration' });
  await sale.getByRole('button', { name: 'Add standing area', exact: true }).click();
  const standingForm = sale.getByRole('form', { name: 'Add general admission ticket' });
  await selectWorkspaceOption(standingForm.getByLabel('Sections'), { label: 'Floor' });
  await standingForm.getByLabel('Ticket type name').fill('Standing');
  await standingForm.getByLabel('Capacity', { exact: true }).fill('120');
  await standingForm.getByLabel('Price in VND').fill('150000');
  await standingForm.getByRole('button', { name: 'Add general admission ticket' }).click();
  await sale.getByRole('button', { name: 'Add ticket type to Floor' }).waitFor();
  await sale.getByRole('button', { name: /^Standing/ }).click();
  const standingTicket = sale.getByRole('group', { name: 'Standing' });
  await standingTicket.getByText('Advanced', { exact: true }).click();
  await standingTicket.getByLabel('Use its own sale window').check();
  await selectWorkspaceOption(standingTicket.getByLabel('When is it on sale?'), { label: 'Custom' });
  const offerOpens = standingTicket.getByRole('group', { name: 'Sale opens at' });
  const [openDate, openTime] = localTime(-12).split('T');
  const [openYear, openMonth, openDay] = openDate.split('-');
  const [openHours, openMinutes] = openTime.split(':').map(Number);
  await offerOpens.getByRole('textbox', { name: 'Sale opens at, date' }).fill(`${openMonth}/${openDay}/${openYear}`);
  const offerTime = offerOpens.getByRole('combobox', { name: 'Sale opens at, time' });
  await offerTime.fill(`${((openHours + 11) % 12) + 1}:${String(openMinutes).padStart(2, '0')} ${openHours < 12 ? 'AM' : 'PM'}`);
  await offerTime.press('Tab');
  // The picker keeps a ticket's own window inside the performance sale window and says so.
  await standingTicket.getByText('Choose a date inside the allowed range.').first().waitFor();
  await selectWorkspaceOption(standingTicket.getByLabel('When is it on sale?'), {
    label: 'Whole sale period',
  });
  await offerOpens.waitFor({ state: 'detached' });

  await sale.getByRole('button', { name: 'Add seated ticket type', exact: true }).click();
  const seatedForm = sale.getByRole('form', { name: 'Add seated ticket type' });
  await selectWorkspaceOption(seatedForm.getByLabel('Seating section'), { label: /^Balcony/ });
  await seatedForm.getByLabel('Ticket type name').fill('Reserved');
  await seatedForm.getByLabel('Price in VND').fill('100000');
  await seatedForm.getByRole('button', { name: 'Add seated ticket type' }).click();
  await sale.getByRole('status').filter({ hasText: 'Added Reserved' }).getByRole('button', { name: 'Assign seats' }).click();
  const assignment = sale.getByRole('region', { name: 'Seat assignment' });
  await assignment.getByText('Assigning seats to Reserved').waitFor();
  await assignment.getByRole('button', { name: 'Assign remaining seats in section' }).click();
  assert.equal(await page.getByRole('button', { name: 'Submit for review' }).count(), 0);
  await sale.getByRole('button', { name: 'Save and review' }).click();
  const review = page.getByRole('region', { name: 'Review performance' });
  await review.getByText('Standing', { exact: true }).waitFor();
  await review.getByText('Reserved', { exact: true }).waitFor();
  await inspectViewport('review-hybrid');
  await submitPerformanceReview(review, context.request, admin.accessToken, { openSale: true });
  const publication = page.getByRole('region', { name: 'Publication status' });
  await publication.getByText('Synchronized', { exact: true }).nth(1).waitFor();
  await progress.getByRole('button', { name: /Tickets and map/ }).click();
  assert.equal(await sale.getByRole('button', { name: 'Publish sale revision' }).count(), 0);

  const hybrid = (await readEvent()).performances[0];
  assert.equal(hybrid.saleVersion, 2);
  assert.equal(hybrid.maxPerAccount, 6);
  assert.equal(new Date(hybrid.startsAt).toISOString(), new Date(showStart + '+07:00').toISOString());

  await page.getByRole('button', { name: 'Add performance', exact: true }).click();
  await selectWorkspaceOption(page.getByLabel('Venue / space'), { label: 'Landmark Arena · Main hall' });
  await fillSchedule(localTime(72), localTime(76));
  await page.getByRole('button', { name: 'Save and continue' }).click();
  await page.getByRole('radio', { name: /^General admission/ }).click();
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await sale.getByRole('button', { name: 'Add general admission', exact: true }).click();
  const generalAdmission = sale.getByRole('form', { name: 'Add general admission ticket' });
  await generalAdmission.getByLabel('Ticket type name').fill('General Admission');
  await generalAdmission.getByLabel('Capacity', { exact: true }).fill('150');
  await generalAdmission.getByLabel('Price in VND').fill('250000');
  await generalAdmission.getByRole('button', { name: 'Add general admission ticket' }).click();
  await sale.getByRole('button', { name: 'Save and review' }).click();
  await review.getByText('General admission without a map', { exact: true }).waitFor();
  await inspectViewport('review-ga');
  const submission = await submitReviewFromPage(review);
  const adminWorkspace = await browser.newContext({ baseURL, locale: 'en-US', viewport: { width: 1440, height: 900 } });
  await adminWorkspace.addCookies([{ name: 'ticketbox_auth_token', value: admin.accessToken, url: baseURL }]);
  const reviewer = await adminWorkspace.newPage();
  reviewer.setDefaultTimeout(15_000);
  const reviewPath = `/admin/event-review?performanceId=${submission.review.performanceId}&state=SUBMITTED`;
  await reviewer.goto(reviewPath);
  const reason = 'Set the account limit to three for the second show.';
  await reviewer.getByLabel('Reason', { exact: true }).fill(reason);
  const requestChanges = reviewer.waitForResponse(response =>
    response.url().endsWith('/performance-reviews/' + submission.review.performanceId) && response.request().method() === 'POST');
  await reviewer.getByRole('button', { name: 'Request changes', exact: true }).click();
  const changed = await requestChanges;
  assert.equal(changed.status(), 200, await changed.text());

  await page.goto('/organizer/events?status=CHANGES_REQUESTED');
  await page.getByText(reason, { exact: true }).waitFor();
  await page.locator('main').getByRole('link', { name: new RegExp(title) }).first().click();
  assert.equal(new URL(page.url()).searchParams.get('show'), submission.review.performanceId);
  await review.getByText(reason, { exact: true }).waitFor();
  await progress.getByRole('button', { name: /Schedule and venue/ }).click();
  await page.getByLabel('Ticket limit per account').fill('3');
  await page.getByRole('button', { name: 'Save and continue', exact: true }).click();
  await sale.getByRole('button', { name: 'Save and review', exact: true }).click();
  const resubmitted = await submitReviewFromPage(review);
  assert.notEqual(resubmitted.review.id, submission.review.id);

  await reviewer.goto(reviewPath);
  const approve = reviewer.waitForResponse(response =>
    response.url().endsWith('/performance-reviews/' + submission.review.performanceId) && response.request().method() === 'POST');
  await reviewer.getByRole('button', { name: 'Approve', exact: true }).click();
  const approved = await approve;
  assert.equal(approved.status(), 200, await approved.text());
  advanceApprovedPerformanceReview(resubmitted.review, { openSale: true });
  await publication.getByText('Synchronized', { exact: true }).nth(1).waitFor();
  const ga = (await readEvent()).performances.find(entry => entry.id !== hybrid.id);
  assert.equal(ga.layoutVersion, null);
  assert.equal(ga.maxPerAccount, 3);
  const availability = await context.request.get('/api/v2/performances/' + ga.id + '/availability');
  assert.equal(availability.status(), 200, await availability.text());
  const inventory = (await availability.json()).data.groups[0];
  assert.equal(inventory.available, 150);
  assert.equal(inventory.offers[0].price, 250000);
  for (const [view, scope] of [[reviewer, 'admin'], [page, 'organizer']]) {
    await view.goto(`/${scope}/events/${event}?show=${ga.id}`);
    await view.getByRole('link', { name: 'View report', exact: true }).first().click();
    // Organizers land on the operational report filtered to this show; Admin opens its Reports page with the same filter.
    if (scope === 'admin') await view.locator('main').getByRole('heading', { level: 1 }).first().waitFor();
    else await view.getByRole('table', { name: 'Performances in this period' }).waitFor();
    assert.equal(new URL(view.url()).searchParams.get('performanceId'), ga.id);
    // The Admin Reports page has no back link; its browser Back returns to the concert.
    if (scope === 'admin') await view.goBack();
    else await view.getByRole('link', { name: 'Back to concert', exact: true }).click();
    assert.equal(new URL(view.url()).searchParams.get('show'), ga.id);
  }
  console.log('Organizer resumed a two-show concert, corrected the second submission, and both roles opened its report.');
} finally {
  await browser.close();
}
