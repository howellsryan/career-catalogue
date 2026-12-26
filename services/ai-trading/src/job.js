import { market, symbols } from "./market.js";
import { initial, settle, decide, shortlist } from "./trader.js";

export async function run(storage, env, day, load = market, research = decide) {
  if (!env.OPENAI_API_KEY || env.OPENAI_BUDGET_ENFORCED !== "true" || env.OPENAI_MODEL !== "gpt-6.1-terra") {
    throw Error("Trading model or budget not configured");
  }
  // Claim before external calls so duplicate cron deliveries cannot double spend.
  const claimed = await storage.transaction(async tx => {
    if ((await tx.get("attempt")) >= day) return false;
    await tx.put("attempt", day);
    return true;
  });
  if (!claimed) return;
  const previous = await storage.get("latest") ?? initial;
  const quotes = await load(day, previous);
  if (!symbols.some(symbol => quotes[symbol])) {
    console.warn("No current market session", day);
    return;
  }
  const account = settle(previous, day, quotes);
  account.analysis = shortlist(account, quotes);
  try {
    Object.assign(account, await research(env, account, quotes), { model: env.OPENAI_MODEL });
  } catch (error) {
    // A model failure must not erase fills or prevent marking at today's close.
    console.warn("No valid AI decision", day, error.name);
    account.reason = "No valid AI decision was available. No new orders were placed.";
  }
  await storage.put({ latest: account, ["day:" + day]: account });
}

export async function history(storage, before) {
  const entries = await storage.list({
    prefix: "day:", reverse: true, limit: 31, ...(before ? { end: "day:" + before } : {})
  });
  const days = [...entries.values()].slice(0, 30);
  return { days, before: entries.size > 30 ? days.at(-1).day : null };
}
