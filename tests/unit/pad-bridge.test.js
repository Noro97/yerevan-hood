import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MSG_STATE, MSG_PONG, MSG_RUMBLE, MSG_STATUS, MSG_TELEMETRY, MSG_KEEPALIVE,
  CODE_TO_BIT, encodePadState, decodePadState, isNewerSeq, encodePing, decodePingTime,
  encodeRumble, encodeTelemetry, decodeTelemetry, encodeKeepalive, maskToCodes, codesToMask,
} from "../../src/core/padProtocol.js";
import { InputManager } from "../../src/core/InputManager.js";
import { RemoteGamepad } from "../../src/core/RemoteGamepad.js";
import { encodeQr, renderQrSvg, renderQrTerminal } from "../../scripts/qr.mjs";
import { generateRoomCode, normalizeRoomCode, buildPadUrl, signalTopicFor, extractRoomFromQr } from "../../src/core/padRtc.js";
import { startPadServer } from "../../scripts/pad_server.mjs";

/** The next message, or the next one of `type`. */
function nextMessage(ws, type = null, timeoutMs = 2000) {
  return new Promise((resolve, reject) => {
    const onMessage = (ev) => {
      const bytes = new Uint8Array(ev.data);
      if (type !== null && bytes[0] !== type) return;
      clearTimeout(timer);
      ws.removeEventListener("message", onMessage);
      resolve(bytes);
    };
    const timer = setTimeout(() => reject(new Error("WebSocket message timeout")), timeoutMs);
    ws.addEventListener("message", onMessage);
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

test("Solo mode: both phones drive P1, but menus still know which phone pressed", () => {
  const input = new InputManager(null);
  const rg = new RemoteGamepad(input, { autoConnectLocal: false });
  const seen = [];
  input.onAnyKeyPress = (code, slot) => seen.push([code, slot]);
  const send = (slot, codes) => rg.handleBinaryPacket(encodePadState(codesToMask(codes), 0), slot);

  // Phone 2 presses while phone 1 still holds the same button: both presses must arrive
  send(1, ["KeyJ"]);
  send(2, ["KeyJ"]);
  assert.deepEqual(seen, [["KeyJ", 1], ["KeyJ", 2]]);
  assert.equal(input.isDown("KeyJ"), true, "phone 2 falls back to P1 while there is no P2");

  // Neither phone releases or re-triggers a button the other one is holding
  send(2, []);
  assert.equal(input.isDown("KeyJ"), true, "phone 1 still holds punch");
  send(1, ["KeyJ"]);
  assert.equal(seen.length, 2, "no phantom press after the other phone let go");
  send(1, []);
  assert.equal(input.isDown("KeyJ"), false);
  rg.destroy();
});

test("Entering co-op with both phones held hands phone 2 over to P2 without stuck or repeated keys", () => {
  const input = new InputManager(null);
  input.applyRemoteState(codesToMask(["KeyJ"]), 0, 1);
  input.applyRemoteState(codesToMask(["KeyK", "ArrowLeft"]), -1, 2);
  input.setCoopMode(true);
  input.applyRemoteState(codesToMask(["KeyJ"]), 0, 1);
  input.applyRemoteState(codesToMask(["KeyK", "ArrowLeft"]), -1, 2);

  assert.equal(input.isDown("KeyK"), false, "phone 2's kick no longer belongs to P1");
  assert.equal(input.p2.isDown("ArrowLeft"), true, "phone 2's held direction moves P2");
  assert.equal(input.p2.remoteSprintDir, -1);
  assert.equal(input.isPressed("KeyJ") || input.p2.isPressed("KeyK"), false, "held buttons are not fresh presses");

  // A keyboard key P1 shares with phone 2 must still release
  input.onKeyDown({ code: "KeyK", repeat: false });
  input.onKeyUp({ code: "KeyK" });
  assert.equal(input.isDown("KeyK"), false);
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

test("padProtocol encodes and decodes live 6-byte HUD telemetry packets", () => {
  const buf = encodeTelemetry({
    hpPct: 24.4,
    superPct: 100,
    weaponKind: "pistol",
    weaponCount: 4,
    inGame: true,
    grabbing: true,
    parryActive: true,
  });
  assert.equal(buf.length, 6);
  assert.equal(buf[0], MSG_TELEMETRY);
  assert.deepEqual(decodeTelemetry(buf), {
    hpPct: 24,
    superPct: 100,
    weaponKind: "pistol",
    weaponCount: 4,
    inGame: true,
    lowHp: true,
    superReady: true,
    grabbing: true,
    parryActive: true,
  });

  // Unarmed / title screen resets cleanly and invalid buffers return null
  const idle = decodeTelemetry(encodeTelemetry({ inGame: false, hpPct: 100, superPct: 0 }));
  assert.equal(idle.inGame, false);
  assert.equal(idle.weaponKind, null);
  assert.equal(idle.lowHp, false);
  assert.equal(idle.superReady, false);
  assert.equal(decodeTelemetry(new Uint8Array([MSG_TELEMETRY, 1, 2])), null);
});

test("pad_server relays and caches live telemetry, and RemoteGamepad rewrites localhost QR to LAN URL", async () => {
  const srv = await startPadServer({ port: 0, host: "127.0.0.1" });
  const base = `ws://127.0.0.1:${srv.port}/ws`;
  const host = new WebSocket(`${base}?role=host`);
  host.binaryType = "arraybuffer";
  await waitOpen(host);

  // Send telemetry BEFORE a phone joins; late-joining phone receives cached snapshot after MSG_STATUS
  const sample = encodeTelemetry({ hpPct: 68, superPct: 100, weaponKind: "lid", weaponCount: 2, inGame: true });
  host.send(sample);
  await new Promise((r) => setTimeout(r, 30));

  const pad = new WebSocket(`${base}?role=pad`);
  pad.binaryType = "arraybuffer";
  const inbox = [];
  const gotTwo = new Promise((resolve) => {
    pad.addEventListener("message", (ev) => {
      inbox.push(new Uint8Array(ev.data));
      if (inbox.length >= 2) resolve();
    });
  });
  await waitOpen(pad);
  await gotTwo;
  assert.deepEqual([...inbox[0]], [MSG_STATUS, 1]);
  assert.equal(inbox[1][0], MSG_TELEMETRY);
  assert.equal(decodeTelemetry(inbox[1]).superReady, true);
  assert.equal(decodeTelemetry(inbox[1]).weaponKind, "lid");

  // Health endpoint grants loopback CORS for the local dev server
  const healthRes = await fetch(`http://127.0.0.1:${srv.port}/health`, {
    headers: { Origin: "http://127.0.0.1:8124" },
  });
  assert.equal(healthRes.headers.get("access-control-allow-origin"), "http://127.0.0.1:8124");

  // RemoteGamepad smart localhost QR rewrite: swaps 127.0.0.1 -> LAN IP when pad_server is online
  const rg = new RemoteGamepad(new InputManager(null), { autoConnectLocal: false });
  rg.rtcHost = { roomCode: "K7M4P2", pairUrl: "http://127.0.0.1:8124/pad/?r=K7M4P2", state: "waiting", connected: false, destroy() {} };
  assert.equal(rg.getPairInfo().isLocalOnly, true);
  rg.lanUrl = "http://192.168.15.85:8125/pad/";
  const upgraded = rg.getPairInfo();
  assert.equal(upgraded.isLocalOnly, false);
  assert.equal(upgraded.pairUrl, "http://192.168.15.85:8125/pad/?r=K7M4P2");
  rg.destroy();

  pad.close();
  host.close();
  await srv.close();
});

test("LAN phones: the game notices one joining, and still obeys it after its page reloads", async () => {
  const srv = await startPadServer({ port: 0, host: "127.0.0.1" });
  const input = new InputManager(null);
  const rg = new RemoteGamepad(input, { port: srv.port, autoConnectLocal: true });
  const until = async (label, ok) => {
    for (let i = 0; i < 100 && !ok(); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(ok(), label);
  };
  const joinPhone = async (slot) => {
    const ws = new WebSocket(`ws://127.0.0.1:${srv.port}/ws?role=pad&slot=${slot}`);
    await waitOpen(ws);
    return ws;
  };
  try {
    await until("game linked to the bridge", () => rg.slots[1].connected && rg.slots[2].connected);
    assert.equal(rg.connectedCount, 0);

    const counts = [];
    rg.onChange((info) => counts.push(info.connectedCount));
    const phone = await joinPhone(2);
    await until("phone 2 counts as connected", () => rg.isSlotConnected(2));
    assert.equal(rg.isSlotConnected(1), false);
    assert.equal(counts.at(-1), 1, "scenes hear about it, which is what triggers drop-in");

    phone.send(encodePadState(CODE_TO_BIT.KeyJ, 0, 90));
    await until("press arrives", () => input.isDown("KeyJ"));
    phone.close();
    await until("phone 2 counts as gone", () => !rg.isSlotConnected(2));
    assert.equal(input.isDown("KeyJ"), false, "nothing stays pressed");

    const reloaded = await joinPhone(2); // a fresh page numbers its packets from 1 again
    reloaded.send(encodePadState(CODE_TO_BIT.KeyK, 0, 1));
    await until("press after the reload arrives", () => input.isDown("KeyK"));
    reloaded.close();
  } finally {
    rg.destroy();
    await srv.close();
  }
});

test("Dual-Phone 2P pad bridge: distinct P1/P2 QR URLs, isolated LAN slot relay, and independent telemetry", async () => {
  // P2 URL includes &p=2 and parses back with slot: 2
  const p2Url = buildPadUrl("R9X2Q7", "https://yerevan-hood.vercel.app/", 2);
  assert.equal(p2Url, "https://yerevan-hood.vercel.app/pad/?r=R9X2Q7&p=2");
  assert.deepEqual(extractRoomFromQr(p2Url), { mode: "webrtc", roomCode: "R9X2Q7", url: p2Url, slot: 2 });
  assert.ok(encodeQr(p2Url).length <= 33, "P2 pad URL fits cleanly in QR V3/V4");

  // Dual-slot RemoteGamepad generates two distinct room codes and rotates each independently
  const input = new InputManager(null);
  input.setCoopMode(true);
  const rg = new RemoteGamepad(input, { autoConnectLocal: false });
  const dual = rg.startDualP2P();
  assert.ok(dual.p1.roomCode.length === 6 && dual.p2.roomCode.length === 6);
  assert.notEqual(dual.p1.roomCode, dual.p2.roomCode, "P1 and P2 receive distinct room codes");
  const prevP1 = dual.p1.roomCode;
  const afterRegen = rg.regenerateRoom(2);
  assert.equal(afterRegen.p1.roomCode, prevP1, "regenerating P2 room keeps P1 room untouched");
  assert.notEqual(afterRegen.p2.roomCode, prevP1);
  rg.destroy();

  // Dual-slot LAN pad_server isolates P1 & P2 states and per-slot telemetry cleanly
  const srv = await startPadServer({ port: 0, host: "127.0.0.1" });
  const base = `ws://127.0.0.1:${srv.port}/ws`;
  const host1 = new WebSocket(`${base}?role=host&slot=1`);
  const host2 = new WebSocket(`${base}?role=host&slot=2`);
  host1.binaryType = "arraybuffer";
  host2.binaryType = "arraybuffer";
  await Promise.all([waitOpen(host1), waitOpen(host2)]);

  const pad1 = new WebSocket(`${base}?role=pad&slot=1`);
  const pad2 = new WebSocket(`${base}?role=pad&slot=2`);
  pad1.binaryType = "arraybuffer";
  pad2.binaryType = "arraybuffer";
  const st1P = nextMessage(pad1);
  const st2P = nextMessage(pad2);
  await Promise.all([waitOpen(pad1), waitOpen(pad2)]);
  assert.deepEqual([...(await st1P)], [MSG_STATUS, 1]);
  assert.deepEqual([...(await st2P)], [MSG_STATUS, 1]);

  // Phone 1 sends Punch -> Host 1 receives; Phone 2 sends Kick -> Host 2 receives
  const h1StateP = nextMessage(host1, MSG_STATE);
  const h2StateP = nextMessage(host2, MSG_STATE);
  pad1.send(encodePadState(CODE_TO_BIT.KeyJ, 1));
  pad2.send(encodePadState(CODE_TO_BIT.KeyK, -1));
  assert.deepEqual(decodePadState(await h1StateP), { mask: CODE_TO_BIT.KeyJ, sprintDir: 1 });
  assert.deepEqual(decodePadState(await h2StateP), { mask: CODE_TO_BIT.KeyK, sprintDir: -1 });

  // Independent telemetry: P1 gets HP=90/stick, P2 gets HP=45/pistol
  const p1TelP = nextMessage(pad1);
  const p2TelP = nextMessage(pad2);
  host1.send(encodeTelemetry({ hpPct: 90, superPct: 20, weaponKind: "stick", weaponCount: 5, inGame: true }));
  host2.send(encodeTelemetry({ hpPct: 45, superPct: 100, weaponKind: "pistol", weaponCount: 3, inGame: true }));
  const t1 = decodeTelemetry(await p1TelP);
  const t2 = decodeTelemetry(await p2TelP);
  assert.equal(t1.hpPct, 90);
  assert.equal(t1.weaponKind, "stick");
  assert.equal(t2.hpPct, 45);
  assert.equal(t2.weaponKind, "pistol");
  assert.equal(t2.superReady, true);

  // Health reports both slots accurately
  const health = await (await fetch(`http://127.0.0.1:${srv.port}/health`)).json();
  assert.deepEqual(health.padsBySlot, { 1: 1, 2: 1 });

  pad1.close();
  pad2.close();
  host1.close();
  host2.close();
  await srv.close();
});

test("Unordered UDP seq deduplication drops stale/duplicate packets, wraps at 255->0, and ignores keepalive", () => {
  // 5-byte seq encoding & modular 8-bit wraparound
  const p0 = encodePadState(CODE_TO_BIT.KeyJ, 0, 255);
  assert.equal(p0.length, 5);
  assert.deepEqual(decodePadState(p0), { mask: CODE_TO_BIT.KeyJ, sprintDir: 0, seq: 255 });
  assert.equal(isNewerSeq(0, 255), true, "wrap 255 -> 0 is newer");
  assert.equal(isNewerSeq(255, 0), false, "stale 255 after 0 is rejected");
  assert.equal(isNewerSeq(10, 10), false, "duplicate seq is rejected");

  const ka = encodeKeepalive();
  assert.equal(ka.length, 1);
  assert.equal(ka[0], MSG_KEEPALIVE);

  // RemoteGamepad applies newer seq, rejects out-of-order stale release, ignores duplicate & keepalive
  const input = new InputManager(null);
  const rg = new RemoteGamepad(input, { autoConnectLocal: false });

  rg.handleBinaryPacket(encodePadState(CODE_TO_BIT.KeyJ, 0, 10), 1);
  assert.equal(input.isDown("KeyJ"), true);
  assert.equal(input.isPressed("KeyJ"), true);
  input.update();

  // Duplicate 12ms shadow copy (same seq=10) must not re-fire justPressed
  rg.handleBinaryPacket(encodePadState(CODE_TO_BIT.KeyJ, 0, 10), 1);
  assert.equal(input.isPressed("KeyJ"), false);

  // Out-of-order stale release (seq=9 < 10) must NOT release held KeyJ
  rg.handleBinaryPacket(encodePadState(0, 0, 9), 1);
  assert.equal(input.isDown("KeyJ"), true, "stale older packet cannot clobber newer held button");

  // Keepalive 1-byte packet is silently ignored without disturbing input
  rg.handleBinaryPacket(encodeKeepalive(), 1);
  assert.equal(input.isDown("KeyJ"), true);

  // Newer release (seq=11) applies immediately
  rg.handleBinaryPacket(encodePadState(0, 0, 11), 1);
  assert.equal(input.isDown("KeyJ"), false);
  rg.destroy();
});
