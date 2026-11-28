/**
 * Ultra-low-latency binary protocol shared by the phone gamepad (pad/pad.js),
 * LAN WebSocket bridge (scripts/pad_server.mjs), and desktop game (RemoteGamepad.js).
 * Pure ES module with zero DOM/Node dependencies.
 */

export const MSG_STATE = 0x01;  // [0x01, maskLo, maskHi, sprintByte] (4 bytes)
export const MSG_PING = 0x02;   // [0x02, t0, t1, t2, t3] (5 bytes, uint32 LE ms)
export const MSG_PONG = 0x03;   // [0x03, t0, t1, t2, t3] (5 bytes, echoed timestamp)
export const MSG_RUMBLE = 0x04; // [0x04, intensity] (2 bytes: 1 = light, 2 = heavy/KO)
export const MSG_STATUS = 0x05; // [0x05, hostConnected] (2 bytes: 0 = waiting, 1 = linked)

export const PAD_CODES = [
  "ArrowUp",    // bit 0
  "ArrowDown",  // bit 1
  "ArrowLeft",  // bit 2
  "ArrowRight", // bit 3
  "KeyJ",       // bit 4  — punch / fire / confirm
  "KeyK",       // bit 5  — kick / back
  "Space",      // bit 6  — jump / confirm
  "KeyE",       // bit 7  — throw weapon
  "KeyL",       // bit 8  — dodge roll
  "KeyU",       // bit 9  — lightning super
  "Escape",     // bit 10 — pause / resume
  "KeyR",       // bit 11 — restart
  "KeyM",       // bit 12 — sfx mute
  "KeyB",       // bit 13 — music mute
  "Enter",      // bit 14 — menu confirm
];

export const CODE_TO_BIT = Object.fromEntries(PAD_CODES.map((code, i) => [code, 1 << i]));

/** Encodes full button bitmask + sprint direction (-1 | 0 | 1) into 4 binary bytes. */
export function encodePadState(mask = 0, sprintDir = 0) {
  const m = mask & 0x7fff;
  const s = sprintDir < 0 ? 2 : sprintDir > 0 ? 1 : 0;
  return new Uint8Array([MSG_STATE, m & 0xff, (m >> 8) & 0xff, s]);
}

/** Decodes a 4-byte MSG_STATE buffer; returns null if invalid. */
export function decodePadState(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== MSG_STATE) return null;
  const mask = (bytes[1] | (bytes[2] << 8)) & 0x7fff;
  const sprintDir = bytes[3] === 2 ? -1 : bytes[3] === 1 ? 1 : 0;
  return { mask, sprintDir };
}

export function encodePing(tsMs, type = MSG_PING) {
  const t = tsMs >>> 0;
  return new Uint8Array([type, t & 0xff, (t >>> 8) & 0xff, (t >>> 16) & 0xff, (t >>> 24) & 0xff]);
}

export function decodePingTime(bytes) {
  if (!bytes || bytes.length < 5) return null;
  return (bytes[1] | (bytes[2] << 8) | (bytes[3] << 16) | (bytes[4] << 24)) >>> 0;
}

export function encodeRumble(intensity = 1) {
  return new Uint8Array([MSG_RUMBLE, Math.max(0, Math.min(255, intensity | 0))]);
}

export function encodeStatus(hostConnected) {
  return new Uint8Array([MSG_STATUS, hostConnected ? 1 : 0]);
}

export function maskToCodes(mask) {
  const codes = new Set();
  for (let i = 0; i < PAD_CODES.length; i++) {
    if (mask & (1 << i)) codes.add(PAD_CODES[i]);
  }
  return codes;
}

export function codesToMask(codes) {
  let mask = 0;
  for (const code of codes) {
    const bit = CODE_TO_BIT[code];
    if (bit) mask |= bit;
  }
  return mask;
}
