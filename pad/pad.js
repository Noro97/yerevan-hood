import {
  MSG_PONG, MSG_RUMBLE, MSG_STATUS, MSG_TELEMETRY, CODE_TO_BIT,
  encodePadState, encodePing, encodeKeepalive, decodePingTime, decodeTelemetry,
} from "../src/core/padProtocol.js";
import { LANGS, LANG_LABELS, getLang, setLang, onLangChange, t } from "../src/core/i18n.js";
import { PadRtcClient, normalizeRoomCode, extractRoomFromQr } from "../src/core/padRtc.js";

const MODE_KEY = "yerevan_hood_pad_mode_v1";
const SIZE_KEY = "yerevan_hood_pad_size_v1";
const LAST_ROOM_KEY = "yerevan_hood_pad_last_room_v1";
const LAST_SLOT_KEY = "yerevan_hood_pad_last_slot_v1";
const SIZE_STEPS = ["S", "M", "L"];
const SIZE_SCALES = { S: 0.88, M: 1.0, L: 1.12 };
const JSQR_CDN_URL = "https://cdn.jsdelivr.net/npm/jsqr@1.4.0/+esm";

const playerBadge = document.getElementById("player-badge");
const slotP1Btn = document.getElementById("slot-p1-btn");
const slotP2Btn = document.getElementById("slot-p2-btn");
const sizeBtn = document.getElementById("size-btn");
const connPill = document.getElementById("conn-pill");
const connText = document.getElementById("conn-text");
const pingPill = document.getElementById("ping-pill");
const padHud = document.getElementById("pad-hud");
const padHp = document.getElementById("pad-hp");
const padHpFill = document.getElementById("pad-hp-fill");
const padSuper = document.getElementById("pad-super");
const padSuperFill = document.getElementById("pad-super-fill");
const padWpn = document.getElementById("pad-wpn");
const diamondEl = document.getElementById("diamond");
const fsTip = document.getElementById("fs-tip");
const modeBtn = document.getElementById("mode-btn");
const langBtn = document.getElementById("lang-btn");
const fsBtn = document.getElementById("fs-btn");
const moveZone = document.getElementById("move-zone");
const actionZone = document.getElementById("action-zone");
const dpadShell = document.getElementById("dpad-shell");
const stickKnob = document.getElementById("stick-knob");
const cueSuper = document.getElementById("cue-super");
const cueRoll = document.getElementById("cue-roll");
const roomOverlay = document.getElementById("room-overlay");
const roomForm = document.getElementById("room-form");
const roomClose = document.getElementById("room-close");
const roomTitle = document.getElementById("room-title");
const roomScanBtn = document.getElementById("room-scan-btn");
const roomOr = document.getElementById("room-or");
const roomHint = document.getElementById("room-hint");
const roomInput = document.getElementById("room-input");
const roomSubmit = document.getElementById("room-submit");
const qrBtn = document.getElementById("qr-btn");
const roomBtn = document.getElementById("room-btn");
const qrScanner = document.getElementById("qr-scanner");
const qrVideo = document.getElementById("qr-video");
const qrClose = document.getElementById("qr-close");
const qrReticle = document.getElementById("qr-reticle");
const qrStatus = document.getElementById("qr-status");

const portraitQuery = window.matchMedia?.("(orientation: portrait)");
function isCssRotatedLandscape() {
  return Boolean(portraitQuery ? portraitQuery.matches : window.innerHeight > window.innerWidth);
}

// Attempt immediate native landscape lock (succeeds in Android PWA / fullscreen contexts)
try { screen.orientation?.lock?.("landscape")?.catch?.(() => {}); } catch { /* ignore */ }

const armEls = {
  ArrowUp: dpadShell.querySelector('[data-dir="ArrowUp"]'),
  ArrowDown: dpadShell.querySelector('[data-dir="ArrowDown"]'),
  ArrowLeft: dpadShell.querySelector('[data-dir="ArrowLeft"]'),
  ArrowRight: dpadShell.querySelector('[data-dir="ArrowRight"]'),
};
const faceBtns = [...actionZone.querySelectorAll(".face-btn")];
const btnTop = actionZone.querySelector(".btn-top");
const btnLeft = actionZone.querySelector(".btn-left");
const btnBottom = actionZone.querySelector(".btn-bottom");
const btnRight = actionZone.querySelector(".btn-right");

const isStandalone = window.matchMedia?.("(display-mode: fullscreen), (display-mode: standalone)").matches
  || window.navigator.standalone === true;
if (isStandalone) fsBtn.style.display = "none";

let autoFsTried = false;
let fsTipTimer = null;
let ws = null;
let rtc = null;
let activeRoomCode = "";
let playerSlot = 1;
let wsOpen = false;
let hostLinked = false;
let lastMask = -1;
let lastSprint = 0;
let stateSeq = 0;
let lastTxAt = 0;
let dupTimer = null;
let keepaliveTimer = null;
let inGameActive = false;
let grabbingActive = false;
let routeLabel = "";
let cachedLayout = null;
let padSize = (() => {
  try {
    const s = localStorage.getItem(SIZE_KEY);
    return SIZE_STEPS.includes(s) ? s : "M";
  } catch { return "M"; }
})();
let moveMask = 0;
let sprintDir = 0;
let movePointerId = null;
let wakeLock = null;
let rumbleTimer = null;
let stickMode = (() => {
  try { return localStorage.getItem(MODE_KEY) === "stick"; } catch { return false; }
})();

// Top system buttons: pointerId -> { code, el }
const heldDirect = new Map();
// Right 50% action deck: pointerId -> Set of codes (single button OR full-thumb 2-button chord!)
const heldFace = new Map();

function vibrate(ms) {
  try { navigator.vibrate?.(ms); } catch { /* unsupported on iOS Safari */ }
}

function safeCapture(el, pointerId) {
  try { el.setPointerCapture?.(pointerId); } catch { /* ignore synthetic/ended pointer */ }
}

async function requestWakeLock() {
  if (wakeLock || !navigator.wakeLock?.request) return;
  try {
    wakeLock = await navigator.wakeLock.request("screen");
    wakeLock.addEventListener("release", () => { wakeLock = null; });
  } catch { /* ignore unsupported / low-power errors */ }
}

function showFsTip() {
  fsTip.textContent = t("padIosFullscreen");
  fsTip.classList.add("show");
  clearTimeout(fsTipTimer);
  fsTipTimer = setTimeout(() => fsTip.classList.remove("show"), 4500);
}

async function enterFullscreen({ explicit = false } = {}) {
  if (isStandalone) return;
  const el = document.documentElement;
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (req && !document.fullscreenElement && !document.webkitFullscreenElement) {
    try {
      await req.call(el, { navigationUI: "hide" });
      try { await screen.orientation?.lock?.("landscape"); } catch { /* optional */ }
      return;
    } catch {
      if (explicit) showFsTip();
    }
  } else if (explicit && !req) {
    showFsTip();
  }
}

function onFirstTouchGesture() {
  requestWakeLock();
  if (!autoFsTried) {
    autoFsTried = true;
    enterFullscreen({ explicit: false });
  }
}

// ---------- Hard Anti-Zoom Guard (kills iOS Safari & Android double-tap zoom + 2-finger pinch zoom) ----------
for (const evt of ["gesturestart", "gesturechange", "gestureend"]) {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
}
document.addEventListener("touchstart", (e) => {
  if (e.touches.length > 1) e.preventDefault();
}, { passive: false });
document.addEventListener("touchmove", (e) => {
  if (!e.target.closest?.("#room-overlay, #qr-scanner")) e.preventDefault();
}, { passive: false });
document.addEventListener("touchend", (e) => {
  if (!e.target.closest?.("#fs-btn, #qr-btn, #room-overlay, #qr-scanner")) e.preventDefault();
}, { passive: false });
document.addEventListener("dblclick", (e) => e.preventDefault(), { passive: false });

const WEAPON_TAGS = { stick: "BAT", bottle: "BTL", pistol: "GUN", lid: "LID", brick: "TUFF" };

function setPlayerSlot(slot) {
  playerSlot = slot === 2 ? 2 : 1;
  try { localStorage.setItem(LAST_SLOT_KEY, String(playerSlot)); } catch { /* ignore */ }
  document.body.classList.toggle("player-2", playerSlot === 2);
  if (playerBadge) {
    playerBadge.textContent = playerSlot === 2 ? "P2" : "P1";
    playerBadge.classList.toggle("p2", playerSlot === 2);
    playerBadge.classList.toggle("p1", playerSlot !== 2);
  }
  slotP1Btn?.classList.toggle("active", playerSlot !== 2);
  slotP2Btn?.classList.toggle("active", playerSlot === 2);
}

function applySizeUI() {
  const sc = SIZE_SCALES[padSize] ?? 1;
  document.documentElement.style.setProperty("--pad-scale", String(sc));
  if (sizeBtn) sizeBtn.textContent = padSize;
  invalidateLayout();
}

function syncGrabLabels(grabbing) {
  const next = Boolean(grabbing);
  if (grabbingActive === next) return;
  grabbingActive = next;
  diamondEl?.classList.toggle("grabbing", next);
  const leftLbl = btnLeft?.querySelector(".lbl");
  const bottomLbl = btnBottom?.querySelector(".lbl");
  if (leftLbl) leftLbl.textContent = t(next ? "touchKnee" : "touchPunch");
  if (bottomLbl) bottomLbl.textContent = t(next ? "touchGrabThrow" : "touchKick");
}

function readSavedSlot() {
  try { return localStorage.getItem(LAST_SLOT_KEY) === "2" ? 2 : 1; } catch { return 1; }
}

function clearTelemetryUI() {
  inGameActive = false;
  syncKeepalive();
  syncGrabLabels(false);
  if (padHud) padHud.hidden = true;
  cueSuper?.classList.remove("ready");
  diamondEl?.classList.remove("super-ready");
  document.body.classList.remove("parry-glow");
}

function applyTelemetryUI(tel) {
  if (!tel || !tel.inGame || !hostLinked) {
    clearTelemetryUI();
    return;
  }
  inGameActive = true;
  syncKeepalive();
  syncGrabLabels(tel.grabbing);
  if (padHud) padHud.hidden = false;
  if (padHpFill) padHpFill.style.width = `${tel.hpPct}%`;
  padHp?.classList.toggle("low", tel.lowHp);
  if (padSuperFill) padSuperFill.style.width = `${tel.superPct}%`;
  padSuper?.classList.toggle("full", tel.superReady);

  if (padWpn) {
    if (tel.weaponKind && tel.weaponCount > 0) {
      const tag = WEAPON_TAGS[tel.weaponKind] ?? "WPN";
      padWpn.textContent = `${tag} ×${tel.weaponCount}`;
      padWpn.classList.toggle("low", tel.weaponCount <= 1);
      padWpn.hidden = false;
    } else {
      padWpn.hidden = true;
      padWpn.classList.remove("low");
    }
  }

  cueSuper?.classList.toggle("ready", tel.superReady);
  diamondEl?.classList.toggle("super-ready", tel.superReady);
  document.body.classList.toggle("parry-glow", tel.parryActive);
}

function updateStatusUI() {
  connPill.classList.remove("offline", "waiting", "connected");
  if (!wsOpen) {
    connPill.classList.add("offline");
    connText.textContent = t("padOffline");
    pingPill.textContent = "-- ms";
    clearTelemetryUI();
  } else if (!hostLinked) {
    connPill.classList.add("waiting");
    connText.textContent = t("padWaiting");
    clearTelemetryUI();
  } else {
    connPill.classList.add("connected");
    connText.textContent = t("padConnected");
  }
}

function applyModeUI() {
  dpadShell.classList.toggle("stick-mode", stickMode);
  modeBtn.textContent = stickMode ? t("padStick") : t("padDpad");
}

function refreshLanguage() {
  langBtn.textContent = LANG_LABELS[getLang()];
  for (const el of document.querySelectorAll("[data-label-key]")) {
    const lbl = el.querySelector(".lbl") ?? el;
    const text = t(el.dataset.labelKey);
    lbl.textContent = text;
    if (el.tagName === "BUTTON") el.setAttribute("aria-label", text);
  }
  for (const el of document.querySelectorAll("[data-title-key]")) {
    el.setAttribute("aria-label", t(el.dataset.titleKey));
  }
  if (roomTitle) roomTitle.textContent = t("padModalTitle");
  if (roomScanBtn) roomScanBtn.textContent = t("padScanQrBtn");
  if (roomOr) roomOr.textContent = t("padOrCode");
  if (roomHint) roomHint.textContent = t("padEnterCode");
  if (roomSubmit) roomSubmit.textContent = t("padConnectBtn");
  applyModeUI();
  applySizeUI();
  if (grabbingActive) {
    grabbingActive = false;
    syncGrabLabels(true);
  }
  updateStatusUI();
}

function getActiveActionState() {
  const rawCodes = new Set();
  for (const codeSet of heldFace.values()) {
    for (const c of codeSet) rawCodes.add(c);
  }
  const superChord = rawCodes.has("KeyU") || (rawCodes.has("KeyJ") && rawCodes.has("KeyK"));
  const rollChord = rawCodes.has("KeyL") || (rawCodes.has("Space") && rawCodes.has("KeyE"));
  return { rawCodes, superChord, rollChord };
}

function syncFaceClasses() {
  const { rawCodes, superChord, rollChord } = getActiveActionState();
  for (const btn of faceBtns) {
    const code = btn.dataset.code;
    const isSuperMember = superChord && (code === "KeyJ" || code === "KeyK");
    const isRollMember = rollChord && (code === "Space" || code === "KeyE");
    btn.classList.toggle("active", rawCodes.has(code) || isSuperMember || isRollMember);
    btn.classList.toggle("chord-lit", isSuperMember || isRollMember);
  }
  cueSuper?.classList.toggle("active", superChord);
  cueRoll?.classList.toggle("active", rollChord);
}

function computeMask() {
  let mask = moveMask;
  for (const { code } of heldDirect.values()) mask |= CODE_TO_BIT[code] || 0;

  const { rawCodes, superChord, rollChord } = getActiveActionState();
  if (superChord) {
    mask |= CODE_TO_BIT.KeyU;
    rawCodes.delete("KeyJ");
    rawCodes.delete("KeyK");
  }
  if (rollChord) {
    mask |= CODE_TO_BIT.KeyL;
    rawCodes.delete("Space");
    rawCodes.delete("KeyE");
  }
  for (const code of rawCodes) mask |= CODE_TO_BIT[code] || 0;
  return mask;
}

function sendBinary(bytes) {
  let sent = false;
  if (rtc && rtc.readyState === 1) {
    sent = rtc.send(bytes);
  } else if (ws && ws.readyState === 1) {
    ws.send(bytes);
    sent = true;
  }
  if (sent) lastTxAt = performance.now();
  return sent;
}

/** Keeps the phone Wi-Fi radio out of iOS/Android Power Save sleep during active matches (~2-6 ms flat). */
function syncKeepalive() {
  const want = Boolean(hostLinked && inGameActive);
  if (want && !keepaliveTimer) {
    keepaliveTimer = setInterval(() => {
      if (!hostLinked || !inGameActive) return;
      if (performance.now() - lastTxAt >= 42) {
        sendBinary(encodeKeepalive());
      }
    }, 50);
  } else if (!want && keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
}

function flushState(force = false) {
  const mask = computeMask();
  if (!force && mask === lastMask && sprintDir === lastSprint) return;
  lastMask = mask;
  lastSprint = sprintDir;
  stateSeq = (stateSeq + 1) & 0xff;
  const pkt = encodePadState(mask, sprintDir, stateSeq);
  sendBinary(pkt);
  // Packet-loss armor over unordered WebRTC UDP: one 12ms shadow copy (deduplicated via seq, 0ms cost on normal delivery)
  if (dupTimer) {
    clearTimeout(dupTimer);
    dupTimer = null;
  }
  if (rtc && rtc.readyState === 1) {
    const expectedSeq = stateSeq;
    dupTimer = setTimeout(() => {
      dupTimer = null;
      if (stateSeq === expectedSeq && rtc && rtc.readyState === 1) {
        sendBinary(pkt);
      }
    }, 12);
  }
}

function resetMoveVisuals() {
  moveMask = 0;
  sprintDir = 0;
  stickKnob.style.transform = "translate3d(0, 0, 0)";
  dpadShell.classList.remove("sprinting");
  for (const el of Object.values(armEls)) el.classList.remove("on");
}

function releaseAll() {
  const directEls = [...heldDirect.values()].map((d) => d.el);
  heldDirect.clear();
  heldFace.clear();
  movePointerId = null;
  moveMask = 0;
  sprintDir = 0;
  flushState(true);
  for (const el of directEls) el.classList.remove("active");
  syncFaceClasses();
  resetMoveVisuals();
}

function triggerRumble(intensity) {
  const heavy = intensity >= 2;
  vibrate(heavy ? [26, 16, 40] : 16);
  document.body.classList.remove("rumble-light", "rumble-heavy");
  document.body.classList.add(heavy ? "rumble-heavy" : "rumble-light");
  clearTimeout(rumbleTimer);
  rumbleTimer = setTimeout(() => {
    document.body.classList.remove("rumble-light", "rumble-heavy");
  }, heavy ? 170 : 95);
}

function handleIncomingBinary(bytes) {
  if (!bytes?.length) return;
  const type = bytes[0];
  if (type === MSG_STATUS && bytes.length >= 2) {
    hostLinked = bytes[1] === 1;
    updateStatusUI();
  } else if (type === MSG_PONG && bytes.length >= 5) {
    const sent = decodePingTime(bytes);
    const rtt = Math.max(0, Math.round((performance.now() >>> 0) - sent));
    if (rtt < 5000) {
      const oneWay = Math.max(1, Math.round(rtt / 2));
      pingPill.textContent = routeLabel ? `${oneWay}ms ${routeLabel}` : `${oneWay}ms`;
    }
  } else if (type === MSG_RUMBLE && bytes.length >= 2) {
    triggerRumble(bytes[1]);
  } else if (type === MSG_TELEMETRY && bytes.length >= 6) {
    applyTelemetryUI(decodeTelemetry(bytes));
  }
}

// ---------- Transport: WebRTC P2P (`?r=CODE` or saved PWA room) or Local LAN WebSocket (`npm run pad`) ----------
function readSavedRoom() {
  try { return normalizeRoomCode(localStorage.getItem(LAST_ROOM_KEY) || ""); } catch { return ""; }
}
function saveRoom(code) {
  try { localStorage.setItem(LAST_ROOM_KEY, code); } catch { /* ignore */ }
}

function openRoomPicker() {
  if (!roomOverlay) return;
  if (roomInput) roomInput.value = activeRoomCode || readSavedRoom();
  if (roomClose) roomClose.hidden = !activeRoomCode;
  roomOverlay.hidden = false;
}

function connectWebRtc(roomCode, slot = playerSlot) {
  const code = normalizeRoomCode(roomCode);
  if (!code) return;
  setPlayerSlot(slot);
  activeRoomCode = code;
  saveRoom(code);
  if (roomBtn) {
    roomBtn.textContent = `#${code}`;
    roomBtn.hidden = false;
  }
  if (qrBtn) qrBtn.hidden = false;
  if (roomOverlay) roomOverlay.hidden = true;
  rtc?.close();
  wsOpen = true;
  hostLinked = false;
  updateStatusUI();
  rtc = new PadRtcClient({
    roomCode: code,
    onOpen: () => {
      wsOpen = true;
      hostLinked = true;
      routeLabel = "P2P";
      invalidateLayout();
      updateStatusUI();
      flushState(true);
      sendPing();
      rtc?.getRouteType?.().then((rt) => { if (rt) routeLabel = rt; });
    },
    onMessage: handleIncomingBinary,
    onClose: () => {
      hostLinked = false;
      routeLabel = "";
      syncKeepalive();
      updateStatusUI();
    },
  });
}

function connectLanWs() {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  ws = new WebSocket(`${proto}://${location.host}/ws?role=pad&slot=${playerSlot}`);
  ws.binaryType = "arraybuffer";

  ws.addEventListener("open", () => {
    wsOpen = true;
    routeLabel = "LAN";
    invalidateLayout();
    updateStatusUI();
    flushState(true);
    sendPing();
  });

  ws.addEventListener("message", (ev) => {
    if (ev.data instanceof ArrayBuffer) handleIncomingBinary(new Uint8Array(ev.data));
  });

  ws.addEventListener("close", () => {
    wsOpen = false;
    hostLinked = false;
    routeLabel = "";
    syncKeepalive();
    updateStatusUI();
    setTimeout(connectLanWs, 1200);
  });

  ws.addEventListener("error", () => {
    try { ws?.close(); } catch { /* ignore */ }
  });
}

function connect() {
  const params = new URLSearchParams(location.search);
  const urlSlotRaw = params.get("p") || params.get("slot");
  const initialSlot = urlSlotRaw ? (urlSlotRaw === "2" ? 2 : 1) : readSavedSlot();
  setPlayerSlot(initialSlot);

  const urlRoom = normalizeRoomCode(params.get("r") || params.get("room") || "");
  if (urlRoom) {
    connectWebRtc(urlRoom, initialSlot);
    return;
  }
  // Local LAN microservice (`npm run pad` on HTTP) connects directly over WebSocket
  const isLocalHttp = location.protocol === "http:" && !location.hostname.endsWith("vercel.app") && !location.hostname.endsWith("github.io");
  if (isLocalHttp) {
    connectLanWs();
    return;
  }
  // Installed Home Screen PWA auto-connects straight to the saved MacBook room code!
  const savedRoom = readSavedRoom();
  if (savedRoom) {
    connectWebRtc(savedRoom, initialSlot);
    return;
  }
  // Very first launch without QR or saved room: prompt once for the 6-char code
  openRoomPicker();
  updateStatusUI();
}

roomForm?.addEventListener("submit", (e) => {
  e.preventDefault();
  const code = normalizeRoomCode(roomInput?.value || "");
  if (!code) return;
  roomInput?.blur?.();
  connectWebRtc(code);
});

roomClose?.addEventListener("click", () => {
  if (roomOverlay && activeRoomCode) roomOverlay.hidden = true;
});

roomBtn?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  vibrate(10);
  openRoomPicker();
});

// ---------- In-App Camera QR Scanner (works inside iPhone Home Screen PWA with zero Safari redirect!) ----------
let qrStream = null;
let qrScanTimer = null;
let qrCanvas = null;
let qrCtx = null;
let nativeDetector = null;
let jsQrFn = null;
let qrScanning = false;

async function ensureQrDecoder() {
  if (nativeDetector || jsQrFn) return;
  if (typeof window.BarcodeDetector === "function") {
    try {
      const fmts = await window.BarcodeDetector.getSupportedFormats?.();
      if (!fmts || fmts.includes("qr_code")) {
        nativeDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
        return;
      }
    } catch { /* fallback to jsQR */ }
  }
  const mod = await import(JSQR_CDN_URL);
  jsQrFn = mod.default ?? mod;
}

function stopQrScanner() {
  qrScanning = false;
  clearInterval(qrScanTimer);
  qrScanTimer = null;
  if (qrStream) {
    for (const track of qrStream.getTracks()) track.stop();
    qrStream = null;
  }
  if (qrVideo) qrVideo.srcObject = null;
  if (qrReticle) qrReticle.classList.remove("found");
  if (qrScanner) qrScanner.hidden = true;
}

function handleScannedQr(rawText) {
  const parsed = extractRoomFromQr(rawText);
  if (!parsed) return false;
  if (parsed.mode === "webrtc" && parsed.roomCode) {
    qrReticle?.classList.add("found");
    vibrate([20, 30, 30]);
    const code = parsed.roomCode;
    const scannedSlot = parsed.slot === 2 ? 2 : 1;
    setTimeout(() => {
      stopQrScanner();
      connectWebRtc(code, scannedSlot);
    }, 180);
    return true;
  }
  if (parsed.mode === "lan" && parsed.url) {
    if (location.protocol === "http:") {
      stopQrScanner();
      location.href = parsed.url;
      return true;
    }
    if (qrStatus) qrStatus.textContent = t("padQrUseGameQr");
  }
  return false;
}

async function scanQrFrame() {
  if (!qrScanning || !qrVideo || qrVideo.readyState < 2 || !qrVideo.videoWidth) return;
  try {
    if (nativeDetector) {
      const hits = await nativeDetector.detect(qrVideo);
      for (const hit of hits) {
        if (hit?.rawValue && handleScannedQr(hit.rawValue)) return;
      }
      return;
    }
    if (!jsQrFn) return;
    const vw = qrVideo.videoWidth;
    const vh = qrVideo.videoHeight;
    const crop = Math.min(vw, vh);
    const sx = Math.floor((vw - crop) / 2);
    const sy = Math.floor((vh - crop) / 2);
    const size = 320;
    if (!qrCanvas) {
      qrCanvas = document.createElement("canvas");
      qrCanvas.width = size;
      qrCanvas.height = size;
      qrCtx = qrCanvas.getContext("2d", { willReadFrequently: true });
    }
    qrCtx.drawImage(qrVideo, sx, sy, crop, crop, 0, 0, size, size);
    const img = qrCtx.getImageData(0, 0, size, size);
    const decoded = jsQrFn(img.data, size, size, { inversionAttempts: "attemptBoth" });
    if (decoded?.data) handleScannedQr(decoded.data);
  } catch { /* ignore transient camera frame errors */ }
}

async function startQrScanner() {
  releaseAll();
  if (!qrScanner) return;
  qrScanner.hidden = false;
  qrReticle?.classList.remove("found");
  if (qrStatus) qrStatus.textContent = t("padQrTitle");

  if (!navigator.mediaDevices?.getUserMedia) {
    if (qrStatus) qrStatus.textContent = location.protocol === "https:" ? t("padQrNoCam") : t("padQrNeedHttps");
    return;
  }

  try {
    const [, stream] = await Promise.all([
      ensureQrDecoder(),
      navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      }),
    ]);
    if (qrScanner.hidden) {
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    qrStream = stream;
    qrVideo.srcObject = stream;
    await qrVideo.play();
    qrScanning = true;
    qrScanTimer = setInterval(scanQrFrame, 140);
  } catch {
    if (qrStatus) qrStatus.textContent = t("padQrNoCam");
  }
}

roomScanBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  vibrate(10);
  startQrScanner();
});

qrBtn?.addEventListener("click", (e) => {
  e.preventDefault();
  vibrate(10);
  startQrScanner();
});

qrClose?.addEventListener("click", (e) => {
  e.preventDefault();
  stopQrScanner();
});

function sendPing() {
  sendBinary(encodePing(Math.round(performance.now())));
}
setInterval(sendPing, 1500);

// ---------- Zero-Reflow Cached Pad Geometry (measured only on resize / orientationchange) ----------
function buttonMetrics(btn) {
  const r = btn.getBoundingClientRect();
  return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, radius: r.width / 2 };
}

function invalidateLayout() {
  cachedLayout = null;
}

function getPadLayout() {
  if (cachedLayout) return cachedLayout;
  const dr = dpadShell.getBoundingClientRect();
  const radius = Math.min(dr.width, dr.height) / 2;
  cachedLayout = {
    rotated: isCssRotatedLandscape(),
    dpad: { cx: dr.left + dr.width / 2, cy: dr.top + dr.height / 2, radius },
    top: buttonMetrics(btnTop),
    left: buttonMetrics(btnLeft),
    bottom: buttonMetrics(btnBottom),
    right: buttonMetrics(btnRight),
    moveZoneRect: moveZone.getBoundingClientRect(),
    actionZoneRect: actionZone.getBoundingClientRect(),
  };
  return cachedLayout;
}

window.addEventListener("resize", invalidateLayout, { passive: true });
window.addEventListener("orientationchange", () => setTimeout(invalidateLayout, 120), { passive: true });
document.addEventListener("fullscreenchange", invalidateLayout, { passive: true });
window.visualViewport?.addEventListener("resize", invalidateLayout, { passive: true });

// ---------- Top System Buttons (Network-First: transmit BEFORE DOM mutations) ----------
for (const btn of document.querySelectorAll(".sys-btn[data-code]")) {
  const code = btn.dataset.code;
  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    heldDirect.set(e.pointerId, { code, el: btn });
    flushState();
    onFirstTouchGesture();
    safeCapture(btn, e.pointerId);
    btn.classList.add("active");
    vibrate(10);
  });
  const up = (e) => {
    if (heldDirect.get(e.pointerId)?.el !== btn) return;
    heldDirect.delete(e.pointerId);
    flushState();
    btn.classList.remove("active");
  };
  btn.addEventListener("pointerup", up);
  btn.addEventListener("pointercancel", up);
  btn.addEventListener("lostpointercapture", up);
}

// ---------- Right 50%: Full-Thumb 2-Button Chords + 4-Button Console Diamond ----------
// Pressing flat across Left(Punch)+Bottom(Kick) with one full thumb (or 2 fingers) => KeyU (Super)
// Pressing flat across Top(Jump)+Right(Throw) with one full thumb (or 2 fingers)   => KeyL (Roll)
function resolveDiamondTouch(clientX, clientY, contactSize = 0) {
  const { top, left, bottom, right } = getPadLayout();

  const dT = Math.hypot(clientX - top.cx, clientY - top.cy);
  const dL = Math.hypot(clientX - left.cx, clientY - left.cy);
  const dB = Math.hypot(clientX - bottom.cx, clientY - bottom.cy);
  const dR = Math.hypot(clientX - right.cx, clientY - right.cy);

  // Full flat thumb reach bonus when browser reports wide touch contact ellipse
  const thumbPad = contactSize > 24 ? Math.min(22, (contactSize - 24) * 0.45) : 0;

  // Full-thumb Left + Bottom chord (Super): touch bridges the diagonal seam between Left & Bottom
  const lbReach = Math.max(left.radius, bottom.radius) * 1.32 + thumbPad;
  const lbRatio = Math.min(dL, dB) / Math.max(dL, dB, 1);
  if (dL <= lbReach && dB <= lbReach && lbRatio >= 0.56 && dL + dB < dT + dR) {
    return new Set(["KeyJ", "KeyK"]);
  }

  // Full-thumb Top + Right chord (Roll): touch bridges the diagonal seam between Top & Right
  const trReach = Math.max(top.radius, right.radius) * 1.32 + thumbPad;
  const trRatio = Math.min(dT, dR) / Math.max(dT, dR, 1);
  if (dT <= trReach && dR <= trReach && trRatio >= 0.56 && dT + dR < dL + dB) {
    return new Set(["Space", "KeyE"]);
  }

  // Otherwise pick single closest button within forgiving thumb halo
  const candidates = [
    [dT, top.radius, "Space"],
    [dL, left.radius, "KeyJ"],
    [dB, bottom.radius, "KeyK"],
    [dR, right.radius, "KeyE"],
  ];
  candidates.sort((a, b) => a[0] - b[0]);
  const [bestDist, bestR, bestCode] = candidates[0];
  if (bestDist <= bestR * 1.65) {
    return new Set([bestCode]);
  }
  return null;
}

function sameCodeSet(a, b) {
  if (!a || !b || a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

actionZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const contact = Math.max(e.width || 0, e.height || 0);
  const codes = resolveDiamondTouch(e.clientX, e.clientY, contact);
  if (!codes) return;
  heldFace.set(e.pointerId, codes);
  flushState(); // Network-first: dispatch UDP packet before touching DOM / haptics
  onFirstTouchGesture();
  safeCapture(actionZone, e.pointerId);
  syncFaceClasses();
  const { superChord, rollChord } = getActiveActionState();
  vibrate(superChord || rollChord ? 18 : 10);
});

actionZone.addEventListener("pointermove", (e) => {
  if (!heldFace.has(e.pointerId)) return;
  e.preventDefault();
  // Keep multi-finger chords locked steady; allow single full-thumb rocking smoothly into a chord or button
  if (heldFace.size >= 2) return;
  const contact = Math.max(e.width || 0, e.height || 0);
  const next = resolveDiamondTouch(e.clientX, e.clientY, contact);
  if (next && !sameCodeSet(heldFace.get(e.pointerId), next)) {
    heldFace.set(e.pointerId, next);
    flushState();
    syncFaceClasses();
    vibrate(next.size > 1 ? 14 : 6);
  }
});

const releaseFace = (e) => {
  if (!heldFace.has(e.pointerId)) return;
  heldFace.delete(e.pointerId);
  flushState();
  syncFaceClasses();
};
actionZone.addEventListener("pointerup", releaseFace);
actionZone.addEventListener("pointercancel", releaseFace);
actionZone.addEventListener("lostpointercapture", releaseFace);

// ---------- Left 50%: Large Fixed-Center Console 8-Way D-Pad / Analog Stick ----------
function updateMove(clientX, clientY) {
  const layout = getPadLayout();
  const { cx, cy, radius } = layout.dpad;
  const maxKnob = radius * 0.56;
  const deadzone = radius * 0.19;

  const sdx = clientX - cx;
  const sdy = clientY - cy;
  // When portrait CSS rotates #pad-stage +90deg clockwise, map screen delta back to local pad axes:
  // screen +Y (toward charging port) => local +X (Right); screen +X (top of sideways phone) => local -Y (Up).
  const dx = layout.rotated ? sdy : sdx;
  const dy = layout.rotated ? -sdx : sdy;
  const dist = Math.hypot(dx, dy);

  let up = false, down = false, left = false, right = false;
  if (dist >= deadzone) {
    const angle = Math.atan2(dy, dx) * (180 / Math.PI);
    const absA = Math.abs(angle);
    if (absA <= 30) {
      right = true;
    } else if (absA >= 150) {
      left = true;
    } else if (angle > 30 && angle < 62) {
      right = true; down = true;
    } else if (angle >= 62 && angle <= 118) {
      down = true;
    } else if (angle > 118 && angle < 150) {
      left = true; down = true;
    } else if (angle < -30 && angle > -62) {
      right = true; up = true;
    } else if (angle <= -62 && angle >= -118) {
      up = true;
    } else {
      left = true; up = true;
    }
  }

  moveMask =
    (up ? CODE_TO_BIT.ArrowUp : 0) |
    (down ? CODE_TO_BIT.ArrowDown : 0) |
    (left ? CODE_TO_BIT.ArrowLeft : 0) |
    (right ? CODE_TO_BIT.ArrowRight : 0);

  const sprintEngage = radius * 0.88;
  const sprintRelease = radius * 0.68;
  if ((left || right) && Math.abs(dx) >= sprintEngage) {
    sprintDir = Math.sign(dx);
  } else if (sprintDir && (Math.abs(dx) < sprintRelease || Math.sign(dx) !== sprintDir)) {
    sprintDir = 0;
  }

  // Network-first: dispatch state packet immediately before any DOM / CSS mutations
  flushState();

  const clamped = dist > maxKnob ? maxKnob / dist : 1;
  stickKnob.style.transform = `translate3d(${(dx * clamped).toFixed(1)}px, ${(dy * clamped).toFixed(1)}px, 0)`;
  armEls.ArrowUp.classList.toggle("on", up);
  armEls.ArrowDown.classList.toggle("on", down);
  armEls.ArrowLeft.classList.toggle("on", left);
  armEls.ArrowRight.classList.toggle("on", right);
  dpadShell.classList.toggle("sprinting", sprintDir !== 0);
}

moveZone.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  // Always let a fresh thumb touch take over the D-pad so an orphaned iOS pointer can never deadlock movement
  movePointerId = e.pointerId;
  updateMove(e.clientX, e.clientY);
  onFirstTouchGesture();
  safeCapture(moveZone, e.pointerId);
  vibrate(8);
});

moveZone.addEventListener("pointermove", (e) => {
  if (e.pointerId !== movePointerId) return;
  e.preventDefault();
  updateMove(e.clientX, e.clientY);
});

const releaseMove = (e) => {
  if (e.pointerId !== movePointerId) return;
  movePointerId = null;
  moveMask = 0;
  sprintDir = 0;
  flushState();
  resetMoveVisuals();
};
moveZone.addEventListener("pointerup", releaseMove);
moveZone.addEventListener("pointercancel", releaseMove);
moveZone.addEventListener("lostpointercapture", releaseMove);

// Global fallback listeners: iOS Safari / PWA can drop element-level pointerup/pointercancel
// during bezel swipes, Dynamic Island touches, or system alerts (e.g. Low Battery).
function releaseGlobalPointer(e) {
  releaseMove(e);
  releaseFace(e);
  const direct = heldDirect.get(e.pointerId);
  if (direct) {
    heldDirect.delete(e.pointerId);
    flushState();
    direct.el.classList.remove("active");
  }
}
window.addEventListener("pointerup", releaseGlobalPointer);
window.addEventListener("pointercancel", releaseGlobalPointer);

function touchNearRect(touch, r, pad = 48) {
  return touch.clientX >= r.left - pad && touch.clientX <= r.right + pad
    && touch.clientY >= r.top - pad && touch.clientY <= r.bottom + pad;
}

function reconcilePhysicalTouches(e) {
  const active = e.touches;
  if (!active || active.length === 0) {
    if (movePointerId !== null || heldFace.size > 0 || heldDirect.size > 0 || moveMask !== 0) {
      releaseAll();
    }
    return;
  }
  const { moveZoneRect, actionZoneRect } = getPadLayout();
  let dirty = false;
  if (movePointerId !== null && ![...active].some((t) => touchNearRect(t, moveZoneRect))) {
    movePointerId = null;
    moveMask = 0;
    sprintDir = 0;
    dirty = true;
  }
  if (heldFace.size > 0 && ![...active].some((t) => touchNearRect(t, actionZoneRect))) {
    heldFace.clear();
    dirty = true;
  }
  if (dirty) {
    flushState(true);
    if (movePointerId === null) resetMoveVisuals();
    syncFaceClasses();
  }
}
window.addEventListener("touchend", reconcilePhysicalTouches, { passive: true });
window.addEventListener("touchcancel", reconcilePhysicalTouches, { passive: true });

// ---------- Bottom Utility Controls ----------
modeBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  stickMode = !stickMode;
  try { localStorage.setItem(MODE_KEY, stickMode ? "stick" : "dpad"); } catch { /* ignore */ }
  applyModeUI();
  vibrate(10);
});

sizeBtn?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const nextIdx = (SIZE_STEPS.indexOf(padSize) + 1) % SIZE_STEPS.length;
  padSize = SIZE_STEPS[nextIdx];
  try { localStorage.setItem(SIZE_KEY, padSize); } catch { /* ignore */ }
  applySizeUI();
  vibrate(10);
});

playerBadge?.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  vibrate(10);
  if (ws && !rtc) {
    // Local LAN mode: swap slot immediately and reconnect to the other slot!
    releaseAll();
    setPlayerSlot(playerSlot === 1 ? 2 : 1);
    try { ws.close(); } catch { /* ignore */ }
  } else {
    openRoomPicker();
  }
});

slotP1Btn?.addEventListener("click", () => {
  setPlayerSlot(1);
  vibrate(8);
});
slotP2Btn?.addEventListener("click", () => {
  setPlayerSlot(2);
  vibrate(8);
});

langBtn.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  const idx = LANGS.indexOf(getLang());
  setLang(LANGS[(idx + 1) % LANGS.length]);
  vibrate(10);
});

fsBtn.addEventListener("click", async (e) => {
  e.preventDefault();
  requestWakeLock();
  if (document.fullscreenElement || document.webkitFullscreenElement) {
    try { await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.()); } catch { /* ignore */ }
  } else {
    await enterFullscreen({ explicit: true });
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    stopQrScanner();
    releaseAll();
  } else {
    requestWakeLock();
  }
});
window.addEventListener("blur", releaseAll);
document.addEventListener("contextmenu", (e) => e.preventDefault());

onLangChange(refreshLanguage);
refreshLanguage();
connect();
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.port !== "8125")) {
  navigator.serviceWorker.register("../sw.js", { scope: "../" }).catch(() => {});
}
