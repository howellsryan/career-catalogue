# AI Trading

A separate, read-only paper portfolio for Career Catalogue. There is no broker connection. One SQLite-backed Durable Object owns the shared £1,000 account. The site and Worker deploy separately.

## Release

1. Use Node 22 or newer in this directory. Run `npm ci` and `npm run check` for the ledger, model contract, local Worker tests and Wrangler dry run.
2. Confirm permission to use and display the Yahoo Finance chart and RSS data. These are unofficial feeds with no availability guarantee. Verify access from the target network and monitor Worker logs for missing data.
3. Confirm [GPT-5.6 Terra](https://developers.openai.com/api/docs/models/gpt-5.6-terra) availability for the intended OpenAI project using `OPENAI_MODEL=gpt-5.6-terra node ../fascinating-fact/scripts/verify-model.mjs` in a secure environment with OPENAI_API_KEY set. The check only verifies model access. Check the [data sharing settings](https://platform.openai.com/settings/organization/data-controls/sharing) for complimentary daily token enrolment covering this project and confirm a positive balance and blocking spending controls. A budget alert does not cap charges.
4. Deploy with `npm run deploy` and set a dedicated Worker secret with `npx wrangler secret put OPENAI_API_KEY`. Never put it in the Jekyll build. The committed OPENAI_BUDGET_ENFORCED flag is false. After confirming the spending control, set it to the string true in the Worker configuration and redeploy. Future deploys must preserve this setting.
5. Check that the Worker URL matches ai_trading_api_url in the root _config.yml before publishing the page. GET /v1/portfolio should show initial 10000000 and an empty days array for a new account. Verify the first scheduled decision and the next session's fills in the ledger. To pause, set the flag back to false and redeploy. Existing records remain readable.

## Operation

The 19:00 UTC cron skips weekends. A durable date claim permits one attempt per day. On holidays or missing current quotes the last ledger remains visible. Missing prices for existing holdings halt the update instead of zeroing the position. Check the last successful date and Worker logs for stale data. For a delisting, multiple splits or a gap beyond the six-month data window, pause and reconcile the holding against exchange records before resuming with a reviewed adjustment. No manual writes are exposed.

The Worker fetches Yahoo daily prices for eight London-listed shares and the FTSE 100 price index. It computes 5-, 20- and 60-session price changes, 20-session sample volatility, distance from the highest of 21 closing prices and volume relative to the prior 20 sessions. Each share contributes up to two dated headlines from the past week. The model sees these summaries, cash, portfolio value and permitted orders. It picks tickers and explains its decision. No raw price arrays, past ledger, source URLs or conversation history are sent. Invalid model output leaves the new valuation intact without new orders.

Trading accepts only `gpt-5.6-terra`, the same model as Fascinating Fact. There is no fallback. Check the [current OpenAI complimentary-token terms](https://help.openai.com/en/articles/10306912) before deployment or a model change. For enrolled projects, this group currently shares 2.5 million daily tokens on Build or 10 million on Launch and Grow across the organisation. Usage resets at 00:00 UTC. An entire request can be billed if it crosses the remaining allowance. Check [usage by service tier](https://platform.openai.com/usage) for data sharing incentive tokens.

Each trading day permits at most one Responses API request with medium reasoning and no hosted tools. The request uses the same limits as Fascinating Fact. The entire serialized body must fit 40,000 UTF-8 bytes. The reservation adds 4,096 framing tokens and up to 4,000 output tokens including reasoning, for at most 48,096 reserved tokens. OPENAI_DAILY_TOKEN_BUDGET defaults to 1,000,000 and can be reduced. The durable one-attempt guard prevents repeat requests and the Worker checks the reservation before dispatch. Logs record reserved and reported usage. Separate Workers do not share a budget counter. Neither spending nor complimentary token eligibility is guaranteed.

Purchases deduct an illustrative 0.6% and sales 0.1% to model trading friction including a purchase levy allowance. These are assumptions, not actual quotes or tax calculations. Profit is net of those costs. The comparison tracks £1,000 in the FTSE 100 price index at closing levels from inception with no index trading costs. Both exclude dividends. Missing index data leaves the comparison blank without stopping the portfolio.

The public GET returns up to 30 days newest first. Pass the returned before date as ?before=YYYY-MM-DD for the next page. All monetary fields use integer £0.0001 units. The API never runs inference on demand. Prices and headlines can be delayed or corrected by the provider. This is a forward simulation with no manufactured backfill.


## Historical check of the original screen

Run `node scripts/check-screen.mjs /path/to/charts` with daily Yahoo Finance v8 chart JSON saved as `ftse.json` for ^FTSE and `<ticker>.json` for each of the eight shares (for example `HSBA.L.json`). Use the same five-year range for all files with daily intervals. No AI key is needed.

The diagnostic ranks shares by the sum of their trailing 5- and 20-session percentage returns at each signal close. It measures the next open to the open 20 sessions later, using equal fractional allocations to the top three, full liquidation and estimated costs in each independent window. It compares those price returns with the FTSE 100 over the same periods. It skips incomplete windows.

Using the data ending 24 December 2026, 60 complete windows from 27 January 2022 averaged 1.032% gross and 0.329% after costs, versus 0.684% for the index. The basket beat the index in 28 windows. Two windows lacked required prices. The comparison uses today's fixed universe, provider-adjusted historical prices and no dividends. It is sensitive to the selection of companies, dates and turnover assumptions. It tests the former screen alone. The AI portfolio has no historical performance claim.
