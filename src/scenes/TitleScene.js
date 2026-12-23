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
const PLAY_MODES = ["story", "coop", "duel", "cascade", "rush", "training"];

export class TitleScene extends Scene {
  constructor({ initialScreen = "main" } = {}) {
    super();
    this.initialScreen = initialScreen;
    this.app = null;
    this.frame = 0;
    this.progress = null;
    this.screen = initialScreen; // "main" | "play" | "trophies" | "moves" | "settings" | "pad"
    this.movesTab = "kb"; // "kb" | "pad"
    this.menuIndex = 0;
    this.setupFocus = 5; // defaults to Start Fight CTA for 1-click/1-Enter launch
    this.playMode = "story";
    this.selectedChapter = 1;
    this.difficulty = "normal";
    this.hero = "davo";
    this.hero2 = "davo";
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
    this.screen = this.initialScreen ?? "main";
    this.movesTab = "kb";
    this.padReturnScreen = "settings";
    this.readyP1 = false;
    this.readyP2 = false;
    this.menuIndex = 0;
    this.setupFocus = 5;
    this.playMode = "story";
    this.selectedChapter = 1;
    this.difficulty = this.progress.difficulty ?? "normal";
    this.hero = this.progress.hero ?? "davo";
    this.hero2 = "davo";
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
    const isTwoPlayerPreview = this.screen === "play" && (this.playMode === "coop" || this.playMode === "duel");
    const isDuelPreview = this.screen === "play" && this.playMode === "duel";
    const cfg = getHero(this.hero);
    const sc = cfg.scale * (isTwoPlayerPreview ? 1.32 : 1.42);
    this.previewModel = new FighterModel({
      x: isTwoPlayerPreview ? 690 : 745,
      y: 472,
      isPlayer: true,
      heroId: this.hero,
      scale: sc,
    });
    this.previewModel.facing = isDuelPreview ? 1 : -1;
    if (flex) this.previewModel.tryAttack("punch");
    this.previewView = new FighterView(cfg.spriteKey ?? "player", true, sc);
    this.previewView.updateView(0, this.previewModel);
    this.previewView.eventMode = "static";
    this.previewView.cursor = "pointer";
    this.previewView.on("pointertap", (e) => {
      e.stopPropagation();
      this.navTick();
      this.cycleHero(1);
    });
    this.heroStage.addChild(this.previewView);

    if (isTwoPlayerPreview) {
      const cfg2 = getHero(this.hero2);
      const sc2 = cfg2.scale * 1.32;
      this.preview2Model = new FighterModel({
        x: 838,
        y: 476,
        isPlayer: true,
        heroId: this.hero2,
        scale: sc2,
      });
      this.preview2Model.facing = -1;
      if (flex) this.preview2Model.tryAttack("punch");
      this.preview2View = new FighterView("player2", true, sc2);
      this.preview2View.updateView(0, this.preview2Model);
      this.preview2View.eventMode = "static";
      this.preview2View.cursor = "pointer";
      this.preview2View.on("pointertap", (e) => {
        e.stopPropagation();
        this.navTick();
        this.cycleHero2(1);
      });
      this.heroStage.addChild(this.preview2View);
    }
  }

  setScreen(next, returnFromPad = null) {
    const prev = this.screen;
    this.screen = next;
    if (next !== "play" && next !== "pad") {
      this.readyP1 = false;
      this.readyP2 = false;
    }
    if (next === "trophies") this.progress = loadProgress();
    if (next === "pad") {
      this.padReturnScreen = returnFromPad ?? (prev === "play" ? "play" : "settings");
      this.app?.remotePad?.startDualP2P?.();
    }
    if (next === "play") this.setupFocus = 5;
    if ((prev === "play" || next === "play") && (this.playMode === "coop" || this.playMode === "duel")) {
      this.buildHeroPreview(false);
    }
    this.syncStagePreview();
    this.renderOverlay();
  }

  /** Syncs live Yerevan Courtyard backdrop & Always Rain preview while toggling Fight Setup options. */
  syncStagePreview() {
    if (!this.bg) return;
    const isYard = this.screen === "play" && (this.playMode === "cascade" || this.playMode === "duel");
    this.bg.setYardMode(isYard);
    this.bg.setForceRain(this.screen === "play" && this.mutators.includes("rain"));
  }

  activeMutatorIds() {
    return this.playMode === "duel"
      ? MUTATOR_IDS.filter((id) => id !== "doubleBoss")
      : MUTATOR_IDS;
  }

  validSetupRows() {
    if (this.playMode === "training") return [0, 1, 5];
    if (this.playMode === "duel") return [0, 1, 2, 4, 5];
    if (this.playMode === "cascade" || this.playMode === "rush") return [0, 1, 3, 4, 5];
    return [0, 1, 2, 3, 4, 5];
  }

  stepSetupFocus(delta) {
    const rows = this.validSetupRows();
    const curIdx = rows.indexOf(this.setupFocus);
    if (curIdx === -1) {
      this.setupFocus = delta > 0 ? rows[0] : rows[rows.length - 1];
    } else {
      this.setupFocus = rows[(curIdx + delta + rows.length) % rows.length];
    }
  }

  selectMode(id) {
    if (!PLAY_MODES.includes(id)) return;
    const prevMode = this.playMode;
    this.playMode = id;
    this.readyP1 = false;
    this.readyP2 = false;
    const activeMuts = this.activeMutatorIds();
    this.mutatorCursor = Math.min(this.mutatorCursor, Math.max(0, activeMuts.length - 1));
    if (!this.validSetupRows().includes(this.setupFocus)) this.setupFocus = 0;
    const wasTwo = prevMode === "coop" || prevMode === "duel";
    const nowTwo = id === "coop" || id === "duel";
    if (wasTwo !== nowTwo || prevMode === "duel" || id === "duel") {
      this.buildHeroPreview(nowTwo);
    }
    this.syncStagePreview();
    this.renderOverlay();
  }

  selectHero2(id) {
    if (!HERO_IDS.includes(id)) return;
    const changed = id !== this.hero2;
    this.hero2 = id;
    if (changed) this.buildHeroPreview(true);
    this.renderOverlay();
  }

  cycleHero2(delta) {
    const idx = HERO_IDS.indexOf(this.hero2);
    this.selectHero2(HERO_IDS[(idx + delta + HERO_IDS.length) % HERO_IDS.length]);
  }

  toggleMutator(id) {
    if (!MUTATOR_IDS.includes(id)) return;
    if (this.mutators.includes(id)) {
      this.mutators = this.mutators.filter((m) => m !== id);
    } else {
      this.mutators = [...this.mutators, id];
    }
    const activeMuts = this.activeMutatorIds();
    this.mutatorCursor = Math.max(0, activeMuts.indexOf(id));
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
    else if (this.playMode === "duel") this.startDuel();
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
      movesTab: this.movesTab,
      menuIndex: this.menuIndex,
      setupFocus: this.setupFocus,
      playMode: this.playMode,
      difficulty: this.difficulty,
      hero: this.hero,
      hero2: this.hero2,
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
      onSelectMovesTab: (tab) => {
        this.movesTab = tab === "pad" ? "pad" : "kb";
        this.renderOverlay();
      },
      onHoverMenu: (idx) => {
        if (this.menuIndex !== idx) {
          this.menuIndex = idx;
          this.renderOverlay();
        }
      },
      onCycleHero: (d) => {
        this.navTick();
        this.cycleHero(d);
      },
      onCycleHero2: (d) => {
        this.navTick();
        this.cycleHero2(d);
      },
      onSelectMode: (id) => {
        this.setupFocus = 0;
        this.selectMode(id);
      },
      onSelectHero: (id) => {
        this.setupFocus = 1;
        this.selectHero(id);
      },
      onSelectHero2: (id) => {
        this.setupFocus = 2;
        this.selectHero2(id);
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
      onSetVolume: (v) => {
        sfx.setVolume(v);
        this.navTick();
        this.renderOverlay();
      },
      onSetMusicVolume: (v) => {
        sfx.setMusicVolume(v);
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
      if (this.screen === "moves" && (code === "ArrowLeft" || code === "ArrowRight" || code === "KeyA" || code === "KeyD")) {
        this.movesTab = this.movesTab === "kb" ? "pad" : "kb";
        this.navTick();
        this.renderOverlay();
        return;
      }
      if (code === "Escape" || code === "KeyK" || (this.screen !== "settings" && (code === "Enter" || code === "Space" || code === "KeyJ"))) {
        this.setScreen("main");
      }
      return;
    }

    // PLAY SETUP sub-screen keyboard navigation (context-aware: skips rows hidden by active mode)
    if (this.screen === "play") {
      if (code === "Escape") {
        this.navTick();
        this.setScreen("main");
        return;
      }
      if (code === "ArrowUp" || code === "KeyW") {
        this.stepSetupFocus(-1);
        this.navTick();
        this.renderOverlay();
        return;
      }
      if (code === "ArrowDown" || code === "KeyS") {
        this.stepSetupFocus(1);
        this.navTick();
        this.renderOverlay();
        return;
      }
      if (code === "ArrowLeft" || code === "KeyA" || code === "ArrowRight" || code === "KeyD") {
        const delta = (code === "ArrowLeft" || code === "KeyA") ? -1 : 1;
        this.navTick();
        // Phone 2 left/right directly picks P2's fighting style in Co-op & 1v1 Duel!
        if (slot === 2 && (this.playMode === "coop" || this.playMode === "duel")) {
          this.cycleHero2(delta);
          return;
        }
        if (this.setupFocus === 0) this.cycleMode(delta);
        else if (this.setupFocus === 1) this.cycleHero(delta);
        else if (this.setupFocus === 2) {
          if (this.playMode === "duel") this.cycleHero2(delta);
          else this.cycleChapter(delta);
        }
        else if (this.setupFocus === 3) this.cycleDifficulty(delta);
        else if (this.setupFocus === 4) {
          const activeMuts = this.activeMutatorIds();
          this.mutatorCursor = (this.mutatorCursor + delta + activeMuts.length) % activeMuts.length;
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
          const activeMuts = this.activeMutatorIds();
          const chosen = activeMuts[this.mutatorCursor % activeMuts.length];
          if (chosen) this.toggleMutator(chosen);
          return;
        }
        // Dual-phone READY-up handshake in 2P Co-op & 1v1 Duel: each phone presses Punch/Jump to ready up and launch hands-free!
        const dualPhones = (this.playMode === "coop" || this.playMode === "duel") && (this.app?.remotePad?.connectedCount ?? 0) >= 2;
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
      this.setScreen("pad", "main");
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
    const isYard = Boolean(this.bg?.yardMode);
    const drift = isYard ? 0 : (Math.sin(this.frame * 0.004) * 0.5 + 0.5) * 420;
    this.bg.scenery.x = -drift;
    this.bg.updateCamera(drift);
    this.bg.update(dt, isYard ? 2 : 1);
    if (this.previewModel && this.previewView && this.heroStage?.visible) {
      this.previewModel.update(dt);
      this.previewView.updateView(dt, this.previewModel);
    }
    if (this.preview2Model && this.preview2View && this.heroStage?.visible) {
      this.preview2Model.update(dt);
      this.preview2View.updateView(dt, this.preview2Model);
    }
    this.overlay.updateView(this.frame, "title", dt);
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
      hero2: this.hero2,
      coop: true,
      mutators: [...this.mutators],
    }));
  }

  startDuel() {
    sfx.unlock();
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      hero2: this.hero2,
      duel: true,
      mutators: this.mutators.filter((id) => id !== "doubleBoss"),
    }));
  }

  startCascade() {
    sfx.unlock();
    const hasP2 = (this.app?.remotePad?.connectedCount ?? 0) >= 2;
    this.app.scenes.switchScene(new GameplayScene({
      startChapter: 1,
      difficulty: this.difficulty,
      hero: this.hero,
      hero2: this.hero2,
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
