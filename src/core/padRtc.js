/**
 * Zero-backend WebRTC DataChannel phone gamepad bridge (`PadRtcHost` + `PadRtcClient`).
 *
 * Pairing uses a single bundled-ICE Offer/Answer exchange (2 tiny HTTPS messages total) over
 * `ntfy.sh` SSE+POST with automatic fallback to `wss://tracker.openwebtorrent.com`. Once the
 * direct P2P `RTCDataChannel` opens (`ordered: true, maxRetransmits: 0` — zero head-of-line
 * blocking, zero stale out-of-order states), all binary `padProtocol.js` frames travel directly
 * Phone <-> Desktop over local Wi-Fi UDP (~3-8 ms latency) with zero cloud hop.
 */
import { MSG_PING, MSG_PONG, MSG_KEEPALIVE, encodeStatus } from "./padProtocol.js";

const ROOM_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous characters
const NTFY_BASE = "https://ntfy.sh";
const TRACKER_URL = "wss://tracker.openwebtorrent.com";
const ICE_SERVERS = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];
const ICE_GATHER_TIMEOUT_MS = 900;

/** Generates a random unambiguous room code (default 6 chars ≈ 30 bits entropy). */
export function generateRoomCode(len = 6) {
  const bytes = new Uint8Array(len);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < len; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = "";
  for (let i = 0; i < len; i++) out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  return out;
}

/** Normalizes a manually typed or URL room code to uppercase alphanumeric (4..12 chars). */
export function normalizeRoomCode(raw = "") {
  const clean = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  return clean.length >= 4 ? clean : "";
}

/**
 * Extracts a pairing target from a scanned QR code payload (in-game WebRTC URL, raw 6-char room code,
 * or local LAN `npm run pad` URL). Pure JS so it runs in both browser and Node unit tests.
 */
export function extractRoomFromQr(raw = "") {
  const text = String(raw || "").trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) {
    try {
      const u = new URL(text);
      const param = normalizeRoomCode(u.searchParams.get("r") || u.searchParams.get("room") || "");
      const pRaw = u.searchParams.get("p") || u.searchParams.get("slot");
      const slot = pRaw === "2" ? 2 : null;
      if (param) return slot ? { mode: "webrtc", roomCode: param, url: u.toString(), slot } : { mode: "webrtc", roomCode: param, url: u.toString() };
      if (u.protocol === "http:" && (u.pathname === "/" || u.pathname.startsWith("/pad"))) {
        return slot ? { mode: "lan", url: u.toString(), slot } : { mode: "lan", url: u.toString() };
      }
    } catch {
      return null;
    }
    return null;
  }
  const direct = normalizeRoomCode(text);
  if (direct && direct.length <= 8 && /^[A-Z0-9\s-]+$/i.test(text)) {
    return { mode: "webrtc", roomCode: direct };
  }
  return null;
}

/** Builds the scannable `/pad/?r=CODE` URL relative to the current game page (adds `&p=2` for Player 2). */
export function buildPadUrl(roomCode, baseHref = globalThis.location?.href ?? "https://yerevan-hood.vercel.app/", slot = 1) {
  const url = new URL("./pad/", baseHref);
  url.searchParams.set("r", roomCode);
  if (slot === 2) url.searchParams.set("p", "2");
  return url.toString();
}

export function signalTopicFor(roomCode) {
  return `yerevan-hood-pad-v1-${roomCode.toLowerCase()}`;
}

function trackerInfoHash(roomCode) {
  return `yhpad1${roomCode.toUpperCase()}`.padEnd(20, "0").slice(0, 20);
}

function randomSid() {
  return generateRoomCode(8).toLowerCase();
}

function waitIceGathering(pc, maxMs = ICE_GATHER_TIMEOUT_MS) {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      pc.removeEventListener("icegatheringstatechange", onState);
      resolve();
    };
    const onState = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    const timer = setTimeout(finish, maxMs);
    pc.addEventListener("icegatheringstatechange", onState);
  });
}

/** Minimal single-topic pub/sub over `ntfy.sh` SSE + POST (2 HTTP messages per pairing). */
class NtfySignal {
  constructor(topic, onMessage, onError) {
    this.topic = topic;
    this.onMessage = onMessage;
    this.onError = onError;
    this.closed = false;
    this.es = null;
    this.open();
  }

  open() {
    if (this.closed || typeof EventSource === "undefined") return;
    try {
      const es = new EventSource(`${NTFY_BASE}/${this.topic}/sse`);
      this.es = es;
      es.onmessage = (ev) => {
        if (this.closed) return;
        try {
          const envelope = JSON.parse(ev.data);
          if (envelope?.event !== "message" || !envelope.message) return;
          const payload = JSON.parse(envelope.message);
          this.onMessage(payload);
        } catch { /* ignore malformed/keepalive packets */ }
      };
      es.onerror = () => {
        if (!this.closed) this.onError?.();
      };
    } catch {
      this.onError?.();
    }
  }

  async send(payload) {
    if (this.closed) return false;
    try {
      const res = await fetch(`${NTFY_BASE}/${this.topic}`, {
        method: "POST",
        body: JSON.stringify(payload),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  close() {
    this.closed = true;
    try { this.es?.close(); } catch { /* ignore */ }
    this.es = null;
  }
}

/** Backup WebTorrent tracker signaling (single-offer / single-answer JSON over WSS). */
class TrackerSignal {
  constructor(roomCode, role, onOffer, onAnswer) {
    this.infoHash = trackerInfoHash(roomCode);
    this.peerId = `yh${role === "host" ? "h" : "p"}${randomSid()}`.padEnd(20, "0").slice(0, 20);
    this.role = role;
    this.onOffer = onOffer;
    this.onAnswer = onAnswer;
    this.ws = null;
    this.closed = false;
    this.pendingOffer = null;
    this.open();
  }

  open() {
    if (this.closed || typeof WebSocket === "undefined") return;
    try {
      const ws = new WebSocket(TRACKER_URL);
      this.ws = ws;
      ws.addEventListener("open", () => {
        if (this.closed) return;
        if (this.role === "host") {
          ws.send(JSON.stringify({
            action: "announce", info_hash: this.infoHash, peer_id: this.peerId,
            numwant: 1, uploaded: 0, downloaded: 0, left: 1,
          }));
        } else if (this.pendingOffer) {
          this.sendOffer(this.pendingOffer.sid, this.pendingOffer.sdp);
        }
      });
      ws.addEventListener("message", (ev) => {
        if (this.closed) return;
        try {
          const d = JSON.parse(ev.data);
          if (this.role === "host" && d.offer?.sdp && d.peer_id && d.offer_id) {
            this.onOffer?.({ sid: d.offer_id, peerId: d.peer_id, sdp: d.offer.sdp });
          } else if (this.role === "pad" && d.answer?.sdp && d.offer_id) {
            this.onAnswer?.({ sid: d.offer_id, sdp: d.answer.sdp });
          }
        } catch { /* ignore non-JSON */ }
      });
    } catch { /* optional fallback */ }
  }

  sendOffer(sid, sdp) {
    this.pendingOffer = { sid, sdp };
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify({
      action: "announce", info_hash: this.infoHash, peer_id: this.peerId,
      numwant: 1, uploaded: 0, downloaded: 0, left: 1,
      offers: [{ offer_id: sid, offer: { type: "offer", sdp } }],
    }));
    return true;
  }

  sendAnswer(sid, peerId, sdp) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    this.ws.send(JSON.stringify({
      action: "announce", info_hash: this.infoHash, peer_id: this.peerId,
      to_peer_id: peerId, offer_id: sid, answer: { type: "answer", sdp },
    }));
    return true;
  }

  close() {
    this.closed = true;
    try { this.ws?.close(); } catch { /* ignore */ }
    this.ws = null;
  }
}

/**
 * Desktop-side WebRTC P2P host. Listens on a room topic for incoming phone offers,
 * answers with bundled ICE, and relays binary `padProtocol.js` frames directly to the game.
 */
export class PadRtcHost {
  constructor({ roomCode = generateRoomCode(), baseHref, slot = 1, onBinary, onStateChange } = {}) {
    this.slot = slot === 2 ? 2 : 1;
    this.roomCode = normalizeRoomCode(roomCode) || generateRoomCode();
    this.pairUrl = buildPadUrl(this.roomCode, baseHref, this.slot);
    this.onBinary = onBinary ?? null;
    this.onStateChange = onStateChange ?? null;
    this.state = "waiting";
    this.pc = null;
    this.dc = null;
    this.activeSid = null;
    this.closed = false;

    const topic = signalTopicFor(this.roomCode);
    this.ntfy = new NtfySignal(topic, (msg) => {
      if (msg?.from === "pad" && msg.type === "offer" && msg.sdp && msg.sid) {
        this.handleOffer(msg.sid, msg.sdp, (answerSdp) => {
          this.ntfy?.send({ from: "host", sid: msg.sid, type: "answer", sdp: answerSdp });
        });
      }
    });
    this.tracker = new TrackerSignal(this.roomCode, "host", ({ sid, peerId, sdp }) => {
      this.handleOffer(sid, sdp, (answerSdp) => {
        this.tracker?.sendAnswer(sid, peerId, answerSdp);
      });
    }, null);
  }

  setState(next) {
    if (this.state === next) return;
    this.state = next;
    this.onStateChange?.(next);
  }

  get connected() {
    return this.dc?.readyState === "open";
  }

  teardownPeer() {
    const prevPc = this.pc;
    const prevDc = this.dc;
    this.pc = null;
    this.dc = null;
    try { prevDc?.close(); } catch { /* ignore */ }
    try { prevPc?.close(); } catch { /* ignore */ }
  }

  async handleOffer(sid, sdp, replyFn) {
    if (this.closed || typeof RTCPeerConnection === "undefined") return;
    if (sid === this.activeSid && this.pc) return; // deduplicate dual-channel offer
    this.activeSid = sid;
    this.teardownPeer();
    this.setState("connecting");

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;

    pc.ondatachannel = (ev) => {
      if (this.pc !== pc || this.closed) return;
      const dc = ev.channel;
      dc.binaryType = "arraybuffer";
      this.dc = dc;

      dc.onopen = () => {
        if (this.dc !== dc || this.closed) return;
        this.setState("connected");
        this.sendBinary(encodeStatus(true));
      };
      dc.onmessage = (msgEv) => {
        if (this.dc !== dc || this.closed) return;
        const raw = msgEv.data;
        if (!(raw instanceof ArrayBuffer)) return;
        const bytes = new Uint8Array(raw);
        if (!bytes.length) return;
        if (bytes[0] === MSG_KEEPALIVE) return;
        if (bytes[0] === MSG_PING && bytes.length >= 5) {
          const pong = new Uint8Array(bytes);
          pong[0] = MSG_PONG;
          this.sendBinary(pong);
          return;
        }
        this.onBinary?.(bytes);
      };
      const onDrop = () => {
        if (this.dc !== dc) return;
        this.dc = null;
        if (!this.closed) this.setState("waiting");
      };
      dc.onclose = onDrop;
      dc.onerror = onDrop;
    };

    pc.onconnectionstatechange = () => {
      if (this.pc !== pc || this.closed) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected" || pc.connectionState === "closed") {
        this.teardownPeer();
        this.setState("waiting");
      }
    };

    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await waitIceGathering(pc);
      if (this.pc === pc && !this.closed && pc.localDescription?.sdp) {
        replyFn(pc.localDescription.sdp);
      }
    } catch {
      if (this.pc === pc && !this.closed) {
        this.teardownPeer();
        this.setState("waiting");
      }
    }
  }

  sendBinary(bytes) {
    if (this.dc?.readyState !== "open") return false;
    try {
      this.dc.send(bytes);
      return true;
    } catch {
      return false;
    }
  }

  destroy() {
    this.closed = true;
    this.teardownPeer();
    this.ntfy?.close();
    this.tracker?.close();
    this.ntfy = null;
    this.tracker = null;
  }
}

/**
 * Phone-side WebRTC P2P client. Creates a low-latency partially-reliable `RTCDataChannel`,
 * sends a bundled-ICE offer over `ntfy.sh` + backup tracker, and auto-retries cleanly.
 */
export class PadRtcClient {
  constructor({ roomCode, onOpen, onMessage, onClose } = {}) {
    this.roomCode = normalizeRoomCode(roomCode);
    this.onOpen = onOpen ?? null;
    this.onMessage = onMessage ?? null;
    this.onClose = onClose ?? null;
    this.pc = null;
    this.dc = null;
    this.sid = null;
    this.closed = false;
    this.retryTimer = null;
    this.answerApplied = false;

    const topic = signalTopicFor(this.roomCode);
    this.ntfy = new NtfySignal(topic, (msg) => {
      if (msg?.from === "host" && msg.type === "answer" && msg.sid === this.sid && msg.sdp) {
        this.applyAnswer(msg.sdp);
      }
    });
    this.tracker = new TrackerSignal(this.roomCode, "pad", null, ({ sid, sdp }) => {
      if (sid === this.sid && sdp) this.applyAnswer(sdp);
    });
    this.connect();
  }

  get readyState() {
    return this.dc?.readyState === "open" ? 1 : 0;
  }

  teardownPeer() {
    clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const prevPc = this.pc;
    const prevDc = this.dc;
    this.pc = null;
    this.dc = null;
    try { prevDc?.close(); } catch { /* ignore */ }
    try { prevPc?.close(); } catch { /* ignore */ }
  }

  async connect() {
    if (this.closed || !this.roomCode || typeof RTCPeerConnection === "undefined") return;
    this.teardownPeer();
    this.answerApplied = false;
    const sid = randomSid();
    this.sid = sid;

    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    // True unordered PR-SCTP (0 retransmits, 0 head-of-line blocking):
    // seq-tagged state frames apply the microsecond they arrive, with stale packets dropped by host
    const dc = pc.createDataChannel("pad", { ordered: false, maxRetransmits: 0 });
    dc.binaryType = "arraybuffer";
    this.dc = dc;

    dc.onopen = () => {
      if (this.dc !== dc || this.closed) return;
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
      this.onOpen?.();
    };
    dc.onmessage = (ev) => {
      if (this.dc !== dc || this.closed) return;
      if (ev.data instanceof ArrayBuffer) this.onMessage?.(new Uint8Array(ev.data));
    };
    const handleDrop = () => {
      if (this.dc !== dc || this.closed) return;
      this.onClose?.();
      this.scheduleRetry(1500);
    };
    dc.onclose = handleDrop;
    dc.onerror = handleDrop;

    pc.onconnectionstatechange = () => {
      if (this.pc !== pc || this.closed) return;
      if (pc.connectionState === "failed" || pc.connectionState === "disconnected" || pc.connectionState === "closed") {
        this.onClose?.();
        this.scheduleRetry(1500);
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitIceGathering(pc);
      if (this.pc !== pc || this.closed || !pc.localDescription?.sdp) return;
      const sdp = pc.localDescription.sdp;
      const posted = await this.ntfy?.send({ from: "pad", sid, type: "offer", sdp });
      if (!posted) this.tracker?.sendOffer(sid, sdp);
      else this.tracker?.sendOffer(sid, sdp);
      // If host wasn't open yet or ICE stalled, retry handshake cleanly
      this.scheduleRetry(4500);
    } catch {
      this.scheduleRetry(2000);
    }
  }

  async applyAnswer(sdp) {
    if (this.closed || !this.pc || this.answerApplied) return;
    this.answerApplied = true;
    try {
      await this.pc.setRemoteDescription({ type: "answer", sdp });
    } catch {
      this.answerApplied = false;
    }
  }

  scheduleRetry(ms) {
    if (this.closed || this.dc?.readyState === "open") return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => {
      if (!this.closed && this.dc?.readyState !== "open") this.connect();
    }, ms);
  }

  send(bytes) {
    if (this.dc?.readyState !== "open") return false;
    try {
      this.dc.send(bytes);
      return true;
    } catch {
      return false;
    }
  }

  /** Reports whether WebRTC is using direct local LAN ("DIRECT"), NAT-traversed ("P2P"), or relayed ("RELAY"). */
  async getRouteType() {
    if (!this.pc?.getStats || this.dc?.readyState !== "open") return "";
    try {
      const stats = await this.pc.getStats();
      let pair = null;
      for (const s of stats.values()) {
        if (s.type === "candidate-pair" && (s.nominated || s.state === "succeeded")) {
          pair = s;
          if (s.nominated) break;
        }
      }
      if (!pair) return "P2P";
      const local = stats.get(pair.localCandidateId);
      const remote = stats.get(pair.remoteCandidateId);
      if (local?.candidateType === "relay" || remote?.candidateType === "relay") return "RELAY";
      if (local?.candidateType === "host" && remote?.candidateType === "host") return "DIRECT";
      return "P2P";
    } catch {
      return "P2P";
    }
  }

  close() {
    this.closed = true;
    this.teardownPeer();
    this.ntfy?.close();
    this.tracker?.close();
    this.ntfy = null;
    this.tracker = null;
  }
}
