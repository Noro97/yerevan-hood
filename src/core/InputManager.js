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

export class InputManager {
  constructor(target = globalThis.window ?? null) {
    this.target = target;
    this.keys = new Set();
    this.justPressed = new Set();
    this.physicalKeys = new Set();
    this.remoteKeys = new Set();
    this.padKeys = new Set();
    this.remoteSprintDir = 0;

    this.onKeyDown = (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      if (!e.repeat && !this.physicalKeys.has(e.code)) {
        this.justPressed.add(e.code);
      }
      this.physicalKeys.add(e.code);
      this.keys.add(e.code);

      if (this.onAnyKeyPress && !e.repeat) {
        this.onAnyKeyPress(e.code);
      }
    };

    this.onKeyUp = (e) => {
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
    };

    if (this.target?.addEventListener) {
      this.target.addEventListener("keydown", this.onKeyDown);
      this.target.addEventListener("keyup", this.onKeyUp);
      this.target.addEventListener("blur", this.onBlur);
    }

    this.onAnyKeyPress = null;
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

  /** Reconciles full remote gamepad bitmask + sprint direction cleanly (zero stuck keys). */
  applyRemoteState(mask, sprintDir = 0) {
    const next = maskToCodes(mask);
    for (const code of next) {
      if (!this.remoteKeys.has(code)) {
        this.justPressed.add(code);
        this.keys.add(code);
        if (this.onAnyKeyPress) this.onAnyKeyPress(code);
      }
    }
    for (const code of this.remoteKeys) {
      if (!next.has(code) && !this.physicalKeys.has(code) && !this.padKeys.has(code)) {
        this.keys.delete(code);
      }
    }
    this.remoteKeys = next;
    this.remoteSprintDir = sprintDir;
  }

  clearRemote() {
    this.applyRemoteState(0, 0);
  }

  /** Polls connected Web Gamepads once per real-time ticker frame (never during synchronous step()). */
  pollGamepad(pads = globalThis.navigator?.getGamepads?.() ?? []) {
    const next = new Set();
    for (const pad of pads) {
      if (!pad) continue;
      for (const code of mapGamepadState(pad, this.padKeys)) next.add(code);
    }
    for (const code of next) {
      if (!this.padKeys.has(code)) {
        this.justPressed.add(code);
        this.keys.add(code);
        if (this.onAnyKeyPress) this.onAnyKeyPress(code);
      }
    }
    for (const code of this.padKeys) {
      if (!next.has(code) && !this.physicalKeys.has(code) && !this.remoteKeys.has(code)) {
        this.keys.delete(code);
      }
    }
    this.padKeys = next;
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
    this.keys.clear();
    this.justPressed.clear();
    this.remoteSprintDir = 0;
  }

  destroy() {
    if (this.target?.removeEventListener) {
      this.target.removeEventListener("keydown", this.onKeyDown);
      this.target.removeEventListener("keyup", this.onKeyUp);
      this.target.removeEventListener("blur", this.onBlur);
    }
  }
}
