import { Scene } from "../core/Scene.js";
import { DIFFICULTY_IDS, HERO_IDS } from "../data/combat.js";
import { loadProgress, setDifficulty, setHero } from "../core/progress.js";
import { sfx } from "../core/SoundManager.js";
import { LANGS, getLang, setLang, onLangChange } from "../core/i18n.js";
import { BackgroundView } from "../views/BackgroundView.js";
import { OverlayView } from "../views/OverlayView.js";
import { GameplayScene } from "./GameplayScene.js";

const IGNORED_KEYS = new Set([
  "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight", "Tab",
]);
const MENU_ROWS = 6; // 0: Play, 1: Hero, 2: Difficulty, 3: Chapter, 4: Utilities, 5: Language

export class TitleScene extends Scene {
  constructor() {
    super();
    this.app = null;
    this.frame = 0;
    this.progress = null;
    this.selectedChapter = 1;
    this.difficulty = "normal";
    this.hero = "davo";
    this.focusRow = 0;
    this.playCol = 0; // 0: Play, 1: 2P Co-op, 2: Boss Rush
    this.utilCol = 0;
    this.showMoves = false;
    this.showPad = false;
    this.showTrophies = false;
    this.offLang = null;
    this.offPad = null;
    this.wasPadConnected = false;
  }

  onEnter(app) {
    this.app = app;
    this.frame = 0;
    this.progress = loadProgress();
    this.selectedChapter = 1;
    this.difficulty = this.progress.difficulty ?? "normal";
    this.hero = this.progress.hero ?? "davo";
    this.focusRow = 0;
    this.playCol = 0;
    this.utilCol = 0;
    this.showMoves = false;
    this.showPad = false;
    this.showTrophies = false;
    this.wasPadConnected = Boolean(app.remotePad?.isPhoneConnected);
    app.remotePad?.sendTelemetry({ inGame: false });

    this.bg = new BackgroundView();
    this.addChild(this.bg.sky, this.bg.far, this.bg.skyFx, this.bg.mid, this.bg.scenery, this.bg.fore);

    this.overlay = new OverlayView();
    this.addChild(this.overlay);
    this.renderOverlay();

    this.offLang = onLangChange(() => this.renderOverlay());
    this.offPad = app.remotePad?.onChange((info) => {
      if (info.isPhoneConnected && !this.wasPadConnected) {
        try { sfx.unlock(); sfx.coin(); } catch { /* ignore */ }
      }
      this.wasPadConnected = Boolean(info.isPhoneConnected);
      this.renderOverlay();
    }) ?? null;
    this.app.input.onAnyKeyPress = (code) => this.handleKey(code);
  }

  selectHero(id) {
    if (!HERO_IDS.includes(id)) return;
    this.hero = id;
    this.progress = setHero(id);
    this.renderOverlay();
  }

  cycleHero(delta) {
    const idx = HERO_IDS.indexOf(this.hero);
    const next = HERO_IDS[(idx + delta + HERO_IDS.length) % HERO_IDS.length];
    this.selectHero(next);
  }

  selectDifficulty(id) {
    if (!DIFFICULTY_IDS.includes(id)) return;
    this.difficulty = id;
    this.progress = setDifficulty(id);
    this.renderOverlay();
  }

  cycleDifficulty(delta) {
    const idx = DIFFICULTY_IDS.indexOf(this.difficulty);
    const next = DIFFICULTY_IDS[(idx + delta + DIFFICULTY_IDS.length) % DIFFICULTY_IDS.length];
    this.selectDifficulty(next);
  }

  cycleChapter(delta) {
    const maxCh = this.progress?.unlockedChapter ?? 1;
    if (maxCh <= 1) return;
    this.selectedChapter = ((this.selectedChapter - 1 + delta + maxCh) % maxCh) + 1;
    this.renderOverlay();
  }

  cycleLang(delta) {
    const idx = LANGS.indexOf(getLang());
    const next = LANGS[(idx + delta + LANGS.length) % LANGS.length];
    setLang(next);
  }

  navTick() {
    try { sfx.unlock(); sfx.pickup(); } catch { /* ignore in headless */ }
  }

  renderOverlay() {
    if (!this.overlay || this.overlay.destroyed) return;
    this.overlay.showTitle(this.progress, this.selectedChapter, {
      difficulty: this.difficulty,
      hero: this.hero,
      focusRow: this.focusRow,
      playCol: this.playCol,
      utilCol: this.utilCol,
      muted: sfx.muted,
      musicMuted: sfx.musicMuted,
      showMoves: this.showMoves,
      showPad: this.showPad,
      showTrophies: this.showTrophies,
      padInfo: this.app?.remotePad?.getPairInfo() ?? null,
      onStart: () => this.startGame(),
      onStartCoop: () => this.startCoop(),
      onStartBossRush: () => this.startBossRush(),
      onStartTraining: () => this.startTraining(),
      onSelectHero: (id) => {
        this.focusRow = 1;
        this.selectHero(id);
      },
      onSelectDifficulty: (id) => {
        this.focusRow = 2;
        this.selectDifficulty(id);
      },
      onSelectChapter: (ch) => {
        this.focusRow = 3;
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
        this.showPad = false;
        this.showTrophies = false;
        this.showMoves = Boolean(open);
        this.renderOverlay();
      },
      onToggleTrophies: (open) => {
        this.showPad = false;
        this.showMoves = false;
        this.showTrophies = Boolean(open);
        if (this.showTrophies) this.progress = loadProgress();
        this.renderOverlay();
      },
      onTogglePad: this.app?.remotePad
        ? (open) => {
          this.showMoves = false;
          this.showTrophies = false;
          this.showPad = Boolean(open);
          if (this.showPad) this.app.remotePad.startP2P();
          this.renderOverlay();
        }
        : null,
      onNewPadCode: this.app?.remotePad
        ? () => {
          this.app.remotePad.regenerateRoom();
          this.renderOverlay();
        }
        : null,
    });
  }

  handleKey(code) {
    if (IGNORED_KEYS.has(code)) return;
    if (code === "KeyF") {
      this.app?.toggleFullscreen?.();
      return;
    }
    if (this.showPad) {
      if (code === "Escape" || code === "Enter" || code === "Space" || code === "KeyP" || code === "KeyK" || code === "KeyJ") {
        this.showPad = false;
        this.renderOverlay();
      }
      return;
    }
    if (this.showTrophies) {
      if (code === "Escape" || code === "Enter" || code === "Space" || code === "KeyT" || code === "KeyK" || code === "KeyJ") {
        this.showTrophies = false;
        this.renderOverlay();
      }
      return;
    }
    if (this.showMoves) {
      if (code === "Escape" || code === "Enter" || code === "Space" || code === "KeyH" || code === "KeyK" || code === "KeyJ") {
        this.showMoves = false;
        this.renderOverlay();
      }
      return;
    }
    if (code === "Escape") return;
    if (code === "KeyT") {
      this.progress = loadProgress();
      this.showTrophies = true;
      this.renderOverlay();
      return;
    }
    if (code === "KeyP" && this.app?.remotePad) {
      this.showPad = true;
      this.app.remotePad.startP2P();
      this.renderOverlay();
      return;
    }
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
    if (code === "ArrowUp" || code === "KeyW") {
      this.focusRow = (this.focusRow - 1 + MENU_ROWS) % MENU_ROWS;
      this.navTick();
      this.renderOverlay();
      return;
    }
    if (code === "ArrowDown" || code === "KeyS") {
      this.focusRow = (this.focusRow + 1) % MENU_ROWS;
      this.navTick();
      this.renderOverlay();
      return;
    }
    if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowRight" || code === "KeyD") {
      const delta = (code === "ArrowLeft" || code === "KeyA") ? -1 : 1;
      if (this.focusRow === 0) {
        this.playCol = (this.playCol + delta + 3) % 3;
        this.navTick();
        this.renderOverlay();
      } else if (this.focusRow === 1) {
        this.navTick();
        this.cycleHero(delta);
      } else if (this.focusRow === 2) {
        this.navTick();
        this.cycleDifficulty(delta);
      } else if (this.focusRow === 4) {
        this.utilCol = (this.utilCol + delta + 4) % 4;
        this.navTick();
        this.renderOverlay();
      } else if (this.focusRow === 5) {
        this.navTick();
        this.cycleLang(delta);
      } else {
        this.cycleChapter(delta);
      }
      return;
    }
    if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
      const maxCh = this.progress?.unlockedChapter ?? 1;
      const pick = Number(code.slice(5));
      if (pick <= maxCh) {
        this.selectedChapter = pick;
        this.renderOverlay();
      }
      return;
    }
    if (code === "Enter" || code === "Space" || code === "KeyJ" || code === "KeyZ") {
      if (this.focusRow === 1) {
        this.navTick();
        this.cycleHero(1);
      } else if (this.focusRow === 2) {
        this.navTick();
        this.cycleDifficulty(1);
      } else if (this.focusRow === 4) {
        this.navTick();
        if (this.utilCol === 0) {
          this.startTraining();
        } else if (this.utilCol === 1) {
          this.showMoves = true;
          this.renderOverlay();
        } else if (this.utilCol === 2) {
          sfx.setMuted(!sfx.muted);
          this.renderOverlay();
        } else {
          sfx.setMusicMuted(!sfx.musicMuted);
          this.renderOverlay();
        }
      } else if (this.focusRow === 5) {
        this.navTick();
        this.cycleLang(1);
      } else if (this.focusRow === 0 && this.playCol === 1) {
        this.startCoop();
      } else if (this.focusRow === 0 && this.playCol === 2) {
        this.startBossRush();
      } else {
        this.startGame();
      }
    }
  }

  onExit() {
    this.offLang?.();
    this.offLang = null;
    this.offPad?.();
    this.offPad = null;
    if (this.app?.input) {
      this.app.input.onAnyKeyPress = null;
    }
    this.bg?.destroy();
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
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: this.selectedChapter,
      difficulty: this.difficulty,
      hero: this.hero,
    }));
  }

  startCoop() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: this.selectedChapter,
      difficulty: this.difficulty,
      hero: this.hero,
      coop: true,
    }));
  }

  startBossRush() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      bossRush: true,
    }));
  }

  startTraining() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      training: true,
    }));
  }
}
