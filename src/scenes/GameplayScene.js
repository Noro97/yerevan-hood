import { Container, Graphics, ColorMatrixFilter } from "pixi.js";
import { Scene } from "../core/Scene.js";
import { ParticleSystem } from "../views/ParticleSystem.js";
import { W, H, WORLD_W, BASE_SPEED, WEAPONS, STORY, CHAPTERS, chapterOf, zoneForChapter } from "../core/Constants.js";
import { BOSS_SPECIAL, BOSS_PHASE2, PERKS, HERO_IDS, COOP, MUTATOR_IDS, MUTATORS, computeMutatorScoreMul, getDifficulty, getHero } from "../data/combat.js";
import { sfx } from "../core/SoundManager.js";
import { rng } from "../core/Random.js";
import { loadProgress, recordRun, recordBossRush, recordCascade, recordDuelWin, unlockChapter, unlockAchievement } from "../core/progress.js";
import { getAchievement } from "../core/achievements.js";
import { t, bossLabel, perkInfo, heroInfo, heroBark, achievementInfo, setLang, onLangChange } from "../core/i18n.js";
import { GameModel, computeRunRank, rollPerkOffers } from "../models/GameModel.js";
import { FighterModel, assignAttackSlots, nearestAlivePlayer } from "../models/FighterModel.js";
import { CrateModel } from "../models/CrateModel.js";
import { BinModel } from "../models/BinModel.js";
import { PickupModel } from "../models/PickupModel.js";
import { BackgroundView } from "../views/BackgroundView.js";
import level from "../data/level.js";
import { ENEMY_ARCHETYPES, bossNameFor, buildWaveQueue, buildCascadeQueue, BOSS_RUSH_WAVES, bossRushWaveFor, buildBossRushQueue } from "../data/enemies.js";
import { FighterView } from "../views/FighterView.js";
import { CrateView } from "../views/CrateView.js";
import { BinView } from "../views/BinView.js";
import { PickupView } from "../views/PickupView.js";
import { BulletView } from "../views/BulletView.js";
import { HUDView } from "../views/HUDView.js";
import { DialogueView } from "../views/DialogueView.js";
import { OverlayView } from "../views/OverlayView.js";
import { CombatSystem } from "../systems/CombatSystem.js";
import { getPropObstacles, getMangalZones, getHydrantZones, resolvePropCollisions } from "../systems/obstacles.js";
import { PopupLayer } from "../views/PopupLayer.js";

const ADVANCE_KEYS = ["Space", "Enter", "KeyJ", "KeyZ", "KeyK"];
const SKIP_HOLD_FRAMES = 45;
const MENU_GUARD_FRAMES = 30; // ~0.5 s before a result or perk screen accepts a choice, so combat mashing can't skip it
const INPUT_BUFFER_FRAMES = 4; // ~67ms action buffer so presses during hitstop/late recovery never drop

// kind -> [model list property, model→view map property]
const ENTITY_KINDS = {
  enemy: ["enemies", "enemyViews"],
  crate: ["crates", "crateViews"],
  bin: ["bins", "binViews"],
  pickup: ["pickups", "pickupViews"],
  bullet: ["bullets", "bulletViews"],
  throw: ["throws", "throwViews"],
};

export class GameplayScene extends Scene {
  /** @param {{ studio?: boolean, startChapter?: number, difficulty?: string, bossRush?: boolean, coop?: boolean, hero?: string, hero2?: string, training?: boolean, cascade?: boolean, duel?: boolean, mutators?: string[] }} options studio: no story or wave progression */
  constructor({ studio = false, startChapter = 1, difficulty = null, bossRush = false, coop = false, hero = "davo", hero2 = "davo", training = false, cascade = false, duel = false, mutators = [] } = {}) {
    super();
    this.studio = studio;
    this.bossRush = Boolean(bossRush);
    this.duel = Boolean(duel);
    this.coop = Boolean(coop || duel);
    this.training = Boolean(training);
    this.cascade = Boolean(cascade);
    this.mutators = Array.isArray(mutators) ? [...new Set(mutators.filter((id) => MUTATOR_IDS.includes(id)))] : [];
    this.heroId = HERO_IDS.includes(hero) ? hero : "davo";
    this.hero2Id = HERO_IDS.includes(hero2) ? hero2 : "davo";
    this.startChapter = Math.max(1, Math.min(3, startChapter));
    this.difficulty = studio ? (difficulty ?? "normal") : (difficulty ?? loadProgress().difficulty);
    this.trainingIdleTimer = 0;
    this.app = null;
    this.frame = 0;
    this.hitstop = 0;

    this.game = new GameModel();
    this.lastRunMeta = null;
    this.playerModel = null;
    this.player2Model = null;
    this.player2View = null;
    this.players = [];
    this.enemies = [];
    this.crates = [];
    this.bins = [];
    this.hydrants = [];
    this.pickups = [];
    this.bullets = [];

    this.enemyViews = new Map();
    this.crateViews = new Map();
    this.binViews = new Map();
    this.pickupViews = new Map();
    this.bulletViews = new Map();
    this.throwViews = new Map();
    this.popupLayer = null;
    this.throws = [];   // Weapons in flight
    this.paused = false;
    this.showPadModal = false;
    this.showMovesModal = false;
    this.pauseMovesTab = "kb";
    this.nightOverride = false;
    this.lightingChapter = 1;
    this.offPad = null;
    this.wasPadCount = 0;
    this.skipHold = 0;
    this.walkDustTimer = 0;
    this.walkDustTimer2 = 0;
    this.afterimageTimer = 0;
    this.afterimageTimer2 = 0;
    this.bossTrailTimer = 0;
    this.perkOnDone = null;
    this.menuGuard = 0;
    this.mangalDropped = new Set();
    this.inputBuffers = new Map(); // playerSlot -> { action, ttl }
    this.waveDamageTaken = 0;
    this.onVisibility = () => {
      if (document.hidden && !this.studio) this.pause();
    };

    this.floorTop = level.floor.top;
    this.floorBottom = level.floor.bottom;

    this.combat = new CombatSystem(this, {
      spark: (x, y, big, color) => this.particles.spark(x, y, big, color),
      popup: (x, y, text, color, size) => this.spawnPopup(x, y, text, color, size),
      sound: (name, arg) => {
        sfx[name](arg);
        if (name === "super") {
          sfx.voiceSuper();
          this.bg?.triggerSkyFlash(0xffe878, 0.58, 24);
        } else if (name === "comboFinisher") {
          sfx.voiceKiai(1.0);
        }
        if (name === "heavyHit" || name === "comboFinisher" || name === "grabThrow" || name === "bowling" || name === "binKick" || name === "sizzle" || name === "waterJet" || name === "gunshot" || name === "hurt" || name === "stompThud" || name === "stoneImpact") {
          this.app?.remotePad?.rumble(1);
        } else if (name === "ko" || name === "koSlowMo" || name === "super" || name === "enrageRoar" || name === "parry" || name === "homerunCrack") {
          this.app?.remotePad?.rumble(2);
        }
      },
      particles: (kind, x, y, arg) => this.particles[kind](x, y, arg),
      propHit: (propId, dir) => {
        if (this.bg?.triggerPropHit(propId, dir)) sfx.carAlarm();
      },
      mangalFlare: () => this.bg?.triggerMangalFlare?.(),
      hydrantBurst: () => {},
      teamSuper: () => {
        this.bg?.triggerSkyFlash?.(0xff7852, 0.72, 34);
        this.app?.remotePad?.rumble(2, "all");
        this.showHeroBark("player2", "super");
      },
    });
    this.combat.onEvent = (ev) => this.handleCombatEvent(ev);
  }

  /** Unlocks a persistent Kond achievement and displays a non-blocking gold trophy toast once. */
  grantAchievement(id) {
    if (this.studio || this.training) return false;
    const { unlockedNow } = unlockAchievement(id);
    if (!unlockedNow) return false;
    const meta = getAchievement(id);
    const info = achievementInfo(id);
    this.hud?.showTrophy?.(meta?.icon ?? "01", info.name, info.desc);
    sfx.voiceMilestone(3);
    return true;
  }

  /** Observes CombatSystem events via non-exclusive onEvent hook (never collides with Studio listener). */
  handleCombatEvent(ev) {
    if (!ev) return;
    if (ev.type === "hit" && ev.target?.isPlayer && ev.dmg > 0) {
      this.waveDamageTaken += ev.dmg;
    }
    if (ev.type === "hit" && ev.attacker?.boss && (ev.kind === "charge" || ev.kind === "sweep") && ev.target) {
      this.particles?.crack?.(ev.target.x, ev.target.y, 1.2);
    }
    if (this.studio || this.training) return;
    if (ev.type === "parry") this.grantAchievement("firstParry");
    if (ev.type === "mangal") this.grantAchievement("mangalChef");
    if (ev.type === "hydrant" && ev.action === "hit") this.grantAchievement("hydrantBlast");
    if (ev.type === "hit" && ev.source === "bin") this.grantAchievement("binStrike");
    if (ev.type === "kill" && ev.target?.boss) {
      if (ev.target.bossId === "gago") this.grantAchievement("gagoDown");
      else if (ev.target.bossId === "mado") this.grantAchievement("madoDown");
      else if (ev.target.bossId === "vacho") this.grantAchievement("vachoDown");
    }
    if ((this.game?.combo ?? 0) >= 15) this.grantAchievement("combo15");
  }

  onEnter(app) {
    this.app = app;
    this.frame = 0;
    this.hitstop = 0;

    this.bg = new BackgroundView();
    this.addChild(this.bg.sky, this.bg.far, this.bg.skyFx, this.bg.mid);

    this.world = new Container();
    this.actors = new Container();
    this.actors.sortableChildren = true;
    this.world.addChild(this.bg.scenery, this.actors);
    this.addChild(this.world);

    // Post-world lighting overlay synced to camera/shake/zoom so multiply lightmap
    // composites onto the opaque main framebuffer while glowing windows, lamp cones,
    // and combat popups remain crisp above nocturnal shadows.
    this.worldOverlay = new Container();
    this.fxTop = new Container();
    this.worldOverlay.addChild(
      this.bg.lightmap,
      this.bg.lampGlowLayer,
      this.fxTop,
    );
    this.addChild(this.worldOverlay);
    this.addChild(this.bg.fore); // out-of-focus foreground strip
    this.addChild(this.bg.rainLayer); // diagonal Yerevan Night rain streaks

    this.grade = new ColorMatrixFilter();
    this.world.filters = [this.grade];

    this.moodTint = new Graphics();
    this.moodTint.rect(0, 0, W, H).fill(0xffffff);
    this.moodTint.alpha = 0;
    this.addChild(this.moodTint);

    this.vignette = new Graphics();
    this.vignette.rect(0, 0, W, 26).fill({ color: 0x0c0815, alpha: 0.18 });
    this.vignette.rect(0, 26, W, 18).fill({ color: 0x0c0815, alpha: 0.1 });
    this.vignette.rect(0, H - 30, W, 30).fill({ color: 0x0c0815, alpha: 0.2 });
    this.vignette.rect(0, H - 52, W, 22).fill({ color: 0x0c0815, alpha: 0.1 });
    this.vignette.rect(0, 0, 22, H).fill({ color: 0x0c0815, alpha: 0.12 });
    this.vignette.rect(W - 22, 0, 22, H).fill({ color: 0x0c0815, alpha: 0.12 });
    this.addChild(this.vignette);

    this.hud = new HUDView({
      showPauseButton: !this.studio,
      onPause: () => this.pause(),
      onToggleFullscreen: !this.studio ? () => this.app?.toggleFullscreen?.() : null,
      isFullscreen: () => Boolean(this.app?.isFullscreen),
    });
    this.dialogue = new DialogueView(W, H);
    this.overlay = new OverlayView();
    this.overlay.hide();

    this.addChild(this.hud, this.dialogue, this.overlay);

    this.hud.setMuted(sfx.muted);
    this.hud.setMusicMuted(sfx.musicMuted);
    this.offLang = onLangChange(() => {
      this.hud?.refreshLanguage();
      this.dialogue?.refreshLanguage();
      if (this.paused) this.renderPauseOverlay(true);
      else if (this.game.mode === "perk") this.renderPerkOverlay(true);
      else if (this.game.mode === "gameover") this.renderGameOverOverlay(true);
      else if (this.game.mode === "victory") this.renderVictoryOverlay(true);
    });
    this.wasPadCount = app.remotePad?.connectedCount ?? 0;
    this.offPad = app.remotePad?.onChange((info) => {
      const nextCount = info.connectedCount ?? (info.isPhoneConnected ? 1 : 0);
      if (nextCount > this.wasPadCount) {
        try { sfx.unlock(); sfx.coin(); } catch { /* ignore */ }
      }
      this.wasPadCount = nextCount;
      // Seamless mid-fight Drop-In: connecting Phone 2 during a solo run drops red-tracksuit P2 straight into Kond Street!
      if (info.p2?.isPhoneConnected && !this.coop && !this.player2Model && !this.studio && !this.bossRush && !this.training && !this.duel) {
        this.dropInCoop();
      }
      if (this.paused) this.renderPauseOverlay(true);
    }) ?? null;
    document.addEventListener("visibilitychange", this.onVisibility);

    if (!this.studio) {
      this.app.input?.setCoopMode?.(this.coop);
    }

    if (this.studio) this.startStudio();
    else this.startGame();
  }

  onExit() {
    this.app?.input?.setCoopMode?.(false);
    this.offLang?.();
    this.offLang = null;
    this.offPad?.();
    this.offPad = null;
    document.removeEventListener("visibilitychange", this.onVisibility);
    if (!this.studio) {
      sfx.setMusicPaused(false);
      sfx.stopMusic();
      sfx.stopAmbience();
    }
    this.particles?.destroy();
    this.bg?.destroy();
    super.onExit();
  }

  renderPauseOverlay(preserveFocus = false) {
    this.overlay.showPause(sfx.muted, sfx.musicMuted, {
      focusIndex: preserveFocus ? this.overlay.focusIndex : 0,
      volume: sfx.volume,
      musicVolume: sfx.musicVolume,
      showPad: this.showPadModal,
      showMoves: this.showMovesModal,
      movesTab: this.pauseMovesTab,
      padInfo: this.app?.remotePad?.getPairInfo() ?? null,
      nightActive: this.lightingChapter === 2,
      isFullscreen: Boolean(this.app?.isFullscreen),
      onResume: () => this.resume(),
      onRestart: () => {
        this.resume();
        if (this.studio) this.startStudio();
        else this.startGame();
      },
      onTitle: () => this.returnToTitle(),
      onToggleMute: () => this.toggleMute(),
      onToggleMusic: () => this.toggleMusic(),
      onSetVolume: (v) => {
        sfx.setVolume(v);
        this.hud.setMuted(sfx.muted);
        try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
        this.renderPauseOverlay(true);
      },
      onSetMusicVolume: (v) => {
        sfx.setMusicVolume(v);
        this.hud.setMusicMuted(sfx.musicMuted);
        this.renderPauseOverlay(true);
      },
      onStepVolume: (d) => {
        sfx.stepVolume(d);
        this.hud.setMuted(sfx.muted);
        try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
        this.renderPauseOverlay(true);
      },
      onStepMusicVolume: (d) => {
        sfx.stepMusicVolume(d);
        this.hud.setMusicMuted(sfx.musicMuted);
        this.renderPauseOverlay(true);
      },
      onChangeLang: (code) => setLang(code),
      onToggleMoves: (open) => {
        this.showMovesModal = Boolean(open);
        if (this.showMovesModal) this.showPadModal = false;
        this.renderPauseOverlay(false);
      },
      onSelectMovesTab: (tab) => {
        this.pauseMovesTab = tab === "pad" ? "pad" : "kb";
        this.renderPauseOverlay(false);
      },
      onToggleNight: !this.studio
        ? () => {
          this.toggleNightMode();
          this.renderPauseOverlay(true);
        }
        : null,
      onToggleFullscreen: !this.studio
        ? () => {
          this.app?.toggleFullscreen?.();
          setTimeout(() => {
            if (this.paused && !this.destroyed) this.renderPauseOverlay(true);
          }, 120);
        }
        : null,
      onTogglePad: this.app?.remotePad
        ? (open) => {
          this.showPadModal = Boolean(open);
          if (this.showPadModal) {
            this.showMovesModal = false;
            this.app.remotePad.startDualP2P();
          }
          this.renderPauseOverlay(false);
        }
        : null,
      onNewPadCode: this.app?.remotePad
        ? (slot = 1) => {
          this.app.remotePad.regenerateRoom(slot);
          this.renderPauseOverlay(false);
        }
        : null,
    });
  }

  /** Esc, or the tab losing focus, during play / banners / dialogue. */
  pause() {
    if (this.paused || !["playing", "banner", "dialogue"].includes(this.game.mode)) return;
    this.paused = true;
    this.showPadModal = false;
    this.showMovesModal = false;
    this.inputBuffers.clear();
    for (const pm of this.players) pm?.resetSprint();
    sfx.setMusicPaused(true);
    this.renderPauseOverlay();
  }

  resume() {
    this.paused = false;
    this.showPadModal = false;
    this.showMovesModal = false;
    sfx.unlock();
    sfx.setMusicPaused(false);
    this.overlay.hide();
  }

  toggleMute() {
    sfx.setMuted(!sfx.muted);
    this.hud.setMuted(sfx.muted);
    if (this.paused) this.renderPauseOverlay(true);
  }

  toggleMusic() {
    sfx.setMusicMuted(!sfx.musicMuted);
    this.hud.setMusicMuted(sfx.musicMuted);
    if (this.paused) this.renderPauseOverlay(true);
  }

  returnToTitle(initialScreen = "main") {
    if (this.studio) return;
    import("./TitleScene.js").then(({ TitleScene }) => {
      if (this.app?.scenes?.currentScene === this) {
        this.app.scenes.switchScene(new TitleScene({ initialScreen }));
      }
    });
  }

  clearWorld() {
    for (const p of this.players) p?.releaseGrab?.(0);
    for (const e of this.enemies) e.releaseGrab(0);
    this.player2Model = null;
    this.player2View = null;
    this.players = [];
    this.inputBuffers.clear();
    this.particles?.destroy();
    this.actors.removeChildren().forEach((c) => c.destroy({ children: true, texture: false }));
    this.fxTop?.removeChildren().forEach((c) => {
      if (!c.destroyed) c.destroy({ children: true, texture: false });
    });
    
    this.enemies = [];
    this.enemyViews.clear();
    this.crates = [];
    this.crateViews.clear();
    this.bins = [];
    this.binViews.clear();
    this.pickups = [];
    this.pickupViews.clear();
    this.bullets = [];
    this.bulletViews.clear();
    this.throws = [];
    this.throwViews.clear();

    const yardArena = this.cascade || this.duel;
    this.bg.buildProps(this.actors);
    if (yardArena) {
      this.hydrants = [];
      this.bg.buildHydrants(this.actors, []);
    } else {
      this.syncBinsFromLevel();
      this.hydrants = getHydrantZones(level.hydrants);
      this.bg.buildHydrants(this.actors, this.hydrants);
    }
    this.bg.setYardMode?.(yardArena);
    this.bg.setForceRain?.(this.mutators.includes("rain"));
    // Fresh particle pool (old one died with the actors layer)
    this.particles = new ParticleSystem(this.actors);
    this.popupLayer = new PopupLayer(this.fxTop ?? this.actors);
  }

  /** Rebuilds interactive Kond street trash bins from `level.props` (shared with Studio LevelPanel). */
  syncBinsFromLevel() {
    this.despawnAll("bin");
    for (const cfg of level.props) {
      if (cfg.type !== "bin") continue;
      const model = new BinModel({ id: cfg.id, x: cfg.x, y: cfg.y, scale: cfg.scale ?? 0.88, cfg });
      const view = new BinView(model.scale);
      view.updateView(0, model);
      this.spawnEntity("bin", model, view);
    }
  }

  getFloorBounds() {
    return { top: this.floorTop, bottom: this.floorBottom };
  }

  spawnCustomBin(x = null, y = null) {
    if (x === null || x === undefined) {
      x = this.playerModel ? this.playerModel.x + 65 : this.game.camX + 320;
    }
    if (y === null || y === undefined) {
      y = this.playerModel ? this.playerModel.y : this.floorTop + 20;
    }
    x = Math.max(40, Math.min(WORLD_W - 40, x));
    y = Math.max(this.floorTop - 10, Math.min(this.floorBottom - 5, y));
    const model = new BinModel({ id: `custom_bin_${this.bins.length + 1}`, x, y });
    const view = new BinView(model.scale);
    view.updateView(0, model);
    return this.spawnEntity("bin", model, view);
  }

  spawnPlayer() {
    const h1 = getHero(this.heroId);
    const bonusHp = this.bossRush ? 20 : (this.startChapter - 1) * 10;
    const startHp = h1.hp + bonusHp;
    this.playerModel = new FighterModel({
      x: 300,
      y: this.coop ? 448 : 460,
      isPlayer: true,
      heroId: this.heroId,
      scale: h1.scale,
      hp: startHp,
      speed: BASE_SPEED * h1.speedMul,
      power: h1.powerMul,
    });
    if (h1.speedMul !== 1) this.playerModel.baseSpeed = BASE_SPEED * h1.speedMul;
    if (h1.powerMul !== 1) this.playerModel.basePower = h1.powerMul;
    this.playerModel.playerSlot = 1;
    this.playerModel.label = this.heroId === "davo" ? "Davo" : this.heroId;
    this.playerView = new FighterView(h1.spriteKey ?? "player", true, h1.scale, "", this.coop ? { playerSlot: 1, coopTag: "P1" } : {});
    this.actors.addChild(this.playerView);
    this.players = [this.playerModel];

    if (this.coop) {
      const h2 = getHero(this.hero2Id);
      this.player2Model = new FighterModel({
        x: 248,
        y: 486,
        isPlayer: true,
        heroId: this.hero2Id,
        scale: h2.scale,
        hp: h2.hp + bonusHp,
        speed: BASE_SPEED * h2.speedMul,
        power: h2.powerMul,
      });
      if (h2.speedMul !== 1) this.player2Model.baseSpeed = BASE_SPEED * h2.speedMul;
      if (h2.powerMul !== 1) this.player2Model.basePower = h2.powerMul;
      this.player2Model.playerSlot = 2;
      this.player2Model.label = "P2";
      this.player2View = new FighterView("player2", true, h2.scale, "", { playerSlot: 2, coopTag: "P2" });
      this.actors.addChild(this.player2View);
      this.players.push(this.player2Model);
    } else {
      this.player2Model = null;
      this.player2View = null;
    }
  }

  getPlayerView(pm) {
    if (!pm) return null;
    return pm.playerSlot === 2 ? this.player2View : this.playerView;
  }

  get activeMinX() {
    return this.game.zoneMinX ?? 0;
  }

  get activeMaxX() {
    return this.game.zoneMaxX ?? WORLD_W;
  }

  /** World-space solid obstacle footprints derived live from level.props (empty in Courtyard Arena). */
  getObstacles() {
    return (this.cascade || this.duel) ? [] : getPropObstacles(level.props);
  }

  /** Keeps spawned entities (crates, pickups, enemies) out of solid prop footprints. */
  nudgeOutOfObstacles(x, y, rx = 12, ry = 8) {
    const pt = { x, y };
    const bounds = {
      top: this.floorTop,
      bottom: this.floorBottom,
      left: this.activeMinX + 30,
      right: this.activeMaxX - 30,
    };
    resolvePropCollisions(pt, rx, ry, this.getObstacles(), bounds);
    return pt;
  }

  lockZone(zone, { placePlayer = false } = {}) {
    this.game.zoneMinX = zone.minX;
    this.game.zoneMaxX = zone.maxX;
    this.game.advancingZone = false;
    this.game.nextZone = null;
    this.game.pendingWave = 0;
    // Unbroken crates left on the previous street are out of reach but would still count against spawnCrates' cap.
    for (const c of this.crates.filter((crate) => crate.x < zone.minX || crate.x > zone.maxX)) this.despawn("crate", c);
    if (placePlayer && this.playerModel) {
      this.playerModel.x = zone.spawnX;
      this.playerModel.y = Math.max(this.floorTop, Math.min(this.floorBottom, this.coop ? 448 : 460));
      if (this.player2Model) {
        this.player2Model.x = Math.max(zone.minX + 40, zone.spawnX - 52);
        this.player2Model.y = Math.max(this.floorTop, Math.min(this.floorBottom, 486));
      }
      const maxCam = Math.max(zone.minX, zone.maxX - W);
      this.game.camX = Math.max(zone.minX, Math.min(maxCam, zone.spawnX - W / 2));
    }
  }

  startZoneAdvance(nextZone, nextWave) {
    this.game.advancingZone = true;
    this.game.nextZone = nextZone;
    this.game.pendingWave = nextWave;
    this.game.zoneMaxX = Math.max(this.game.zoneMaxX, nextZone.maxX);
    this.game.mode = "playing";
    sfx.wave();
  }

  startGame() {
    const yardArena = this.cascade || this.duel;
    this.floorTop = yardArena ? 436 : level.floor.top;
    this.floorBottom = yardArena ? 532 : level.floor.bottom;
    this.clearWorld();
    this.spawnPlayer();

    this.game.reset(this.difficulty);
    this.game.bossRush = this.bossRush;
    this.game.cascade = this.cascade;
    this.game.duel = this.duel;
    this.game.mutators = [...this.mutators];
    this.game.coop = this.coop;
    this.lastRunMeta = null;
    if (yardArena) {
      this.lockZone({ minX: 0, maxX: W, spawnX: 320 }, { placePlayer: true });
    } else {
      this.lockZone(zoneForChapter(this.bossRush ? 1 : this.startChapter), { placePlayer: true });
    }
    this.paused = false;
    this.skipHold = 0;
    this.walkDustTimer = 0;
    this.walkDustTimer2 = 0;
    this.afterimageTimer = 0;
    this.afterimageTimer2 = 0;
    this.bossTrailTimer = 0;
    this.perkOnDone = null;
    this.menuGuard = 0;
    this.dialogue.close();
    this.mangalDropped.clear();
    this.waveDamageTaken = 0;
    this.hud?.hideBark?.();
    this.hud?.hideTrophy?.();
    this.overlay.hide();
    this.hud?.setObjective("");
    this.hud?.setEdgeIndicators(0, 0);
    this.setChapterMood(yardArena ? 2 : (this.bossRush ? 1 : this.startChapter));
    sfx.setMusicPaused(false);

    if (this.training) {
      this.startTrainingYard();
    } else if (this.duel) {
      this.beginDuelRound(1);
    } else if (this.cascade) {
      this.beginCascadeWave(1);
    } else if (this.bossRush) {
      sfx.startMusic("boss");
      this.beginBossRushRound(1);
    } else {
      sfx.startMusic(this.startChapter);
      if (this.startChapter > 1) {
        this.beginWave((this.startChapter - 1) * 3 + 1);
      } else {
        this.showDialogue(STORY.intro, () => this.beginWave(1));
      }
    }
  }

  /** Interactive Kond Training Yard: self-healing dummy, practice gunner for lid parries, and full weapon rack. */
  startTrainingYard() {
    this.lockZone({ minX: 0, maxX: W, spawnX: 220 }, { placePlayer: true });
    this.game.wave = 1;
    this.game.mode = "playing";
    this.game.super = 100;
    this.trainingIdleTimer = 0;
    this.trainingDummy = this.spawnCustomEnemy({ archetype: "dummy", paletteKey: "thug2", hp: 999 }, 510, 460);
    const shooter = this.spawnCustomEnemy({ gunner: true, paletteKey: "gunner", hp: 999, power: 0.4, speed: 0 }, 810, 460);
    shooter.shootCd = 110;
    this.trainingGunner = shooter;
    this.spawnPickup(390, 492, "lid");
    this.spawnPickup(335, 492, "stick");
    this.spawnPickup(280, 492, "pistol");
    this.spawnPickup(225, 492, "bottle");
    this.spawnPickup(445, 492, "brick");
    this.spawnPickup(175, 492, "coffee");
    if (!this.studio) {
      this.hud.showBannerText(t("trainingTitle"), t("trainingSub"), false);
      this.game.mode = "banner";
      this.game.bannerTimer = 55;
      sfx.startMusic(1);
    }
  }

  /** Empty street, player only, no waves: the studio sets up each scenario from here. */
  startStudio() {
    this.coop = false;
    this.duel = false;
    this.training = false;
    this.cascade = false;
    this.mutators = [];
    this.heroId = "davo";
    this.hero2Id = "davo";
    this.trainingDummy = null;
    this.trainingGunner = null;
    this.trainingIdleTimer = 0;
    this.app?.input?.setCoopMode?.(false);
    this.floorTop = level.floor.top;
    this.floorBottom = level.floor.bottom;
    this.clearWorld();
    this.spawnPlayer();
    this.game.reset(this.difficulty);
    this.lastRunMeta = null;
    this.game.wave = 1;
    this.hitstop = 0;
    this.frame = 0;
    this.paused = false;
    this.skipHold = 0;
    this.walkDustTimer = 0;
    this.walkDustTimer2 = 0;
    this.afterimageTimer = 0;
    this.afterimageTimer2 = 0;
    this.bossTrailTimer = 0;
    this.perkOnDone = null;
    this.menuGuard = 0;
    this.dialogue.close();
    this.mangalDropped.clear();
    this.waveDamageTaken = 0;
    this.hud?.hideBark?.();
    this.hud?.hideTrophy?.();
    this.overlay.hide();
    this.hud?.setObjective("");
    this.hud?.setEdgeIndicators(0, 0);
    this.setChapterMood(1);
  }

  /** Spawns red-tracksuit Player 2 for 2P Co-op (also used by Studio co-op scenarios). */
  enableCoop() {
    if (this.player2Model) return this.player2Model;
    this.coop = true;
    this.game.coop = true;
    this.app?.input?.setCoopMode?.(true, { dropIn: true });
    const px = this.playerModel?.x ?? 300;
    const py = this.playerModel?.y ?? 460;
    const hp = this.playerModel?.maxHp ?? 100;
    this.player2Model = new FighterModel({
      x: Math.max(this.activeMinX + 40, px - 52),
      y: Math.max(this.floorTop, Math.min(this.floorBottom, py + 24)),
      isPlayer: true,
      heroId: "davo",
      scale: 1.08,
      hp,
      speed: BASE_SPEED,
      power: 1,
    });
    this.player2Model.playerSlot = 2;
    this.player2Model.label = "P2";
    this.player2View = new FighterView("player2", true, 1.08, "", { playerSlot: 2, coopTag: "P2" });
    this.actors.addChild(this.player2View);
    this.players = this.playerModel ? [this.playerModel, this.player2Model] : [this.player2Model];
    for (const perkId of this.game.perks) this.combat.grantPerk(this.player2Model, perkId);
    // P1's maximum, copied above, already includes Iron Belly
    this.player2Model.maxHp = hp;
    this.player2Model.hp = hp;
    return this.player2Model;
  }

  /** Seamless mid-fight Drop-In for Player 2 (red tracksuit) without restarting the active wave. */
  dropInCoop() {
    if (this.player2Model || !this.playerModel) return null;
    const p2 = this.enableCoop();
    if (!p2) return null;
    p2.invul = 60;
    this.particles?.ring(p2.x, p2.y, { color: 0xff5a52, scale: 2.6, life: 18, flat: true });
    this.spawnPopup(p2.x, p2.y - 108 * p2.scaleF, t("p2JoinedShout"), 0xff8a82, 18);
    try { sfx.coin(); } catch { /* ignore */ }
    return p2;
  }

  startEndless() {
    this.game.endless = true;
    this.lockZone({ minX: 0, maxX: WORLD_W }, { placePlayer: false });
    this.overlay.hide();
    for (const pm of this.players) {
      if (pm.coopDown) pm.revive(1);
      else pm.hp = pm.maxHp;
    }
    this.beginWave(10);
  }

  showDialogue(lines, onDone) {
    this.inputBuffers.clear();
    for (const pm of this.players) pm?.resetSprint();
    this.game.mode = "dialogue";
    this.dialogue.show(lines, onDone);
  }

  /** Starts Boss Rush round 1..3 (Gago -> Mado -> Sev Vacho) in each boss's signature Kond zone. */
  beginBossRushRound(round) {
    const cleanRound = Math.max(1, Math.min(BOSS_RUSH_WAVES.length, round));
    const wave = bossRushWaveFor(cleanRound);
    this.game.bossRushRound = cleanRound;
    this.game.wave = wave;
    for (const kind of ["bullet", "throw", "crate", "pickup"]) this.despawnAll(kind);
    const zone = zoneForChapter(cleanRound);
    this.lockZone(zone, { placePlayer: true });
    if (cleanRound > 1) {
      const pt = this.nudgeOutOfObstacles(zone.spawnX + 86, 460, 12, 8);
      this.spawnPickup(pt.x, pt.y, "shawarma");
    }
    this.setChapterMood(cleanRound);
    if (!this.studio) sfx.startMusic("boss");

    this.game.mode = "banner";
    this.game.bannerTimer = 65;
    const boss = this.bossNameFor(wave);
    const bossId = wave === 3 ? "gago" : wave === 6 ? "mado" : "vacho";
    const title = `${t("bossRushRound", { n: cleanRound })} · ${bossLabel(bossId, boss)}`;
    this.hud.showBannerText(title, CHAPTERS[cleanRound], true);
    sfx.wave();
  }

  beginWave(n) {
    this.game.wave = n;
    this.mangalDropped.clear();
    this.waveDamageTaken = 0;
    const ch = chapterOf(Math.min(n, 9));
    this.setChapterMood(ch);
    if (!this.studio) {
      unlockChapter(ch);
      sfx.startMusic(ch);
    }
    const pre = !this.game.endless && {
      3: STORY.pre3,
      6: STORY.pre6,
      9: STORY.pre9,
    }[n];

    if (pre) {
      this.showDialogue(pre, () => this.setBanner(n));
    } else {
      this.setBanner(n);
    }
  }

  setBanner(n) {
    this.game.mode = "banner";
    this.game.bannerTimer = 100;

    const boss = this.bossNameFor(n);
    const bossId = n === 3 ? "gago" : n === 6 ? "mado" : n === 9 ? "vacho" : null;
    const title = boss
      ? `${t("waveTitle", { n })} · ${bossLabel(bossId, boss)}`
      : t("waveTitle", { n });
    const subTitle = this.game.endless || n > 9 ? t("endlessSub") : CHAPTERS[chapterOf(n)];

    this.hud.showBannerText(title, subTitle, !!boss);
    sfx.wave();
  }

  bossNameFor(n) {
    return bossNameFor(n);
  }

  /** Displays a non-blocking localized hero portrait bark in HUD (Davo, Hayk, Vardan, or P2). */
  showHeroBark(heroKey = "davo", kind = "start", duration = 125) {
    if (this.studio) return;
    const text = heroBark(heroKey, kind);
    if (!text) return;
    const portrait = heroKey === "player2" ? "player2" : (getHero(heroKey).portraitKey ?? "davo");
    const name = heroKey === "player2" ? `P2 · ${t("p2Name")}` : heroInfo(heroKey).name;
    this.hud?.showBark?.(portrait, name, text, duration);
  }

  /** Starts a Best-of-3 1v1 Courtyard Duel round between P1 and Crimson P2. */
  beginDuelRound(round = 1) {
    this.game.duelRound = round;
    this.game.duelTimer = 3600; // 60 seconds at 60fps
    this.game.duelRoundEndTimer = 0;
    this.game.duelDropTimer = 420;
    for (const kind of ["bullet", "throw", "crate", "pickup"]) this.despawnAll(kind);
    this.clearAllEnemies();

    const resetFighter = (pm, x, y, facing) => {
      if (!pm) return;
      pm.releaseGrab(0);
      pm.clearPendingActions();
      pm.resetSprint();
      pm.setWeapon(null);
      pm.hp = pm.maxHp;
      pm.x = x;
      pm.y = y;
      pm.z = 0;
      pm.vz = 0;
      pm.vx = 0;
      pm.vy = 0;
      pm.kbX = 0;
      pm.facing = facing;
      pm.state = "idle";
      pm.invul = 20;
      pm.deadTimer = 0;
      pm.downTimer = 0;
      pm.hurtTimer = 0;
      pm.cooldown = 0;
      pm.flash = 0;
      pm.blockFlash = 0;
      pm.rollTimer = 0;
      pm.rollCd = 0;
      pm.grabCd = 0;
      pm.otgHit = false;
      pm.chain = 0;
      pm.chainWindow = 0;
      pm.removed = false;
      pm.coopDown = false;
    };
    resetFighter(this.playerModel, 265, 476, 1);
    resetFighter(this.player2Model, 695, 476, -1);
    // Fighting-game style 30% Super carryover between rounds
    if (round > 1) {
      this.game.super = Math.round((this.game.super ?? 0) * 0.3);
      this.game.super2 = Math.round((this.game.super2 ?? 0) * 0.3);
    }
    this.game.buffs.speed = 0;
    this.game.buffs.rage = 0;
    this.game.buffs2.speed = 0;
    this.game.buffs2.rage = 0;

    // Drop a neutral center-courtyard pickup to spark opening scrambles
    const duelPool = ["brick", "stick", "lid", "bottle", "coffee"];
    const dropKind = duelPool[(round - 1 + Math.floor(rng.next() * duelPool.length)) % duelPool.length];
    this.spawnPickup(W / 2, 476, dropKind);

    if (!this.studio) sfx.startMusic("yard");
    this.game.mode = "banner";
    this.game.bannerTimer = 70;
    const isFinal = this.game.duelWins1 >= 1 && this.game.duelWins2 >= 1;
    const title = isFinal ? t("duelFinalRound") : t("duelRound", { n: round });
    this.hud.showBannerText(title, t("duelSub"), isFinal);
    sfx.wave();
  }

  /** Resolves a finished 1v1 Duel round and advances either to next round or Match Results. */
  resolveDuelRound(winnerSlot) {
    if (this.game.duelRoundEndTimer > 0) return;
    if (winnerSlot === 1) this.game.duelWins1++;
    else if (winnerSlot === 2) this.game.duelWins2++;
    this.game.duelRoundEndTimer = 95;
    const label = winnerSlot === 1 ? t("duelP1Wins") : (winnerSlot === 2 ? t("duelP2Wins") : t("duelDraw"));
    const color = winnerSlot === 1 ? 0xffe14a : (winnerSlot === 2 ? 0xff6a5e : 0xc9a0ff);
    this.spawnPopup(W / 2, 260, label, color, 26);
  }

  showDuelResult(winnerSlot) {
    this.game.mode = "victory";
    this.menuGuard = MENU_GUARD_FRAMES;
    this.game.duelWinner = winnerSlot;
    const saved = this.studio ? { duelStats: { p1Wins: 0, p2Wins: 0 } } : recordDuelWin(winnerSlot);
    if (winnerSlot === 1) this.showHeroBark(this.heroId, "super", 140);
    else if (winnerSlot === 2) this.showHeroBark("player2", "super", 140);
    this.lastRunMeta = {
      duel: true,
      duelWinner: winnerSlot,
      duelWins1: this.game.duelWins1,
      duelWins2: this.game.duelWins2,
      duelStats: saved.duelStats,
      heroId: this.heroId,
      hero2Id: this.hero2Id,
      stats: { ...this.game.stats },
    };
    this.overlay.showDuelResult(this.lastRunMeta, {
      focusIndex: 0,
      onRematch: () => this.startGame(),
      onTitle: () => this.returnToTitle(),
    });
  }

  /** Starts an endless escalating survival wave in the illuminated Yerevan Courtyard arena. */
  beginCascadeWave(n) {
    this.game.wave = n;
    this.waveDamageTaken = 0;
    this.setChapterMood(2);
    const isBoss = n % 3 === 0;
    if (!this.studio) sfx.startMusic(isBoss ? "boss" : "yard");
    if (n % 2 === 1) {
      this.spawnPickup(480 + (n % 4 === 1 ? -75 : 75), 474, n % 4 === 1 ? "brick" : "coffee");
    }
    if (n === 1) this.showHeroBark(this.heroId, "start", 125);
    this.game.mode = "banner";
    this.game.bannerTimer = 80;
    const bossIndex = Math.floor(n / 3) - 1;
    const bossId = isBoss ? ["gago", "mado", "vacho"][bossIndex % 3] : null;
    const title = isBoss
      ? `${t("cascadeShort", { n })} · ${bossLabel(bossId, "BOSS")}`
      : (n === 1 ? t("cascadeTitle") : t("cascadeShort", { n }));
    this.hud.showBannerText(title, t("cascadeSub"), isBoss);
    sfx.wave();
  }

  fillSpawnQueue(n) {
    if (this.training || this.duel) return;
    const opts = { coop: this.coop, doubleBoss: this.mutators.includes("doubleBoss") };
    const extraCrate = this.mutators.includes("weaponsOnly") ? 1 : 0;
    if (this.game.cascade) {
      this.game.spawnQueue.push(...buildCascadeQueue(n, opts));
      this.spawnCrates(1 + extraCrate);
      return;
    }
    if (this.game.bossRush) {
      this.game.spawnQueue.push(...buildBossRushQueue(this.game.bossRushRound, opts));
      this.spawnCrates(1 + extraCrate);
      return;
    }
    this.game.spawnQueue.push(...buildWaveQueue(n, opts));
    this.spawnCrates(n + extraCrate);
  }

  spawnCrates(n) {
    const num = 2 + (n % 2);
    const minX = this.activeMinX + 80;
    const maxX = Math.max(minX, this.activeMaxX - 80);
    for (let i = 0; i < num && this.crates.length < 4; i++) {
      const rawX = Math.max(minX, Math.min(maxX, this.game.camX + 100 + rng.next() * (W - 200)));
      const rawY = this.floorTop + 14 + rng.next() * (this.floorBottom - this.floorTop - 28);
      const { x, y } = this.nudgeOutOfObstacles(rawX, rawY, 16, 10);

      this.spawnEntity("crate", new CrateModel({ x, y }), new CrateView());
    }
  }

  /** Shared factory for wave spawns and Studio custom spawns. */
  createEnemy(cfg, x, y, { custom = false } = {}) {
    const isDummy = !!cfg.dummy || cfg.archetype === "dummy";
    const scale = cfg.scale ?? 1.0;
    const diff = custom ? null : getDifficulty(this.game.difficulty);
    const baseHp = cfg.hp ?? (isDummy ? 500 : 50);
    const hp = diff && !isDummy ? Math.max(1, Math.round(baseHp * diff.enemyHp)) : baseHp;
    const power = diff ? (cfg.power ?? 1.0) * diff.enemyPower : (cfg.power ?? 1.0);
    const rawAiCool = custom ? (cfg.aiCool || (cfg.archetype === "grappler" ? 95 : 60)) : cfg.aiCool;
    const aiCool = diff && rawAiCool != null ? Math.max(25, Math.round(rawAiCool * diff.aiCool)) : rawAiCool;
    const model = new FighterModel({
      x,
      y,
      hp,
      speed: cfg.speed !== undefined ? cfg.speed : (isDummy ? 0 : 1.8),
      power,
      scale,
    });
    model.boss = !!cfg.boss;
    model.bossId = cfg.bossId || null;
    model.bossName = cfg.name || (custom && cfg.boss ? "BOSS" : null);
    model.specialCd = model.boss ? BOSS_SPECIAL.initialCooldown : 0;
    model.gunner = !!cfg.gunner;
    model.dummy = isDummy;
    model.archetype = cfg.archetype || null;
    model.lungeMul = cfg.lungeMul || (cfg.archetype === "rusher" ? 3.2 : 1);
    model.aiCool = aiCool;
    model.shootCd = 60 + rng.next() * 60;
    model.weaponScale = cfg.weaponScale || 1.0;

    if (cfg.weapon && cfg.weapon !== "none") {
      const def = WEAPONS[cfg.weapon] || { melee: true, label: cfg.weapon };
      model.setWeapon({ kind: cfg.weapon, def, scale: model.weaponScale });
    } else if (model.archetype === "shielder") {
      model.setWeapon({ kind: "lid", def: { ...WEAPONS.lid, melee: false }, scale: model.weaponScale });
    } else if (model.gunner) {
      model.setWeapon({ kind: "pistol", def: WEAPONS.pistol, scale: model.weaponScale });
    }

    const paletteKey = cfg.paletteKey || (cfg.boss ? "boss" : cfg.gunner ? "gunner" : cfg.archetype === "shielder" ? "shielder" : "thug1");
    model.label = cfg.name || cfg.archetype || (cfg.gunner ? "gunner" : paletteKey);
    const view = new FighterView(paletteKey, false, scale, custom ? (model.bossName || "") : cfg.name);
    if (model.bossId === "vacho" && !custom) {
      this.bg?.triggerSkyFlash(0xff8a4c, 0.54, 34);
    }

    if (custom && model.weapon) {
      view.setWeaponScale(model.weaponScale);
      view.setWeaponGraphic(model.weapon);
    }

    return this.spawnEntity("enemy", model, view);
  }

  spawnEnemy(cfg) {
    const fromLeft = rng.next() < 0.5;
    let x = fromLeft ? this.game.camX - 70 : this.game.camX + W + 70;
    x = Math.max(this.activeMinX - 80, Math.min(this.activeMaxX + 80, x));
    const y = this.floorTop + 10 + rng.next() * (this.floorBottom - this.floorTop - 20);
    return this.createEnemy(cfg, x, y);
  }

  spawnCustomEnemy(cfg = {}, x = null, y = null) {
    if (x === null || x === undefined) {
      x = this.playerModel ? this.playerModel.x + (rng.next() < 0.5 ? -140 : 140) : this.game.camX + W / 2;
    }
    if (y === null || y === undefined) {
      y = this.playerModel ? this.playerModel.y : this.floorTop + 50;
    }
    x = Math.max(30, Math.min(WORLD_W - 30, x));
    y = Math.max(this.floorTop + 5, Math.min(this.floorBottom - 5, y));
    return this.createEnemy(cfg, x, y, { custom: true });
  }

  removeEnemy(enemyModel) {
    this.despawn("enemy", enemyModel);
  }

  clearAllEnemies() {
    this.despawnAll("enemy");
  }

  killAllEnemies() {
    for (const e of [...this.enemies]) {
      if (e.alive) {
        e.kill();
        this.combat.onKill(e);
      }
    }
  }

  spawnCustomCrate(x = null, y = null) {
    if (x === null || x === undefined) {
      x = this.playerModel ? this.playerModel.x + 80 : this.game.camX + 300;
    }
    if (y === null || y === undefined) {
      y = this.playerModel ? this.playerModel.y : this.floorTop + 40;
    }
    x = Math.max(40, Math.min(WORLD_W - 40, x));
    y = Math.max(this.floorTop + 10, Math.min(this.floorBottom - 10, y));

    return this.spawnEntity("crate", new CrateModel({ x, y }), new CrateView());
  }

  removeCrate(crateModel) {
    this.despawn("crate", crateModel);
  }

  clearAllCrates() {
    this.despawnAll("crate");
  }

  spawnCustomPickup(type = "shawarma", x = null, y = null) {
    if (x === null || x === undefined) {
      x = this.playerModel ? this.playerModel.x + 60 : this.game.camX + 250;
    }
    if (y === null || y === undefined) {
      y = this.playerModel ? this.playerModel.y : this.floorTop + 40;
    }
    x = Math.max(40, Math.min(WORLD_W - 40, x));
    y = Math.max(this.floorTop + 10, Math.min(this.floorBottom - 10, y));

    return this.spawnEntity("pickup", new PickupModel({ x, y, type }), new PickupView(type));
  }

  removePickup(pickupModel) {
    this.despawn("pickup", pickupModel);
  }

  clearAllPickups() {
    this.despawnAll("pickup");
  }

  setWave(n) {
    this.clearAllEnemies();
    this.game.spawnQueue = [];
    if (!this.studio) {
      if (this.game.endless || n > 9) this.lockZone({ minX: 0, maxX: WORLD_W }, { placePlayer: false });
      else this.lockZone(zoneForChapter(chapterOf(n)), { placePlayer: true });
    }
    this.beginWave(n);
  }

  spawnPopup(x, y, text, color, size = 15) {
    this.popupLayer.spawn(x, y, text, color, size);
  }

  spawnPickup(x, y, type, meta = null) {
    // keep loot reachable: clamp into the active zone's walkable strip and outside parked cars
    x = Math.max(this.activeMinX + 40, Math.min(this.activeMaxX - 40, x));
    y = Math.max(this.floorTop, Math.min(this.floorBottom, y));
    ({ x, y } = this.nudgeOutOfObstacles(x, y, 10, 8));
    return this.spawnEntity("pickup", new PickupModel({ x, y, type, meta }), new PickupView(type));
  }

  spawnEntity(kind, model, view) {
    const [list, views] = ENTITY_KINDS[kind];
    this[list].push(model);
    this[views].set(model, view);
    this.actors.addChild(view);
    return model;
  }

  despawn(kind, model) {
    if (kind === "enemy") model?.releaseGrab?.(0);
    const [list, views] = ENTITY_KINDS[kind];
    const view = this[views].get(model);
    if (view) {
      view.destroy({ children: true });
      this[views].delete(model);
    }
    const idx = this[list].indexOf(model);
    if (idx !== -1) this[list].splice(idx, 1);
  }

  despawnAll(kind) {
    const [list] = ENTITY_KINDS[kind];
    for (const model of [...this[list]]) this.despawn(kind, model);
  }

  spawnBullet(model) {
    return this.spawnEntity("bullet", model, new BulletView());
  }

  spawnThrow(throwModel) {
    const view = new PickupView(throwModel.type);
    view.setFlying(true);
    this.spawnEntity("throw", throwModel, view);
    view.zIndex = 9998;
    return throwModel;
  }

  updateCamera(dt) {
    const minCam = this.activeMinX;
    const maxCam = Math.max(minCam, this.activeMaxX - W);
    const livingPlayers = this.players.filter((p) => p && p.alive);
    // A partner who stopped playing must not pin the screen: it follows whoever still moves and pulls the other along.
    const activePlayers = livingPlayers.filter((p) => p.idleFrames < COOP.idleCameraFrames);
    const focus = activePlayers.length ? activePlayers : livingPlayers;
    const focusX = focus.length > 1
      ? (focus[0].x + focus[1].x) / 2
      : (focus[0]?.x ?? this.playerModel?.x ?? null);
    if (focusX !== null) {
      const target = Math.max(minCam, Math.min(maxCam, focusX - W / 2));
      this.game.camX += (target - this.game.camX) * Math.min(1, 0.12 * dt);
    }
    this.game.camX = Math.max(minCam, Math.min(maxCam, this.game.camX));

    if (this.game.advancingZone && this.game.nextZone) {
      const targetMinX = this.game.nextZone.minX;
      this.game.zoneMinX = Math.max(this.game.zoneMinX, Math.min(targetMinX, Math.floor(this.game.camX)));
      if (this.game.camX >= targetMinX - 1) {
        const nextWave = this.game.pendingWave;
        this.lockZone(this.game.nextZone, { placePlayer: false });
        const lockedMax = Math.max(this.game.zoneMinX, this.game.zoneMaxX - W);
        this.game.camX = Math.max(this.game.zoneMinX, Math.min(lockedMax, this.game.camX));
        if (nextWave > 0) this.beginWave(nextWave);
      }
    }

    let ox = 0, oy = 0;
    if (this.game.shake > 0) {
      this.game.shake -= dt;
      ox = (Math.random() - 0.5) * this.game.shake;
      oy = (Math.random() - 0.5) * this.game.shake * 0.6;
    }

    // zoom kick on boss KOs, decaying back to 1×
    let zoom = 1;
    if (this.game.zoomPunch > 0) {
      this.game.zoomPunch -= dt;
      zoom = 1 + Math.max(0, this.game.zoomPunch) * 0.006;
    }
    // pivot-based transform: equivalent to world.x = -camX at zoom 1,
    // but scales around the center of the action when zoom kicks in
    this.world.pivot.set(this.game.camX + W / 2, 420);
    this.world.position.set(W / 2 + ox, 420 + oy);
    this.world.scale.set(zoom);
    if (this.worldOverlay) {
      this.worldOverlay.pivot.set(this.game.camX + W / 2, 420);
      this.worldOverlay.position.set(W / 2 + ox, 420 + oy);
      this.worldOverlay.scale.set(zoom);
    }

    this.bg.updateCamera(this.game.camX);
  }

  toggleNightMode() {
    this.nightOverride = !this.nightOverride;
    const ch = chapterOf(Math.min(this.game.wave || 1, 9));
    this.setChapterMood(ch);
  }

  setChapterMood(ch) {
    const effectiveCh = this.nightOverride ? 2 : ch;
    this.lightingChapter = effectiveCh;
    if (!this.studio) sfx.startAmbience(effectiveCh);
    this.bg?.setChapter(effectiveCh);
    this.grade.reset();
    this.moodTint.alpha = 0;
    if (effectiveCh === 2) {
      // Deep night: multiplicative lightmap dims shadows while carved lamp pools stay bright & normal
      this.grade.saturate(-0.12, true);
    } else if (effectiveCh === 3) {
      this.moodTint.tint = 0xff9854;
      this.moodTint.alpha = 0.04;
      this.grade.saturate(0.08, true);
    } else {
      this.grade.saturate(0.04, true);
    }
  }

  onWaveCleared() {
    this.hud?.setObjective("");
    const w = this.game.wave;
    if (this.waveDamageTaken === 0) this.grantAchievement("noHitWave");
    if (this.coop) this.grantAchievement("coopBrothers");
    if (w === 3) this.grantAchievement("gagoDown");
    else if (w === 6) this.grantAchievement("madoDown");
    else if (w === 9) this.grantAchievement("vachoDown");
    const healMul = getDifficulty(this.game.difficulty).waveHeal;
    const bossWave = !!this.bossNameFor(w);
    for (const pm of this.players) {
      if (!pm) continue;
      if (pm.coopDown) {
        pm.revive(0.5);
        this.spawnPopup(pm.x, pm.y - 104 * pm.scaleF, t("revivedShout"), 0x7ec850, 17);
      }
      if (bossWave) {
        // River City Ransom-style growth: beating a boss toughens you up
        const heal = Math.round(50 * healMul);
        pm.maxHp += 10;
        pm.hp = Math.min(pm.maxHp, pm.hp + heal);
        this.spawnPopup(pm.x, pm.y - 110 * pm.scaleF, t("maxHpUp"), 0x7ec850, 18);
      } else {
        const heal = Math.round(35 * healMul);
        pm.hp = Math.min(pm.maxHp, pm.hp + heal);
        this.spawnPopup(pm.x, pm.y - 95 * pm.scaleF, `+${heal}`, 0x7ec850);
      }
    }
    
    if (this.game.cascade) {
      if (w % 3 === 0) {
        this.openPerkDraft(() => this.beginCascadeWave(w + 1));
      } else {
        this.beginCascadeWave(w + 1);
      }
      return;
    }

    if (this.game.bossRush) {
      if (this.game.bossRushRound >= BOSS_RUSH_WAVES.length) {
        this.showVictory();
      } else {
        this.beginBossRushRound(this.game.bossRushRound + 1);
      }
      return;
    }

    const post = !this.game.endless && {
      3: STORY.post3,
      6: STORY.post6,
    }[w];

    if (!this.game.endless && w === 9) {
      this.showDialogue(STORY.ending, () => this.showVictory());
    } else if (post) {
      const nextZone = zoneForChapter(chapterOf(w + 1));
      this.showDialogue(post, () => this.openPerkDraft(() => this.startZoneAdvance(nextZone, w + 1)));
    } else {
      this.beginWave(w + 1);
    }
  }

  /** Track for the running fight: boss theme, the courtyard's own, or the street chapter's. */
  musicTrack(boss) {
    if (boss) return boss.enraged ? "bossEnraged" : "boss";
    // these modes announce the boss with its theme, so keep it until the boss walks in
    if ((this.cascade || this.bossRush) && this.game.spawnQueue.some((cfg) => cfg.boss)) return "boss";
    if (this.cascade || this.duel) return "yard";
    return chapterOf(Math.min(this.game.wave || 1, 9));
  }

  /** Opens the between-chapter Kond Corner 1-of-3 perk draft (plus optional coin-bought 2nd perk). */
  openPerkDraft(onDone) {
    const offers = rollPerkOffers(this.game.perks, 3);
    if (!offers.length) {
      onDone?.();
      return;
    }
    this.inputBuffers.clear();
    for (const pm of this.players) pm?.resetSprint();
    this.game.mode = "perk";
    this.game.perkOffers = offers;
    this.game.perkFreeTaken = false;
    this.perkOnDone = onDone ?? null;
    this.menuGuard = MENU_GUARD_FRAMES;
    this.renderPerkOverlay(false);
    sfx.wave();
  }

  renderPerkOverlay(preserveFocus = false) {
    this.overlay.showPerkDraft(this.game.perkOffers, {
      coins: this.game.coins ?? 0,
      extraCost: PERKS.extraPerkCoins,
      freeTaken: this.game.perkFreeTaken,
      focusIndex: preserveFocus ? this.overlay.focusIndex : undefined,
      onPick: (perkId) => this.selectPerk(perkId),
      onContinue: () => this.finishPerkDraft(),
    });
  }

  selectPerk(perkId) {
    if (this.game.mode !== "perk" || !this.game.perkOffers.includes(perkId)) return false;
    if (this.game.perkFreeTaken) {
      if ((this.game.coins ?? 0) < PERKS.extraPerkCoins) return false;
      this.game.coins -= PERKS.extraPerkCoins;
    } else {
      this.game.perkFreeTaken = true;
    }
    this.combat.applyPerk(perkId);
    this.game.perkOffers = this.game.perkOffers.filter((id) => id !== perkId);
    sfx.coin();
    const pm = this.playerModel;
    if (pm) {
      this.spawnPopup(pm.x, pm.y - 122 * pm.scaleF, `+ ${perkInfo(perkId).name}`, 0xffe14a, 18);
    }
    if ((this.game.coins ?? 0) >= PERKS.extraPerkCoins && this.game.perkOffers.length > 0) {
      this.renderPerkOverlay(false);
    } else {
      this.finishPerkDraft();
    }
    return true;
  }

  finishPerkDraft() {
    if (this.game.mode !== "perk") return;
    const cb = this.perkOnDone;
    this.perkOnDone = null;
    this.game.perkOffers = [];
    this.game.perkFreeTaken = false;
    this.overlay.hide();
    this.app?.input?.clear?.();
    if (cb) cb();
    else this.game.mode = "playing";
  }

  buildRunSummary(victory) {
    const wave = this.game.bossRush
      ? Math.max(1, (this.game.bossRushRound || 1) * 3)
      : Math.max(1, this.game.wave || 1);
    const grade = computeRunRank({
      score: this.game.score,
      wave,
      victory,
      difficulty: this.game.difficulty,
      stats: this.game.stats,
    });
    let saved = null;
    if (!this.studio) {
      if (grade.rank === "S") this.grantAchievement("rankS");
      if (this.game.bossRush && victory) this.grantAchievement("bossRush");
      if (!this.game.bossRush && victory) this.grantAchievement("vachoDown");
      if (this.game.cascade) {
        saved = recordCascade({
          score: this.game.score,
          wave,
          rank: grade.rank,
        });
      } else if (this.game.bossRush) {
        saved = victory
          ? recordBossRush({
            elapsedFrames: this.game.stats.elapsedFrames,
            score: this.game.score,
            rank: grade.rank,
            difficulty: this.game.difficulty,
          })
          : { progress: loadProgress(), isNewTimeBest: false };
      } else {
        saved = recordRun({
          score: this.game.score,
          wave,
          victory,
          rank: grade.rank,
          difficulty: this.game.difficulty,
        });
      }
    }
    this.lastRunMeta = {
      ...(saved ?? {}),
      grade,
      stats: { ...this.game.stats },
      difficulty: this.game.difficulty,
      bossRush: this.game.bossRush,
      bossRushRound: this.game.bossRushRound,
      cascade: this.game.cascade,
      heroId: this.heroId,
      mutators: [...(this.game.mutators ?? [])],
      mutatorScoreMul: computeMutatorScoreMul(this.game.mutators),
      coop: this.game.coop,
    };
    return this.lastRunMeta;
  }

  renderGameOverOverlay(preserveFocus = false) {
    this.overlay.showGameOver(this.game.score, this.game.wave, this.lastRunMeta, {
      focusIndex: preserveFocus ? this.overlay.focusIndex : 0,
      onRestart: () => (this.studio ? this.startStudio() : this.startGame()),
      onChangeFighter: !this.studio ? () => this.returnToTitle("play") : null,
      onTitle: () => this.returnToTitle(),
    });
  }

  renderVictoryOverlay(preserveFocus = false) {
    this.overlay.showVictory(this.game.score, this.lastRunMeta, {
      focusIndex: preserveFocus ? this.overlay.focusIndex : 0,
      onEndless: () => this.startEndless(),
      onRestart: () => (this.studio ? this.startStudio() : this.startGame()),
      onTitle: () => this.returnToTitle(),
    });
  }

  showGameOver() {
    this.game.mode = "gameover";
    this.menuGuard = MENU_GUARD_FRAMES;
    this.buildRunSummary(false);
    this.renderGameOverOverlay(false);
  }

  showVictory() {
    this.game.mode = "victory";
    this.menuGuard = MENU_GUARD_FRAMES;
    this.buildRunSummary(true);
    this.renderVictoryOverlay(false);
  }

  /** Captures fresh action edges before hitstop so presses during hitstop or late recovery fire cleanly. */
  captureInputBuffer(pm, ch, dt) {
    const slot = pm.playerSlot ?? 1;
    let buf = this.inputBuffers.get(slot);
    if (!buf) {
      buf = { action: null, ttl: 0 };
      this.inputBuffers.set(slot, buf);
    } else if (buf.ttl > 0) {
      buf.ttl = Math.max(0, buf.ttl - dt);
      if (buf.ttl <= 0) buf.action = null;
    }

    let fresh = null;
    if (ch.isPressed("KeyU")) fresh = "super";
    else if (ch.isPressed("KeyL", "ShiftLeft", "ShiftRight")) fresh = "roll";
    else if (ch.isPressed("Space")) fresh = "jump";
    else if (ch.isPressed("KeyJ", "KeyZ")) fresh = "punch";
    else if (ch.isPressed("KeyK", "KeyX")) fresh = "kick";
    else if (ch.isPressed("KeyE")) fresh = "throw";

    if (fresh) {
      buf.action = fresh;
      buf.ttl = INPUT_BUFFER_FRAMES;
    }
  }

  /** Applies one frame of player input (movement, attacks, grab, roll, throw, super) for P1 or P2. */
  drivePlayerInput(pm, ch) {
    if (!pm || !pm.alive) return 0;
    const mx = (ch.isDown("KeyD", "ArrowRight") ? 1 : 0) - (ch.isDown("KeyA", "ArrowLeft") ? 1 : 0);
    const my = (ch.isDown("KeyS", "ArrowDown") ? 1 : 0) - (ch.isDown("KeyW", "ArrowUp") ? 1 : 0);

    const buf = this.inputBuffers.get(pm.playerSlot ?? 1);
    const buffered = buf && buf.ttl > 0 ? buf.action : null;
    const clearBuf = () => {
      if (buf) {
        buf.action = null;
        buf.ttl = 0;
      }
    };

    const wants = (action, ...codes) => ch.isPressed(...codes) || buffered === action;

    if (pm.state === "grab") {
      if (wants("jump", "Space")) {
        pm.releaseGrab();
        sfx.grabBreak();
        pm.jump();
        clearBuf();
      } else if (wants("super", "KeyU")) {
        if (this.combat.trySuper(pm)) clearBuf();
      } else if (wants("kick", "KeyK", "KeyX")) {
        if (this.combat.grabThrow(mx !== 0 ? mx : pm.facing, pm)) clearBuf();
      } else if (wants("punch", "KeyJ", "KeyZ")) {
        const ok = mx === -pm.facing ? this.combat.grabThrow(mx, pm) : this.combat.grabKnee(pm);
        if (ok) clearBuf();
      }
      return mx;
    }

    if (ch.remoteSprintDir && mx === ch.remoteSprintDir
      && pm.z <= 0 && ["idle", "walk", "run"].includes(pm.state)) {
      pm.running = true;
      pm.runDir = mx;
    }
    pm.setMove(mx, my);

    if (wants("jump", "Space")) {
      if (pm.jump()) clearBuf();
    } else if (wants("punch", "KeyJ", "KeyZ")) {
      const w = pm.weapon;
      let ok = false;
      if (pm.z > 0) ok = pm.tryAirKick();
      else if (w && w.kind === "pistol") ok = this.combat.tryShoot(pm);
      else ok = pm.tryAttack("punch");
      if (ok) clearBuf();
    } else if (wants("kick", "KeyK", "KeyX")) {
      const ok = pm.z > 0
        ? pm.tryAirKick()
        : (this.combat.tryStomp(pm) || pm.tryAttack("kick"));
      if (ok) clearBuf();
    } else if (wants("throw", "KeyE")) {
      if (this.combat.throwWeapon(pm)) clearBuf();
    } else if (wants("roll", "KeyL", "ShiftLeft", "ShiftRight")) {
      if (pm.tryRoll()) {
        this.particles.dust(pm.x, pm.y, 4);
        sfx.swing();
        clearBuf();
      }
    } else if (wants("super", "KeyU")) {
      if (this.combat.trySuper(pm)) clearBuf();
    }
    return mx;
  }

  update(dt) {
    const input = this.app.input;
    if (input.isPressed("KeyM")) this.toggleMute();
    if (input.isPressed("KeyB")) this.toggleMusic();
    if (!this.studio && input.isPressed("KeyF")) this.app?.toggleFullscreen?.();
    if (!this.studio && input.isPressed("KeyN")) {
      this.toggleNightMode();
      if (this.paused) this.renderPauseOverlay(true);
    }
    if (input.isAnyPressed("Escape")) {
      if (this.paused && this.showMovesModal) {
        this.showMovesModal = false;
        this.renderPauseOverlay(false);
      } else if (this.paused && this.showPadModal) {
        this.showPadModal = false;
        this.renderPauseOverlay(false);
      } else if (this.paused) {
        this.resume();
      } else {
        this.pause();
      }
    }
    if (this.paused) {
      this.overlay.updateView(this.frame, "pause", dt);
      if (this.showMovesModal) {
        if (input.isAnyPressed("ArrowLeft", "ArrowRight", "KeyA", "KeyD")) {
          this.pauseMovesTab = this.pauseMovesTab === "kb" ? "pad" : "kb";
          try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
          this.renderPauseOverlay(false);
        } else if (input.isAnyPressed("Enter", "Space", "KeyJ", "KeyZ", "KeyK")) {
          this.showMovesModal = false;
          this.renderPauseOverlay(false);
        }
        return;
      }
      if (this.showPadModal) {
        if (input.isAnyPressed("Enter", "Space", "KeyJ", "KeyZ", "KeyK", "KeyP")) {
          this.showPadModal = false;
          this.renderPauseOverlay(false);
        }
        return;
      }
      if (input.isPressed("KeyP") && this.app?.remotePad) {
        this.showPadModal = true;
        this.showMovesModal = false;
        this.app.remotePad.startDualP2P();
        this.renderPauseOverlay(false);
        return;
      }
      if (input.isPressed("KeyH")) {
        this.showMovesModal = true;
        this.showPadModal = false;
        this.renderPauseOverlay(false);
        return;
      }
      if (input.isAnyPressed("ArrowLeft", "KeyA", "ArrowUp", "KeyW")) this.overlay.moveFocus(-1);
      else if (input.isAnyPressed("ArrowRight", "KeyD", "ArrowDown", "KeyS")) this.overlay.moveFocus(1);
      else if (input.isAnyPressed("Enter", "Space", "KeyJ", "KeyZ")) this.overlay.activateFocused();
      else if (input.isAnyPressed("KeyK")) this.resume();
      else if (input.isAnyPressed("KeyR")) {
        this.resume();
        if (this.studio) this.startStudio();
        else this.startGame();
      } else if (input.isPressed("KeyT")) this.returnToTitle();
      return;
    }

    this.frame += dt;
    if (this.menuGuard > 0) this.menuGuard -= dt;
    const menuReady = this.menuGuard <= 0;

    let dialogueJustClosed = false;
    if (this.game.mode === "dialogue") {
      this.dialogue.update(dt);
      // hold an advance key to skip the whole conversation
      this.skipHold = input.isAnyDown(...ADVANCE_KEYS) ? this.skipHold + dt : 0;
      this.dialogue.setSkipProgress(this.skipHold / SKIP_HOLD_FRAMES);
      if (this.skipHold >= SKIP_HOLD_FRAMES) {
        this.skipHold = 0;
        this.dialogue.skip();
        dialogueJustClosed = this.game.mode !== "dialogue";
      } else if (input.isAnyPressed(...ADVANCE_KEYS)) {
        this.dialogue.advance();
        dialogueJustClosed = this.game.mode !== "dialogue";
      }
    }

    // NOTE: the key that closed the dialogue is still "just pressed" this frame;
    // without this guard, Enter on the ending's last line would skip straight past victory or pick a perk immediately.
    if (!dialogueJustClosed && this.game.mode === "perk") {
      if (input.isAnyPressed("ArrowLeft", "KeyA", "ArrowUp", "KeyW")) {
        this.overlay.moveFocus(-1);
      } else if (input.isAnyPressed("ArrowRight", "KeyD", "ArrowDown", "KeyS")) {
        this.overlay.moveFocus(1);
      } else if (!menuReady) {
        // still settling: ignore choices
      } else if (input.isPressed("Digit1") && this.game.perkOffers[0]) {
        this.selectPerk(this.game.perkOffers[0]);
      } else if (input.isPressed("Digit2") && this.game.perkOffers[1]) {
        this.selectPerk(this.game.perkOffers[1]);
      } else if (input.isPressed("Digit3") && this.game.perkOffers[2]) {
        this.selectPerk(this.game.perkOffers[2]);
      } else if (input.isAnyPressed("Enter", "Space", "KeyJ", "KeyZ")) {
        this.overlay.activateFocused();
      } else if (this.game.perkFreeTaken && input.isAnyPressed("KeyK", "Escape")) {
        this.finishPerkDraft();
      }
    }

    if (!dialogueJustClosed && (this.game.mode === "gameover" || this.game.mode === "victory")) {
      if (input.isAnyPressed("ArrowLeft", "KeyA", "ArrowUp", "KeyW")) {
        this.overlay.moveFocus(-1);
      } else if (input.isAnyPressed("ArrowRight", "KeyD", "ArrowDown", "KeyS")) {
        this.overlay.moveFocus(1);
      } else if (!menuReady) {
        // still settling: ignore choices
      } else if (input.isAnyPressed("Enter", "Space", "KeyJ", "KeyZ")) {
        this.overlay.activateFocused();
      } else if (input.isAnyPressed("KeyR")) {
        if (this.studio) this.startStudio();
        else this.startGame();
      } else if (input.isAnyPressed("KeyT", "KeyK")) {
        this.returnToTitle();
      }
    }

    if (this.game.mode === "banner" || this.game.mode === "playing" || this.game.mode === "gameover") {
      // Read horizontal tap edges & capture action input buffer BEFORE hitstop so rapid presses never drop
      if (this.game.mode === "playing") {
        for (const pm of this.players) {
          if (!pm || !pm.alive) continue;
          const ch = pm.playerSlot === 2 ? input.p2 : input;
          pm.idleFrames = ch.keys.size > 0 || ch.justPressed.size > 0 ? 0 : pm.idleFrames + dt;
          const tapR = ch.isPressed("KeyD", "ArrowRight");
          const tapL = ch.isPressed("KeyA", "ArrowLeft");
          if (tapR && !tapL) pm.feedTap(1);
          else if (tapL && !tapR) pm.feedTap(-1);
          this.captureInputBuffer(pm, ch, dt);
        }
      }

      if (this.hitstop > 0) {
        this.hitstop -= dt;
        for (const pm of this.players) {
          this.getPlayerView(pm)?.applyHitstopShake(this.hitstop, pm);
        }
        for (const e of this.enemies) {
          this.enemyViews.get(e)?.applyHitstopShake(this.hitstop, e);
        }
      } else {
        let simDt = this.mutators.includes("turbo") && !this.studio ? dt * MUTATORS.turbo.paceMul : dt;
        if (this.game.koSlowMo > 0) {
          this.game.koSlowMo = Math.max(0, this.game.koSlowMo - dt);
          if (!this.studio) simDt = dt * 0.3;
        }
        if (this.game.mode === "banner") {
          this.game.bannerTimer -= dt;
          if (this.game.bannerTimer <= 0) {
            this.fillSpawnQueue(this.game.wave);
            this.game.mode = "playing";
          }
        }

        const playerMoves = new Map();
        const anyPlayerAlive = this.players.some((p) => p && p.alive);
        if (anyPlayerAlive && this.game.mode === "playing") {
          this.game.stats.elapsedFrames += simDt;
          for (const pm of this.players) {
            const ch = pm.playerSlot === 2 ? input.p2 : input;
            playerMoves.set(pm, this.drivePlayerInput(pm, ch));
          }
        }

        if (this.game.buffs.speed > 0) this.game.buffs.speed -= simDt;
        if (this.game.buffs.rage > 0) this.game.buffs.rage -= simDt;
        if (this.game.buffs2.speed > 0) this.game.buffs2.speed -= simDt;
        if (this.game.buffs2.rage > 0) this.game.buffs2.rage -= simDt;
        for (const pm of this.players) {
          if (!pm) continue;
          const b = pm.playerSlot === 2 ? this.game.buffs2 : this.game.buffs;
          const perkSpeedMul = pm.hasPerk("alleyRunner") ? PERKS.quickRollSpeedMul : 1;
          pm.speed = (pm.baseSpeed ?? BASE_SPEED) * perkSpeedMul * (b.speed > 0 ? 1.5 : 1);
          pm.power = (pm.basePower ?? 1) * (b.rage > 0 ? 2 : 1);
        }

        if (this.game.teamSuperWindow > 0) {
          this.game.teamSuperWindow = Math.max(0, this.game.teamSuperWindow - simDt);
          if (this.game.teamSuperWindow <= 0) this.game.teamSuperSlot = 0;
        }
        if (this.game.mode === "playing" && this.game.spawnQueue.length > 0) {
          this.game.spawnTimer -= simDt;
          const aliveCount = this.enemies.filter((e) => e.alive).length;
          const aliveCap = (this.game.wave >= 7 ? 5 : 4) + (this.coop ? COOP.aliveCapBonus : 0);
          if (this.game.spawnTimer <= 0 && aliveCount < aliveCap) {
            this.spawnEnemy(this.game.spawnQueue.shift());
            this.game.spawnTimer = 30;
          }
        }

        const obstacles = this.getObstacles();
        const pMinX = this.coop ? Math.max(this.activeMinX + 30, this.game.camX + 26) : this.activeMinX + 30;
        const pMaxX = this.coop ? Math.min(this.activeMaxX - 30, this.game.camX + W - 26) : this.activeMaxX - 30;
        for (const pm of this.players) {
          if (!pm) continue;
          pm.update(simDt);
          if (pm.x <= pMinX) {
            pm.x = pMinX;
            if (pm.kbX < 0) {
              pm.kbX = 0;
              this.particles.dust(pm.x, pm.y, 4);
              this.game.shake = Math.max(this.game.shake, 4);
            }
          } else if (pm.x >= pMaxX) {
            pm.x = pMaxX;
            if (pm.kbX > 0) {
              pm.kbX = 0;
              this.particles.dust(pm.x, pm.y, 4);
              this.game.shake = Math.max(this.game.shake, 4);
            }
          }
          pm.y = Math.max(this.floorTop, Math.min(this.floorBottom, pm.y));
          const phb = pm.hurtbox;
          resolvePropCollisions(pm, phb.rx, phb.ry, obstacles, {
            top: this.floorTop, bottom: this.floorBottom, left: pMinX, right: pMaxX,
          });
        }

        // Co-op teammate downed state & proximity revive (~1.5s standing beside fallen partner)
        if (this.coop && !this.duel && this.players.length > 1) {
          const aliveTeammates = this.players.filter((p) => p.alive);
          for (const pm of this.players) {
            if (!pm.alive && !pm.coopDown && aliveTeammates.length > 0) {
              pm.coopDown = true;
              pm.reviveProgress = 0;
            }
            if (pm.coopDown && aliveTeammates.length > 0) {
              const helper = aliveTeammates.find((h) => Math.abs(h.x - pm.x) < 58 && Math.abs(h.y - pm.y) < 34);
              if (helper) {
                pm.reviveProgress = Math.min(90, pm.reviveProgress + simDt);
                if (pm.reviveProgress >= 90) {
                  pm.revive(0.45);
                  this.particles.ring(pm.x, pm.y, { color: 0x7ec850, scale: 2.0, life: 16, flat: true });
                  this.spawnPopup(pm.x, pm.y - 104 * pm.scaleF, t("revivedShout"), 0x7ec850, 17);
                  sfx.pickup();
                }
              } else if (pm.reviveProgress > 0) {
                pm.reviveProgress = Math.max(0, pm.reviveProgress - simDt * 0.5);
              }
            }
          }
        }

        const minEnemyX = Math.max(this.activeMinX + 10, this.game.camX - 35);
        const maxEnemyX = Math.min(this.activeMaxX - 10, this.game.camX + W + 35);

        const aiBounds = { top: this.floorTop, bottom: this.floorBottom, left: this.activeMinX + 40, right: this.activeMaxX - 40 };
        const enemyObsBounds = { top: this.floorTop, bottom: this.floorBottom, left: minEnemyX, right: maxEnemyX };
        const mangals = getMangalZones(level.buildings);
        const slotTarget = this.coop ? this.players : this.playerModel;
        assignAttackSlots(this.enemies, slotTarget, aiBounds);
        for (const e of this.enemies) {
          const aiTarget = this.coop ? (nearestAlivePlayer(e, this.players) ?? this.playerModel) : this.playerModel;
          e.updateAI(simDt, aiTarget, this.enemies, aiBounds, obstacles);
          e.update(simDt);

          // Dispatch telegraph/burst-triggered projectiles after update(), guarded against hit/death.
          if (e.alive && e.state !== "hurt" && e.state !== "down") {
            if (e.triggerShoot) {
              e.triggerShoot = false;
              this.combat.fireBullet(e, e.facing);
            } else if (e.triggerThrow) {
              const kind = e.triggerThrow;
              e.triggerThrow = null;
              this.combat.enemyThrow(e, kind);
            }
            if (e.triggerSweepWave) {
              e.triggerSweepWave = false;
              this.particles.ring(e.x + e.facing * 24, e.y, { color: 0xff7b42, scale: 2.8, life: 16, flat: true });
              this.particles.dust(e.x + e.facing * 24, e.y, 7);
              this.game.shake = Math.max(this.game.shake, 7);
            }
          } else {
            e.triggerShoot = false;
            e.triggerThrow = null;
            e.triggerSweepWave = false;
          }

          if (e.x < minEnemyX) {
            e.x = minEnemyX;
            if (e.kbX < 0) e.kbX = 0;
          } else if (e.x > maxEnemyX) {
            e.x = maxEnemyX;
            if (e.kbX > 0) e.kbX = 0;
          }
          e.y = Math.max(this.floorTop, Math.min(this.floorBottom, e.y));
          const ehb = e.hurtbox;
          const slamSpeed = Math.max(Math.abs(e.kbX), Math.abs(e.thrownVx));
          this.combat.checkMangalSlam(e, slamSpeed, mangals, this.floorTop);
          const propHit = resolvePropCollisions(e, ehb.rx, ehb.ry, obstacles, enemyObsBounds);
          if (propHit?.axis === "x" && slamSpeed >= 3.2 && propHit.obs) {
            this.particles.spark(e.x, e.y - 36 * e.scaleF, true, 0xb9c2cc);
            sfx.clang();
            if (this.bg?.triggerPropHit(propHit.obs.id, -propHit.dir)) sfx.carAlarm();
            this.game.shake = Math.max(this.game.shake, 5);
          }
        }

        // Auto-clinch grab runs before body separation so players can step into clinch distance
        if (this.game.mode === "playing") {
          for (const pm of this.players) {
            this.combat.tryAutoGrab(playerMoves.get(pm) ?? 0, pm);
          }
        }

        // Apply physical 2.5D body separation, then keep everyone on the street and outside parked cars
        this.combat.resolveBodyCollisions();
        this.clampToStreet(minEnemyX, maxEnemyX, obstacles);

        const allFighters = [...this.players, ...this.enemies];
        for (const f of allFighters) {
          // warm pool of light when standing near a street lamp
          let nearest = 1e9;
          for (const lx of this.bg.lampXs) nearest = Math.min(nearest, Math.abs(f.x - lx));
          f.lampGlow = Math.max(0, 1 - nearest / 185);
          // landing dust (jumps, knockdowns, deaths from height) — one-shot per landing
          if (f.landedBurst) {
            f.landedBurst = false;
            this.particles.dust(f.x, f.y, 6);
            if (f.state === "down" || f.state === "dead") {
              this.particles.crack(f.x, f.y, f.boss ? 1.25 : 0.78);
            }
          }
        }
        // walking / sprinting kicks up dust for both P1 and P2 (dt-scaled so 120Hz/144Hz matches 60Hz)
        if (this.playerModel && (this.playerModel.state === "walk" || this.playerModel.state === "run") && this.playerModel.z === 0) {
          this.walkDustTimer -= simDt;
          if (this.walkDustTimer <= 0) {
            this.walkDustTimer = this.playerModel.state === "run" ? 6 : 11;
            this.particles.dust(this.playerModel.x - this.playerModel.facing * 10, this.playerModel.y, this.playerModel.state === "run" ? 2 : 1);
          }
        } else {
          this.walkDustTimer = 0;
        }
        if (this.player2Model && (this.player2Model.state === "walk" || this.player2Model.state === "run") && this.player2Model.z === 0) {
          this.walkDustTimer2 -= simDt;
          if (this.walkDustTimer2 <= 0) {
            this.walkDustTimer2 = this.player2Model.state === "run" ? 6 : 11;
            this.particles.dust(this.player2Model.x - this.player2Model.facing * 10, this.player2Model.y, this.player2Model.state === "run" ? 2 : 1);
          }
        } else {
          this.walkDustTimer2 = 0;
        }
        // boss Phase 2 enrage at half health (with unique per-boss escalation!)
        for (const e of [...this.enemies]) {
          if (e.boss && e.alive && !e.enraged && e.hp < e.maxHp * 0.5) {
            e.enraged = true;
            e.speed += 0.45;
            e.power *= 1.3;
            this.game.shake = 10;
            const shoutKey = e.bossId === "gago" ? "bossGagoCrew"
              : e.bossId === "mado" ? "bossMadoFury"
              : e.bossId === "vacho" ? "bossVachoAim"
              : "enraged";
            const barkKey = e.bossId === "gago" ? "bossBarkGago"
              : e.bossId === "mado" ? "bossBarkMado"
              : e.bossId === "vacho" ? "bossBarkVacho"
              : null;
            this.spawnPopup(e.x, e.y - 122 * e.scaleF, t(shoutKey), 0xff6a5e, 18);
            if (barkKey) this.hud.showBark(e.bossId, bossLabel(e.bossId, e.bossName), t(barkKey));
            this.bg?.triggerSkyFlash(e.bossId === "vacho" ? 0xff4848 : 0xff5a3c, 0.48, 28);
            this.particles.ring(e.x, e.y, { color: 0xff5a3c, scale: 2.6, life: 18, flat: true });
            sfx.enrageRoar();
            this.app?.remotePad?.rumble(2);
            // Gago Phase 2: summons flanking rushers in campaign waves (Boss Rush remains pure 1v1)
            if (e.bossId === "gago" && !this.game.bossRush && !this.studio) {
              const adds = Math.max(0, Math.round(BOSS_PHASE2.gagoAdds ?? 2));
              for (let i = 0; i < adds; i++) {
                const side = i % 2 === 0 ? -1 : 1;
                const ax = Math.max(this.activeMinX - 60, Math.min(this.activeMaxX + 60, this.game.camX + (side < 0 ? -50 : W + 50)));
                const ay = Math.max(this.floorTop + 10, Math.min(this.floorBottom - 10, e.y + (side * 24)));
                this.createEnemy({
                  ...ENEMY_ARCHETYPES.rusher,
                  hp: 26 + this.game.wave * 4,
                  power: 0.55 + this.game.wave * 0.03,
                }, ax, ay);
              }
            }
          }
        }

        if (this.game.mode === "playing") {
          this.combat.resolveHits();
        }

        for (const c of this.crates) c.update(simDt);
        this.combat.updateBins(simDt);
        this.combat.updateHydrants(simDt);
        this.combat.updateBullets(simDt);
        this.combat.updateThrows(simDt);
        this.particles.update(simDt);
        this.bg.syncHydrants(this.hydrants);

        if (this.game.comboTimer > 0) this.game.comboTimer -= simDt;
        else {
          this.game.combo = 0;
          this.game.styleTier = 0;
          this.game.styleMoves?.clear?.();
          this.game.styleRank = "D";
        }

        this.combat.updatePickups(simDt);
        this.popupLayer.update(simDt);

        this.syncViews(simDt);

        // Spawn pooled sheet-mode afterimages on high-momentum moves (blitz, roll, super spin) for P1 & P2
        if (dt > 0 && this.playerModel?.alive && this.playerView) {
          const pm = this.playerModel;
          const isBlitz = pm.state === "attack" && pm.attackKind === "blitz";
          const trailing = pm.state === "roll" || isBlitz || pm.superSpin > 0;
          if (trailing) {
            this.afterimageTimer -= dt;
            if (this.afterimageTimer <= 0) {
              this.afterimageTimer = pm.superSpin > 0 ? 2 : 3;
              const tint = pm.superSpin > 0 ? 0xffe14a : isBlitz ? 0xffb347 : 0x7ac8ff;
              this.particles.afterimage(this.playerView, pm, tint);
            }
          } else {
            this.afterimageTimer = 0;
          }
        }
        if (dt > 0 && this.player2Model?.alive && this.player2View) {
          const pm2 = this.player2Model;
          const isBlitz2 = pm2.state === "attack" && pm2.attackKind === "blitz";
          const trailing2 = pm2.state === "roll" || isBlitz2 || pm2.superSpin > 0;
          if (trailing2) {
            this.afterimageTimer2 -= dt;
            if (this.afterimageTimer2 <= 0) {
              this.afterimageTimer2 = pm2.superSpin > 0 ? 2 : 3;
              const tint = pm2.superSpin > 0 ? 0xffe14a : isBlitz2 ? 0xff7b42 : 0xff5a52;
              this.particles.afterimage(this.player2View, pm2, tint);
            }
          } else {
            this.afterimageTimer2 = 0;
          }
        }

        // Boss Phase 2 motion trails (enraged Gago charge & Vacho evasive roll)
        if (dt > 0) {
          const trailingBoss = this.enemies.find((e) => e.boss && e.alive && e.enraged
            && ((e.state === "attack" && e.attackKind === "charge") || e.state === "roll"));
          if (trailingBoss) {
            this.bossTrailTimer -= dt;
            if (this.bossTrailTimer <= 0) {
              this.bossTrailTimer = 3;
              const bv = this.enemyViews.get(trailingBoss);
              if (bv) this.particles.afterimage(bv, trailingBoss, trailingBoss.state === "roll" ? 0xff6a5e : 0xff9a44);
              this.particles.dust(trailingBoss.x - trailingBoss.facing * 12, trailingBoss.y, 2);
            }
          } else {
            this.bossTrailTimer = 0;
          }
        }

        for (const e of this.enemies.filter((enemy) => enemy.removed)) {
          this.despawn("enemy", e);
        }

        // Training Yard upkeep: keep player & sparring dummies alive, refill weapons & show live DPS/parry readout
        if (this.training && this.game.mode === "playing") {
          for (const pm of this.players) {
            if (pm && pm.hp < pm.maxHp * 0.6) pm.hp = pm.maxHp;
          }
          if (this.game.combo === 0) {
            this.trainingIdleTimer += simDt;
            if (this.trainingIdleTimer > 110) {
              this.trainingIdleTimer = 0;
              for (const e of this.enemies) {
                if (e.alive && e.hp < e.maxHp) e.hp = e.maxHp;
              }
              this.game.super = Math.min(100, this.game.super + 35);
            }
          } else {
            this.trainingIdleTimer = 0;
          }
          for (const e of this.enemies) {
            if (e.hp < 80) e.hp = e.maxHp;
          }
          if (this.pickups.length === 0 && !this.playerModel?.weapon) {
            this.spawnPickup(390, 492, "lid");
            this.spawnPickup(335, 492, "stick");
          }
        }

        // 1v1 Courtyard Duel round loop (60s clock, periodic center item drops, Best-of-3 rounds)
        if (this.duel && this.game.mode === "playing") {
          const p1 = this.playerModel;
          const p2 = this.player2Model;
          if (this.game.duelRoundEndTimer > 0) {
            this.game.duelRoundEndTimer -= dt;
            if (this.game.duelRoundEndTimer <= 0) {
              const target = this.game.duelTargetWins ?? 2;
              if (this.game.duelWins1 >= target) {
                this.showDuelResult(1);
              } else if (this.game.duelWins2 >= target) {
                this.showDuelResult(2);
              } else {
                this.beginDuelRound(this.game.duelRound + 1);
              }
            }
          } else {
            this.game.duelTimer = Math.max(0, this.game.duelTimer - simDt);
            this.game.duelDropTimer -= simDt;
            if (this.game.duelDropTimer <= 0 && this.pickups.length < 2) {
              this.game.duelDropTimer = 540;
              const pool = ["brick", "stick", "lid", "bottle", "coffee"];
              const kind = pool[Math.floor(rng.next() * pool.length) % pool.length];
              const dx = W / 2 + (rng.next() - 0.5) * 260;
              const dy = this.floorTop + 26 + rng.next() * (this.floorBottom - this.floorTop - 52);
              this.spawnPickup(dx, dy, kind);
              this.particles.ring(dx, dy, { color: 0xffe14a, scale: 1.5, life: 14, flat: true });
            }
            if (p1 && !p1.alive && p2 && !p2.alive) {
              this.resolveDuelRound(0);
            } else if (p1 && !p1.alive) {
              this.resolveDuelRound(2);
            } else if (p2 && !p2.alive) {
              this.resolveDuelRound(1);
            } else if (this.game.duelTimer <= 0) {
              const r1 = p1 ? p1.hp / Math.max(1, p1.maxHp) : 0;
              const r2 = p2 ? p2.hp / Math.max(1, p2.maxHp) : 0;
              this.resolveDuelRound(r1 > r2 ? 1 : (r2 > r1 ? 2 : 0));
            }
          }
        }

        const anyAlivePlayer = this.players.some((p) => p && p.alive);
        const waveDefeated = !this.studio && !this.training && !this.duel && !this.game.advancingZone && this.game.mode === "playing" && this.game.spawnQueue.length === 0
          && this.enemies.length === 0 && anyAlivePlayer;
        const pendingMedal = waveDefeated ? this.pickups.find((p) => p.type === "medal") ?? null : null;
        if (this.training) {
          this.hud.setObjective(t("trainingHud", {
            combo: this.game.stats.maxCombo,
            dmg: this.game.stats.damageDealt,
            parries: this.game.stats.parries,
          }));
        } else if (pendingMedal) {
          const refP = this.players.find((p) => p.alive) ?? this.playerModel;
          const left = pendingMedal.x < refP.x - 40 ? "← " : "";
          const right = pendingMedal.x > refP.x + 40 ? " →" : "";
          this.hud.setObjective(`${left}${t("pickupMedalObj")}${right}`);
        } else {
          this.hud.setObjective("");
        }

        if (waveDefeated && !pendingMedal) {
          if (this.game.waveClearDelay > 0) {
            this.game.waveClearDelay -= dt;
          } else {
            this.onWaveCleared();
          }
        }

        if (!this.duel && this.players.length > 0 && !anyAlivePlayer && this.game.mode !== "gameover") {
          this.game.deathTimer += dt;
          if (this.game.deathTimer > 70) {
            this.showGameOver();
          }
        }
      }
    }

    this.updateCamera(dt);
    const activeChapter = chapterOf(Math.min(this.game.wave || 1, 9));
    const litChapter = this.lightingChapter ?? activeChapter;
    this.bg.update(dt, litChapter);
    this.particles.updateAmbient(dt, this.game.camX, litChapter);
    let leftOff = 0, rightOff = 0;
    if (this.game.mode === "playing") {
      for (const e of this.enemies) {
        if (!e.alive) continue;
        if (e.x < this.game.camX + 8) leftOff++;
        else if (e.x > this.game.camX + W - 8) rightOff++;
      }
    }
    this.hud.setEdgeIndicators(leftOff, rightOff);
    const boss = this.enemies.find((e) => e.boss && e.alive);
    if (!this.studio && this.game.mode === "playing") sfx.startMusic(this.musicTrack(boss));
    this.hud.updateView(this.game, this.playerModel, boss, dt, this.player2Model);
    if (!this.studio && this.app?.remotePad) {
      const inGame = this.game.mode === "playing" || this.game.mode === "banner";
      const buildTel = (pm, superVal) => {
        const w = pm?.weapon;
        return {
          hpPct: pm && pm.maxHp > 0 ? (Math.max(0, pm.hp) / pm.maxHp) * 100 : 0,
          superPct: superVal,
          weaponKind: w?.kind ?? null,
          weaponCount: w ? (w.def?.melee ? w.uses : w.ammo) : 0,
          inGame,
          grabbing: Boolean(pm?.state === "grab"),
          parryActive: Boolean(pm?.isParrying?.()),
        };
      };
      this.app.remotePad.sendTelemetry(buildTel(this.playerModel, this.game.super || 0), 1);
      if (this.coop && this.player2Model) {
        this.app.remotePad.sendTelemetry(buildTel(this.player2Model, this.game.super2 || 0), 2);
      } else {
        this.app.remotePad.sendTelemetry({ inGame: false }, 2);
      }
    }
    this.overlay.updateView(this.frame, this.game.mode, dt);
  }

  syncViews(dt) {
    if (this.playerModel && this.playerView) {
      this.playerView.updateView(dt, this.playerModel);
    }
    if (this.player2Model && this.player2View) {
      this.player2View.updateView(dt, this.player2Model);
    }

    for (const e of this.enemies) {
      const view = this.enemyViews.get(e);
      if (view) view.updateView(dt, e);
    }

    for (const c of this.crates) {
      const view = this.crateViews.get(c);
      if (view) view.updateView(dt, c);
    }

    for (const bn of this.bins) {
      const view = this.binViews.get(bn);
      if (view) view.updateView(dt, bn);
    }

    for (const p of this.pickups) {
      const view = this.pickupViews.get(p);
      if (view) view.updateView(dt, p);
    }

    for (const b of this.bullets) {
      const view = this.bulletViews.get(b);
      if (view) view.updateView(dt, b);
    }

    for (const th of this.throws) {
      const view = this.throwViews.get(th);
      if (!view) continue;
      view.position.set(th.x, th.ry);
      view.icon.rotation = th.spin;
    }
  }

  clampToStreet(minEnemyX, maxEnemyX, obstacles = this.getObstacles()) {
    const clampY = (f) => {
      f.y = Math.max(this.floorTop, Math.min(this.floorBottom, f.y));
    };
    const pMinX = this.coop ? Math.max(this.activeMinX + 30, this.game.camX + 26) : this.activeMinX + 30;
    const pMaxX = this.coop ? Math.min(this.activeMaxX - 30, this.game.camX + W - 26) : this.activeMaxX - 30;
    for (const p of this.players) {
      if (!p) continue;
      p.x = Math.max(pMinX, Math.min(pMaxX, p.x));
      clampY(p);
      const phb = p.hurtbox;
      resolvePropCollisions(p, phb.rx, phb.ry, obstacles, {
        top: this.floorTop, bottom: this.floorBottom, left: pMinX, right: pMaxX,
      });
      p.x = Math.max(pMinX, Math.min(pMaxX, p.x));
      clampY(p);
    }
    const eBounds = { top: this.floorTop, bottom: this.floorBottom, left: minEnemyX, right: maxEnemyX };
    for (const e of this.enemies) {
      e.x = Math.max(minEnemyX, Math.min(maxEnemyX, e.x));
      clampY(e);
      const ehb = e.hurtbox;
      resolvePropCollisions(e, ehb.rx, ehb.ry, obstacles, eBounds);
      e.x = Math.max(minEnemyX, Math.min(maxEnemyX, e.x));
      clampY(e);
    }
  }

  setFloorBounds(top, bottom) {
    this.floorTop = top;
    this.floorBottom = bottom;
    for (const p of this.players) {
      if (p) p.y = Math.max(this.floorTop, Math.min(this.floorBottom, p.y));
    }
    for (const e of this.enemies) {
      e.y = Math.max(this.floorTop, Math.min(this.floorBottom, e.y));
    }
  }
}
