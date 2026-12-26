import test from "node:test";
import assert from "node:assert/strict";
import { parseBars, headlines, symbols } from "../src/market.js";
import { initial, settle, decide, shortlist, validate } from "../src/trader.js";
import { run, history } from "../src/job.js";

const day = "2026-10-23";
const symbol = "HSBA.L";
const env = { OPENAI_API_KEY: "test", OPENAI_MODEL: "gpt-6.1-terra", OPENAI_BUDGET_ENFORCED: "true" };
const timestamp = Array.from({ length: 21 }, (_, i) => Date.parse(day) / 1000 - (20 - i) * 86400);
const result = {
  meta: { symbol, exchangeName: "LSE", currency: "GBp", instrumentType: "EQUITY", regularMarketTime: timestamp.at(-1) },
  timestamp, indicators: { quote: [{ open: timestamp.map(() => 995.25), close: timestamp.map(() => 1000), volume: timestamp.map(() => 50) }] }
};
const bars = parseBars(result, symbol, day);
const quotes = { [symbol]: bars };
const next = "2026-10-26";
const nextQuotes = { [symbol]: [...bars.slice(1), { day: next, open: 101000, close: 99000, volume: 40 }] };
const plan = { picks: [symbol], reason: "Test" };
const account = settle(initial, day, quotes);
const pending = { ...account, ...validate(plan, account, quotes, shortlist(account, quotes)) };

test("GBp conversion, date, currency, volume, split and price guards", () => {
  assert.equal(bars.at(-1).open, 99525);
  assert.throws(() => parseBars(result, symbol, next));
  assert.throws(() => parseBars({ ...result, meta: { ...result.meta, currency: "GBP" } }, symbol, day));
  assert.throws(() => parseBars({ ...result, events: { splits: { a: { date: timestamp.at(-1) } } } }, symbol, day, bars[1].day));
  for (const key of ["open", "volume"]) {
    const copy = structuredClone(result);
    copy.indicators.quote[0][key][20] = null;
    assert.throws(() => parseBars(copy, symbol, day));
  }
});

test("only recent HTTPS news from the feed", () => {
  const item = (url, date) => '<item><title>A &amp; B</title><link>' + url + '</link><pubDate>' + date + '</pubDate></item>';
  const xml = '<rss>' + item("https://example.com", day) + item("javascript:void(0)", day) +
    item("https://example.com", next) + item("https://example.com", "2026-01-01") + '</rss>';
  assert.deepEqual(headlines(xml, Date.parse(day)), [{ title: "A & B", url: "https://example.com", day }]);
});

test("size at close, buy at next open, mark loss and sell at subsequent open", () => {
  assert.equal(pending.orders[0].shares, 23);
  const bought = settle(pending, next, nextQuotes);
  assert.equal(bought.cash, initial.cash - 23 * 101000);
  assert.equal(bought.total, initial.cash - 23 * 2000);
  const sell = validate(plan, bought, nextQuotes, shortlist(bought, nextQuotes));
  const sold = settle({ ...bought, ...sell }, "2026-10-27", {
    [symbol]: [...nextQuotes[symbol], { open: 105000, close: 104000 }]
  });
  assert.equal(sold.cash, initial.cash + 23 * 4000);
  assert.deepEqual(sold.positions, {});
  assert.equal(sold.total, sold.cash);
  assert.throws(() => settle(bought, "2026-10-27", {}));
});

test("missing session, excessive gap and oversell cancel orders", () => {
  for (const data of [{}, quotes, { [symbol]: [...bars, { open: 900000 }] }]) {
    const after = settle(pending, next, data);
    assert.equal(after.cancelled.length, 1);
    assert.equal(after.cash, initial.cash);
  }
  const oversell = { ...pending, orders: [{ symbol, shares: 1, side: "sell" }] };
  assert.equal(settle(oversell, next, nextQuotes).trades.length, 0);
});

test("shortlist and bounded model request exclude raw history, URLs and ledger", async () => {
  const all = Object.fromEntries(symbols.map((s, i) => [s, [...bars.slice(0,-1), { ...bars.at(-1), close: 100000 - i * 100 }]]));
  const send = async (_, options) => {
    const body = JSON.parse(options.body);
    const rows = JSON.parse(body.input);
    assert.equal(rows.length, 3);
    assert.equal(body.max_output_tokens, 256);
    assert.equal(body.reasoning.effort, "none");
    assert.doesNotMatch(body.input, /https|cash|open|close|trades/);
    return Response.json({ status: "completed", output: [{ type: "message",
      content: [{ type: "output_text", text: JSON.stringify(plan) }] }] });
  };
  const decision = await decide(env, account, all, send, async () => ({ title: "Test", url: "https://example.com" }));
  assert.deepEqual(decision.orders, pending.orders);
  assert.equal(decision.sources.length, 2);
  for (const picks of [[symbol, symbol], ["unknown"], [symbols[7]], [symbols[0], symbol]]) {
    assert.throws(() => validate({ ...plan, picks }, account, all, shortlist(account, all)));
  }
});

test("one daily attempt, disabled budget, holiday and failed AI after a fill", async () => {
  const map = new Map();
  const storage = {
    transaction: fn => fn(storage), get: key => map.get(key),
    put: (key, value) => typeof key === "string" ? map.set(key, value) : Object.entries(key).forEach(pair => map.set(...pair))
  };
  let calls = 0;
  const research = () => { calls++; return pending; };
  await assert.rejects(run(storage, {}, day, () => quotes, research));
  await run(storage, env, "2026-10-22", () => ({}), research);
  await run(storage, env, day, () => quotes, research);
  await run(storage, env, day, () => quotes, research);
  assert.equal(calls, 1);
  await run(storage, env, next, () => nextQuotes, () => { throw Error(); });
  assert.equal(map.get("latest").trades.length, 1);
  assert.deepEqual(map.get("latest").orders, []);
  assert.equal(map.get("day:" + day).total, initial.cash);
});

test("history has an exclusive cursor", async () => {
  const entries = Array.from({ length: 31 }, (_, i) => [i, { day: String(31-i) }]);
  const page = await history({ list: () => new Map(entries) });
  assert.equal(page.days.length, 30);
  assert.equal(page.before, "2");
  assert.equal((await history({ list: options => {
    assert.equal(options.end, "day:2");
    return new Map(entries.slice(30));
  } }, page.before)).before, null);
});

test("a reverse split adjusts the holding, credits the remainder and expires outstanding orders", () => {
  const events = { splits: { a: { date: timestamp.at(-1), numerator: 1, denominator: 2 } } };
  const yesterday = bars.at(-2).day;
  const splitBars = parseBars({ ...result, events }, symbol, day, yesterday);
  const previous = { day: yesterday, cash: 0, positions: { [symbol]: { shares: 5 } },
    orders: [{ symbol, side: "sell", shares: 5 }] };
  const after = settle(previous, day, { [symbol]: splitBars });
  assert.equal(after.positions[symbol].shares, 2);
  assert.equal(after.cash, 49763);
  assert.equal(after.total, 249763);
  assert.equal(after.cancelled.length, 1);
  assert.equal(parseBars({ ...result, events }, symbol, day, day).at(-1).split, undefined);
});
