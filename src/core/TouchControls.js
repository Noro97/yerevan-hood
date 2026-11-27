import { sfx } from "./SoundManager.js";

const DIRS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"];

/**
 * Responsive touch overlay for mobile/tablet browsers (auto-enabled on coarse-pointer
 * devices or when `?touch` is in the URL; never loaded in Studio).
 */
export function shouldEnableTouch() {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).has("touch")) return true;
  return Boolean(window.matchMedia?.("(pointer: coarse)").matches || navigator.maxTouchPoints > 0);
}

export class TouchControls {
  constructor(input, parent = document.body) {
    this.input = input;
    this.root = document.createElement("div");
    this.root.id = "touch-controls";
    this.root.setAttribute("aria-label", "Touch controls");

    const topBar = this.makeGroup("touch-top", [
      { label: "↺", code: "KeyR", cls: "pill", title: "Restart" },
      { label: "🔊", code: "KeyM", cls: "pill", title: "Sound" },
      { label: "🎵", code: "KeyB", cls: "pill", title: "Music" },
      { label: "⏸", code: "Escape", cls: "pill", title: "Pause" },
    ]);

    const dpad = this.makeStick();

    const actions = this.makeGroup("touch-actions", [
      { label: "⚡", code: "KeyU", cls: "act super", title: "Super" },
      { label: "THROW", code: "KeyE", cls: "act small", title: "Throw" },
      { label: "ROLL", code: "KeyL", cls: "act small", title: "Roll" },
      { label: "JUMP", code: "Space", cls: "act jump", title: "Jump" },
      { label: "K", code: "KeyK", cls: "act kick", title: "Kick" },
      { label: "J", code: "KeyJ", cls: "act punch", title: "Punch / Fire" },
    ]);

    this.root.append(topBar, dpad, actions);
    parent.appendChild(this.root);
  }

  makeGroup(className, defs) {
    const wrap = document.createElement("div");
    wrap.className = className;
    for (const def of defs) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tbtn ${def.cls}`;
      btn.textContent = def.label;
      btn.setAttribute("aria-label", def.title);
      this.bindButton(btn, def.code);
      wrap.appendChild(btn);
    }
    return wrap;
  }

  bindButton(el, code) {
    let activeId = null;
    const down = (e) => {
      e.preventDefault();
      sfx.unlock();
      if (activeId !== null) return;
      activeId = e.pointerId;
      el.setPointerCapture?.(e.pointerId);
      el.classList.add("active");
      this.input.pressVirtual(code);
    };
    const up = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      el.classList.remove("active");
      this.input.releaseVirtual(code);
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
  }

  /** 8-way thumbstick D-pad supporting smooth thumb sliding without lifting. */
  makeStick() {
    const pad = document.createElement("div");
    pad.className = "touch-dpad";
    const knob = document.createElement("div");
    knob.className = "touch-knob";
    pad.appendChild(knob);

    let activeId = null;
    const maxR = 38;
    const engage = 14;
    const releaseThresh = 8;
    const sprintEngage = 34;
    const sprintRelease = 26;
    const held = new Set();

    const setDirs = (dx, dy) => {
      const want = new Set();
      if (dx < -(held.has("ArrowLeft") ? releaseThresh : engage)) want.add("ArrowLeft");
      if (dx > (held.has("ArrowRight") ? releaseThresh : engage)) want.add("ArrowRight");
      if (dy < -(held.has("ArrowUp") ? releaseThresh : engage)) want.add("ArrowUp");
      if (dy > (held.has("ArrowDown") ? releaseThresh : engage)) want.add("ArrowDown");
      for (const code of DIRS) {
        if (want.has(code)) {
          held.add(code);
          this.input.pressVirtual(code);
        } else {
          held.delete(code);
          this.input.releaseVirtual(code);
        }
      }
      const sprintDir = this.input.touchSprintDir || 0;
      if (Math.abs(dx) >= sprintEngage) this.input.touchSprintDir = Math.sign(dx);
      else if (sprintDir && (Math.abs(dx) < sprintRelease || Math.sign(dx) !== sprintDir)) this.input.touchSprintDir = 0;

      const dist = Math.hypot(dx, dy);
      const scale = dist > maxR ? maxR / dist : 1;
      knob.style.transform = `translate(${dx * scale}px, ${dy * scale}px)`;
    };

    const updateFromEvent = (e) => {
      const r = pad.getBoundingClientRect();
      setDirs(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2));
    };

    pad.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      sfx.unlock();
      if (activeId !== null) return;
      activeId = e.pointerId;
      pad.setPointerCapture?.(e.pointerId);
      pad.classList.add("active");
      updateFromEvent(e);
    });
    pad.addEventListener("pointermove", (e) => {
      if (e.pointerId !== activeId) return;
      e.preventDefault();
      updateFromEvent(e);
    });
    const release = (e) => {
      if (e.pointerId !== activeId) return;
      activeId = null;
      pad.classList.remove("active");
      setDirs(0, 0);
    };
    pad.addEventListener("pointerup", release);
    pad.addEventListener("pointercancel", release);
    pad.addEventListener("lostpointercapture", release);

    return pad;
  }

  destroy() {
    for (const code of [...this.input.touchKeys]) this.input.releaseVirtual(code);
    this.root.remove();
  }
}
