# AI Trading

A separate, read-only paper portfolio for Career Catalogue. There is no broker connection. One SQLite-backed Durable Object owns the shared £1,000 account. The site and Worker deploy separately.

## Release

1. Use Node 22 or newer in this directory. Run `npm ci` and `npm run check` for the ledger, model contract, local Worker tests and Wrangler dry run.
2. Confirm permission to use and display the Yahoo Finance chart and RSS data. These are unofficial feeds with no availability guarantee. Verify access from the target network and monitor Worker logs for missing data.
3. Confirm [GPT-6.1 Terra](https://developers.openai.com/api/docs/models/gpt-6.1-terra) availability for the intended OpenAI project using `OPENAI_MODEL=gpt-6.1-terra node ../fascinating-fact/scripts/verify-model.mjs` in a secure environment with OPENAI_API_KEY set. The check only verifies model access. Confirm pricing and blocking spending controls separately. A budget alert does not cap charges.
4. Deploy with `npm run deploy` and set a dedicated Worker secret with `npx wrangler secret put OPENAI_API_KEY`. Never put it in the Jekyll build. The committed OPENAI_BUDGET_ENFORCED flag is false. After confirming the spending control, set it to the string true in the Worker configuration and redeploy. Future deploys must preserve this setting.
5. Check that the Worker URL matches ai_trading_api_url in the root _config.yml before publishing the page. GET /v1/portfolio should show initial 10000000 and an empty days array for a new account. Verify the first scheduled decision and the next session's fills in the ledger. To pause, set the flag back to false and redeploy. Existing records remain readable.

## Operation

The 19:00 UTC cron skips weekends. A durable date claim permits one attempt per day. On holidays or missing current quotes the last ledger remains visible. Missing prices for existing holdings halt the update instead of zeroing the position. Check the last successful date and Worker logs for stale data. For a delisting, multiple splits or a gap beyond the three-month data window, pause and reconcile the holding against exchange records before resuming with a reviewed adjustment. No manual writes are exposed.

Market data, ranking, whole-share sizing, opening fills, split adjustments and closing valuations run locally. The model only picks tickers and explains its decision. Each valid session uses at most one Responses API request, no hosted tools, no reasoning effort, a maximum of 256 output tokens and at most seven short rows. Each row has a ticker, company, allowed action, 5- and 20-session returns, volume relative to the prior 20-session mean and up to 120 characters of news. No raw price arrays, past ledger, links or conversation history are sent. Invalid model output leaves the new valuation intact without new orders.

The public GET returns up to 30 days newest first. Pass the returned before date as ?before=YYYY-MM-DD for the next page. All monetary fields use integer £0.0001 units. The API never runs inference on demand. Prices and headlines can be delayed or corrected by the provider. This is a forward simulation with no manufactured backfill.
