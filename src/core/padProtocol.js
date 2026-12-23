/**
 * Ultra-low-latency binary protocol shared by the phone gamepad (pad/pad.js),
 * LAN WebSocket bridge (scripts/pad_server.mjs), and desktop game (RemoteGamepad.js).
 * Pure ES module with zero DOM/Node dependencies.
 */

export const MSG_STATE = 0x01;  // [0x01, maskLo, maskHi, sprintByte, (optional) seq] (4 or 5 bytes)
export const MSG_PING = 0x02;   // [0x02, t0, t1, t2, t3] (5 bytes, uint32 LE ms)
export const MSG_PONG = 0x03;   // [0x03, t0, t1, t2, t3] (5 bytes, echoed timestamp)
export const MSG_RUMBLE = 0x04;    // [0x04, intensity] (2 bytes: 1 = light, 2 = heavy/KO)
export const MSG_STATUS = 0x05;    // [0x05, peers] (2 bytes; to a phone: 1 = game linked, 0 = waiting; LAN bridge to the game: phones in its slot)
export const MSG_TELEMETRY = 0x06; // [0x06, hpPct, superPct, weaponId, weaponCount, flags] (6 bytes)
export const MSG_KEEPALIVE = 0x07; // [0x07] (1 byte — keeps phone Wi-Fi radio out of Power Save sleep)

export const WEAPON_KINDS = [null, "stick", "bottle", "pistol", "lid", "brick"];
export const WEAPON_TO_ID = { stick: 1, bottle: 2, pistol: 3, lid: 4, brick: 5 };

export const TEL_IN_GAME = 1;
export const TEL_LOW_HP = 2;
export const TEL_SUPER_READY = 4;
export const TEL_GRABBING = 8;
export const TEL_PARRY = 16;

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

/**
 * Encodes full button bitmask + sprint direction (-1 | 0 | 1) into 4 bytes,
 * or 5 bytes when an 8-bit wrapping sequence number (`seq`) is provided for unordered UDP.
 */
export function encodePadState(mask = 0, sprintDir = 0, seq = null) {
  const m = mask & 0x7fff;
  const s = sprintDir < 0 ? 2 : sprintDir > 0 ? 1 : 0;
  if (seq === null || seq === undefined) {
    return new Uint8Array([MSG_STATE, m & 0xff, (m >> 8) & 0xff, s]);
  }
  return new Uint8Array([MSG_STATE, m & 0xff, (m >> 8) & 0xff, s, seq & 0xff]);
}

/** Decodes a 4- or 5-byte MSG_STATE buffer; returns null if invalid. */
export function decodePadState(bytes) {
  if (!bytes || bytes.length < 4 || bytes[0] !== MSG_STATE) return null;
  const mask = (bytes[1] | (bytes[2] << 8)) & 0x7fff;
  const sprintDir = bytes[3] === 2 ? -1 : bytes[3] === 1 ? 1 : 0;
  return bytes.length >= 5 ? { mask, sprintDir, seq: bytes[4] } : { mask, sprintDir };
}

/** Modular 8-bit sequence freshness check (drops stale/duplicate unordered UDP frames). */
export function isNewerSeq(seq, lastSeq) {
  if (lastSeq === null || lastSeq === undefined) return true;
  const diff = (seq - lastSeq) & 0xff;
  return diff > 0 && diff < 128;
}

const KEEPALIVE_PKT = new Uint8Array([MSG_KEEPALIVE]);
export function encodeKeepalive() {
  return KEEPALIVE_PKT;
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

export function encodeStatus(peers) {
  return new Uint8Array([MSG_STATUS, Math.min(255, Number(peers))]);
}

/** Encodes live player HUD state (HP%, Super%, held weapon, combat flags) into 6 binary bytes. */
export function encodeTelemetry({
  hpPct = 0,
  superPct = 0,
  weaponKind = null,
  weaponCount = 0,
  inGame = false,
  lowHp = false,
  superReady = false,
  grabbing = false,
  parryActive = false,
} = {}) {
  const hp = Math.max(0, Math.min(100, Math.round(hpPct)));
  const sup = Math.max(0, Math.min(100, Math.round(superPct)));
  const wId = WEAPON_TO_ID[weaponKind] ?? 0;
  const wCnt = wId ? Math.max(0, Math.min(255, weaponCount | 0)) : 0;
  let flags = 0;
  if (inGame) flags |= TEL_IN_GAME;
  if (lowHp || (inGame && hp > 0 && hp <= 30)) flags |= TEL_LOW_HP;
  if (superReady || sup >= 100) flags |= TEL_SUPER_READY;
  if (grabbing) flags |= TEL_GRABBING;
  if (parryActive) flags |= TEL_PARRY;
  return new Uint8Array([MSG_TELEMETRY, hp, sup, wId, wCnt, flags]);
}

/** Decodes a 6-byte MSG_TELEMETRY packet; returns null if invalid. */
export function decodeTelemetry(bytes) {
  if (!bytes || bytes.length < 6 || bytes[0] !== MSG_TELEMETRY) return null;
  const hpPct = Math.min(100, bytes[1]);
  const superPct = Math.min(100, bytes[2]);
  const weaponKind = WEAPON_KINDS[bytes[3]] ?? null;
  const weaponCount = weaponKind ? bytes[4] : 0;
  const flags = bytes[5];
  return {
    hpPct,
    superPct,
    weaponKind,
    weaponCount,
    inGame: Boolean(flags & TEL_IN_GAME),
    lowHp: Boolean(flags & TEL_LOW_HP),
    superReady: Boolean(flags & TEL_SUPER_READY),
    grabbing: Boolean(flags & TEL_GRABBING),
    parryActive: Boolean(flags & TEL_PARRY),
  };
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
