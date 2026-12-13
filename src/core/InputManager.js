import { maskToCodes } from "./padProtocol.js";

const STICK_ENGAGE = 0.40;
const STICK_RELEASE = 0.22;

/**
 * Pure mapper from a Web Gamepad snapshot to Yerevan Hood key codes (standard layout).
 * Supports Schmitt-trigger hysteresis when `prevCodes` (a Set) is passed, preventing
 * analog stick jitter from falsely double-tapping sprint.
 */
export function mapGamepadState(pad, prevOrDeadzone = null) {
  const codes = new Set();
  if (!pad || pad.connected === false) return codes;
  const pressed = (i) => Boolean(pad.buttons?.[i]?.pressed || (pad.buttons?.[i]?.value ?? 0) > 0.5);
  const ax = pad.axes?.[0] ?? 0;
  const ay = pad.axes?.[1] ?? 0;

  const fixed = typeof prevOrDeadzone === "number" ? prevOrDeadzone : null;
  const prev = prevOrDeadzone instanceof Set ? prevOrDeadzone : null;
  const thresh = (code) => (fixed !== null ? fixed : (prev?.has(code) ? STICK_RELEASE : STICK_ENGAGE));

  if (ax < -thresh("ArrowLeft") || pressed(14)) codes.add("ArrowLeft");
  if (ax > thresh("ArrowRight") || pressed(15)) codes.add("ArrowRight");
  if (ay < -thresh("ArrowUp") || pressed(12)) codes.add("ArrowUp");
  if (ay > thresh("ArrowDown") || pressed(13)) codes.add("ArrowDown");

  if (pressed(2)) codes.add("KeyJ"); // X / Square — punch / fire
  if (pressed(1)) codes.add("KeyK"); // B / Circle — kick
  if (pressed(0)) codes.add("Space"); // A / Cross — jump / confirm
  if (pressed(3)) codes.add("KeyE"); // Y / Triangle — throw
  if (pressed(5) || pressed(7)) codes.add("KeyL"); // RB / RT — dodge roll
  if (pressed(4) || pressed(6)) codes.add("KeyU"); // LB / LT — super
  if (pressed(9)) codes.add("Escape"); // Start — pause / resume
  if (pressed(8)) codes.add("KeyR"); // Select / Back — restart

  return codes;
}

// Shared-keyboard P2 bindings used when coopMode is enabled (Arrows + punctuation/Numpad).
const P2_KEY_MAP = {
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  Period: "KeyJ",
  Numpad1: "KeyJ",
  Slash: "KeyK",
  Numpad2: "KeyK",
  ShiftRight: "Space",
  Numpad0: "Space",
  Semicolon: "KeyE",
  Numpad3: "KeyE",
  Quote: "KeyL",
  Numpad4: "KeyL",
  BracketLeft: "KeyU",
  Numpad5: "KeyU",
};

class InputChannel {
  constructor() {
    this.keys = new Set();
    this.justPressed = new Set();
    this.physicalKeys = new Set();
    this.remoteKeys = new Set();
    this.padKeys = new Set();
    this.remoteSprintDir = 0;
  }

  isDown(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  isPressed(...codes) {
    return codes.some((code) => this.justPressed.has(code));
  }

  update() {
    this.justPressed.clear();
  }

  clear() {
    this.physicalKeys.clear();
    this.remoteKeys.clear();
    this.padKeys.clear();
    this.keys.clear();
    this.justPressed.clear();
    this.remoteSprintDir = 0;
  }
}

export class InputManager {
  constructor(target = globalThis.window ?? null) {
    this.target = target;
    this.coopMode = false;
    this.keys = new Set();
    this.justPressed = new Set();
    this.physicalKeys = new Set();
    this.remoteKeys = new Set();
    this.padKeys = new Set();
    this.remoteSprintDir = 0;
    this.p2 = new InputChannel();

    this.onKeyDown = (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (this.coopMode && e.code in P2_KEY_MAP) {
        const mapped = P2_KEY_MAP[e.code];
        if (!e.repeat && !this.p2.physicalKeys.has(mapped)) {
          this.p2.justPressed.add(mapped);
        }
        this.p2.physicalKeys.add(mapped);
        this.p2.keys.add(mapped);
        if (this.onAnyKeyPress && !e.repeat) this.onAnyKeyPress(e.code, 2);
        return;
      }
      if (!e.repeat && !this.physicalKeys.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.physicalKeys.add(e.code);
      this.keys.add(e.code);

      if (this.onAnyKeyPress && !e.repeat) {
        this.onAnyKeyPress(e.code, 1);
      }
    };

    this.onKeyUp = (e) => {
      if (this.coopMode && e.code in P2_KEY_MAP) {
        const mapped = P2_KEY_MAP[e.code];
        this.p2.physicalKeys.delete(mapped);
        if (!this.p2.remoteKeys.has(mapped) && !this.p2.padKeys.has(mapped)) {
          this.p2.keys.delete(mapped);
        }
        return;
      }
      this.physicalKeys.delete(e.code);
      if (!this.remoteKeys.has(e.code) && !this.padKeys.has(e.code)) {
        this.keys.delete(e.code);
      }
    };

    this.onBlur = () => {
      this.physicalKeys.clear();
      this.remoteKeys.clear();
      this.keys.clear();
      this.justPressed.clear();
      this.remoteSprintDir = 0;
      this.p2.clear();
    };

    if (this.target?.addEventListener) {
      this.target.addEventListener("keydown", this.onKeyDown);
      this.target.addEventListener("keyup", this.onKeyUp);
      this.target.addEventListener("blur", this.onBlur);
    }

    this.onAnyKeyPress = null;
  }

  setCoopMode(enabled) {
    const next = Boolean(enabled);
    if (next === this.coopMode) return;
    this.coopMode = next;
    this.clear();
  }

  /** Virtual button press: feeds the same key codes as keyboard without disturbing physical state. */
  pressVirtual(code) {
    if (!this.remoteKeys.has(code)) {
      this.remoteKeys.add(code);
      this.keys.add(code);
      this.justPressed.add(code);
      if (this.onAnyKeyPress) this.onAnyKeyPress(code);
    }
  }

  releaseVirtual(code) {
    this.remoteKeys.delete(code);
    if (!this.physicalKeys.has(code) && !this.padKeys.has(code)) {
      this.keys.delete(code);
    }
  }

  /**
   * Reconciles full remote gamepad bitmask + sprint direction cleanly.
   * When `slot` is 1 or 2, routes explicitly to P1 or P2 (supports 2 simultaneous phone gamepads);
   * when `slot` is null (legacy single-pad callers), routes to P2 in coopMode and P1 in solo.
   */
  applyRemoteState(mask, sprintDir = 0, slot = null) {
    const ch = slot === 1 ? this : slot === 2 ? this.p2 : (this.coopMode ? this.p2 : this);
    const outSlot = ch === this.p2 ? 2 : 1;
    const next = maskToCodes(mask);
    for (const code of next) {
      if (!ch.remoteKeys.has(code)) {
        ch.justPressed.add(code);
        ch.keys.add(code);
        if (this.onAnyKeyPress) this.onAnyKeyPress(code, outSlot);
      }
    }
    for (const code of ch.remoteKeys) {
      if (!next.has(code) && !ch.physicalKeys.has(code) && !ch.padKeys.has(code)) {
        ch.keys.delete(code);
      }
    }
    ch.remoteKeys = next;
    ch.remoteSprintDir = sprintDir;
  }

  clearRemote(slot = null) {
    if (slot === 1 || slot === 2) {
      this.applyRemoteState(0, 0, slot);
      return;
    }
    this.applyRemoteState(0, 0, 1);
    this.applyRemoteState(0, 0, 2);
  }

  /** Reconciles a polled pad-code set onto a single input channel. */
  reconcilePadChannel(ch, next) {
    for (const code of next) {
      if (!ch.padKeys.has(code)) {
        ch.justPressed.add(code);
        ch.keys.add(code);
        if (this.onAnyKeyPress) this.onAnyKeyPress(code);
      }
    }
    for (const code of ch.padKeys) {
      if (!next.has(code) && !ch.physicalKeys.has(code) && !ch.remoteKeys.has(code)) {
        ch.keys.delete(code);
      }
    }
    ch.padKeys = next;
  }

  /** Polls connected Web Gamepads once per real-time ticker frame (never during synchronous step()). */
  pollGamepad(pads = globalThis.navigator?.getGamepads?.() ?? []) {
    const activePads = [...pads].filter((p) => p && p.connected !== false);
    if (!this.coopMode) {
      const next = new Set();
      for (const pad of activePads) {
        for (const code of mapGamepadState(pad, this.padKeys)) next.add(code);
      }
      this.reconcilePadChannel(this, next);
      return;
    }
    // In 2P Co-op: 2+ pads -> pad[0] drives P1, pad[1] drives P2; single pad -> drives P2 (Keyboard P1 + Controller P2)
    const p1Next = activePads.length >= 2 ? mapGamepadState(activePads[0], this.padKeys) : new Set();
    const p2Pad = activePads.length >= 2 ? activePads[1] : activePads[0] ?? null;
    const p2Next = p2Pad ? mapGamepadState(p2Pad, this.p2.padKeys) : new Set();
    this.reconcilePadChannel(this, p1Next);
    this.reconcilePadChannel(this.p2, p2Next);
  }

  isDown(...codes) {
    return codes.some((code) => this.keys.has(code));
  }

  isPressed(...codes) {
    return codes.some((code) => this.justPressed.has(code));
  }

  /** True if either P1 or P2 just pressed one of `codes` (used for shared menus, pause, dialogue). */
  isAnyPressed(...codes) {
    return this.isPressed(...codes) || (this.coopMode && this.p2.isPressed(...codes));
  }

  isAnyDown(...codes) {
    return this.isDown(...codes) || (this.coopMode && this.p2.isDown(...codes));
  }

  update() {
    this.justPressed.clear();
    this.p2.update();
  }

  clear() {
    this.physicalKeys.clear();
    this.keys.clear();
    this.justPressed.clear();
    this.remoteSprintDir = 0;
    this.p2.clear();
  }

  destroy() {
    if (this.target?.removeEventListener) {
      this.target.removeEventListener("keydown", this.onKeyDown);
      this.target.removeEventListener("keyup", this.onKeyUp);
      this.target.removeEventListener("blur", this.onBlur);
    }
  }
}
