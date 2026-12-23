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
    // Codes and sprint direction held on each phone, whichever player it currently drives.
    this.phones = { 1: { held: new Set(), sprintDir: 0 }, 2: { held: new Set(), sprintDir: 0 } };
    // 2P modes: which player each physical gamepad belongs to, so losing one never hands the other over.
    this.padOwners = new Map();
    this.lonePadSlot = 2;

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

  /**
   * Splits input between two players, or merges it back. `dropIn` is for P2 joining a running fight:
   * P1 keeps every key they hold and their gamepad. Otherwise held keys are dropped, and a single
   * gamepad goes to P2 (Keyboard P1 + Controller P2).
   */
  setCoopMode(enabled, { dropIn = false } = {}) {
    const next = Boolean(enabled);
    if (next === this.coopMode) return;
    // The arrows and punctuation become P2's keys, so P1 can't go on holding those.
    const kept = dropIn ? [...this.physicalKeys].filter((code) => !(code in P2_KEY_MAP)) : [];
    this.coopMode = next;
    this.padOwners.clear();
    this.lonePadSlot = dropIn ? 1 : 2;
    this.clear();
    this.remoteKeys = this.phonesHeld(this);
    this.p2.remoteKeys = this.phonesHeld(this.p2);
    if (!dropIn) return;
    this.physicalKeys = new Set(kept);
    this.keys = new Set([...kept, ...this.remoteKeys, ...this.padKeys]);
    this.remoteSprintDir = this.phones[1].sprintDir;
    this.p2.keys = new Set(this.p2.remoteKeys);
    this.p2.remoteSprintDir = this.phones[2].sprintDir;
  }

  /** Phones driving `ch`: one each in 2P modes; in solo both drive P1 and P2 has none. */
  phonesOf(ch) {
    if (this.coopMode) return [this.phones[ch === this.p2 ? 2 : 1]];
    return ch === this.p2 ? [] : [this.phones[1], this.phones[2]];
  }

  phonesHeld(ch) {
    return new Set(this.phonesOf(ch).flatMap((phone) => [...phone.held]));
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
   * `slot` is the phone (1 or 2; null for legacy single-pad callers: phone 2 in coopMode, else phone 1).
   * In 2P modes each phone drives its own player. In solo both drive P1, but `onAnyKeyPress` still
   * reports the phone that pressed, so menus can tell the two players apart before P2 exists.
   */
  applyRemoteState(mask, sprintDir = 0, slot = null) {
    const phoneSlot = slot ?? (this.coopMode ? 2 : 1);
    const phone = this.phones[phoneSlot];
    const ch = this.coopMode && phoneSlot === 2 ? this.p2 : this;
    const prev = phone.held;
    phone.held = maskToCodes(mask);
    phone.sprintDir = sprintDir;

    const held = this.phonesHeld(ch);
    for (const code of ch.remoteKeys) {
      if (!held.has(code) && !ch.physicalKeys.has(code) && !ch.padKeys.has(code)) {
        ch.keys.delete(code);
      }
    }
    for (const code of held) ch.keys.add(code);
    ch.remoteKeys = held;
    ch.remoteSprintDir = this.phonesOf(ch).find((p) => p.sprintDir)?.sprintDir ?? 0;

    // Last, because a menu handler may switch scenes (and coopMode) while handling the press.
    for (const code of phone.held) {
      if (prev.has(code)) continue;
      ch.justPressed.add(code);
      if (this.onAnyKeyPress) this.onAnyKeyPress(code, phoneSlot);
    }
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
    const activePads = [...pads].map((pad, i) => ({ pad, id: pad?.index ?? i })).filter(({ pad }) => pad && pad.connected !== false);
    if (!this.coopMode) {
      const next = new Set();
      for (const { pad } of activePads) {
        for (const code of mapGamepadState(pad, this.padKeys)) next.add(code);
      }
      this.reconcilePadChannel(this, next);
      return;
    }
    const owned = this.assignPads(activePads);
    this.reconcilePadChannel(this, mapGamepadState(owned[1], this.padKeys));
    this.reconcilePadChannel(this.p2, mapGamepadState(owned[2], this.p2.padKeys));
  }

  /**
   * 2P modes: the first two gamepads drive P1 and P2 and stay theirs until the mode changes, even if one
   * drops out and comes back. A gamepad that was alone from the start goes to `lonePadSlot`.
   */
  assignPads(activePads) {
    const owned = { 1: null, 2: null };
    const free = [];
    for (const entry of activePads) {
      const slot = this.padOwners.get(entry.id);
      if (slot && !owned[slot]) owned[slot] = entry;
      else free.push(entry);
    }
    if (activePads.length === 1 && free.length === 1) {
      owned[this.lonePadSlot] = free[0];
    } else {
      owned[1] ??= free.shift() ?? null;
      owned[2] ??= free.shift() ?? null;
    }
    if (owned[1] && owned[2]) {
      this.padOwners = new Map([[owned[1].id, 1], [owned[2].id, 2]]);
    }
    return { 1: owned[1]?.pad ?? null, 2: owned[2]?.pad ?? null };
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
