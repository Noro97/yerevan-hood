import { Scene } from "../core/Scene.js";
import { loadProgress } from "../core/progress.js";
import { sfx } from "../core/SoundManager.js";
import { setLang, onLangChange } from "../core/i18n.js";
import { BackgroundView } from "../views/BackgroundView.js";
import { OverlayView } from "../views/OverlayView.js";
import { GameplayScene } from "./GameplayScene.js";

const IGNORED_KEYS = new Set([
  "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight", "Tab",
]);

export class TitleScene extends Scene {
  constructor() {
    super();
    this.app = null;
    this.frame = 0;
    this.progress = null;
    this.selectedChapter = 1;
    this.showMoves = false;
    this.offLang = null;
  }

  onEnter(app) {
    this.app = app;
    this.frame = 0;
    this.progress = loadProgress();
    this.selectedChapter = 1;
    this.showMoves = false;

    this.bg = new BackgroundView();
    this.addChild(this.bg.sky, this.bg.far, this.bg.mid, this.bg.scenery, this.bg.fore);

    this.overlay = new OverlayView();
    this.addChild(this.overlay);
    this.renderOverlay();

    this.offLang = onLangChange(() => this.renderOverlay());
    this.app.input.onAnyKeyPress = (code) => this.handleKey(code);
  }

  renderOverlay() {
    if (!this.overlay || this.overlay.destroyed) return;
    this.overlay.showTitle(this.progress, this.selectedChapter, {
      muted: sfx.muted,
      musicMuted: sfx.musicMuted,
      showMoves: this.showMoves,
      onStart: () => this.startGame(),
      onSelectChapter: (ch) => {
        this.selectedChapter = ch;
        this.renderOverlay();
      },
      onToggleMute: () => {
        sfx.setMuted(!sfx.muted);
        this.renderOverlay();
      },
      onToggleMusic: () => {
        sfx.setMusicMuted(!sfx.musicMuted);
        this.renderOverlay();
      },
      onChangeLang: (code) => {
        setLang(code);
      },
      onToggleMoves: (open) => {
        this.showMoves = Boolean(open);
        this.renderOverlay();
      },
    });
  }

  handleKey(code) {
    if (IGNORED_KEYS.has(code)) return;
    if (this.showMoves) {
      if (code === "Escape" || code === "Enter" || code === "Space" || code === "KeyH") {
        this.showMoves = false;
        this.renderOverlay();
      }
      return;
    }
    if (code === "Escape") return;
    if (code === "KeyM") {
      sfx.setMuted(!sfx.muted);
      this.renderOverlay();
      return;
    }
    if (code === "KeyB") {
      sfx.setMusicMuted(!sfx.musicMuted);
      this.renderOverlay();
      return;
    }
    if (code === "KeyH") {
      this.showMoves = true;
      this.renderOverlay();
      return;
    }
    const maxCh = this.progress?.unlockedChapter ?? 1;
    if (code === "ArrowLeft" || code === "KeyA") {
      if (maxCh > 1) {
        this.selectedChapter = this.selectedChapter > 1 ? this.selectedChapter - 1 : maxCh;
        this.renderOverlay();
      }
      return;
    }
    if (code === "ArrowRight" || code === "KeyD") {
      if (maxCh > 1) {
        this.selectedChapter = this.selectedChapter < maxCh ? this.selectedChapter + 1 : 1;
        this.renderOverlay();
      }
      return;
    }
    if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
      const pick = Number(code.slice(5));
      if (pick <= maxCh) {
        this.selectedChapter = pick;
        this.renderOverlay();
      }
      return;
    }
    if (code === "Enter" || code === "Space" || code === "KeyJ" || code === "KeyZ") {
      this.startGame();
    }
  }

  onExit() {
    this.offLang?.();
    this.offLang = null;
    if (this.app?.input) {
      this.app.input.onAnyKeyPress = null;
    }
    super.onExit();
  }

  update(dt) {
    this.frame += dt;
    // Gentle atmospheric Kond street parallax drift behind the menu card
    const drift = (Math.sin(this.frame * 0.004) * 0.5 + 0.5) * 420;
    this.bg.scenery.x = -drift;
    this.bg.updateCamera(drift);
    this.bg.update(dt, 1);
    this.overlay.updateView(this.frame, "title");
  }

  startGame() {
    this.app.scenes.switchScene(new GameplayScene({ startChapter: this.selectedChapter }));
  }
}
