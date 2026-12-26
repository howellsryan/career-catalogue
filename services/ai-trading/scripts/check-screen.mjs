// Offline diagnostic for the original ranking, never a backtest of AI decisions.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { dateOf, symbols } from "../src/market.js";
import { signal, costs } from "../src/trader.js";

const folder = process.argv[2];
if (!folder) throw Error("Pass a directory of Yahoo daily chart JSON files");
function read(name, expected = name) {
  const data = JSON.parse(readFileSync(join(folder, name + ".json"))).chart.result[0];
  if (data.meta.symbol !== expected) throw Error("Wrong series for " + name);
  const quote = data.indicators.quote[0];
  return data.timestamp.map((time, i) => ({
    day: dateOf(time * 1000), open: quote.open[i], close: quote.close[i], volume: quote.volume[i]
  }));
}

const index = read("ftse", "^FTSE");
const shares = symbols.map(symbol => read(symbol));
for (const bars of shares) {
  if (bars.length !== index.length || bars.some((bar, i) => bar.day !== index[i].day)) throw Error("Unaligned calendar");
}
const windows = [];
let skipped = 0;
for (let start = 20; start + 21 < index.length; start += 20) {
  const entry = start + 1;
  const exit = entry + 20;
  if ([...shares, index].some(bars => ![bars[start-20].close, bars[start-5].close,
    bars[start].close, bars[entry].open, bars[exit].open].every(value => Number.isFinite(value) && value > 0))) {
    skipped++;
    continue;
  }
  const ranked = shares.map(bars => {
    const { week, month } = signal(bars.slice(start - 20, start + 1));
    return { score: week + month, growth: bars[exit].open / bars[entry].open };
  }).sort((a, b) => b.score - a.score);
  const gross = ranked.slice(0, 3).reduce((sum, row) => sum + row.growth, 0) / 3;
  const net = gross * (1 - costs.sell) / (1 + costs.buy);
  windows.push({ gross, net, index: index[exit].open / index[entry].open,
    entry: index[entry].day, exit: index[exit].day });
}
if (!windows.length) throw Error("No complete windows");
const mean = key => +(100 * (windows.reduce((sum, w) => sum + w[key], 0) / windows.length - 1)).toFixed(3);
console.log({ first: windows[0].entry, last: windows.at(-1).exit, windows: windows.length, skipped,
  meanGrossPct: mean("gross"), meanNetPct: mean("net"), meanIndexPct: mean("index"),
  beatIndexAfterCosts: windows.filter(w => w.net > w.index).length });
