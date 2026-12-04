import { Container, Graphics, Sprite, Text } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { STYLE } from "../data/combat.js";
import { formatSpeedrunTime } from "../models/GameModel.js";
import { t, weaponLabel, bossLabel, difficultyName } from "../core/i18n.js";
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

export class HUDView extends Container {
  constructor({ onPause = null, showPauseButton = false } = {}) {
    super();

    // Top-left sleek Kond glass player card
    this.playerCard = new Graphics();
    this.playerCard.roundRect(12, 10, 286, 92, 12).fill({ color: 0x130c21, alpha: 0.76 });
    this.playerCard.roundRect(12, 10, 286, 92, 12).stroke({ width: 1.5, color: 0x6b5292, alpha: 0.9 });
    this.playerCard.roundRect(22, 11, 266, 2, 1).fill({ color: 0xffd98a, alpha: 0.7 });

    // Davo framed portrait inside player card
    this.portraitFrame = new Graphics();
    this.portraitFrame.roundRect(20, 19, 46, 46, 9).fill({ color: 0x201534 });
    this.portraitFrame.roundRect(20, 19, 46, 46, 9).stroke({ width: 2, color: 0xffd98a });
    this.portraitSprite = new Sprite(textureManager.textures.portraits?.davo);
    this.portraitSprite.anchor.set(0, 0);
    this.portraitSprite.position.set(23, 22);
    this.portraitSprite.width = 40;
    this.portraitSprite.height = 40;

    this.hudName = makeText(t("playerName"), 15, 0xffd98a, "900", 1.2);
    this.hudName.position.set(74, 15);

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

    this.hudBuffs = makeText("", 12.5, 0x9fd8ff, "800", 0.5);
    this.hudBuffs.position.set(16, 108);

    // Top-right sleek score & wave card + optional clickable pause button
    const scoreCardX = showPauseButton ? W - 222 : W - 180;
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

    this.hudCombo = makeText("", 26, 0xffb347, "900");
    this.hudCombo.anchor.set(0.5);
    this.hudCombo.position.set(W / 2, 70);
    this.hudCombo.visible = false;

    this.hudObjective = makeText("", 16, 0xffe14a, "900");
    this.hudObjective.anchor.set(0.5);
    this.hudObjective.position.set(W / 2, 124);
    this.hudObjective.visible = false;

    this.hudGo = makeText(t("goPrompt"), 28, 0xffe14a, "900", 1.5);
    this.hudGo.anchor.set(1, 0.5);
    this.hudGo.position.set(W - 28, 170);
    this.hudGo.visible = false;

    this.hudGrab = makeText(t("grabPrompt"), 12.5, 0xffe14a, "800", 0.5);
    this.hudGrab.anchor.set(0.5, 1);
    this.hudGrab.position.set(W / 2, H - 28);
    this.hudGrab.visible = false;

    this.hudHint = makeText(t("controlsHint"), 9.8, 0xbbaecc, "500", 0.25);
    this.hudHint.anchor.set(0.5, 1);
    this.hudHint.position.set(W / 2, H - 7);

    this.bossName = makeText("", 13.5, 0xff7a6a, "900", 1.2);
    this.bossName.anchor.set(0.5);
    this.bossName.position.set(W / 2, 90);
    this.bossName.visible = false;
    this.bossBarBg = new Graphics();
    this.bossBarBg.roundRect(W / 2 - 160, 102, 320, 11, 5).fill({ color: 0x0a0612, alpha: 0.78 });
    this.bossBarBg.roundRect(W / 2 - 160, 102, 320, 11, 5).stroke({ width: 1.5, color: 0xff6a5e });
    this.bossBarBg.visible = false;
    this.bossBarFg = new Graphics();

    // Ghost bar states: trail behind real HP to visualize burst damage
    this.ghost = 1;
    this.bossGhost = 1;
    this.bossIntro = 1;
    this.lastBossId = null;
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
      this.portraitFrame,
      this.portraitSprite,
      this.hudName,
      this.hudBarBg,
      this.hudBarFg,
      this.superBg,
      this.superFg,
      this.superLabel,
      this.hudWeaponIcon,
      this.hudWeapon,
      this.hudBuffs,
      this.scoreCard,
      this.hudScore,
      this.hudWave,
      this.hudMuted,
      this.hudMusicMuted,
      this.edgeLeft,
      this.edgeRight,
      this.hudCombo,
      this.hudObjective,
      this.hudGo,
      this.hudGrab,
      this.hudHint,
      this.banner,
      this.bannerSub,
      this.bossName,
      this.bossBarBg,
      this.bossBarFg,
    );
    if (this.pauseBtn) this.addChild(this.pauseBtn);
  }

  /** Re-applies all static labels when the active UI language changes live. */
  refreshLanguage() {
    this.hudName.text = t("playerName");
    this.superLabel.text = t("superLabel");
    this.hudMuted.text = t("mutedBadge");
    this.hudMusicMuted.text = t("musicMutedBadge");
    this.hudGo.text = t("goPrompt");
    this.hudGrab.text = t("grabPrompt");
    this.hudHint.text = t("controlsHint");
  }

  updateView(gameModel, playerModel, bossModel = null, dt = 1) {
    this.tick += dt;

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
        this.bossBarFg.roundRect(W / 2 - 158, 104, 316 * this.bossGhost, 7, 3).fill({ color: 0xfff0c0, alpha: 0.55 });
      }
      if (shownBr > 0) {
        const bw = 316 * shownBr;
        const fill = bossModel.enraged && Math.sin(this.tick * 0.28) > 0.1 ? 0xff9a6a : 0xff6a5e;
        this.bossBarFg.roundRect(W / 2 - 158, 104, bw, 7, 3).fill(fill);
        if (this.bossIntro < 1) {
          this.bossBarFg.roundRect(W / 2 - 158 + Math.max(0, bw - 14), 104, Math.min(14, bw), 7, 3).fill({ color: 0xffe89c, alpha: 0.9 });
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

    const diffBadge = gameModel.difficulty && gameModel.difficulty !== "normal"
      ? ` · ${difficultyName(gameModel.difficulty)}`
      : "";
    if (gameModel.bossRush) {
      this.hudScore.text = formatSpeedrunTime(gameModel.stats?.elapsedFrames ?? 0);
      this.hudScore.style.fill = 0xffe14a;
      const roundText = t("bossRushRound", { n: Math.max(1, gameModel.bossRushRound || 1) });
      this.hudWave.text = `⚡ ${roundText}${diffBadge}`;
    } else {
      this.hudScore.text = String(gameModel.score);
      this.hudScore.style.fill = 0xffffff;
      const waveText = gameModel.wave > 0 ? t("waveShort", { n: gameModel.wave }) : "";
      this.hudWave.text = `${waveText}${diffBadge}`;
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
    const sup = Math.max(0, Math.min(100, gameModel.super || 0));
    if (sup > 0) {
      const full = sup >= 100;
      const flash = full && Math.sin(this.tick * 0.3) > 0;
      this.superFg.roundRect(76, 62, 114 * (sup / 100), 5, 2).fill(flash ? 0xfff7c0 : 0xffe14a);
    }
    this.superLabel.alpha = sup >= 100 ? 0.72 + Math.sin(this.tick * 0.3) * 0.28 : 0.5;

    const parts = [];
    if (gameModel.buffs.speed > 0) {
      parts.push(t("buffSpeed", { s: Math.ceil(gameModel.buffs.speed / 60) }));
    }
    if (gameModel.buffs.rage > 0) {
      parts.push(t("buffRage", { s: Math.ceil(gameModel.buffs.rage / 60) }));
    }
    this.hudBuffs.text = parts.join("  ·  ");

    if (gameModel.comboTimer > 0 && gameModel.combo >= 2) {
      const c = gameModel.combo;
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
      this.hudCombo.alpha = Math.min(1, gameModel.comboTimer / 30);
      this.hudCombo.visible = true;
    } else {
      this.hudCombo.visible = false;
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

  showBannerText(title, subTitle, isBoss = false) {
    this.banner.text = title;
    this.banner.style.fill = isBoss ? 0xff6a5e : 0xffd98a;
    this.bannerSub.text = subTitle;
  }
}
