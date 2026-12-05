#!/usr/bin/env node
// Screenshots workspace routes for comparison with docs/design/screens/. Runs against a Vite dev server
// whose API base is the same origin, signs in as a mock platform admin and answers /api/** with
// small fixtures, so no backend is needed. Pages that need real data should use the Compose stack.
//
//   VITE_API_BASE_URL=http://localhost:5190 npm --prefix frontend run dev -- --port 5190 --strictPort
//   node scripts/design/screenshot.mjs [--base=http://localhost:5190] [--out=.artifacts/design]
//        [--themes=light,dark] [--nav=top,sidebar] [--width=1440] [--full=false] /admin/design-system ...
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(new URL("../e2e/package.json", import.meta.url));
const { chromium } = require("playwright");
const args = process.argv.slice(2);
const option = (name, fallback) =>
  args.find((arg) => arg.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const base = option("base", "http://localhost:5190");
const out = option("out", ".artifacts/design");
const themes = option("themes", "light").split(",");
const navs = option("nav", "top").split(",");
const width = Number(option("width", "1440"));
const height = Number(option("height", "900"));
const fullPage = option("full", "true") !== "false";
// --fixtures=path.mjs: a module exporting fixture(url) that returns a JSON body for /api requests it knows
// (undefined falls back to the generic fixtures below). Keep page fixtures in scripts/design/fixtures/.
const fixtureModule = option("fixtures", "");
const pageFixtures = fixtureModule
  ? await import(pathToFileURL(resolve(fixtureModule)).href)
  : { fixture: () => undefined };
// --click=<selector without "="> (several separated by |||, clicked in order): click it after load, for open popovers and menus (for example --click=".tb-segmented > button:last-child").
const clickSelector = option("click", "");
// --role=ORGANIZER: sign in as a mock organizer instead of the mock platform admin.
const role = option("role", "ADMIN");
const routes = args.filter((arg) => !arg.startsWith("--"));
if (!routes.length) routes.push("/admin/design-system");
mkdirSync(out, { recursive: true });

const encode = (value) =>
  Buffer.from(JSON.stringify(value)).toString("base64url");
const admin = {
  id: "admin-1",
  email: "admin@example.test",
  fullName: role === "ADMIN" ? "Minh Tran" : "Lan Pham",
  role,
};
const token = [
  encode({ alg: "none", typ: "JWT" }),
  encode({
    sub: admin.id,
    email: admin.email,
    fullName: admin.fullName,
    role: admin.role,
    exp: 4102444800,
  }),
  "mock",
].join(".");
const now = new Date().toISOString();

function fixture(url) {
  const custom = pageFixtures.fixture(url);
  if (custom !== undefined) return custom;
  if (url.pathname === "/api/auth/me") return admin;
  if (url.pathname.includes("disruption"))
    return [{ request: { requestedAt: now } }];
  // Paged lists: a few waiting items so navigation counts render.
  return {
    content: [{ submittedAt: now, createdAt: now, updatedAt: now }],
    totalElements: 3,
    totalPages: 1,
    number: 0,
    size: 20,
  };
}

const browser = await chromium.launch();
const shots = [];
for (const theme of themes) {
  for (const nav of navs) {
    const context = await browser.newContext({
      viewport: { width, height },
    });
    await context.addCookies([
      { name: "ticketbox_auth_token", value: token, url: base },
    ]);
    await context.addInitScript(
      ([themeValue, navValue]) => {
        localStorage.setItem("ticketbox.workspace.theme", themeValue);
        localStorage.setItem("ticketbox.workspace.navLayout", navValue);
        localStorage.setItem("ticketbox.language", "en");
      },
      [theme, nav],
    );
    await context.route(
      (url) => url.pathname.startsWith("/api/"),
      (route) => {
        const url = new URL(route.request().url());
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(fixture(url)),
        });
      },
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    for (const route of routes) {
      await page.goto(base + route, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      if (clickSelector) {
        for (const selector of clickSelector.split("|||")) {
          await page.click(selector.trim());
          await page.waitForTimeout(400);
        }
      }
      const name = `${route.replace(/^\//, "").replace(/[/?=&]+/g, "_") || "root"}-${theme}-${nav}-${width}${clickSelector ? "-open" : ""}.png`;
      const path = join(out, name);
      await page.screenshot({ path, fullPage });
      shots.push({ path, errors: [...errors] });
      errors.length = 0;
    }
    await context.close();
  }
}
await browser.close();
console.log(JSON.stringify(shots, null, 2));
