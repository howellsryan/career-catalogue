import { DurableObject } from "cloudflare:workers";
import { dateOf, companies } from "./market.js";
import { run, history } from "./job.js";
import { initial } from "./trader.js";

export class Portfolio extends DurableObject {
  async update(day) {
    if (day !== dateOf(Date.now()) || new Date(day).getUTCDay() % 6 === 0) return;
    await run(this.ctx.storage, this.env, day);
  }
  async read(before) {
    return history(this.ctx.storage, before);
  }
}

const portfolio = env => env.PORTFOLIO.getByName("gbp");

export default {
  async scheduled(event, env) {
    await portfolio(env).update(dateOf(event.scheduledTime));
  },
  async fetch(request, env) {
    const { pathname, searchParams } = new URL(request.url);
    const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
    if (pathname !== "/v1/portfolio") return new Response(null, { status: 404, headers });
    if (request.method !== "GET") return new Response(null, { status: 405, headers: { ...headers, Allow: "GET" } });
    const before = searchParams.get("before");
    if (searchParams.size && (searchParams.size !== 1 || !/^\d{4}-\d{2}-\d{2}$/.test(before))) {
      return new Response(null, { status: 400, headers });
    }
    try {
      const page = await portfolio(env).read(before);
      return Response.json({ initial: initial.cash, companies, ...page }, {
        headers: { ...headers, "Cache-Control": "public, max-age=60" }
      });
    } catch {
      return new Response(null, { status: 503, headers });
    }
  }
};
