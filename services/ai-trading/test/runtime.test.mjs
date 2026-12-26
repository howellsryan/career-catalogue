import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

test("local Worker exposes a read-only ledger without AI credentials", { timeout: 70000 }, async () => {
  const proc = spawn("node_modules/.bin/wrangler", [
    "dev", "--local", "--ip", "127.0.0.1", "--port", "8797", "--inspector-port", "8798",
    "--persist-to", ".wrangler/test-state", "--var", "OPENAI_BUDGET_ENFORCED:false"
  ], { env: { ...process.env, CI: "true" } });
  let logs = "";
  for (const stream of [proc.stdout, proc.stderr]) stream.on("data", chunk => { logs += chunk; });
  const url = "http://127.0.0.1:8797/v1/portfolio";
  try {
    let response;
    for (let i = 0; i < 120 && proc.exitCode === null; i++) {
      try { response = await fetch(url); break; } catch { await delay(500); }
    }
    assert.equal(response?.status, 200, logs);
    assert.equal(response.headers.get("access-control-allow-origin"), "*");
    const data = await response.json();
    assert.equal(data.initial, 10000000);
    assert.deepEqual(data.days, []);
    assert.equal((await fetch(url + "?refresh=1")).status, 400);
    assert.equal((await fetch(url + "?before=2026-10-20")).status, 200);
    assert.equal((await fetch(url, { method: "POST" })).status, 405);
  } finally {
    proc.kill();
  }
});
