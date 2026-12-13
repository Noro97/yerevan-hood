import { Application } from "pixi.js";
import { W, H } from "./Constants.js";
import { InputManager } from "./InputManager.js";
import { SceneManager } from "./SceneManager.js";
import { sfx } from "./SoundManager.js";
import { textureManager } from "./TextureManager.js";

export class GameApp {
  constructor() {
    this.pixiApp = new Application();
    this.input = null;
    this.scenes = null;
    this.timeScale = 1.0;
    this.paused = false;
    this.stepFrame = false;
    this.stepFramesCount = 0;
    // When true every tick advances exactly one frame (dt = timeScale), independent of
    // display refresh rate — required for deterministic replays.
    this.fixedStep = false;
  }

  /** Runs `frames` simulation frames synchronously at dt = 1 (tests, studio frame stepping). */
  step(frames = 1) {
    for (let i = 0; i < frames; i++) {
      this.scenes.update(1);
      this.input.update();
    }
  }

  async init({ onProgress = null, immediateHide = false } = {}) {
    await this.pixiApp.init({
      width: W,
      height: H,
      background: "#241a38",
      antialias: true,
      powerPreference: "high-performance",
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    });

    await textureManager.init(onProgress);

    document.getElementById("game")?.appendChild(this.pixiApp.canvas);
    const loadingEl = document.getElementById("loading");
    if (loadingEl) {
      if (immediateHide) {
        loadingEl.remove();
      } else {
        loadingEl.classList.add("ready");
        const cleanup = () => {
          if (loadingEl.isConnected) loadingEl.remove();
        };
        loadingEl.addEventListener("transitionend", cleanup, { once: true });
        setTimeout(cleanup, 360);
      }
    }

    this.input = new InputManager();
    this.scenes = new SceneManager(this);

    // Persistent lightweight audio unlocker: keeps WebAudio alive across Chrome/Safari/WebView
    // autoplay policies, modifier-only first keypresses, tab switches, and OS audio sleep.
    const unlockAudio = () => {
      if (!sfx.ctx || sfx.ctx.state !== "running") sfx.unlock();
    };
    for (const ev of ["keydown", "pointerdown", "pointerup", "click", "touchend"]) {
      window.addEventListener(ev, unlockAudio, { capture: true, passive: true });
    }
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && sfx.ctx && sfx.ctx.state !== "running") sfx.unlock();
    });

    this.pixiApp.ticker.add((tk) => {
      let dt = this.fixedStep ? 1 : Math.min(tk.deltaTime, 2.5);

      if (this.paused) {
        if (this.stepFramesCount > 0) {
          this.stepFramesCount--;
          dt = 1.0;
        } else if (this.stepFrame) {
          this.stepFrame = false;
          dt = 1.0;
        } else {
          dt = 0;
        }
      } else {
        dt *= this.timeScale;
      }
      
      // Presses are only consumed by a frame that actually ran, so a paused app (or one
      // driven externally through step()) keeps them for the next simulated frame.
      if (dt > 0) {
        this.input.pollGamepad();
        this.scenes.update(dt);
        this.input.update();
      }
    });
  }

  /** True when the browser or PWA window is currently in DOM fullscreen mode. */
  get isFullscreen() {
    if (typeof document === "undefined") return false;
    return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  }

  /** Toggles borderless fullscreen cleanly across Chromium, Safari, and standalone PWA windows. */
  async toggleFullscreen() {
    if (typeof document === "undefined") return false;
    try {
      if (this.isFullscreen) {
        await (document.exitFullscreen?.() ?? document.webkitExitFullscreen?.());
      } else {
        const el = document.documentElement;
        await (el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.());
      }
      return this.isFullscreen;
    } catch {
      return this.isFullscreen;
    }
  }

  /**
   * Switches to the initial scene.
   * @param {Scene} scene - The scene to start the application with.
   */
  start(scene) {
    this.scenes.switchScene(scene);
  }
}
