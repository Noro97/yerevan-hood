import { MSG_STATE, decodePadState, encodeRumble } from "./padProtocol.js";

const DEFAULT_PAD_PORT = 8125;
const RECONNECT_MS = 2500;

/**
 * Silent desktop client for the local Wi-Fi phone gamepad microservice (`npm run pad`).
 * Connects only on localhost/127.0.0.1 outside `?test` and Studio so e2e replays stay deterministic.
 */
export class RemoteGamepad {
  constructor(input, { port = DEFAULT_PAD_PORT } = {}) {
    this.input = input;
    this.port = port;
    this.ws = null;
    this.closed = false;
    this.retryTimer = null;
    this.lastRumbleAt = 0;
    this.connected = false;
    this.connect();
  }

  static shouldConnect() {
    if (typeof window === "undefined") return false;
    const host = window.location.hostname;
    if (host !== "127.0.0.1" && host !== "localhost") return false;
    const params = new URLSearchParams(window.location.search);
    if (params.has("test") || params.has("nopad")) return false;
    return true;
  }

  connect() {
    if (this.closed || typeof WebSocket === "undefined") return;
    try {
      const ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws?role=host`);
      ws.binaryType = "arraybuffer";
      this.ws = ws;

      ws.addEventListener("open", () => {
        this.connected = true;
      });
      ws.addEventListener("message", (ev) => {
        if (!(ev.data instanceof ArrayBuffer)) return;
        const bytes = new Uint8Array(ev.data);
        if (bytes[0] !== MSG_STATE) return;
        const state = decodePadState(bytes);
        if (state) this.input.applyRemoteState(state.mask, state.sprintDir);
      });
      ws.addEventListener("close", () => {
        this.connected = false;
        this.ws = null;
        this.input.clearRemote();
        if (!this.closed) {
          this.retryTimer = setTimeout(() => this.connect(), RECONNECT_MS);
        }
      });
      ws.addEventListener("error", () => {
        // Close event follows and schedules a quiet reconnect
      });
    } catch {
      if (!this.closed) {
        this.retryTimer = setTimeout(() => this.connect(), RECONNECT_MS);
      }
    }
  }

  /** Sends a lightweight haptic/LED pulse (1 = hit, 2 = heavy/KO) back to the connected phone. */
  rumble(intensity = 1) {
    if (!this.ws || this.ws.readyState !== 1) return;
    const now = performance.now();
    if (now - this.lastRumbleAt < 90) return;
    this.lastRumbleAt = now;
    try {
      this.ws.send(encodeRumble(intensity));
    } catch { /* ignore transient close */ }
  }

  destroy() {
    this.closed = true;
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    this.input.clearRemote();
    try {
      this.ws?.close();
    } catch { /* ignore */ }
    this.ws = null;
  }
}
