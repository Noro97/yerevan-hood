import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { ensureGameServer } from "../../scripts/studio_server.mjs";

const PAD_CLI = fileURLToPath(new URL("../../scripts/pad_server.mjs", import.meta.url));

/** Runs `npm run pad` on random or given ports; resolves once it has printed everything. */
async function runPad(t, env) {
  const child = spawn(process.execPath, [PAD_CLI], { env: { ...process.env, PAD_PORT: "0", ...env } });
  t.after(() => child.kill());
  let out = "";
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (chunk) => { out += chunk; });
  while (!/link to it automatically|NOT running/.test(out)) {
    await Promise.race([once(child.stdout, "data"), once(child.stderr, "data"), once(child, "exit")]);
    assert.equal(child.exitCode, null, out);
  }
  return out;
}

test("npm run pad serves the current game next to the phone controller", { timeout: 15000 }, async (t) => {
  const out = await runPad(t, { PORT: "0" });
  const gameUrl = out.match(/Game on this Mac : (\S+)/)[1];
  const padPort = out.match(/Mac QR pair page : http:\/\/127\.0\.0\.1:(\d+)/)[1];
  assert.match(await (await fetch(gameUrl)).text(), /<title>Yerevan Hood/);
  assert.equal((await (await fetch(`http://127.0.0.1:${padPort}/health`)).json()).ok, true);
});

test("npm run pad reuses a game server that is already running", { timeout: 15000 }, async (t) => {
  const first = await ensureGameServer({ port: 0 });
  t.after(() => first.close());
  assert.equal(first.reused, false);
  const out = await runPad(t, { PORT: new URL(first.url).port });
  assert.ok(out.includes(`${first.url}/  (already running)`), out);
});

test("npm run pad says so when another program holds the game's port", { timeout: 15000 }, async (t) => {
  // answers 200 to everything, like a dev server with an SPA fallback
  const other = createServer((req, res) => res.end("<!doctype html>"));
  other.listen(0, "127.0.0.1");
  await once(other, "listening");
  t.after(() => other.close());
  const { port } = other.address();
  const out = await runPad(t, { PORT: String(port) });
  assert.match(out, new RegExp(`game itself is NOT running: port ${port} is taken`));
  assert.doesNotMatch(out, /Game on this Mac/);
});
