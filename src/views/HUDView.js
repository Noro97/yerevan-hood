import { Container, Graphics, Sprite, Text } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { COMBO_WINDOW, PICKUP_EFFECTS, STYLE, SUPER, getHero, computeMutatorScoreMul } from "../data/combat.js";
import { formatSpeedrunTime } from "../models/GameModel.js";
import { t, weaponLabel, bossLabel, difficultyName, heroInfo } from "../core/i18n.js";
import { textureManager } from "../core/TextureManager.js";
import { UIButton } from "./UIButton.js";

function makeText(text, size, fill, weight = "700", letterSpacing = 0.8) {
  return new Text({
    text,
    style: {
      fontFamily: ARM_FONT,
      fontSize: size,
      fill,
      fontWeight: weight,
      stroke: { color: 0x120a1f, width: Math.max(2, size / 7.5) },
      letterSpacing,
    },
  });
}

function makeBuffPill(kind, borderColor, textColor, width) {
  const root = new Container();
  root.visible = false;

  const bg = new Graphics();
  bg.roundRect(0, 0, width, 24, 7).fill({ color: 0x130c21, alpha: 0.82 });
  bg.roundRect(0, 0, width, 24, 7).stroke({ width: 1.4, color: borderColor, alpha: 0.9 });
  bg.roundRect(5, 18.5, width - 10, 3.2, 1.5).fill({ color: 0x07040d, alpha: 0.85 });
  root.addChild(bg);

  const tex = textureManager.textures.pickups?.[kind];
  let textX = 8;
  if (tex) {
    const icon = new Sprite(tex);
    icon.anchor.set(0.5);
    icon.scale.set(Math.min(14 / tex.width, 14 / tex.height));
    icon.position.set(13, 10);
    root.addChild(icon);
    textX = 24;
  }

  const label = makeText("", 10.5, textColor, "800", 0.45);
  label.position.set(textX, 3.5);
  root.addChild(label);

  const bar = new Graphics();
  root.addChild(bar);

  return { root, label, bar, width, borderColor };
}

export class HUDView extends Container {
  constructor({ onPause = null, showPauseButton = false, onToggleFullscreen = null, isFullscreen = null } = {}) {
    super();

    // Top-left sleek Kond glass player card
    this.playerCard = new Graphics();
    this.playerCard.roundRect(12, 10, 286, 92, 12).fill({ color: 0x130c21, alpha: 0.76 });
    this.playerCard.roundRect(12, 10, 286, 92, 12).stroke({ width: 1.5, color: 0x6b5292, alpha: 0.9 });
    this.playerCard.roundRect(22, 11, 266, 2, 1).fill({ color: 0xffd98a, alpha: 0.7 });

    // Davo reactive framed portrait inside player card (hurt shudder + Super/Buff aura rim)
    this.portraitGroup = new Container();
    this.portraitGroup.position.set(20, 19);
    this.portraitFrame = new Graphics();
    this.portraitFrame.roundRect(0, 0, 46, 46, 9).fill({ color: 0x201534 });
    this.portraitFrame.roundRect(0, 0, 46, 46, 9).stroke({ width: 2, color: 0xffd98a });
    this.portraitSprite = new Sprite(textureManager.textures.portraits?.davo);
    this.portraitSprite.anchor.set(0, 0);
    this.portraitSprite.position.set(3, 3);
    this.portraitSprite.width = 40;
    this.portraitSprite.height = 40;
    this.portraitGlow = new Graphics();
    this.portraitGroup.addChild(this.portraitFrame, this.portraitSprite, this.portraitGlow);

    this.hudName = makeText(t("playerName"), 15, 0xffd98a, "900", 1.2);
    this.hudName.position.set(74, 15);

    this.hudPerks = makeText("", 11.5, 0xffe14a, "800", 1.2);
    this.hudPerks.anchor.set(1, 0);
    this.hudPerks.position.set(286, 16);
    this.hudPerks.visible = false;

    this.hudBarBg = new Graphics();
    this.hudBarBg.roundRect(74, 38, 212, 15, 6).fill({ color: 0x07040d, alpha: 0.8 });
    this.hudBarBg.roundRect(74, 38, 212, 15, 6).stroke({ width: 1.5, color: 0xffd98a, alpha: 0.85 });
    this.hudBarFg = new Graphics();

    this.superBg = new Graphics();
    this.superBg.roundRect(74, 60, 118, 9, 4).fill({ color: 0x07040d, alpha: 0.8 });
    this.superBg.roundRect(74, 60, 118, 9, 4).stroke({ width: 1.5, color: 0xffe14a, alpha: 0.85 });
    this.superFg = new Graphics();
    this.superLabel = makeText(t("superLabel"), 10, 0xffe14a, "800", 0.6);
    this.superLabel.position.set(198, 57);

    this.hudWeaponIcon = new Sprite();
    this.hudWeaponIcon.anchor.set(0.5);
    this.hudWeaponIcon.position.set(32, 83);
    this.hudWeaponIcon.visible = false;
    this.hudWeaponKind = null;

    this.hudWeapon = makeText("", 12, 0xf0dbb0, "700", 0.4);
    this.hudWeapon.position.set(22, 75);

    // Visual active buff timer pills (Tan speed + Cognac 2× rage) beneath the player card
    this.speedPill = makeBuffPill("tan", 0x7ef3ff, 0x9fe8ff, 116);
    this.ragePill = makeBuffPill("cognac", 0xff9a44, 0xffd28a, 146);
    this.hudBuffs = makeText("", 12.5, 0x9fd8ff, "800", 0.5);
    this.hudBuffs.position.set(16, 108);
    this.hudBuffs.visible = false;

    // Top-right sleek score & wave card + optional clickable Fullscreen & Pause buttons
    const hasFsBtn = Boolean(showPauseButton && onToggleFullscreen);
    const scoreCardX = showPauseButton ? (hasFsBtn ? W - 262 : W - 222) : W - 180;
    this.scoreCard = new Graphics();
    this.scoreCard.roundRect(scoreCardX, 10, 168, 54, 12).fill({ color: 0x130c21, alpha: 0.76 });
    this.scoreCard.roundRect(scoreCardX, 10, 168, 54, 12).stroke({ width: 1.5, color: 0x6b5292, alpha: 0.9 });
    this.scoreCard.roundRect(scoreCardX + 10, 11, 148, 2, 1).fill({ color: 0xc9a0ff, alpha: 0.7 });

    const scoreRight = scoreCardX + 156;
    this.hudScore = makeText("0", 22, 0xffffff, "900", 1);
    this.hudScore.anchor.set(1, 0);
    this.hudScore.position.set(scoreRight, 13);

    this.hudWave = makeText("", 12.5, 0xd4b6ff, "800", 1);
    this.hudWave.anchor.set(1, 0);
    this.hudWave.position.set(scoreRight, 41);

    this.hudCoins = makeText("", 11.5, 0xffe14a, "900", 0.6);
    this.hudCoins.anchor.set(0, 0);
    this.hudCoins.position.set(scoreCardX + 12, 42);
    this.hudCoins.visible = false;

    this.fsBtn = null;
    this.isFullscreenFn = isFullscreen;
    this.lastFsState = false;
    if (hasFsBtn) {
      this.fsBtn = new UIButton({
        label: "⛶",
        x: W - 86,
        y: 12,
        width: 34,
        height: 34,
        radius: 9,
        variant: "icon",
        fontSize: 15,
        onClick: onToggleFullscreen,
      });
    }

    this.pauseBtn = null;
    if (showPauseButton && onPause) {
      this.pauseBtn = new UIButton({
        label: "❚❚",
        x: W - 46,
        y: 12,
        width: 34,
        height: 34,
        radius: 9,
        variant: "icon",
        fontSize: 13,
        onClick: onPause,
      });
    }

    this.hudMuted = makeText(t("mutedBadge"), 10.5, 0xbbaecc, "600", 0.4);
    this.hudMuted.anchor.set(1, 0);
    this.hudMuted.position.set(W - 14, 68);
    this.hudMuted.visible = false;

    this.hudMusicMuted = makeText(t("musicMutedBadge"), 10, 0x9b8eb0, "600", 0.4);
    this.hudMusicMuted.anchor.set(1, 0);
    this.hudMusicMuted.position.set(W - 14, 83);
    this.hudMusicMuted.visible = false;

    this.edgeLeft = makeText("", 16, 0xffd98a, "900");
    this.edgeLeft.anchor.set(0, 0.5);
    this.edgeLeft.position.set(12, H / 2);
    this.edgeLeft.visible = false;

    this.edgeRight = makeText("", 16, 0xffd98a, "900");
    this.edgeRight.anchor.set(1, 0.5);
    this.edgeRight.position.set(W - 12, H / 2);
    this.edgeRight.visible = false;

    // Top-center combo banner + draining combo window bar + Live Style Rank medallion (D/C/B/A/S)
    this.hudCombo = makeText("", 24, 0xffb347, "900");
    this.hudCombo.anchor.set(0.5);
    this.hudCombo.position.set(W / 2 + 12, 34);
    this.hudCombo.visible = false;
    this.comboBar = new Graphics();
    this.comboBar.visible = false;

    this.styleBadgeGroup = new Container();
    this.styleBadgeGroup.position.set(W / 2 - 94, 34);
    this.styleBadgeGroup.visible = false;
    this.styleBadgeBg = new Graphics();
    this.styleBadgeLetter = makeText("D", 19, 0xffe14a, "900", 0);
    this.styleBadgeLetter.anchor.set(0.5);
    this.styleBadgeGroup.addChild(this.styleBadgeBg, this.styleBadgeLetter);
    this.lastStyleRank = null;

    // 1v1 Courtyard Duel top-center scoreboard (Round timer + P1 gold & P2 crimson round pips)
    this.duelHudGroup = new Container();
    this.duelHudGroup.position.set(W / 2, 10);
    this.duelHudGroup.visible = false;
    const duelBg = new Graphics();
    duelBg.roundRect(-102, 0, 204, 54, 12).fill({ color: 0x130c21, alpha: 0.86 });
    duelBg.roundRect(-102, 0, 204, 54, 12).stroke({ width: 1.6, color: 0xe89a38, alpha: 0.92 });
    duelBg.roundRect(-88, 1, 176, 2, 1).fill({ color: 0xffe08a, alpha: 0.72 });
    this.duelTimerText = makeText("60", 24, 0xffe49c, "900", 1.2);
    this.duelTimerText.anchor.set(0.5, 0);
    this.duelTimerText.position.set(0, 6);
    this.duelRoundText = makeText("", 10, 0xd8c6f0, "800", 1.2);
    this.duelRoundText.anchor.set(0.5, 0);
    this.duelRoundText.position.set(0, 35);
    this.duelPips = new Graphics();
    this.duelHudGroup.addChild(duelBg, this.duelPips, this.duelTimerText, this.duelRoundText);

    this.hudObjective = makeText("", 16, 0xffe14a, "900");
    this.hudObjective.anchor.set(0.5);
    this.hudObjective.position.set(W / 2, 122);
    this.hudObjective.visible = false;

    this.hudGo = makeText(t("goPrompt"), 28, 0xffe14a, "900", 1.5);
    this.hudGo.anchor.set(1, 0.5);
    this.hudGo.position.set(W - 28, 170);
    this.hudGo.visible = false;

    this.hudGrab = makeText(t("grabPrompt"), 12.5, 0xffe14a, "800", 0.5);
    this.hudGrab.anchor.set(0.5, 1);
    this.hudGrab.position.set(W / 2, H - 28);
    this.hudGrab.visible = false;

    this.hudHint = makeText(t("controlsHint"), 9.3, 0xbbaecc, "500", 0.2);
    this.hudHint.anchor.set(0.5, 1);
    this.hudHint.position.set(W / 2, H - 7);

    this.bossName = makeText("", 13.5, 0xff7a6a, "900", 1.2);
    this.bossName.anchor.set(0.5);
    this.bossName.position.set(W / 2, 84);
    this.bossName.visible = false;
    this.bossBarBg = new Graphics();
    this.bossBarBg.roundRect(W / 2 - 160, 96, 320, 11, 5).fill({ color: 0x0a0612, alpha: 0.78 });
    this.bossBarBg.roundRect(W / 2 - 160, 96, 320, 11, 5).stroke({ width: 1.5, color: 0xff6a5e });
    this.bossBarBg.visible = false;
    this.bossBarFg = new Graphics();

    // Non-blocking arcade portrait battle-bark toast (boss Phase 2 taunts, dt-scaled slide/fade)
    this.barkGroup = new Container();
    this.barkGroup.visible = false;
    this.barkBg = new Graphics();
    this.barkBg.roundRect(-220, 0, 440, 48, 10).fill({ color: 0x1a0b1d, alpha: 0.9 });
    this.barkBg.roundRect(-220, 0, 440, 48, 10).stroke({ width: 1.8, color: 0xff6a5e, alpha: 0.95 });
    this.barkBg.roundRect(-208, 1, 416, 2, 1).fill({ color: 0xffc864, alpha: 0.85 });
    this.barkPortrait = new Sprite();
    this.barkPortrait.position.set(-212, 4);
    this.barkPortrait.width = 40;
    this.barkPortrait.height = 40;
    this.barkName = makeText("", 11, 0xff7a6a, "900", 1.1);
    this.barkName.position.set(-164, 5);
    this.barkText = makeText("", 11.5, 0xf6ecff, "700", 0.25);
    this.barkText.position.set(-164, 22);
    this.barkGroup.addChild(this.barkBg, this.barkPortrait, this.barkName, this.barkText);
    this.barkGroup.position.set(W / 2, 114);
    this.barkTimer = 0;
    this.barkMax = 1;

    // Non-blocking gold Achievement / Trophy unlock toast (top-center, FIFO queued, dt-scaled)
    this.trophyGroup = new Container();
    this.trophyGroup.visible = false;
    const trBg = new Graphics();
    trBg.roundRect(-164, 0, 328, 48, 12).fill({ color: 0x1e1328, alpha: 0.94 });
    trBg.roundRect(-164, 0, 328, 48, 12).stroke({ width: 2, color: 0xffe14a, alpha: 0.96 });
    trBg.roundRect(-152, 1, 304, 2, 1).fill({ color: 0xfff5b8, alpha: 0.9 });
    // Crisp vector hexagonal medal badge (zero OS emoji)
    const trCrest = new Graphics();
    trCrest.poly([-136, 9, -123, 16, -123, 32, -136, 39, -149, 32, -149, 16]).fill({ color: 0x3b2810 });
    trCrest.poly([-136, 9, -123, 16, -123, 32, -136, 39, -149, 32, -149, 16]).stroke({ width: 1.8, color: 0xffe14a });
    this.trophyIcon = makeText("01", 11.5, 0xffe14a, "900", 0.5);
    this.trophyIcon.anchor.set(0.5);
    this.trophyIcon.position.set(-136, 24);
    this.trophyHdr = makeText(t("trophyUnlocked"), 9.5, 0xffe14a, "900", 1.2);
    this.trophyHdr.position.set(-112, 6);
    this.trophyTitle = makeText("", 12.5, 0xfff8e2, "900", 0.35);
    this.trophyTitle.position.set(-112, 20);
    this.trophyDesc = makeText("", 9.5, 0xd4c4ec, "600", 0.2);
    this.trophyDesc.position.set(-112, 34);
    this.trophyGroup.addChild(trBg, trCrest, this.trophyIcon, this.trophyHdr, this.trophyTitle, this.trophyDesc);
    this.trophyGroup.position.set(W / 2, 14);
    this.trophyTimer = 0;
    this.trophyMax = 1;
    this.trophyQueue = [];

    // Ghost bar & reactive UI animation states (all purely visual, dt-scaled)
    this.ghost = 1;
    this.ghost2 = 1;
    this.bossGhost = 1;

    // Compact P2 Co-op glass card at bottom-left with crimson tracksuit portrait (shown only in 2P Co-op)
    this.p2Group = new Container();
    this.p2Group.position.set(12, H - 102);
    this.p2Group.visible = false;
    const p2Card = new Graphics();
    p2Card.roundRect(0, 0, 266, 74, 12).fill({ color: 0x1a0d18, alpha: 0.84 });
    p2Card.roundRect(0, 0, 266, 74, 12).stroke({ width: 1.6, color: 0xd64848, alpha: 0.92 });
    p2Card.roundRect(14, 1, 238, 2, 1).fill({ color: 0xff6258, alpha: 0.9 });
    p2Card.roundRect(62, 31, 192, 13, 5).fill({ color: 0x0a040c, alpha: 0.85 });
    p2Card.roundRect(62, 31, 192, 13, 5).stroke({ width: 1.3, color: 0xff7a70, alpha: 0.85 });
    p2Card.roundRect(62, 50, 114, 8, 3.5).fill({ color: 0x0a040c, alpha: 0.85 });
    p2Card.roundRect(62, 50, 114, 8, 3.5).stroke({ width: 1.2, color: 0xffe14a, alpha: 0.82 });

    this.p2PortraitGroup = new Container();
    this.p2PortraitGroup.position.set(8, 14);
    const p2PortraitFrame = new Graphics();
    p2PortraitFrame.roundRect(0, 0, 46, 46, 9).fill({ color: 0x2a1018 });
    p2PortraitFrame.roundRect(0, 0, 46, 46, 9).stroke({ width: 2, color: 0xff6258 });
    this.p2PortraitSprite = new Sprite(textureManager.textures.portraits?.player2 ?? textureManager.textures.portraits?.davo);
    this.p2PortraitSprite.anchor.set(0, 0);
    this.p2PortraitSprite.position.set(3, 3);
    this.p2PortraitSprite.width = 40;
    this.p2PortraitSprite.height = 40;
    this.p2PortraitGlow = new Graphics();
    this.p2PortraitGroup.addChild(p2PortraitFrame, this.p2PortraitSprite, this.p2PortraitGlow);

    this.p2Name = makeText(`P2 · ${t("p2Name")}`, 12.5, 0xff9a92, "900", 1);
    this.p2Name.position.set(62, 8);
    this.p2Weapon = makeText("", 10.5, 0xf2dfc2, "700", 0.4);
    this.p2Weapon.anchor.set(1, 0);
    this.p2Weapon.position.set(254, 10);
    this.p2Status = makeText("", 10.5, 0x9ef078, "900", 0.5);
    this.p2Status.anchor.set(1, 0);
    this.p2Status.position.set(254, 48);
    this.p2BarFg = new Graphics();
    this.p2SuperFg = new Graphics();
    this.p2Group.addChild(p2Card, this.p2PortraitGroup, this.p2Name, this.p2Weapon, this.p2Status, this.p2BarFg, this.p2SuperFg);
    this.prevP2Hp = null;
    this.p2PortraitHurt = 0;
    this.bossIntro = 1;
    this.lastBossId = null;
    this.prevPlayerHp = null;
    this.portraitHurt = 0;
    this.lastCombo = 0;
    this.comboPop = 0;
    this.tick = 0;

    this.banner = makeText("", 44, 0xffd98a, "900", 1.5);
    this.banner.anchor.set(0.5);
    this.banner.position.set(W / 2, H / 2 - 70);
    this.banner.visible = false;

    this.bannerSub = makeText("", 20, 0xd4b6ff, "800", 1.2);
    this.bannerSub.anchor.set(0.5);
    this.bannerSub.position.set(W / 2, H / 2 - 26);
    this.bannerSub.visible = false;

    this.addChild(
      this.playerCard,
      this.portraitGroup,
      this.hudName,
      this.hudPerks,
      this.hudBarBg,
      this.hudBarFg,
      this.superBg,
      this.superFg,
      this.superLabel,
      this.hudWeaponIcon,
      this.hudWeapon,
      this.speedPill.root,
      this.ragePill.root,
      this.hudBuffs,
      this.scoreCard,
      this.hudScore,
      this.hudWave,
      this.hudCoins,
      this.hudMuted,
      this.hudMusicMuted,
      this.edgeLeft,
      this.edgeRight,
      this.hudCombo,
      this.comboBar,
      this.styleBadgeGroup,
      this.duelHudGroup,
      this.hudObjective,
      this.hudGo,
      this.hudGrab,
      this.hudHint,
      this.p2Group,
      this.banner,
      this.bannerSub,
      this.bossName,
      this.bossBarBg,
      this.bossBarFg,
      this.barkGroup,
      this.trophyGroup,
    );
    if (this.fsBtn) this.addChild(this.fsBtn);
    if (this.pauseBtn) this.addChild(this.pauseBtn);
  }

  /** Re-applies all static labels when the active UI language changes live. */
  refreshLanguage() {
    this.hudName.text = this.lastHero1 ? heroInfo(this.lastHero1).name : t("playerName");
    this.superLabel.text = t("superLabel");
    this.hudMuted.text = t("mutedBadge");
    this.hudMusicMuted.text = t("musicMutedBadge");
    this.hudGo.text = t("goPrompt");
    this.hudGrab.text = t("grabPrompt");
    this.hudHint.text = this.lastCoop ? t("coopHint") : t("controlsHint");
    this.p2Name.text = `P2 · ${t("p2Name")}`;
  }

  updateBuffPill(pill, remaining, maxDuration, text, x) {
    if (remaining > 0) {
      pill.root.visible = true;
      pill.root.position.set(x, 108);
      pill.label.text = text;
      const ratio = Math.max(0, Math.min(1, remaining / Math.max(1, maxDuration)));
      const innerW = (pill.width - 10) * ratio;
      const urgent = remaining <= 120 && Math.sin(this.tick * 0.36) > 0;
      pill.bar.clear();
      if (innerW > 0.5) {
        pill.bar.roundRect(5, 18.5, innerW, 3.2, 1.5).fill(urgent ? 0xfff3c0 : pill.borderColor);
      }
      return x + pill.width + 8;
    }
    pill.root.visible = false;
    return x;
  }

  updatePortraitFx(playerModel, gameModel, sup, dt) {
    if (playerModel) {
      if (this.prevPlayerHp !== null && playerModel.hp < this.prevPlayerHp) {
        this.portraitHurt = 14;
      }
      this.prevPlayerHp = playerModel.hp;
    } else {
      this.prevPlayerHp = null;
    }
    if (this.portraitHurt > 0) {
      this.portraitHurt = Math.max(0, this.portraitHurt - dt);
    }

    this.portraitGlow.clear();
    if (this.portraitHurt > 0) {
      const k = this.portraitHurt / 14;
      this.portraitGroup.position.set(
        20 + Math.sin(this.portraitHurt * 2.2) * 2.6 * k,
        19 + Math.cos(this.portraitHurt * 2.7) * 1.4 * k,
      );
      this.portraitSprite.tint = 0xff8a8a;
      this.portraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.5, color: 0xff4a42, alpha: 0.95 });
      this.portraitGlow.roundRect(-2, -2, 50, 50, 11).stroke({ width: 2, color: 0xff4a42, alpha: 0.45 * k });
      return;
    }

    this.portraitGroup.position.set(20, 19);
    this.portraitSprite.tint = 0xffffff;
    if (sup >= SUPER.max) {
      const pulse = 0.55 + 0.45 * Math.sin(this.tick * 0.28);
      this.portraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.2, color: 0xffe14a, alpha: 0.95 });
      this.portraitGlow.roundRect(-3, -3, 52, 52, 11).stroke({ width: 2.2, color: 0xffe885, alpha: 0.55 * pulse });
    } else if (gameModel.buffs.rage > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.tick * 0.24);
      this.portraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.2, color: 0xff8a3c, alpha: 0.95 });
      this.portraitGlow.roundRect(-2.5, -2.5, 51, 51, 11).stroke({ width: 1.8, color: 0xffb347, alpha: 0.48 * pulse });
    } else if (gameModel.buffs.speed > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.tick * 0.24);
      this.portraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.2, color: 0x7ef3ff, alpha: 0.95 });
      this.portraitGlow.roundRect(-2.5, -2.5, 51, 51, 11).stroke({ width: 1.8, color: 0x9fe8ff, alpha: 0.45 * pulse });
    }
  }

  updateView(gameModel, playerModel, bossModel = null, dt = 1, player2Model = null) {
    this.tick += dt;
    const h1 = playerModel?.heroId ?? "davo";
    if (this.lastHero1 !== h1) {
      this.lastHero1 = h1;
      this.hudName.text = heroInfo(h1).name;
      const pKey = getHero(h1).portraitKey ?? "davo";
      const pTex = textureManager.textures.portraits?.[pKey] ?? textureManager.textures.portraits?.davo;
      if (pTex) this.portraitSprite.texture = pTex;
    }
    const h2 = player2Model ? (player2Model.heroId ?? "davo") : null;
    if (this.lastHero2 !== h2) {
      this.lastHero2 = h2;
      this.p2Name.text = h2 && h2 !== "davo" ? `P2 · ${heroInfo(h2).name}` : `P2 · ${t("p2Name")}`;
    }
    const isCoop = Boolean(gameModel.coop && player2Model);
    if (this.lastCoop !== isCoop) {
      this.lastCoop = isCoop;
      this.hudHint.text = isCoop ? t("coopHint") : t("controlsHint");
    }
    this.p2Group.visible = isCoop;
    if (isCoop) {
      // In 1v1 Duel, dock P2 opposite P1 along the top HUD bar to leave the whole courtyard floor clear
      if (gameModel.duel) {
        this.p2Group.position.set(596, 10);
      } else {
        this.p2Group.position.set(12, H - 102);
      }
      if (this.prevP2Hp !== null && player2Model.hp < this.prevP2Hp) {
        this.p2PortraitHurt = 14;
      }
      this.prevP2Hp = player2Model.hp;
      if (this.p2PortraitHurt > 0) this.p2PortraitHurt = Math.max(0, this.p2PortraitHurt - dt);

      const r2 = Math.max(0, player2Model.hp) / Math.max(1, player2Model.maxHp);
      const rate2 = r2 > this.ghost2 ? 0.5 : 0.045;
      this.ghost2 += (r2 - this.ghost2) * (1 - Math.pow(1 - rate2, dt));
      this.p2BarFg.clear();
      if (this.ghost2 > r2 + 0.002) {
        this.p2BarFg.roundRect(64, 33, 188 * this.ghost2, 9, 3.5).fill({ color: 0xfff0c0, alpha: 0.55 });
      }
      if (r2 > 0) {
        const bw2 = 188 * r2;
        const fill2 = r2 > 0.35 ? 0x7ec850 : 0xe65040;
        this.p2BarFg.roundRect(64, 33, bw2, 9, 3.5).fill(fill2);
        this.p2BarFg.roundRect(65, 33, Math.max(0, bw2 - 2), 3, 2).fill({ color: 0xffffff, alpha: 0.22 });
      }
      const s2Raw = Math.max(0, Math.min(SUPER.max, gameModel.super2 ?? 0));
      const s2 = s2Raw / Math.max(1, SUPER.max);
      this.p2SuperFg.clear();
      if (s2 > 0) {
        const flash2 = s2 >= 1 && Math.sin(this.tick * 0.3) > 0;
        this.p2SuperFg.roundRect(64, 52, 110 * s2, 4, 2).fill(flash2 ? 0xfff7c0 : 0xffe14a);
      }

      this.p2PortraitGlow.clear();
      if (this.p2PortraitHurt > 0) {
        const k = this.p2PortraitHurt / 14;
        this.p2PortraitGroup.position.set(
          8 + Math.sin(this.p2PortraitHurt * 2.2) * 2.4 * k,
          14 + Math.cos(this.p2PortraitHurt * 2.7) * 1.4 * k,
        );
        this.p2PortraitSprite.tint = 0xff8a8a;
        this.p2PortraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.5, color: 0xff4a42, alpha: 0.95 });
      } else {
        this.p2PortraitGroup.position.set(8, 14);
        this.p2PortraitSprite.tint = player2Model.coopDown ? 0x887777 : 0xffffff;
        if (s2 >= 1) {
          const pulse = 0.55 + 0.45 * Math.sin(this.tick * 0.28);
          this.p2PortraitGlow.roundRect(0, 0, 46, 46, 9).stroke({ width: 2.2, color: 0xffe14a, alpha: 0.95 });
          this.p2PortraitGlow.roundRect(-2.5, -2.5, 51, 51, 11).stroke({ width: 2, color: 0xffe885, alpha: 0.52 * pulse });
        }
      }

      const w2 = player2Model.weapon;
      this.p2Weapon.text = w2
        ? `${weaponLabel(w2.kind, w2.def?.label)} ×${w2.def?.melee ? w2.uses : w2.ammo}`
        : "";
      this.p2Status.text = player2Model.coopDown ? t("reviveTag") : (s2 >= 1 ? t("superReady") : "");
    } else {
      this.prevP2Hp = null;
      this.p2PortraitHurt = 0;
    }

    const hpRatio = playerModel ? Math.max(0, playerModel.hp) / playerModel.maxHp : 0;
    const rate = hpRatio > this.ghost ? 0.5 : 0.045;
    this.ghost += (hpRatio - this.ghost) * (1 - Math.pow(1 - rate, dt));
    this.hudBarFg.clear();
    if (this.ghost > hpRatio + 0.002) {
      this.hudBarFg.roundRect(77, 41, 206 * this.ghost, 9, 4).fill({ color: 0xfff0c0, alpha: 0.55 });
    }
    if (hpRatio > 0) {
      let fill = hpRatio > 0.35 ? 0x7ec850 : 0xe65040;
      if (hpRatio <= 0.3 && Math.sin(this.tick * 0.25) > 0.2) fill = 0xff8a6a;
      const bw = 206 * hpRatio;
      this.hudBarFg.roundRect(77, 41, bw, 9, 4).fill(fill);
      this.hudBarFg.roundRect(78, 41, Math.max(0, bw - 2), 3, 2).fill({ color: 0xffffff, alpha: 0.22 });
    }

    if (bossModel) {
      this.bossName.text = bossLabel(bossModel.bossId, bossModel.bossName);
      this.bossName.visible = true;
      this.bossBarBg.visible = true;
      this.bossBarFg.clear();
      const br = Math.max(0, bossModel.hp) / bossModel.maxHp;
      if (bossModel.id !== this.lastBossId) {
        this.lastBossId = bossModel.id;
        this.bossIntro = 0;
        this.bossGhost = 0;
      } else {
        if (this.bossIntro < 1) {
          this.bossIntro = Math.min(1, this.bossIntro + dt / 28);
          this.bossGhost = Math.min(br, this.bossIntro);
        } else {
          const bRate = br > this.bossGhost ? 0.5 : 0.045;
          this.bossGhost += (br - this.bossGhost) * (1 - Math.pow(1 - bRate, dt));
        }
      }
      const shownBr = Math.min(br, this.bossIntro);
      if (this.bossIntro >= 1 && this.bossGhost > shownBr + 0.002) {
        this.bossBarFg.roundRect(W / 2 - 158, 98, 316 * this.bossGhost, 7, 3).fill({ color: 0xfff0c0, alpha: 0.55 });
      }
      if (shownBr > 0) {
        const bw = 316 * shownBr;
        const fill = bossModel.enraged && Math.sin(this.tick * 0.28) > 0.1 ? 0xff9a6a : 0xff6a5e;
        this.bossBarFg.roundRect(W / 2 - 158, 98, bw, 7, 3).fill(fill);
        if (this.bossIntro < 1) {
          this.bossBarFg.roundRect(W / 2 - 158 + Math.max(0, bw - 14), 98, Math.min(14, bw), 7, 3).fill({ color: 0xffe89c, alpha: 0.9 });
        }
      }
    } else {
      this.bossName.visible = false;
      this.bossBarBg.visible = false;
      this.bossBarFg.clear();
      this.lastBossId = null;
      this.bossIntro = 1;
      this.bossGhost = 1;
    }

    const isDuel = Boolean(gameModel.duel);
    this.scoreCard.visible = !isDuel;
    this.hudScore.visible = !isDuel;
    this.hudWave.visible = !isDuel;
    this.duelHudGroup.visible = isDuel;
    if (isDuel) {
      const secs = Math.max(0, Math.ceil((gameModel.duelTimer ?? 0) / 60));
      this.duelTimerText.text = String(secs).padStart(2, "0");
      this.duelTimerText.style.fill = secs <= 10 && Math.sin(this.tick * 0.35) > 0 ? 0xff6a5e : 0xffe49c;
      const isFinal = (gameModel.duelWins1 ?? 0) === 1 && (gameModel.duelWins2 ?? 0) === 1 && !gameModel.duelWinner;
      this.duelRoundText.text = isFinal ? t("duelFinalRound") : t("duelRound", { n: Math.max(1, gameModel.duelRound || 1) });
      this.duelPips.clear();
      const target = Math.max(1, gameModel.duelTargetWins ?? 2);
      for (let i = 0; i < target; i++) {
        // Left gold pips (P1)
        const lx = -56 - i * 20;
        const p1Won = i < (gameModel.duelWins1 ?? 0);
        this.duelPips.circle(lx, 24, 6.5).fill(p1Won ? 0xffe14a : 0x221636);
        this.duelPips.circle(lx, 24, 6.5).stroke({ width: 1.6, color: p1Won ? 0xfff5c0 : 0x6b5292 });
        // Right crimson pips (P2)
        const rx = 56 + i * 20;
        const p2Won = i < (gameModel.duelWins2 ?? 0);
        this.duelPips.circle(rx, 24, 6.5).fill(p2Won ? 0xff5a52 : 0x221636);
        this.duelPips.circle(rx, 24, 6.5).stroke({ width: 1.6, color: p2Won ? 0xffb8b0 : 0x8a3a44 });
      }
    }

    const diffBadge = gameModel.difficulty && gameModel.difficulty !== "normal"
      ? ` · ${difficultyName(gameModel.difficulty)}`
      : "";
    const mutMul = computeMutatorScoreMul(gameModel.mutators);
    const mutBadge = mutMul > 1 ? ` · ×${mutMul.toFixed(2)}` : "";
    if (gameModel.bossRush) {
      this.hudScore.text = formatSpeedrunTime(gameModel.stats?.elapsedFrames ?? 0);
      this.hudScore.style.fill = 0xffe14a;
      const roundText = t("bossRushRound", { n: Math.max(1, gameModel.bossRushRound || 1) });
      this.hudWave.text = `${roundText}${diffBadge}${mutBadge}`;
    } else if (gameModel.cascade) {
      this.hudScore.text = String(gameModel.score);
      this.hudScore.style.fill = 0xffe8a0;
      const cText = t("cascadeShort", { n: Math.max(1, gameModel.wave || 1) });
      this.hudWave.text = `${cText}${mutBadge}`;
    } else {
      this.hudScore.text = String(gameModel.score);
      this.hudScore.style.fill = 0xffffff;
      const waveText = gameModel.wave > 0 ? t("waveShort", { n: gameModel.wave }) : "";
      this.hudWave.text = `${waveText}${diffBadge}${mutBadge}`;
    }
    this.hudWave.scale.set(1);
    if (this.hudWave.width > 152) {
      this.hudWave.scale.set(152 / this.hudWave.width);
    }

    const w = playerModel?.weapon;
    const wKind = w?.kind ?? null;
    if (wKind !== this.hudWeaponKind) {
      this.hudWeaponKind = wKind;
      const tex = wKind ? textureManager.textures.pickups?.[wKind] : null;
      if (tex) {
        this.hudWeaponIcon.texture = tex;
        this.hudWeaponIcon.scale.set(Math.min(24 / tex.width, 18 / tex.height));
        this.hudWeaponIcon.visible = true;
        this.hudWeapon.x = 50;
      } else {
        this.hudWeaponIcon.visible = false;
        this.hudWeapon.x = 22;
      }
    }
    if (!w) {
      this.hudWeapon.text = "";
      this.hudWeapon.style.fill = 0xf0dbb0;
      this.hudWeaponIcon.alpha = 1;
    } else {
      const label = weaponLabel(w.kind, w.def.label);
      const rem = w.def.melee ? w.uses : w.ammo;
      this.hudWeapon.text = w.def.melee
        ? t("weaponMelee", { label, uses: w.uses })
        : t("weaponGun", { label, ammo: w.ammo });
      if (rem <= 1) {
        this.hudWeapon.style.fill = Math.sin(this.tick * 0.34) > 0 ? 0xff6a5e : 0xffe14a;
        this.hudWeaponIcon.alpha = 0.62 + 0.38 * Math.abs(Math.sin(this.tick * 0.25));
      } else {
        this.hudWeapon.style.fill = 0xf0dbb0;
        this.hudWeaponIcon.alpha = 1;
      }
    }

    const showGrab = Boolean(playerModel?.state === "grab" && playerModel.grabTarget?.alive);
    this.hudGrab.visible = showGrab;
    if (showGrab) {
      this.hudGrab.alpha = 0.72 + 0.28 * Math.sin(this.tick * 0.2);
    }

    this.superFg.clear();
    const maxSup = Math.max(1, SUPER.max);
    const sup = Math.max(0, Math.min(maxSup, gameModel.super || 0));
    if (sup > 0) {
      const full = sup >= maxSup;
      const flash = full && Math.sin(this.tick * 0.3) > 0;
      this.superFg.roundRect(76, 62, 114 * (sup / maxSup), 5, 2).fill(flash ? 0xfff7c0 : 0xffe14a);
    }
    this.superLabel.alpha = sup >= maxSup ? 0.72 + Math.sin(this.tick * 0.3) * 0.28 : 0.5;
    this.updatePortraitFx(playerModel, gameModel, sup, dt);

    const speedRem = Math.max(0, gameModel.buffs.speed || 0);
    const rageRem = Math.max(0, gameModel.buffs.rage || 0);
    const speedTxt = speedRem > 0 ? t("buffSpeed", { s: Math.ceil(speedRem / 60) }) : "";
    const rageTxt = rageRem > 0 ? t("buffRage", { s: Math.ceil(rageRem / 60) }) : "";
    let pillX = 14;
    pillX = this.updateBuffPill(this.speedPill, speedRem, PICKUP_EFFECTS.speedBuff, speedTxt, pillX);
    this.updateBuffPill(this.ragePill, rageRem, PICKUP_EFFECTS.rageBuff, rageTxt, pillX);
    this.hudBuffs.text = [speedTxt, rageTxt].filter(Boolean).join("  ·  ");

    const coins = gameModel.coins ?? 0;
    this.hudCoins.visible = !isDuel && coins > 0;
    if (coins > 0) this.hudCoins.text = `${coins} C`;

    const perks = gameModel.perks;
    if (perks?.length) {
      const PERK_TAG = { ironFist: "HK", craftsman: "CR", spark: "SP", parryMaster: "PR", alleyRunner: "RN", ironBelly: "HP" };
      this.hudPerks.text = perks.map((id) => PERK_TAG[id] ?? "UP").join(" · ");
      this.hudPerks.visible = true;
    } else {
      this.hudPerks.visible = false;
    }

    if (!isDuel && gameModel.comboTimer > 0 && gameModel.combo >= 2) {
      const c = gameModel.combo;
      if (c > this.lastCombo) this.comboPop = 1;
      this.lastCombo = c;
      if (this.comboPop > 0) this.comboPop = Math.max(0, this.comboPop - dt * 0.12);

      let styleKey = null;
      let fill = 0xffb347;
      if (c >= STYLE.tier3) {
        styleKey = "styleTier3";
        fill = 0xffe14a;
      } else if (c >= STYLE.tier2) {
        styleKey = "styleTier2";
        fill = 0xff7b42;
      } else if (c >= STYLE.tier1) {
        styleKey = "styleTier1";
        fill = 0xffcf5c;
      }
      this.hudCombo.text = styleKey
        ? `×${c} · ${t(styleKey)}`
        : t("combo", { n: c });
      this.hudCombo.style.fill = fill;
      const alpha = Math.min(1, gameModel.comboTimer / 30);
      this.hudCombo.alpha = alpha;
      this.hudCombo.scale.set(1);
      const rawComboW = this.hudCombo.width;
      const fitScale = rawComboW > 300 ? 300 / rawComboW : 1;
      const drawComboW = rawComboW * fitScale;
      this.hudCombo.x = W / 2 + 20;
      this.hudCombo.scale.set(fitScale * (1 + this.comboPop * 0.16));
      this.hudCombo.visible = true;

      // Live Style Rank medallion (D -> C -> B -> A -> S) neatly docked left of the combo text
      const sRank = gameModel.styleRank ?? "D";
      if (sRank !== this.lastStyleRank) {
        this.lastStyleRank = sRank;
        const PAL = {
          S: { bg: 0x3b2a0c, border: 0xffe14a, text: 0xffe14a },
          A: { bg: 0x162f18, border: 0x7ec850, text: 0x9ef078 },
          B: { bg: 0x14263d, border: 0x7ac8ff, text: 0x9fe0ff },
          C: { bg: 0x301e14, border: 0xffb347, text: 0xffcf78 },
          D: { bg: 0x1f172e, border: 0x8f74bc, text: 0xd6c5f0 },
        };
        const pal = PAL[sRank] ?? PAL.D;
        this.styleBadgeBg.clear();
        this.styleBadgeBg.roundRect(-16, -16, 32, 32, 8).fill({ color: pal.bg, alpha: 0.94 });
        this.styleBadgeBg.roundRect(-16, -16, 32, 32, 8).stroke({ width: sRank === "S" ? 2.2 : 1.6, color: pal.border });
        this.styleBadgeLetter.text = sRank;
        this.styleBadgeLetter.style.fill = pal.text;
      }
      this.styleBadgeGroup.visible = true;
      this.styleBadgeGroup.alpha = alpha;
      this.styleBadgeGroup.x = Math.max(316, this.hudCombo.x - drawComboW * 0.5 - 26);
      const sPulse = sRank === "S" ? 1 + 0.08 * Math.sin(this.tick * 0.3) : 1;
      this.styleBadgeGroup.scale.set((1 + this.comboPop * 0.22) * sPulse);

      const ratio = Math.max(0, Math.min(1, gameModel.comboTimer / Math.max(1, COMBO_WINDOW)));
      const barW = 144;
      const bx = this.hudCombo.x - barW / 2;
      const by = 52;
      const urgent = ratio < 0.3 && Math.sin(this.tick * 0.42) > 0;
      this.comboBar.visible = true;
      this.comboBar.alpha = alpha;
      this.comboBar.clear();
      this.comboBar.roundRect(bx, by, barW, 5.5, 3).fill({ color: 0x0a0612, alpha: 0.82 });
      this.comboBar.roundRect(bx, by, barW, 5.5, 3).stroke({ width: 1, color: 0x3b2859, alpha: 0.9 });
      if (ratio > 0) {
        const fw = (barW - 3) * ratio;
        this.comboBar.roundRect(bx + 1.5, by + 1.2, fw, 3.1, 1.5).fill(urgent ? 0xff6a5e : fill);
      }
    } else {
      this.hudCombo.visible = false;
      this.hudCombo.scale.set(1);
      this.styleBadgeGroup.visible = false;
      this.comboBar.visible = false;
      this.comboBar.clear();
      this.lastCombo = 0;
      this.comboPop = 0;
    }

    if (this.fsBtn && this.isFullscreenFn) {
      const fs = Boolean(this.isFullscreenFn());
      if (fs !== this.lastFsState) {
        this.lastFsState = fs;
        this.fsBtn.setFocused(fs);
      }
    }

    if (gameModel.mode === "banner") {
      this.banner.alpha = Math.min(1, gameModel.bannerTimer / 25);
      this.bannerSub.alpha = this.banner.alpha;
      this.banner.visible = true;
      this.bannerSub.visible = true;
    } else {
      this.banner.visible = false;
      this.bannerSub.visible = false;
    }
    if (this.hudObjective.visible) {
      this.hudObjective.alpha = 0.72 + Math.sin(this.tick * 0.18) * 0.28;
    }
    this.hudGo.visible = Boolean(gameModel.advancingZone);
    if (this.hudGo.visible) {
      this.hudGo.alpha = Math.sin(this.tick * 0.22) > -0.25 ? 1 : 0.28;
      this.hudGo.x = W - 28 + Math.sin(this.tick * 0.16) * 8;
    }
    if (this.barkTimer > 0) {
      this.barkTimer = Math.max(0, this.barkTimer - dt);
      const elapsed = this.barkMax - this.barkTimer;
      const enter = Math.min(1, elapsed / 12);
      const exit = Math.min(1, this.barkTimer / 22);
      this.barkGroup.visible = this.barkTimer > 0;
      this.barkGroup.alpha = Math.min(enter, exit);
      this.barkGroup.y = 114 - (1 - enter) * 14;
    } else if (this.barkGroup.visible) {
      this.barkGroup.visible = false;
    }

    if (this.trophyTimer > 0) {
      this.trophyTimer = Math.max(0, this.trophyTimer - dt);
      const elapsed = this.trophyMax - this.trophyTimer;
      const enter = Math.min(1, elapsed / 14);
      const exit = Math.min(1, this.trophyTimer / 24);
      this.trophyGroup.visible = this.trophyTimer > 0;
      this.trophyGroup.alpha = Math.min(enter, exit);
      this.trophyGroup.y = 12 - (1 - enter) * 28;
    } else if (this.trophyQueue.length > 0) {
      const next = this.trophyQueue.shift();
      this.startTrophyToast(next);
    } else if (this.trophyGroup.visible) {
      this.trophyGroup.visible = false;
    }

    const edgePulse = 0.65 + Math.sin(this.tick * 0.22) * 0.35;
    if (this.edgeLeft.visible) this.edgeLeft.alpha = edgePulse;
    if (this.edgeRight.visible) this.edgeRight.alpha = edgePulse;
  }

  setObjective(text) {
    this.hudObjective.text = text;
    this.hudObjective.visible = Boolean(text);
  }

  setEdgeIndicators(leftCount, rightCount) {
    this.edgeLeft.visible = leftCount > 0;
    if (leftCount > 0) this.edgeLeft.text = `◀ ${leftCount}`;
    this.edgeRight.visible = rightCount > 0;
    if (rightCount > 0) this.edgeRight.text = `${rightCount} ▶`;
  }

  setMuted(muted) {
    this.hudMuted.visible = muted;
  }

  setMusicMuted(muted) {
    this.hudMusicMuted.visible = muted;
  }

  /** Shows a non-blocking arcade portrait taunt banner beneath the Boss HP bar. */
  showBark(face, name, text, duration = 175) {
    const tex = textureManager.textures.portraits?.[face] ?? textureManager.textures.portraits?.davo;
    if (tex) this.barkPortrait.texture = tex;
    this.barkName.text = name || "";
    this.barkText.text = text || "";
    this.barkMax = Math.max(30, duration);
    this.barkTimer = this.barkMax;
    this.barkGroup.visible = true;
    this.barkGroup.alpha = 0;
  }

  hideBark() {
    this.barkTimer = 0;
    this.barkGroup.visible = false;
  }

  /** Queues a non-blocking gold Achievement / Trophy toast at top-center. */
  showTrophy(icon, title, desc = "", duration = 195) {
    const item = { icon: icon || "01", title: title || "", desc: desc || "", duration: Math.max(40, duration) };
    if (this.trophyTimer > 0) {
      this.trophyQueue.push(item);
    } else {
      this.startTrophyToast(item);
    }
  }

  startTrophyToast(item) {
    this.trophyIcon.text = item.icon;
    this.trophyHdr.text = t("trophyUnlocked");
    this.trophyTitle.text = item.title;
    this.trophyDesc.text = item.desc;
    this.trophyMax = item.duration;
    this.trophyTimer = item.duration;
    this.trophyGroup.visible = true;
    this.trophyGroup.alpha = 0;
    this.trophyGroup.y = -16;
  }

  hideTrophy() {
    this.trophyTimer = 0;
    this.trophyQueue = [];
    this.trophyGroup.visible = false;
  }

  showBannerText(title, subTitle, isBoss = false) {
    this.banner.text = title;
    this.banner.style.fill = isBoss ? 0xff6a5e : 0xffd98a;
    this.bannerSub.text = subTitle;
  }
}
