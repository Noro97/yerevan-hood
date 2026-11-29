import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MSG_STATE, MSG_PONG, MSG_RUMBLE, MSG_STATUS,
  CODE_TO_BIT, encodePadState, decodePadState, encodePing, decodePingTime,
  encodeRumble, maskToCodes, codesToMask,
} from "../../src/core/padProtocol.js";
import { InputManager } from "../../src/core/InputManager.js";
import { encodeQr, renderQrSvg, renderQrTerminal } from "../../scripts/qr.mjs";
import { generateRoomCode, normalizeRoomCode, buildPadUrl, signalTopicFor, extractRoomFromQr } from "../../src/core/padRtc.js";
import { startPadServer } from "../../scripts/pad_server.mjs";

function nextMessage(ws, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("WebSocket message timeout")), timeoutMs);
    ws.addEventListener("message", (ev) => {
      clearTimeout(timer);
      resolve(new Uint8Array(ev.data));
    }, { once: true });
  });
}

function waitOpen(ws, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    if (ws.readyState === 1) return resolve();
    const timer = setTimeout(() => reject(new Error("WebSocket open timeout")), timeoutMs);
    ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
    ws.addEventListener("error", (e) => { clearTimeout(timer); reject(e); }, { once: true });
  });
}

test("padProtocol encodes and decodes 16-bit button bitmasks, sprint dirs, and ping timestamps", () => {
  const codes = ["ArrowRight", "ArrowUp", "KeyJ", "KeyL", "Escape"];
  const mask = codesToMask(codes);
  assert.deepEqual([...maskToCodes(mask)].sort(), [...codes].sort());

  for (const sprint of [-1, 0, 1]) {
    const buf = encodePadState(mask, sprint);
    assert.equal(buf.length, 4);
    assert.equal(buf[0], MSG_STATE);
    const decoded = decodePadState(buf);
    assert.deepEqual(decoded, { mask, sprintDir: sprint });
  }

  const ping = encodePing(1234567);
  assert.equal(decodePingTime(ping), 1234567);
});

test("InputManager.applyRemoteState reconciles bitmasks with edge triggers and zero stuck keys", () => {
  const input = new InputManager(null);
  const pressed = [];
  input.onAnyKeyPress = (c) => pressed.push(c);

  const m1 = CODE_TO_BIT.ArrowRight | CODE_TO_BIT.KeyJ;
  input.applyRemoteState(m1, 1);
  assert.equal(input.isDown("ArrowRight"), true);
  assert.equal(input.isPressed("KeyJ"), true);
  assert.equal(input.remoteSprintDir, 1);
  assert.deepEqual(pressed.sort(), ["ArrowRight", "KeyJ"]);

  input.update();
  // Repeating same mask does not re-fire justPressed
  input.applyRemoteState(m1, 1);
  assert.equal(input.isPressed("KeyJ"), false);

  // clear() preserves remoteKeys so held phone button doesn't re-trigger on next packet
  input.clear();
  input.applyRemoteState(m1, 1);
  assert.equal(input.isPressed("KeyJ"), false);

  // Disconnect immediately releases every held remote key
  input.clearRemote();
  assert.equal(input.isDown("ArrowRight"), false);
  assert.equal(input.isDown("KeyJ"), false);
  assert.equal(input.remoteSprintDir, 0);
});

test("QR encoder generates a valid square matrix, SVG, and terminal block art for LAN URLs", () => {
  const url = "http://192.168.10.29:8125/";
  const m = encodeQr(url);
  assert.equal(m.length, 25, "26-byte URL fits in QR Version 2 (25x25)");
  assert.equal(m[0].length, 25);
  // Top-left 7x7 finder pattern outer ring is dark, inner 5x5 ring is light, center 3x3 is dark
  assert.equal(m[0][0], true);
  assert.equal(m[1][1], false);
  assert.equal(m[3][3], true);
  assert.ok(renderQrSvg(url).startsWith("<svg "));
  assert.ok(renderQrTerminal(url).includes("█"));
});

test("pad_server relays binary state from phone to Mac host, echoes ping, relays rumble, and clears on disconnect", async () => {
  const srv = await startPadServer({ port: 0, host: "127.0.0.1" });
  const base = `ws://127.0.0.1:${srv.port}/ws`;
  const host = new WebSocket(`${base}?role=host`);
  host.binaryType = "arraybuffer";
  await waitOpen(host);

  const pad = new WebSocket(`${base}?role=pad`);
  pad.binaryType = "arraybuffer";
  const statusP = nextMessage(pad);
  await waitOpen(pad);

  // Pad learns host is connected
  const st = await statusP;
  assert.deepEqual([...st], [MSG_STATUS, 1]);

  // Pad sends binary button mask -> host receives exact 4 bytes
  const hostStateP = nextMessage(host);
  const mask = CODE_TO_BIT.ArrowRight | CODE_TO_BIT.KeyJ;
  pad.send(encodePadState(mask, 1));
  const relayed = decodePadState(await hostStateP);
  assert.deepEqual(relayed, { mask, sprintDir: 1 });

  // Ping / Pong RTT round-trip
  const pongP = nextMessage(pad);
  pad.send(encodePing(4242));
  const pong = await pongP;
  assert.equal(pong[0], MSG_PONG);
  assert.equal(decodePingTime(pong), 4242);

  // Host rumble -> Pad receives rumble packet
  const rumbleP = nextMessage(pad);
  host.send(encodeRumble(2));
  const rumble = await rumbleP;
  assert.deepEqual([...rumble], [MSG_RUMBLE, 2]);

  // Closing pad automatically sends zeroed state to host (zero stuck buttons!)
  const zeroP = nextMessage(host);
  pad.close();
  const cleared = decodePadState(await zeroP);
  assert.deepEqual(cleared, { mask: 0, sprintDir: 0 });

  host.close();
  await srv.close();
});

test("padRtc builds clean room codes, signaling topics, and scannable QR URLs for Vercel and GitHub Pages", () => {
  const code = generateRoomCode(6);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.equal(normalizeRoomCode(" k7m-4p2 "), "K7M4P2");
  assert.equal(normalizeRoomCode("ab"), "");
  assert.equal(signalTopicFor("K7M4P2"), "yerevan-hood-pad-v1-k7m4p2");

  const vercelUrl = buildPadUrl("K7M4P2", "https://yerevan-hood.vercel.app/");
  assert.equal(vercelUrl, "https://yerevan-hood.vercel.app/pad/?r=K7M4P2");
  assert.equal(encodeQr(vercelUrl).length, 29, "Vercel pad URL fits QR Version 3 (29x29)");

  const ghUrl = buildPadUrl("K7M4P2", "https://noro97.github.io/yerevan-hood/");
  assert.equal(ghUrl, "https://noro97.github.io/yerevan-hood/pad/?r=K7M4P2");
  assert.equal(encodeQr(ghUrl).length, 29, "GitHub Pages pad URL fits QR Version 3 (29x29)");

  const previewUrl = buildPadUrl("K7M4P2", "https://yerevan-hood-7ml8epiyf-noro97s-projects.vercel.app/");
  assert.ok(encodeQr(previewUrl).length >= 33, "Long Vercel preview URL encodes cleanly in QR V4/V5");

  // In-app camera QR payload parser
  assert.deepEqual(extractRoomFromQr(vercelUrl), { mode: "webrtc", roomCode: "K7M4P2", url: vercelUrl });
  assert.deepEqual(extractRoomFromQr(ghUrl), { mode: "webrtc", roomCode: "K7M4P2", url: ghUrl });
  assert.deepEqual(extractRoomFromQr("k7m 4p2"), { mode: "webrtc", roomCode: "K7M4P2" });
  assert.deepEqual(extractRoomFromQr("http://192.168.10.29:8125/pad/"), { mode: "lan", url: "http://192.168.10.29:8125/pad/" });
  assert.equal(extractRoomFromQr("https://example.com/unrelated"), null);
});
