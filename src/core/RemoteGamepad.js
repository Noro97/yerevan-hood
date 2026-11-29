import { MSG_STATE, decodePadState, encodeRumble } from "./padProtocol.js";
import { PadRtcHost } from "./padRtc.js";

const DEFAULT_PAD_PORT = 8125;
const RECONNECT_MS = 2500;

/**
 * Unified desktop phone-gamepad receiver supporting BOTH:
 *  1) Local LAN WebSocket bridge (`npm run pad`, auto-connects silently on localhost/127.0.0.1)
 *  2) Online zero-server WebRTC P2P (`PadRtcHost`, started on demand when the user opens the
 *     in-game QR pairing card on Vercel, GitHub Pages, or localhost).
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
    this.connected = false; // local LAN WS bridge connected
    this.rtcHost = null;
    this.listeners = new Set();

    if (autoConnectLocal) this.connectLocal();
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
    return {
      roomCode: this.rtcHost?.roomCode ?? "",
      pairUrl: this.rtcHost?.pairUrl ?? "",
      status: this.status,
      isPhoneConnected: this.isPhoneConnected,
      lanBridgeOnline: this.connected,
    };
  }

  /** Lazily opens the WebRTC P2P host room when the player clicks the in-game Phone Pad button. */
  startP2P() {
    if (this.closed) return this.getPairInfo();
    if (!this.rtcHost) {
      this.rtcHost = new PadRtcHost({
        onBinary: (bytes) => this.handleBinaryPacket(bytes),
        onStateChange: (state) => {
          if (state !== "connected") this.input.clearRemote();
          this.notify();
        },
      });
      this.notify();
    }
    return this.getPairInfo();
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
        this.notify();
      });
      ws.addEventListener("message", (ev) => {
        if (!(ev.data instanceof ArrayBuffer)) return;
        this.handleBinaryPacket(new Uint8Array(ev.data));
      });
      ws.addEventListener("close", () => {
        this.connected = false;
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
