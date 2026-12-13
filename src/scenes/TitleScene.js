import { Container } from "pixi.js";
import { Scene } from "../core/Scene.js";
import { DIFFICULTY_IDS, HERO_IDS, MUTATOR_IDS, getHero } from "../data/combat.js";
import { loadProgress, setDifficulty, setHero } from "../core/progress.js";
import { sfx } from "../core/SoundManager.js";
import { setLang, onLangChange } from "../core/i18n.js";
import { FighterModel } from "../models/FighterModel.js";
import { BackgroundView } from "../views/BackgroundView.js";
import { FighterView } from "../views/FighterView.js";
import { OverlayView } from "../views/OverlayView.js";
import { GameplayScene } from "./GameplayScene.js";

const IGNORED_KEYS = new Set([
  "ShiftLeft", "ShiftRight", "ControlLeft", "ControlRight",
  "AltLeft", "AltRight", "MetaLeft", "MetaRight", "Tab",
]);
const MAIN_ITEMS = 4; // 0: Play, 1: Trophies, 2: Controls, 3: Settings
const PLAY_MODES = ["story", "coop", "cascade", "rush", "training"];
const SETUP_ROWS = 6; // 0: Mode, 1: Fighter, 2: Chapter, 3: Difficulty, 4: Mutators, 5: Start Fight

export class TitleScene extends Scene {
  constructor() {
    super();
    this.app = null;
    this.frame = 0;
    this.progress = null;
    this.screen = "main"; // "main" | "play" | "trophies" | "moves" | "settings" | "pad"
    this.menuIndex = 0;
    this.setupFocus = 5; // defaults to Start Fight CTA for 1-click/1-Enter launch
    this.playMode = "story";
    this.selectedChapter = 1;
    this.difficulty = "normal";
    this.hero = "davo";
    this.mutators = [];
    this.mutatorCursor = 0;
    this.heroStage = null;
    this.previewModel = null;
    this.previewView = null;
    this.preview2Model = null;
    this.preview2View = null;
    this.padReturnScreen = "settings";
    this.readyP1 = false;
    this.readyP2 = false;
    this.offLang = null;
    this.offPad = null;
    this.wasPadCount = 0;
  }

  onEnter(app) {
    this.app = app;
    this.frame = 0;
    this.progress = loadProgress();
    this.screen = "main";
    this.padReturnScreen = "settings";
    this.readyP1 = false;
    this.readyP2 = false;
    this.menuIndex = 0;
    this.setupFocus = 5;
    this.playMode = "story";
    this.selectedChapter = 1;
    this.difficulty = this.progress.difficulty ?? "normal";
    this.hero = this.progress.hero ?? "davo";
    this.mutators = [];
    this.mutatorCursor = 0;
    this.wasPadCount = app.remotePad?.connectedCount ?? 0;
    app.remotePad?.sendTelemetry({ inGame: false }, "all");

    this.bg = new BackgroundView();
    this.heroStage = new Container();
    this.buildHeroPreview(false);

    this.overlay = new OverlayView();
    this.addChild(
      this.bg.sky, this.bg.far, this.bg.skyFx, this.bg.mid,
      this.bg.scenery, this.bg.fore, this.bg.rainLayer, this.overlay, this.heroStage,
    );
    this.renderOverlay();

    this.offLang = onLangChange(() => this.renderOverlay());
    this.offPad = app.remotePad?.onChange((info) => {
      const nextCount = info.connectedCount ?? (info.isPhoneConnected ? 1 : 0);
      if (nextCount > this.wasPadCount) {
        try { sfx.unlock(); sfx.coin(); } catch { /* ignore */ }
      }
      this.wasPadCount = nextCount;
      this.renderOverlay();
    }) ?? null;
    this.app.input.onAnyKeyPress = (code, slot = 1) => this.handleKey(code, slot);
  }

  /** Spawns or refreshes the live standing Kond hero preview(s) on the right sidewalk. */
  buildHeroPreview(flex = false) {
    if (!this.heroStage) return;
    for (const c of this.heroStage.removeChildren()) {
      if (!c.destroyed) c.destroy({ children: true, texture: false });
    }
    this.preview2Model = null;
    this.preview2View = null;
    const isCoopPreview = this.screen === "play" && this.playMode === "coop";
    const cfg = getHero(this.hero);
    const sc = cfg.scale * (isCoopPreview ? 1.32 : 1.42);
    this.previewModel = new FighterModel({
      x: isCoopPreview ? 690 : 745,
      y: 472,
      isPlayer: true,
      heroId: this.hero,
      scale: sc,
    });
    this.previewModel.facing = -1;
    if (flex) this.previewModel.tryAttack("punch");
    this.previewView = new FighterView(cfg.spriteKey ?? "player", true, sc);
    this.previewView.updateView(0, this.previewModel);
    this.heroStage.addChild(this.previewView);

    if (isCoopPreview) {
      const sc2 = getHero("davo").scale * 1.32;
      this.preview2Model = new FighterModel({
        x: 834,
        y: 478,
        isPlayer: true,
        heroId: "davo",
        scale: sc2,
      });
      this.preview2Model.facing = -1;
      if (flex) this.preview2Model.tryAttack("punch");
      this.preview2View = new FighterView("player2", true, sc2);
      this.preview2View.updateView(0, this.preview2Model);
      this.heroStage.addChild(this.preview2View);
    }
  }

  setScreen(next, returnFromPad = null) {
    const prev = this.screen;
    this.screen = next;
    if (next === "trophies") this.progress = loadProgress();
    if (next === "pad") {
      this.padReturnScreen = returnFromPad ?? (prev === "play" ? "play" : "settings");
      this.app?.remotePad?.startDualP2P?.();
    }
    if (next === "play") this.setupFocus = 5;
    if ((prev === "play" || next === "play") && this.playMode === "coop") {
      this.buildHeroPreview(false);
    }
    this.syncStagePreview();
    this.renderOverlay();
  }

  /** Syncs live Night Cascade backdrop & Always Rain preview while toggling Fight Setup options. */
  syncStagePreview() {
    if (!this.bg) return;
    const isCascade = this.screen === "play" && this.playMode === "cascade";
    this.bg.setCascadeMode(isCascade);
    this.bg.setForceRain(this.screen === "play" && this.mutators.includes("rain"));
  }

  selectMode(id) {
    if (!PLAY_MODES.includes(id)) return;
    const wasCoop = this.playMode === "coop";
    this.playMode = id;
    this.readyP1 = false;
    this.readyP2 = false;
    if (wasCoop !== (id === "coop")) this.buildHeroPreview(id === "coop");
    this.syncStagePreview();
    this.renderOverlay();
  }

  toggleMutator(id) {
    if (!MUTATOR_IDS.includes(id)) return;
    if (this.mutators.includes(id)) {
      this.mutators = this.mutators.filter((m) => m !== id);
    } else {
      this.mutators = [...this.mutators, id];
    }
    this.mutatorCursor = Math.max(0, MUTATOR_IDS.indexOf(id));
    this.navTick();
    this.syncStagePreview();
    this.renderOverlay();
  }

  cycleMode(delta) {
    const idx = PLAY_MODES.indexOf(this.playMode);
    this.selectMode(PLAY_MODES[(idx + delta + PLAY_MODES.length) % PLAY_MODES.length]);
  }

  selectHero(id) {
    if (!HERO_IDS.includes(id)) return;
    const changed = id !== this.hero;
    this.hero = id;
    this.progress = setHero(id);
    if (changed) this.buildHeroPreview(true);
    this.renderOverlay();
  }

  cycleHero(delta) {
    const idx = HERO_IDS.indexOf(this.hero);
    this.selectHero(HERO_IDS[(idx + delta + HERO_IDS.length) % HERO_IDS.length]);
  }

  selectDifficulty(id) {
    if (!DIFFICULTY_IDS.includes(id)) return;
    this.difficulty = id;
    this.progress = setDifficulty(id);
    this.renderOverlay();
  }

  cycleDifficulty(delta) {
    const idx = DIFFICULTY_IDS.indexOf(this.difficulty);
    this.selectDifficulty(DIFFICULTY_IDS[(idx + delta + DIFFICULTY_IDS.length) % DIFFICULTY_IDS.length]);
  }

  cycleChapter(delta) {
    const maxCh = this.progress?.unlockedChapter ?? 1;
    if (maxCh <= 1) return;
    this.selectedChapter = ((this.selectedChapter - 1 + delta + maxCh) % maxCh) + 1;
    this.renderOverlay();
  }

  navTick() {
    try { sfx.unlock(); sfx.pickup(); } catch { /* ignore in headless */ }
  }

  launchSelectedMode() {
    if (this.playMode === "coop") this.startCoop();
    else if (this.playMode === "cascade") this.startCascade();
    else if (this.playMode === "rush") this.startBossRush();
    else if (this.playMode === "training") this.startTraining();
    else this.startGame();
  }

  renderOverlay() {
    if (!this.overlay || this.overlay.destroyed) return;
    const showPreview = this.screen === "main" || this.screen === "play";
    if (this.heroStage) this.heroStage.visible = showPreview;

    this.overlay.showTitle(this.progress, this.selectedChapter, {
      screen: this.screen,
      menuIndex: this.menuIndex,
      setupFocus: this.setupFocus,
      playMode: this.playMode,
      difficulty: this.difficulty,
      hero: this.hero,
      mutators: this.mutators,
      mutatorCursor: this.mutatorCursor,
      readyP1: this.readyP1,
      readyP2: this.readyP2,
      showHeroBadge: this.screen === "play",
      muted: sfx.muted,
      musicMuted: sfx.musicMuted,
      volume: sfx.volume,
      musicVolume: sfx.musicVolume,
      padInfo: this.app?.remotePad?.getPairInfo() ?? null,
      onSetScreen: (sc) => this.setScreen(sc),
      onHoverMenu: (idx) => {
        if (this.menuIndex !== idx) {
          this.menuIndex = idx;
          this.renderOverlay();
        }
      },
      onSelectMode: (id) => {
        this.setupFocus = 0;
        this.selectMode(id);
      },
      onSelectHero: (id) => {
        this.setupFocus = 1;
        this.selectHero(id);
      },
      onSelectChapter: (ch) => {
        this.setupFocus = 2;
        this.selectedChapter = ch;
        this.renderOverlay();
      },
      onSelectDifficulty: (id) => {
        this.setupFocus = 3;
        this.selectDifficulty(id);
      },
      onToggleMutator: (id) => {
        this.setupFocus = 4;
        this.toggleMutator(id);
      },
      onLaunch: () => this.launchSelectedMode(),
      onToggleMute: () => {
        sfx.setMuted(!sfx.muted);
        this.renderOverlay();
      },
      onToggleMusic: () => {
        sfx.setMusicMuted(!sfx.musicMuted);
        this.renderOverlay();
      },
      onStepVolume: (d) => {
        sfx.stepVolume(d);
        this.navTick();
        this.renderOverlay();
      },
      onStepMusicVolume: (d) => {
        sfx.stepMusicVolume(d);
        this.renderOverlay();
      },
      onChangeLang: (code) => {
        setLang(code);
      },
      onTogglePad: this.app?.remotePad
        ? (open, fromScreen = null) => this.setScreen(open ? "pad" : this.padReturnScreen, fromScreen)
        : null,
      onClosePad: () => this.setScreen(this.padReturnScreen),
      onNewPadCode: this.app?.remotePad
        ? (slot = 1) => {
          this.app.remotePad.regenerateRoom(slot);
          this.renderOverlay();
        }
        : null,
    });
  }

  handleKey(code, slot = 1) {
    if (IGNORED_KEYS.has(code)) return;
    if (code === "KeyF") {
      this.app?.toggleFullscreen?.();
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

    // Modal sub-screens: Esc / Back closes cleanly
    if (this.screen === "pad") {
      if (code === "Escape" || code === "Enter" || code === "Space" || code === "KeyK" || code === "KeyJ") {
        this.setScreen(this.padReturnScreen);
      }
      return;
    }
    if (this.screen === "trophies" || this.screen === "moves" || this.screen === "settings") {
      if (code === "Escape" || code === "KeyK" || (this.screen !== "settings" && (code === "Enter" || code === "Space" || code === "KeyJ"))) {
        this.setScreen("main");
      }
      return;
    }

    // PLAY SETUP sub-screen keyboard navigation
    if (this.screen === "play") {
      if (code === "Escape") {
        this.navTick();
        this.setScreen("main");
        return;
      }
      if (code === "ArrowUp" || code === "KeyW") {
        this.setupFocus = (this.setupFocus - 1 + SETUP_ROWS) % SETUP_ROWS;
        this.navTick();
        this.renderOverlay();
        return;
      }
      if (code === "ArrowDown" || code === "KeyS") {
        this.setupFocus = (this.setupFocus + 1) % SETUP_ROWS;
        this.navTick();
        this.renderOverlay();
        return;
      }
      if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowRight" || code === "KeyD") {
        const delta = (code === "ArrowLeft" || code === "KeyA") ? -1 : 1;
        this.navTick();
        if (this.setupFocus === 0) this.cycleMode(delta);
        else if (this.setupFocus === 1) this.cycleHero(delta);
        else if (this.setupFocus === 2) this.cycleChapter(delta);
        else if (this.setupFocus === 3) this.cycleDifficulty(delta);
        else if (this.setupFocus === 4) {
          this.mutatorCursor = (this.mutatorCursor + delta + MUTATOR_IDS.length) % MUTATOR_IDS.length;
          this.renderOverlay();
        }
        return;
      }
      if (code === "Digit1" || code === "Digit2" || code === "Digit3") {
        const pick = Number(code.slice(5));
        if (pick <= (this.progress?.unlockedChapter ?? 1)) {
          this.selectedChapter = pick;
          this.renderOverlay();
        }
        return;
      }
      if (code === "Enter" || code === "Space" || code === "KeyJ" || code === "KeyZ") {
        if (this.setupFocus === 4 && this.playMode !== "training") {
          this.toggleMutator(MUTATOR_IDS[this.mutatorCursor]);
          return;
        }
        // Dual-phone READY-up handshake in 2P Co-op: when 2 phones are linked, each phone presses Punch/Jump to ready up and launch hands-free!
        const dualPhones = this.playMode === "coop" && (this.app?.remotePad?.connectedCount ?? 0) >= 2;
        if (dualPhones && code !== "Enter") {
          if (slot === 2) this.readyP2 = !this.readyP2;
          else this.readyP1 = !this.readyP1;
          this.navTick();
          if (this.readyP1 && this.readyP2) {
            this.launchSelectedMode();
          } else {
            this.renderOverlay();
          }
          return;
        }
        this.launchSelectedMode();
      }
      return;
    }

    // MAIN TITLE SCREEN navigation (4 clean items)
    if (code === "KeyT") {
      this.setScreen("trophies");
      return;
    }
    if (code === "KeyH") {
      this.setScreen("moves");
      return;
    }
    if (code === "KeyP" && this.app?.remotePad) {
      this.setScreen("pad");
      return;
    }
    if (code === "ArrowUp" || code === "KeyW") {
      this.menuIndex = (this.menuIndex - 1 + MAIN_ITEMS) % MAIN_ITEMS;
      this.navTick();
      this.renderOverlay();
      return;
    }
    if (code === "ArrowDown" || code === "KeyS") {
      this.menuIndex = (this.menuIndex + 1) % MAIN_ITEMS;
      this.navTick();
      this.renderOverlay();
      return;
    }
    if (code === "Enter" || code === "Space" || code === "KeyJ" || code === "KeyZ") {
      this.navTick();
      if (this.menuIndex === 0) this.setScreen("play");
      else if (this.menuIndex === 1) this.setScreen("trophies");
      else if (this.menuIndex === 2) this.setScreen("moves");
      else this.setScreen("settings");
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
    const isCascade = Boolean(this.bg?.cascadeMode);
    const drift = isCascade ? 0 : (Math.sin(this.frame * 0.004) * 0.5 + 0.5) * 420;
    this.bg.scenery.x = -drift;
    this.bg.updateCamera(drift);
    this.bg.update(dt, isCascade ? 2 : 1);
    if (this.previewModel && this.previewView && this.heroStage?.visible) {
      this.previewModel.update(dt);
      this.previewView.updateView(dt, this.previewModel);
    }
    if (this.preview2Model && this.preview2View && this.heroStage?.visible) {
      this.preview2Model.update(dt);
      this.preview2View.updateView(dt, this.preview2Model);
    }
    this.overlay.updateView(this.frame, "title");
  }

  startGame() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: this.selectedChapter,
      difficulty: this.difficulty,
      hero: this.hero,
      mutators: [...this.mutators],
    }));
  }

  startCoop() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: this.selectedChapter,
      difficulty: this.difficulty,
      hero: this.hero,
      coop: true,
      mutators: [...this.mutators],
    }));
  }

  startCascade() {
    sfx.unlock();
    const hasP2 = (this.app?.remotePad?.connectedCount ?? 0) >= 2;
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      cascade: true,
      coop: hasP2,
      mutators: [...this.mutators],
    }));
  }

  startBossRush() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      bossRush: true,
      mutators: [...this.mutators],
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
