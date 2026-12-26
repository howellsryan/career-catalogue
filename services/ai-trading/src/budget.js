// Same conservative reservation as Fascinating Fact. The durable daily claim
// in job.js permits a single request, so the entire daily budget is still available.
export const MAX_OUTPUT_TOKENS = 4000;
const DAILY_LIMIT = 1000000;

export function reserve(body, configured = DAILY_LIMIT) {
  const limit = Number(configured);
  const bytes = new TextEncoder().encode(body).byteLength;
  const tokens = bytes + 4096 + MAX_OUTPUT_TOKENS;
  if (bytes > 40000 || !Number.isSafeInteger(limit) || limit > DAILY_LIMIT || tokens > limit) {
    throw Error("Trading request exceeds budget");
  }
  return tokens;
}
