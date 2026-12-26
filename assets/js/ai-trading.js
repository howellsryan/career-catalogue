(() => {
  const endpoint = document.querySelector(".trader").dataset.endpoint;
  const el = id => document.getElementById(id);
  const money = (units, precise = false) => (units / 10000).toLocaleString("en-GB", {
    style: "currency", currency: "GBP", maximumFractionDigits: precise ? 4 : 2
  });
  const date = day => new Date(day).toLocaleDateString("en-GB", { dateStyle: "medium", timeZone: "UTC" });
  const node = (tag, text) => {
    const element = document.createElement(tag);
    element.textContent = text;
    return element;
  };
  const order = item => (item.side === "buy" ? "Buy " : "Sell ") + item.shares + " × " + item.symbol;

  function research(day, target) {
    for (const item of day.orders) target.append(node("strong", order(item)));
    if (!day.orders.length && day.model) target.append(node("strong", "Hold"));
    target.append(node("p", day.reason));
    if (day.model) target.append(node("small", "Research reviewed by " + day.model));
    if (!day.sources.length) return;
    const links = document.createElement("details");
    links.append(node("summary", "Research sources (" + day.sources.length + ")"));
    target.append(links);
    for (const source of day.sources) {
      if (new URL(source.url).protocol !== "https:") continue;
      const link = node("a", source.title);
      link.href = source.url;
      link.rel = "noreferrer";
      links.append(link);
    }
  }

  function summary({ days, initial, companies }) {
    const latest = days[0] ?? { total: initial, cash: initial, positions: {} };
    const profit = latest.total - initial;
    el("total").textContent = money(latest.total);
    el("as-of").textContent = latest.day ? "Close · " + date(latest.day) : "Awaiting the first session";
    el("start").textContent = money(initial);
    el("profit").textContent = (profit > 0 ? "+" : "") + money(profit) + " (" + (profit / initial * 100).toFixed(2) + "%)";
    el("cash").textContent = money(latest.cash);
    el("invested").textContent = money(latest.total - latest.cash);
    const hasIndex = Number.isFinite(latest.benchmark);
    const difference = latest.total - latest.benchmark;
    el("benchmark").textContent = hasIndex ? money(latest.benchmark) : "—";
    el("difference").textContent = hasIndex ? (difference > 0 ? "+" : "") + money(difference) : "—";
    el("fees").textContent = money(latest.fees ?? 0);
    el("drawdown").textContent = ((latest.drawdown ?? 0) * 100).toFixed(2) + "%";
    el("market-analysis").hidden = !latest.analysis?.length;
    el("signals").replaceChildren();
    for (const row of latest.analysis ?? []) {
      const line = node("p", "");
      const percent = value => value == null ? "—" : value + "%";
      line.append(node("strong", companies[row.symbol]),
        [row.week, row.month, row.quarter].map(percent).join(" / "),
        node("small", "Risk " + percent(row.dailyVolatility) + " · Volume " +
          (row.volume == null ? "—" : row.volume + "×") + " · From 21-session high " + percent(row.fromHigh)));
      el("signals").append(line);
    }
    if (days.length > 1) {
      const values = days.map(day => day.total).reverse();
      const low = Math.min(initial, ...values);
      const span = Math.max(initial, ...values) - low;
      const y = value => span ? 105 - 100 * (value - low) / span : 55;
      el("line").setAttribute("d", "M" + values.map((v, i) => (800 * i / (values.length - 1)) + " " + y(v)).join(" L"));
      el("baseline").setAttribute("d", "M0 " + y(initial) + " H800");
      el("range").textContent = "Closing values from " + date(days.at(-1).day) + " · dashed line at £1,000";
      el("trend").hidden = false;
    }
    const positions = el("positions");
    positions.replaceChildren();
    for (const [symbol, { shares, price }] of Object.entries(latest.positions)) {
      const row = node("div", "");
      row.append(node("strong", companies[symbol]), node("b", money(shares * price)),
        node("small", symbol + " · " + shares + " × " + money(price, true)));
      positions.append(row);
    }
    if (!positions.children.length) positions.textContent = "The portfolio is entirely in cash.";
    el("decision").replaceChildren();
    if (days.length) research(latest, el("decision"));
    else el("decision").textContent = "No decisions yet.";
    el("ledger").replaceChildren();
    if (!days.length) el("ledger").textContent = "No trades yet.";
  }

  function entry(day) {
    const details = document.createElement("details");
    const label = node("summary", date(day.day));
    for (const item of day.trades) {
      const line = node("span", order(item) + " at " + money(item.price, true));
      line.append(node("b", money(item.value)));
      label.append(line);
    }
    if (!day.trades.length) label.append(node("span", "No trades"));
    details.append(label, node("p", "Closing value " + money(day.total) + " · Cash " + money(day.cash)));
    for (const item of day.trades) {
      if (item.fee != null) details.append(node("p", item.symbol + " trading cost " + money(item.fee)));
    }
    for (const split of day.adjustments) {
      details.append(node("p", split.symbol + " · " + split.numerator + " for " + split.denominator +
        " split · Fractional share credit " + money(split.credit)));
    }
    for (const item of day.cancelled) details.append(node("p", "Expired order · " + order(item)));
    details.append(node("h3", "For the next open"));
    research(day, details);
    return details;
  }

  let before;
  async function load() {
    const older = el("older");
    el("trading-retry").hidden = true;
    older.disabled = true;
    const status = before ? el("history-status") : el("trading-status");
    status.textContent = "Loading portfolio…";
    try {
      const url = new URL(endpoint);
      if (before) url.searchParams.set("before", before);
      const response = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (!response.ok) throw Error();
      const page = await response.json();
      const entries = page.days.map(entry);
      if (!before) summary(page);
      el("ledger").append(...entries);
      if (before) entries[0]?.querySelector("summary").focus();
      before = page.before;
      older.hidden = !before;
      el("portfolio").hidden = false;
      status.textContent = "";
    } catch {
      status.textContent = before ? "Couldn’t load earlier sessions." : "The portfolio is unavailable. Please try again later.";
      el("trading-retry").hidden = !!before;
    } finally {
      older.disabled = false;
    }
  }
  el("older").addEventListener("click", load);
  el("trading-retry").addEventListener("click", load);
  load();
})();
