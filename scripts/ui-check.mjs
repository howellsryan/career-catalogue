// Browser check for the built site. Serves _site under /career-catalogue and
// visits each page in Chromium at desktop and phone sizes, light and dark, and
// at 320px wide in light.
//
//   bundle exec jekyll build
//   npm install --no-save --no-package-lock axe-core@4   # once; Playwright must be installed too
//   node scripts/ui-check.mjs [--pages /,/products/] [--shots <directory>]
//
// Fails on: page errors, console errors, failed local requests, horizontal
// overflow, small tap targets on phones, and serious or critical axe findings.
// The Daily Fact API and any other external request except fonts is stubbed.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const { values: options } = parseArgs({ options: { pages: { type: "string" }, shots: { type: "string" } } });
const root = fileURLToPath(new URL("../_site", import.meta.url));
const base = "/career-catalogue";
const pages = options.pages?.split(",") ?? [
  "/", "/products/", "/practice/", "/tags/", "/about/", "/daily-fact/", "/ai-trading/",
  "/squad-based-agentic-workflow/", "/fuzzy-search-with-levenshtein/", "/radical-candour/", "/live-in-the-present/", "/definition-of-done/", "/pocketrpg-deepdive/", "/benchmarking-jev/",
  "/practice/retro/", "/practice/forecast/", "/practice/health/", "/practice/one-to-ones/", "/practice/room/",
  "/practice/work-brief/", "/practice/fuzzy-search/", "/practice/experiment/", "/practice/demo/",
];
const viewports = [
  { name: "desktop", width: 1280, height: 900 },
  { name: "phone", width: 390, height: 844, hasTouch: true, isMobile: true },
  { name: "narrow", width: 320, height: 640, hasTouch: true, isMobile: true, themes: ["light"] },
];
const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".webp": "image/webp", ".xml": "application/xml" };

const fact = {
  schema_version: 1, id: "2026-01-02", fact_date: "2026-01-02", title: "Honey found in ancient tombs is still edible", fact: "Sealed honey resists spoiling because it holds little water and is naturally acidic.",
  explanation: "Microbes need water to grow. Honey draws it out of them.", category: "nature",
};

const session = {
  day: "2026-01-07", cash: 8000000, total: 10050000, model: "gpt-6.1-terra",
  benchmark: 10020000, fees: 12000, drawdown: -0.013,
  analysis: [{ symbol: "HSBA.L", week: 0.2, month: 1, quarter: 3, volume: 0.7, dailyVolatility: 1, fromHigh: -1 }],
  positions: { "HSBA.L": { shares: 20, price: 102500 } },
  trades: [{ side: "buy", symbol: "HSBA.L", shares: 20, price: 100000, value: 2000000 }],
  orders: [], cancelled: [], adjustments: [], reason: "The recent gains came on low volume. Hold and watch for a reversal.",
  sources: [{ title: "HSBC price history", url: "https://uk.finance.yahoo.com/quote/HSBA.L/history/" }]
};
const portfolio = {
  initial: 10000000, companies: { "HSBA.L": "HSBC" }, before: "2026-01-06",
  days: [session, { ...session, day: "2026-01-06", total: 10000000, cash: 10000000, trades: [] }]
};

const server = createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
  if (!path.startsWith(base)) return response.writeHead(404).end();
  let file = join(root, normalize(path.slice(base.length)));
  try {
    if (statSync(file).isDirectory()) file = join(file, "index.html");
    response.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
if (options.shots) mkdirSync(options.shots, { recursive: true });

function inspect(isPhone) {
  const problems = [];
  const overflow = document.documentElement.scrollWidth - window.innerWidth;
  if (overflow > 0) problems.push(`page scrolls sideways by ${overflow}px`);
  if (isPhone) {
    for (const control of document.querySelectorAll("button, select, summary, nav a, input:not([type=radio]):not([type=checkbox])")) {
      if (!control.checkVisibility({ visibilityProperty: true }) || control.closest(".visually-hidden, .site-footer")) continue;
      const box = control.getBoundingClientRect();
      if (box.height < 36) problems.push(`tap target ${Math.round(box.width)}x${Math.round(box.height)}: ${control.outerHTML.slice(0, 90)}`);
    }
  }
  return problems;
}

async function check(browser, { path, viewport, theme }) {
  const { name, ...size } = viewport;
  const { width, height, ...device } = size;
  const context = await browser.newContext({ viewport: { width, height }, ...device, colorScheme: theme, reducedMotion: "reduce" });
  const page = await context.newPage();
  const problems = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("console", (message) => { if (message.type() === "error") problems.push(`console: ${message.text()}`); });
  page.on("response", (response) => {
    if (response.url().startsWith(origin) && response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
  });
  await page.route((url) => url.origin !== origin && !/^fonts\./.test(url.hostname), (route) => route.fulfill({
    json: route.request().url().endsWith("/portfolio") ? portfolio : route.request().url().endsWith("/facts") ? { schema_version: 1, facts: [fact], next_before: null } : fact,
    headers: { "access-control-allow-origin": "*" },
  }));
  await page.goto(`${origin}${base}${path}`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  problems.push(...await page.evaluate(inspect, name !== "desktop"));
  await page.evaluate(axeSource);
  const { violations } = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] }));
  for (const violation of violations.filter(({ impact }) => ["serious", "critical"].includes(impact))) {
    problems.push(`axe ${violation.id}: ${violation.nodes.slice(0, 3).map(({ target, any }) => `${target.join(" ")} ${any[0]?.message ?? ""}`).join(" | ")}`);
  }
  if (options.shots) {
    const slug = path.replaceAll("/", "-").replace(/^-|-$/g, "") || "home";
    await page.evaluate(() => document.querySelectorAll("img[loading=lazy]").forEach((image) => { image.loading = "eager"; }));
    await page.waitForFunction(() => [...document.images].every((image) => image.complete));
    await page.screenshot({ path: join(options.shots, `${slug}-${name}-${theme}.png`), fullPage: true });
  }
  await context.close();
  return problems;
}

// Behaviour that only exists once the scripts run. Each returns what went wrong.
const interactions = {
  async "trading ledger"(page) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 850 });
      let response = {};
      await page.route("**/v1/portfolio*", route => route.fulfill({
        json: response, headers: { "access-control-allow-origin": "*" }
      }));
      await page.goto(origin + base + "/ai-trading/");
      await page.locator("#trading-retry").waitFor();
      response = { ...portfolio, days: [], before: null };
      await page.locator("#trading-retry").click();
      await page.locator("#portfolio").waitFor();
      assert.equal(await page.locator("#total").innerText(), "£1,000.00");
      response = portfolio;
      await page.reload();
      await page.locator("#older").waitFor();
      assert.equal(await page.locator("#profit").innerText(), "+£5.00 (0.50%)");
      assert.equal(await page.locator("#difference").innerText(), "+£3.00");
      await page.locator("#market-analysis summary").press("Enter");
      assert.match(await page.locator("#signals").innerText(), /Volume 0.7×/);
      const first = page.locator("#ledger summary").first();
      assert.match(await first.innerText(), /HSBA.L at £10.00/);
      await first.press("Enter");
      await page.locator("#ledger details details summary").first().press("Enter");
      await page.locator("#ledger a").first().waitFor();
      response = { ...portfolio, days: [{ ...session, day: "2026-01-05" }], before: null };
      await page.locator("#older").click();
      await page.locator("#older").waitFor({ state: "hidden" });
      assert.equal(await page.locator("#ledger > details > summary").count(), 3);
      await page.unroute("**/v1/portfolio*");
    }
  },
  async "home filters"(page) {
    await page.goto(`${origin}${base}/`);
    const visible = () => page.locator("#post-list > .entry:visible").count();
    const total = await page.locator("#post-list > .entry").count();
    assert.equal(await visible(), 8, "starts with eight posts");
    await page.getByRole("radio", { name: "Applied AI" }).check();
    const onShelf = await page.locator(".book:not(.is-out)").count();
    assert.ok(onShelf > 0 && onShelf < total, "subject narrows the shelf");
    assert.equal(await visible(), onShelf, "shelf and index agree");
    await page.getByRole("searchbox").fill("zzzz");
    await page.getByRole("button", { name: "Clear search and subject" }).click();
    await page.getByRole("button", { name: /Show all/ }).click();
    assert.equal(await visible(), total, "show all reveals everything");
    await page.goto(`${origin}${base}/?fuzzy+levenshtein`);
    assert.equal(await visible(), 1, "old search links still work");
  },
  async "shelf keyboard"(page) {
    await page.goto(`${origin}${base}/`);
    const spines = page.locator(".book__spine");
    assert.equal(await page.locator('.book__spine[tabindex="0"]').count(), 1, "one tab stop");
    await spines.first().focus();
    await page.keyboard.press("ArrowRight");
    assert.ok(await spines.nth(1).evaluate((spine) => spine === document.activeElement), "arrow key moves along the shelf");
  },
  async "phone menu"(page) {
    await page.setViewportSize({ width: 860, height: 844 });
    await page.goto(`${origin}${base}/`);
    const toggle = await page.locator("#theme-toggle").boundingBox();
    assert.ok(toggle.x + toggle.width <= 860, "desktop navigation fits at the breakpoint");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${origin}${base}/`);
    const nav = page.getByRole("navigation", { name: "Primary" });
    assert.equal(await nav.isVisible(), false, "menu starts closed");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    assert.ok(await nav.isVisible(), "menu opens");
    if (options.shots) await page.screenshot({ path: join(options.shots, "menu-phone.png") });
    await page.keyboard.press("Escape");
    assert.equal(await nav.isVisible(), false, "Escape closes the menu");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    await nav.getByRole("link", { name: "Products" }).click();
    await page.waitForURL("**/products/");
  },
  async "theme toggle"(page) {
    await page.goto(`${origin}${base}/`);
    await page.getByRole("button", { name: "Dark theme" }).click();
    await page.reload();
    assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "dark", "theme survives a reload");
  },
};

const jobs = pages.flatMap((path) => viewports.flatMap(({ themes = ["light", "dark"], ...viewport }) => themes.map((theme) => ({ path, viewport, theme }))));
const total = jobs.length;
let failures = 0;
const browser = await chromium.launch();
try {
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      const problems = await check(browser, job);
      if (!problems.length) continue;
      failures += 1;
      console.log(`FAIL ${job.path} (${job.viewport.name}, ${job.theme})\n  ${[...new Set(problems)].join("\n  ")}`);
    }
  }));
  await Promise.all(Object.entries(interactions).map(async ([name, run]) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, colorScheme: "light", reducedMotion: "reduce" });
    context.setDefaultTimeout(8000);
    try {
      await run(await context.newPage());
      console.log(`ok   ${name}`);
    } catch (error) {
      failures += 1;
      console.log(`FAIL ${name}\n  ${error.message.split("\n")[0]}`);
    }
    await context.close();
  }));
} finally {
  await browser.close();
  server.close();
}
console.log(failures ? `${failures} failed.` : `${total} page checks and ${Object.keys(interactions).length} interactions passed.`);
process.exitCode = failures ? 1 : 0;
