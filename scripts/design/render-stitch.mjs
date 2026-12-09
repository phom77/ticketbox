#!/usr/bin/env node
// Renders each Stitch mockup (docs/design/stitch/<screen>/code.html for admin and
// docs/design/stitch/organizer/<screen>/code.html for organizer, docs/design/stitch/audience/<screen>/code.html
// for the buyer pages) at 1440px wide, full page, into docs/design/screens/<screen>.png (flat; organizer ids start
// with organizer_, buyer ids with audience_) and reports requests that failed (fonts, images, CDN scripts).
// Uses the Playwright install from scripts/e2e:
//   npm ci --prefix scripts/e2e && npx --prefix scripts/e2e playwright install chromium
//   node scripts/design/render-stitch.mjs [screen ...]
import { createRequire } from 'node:module';
import { readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(new URL('../e2e/package.json', import.meta.url));
const { chromium } = require('playwright');
const root = resolve(new URL('../..', import.meta.url).pathname);
const sources = [
  join(root, 'docs/design/stitch'),
  join(root, 'docs/design/stitch/organizer'),
  join(root, 'docs/design/stitch/audience'),
];
const target = join(root, 'docs/design/screens');
const wanted = process.argv.slice(2);
const screens = sources
  .flatMap((dir) =>
    readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && existsSync(join(dir, entry.name, 'code.html')))
      .map((entry) => ({ name: entry.name, html: join(dir, entry.name, 'code.html') })),
  )
  .map((screen) =>
    screen.html.includes('/stitch/audience/') ? { ...screen, name: 'audience_' + screen.name } : screen,
  )
  .filter(({ name }) => wanted.length === 0 || wanted.includes(name));

const browser = await chromium.launch();
const problems = {};
for (const { name: screen, html } of screens) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const failed = [];
  page.on('requestfailed', (request) =>
    failed.push(request.url() + ' (' + request.failure()?.errorText + ')'),
  );
  page.on('response', (response) => {
    if (response.status() >= 400) failed.push(response.url() + ' (HTTP ' + response.status() + ')');
  });
  await page.goto(pathToFileURL(html).href, {
    waitUntil: 'networkidle',
    timeout: 60000,
  });
  await page.evaluate(() => document.fonts.ready);
  const fonts = await page.evaluate(() =>
    ['Mulish', 'Radio Canada Big', 'Spline Sans Mono', 'Material Symbols Outlined'].map(
      (family) =>
        family + ': ' + (document.fonts.check('16px "' + family + '"') ? 'loaded' : 'missing'),
    ),
  );
  await page.screenshot({ path: join(target, screen + '.png'), fullPage: true });
  problems[screen] = { failed, fonts };
  await page.close();
}
await browser.close();
console.log(JSON.stringify(problems, null, 2));
