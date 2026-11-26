import { Scene } from "../core/Scene.js";
import { loadProgress } from "../core/progress.js";
import { sfx } from "../core/SoundManager.js";
import { BackgroundView } from "../views/BackgroundView.js";
import { OverlayView } from "../views/OverlayView.js";
import { GameplayScene } from "./GameplayScene.js";

const IGNORED_KEYS = new Set([
  "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight", "Tab", "Escape",
]);

export class TitleScene extends Scene {
  constructor() {
    super();
    this.app = null;
    this.frame = 0;
    this.progress = null;
    this.selectedChapter = 1;
  }

  onEnter(app) {
    this.app = app;
    this.frame = 0;
    this.progress = loadProgress();
    this.selectedChapter = 1;

    this.bg = new BackgroundView();
    this.addChild(this.bg.sky, this.bg.far, this.bg.mid, this.bg.scenery, this.bg.fore);

    this.overlay = new OverlayView();
    this.overlay.showTitle(this.progress, this.selectedChapter);
    this.addChild(this.overlay);

    this.app.input.onAnyKeyPress = (code) => this.handleKey(code);
  }

  handleKey(code) {
    if (IGNORED_KEYS.has(code)) return;
    if (code === "KeyM") {
      sfx.setMuted(!sfx.muted);
      return;
    }
    if (code === "KeyB") {
      sfx.setMusicMuted(!sfx.musicMuted);
      return;
    }
    const maxCh = this.progress?.unlockedChapter ?? 1;
    if (maxCh > 1) {
      if (code === "ArrowLeft" || code === "KeyA") {
        this.selectedChapter = this.selectedChapter > 1 ? this.selectedChapter - 1 : maxCh;
        this.overlay.showTitle(this.progress, this.selectedChapter);
        return;
      }
      if (code === "ArrowRight" || code === "KeyD") {
        this.selectedChapter = this.selectedChapter < maxCh ? this.selectedChapter + 1 : 1;
        this.overlay.showTitle(this.progress, this.selectedChapter);
        return;
      }
      if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
        const pick = Number(code.slice(5));
        if (pick <= maxCh) {
          this.selectedChapter = pick;
          this.overlay.showTitle(this.progress, this.selectedChapter);
        }
        return;
      }
    }
    this.startGame();
  }

  onExit() {
    if (this.app?.input) {
      this.app.input.onAnyKeyPress = null;
    }
    super.onExit();
  }

  update(dt) {
    this.frame += dt;
    this.overlay.updateView(this.frame, "title");
  }

  startGame() {
    this.app.scenes.switchScene(new GameplayScene({ startChapter: this.selectedChapter }));
  }
}
