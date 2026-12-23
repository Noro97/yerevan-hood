import { MSG_STATE, MSG_STATUS, MSG_KEEPALIVE, decodePadState, isNewerSeq, encodeRumble, encodeTelemetry } from "./padProtocol.js";
import { PadRtcHost, generateRoomCode, normalizeRoomCode } from "./padRtc.js";

const DEFAULT_PAD_PORT = 8125;
const RECONNECT_MS = 2500;
const TELEMETRY_INTERVAL_MS = 75;
const SLOT_KEYS = {
  1: { room: "yerevan_hood_pad_room_v1", paired: "yerevan_hood_pad_paired_v1" },
  2: { room: "yerevan_hood_pad_room_p2_v1", paired: "yerevan_hood_pad_paired_p2_v1" },
};
const LOOPBACK_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;

function readStorage(key) {
  if (typeof globalThis.window === "undefined") return null;
  try { return globalThis.window.localStorage?.getItem(key) ?? null; } catch { return null; }
}

function writeStorage(key, val) {
  if (typeof globalThis.window === "undefined") return;
  try { globalThis.window.localStorage?.setItem(key, val); } catch { /* ignore private mode */ }
}

function makeSlotState(slot) {
  return {
    slot,
    ws: null,
    retryTimer: null,
    connected: false,
    lanPads: 0,
    rtcHost: null,
    lastSeq: null,
    lastRumbleAt: 0,
    lastTelemetryAt: 0,
    lastTelemetryKey: "",
    lastTelemetryFlags: -1,
    lastTelemetryPacket: null,
  };
}

/**
 * Unified dual-slot desktop phone-gamepad receiver (Player 1 & Player 2 phones simultaneously)
 * supporting BOTH:
 *  1) Local LAN WebSocket bridge (`npm run pad`, auto-connects silently on localhost/127.0.0.1)
 *  2) Online zero-server WebRTC P2P (`PadRtcHost`): keeps independent persistent room codes in
 *     `localStorage` for P1 and P2 so paired phones reconnect automatically on every visit.
 *
 * Disabled in `?test` and Studio so E2E replays and golden traces stay 100% deterministic.
 */
export class RemoteGamepad {
  constructor(input, { port = DEFAULT_PAD_PORT, autoConnectLocal = RemoteGamepad.shouldConnectLocal() } = {}) {
    this.input = input;
    this.port = port;
    this.closed = false;
    this.lanUrl = "";
    this.listeners = new Set();
    this.slots = {
      1: makeSlotState(1),
      2: makeSlotState(2),
    };

    if (autoConnectLocal) {
      this.connectLocal(1);
      this.connectLocal(2);
    }
    // Returning players who previously paired P1 / P2 phones auto-listen on their saved room codes
    if (RemoteGamepad.isEnabled()) {
      for (const slot of [1, 2]) {
        const keys = SLOT_KEYS[slot];
        if (readStorage(keys.paired) === "1") {
          const saved = normalizeRoomCode(readStorage(keys.room) || "");
          if (saved) this.startP2P(saved, slot);
        }
      }
    }
  }

  /** Backward-compatible aliases for Slot 1 (used by legacy callers & unit tests). */
  get rtcHost() { return this.slots[1].rtcHost; }
  set rtcHost(val) { this.slots[1].rtcHost = val; }
  get ws() { return this.slots[1].ws; }
  set ws(val) { this.slots[1].ws = val; }
  get connected() { return this.slots[1].connected || this.slots[2].connected; }
  set connected(val) { this.slots[1].connected = Boolean(val); }

  /** True when the desktop game may offer phone-gamepad pairing (never during `?test` / `?nopad`). */
  static isEnabled() {
    if (typeof window === "undefined") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.has("test") || params.has("nopad")) return false;
    return true;
  }

  /** True only on localhost/127.0.0.1 where `npm run pad` may be running locally. */
  static shouldConnectLocal() {
    if (!RemoteGamepad.isEnabled()) return false;
    const host = window.location.hostname;
    return host === "127.0.0.1" || host === "localhost";
  }

  /** Legacy alias kept for compatibility. */
  static shouldConnect() {
    return RemoteGamepad.shouldConnectLocal();
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    const info = this.getPairInfo();
    for (const fn of this.listeners) fn(info);
  }

  isSlotConnected(slot = 1) {
    const s = this.slots[slot === 2 ? 2 : 1];
    return Boolean(s.rtcHost?.connected || s.lanPads > 0);
  }

  get connectedCount() {
    return (this.isSlotConnected(1) ? 1 : 0) + (this.isSlotConnected(2) ? 1 : 0);
  }

  get isPhoneConnected() {
    return this.connectedCount > 0;
  }

  get status() {
    return this.getSlotStatus(1);
  }

  getSlotStatus(slot = 1) {
    const s = this.slots[slot === 2 ? 2 : 1];
    if (s.rtcHost?.connected || s.lanPads > 0) return "connected";
    if (s.rtcHost) return s.rtcHost.state;
    return "idle";
  }

  getSlotInfo(slot = 1) {
    const idx = slot === 2 ? 2 : 1;
    const s = this.slots[idx];
    const roomCode = s.rtcHost?.roomCode ?? "";
    let pairUrl = s.rtcHost?.pairUrl ?? "";
    if (pairUrl && roomCode && LOOPBACK_URL_RE.test(pairUrl) && this.lanUrl && !LOOPBACK_URL_RE.test(this.lanUrl)) {
      try {
        const u = new URL(this.lanUrl);
        u.searchParams.set("r", roomCode);
        if (idx === 2) u.searchParams.set("p", "2");
        pairUrl = u.toString();
      } catch { /* keep default */ }
    }
    return {
      slot: idx,
      roomCode,
      pairUrl,
      lanUrl: this.lanUrl,
      isLocalOnly: Boolean(pairUrl && LOOPBACK_URL_RE.test(pairUrl)),
      status: this.getSlotStatus(idx),
      isPhoneConnected: this.isSlotConnected(idx),
      lanBridgeOnline: s.connected,
    };
  }

  getPairInfo() {
    const p1 = this.getSlotInfo(1);
    const p2 = this.getSlotInfo(2);
    return {
      ...p1,
      isPhoneConnected: p1.isPhoneConnected || p2.isPhoneConnected,
      connectedCount: (p1.isPhoneConnected ? 1 : 0) + (p2.isPhoneConnected ? 1 : 0),
      p1,
      p2,
    };
  }

  /** Lazily opens the WebRTC P2P host room for `slot` (1 or 2). */
  startP2P(explicitCode = null, slot = 1) {
    const idx = slot === 2 ? 2 : 1;
    if (this.closed) return this.getPairInfo();
    const s = this.slots[idx];
    if (!s.rtcHost) {
      const keys = SLOT_KEYS[idx];
      const otherCode = this.slots[idx === 1 ? 2 : 1].rtcHost?.roomCode ?? "";
      let roomCode = normalizeRoomCode(explicitCode || readStorage(keys.room) || "");
      if (!roomCode || roomCode === otherCode) {
        do { roomCode = generateRoomCode(); } while (roomCode === otherCode);
      }
      writeStorage(keys.room, roomCode);
      s.rtcHost = new PadRtcHost({
        roomCode,
        slot: idx,
        onBinary: (bytes) => this.handleBinaryPacket(bytes, idx),
        onStateChange: (state) => {
          s.lastSeq = null;
          if (state === "connected") {
            writeStorage(keys.paired, "1");
            if (s.lastTelemetryPacket) s.rtcHost?.sendBinary(s.lastTelemetryPacket);
          } else if (s.lanPads <= 0) {
            this.input.clearRemote(idx);
          }
          this.notify();
        },
      });
      this.notify();
    }
    return this.getPairInfo();
  }

  /** Ensures BOTH Player 1 & Player 2 WebRTC P2P rooms are active for the Dual-Phone modal. */
  startDualP2P() {
    this.startP2P(null, 1);
    this.startP2P(null, 2);
    return this.getPairInfo();
  }

  /** Rotates to a brand-new personal room code for `slot` (1 or 2). */
  regenerateRoom(slot = 1) {
    const idx = slot === 2 ? 2 : 1;
    if (this.closed) return this.getPairInfo();
    const s = this.slots[idx];
    s.rtcHost?.destroy();
    s.rtcHost = null;
    if (s.lanPads <= 0) this.input.clearRemote(idx);
    const otherCode = this.slots[idx === 1 ? 2 : 1].rtcHost?.roomCode ?? "";
    let fresh = generateRoomCode();
    while (fresh === otherCode) fresh = generateRoomCode();
    writeStorage(SLOT_KEYS[idx].room, fresh);
    return this.startP2P(fresh, idx);
  }

  /** `ordered`: the transport can't reorder or repeat packets, so their numbering (which a reloaded phone restarts) is ignored. */
  handleBinaryPacket(bytes, slot = 1, { ordered = false } = {}) {
    if (!bytes || !bytes.length || bytes[0] === MSG_KEEPALIVE) return;
    if (bytes.length < 4 || bytes[0] !== MSG_STATE) return;
    const state = decodePadState(bytes);
    if (!state) return;
    const idx = slot === 2 ? 2 : 1;
    const s = this.slots[idx];
    if (state.seq !== undefined && !ordered) {
      if (!isNewerSeq(state.seq, s.lastSeq)) return;
      s.lastSeq = state.seq;
    }
    // InputManager decides which player this phone drives (phone 2 falls back to P1 in solo).
    this.input.applyRemoteState(state.mask, state.sprintDir, idx);
  }

  connectLocal(slot = 1) {
    const idx = slot === 2 ? 2 : 1;
    if (this.closed || typeof WebSocket === "undefined") return;
    const s = this.slots[idx];
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?role=host&slot=${idx}`);
      ws.binaryType = "arraybuffer";
      s.ws = ws;

      ws.addEventListener("open", () => {
        s.connected = true;
        s.lastSeq = null;
        if (s.lastTelemetryPacket) {
          try { ws.send(s.lastTelemetryPacket); } catch { /* ignore */ }
        }
        if (idx === 1) this.fetchLanInfo();
        this.notify();
      });
      ws.addEventListener("message", (ev) => {
        if (!(ev.data instanceof ArrayBuffer)) return;
        const bytes = new Uint8Array(ev.data);
        if (bytes[0] === MSG_STATUS) this.setLanPads(idx, bytes[1] ?? 0);
        else this.handleBinaryPacket(bytes, idx, { ordered: true });
      });
      ws.addEventListener("close", () => {
        s.connected = false;
        s.lanPads = 0;
        s.lastSeq = null;
        s.ws = null;
        if (idx === 1 && !this.slots[2].connected) this.lanUrl = "";
        if (!s.rtcHost?.connected) this.input.clearRemote(idx);
        this.notify();
        if (!this.closed) {
          s.retryTimer = setTimeout(() => this.connectLocal(idx), RECONNECT_MS);
        }
      });
      ws.addEventListener("error", () => {
        // Close event follows and schedules a quiet reconnect
      });
    } catch {
      if (!this.closed) {
        s.retryTimer = setTimeout(() => this.connectLocal(idx), RECONNECT_MS);
      }
    }
  }

  /** The bridge reports how many phones hold this slot whenever one joins or leaves. */
  setLanPads(idx, count) {
    const s = this.slots[idx];
    if (s.lanPads === count) return;
    s.lanPads = count;
    this.notify();
  }

  /** Reads the LAN phone controller URL from `npm run pad`. */
  async fetchLanInfo() {
    if (this.closed || typeof fetch === "undefined") return;
    try {
      const res = await fetch(`http://127.0.0.1:${this.port}/health`, { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (!this.closed && typeof data?.lanUrl === "string" && data.lanUrl !== this.lanUrl) {
        this.lanUrl = data.lanUrl;
        this.notify();
      }
    } catch { /* ignore when pad server has no health endpoint */ }
  }

  /** Streams compact 6-byte player telemetry (HP%, Super%, weapon, flags) to a specific phone slot (1 or 2). */
  sendTelemetry(state, slot = 1) {
    if (slot === "all") {
      this.sendTelemetry(state, 1);
      this.sendTelemetry(state, 2);
      return;
    }
    const idx = slot === 2 ? 2 : 1;
    const s = this.slots[idx];
    const packet = encodeTelemetry(state);
    const key = `${packet[1]}|${packet[2]}|${packet[3]}|${packet[4]}|${packet[5]}`;
    const critical = packet[5] !== s.lastTelemetryFlags || packet[3] !== (s.lastTelemetryPacket?.[3] ?? -1) || packet[1] === 0;
    s.lastTelemetryPacket = packet;
    if (key === s.lastTelemetryKey) return;

    const hasWs = s.ws && s.ws.readyState === 1;
    const hasRtc = Boolean(s.rtcHost?.connected);
    if (!hasWs && !hasRtc) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!critical && now - s.lastTelemetryAt < TELEMETRY_INTERVAL_MS) return;

    s.lastTelemetryKey = key;
    s.lastTelemetryFlags = packet[5];
    s.lastTelemetryAt = now;
    if (hasWs) {
      try { s.ws.send(packet); } catch { /* ignore transient close */ }
    }
    if (hasRtc) {
      s.rtcHost.sendBinary(packet);
    }
  }

  /** Sends a lightweight haptic/LED pulse (1 = hit, 2 = heavy/KO) back to connected phone(s). */
  rumble(intensity = 1, slot = "all") {
    const targets = slot === 1 ? [1] : slot === 2 ? [2] : [1, 2];
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const packet = encodeRumble(intensity);
    for (const idx of targets) {
      const s = this.slots[idx];
      const hasWs = s.ws && s.ws.readyState === 1;
      const hasRtc = Boolean(s.rtcHost?.connected);
      if (!hasWs && !hasRtc) continue;
      if (now - s.lastRumbleAt < 90) continue;
      s.lastRumbleAt = now;
      if (hasWs) {
        try { s.ws.send(packet); } catch { /* ignore transient close */ }
      }
      if (hasRtc) {
        s.rtcHost.sendBinary(packet);
      }
    }
  }

  destroy() {
    this.closed = true;
    this.listeners.clear();
    this.input.clearRemote();
    for (const idx of [1, 2]) {
      const s = this.slots[idx];
      clearTimeout(s.retryTimer);
      s.retryTimer = null;
      s.rtcHost?.destroy();
      s.rtcHost = null;
      try { s.ws?.close(); } catch { /* ignore */ }
      s.ws = null;
    }
  }
}
