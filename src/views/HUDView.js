import { Container, Graphics, Sprite, Text } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";

function makeText(text, size, fill, weight = "700", letterSpacing = 1) {
  return new Text({
    text,
    style: {
      fontFamily: ARM_FONT,
      fontSize: size,
      fill,
      fontWeight: weight,
      stroke: { color: 0x120d1d, width: Math.max(2, size / 8) },
      letterSpacing,
    },
  });
}

export class HUDView extends Container {
  constructor() {
    super();

    this.hudName = makeText("ԴԱՎՈ · DAVO", 15, 0xffd98a);
    this.hudName.position.set(18, 12);

    this.hudBarBg = new Graphics();
    this.hudBarBg.roundRect(18, 36, 204, 16, 6).fill({ color: 0x000000, alpha: 0.6 });
    this.hudBarBg.roundRect(18, 36, 204, 16, 6).stroke({ width: 2, color: 0xffd98a });

    this.hudBarFg = new Graphics();

    this.hudWeaponIcon = new Sprite();
    this.hudWeaponIcon.anchor.set(0.5);
    this.hudWeaponIcon.position.set(28, 66);
    this.hudWeaponIcon.visible = false;
    this.hudWeaponKind = null;

    this.hudWeapon = makeText("", 13, 0xe8cf9e);
    this.hudWeapon.position.set(18, 58);

    this.superBg = new Graphics();
    this.superBg.roundRect(18, 80, 124, 9, 4).fill({ color: 0x000000, alpha: 0.6 });
    this.superBg.roundRect(18, 80, 124, 9, 4).stroke({ width: 1.5, color: 0xffe14a });
    this.superFg = new Graphics();
    this.superLabel = makeText("ԿԱՅԾԱԿ · U", 10, 0xffe14a);
    this.superLabel.position.set(148, 78);

    this.hudBuffs = makeText("", 13, 0x9fd8ff);
    this.hudBuffs.position.set(18, 94);

    this.hudScore = makeText("0", 22, 0xffffff);
    this.hudScore.anchor.set(1, 0);
    this.hudScore.position.set(W - 18, 12);

    this.hudWave = makeText("", 14, 0xc9a0ff);
    this.hudWave.anchor.set(1, 0);
    this.hudWave.position.set(W - 18, 40);

    this.hudMuted = makeText("ՁԱՅՆԸ ԱՆՋԱՏՎԱԾ · M", 11, 0xbbaecc, "400");
    this.hudMuted.anchor.set(1, 0);
    this.hudMuted.position.set(W - 18, 60);
    this.hudMuted.visible = false;

    this.hudMusicMuted = makeText("ԵՐԱԺՇՏ. ԱՆՋԱՏՎԱԾ · B", 10, 0x9b8eb0, "400");
    this.hudMusicMuted.anchor.set(1, 0);
    this.hudMusicMuted.position.set(W - 18, 76);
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
    this.hudObjective.position.set(W / 2, 118);
    this.hudObjective.visible = false;

    this.hudGo = makeText("ԱՌԱՋ · GO →", 26, 0xffe14a, "900");
    this.hudGo.anchor.set(1, 0.5);
    this.hudGo.position.set(W - 28, 170);
    this.hudGo.visible = false;

    this.hudGrab = makeText("J՝ ծունկ · K/←J՝ նետիր · SPACE՝ թռիր", 12.5, 0xffe14a, "700", 0.6);
    this.hudGrab.anchor.set(0.5, 1);
    this.hudGrab.position.set(W / 2, H - 28);
    this.hudGrab.visible = false;

    this.hudHint = makeText(
      "WASD/←→↑↓ (2× վազք) · J/Z հարված · K/X ոտք · SPACE թռիչք · E նետիր · L/Shift գլորվիր · U ԿԱՅԾԱԿ · Esc դադար · M ձայն · B երաժ.",
      10,
      0xbbaecc,
      "400",
      0.35,
    );
    this.hudHint.anchor.set(0.5, 1);
    this.hudHint.position.set(W / 2, H - 8);

    this.bossName = makeText("", 13, 0xff6a5e, "900");
    this.bossName.anchor.set(0.5);
    this.bossName.position.set(W / 2, 90);
    this.bossName.visible = false;
    this.bossBarBg = new Graphics();
    this.bossBarBg.roundRect(W / 2 - 160, 102, 320, 10, 4).fill({ color: 0x000000, alpha: 0.6 });
    this.bossBarBg.roundRect(W / 2 - 160, 102, 320, 10, 4).stroke({ width: 1.5, color: 0xff6a5e });
    this.bossBarBg.visible = false;
    this.bossBarFg = new Graphics();

    // Ghost bar states: trail behind real HP to visualize burst damage
    this.ghost = 1;
    this.bossGhost = 1;
    this.lastBossId = null;
    this.tick = 0;

    this.banner = makeText("", 44, 0xffd98a, "900");
    this.banner.anchor.set(0.5);
    this.banner.position.set(W / 2, H / 2 - 70);
    this.banner.visible = false;

    this.bannerSub = makeText("", 20, 0xc9a0ff);
    this.bannerSub.anchor.set(0.5);
    this.bannerSub.position.set(W / 2, H / 2 - 28);
    this.bannerSub.visible = false;

    this.addChild(
      this.hudName,
      this.hudBarBg,
      this.hudBarFg,
      this.hudWeaponIcon,
      this.hudWeapon,
      this.superBg,
      this.superFg,
      this.superLabel,
      this.hudBuffs,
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
  }

  updateView(gameModel, playerModel, bossModel = null, dt = 1) {
    this.tick += dt;

    const hpRatio = playerModel ? Math.max(0, playerModel.hp) / playerModel.maxHp : 0;
    // heals snap up fast, damage drains away slowly; exponential easing stays bounded for any dt
    const rate = hpRatio > this.ghost ? 0.5 : 0.045;
    this.ghost += (hpRatio - this.ghost) * (1 - Math.pow(1 - rate, dt));
    this.hudBarFg.clear();
    if (this.ghost > hpRatio + 0.002) {
      this.hudBarFg.roundRect(21, 39, 198 * this.ghost, 10, 4).fill({ color: 0xfff0c0, alpha: 0.5 });
    }
    if (hpRatio > 0) {
      // low-HP heartbeat pulse
      let fill = hpRatio > 0.35 ? 0x7ec850 : 0xe65040;
      if (hpRatio <= 0.3 && Math.sin(this.tick * 0.25) > 0.2) fill = 0xff8a6a;
      this.hudBarFg.roundRect(21, 39, 198 * hpRatio, 10, 4).fill(fill);
    }

    if (bossModel) {
      this.bossName.text = bossModel.bossName || "BOSS";
      this.bossName.visible = true;
      this.bossBarBg.visible = true;
      this.bossBarFg.clear();
      const br = Math.max(0, bossModel.hp) / bossModel.maxHp;
      if (bossModel.id !== this.lastBossId) {
        this.lastBossId = bossModel.id;
        this.bossGhost = br;
      } else {
        const bRate = br > this.bossGhost ? 0.5 : 0.045;
        this.bossGhost += (br - this.bossGhost) * (1 - Math.pow(1 - bRate, dt));
      }
      if (this.bossGhost > br + 0.002) {
        this.bossBarFg.roundRect(W / 2 - 158, 104, 316 * this.bossGhost, 6, 3).fill({ color: 0xfff0c0, alpha: 0.55 });
      }
      if (br > 0) {
        const fill = bossModel.enraged && Math.sin(this.tick * 0.28) > 0.1 ? 0xff9a6a : 0xff6a5e;
        this.bossBarFg.roundRect(W / 2 - 158, 104, 316 * br, 6, 3).fill(fill);
      }
    } else {
      this.bossName.visible = false;
      this.bossBarBg.visible = false;
      this.bossBarFg.clear();
      this.lastBossId = null;
      this.bossGhost = 1;
    }

    this.hudScore.text = String(gameModel.score);
    this.hudWave.text = gameModel.wave > 0 ? `ԱԼԻՔ ${gameModel.wave}` : "";

    const w = playerModel?.weapon;
    const wKind = w?.kind ?? null;
    if (wKind !== this.hudWeaponKind) {
      this.hudWeaponKind = wKind;
      const tex = wKind ? textureManager.textures.pickups?.[wKind] : null;
      if (tex) {
        this.hudWeaponIcon.texture = tex;
        this.hudWeaponIcon.scale.set(Math.min(24 / tex.width, 18 / tex.height));
        this.hudWeaponIcon.visible = true;
        this.hudWeapon.x = 44;
      } else {
        this.hudWeaponIcon.visible = false;
        this.hudWeapon.x = 18;
      }
    }
    this.hudWeapon.text = !w ? ""
      : w.def.melee ? `${w.def.label} ×${w.uses} · E՝ նետիր`
        : `${w.def.label} ×${w.ammo} · J՝ կրակիր · E՝ նետիր`;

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
      this.superFg.roundRect(20, 82, 120 * (sup / 100), 5, 2).fill(flash ? 0xfff7c0 : 0xffe14a);
    }
    this.superLabel.alpha = sup >= 100 ? 0.7 + Math.sin(this.tick * 0.3) * 0.3 : 0.45;

    const parts = [];
    if (gameModel.buffs.speed > 0) {
      parts.push(`ԹԱՆ · SPEED ${Math.ceil(gameModel.buffs.speed / 60)}s`);
    }
    if (gameModel.buffs.rage > 0) {
      parts.push(`ԿՈՆՅԱԿ · RAGE ${Math.ceil(gameModel.buffs.rage / 60)}s`);
    }
    this.hudBuffs.text = parts.join("  ·  ");

    if (gameModel.comboTimer > 0 && gameModel.combo >= 2) {
      this.hudCombo.text = `x${gameModel.combo} COMBO!`;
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
