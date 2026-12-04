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

  async init() {
    await this.pixiApp.init({
      width: W,
      height: H,
      background: "#241a38",
      antialias: true,
      resolution: Math.min(globalThis.devicePixelRatio || 1, 2),
    });

    await textureManager.init();

    document.getElementById("loading")?.remove();
    document.getElementById("game")?.appendChild(this.pixiApp.canvas);

    this.input = new InputManager();
    this.scenes = new SceneManager(this);

    const unlockAudio = () => {
      sfx.unlock();
      window.removeEventListener("keydown", unlockAudio);
      window.removeEventListener("pointerdown", unlockAudio);
    };
    window.addEventListener("keydown", unlockAudio, { once: true });
    window.addEventListener("pointerdown", unlockAudio, { once: true });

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
