import { MSG_STATE, decodePadState, encodeRumble, encodeTelemetry } from "./padProtocol.js";
import { PadRtcHost, generateRoomCode, normalizeRoomCode } from "./padRtc.js";

const DEFAULT_PAD_PORT = 8125;
const RECONNECT_MS = 2500;
const TELEMETRY_INTERVAL_MS = 75;
const ROOM_STORAGE_KEY = "yerevan_hood_pad_room_v1";
const PAIRED_STORAGE_KEY = "yerevan_hood_pad_paired_v1";
const LOOPBACK_URL_RE = /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/i;

function readStorage(key) {
  if (typeof globalThis.window === "undefined") return null;
  try { return globalThis.window.localStorage?.getItem(key) ?? null; } catch { return null; }
}

function writeStorage(key, val) {
  if (typeof globalThis.window === "undefined") return;
  try { globalThis.window.localStorage?.setItem(key, val); } catch { /* ignore private mode */ }
}

/**
 * Unified desktop phone-gamepad receiver supporting BOTH:
 *  1) Local LAN WebSocket bridge (`npm run pad`, auto-connects silently on localhost/127.0.0.1)
 *  2) Online zero-server WebRTC P2P (`PadRtcHost`): keeps a persistent personal room code in
 *     `localStorage` so an iPhone Home Screen PWA ("Hood Pad") reconnects automatically on every
 *     future visit with zero QR scanning or typing. New visitors who never paired trigger zero
 *     background network requests until they click the in-game Phone Pad button.
 *
 * Disabled in `?test` and Studio so E2E replays and golden traces stay 100% deterministic.
 */
export class RemoteGamepad {
  constructor(input, { port = DEFAULT_PAD_PORT, autoConnectLocal = RemoteGamepad.shouldConnectLocal() } = {}) {
    this.input = input;
    this.port = port;
    this.ws = null;
    this.closed = false;
    this.retryTimer = null;
    this.lastRumbleAt = 0;
    this.lastTelemetryAt = 0;
    this.lastTelemetryKey = "";
    this.lastTelemetryFlags = -1;
    this.lastTelemetryPacket = null;
    this.lanUrl = "";
    this.connected = false; // local LAN WS bridge connected
    this.rtcHost = null;
    this.listeners = new Set();

    if (autoConnectLocal) this.connectLocal();
    // Returning players who previously paired an iPhone PWA auto-listen on their saved personal room code
    if (RemoteGamepad.isEnabled() && readStorage(PAIRED_STORAGE_KEY) === "1") {
      const saved = normalizeRoomCode(readStorage(ROOM_STORAGE_KEY) || "");
      if (saved) this.startP2P(saved);
    }
  }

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

  get isPhoneConnected() {
    return Boolean(this.rtcHost?.connected);
  }

  get status() {
    if (this.rtcHost) return this.rtcHost.state;
    return "idle";
  }

  getPairInfo() {
    const roomCode = this.rtcHost?.roomCode ?? "";
    let pairUrl = this.rtcHost?.pairUrl ?? "";
    if (pairUrl && roomCode && LOOPBACK_URL_RE.test(pairUrl) && this.lanUrl && !LOOPBACK_URL_RE.test(this.lanUrl)) {
      try {
        const u = new URL(this.lanUrl);
        u.searchParams.set("r", roomCode);
        pairUrl = u.toString();
      } catch { /* keep default */ }
    }
    return {
      roomCode,
      pairUrl,
      lanUrl: this.lanUrl,
      isLocalOnly: Boolean(pairUrl && LOOPBACK_URL_RE.test(pairUrl)),
      status: this.status,
      isPhoneConnected: this.isPhoneConnected,
      lanBridgeOnline: this.connected,
    };
  }

  /** Lazily opens the WebRTC P2P host room using the saved personal room code (or generates one). */
  startP2P(explicitCode = null) {
    if (this.closed) return this.getPairInfo();
    if (!this.rtcHost) {
      const saved = normalizeRoomCode(explicitCode || readStorage(ROOM_STORAGE_KEY) || "");
      const roomCode = saved || generateRoomCode();
      writeStorage(ROOM_STORAGE_KEY, roomCode);
      this.rtcHost = new PadRtcHost({
        roomCode,
        onBinary: (bytes) => this.handleBinaryPacket(bytes),
        onStateChange: (state) => {
          if (state === "connected") {
            writeStorage(PAIRED_STORAGE_KEY, "1");
            if (this.lastTelemetryPacket) this.rtcHost?.sendBinary(this.lastTelemetryPacket);
          } else {
            this.input.clearRemote();
          }
          this.notify();
        },
      });
      this.notify();
    }
    return this.getPairInfo();
  }

  /** Rotates to a brand-new personal room code on demand. */
  regenerateRoom() {
    if (this.closed) return this.getPairInfo();
    this.rtcHost?.destroy();
    this.rtcHost = null;
    this.input.clearRemote();
    const fresh = generateRoomCode();
    writeStorage(ROOM_STORAGE_KEY, fresh);
    return this.startP2P(fresh);
  }

  handleBinaryPacket(bytes) {
    if (!bytes || bytes.length < 4 || bytes[0] !== MSG_STATE) return;
    const state = decodePadState(bytes);
    if (state) this.input.applyRemoteState(state.mask, state.sprintDir);
  }

  connectLocal() {
    if (this.closed || typeof WebSocket === "undefined") return;
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?role=host`);
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.addEventListener("open", () => {
        this.connected = true;
        if (this.lastTelemetryPacket) {
          try { ws.send(this.lastTelemetryPacket); } catch { /* ignore */ }
        }
        this.fetchLanInfo();
        this.notify();
      });
      ws.addEventListener("message", (ev) => {
        if (!(ev.data instanceof ArrayBuffer)) return;
        this.handleBinaryPacket(new Uint8Array(ev.data));
      });
      ws.addEventListener("close", () => {
        this.connected = false;
        this.lanUrl = "";
        this.ws = null;
        if (!this.rtcHost?.connected) this.input.clearRemote();
        this.notify();
        if (!this.closed) {
          this.retryTimer = setTimeout(() => this.connectLocal(), RECONNECT_MS);
        }
      });
      ws.addEventListener("error", () => {
        // Close event follows and schedules a quiet reconnect
      });
    } catch {
      if (!this.closed) {
        this.retryTimer = setTimeout(() => this.connectLocal(), RECONNECT_MS);
      }
    }
  }

  /** Reads the LAN phone controller URL from `npm run pad` so localhost QR codes stay scannable. */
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

  /** Streams compact 6-byte player telemetry (HP%, Super%, weapon, flags) to the connected phone. */
  sendTelemetry(state) {
    const packet = encodeTelemetry(state);
    const key = `${packet[1]}|${packet[2]}|${packet[3]}|${packet[4]}|${packet[5]}`;
    const critical = packet[5] !== this.lastTelemetryFlags || packet[3] !== (this.lastTelemetryPacket?.[3] ?? -1) || packet[1] === 0;
    this.lastTelemetryPacket = packet;
    if (key === this.lastTelemetryKey) return;

    const hasWs = this.ws && this.ws.readyState === 1;
    const hasRtc = Boolean(this.rtcHost?.connected);
    if (!hasWs && !hasRtc) return;

    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (!critical && now - this.lastTelemetryAt < TELEMETRY_INTERVAL_MS) return;

    this.lastTelemetryKey = key;
    this.lastTelemetryFlags = packet[5];
    this.lastTelemetryAt = now;
    if (hasWs) {
      try { this.ws.send(packet); } catch { /* ignore transient close */ }
    }
    if (hasRtc) {
      this.rtcHost.sendBinary(packet);
    }
  }

  /** Sends a lightweight haptic/LED pulse (1 = hit, 2 = heavy/KO) back to the connected phone. */
  rumble(intensity = 1) {
    const hasWs = this.ws && this.ws.readyState === 1;
    const hasRtc = Boolean(this.rtcHost?.connected);
    if (!hasWs && !hasRtc) return;
    const now = performance.now();
    if (now - this.lastRumbleAt < 90) return;
    this.lastRumbleAt = now;
    const packet = encodeRumble(intensity);
    if (hasWs) {
      try { this.ws.send(packet); } catch { /* ignore transient close */ }
    }
    if (hasRtc) {
      this.rtcHost.sendBinary(packet);
    }
  }

  destroy() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.listeners.clear();
    this.input.clearRemote();
    this.rtcHost?.destroy();
    this.rtcHost = null;
    try {
      this.ws?.close();
    } catch { /* ignore */ }
    this.ws = null;
  }
}
