import { parseDocument, DomUtils } from "htmlparser2";

export const companies = {
  "AZN.L": "AstraZeneca", "HSBA.L": "HSBC", "SHEL.L": "Shell", "ULVR.L": "Unilever",
  "TSCO.L": "Tesco", "BA.L": "BAE Systems", "GSK.L": "GSK", "BARC.L": "Barclays"
};
export const symbols = Object.keys(companies);
export const dateOf = ms => new Date(ms).toISOString().slice(0, 10);

async function request(url) {
  const response = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; CareerCatalogue/1.0; +https://howellsryan.github.io/career-catalogue/)" },
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw Error("Market HTTP " + response.status);
  return response;
}

// Integer hundredths of a penny throughout. Never confuse a GBP quote with GBp.
function price(value) {
  if (!Number.isFinite(value) || value < 0.01 || value > 1e6) throw Error("Invalid price");
  return Math.round(value * 100);
}

export function parseBars(result, symbol, day, previousDay) {
  const { meta, timestamp, indicators, events } = result;
  if (meta.symbol !== symbol || meta.currency !== "GBp" || meta.exchangeName !== "LSE" ||
      meta.instrumentType !== "EQUITY" || dateOf(meta.regularMarketTime * 1000) !== day) {
    throw Error("Wrong instrument or stale quote");
  }
  const quote = indicators.quote[0];
  // An older missing bar should suppress the long return, not freeze today's ledger.
  const bars = [];
  for (let i = timestamp.length - 1; i >= 0 && bars.length < 61; i--) {
    if (quote.open[i] == null || quote.close[i] == null || quote.volume[i] == null) break;
    bars.unshift({ day: dateOf(timestamp[i] * 1000), open: price(quote.open[i]),
      close: price(quote.close[i]), volume: quote.volume[i] });
  }
  if (bars.length < 21 || bars.at(-1).day !== day || !bars.at(-1).volume ||
      bars.some((bar, i) => !Number.isSafeInteger(bar.volume) || bar.volume < 0 || (i && bars[i-1].day >= bar.day))) {
    throw Error("Incomplete price history");
  }
  if (previousDay && previousDay < dateOf(timestamp[0] * 1000)) throw Error("Missing corporate action history");
  for (const split of Object.values(events?.splits ?? {})) {
    const splitDay = dateOf(split.date * 1000);
    if (!previousDay || splitDay <= previousDay || splitDay > day) continue;
    const { numerator, denominator } = split;
    if (![numerator, denominator].every(n => Number.isSafeInteger(n) && n > 0) || bars.at(-1).split) {
      throw Error("Check split data");
    }
    bars.at(-1).split = { numerator, denominator };
  }
  return bars;
}

export function headlines(xml, now) {
  const items = DomUtils.getElementsByTagName("item", parseDocument(xml, { xmlMode: true }).children);
  return items.flatMap(item => {
    const field = tag => DomUtils.textContent(DomUtils.getElementsByTagName(tag, item.children)).trim();
    const time = Date.parse(field("pubDate"));
    const title = field("title").slice(0, 180);
    const url = field("link");
    if (!title || !URL.canParse(url) || new URL(url).protocol !== "https:" || url.length > 512 ||
        !(time <= now && time >= now - 7 * 86400000)) return [];
    return [{ title, url, day: dateOf(time) }];
  }).slice(0, 3);
}

export async function market(day, previous) {
  const quotes = {};

  await Promise.all(symbols.map(async symbol => {
    try {
      const response = await request("https://query1.finance.yahoo.com/v8/finance/chart/" + symbol + "?interval=1d&range=6mo&events=splits");
      const result = (await response.json()).chart.result[0];
      const bars = parseBars(result, symbol, day, previous.positions[symbol] || previous.orders.some(order => order.symbol === symbol) ? previous.day : null);
      quotes[symbol] = bars;
    } catch (error) {
      console.warn("Market data unavailable", symbol, error.message);
    }
  }));
  try {
    const response = await request("https://query1.finance.yahoo.com/v8/finance/chart/%5EFTSE?interval=1d&range=6mo");
    quotes.index = indexBars((await response.json()).chart.result[0], day);
  } catch {
    console.warn("FTSE 100 unavailable");
  }
  return quotes;
}

export async function news(symbol) {
  try {
    const rss = await request("https://feeds.finance.yahoo.com/rss/2.0/headline?s=" + symbol + "&region=GB&lang=en-GB");
    return headlines(await rss.text(), Date.now()).slice(0, 2);
  } catch {
    return [];
  }
}

// Index points, kept separate from tradable pence quotes.
export function indexBars({ meta, timestamp, indicators }, day) {
  if (meta.symbol !== "^FTSE" || meta.instrumentType !== "INDEX" || dateOf(meta.regularMarketTime * 1000) !== day) {
    throw Error("Wrong or stale index");
  }
  const bars = timestamp.slice(-61).map((time, i, times) => ({
    day: dateOf(time * 1000), close: indicators.quote[0].close.at(i - times.length)
  }));
  if (bars.length < 21 || bars.at(-1).day !== day || bars.some((bar, i) =>
      !Number.isFinite(bar.close) || bar.close <= 0 || (i && bars[i-1].day >= bar.day))) throw Error("Bad index");
  return bars;
}
