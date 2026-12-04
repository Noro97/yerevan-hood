import { Container, Graphics, Sprite, Text } from "pixi.js";
import { ARM_FONT, CHAR_SCALE, BASE_SPEED } from "../core/Constants.js";
import { ATTACKS, RECOIL, WEAPONS, HIT, SUPER } from "../data/combat.js";
import { ITEMS, handLength } from "../data/items.js";
import socketOverrides from "../data/tuning/sockets.js";
import { textureManager } from "../core/TextureManager.js";
import { buildLegacyRig, layoutLegacyRig, poseLegacyRig } from "./legacyRig.js";
import { ATTACK_FALLBACKS, resolveSheetClip, phaseFrameIndex, recoilFrameIndex, isClipWeaponBaked } from "./sheetClip.js";

function createSprite(tex) {
  return textureManager.createSprite(tex);
}

function firstClip(atlas, candidates, weaponKind = null) {
  return resolveSheetClip(atlas.clips, candidates, weaponKind);
}

export class FighterView extends Container {
  constructor(paletteKey, isPlayer = false, scale = 1, name = "") {
    super();
    this.paletteKey = paletteKey;
    this.isPlayer = isPlayer;
    this.baseScale = scale;
    this.scaleF = scale * CHAR_SCALE;
    this.currentWeaponKind = null;
    this.mode = "legacy"; // "sheet" | "legacy"
    this.atlas = null;
    this.activeClip = "idle";
    this.activeFrameIdx = 0;
    this.activeFrameMeta = null;

    this.shadow = createSprite(textureManager.textures.shadow);
    this.shadow.anchor.set(0.5, 0.5);
    this.shadow.scale.set(this.scaleF);
    this.addChild(this.shadow);

    this.body = new Container();
    this.body.scale.set(this.scaleF);
    this.addChild(this.body);

    // Single sprite for atlas mode + shared weapon sprite
    this.sprite = new Sprite();
    this.weaponSprite = new Sprite();
    this.weaponSprite.visible = false;
    this.weaponItem = null;
    this.tintables = [];
    this.legacyParts = null;

    this.initVisualMode(paletteKey);

    this.hpBar = null;
    if (!isPlayer) {
      this.hpBar = new Container();
      const bg = new Graphics();
      bg.roundRect(-19, 0, 38, 5, 2).fill({ color: 0x000000, alpha: 0.55 });
      this.hpFg = new Graphics();
      this.hpBar.addChild(bg, this.hpFg);
      this.hpBar.y = -148 * this.scaleF;
      this.hpBar.visible = false;
      this.addChild(this.hpBar);

      if (name) {
        const tag = new Text({
          text: name,
          style: {
            fontFamily: ARM_FONT,
            fontSize: 13,
            fill: 0xff6a5e,
            fontWeight: "900",
            stroke: { color: 0x120d1d, width: 2 },
            letterSpacing: 1,
          },
        });
        tag.anchor.set(0.5, 1);
        tag.y = -158 * this.scaleF;
        this.addChild(tag);
      }

      // Pre-allocated telegraph warning mark (positioned above both HP bar and boss name tag)
      this.telegraphMark = new Text({
        text: "!",
        style: {
          fontFamily: ARM_FONT,
          fontSize: 18,
          fill: 0xffe14a,
          fontWeight: "900",
          stroke: { color: 0x120d1d, width: 3 },
        },
      });
      this.telegraphMark.anchor.set(0.5, 1);
      this.telegraphMark.y = -178 * this.scaleF;
      this.telegraphMark.visible = false;
      this.addChild(this.telegraphMark);
    }
  }

  /** Selects sprite-sheet atlas mode when available, else falls back cleanly to legacy 4-part rig. */
  initVisualMode(paletteKey) {
    this.body.removeChildren();
    this.body.pivot.set(0, 0);
    this.body.rotation = 0;

    const atlas = textureManager.textures.sprites?.[paletteKey] ?? null;
    if (atlas) {
      this.mode = "sheet";
      this.atlas = atlas;
      this.sprite.visible = true;
      this.body.addChild(this.sprite, this.weaponSprite);
      this.tintables = [this.sprite];
      this.applySheetFrame("idle", 0);
    } else {
      this.mode = "legacy";
      this.atlas = null;
      const charTex = textureManager.textures.characters[paletteKey] || textureManager.textures.characters.thug1;
      if (!this.legacyParts) buildLegacyRig(this, charTex);
      else {
        this.body.addChild(...this.legacyParts);
        layoutLegacyRig(this, charTex);
      }
      this.body.addChild(this.weaponSprite);
      this.tintables = this.legacyParts;
    }
    if (this.heldWeapon) this.setWeaponGraphic(this.heldWeapon);
  }

  /** Weapon sprite from the item size table: gripped at ITEMS[kind].grip, sized by handLength(). */
  setWeaponGraphic(weapon) {
    this.heldWeapon = weapon;
    const tex = weapon?.kind && textureManager.textures.weapons[weapon.kind];
    const item = weapon?.kind && ITEMS[weapon.kind];
    if (!tex || !item) {
      this.weaponSprite.visible = false;
      this.weaponItem = null;
      return;
    }
    this.weaponSprite.texture = tex;
    this.weaponSprite.anchor.set(item.grip[0] / tex.width, item.grip[1] / tex.height);
    this.weaponBaseScale = handLength(weapon.kind) / tex.content.length;
    this.weaponItem = item;
    this.weaponSprite.visible = true;
    this.applyWeaponScale(weapon.scale ?? this.weaponScale ?? 1);
  }

  applyWeaponScale(mul) {
    this.weaponSprite.scale.set(this.weaponBaseScale * mul);
  }

  setWeaponScale(scale) {
    this.weaponScale = scale;
    if (this.weaponItem) this.applyWeaponScale(scale);
  }

  /** Re-reads the size table (studio item lab edits it live). */
  refreshWeapon() {
    if (this.heldWeapon) this.setWeaponGraphic(this.heldWeapon);
  }

  /** True when a held weapon is visibly rendered (either overlay sprite or baked into the active clip). */
  hasVisibleWeapon() {
    if (!this.heldWeapon) return false;
    if (this.weaponSprite.visible) return true;
    return this.mode === "sheet" && isClipWeaponBaked(this.atlas?.clips, this.activeClip);
  }

  /** Mode-agnostic pivot points in actors-layer space for Studio's Rig pivots overlay. */
  getPivotPoints(targetLayer) {
    if (this.mode === "sheet") {
      const pts = [targetLayer.toLocal(this.sprite.getGlobalPosition())];
      const hand = this.resolveHandSocket(this.activeClip, this.activeFrameIdx, this.activeFrameMeta);
      if (hand) {
        pts.push(targetLayer.toLocal(this.body.toGlobal({ x: hand[0], y: hand[1] })));
      }
      const tip = this.activeFrameMeta?.tip ?? this.activeFrameMeta?.muzzle;
      if (tip) {
        pts.push(targetLayer.toLocal(this.body.toGlobal({ x: tip[0], y: tip[1] })));
      }
      return pts;
    }
    return [this.head, this.torso, this.frontArm, this.backArm, this.frontLeg, this.backLeg]
      .filter(Boolean)
      .map((part) => targetLayer.toLocal(part.getGlobalPosition()));
  }

  /** Mode-agnostic leading punch reach X in world coordinates (used by melee.punch-reach). */
  getPunchTipWorldX(world, facing = 1) {
    const obj = this.mode === "sheet" ? this.sprite : this.frontArm;
    const b = obj.getBounds();
    const edge = facing >= 0 ? { x: b.maxX, y: (b.minY + b.maxY) / 2 } : { x: b.minX, y: (b.minY + b.maxY) / 2 };
    return world.toLocal(edge).x;
  }

  redrawEnemyHp(hp, maxHp) {
    if (!this.hpFg || (hp === this.drawnHp && maxHp === this.drawnMaxHp)) return;
    this.drawnHp = hp;
    this.drawnMaxHp = maxHp;
    const r = Math.max(hp, 0) / maxHp;
    this.hpFg.clear();
    if (r > 0) {
      this.hpFg.roundRect(-18, 1, 36 * r, 3, 1.5).fill(r > 0.5 ? 0x7ec850 : 0xe65040);
    }
  }

  setPalette(paletteKey) {
    const hasSheet = Boolean(textureManager.textures.sprites?.[paletteKey]);
    const hasLegacy = Boolean(textureManager.textures.characters?.[paletteKey]);
    if (!hasSheet && !hasLegacy) return;
    this.paletteKey = paletteKey;
    this.initVisualMode(paletteKey);
  }

  setScaleMultiplier(mult) {
    this.scaleF = (this.baseScale || 1) * CHAR_SCALE * mult;
    this.body.scale.set(this.scaleF);
    this.shadow.scale.set(this.scaleF);
    this.refreshWeapon();
  }

  applySheetFrame(clipName, frameIdx) {
    const clip = this.atlas.clips[clipName] ?? Object.values(this.atlas.clips)[0];
    const idx = Math.max(0, Math.min(clip.frames.length - 1, frameIdx));
    const entry = clip.frames[idx];
    this.activeClip = clipName;
    this.activeFrameIdx = idx;
    this.activeFrameMeta = entry;
    this.sprite.texture = entry.texture;
    this.sprite.anchor.set(entry.ax, entry.ay);
    this.sprite.position.set(0, 0);
  }

  resolveHandSocket(clipName, frameIdx, frameMeta) {
    const override = socketOverrides[this.paletteKey]?.[clipName]?.[String(frameIdx)];
    return override ?? frameMeta?.hand ?? null;
  }

  placeSheetWeapon(model) {
    if (!this.weaponItem || !this.heldWeapon) {
      this.weaponSprite.visible = false;
      return;
    }
    const isBaked = isClipWeaponBaked(this.atlas?.clips, this.activeClip);
    const hand = this.resolveHandSocket(this.activeClip, this.activeFrameIdx, this.activeFrameMeta);
    if (!hand || model.state === "roll" || model.state === "dead") {
      this.weaponSprite.visible = false;
      return;
    }
    // Keep weaponSprite transform updated even when hidden on baked weapon frames so Studio
    // reach/aim telemetry stays accurate without double-drawing an overlay weapon.
    this.weaponSprite.visible = !isBaked;
    const wKind = model.weapon?.kind;
    const isShield = Boolean(model.weapon?.def?.shield);
    const isGunAim = (model.state === "recoil" && model.recoilKind === "shoot")
      || (model.state === "telegraph" && (model.telegraphKind === "shoot" || model.telegraphKind === "burst"));
    const isMeleeSwing = model.state === "attack" && (model.attackKind === "punch" || model.attackKind === "hook") && model.weapon?.def?.melee;

    if (isShield && !isMeleeSwing) {
      // Raise trash-can lid squarely in front of Davo's torso; brace slightly forward on block impact
      const brace = model.blockFlash > 0 ? 5 : 0;
      this.weaponSprite.position.set(hand[0] + 6 + brace, hand[1] - 18);
      this.weaponSprite.rotation = model.blockFlash > 0 ? -0.06 : -0.18;
    } else if (isGunAim) {
      // Weapon PNGs point along local +y, so -PI/2 levels the barrel straight along +x
      this.weaponSprite.position.set(hand[0], hand[1]);
      this.weaponSprite.rotation = -Math.PI / 2;
    } else if (isMeleeSwing) {
      const a = ATTACKS[model.attackKind];
      const inActive = a && model.attackTimer >= a.from && model.attackTimer <= a.to;
      if (inActive) {
        const def = WEAPONS[wKind];
        const tex = this.weaponSprite.texture;
        const nominalTargetReach = 16 * CHAR_SCALE * HIT.reachAhead;
        const reach = def.range + nominalTargetReach / this.scaleF;
        const tipLength = (tex.content.bottom - this.weaponItem.grip[1]) * this.weaponSprite.scale.y;
        // Choke the grip slightly back along the outstretched arm on long weapons so the swing levels horizontally while the tip matches combat reach
        const gripX = Math.max(16, Math.min(hand[0], reach - tipLength * 0.995));
        this.weaponSprite.position.set(gripX, hand[1]);
        const forward = tipLength > 0 ? Math.max(0, Math.min(1, (reach - gripX) / tipLength)) : 1;
        this.weaponSprite.rotation = -Math.asin(forward);
      } else {
        // Windup / follow-through: cocked back upward ready to swing
        this.weaponSprite.position.set(hand[0], hand[1]);
        this.weaponSprite.rotation = -2.5;
      }
    } else if (wKind === "stick" || wKind === "bottle") {
      // Carry bat/bottle angled back over guard shoulder to blend cleanly with baked idle until full walk/run/jump sheets arrive
      this.weaponSprite.position.set(hand[0] - 2, hand[1] - 4);
      this.weaponSprite.rotation = wKind === "stick" ? -2.68 : -2.52;
    } else {
      // Pistol at low-ready carry angle (pointing forward & slightly down)
      this.weaponSprite.position.set(hand[0] + 2, hand[1] + 2);
      this.weaponSprite.rotation = (hand[2] ?? -0.15) + (this.weaponItem.carry ?? 0);
    }
  }

  poseSheet(model) {
    const atlas = this.atlas;
    const wKind = model.weapon?.kind ?? null;
    let clipName = firstClip(atlas, ["idle"], wKind);
    let frameIdx = 0;
    let rot = 0;
    let pivotY = 0;

    if (model.superSpin > 0) {
      const spinDur = SUPER.spin > 0 ? SUPER.spin : 20;
      const p = 1 - model.superSpin / spinDur;
      clipName = firstClip(atlas, ["kick", "hook", "punch", "idle"]);
      const clip = atlas.clips[clipName];
      frameIdx = clip.phases?.active?.[0] ?? Math.floor(clip.frames.length / 2);
      // Alternating facing flip gives a crisp classic arcade hurricane-kick spin
      this.body.scale.x = (Math.floor(p * 8) % 2 === 0 ? 1 : -1) * model.facing * this.scaleF;
      this.body.y -= 4;
    } else {
      switch (model.state) {
        case "dead": {
          clipName = firstClip(atlas, ["down", "kdAir", "hurt", "idle"]);
          frameIdx = atlas.clips[clipName].frames.length - 1;
          if (model.deadTimer > 45) {
            this.alpha = Math.max(0, 1 - (model.deadTimer - 45) / 35);
          }
          break;
        }
        case "down": {
          clipName = model.z > 6 ? firstClip(atlas, ["kdAir", "down", "hurt", "idle"]) : firstClip(atlas, ["down", "kdAir", "hurt", "idle"]);
          frameIdx = atlas.clips[clipName].frames.length - 1;
          break;
        }
        case "rise": {
          clipName = firstClip(atlas, ["rise", "down", "idle"], wKind);
          const n = atlas.clips[clipName].frames.length;
          frameIdx = Math.min(n - 1, Math.floor((model.riseTimer / 18) * n));
          break;
        }
        case "hurt":
        case "grabbed": {
          clipName = firstClip(atlas, ["hurt", "idle"], wKind);
          frameIdx = 0;
          break;
        }
        case "roll": {
          clipName = firstClip(atlas, ["roll", "jump", "idle"]);
          const p = 1 - Math.max(0, model.rollTimer) / 14;
          pivotY = -58;
          rot = p * Math.PI * 2 * model.facing;
          this.body.y += -8 - Math.sin(p * Math.PI) * 10;
          break;
        }
        case "grab": {
          if (model.grabKneeTimer > 0) {
            clipName = firstClip(atlas, ["knee", "grab", "kick", "idle"]);
            frameIdx = clipName === "grab" ? Math.min(1, atlas.clips.grab.frames.length - 1) : 0;
          } else {
            clipName = firstClip(atlas, ["grab", "idle"]);
            frameIdx = 0;
          }
          break;
        }
        case "telegraph": {
          if (model.telegraphKind === "shoot" || model.telegraphKind === "burst") {
            clipName = firstClip(atlas, ["shoot", "punch", "idle"], wKind);
            const c = atlas.clips[clipName];
            frameIdx = c.phases?.startup?.[0] ?? 0;
          } else {
            const cands = ATTACK_FALLBACKS[model.telegraphKind] ?? ["punch", "idle"];
            clipName = firstClip(atlas, cands, wKind);
            frameIdx = 0;
          }
          break;
        }
        case "attack": {
          const cands = ATTACK_FALLBACKS[model.attackKind] ?? [model.attackKind, "punch", "idle"];
          clipName = firstClip(atlas, cands, wKind);
          frameIdx = phaseFrameIndex(atlas.clips[clipName], model.attackTimer, ATTACKS[model.attackKind]);
          break;
        }
        case "recoil": {
          if (model.recoilKind === "shoot") {
            clipName = firstClip(atlas, ["shoot", "punch", "idle"], wKind);
            frameIdx = recoilFrameIndex(atlas.clips[clipName], model.recoilTimer, RECOIL.shoot);
          } else {
            clipName = firstClip(atlas, ["throw", "hook", "punch", "idle"]);
            frameIdx = recoilFrameIndex(atlas.clips[clipName], model.recoilTimer, RECOIL.throw);
          }
          break;
        }
        case "idle":
        case "walk":
        case "run": {
          if (model.z > 0) {
            clipName = model.airKick
              ? firstClip(atlas, ["airKick", "kick", "jump", "idle"], wKind)
              : firstClip(atlas, ["jump", "idle"], wKind);
            frameIdx = 0;
          } else if (model.grabThrowTimer > 0) {
            clipName = firstClip(atlas, ["grabThrow", "grab", "hook", "idle"]);
            frameIdx = atlas.clips[clipName].frames.length - 1;
          } else if (model.blockFlash > 0 && (model.weapon?.def?.shield || model.archetype === "shielder")) {
            clipName = firstClip(atlas, ["block", "idle"], wKind);
            frameIdx = 0;
          } else if (model.state === "run") {
            clipName = firstClip(atlas, ["run", "walk", "idle"], wKind);
            const clip = atlas.clips[clipName];
            const fps = clip.fps ?? 12;
            frameIdx = Math.floor((model.t * fps) / 60) % clip.frames.length;
          } else if (model.vx !== 0 || model.vy !== 0) {
            clipName = firstClip(atlas, ["walk", "idle"], wKind);
            const clip = atlas.clips[clipName];
            const fps = clip.fps ?? 10;
            frameIdx = Math.floor((model.t * fps) / 60) % clip.frames.length;
          } else {
            clipName = firstClip(atlas, ["idle"], wKind);
            const clip = atlas.clips[clipName];
            const fps = clip.fps ?? 6;
            frameIdx = Math.floor((model.t * fps) / 60) % clip.frames.length;
          }
          break;
        }
      }
    }

    this.body.pivot.set(0, pivotY);
    this.body.rotation = rot;
    this.body.y += pivotY * this.body.scale.y;
    this.applySheetFrame(clipName, frameIdx);
    this.placeSheetWeapon(model);
  }

  /** Purely visual horizontal shudder during active hitstop frames (never mutates model). */
  applyHitstopShake(remaining, model) {
    if (!model || (model.flash <= 0 && model.blockFlash <= 0)) {
      this.body.x = 0;
      return;
    }
    const amp = model.blockFlash > 0 ? 2.4 : 3.6;
    this.body.x = Math.sin(remaining * 2.6) * amp;
  }

  updateView(dt, model) {
    this.x = model.x;
    this.y = model.y;
    this.zIndex = model.y;

    this.body.x = 0;
    this.body.scale.x = model.facing * this.scaleF;
    this.body.scale.y = this.scaleF;
    this.body.y = -model.z;

    const sh = Math.max(0.45, 1 - model.z / 140);
    this.shadow.scale.set(sh * this.scaleF);
    this.shadow.alpha = 0.35 * sh + 0.1;

    // Tint pipeline: impact flash > enrage pulse > buffs > lamp glow
    let baseTint = model.isPlayer
      ? (model.power > (model.basePower ?? 1) ? 0xffc36b : (model.speed > (model.baseSpeed ?? BASE_SPEED) ? 0xc8e8ff : 0xffffff))
      : 0xffffff;
    if (model.enraged) {
      baseTint = Math.sin(model.t * 0.2) > 0 ? 0xff9a8a : 0xffd0c0;
    } else if (model.lampGlow > 0) {
      const k = Math.min(1, model.lampGlow) * 0.45;
      const r = 0xff, gr = Math.round(0xff - 0x26 * k), b = Math.round(0xff - 0x60 * k);
      baseTint = (r << 16) | (gr << 8) | b;
    }
    const parryTint = model.isParrying?.() ? 0xa8f4ff : null;
    const telegraphTint = model.state === "telegraph"
      ? (Math.sin(model.t * 0.7) > 0 ? 0xffe14a : 0xff9a6a)
      : null;
    const tint = model.blockFlash > 0 ? 0x9fc0e0 : model.flash > 6 ? 0xffffff : model.flash > 0 ? 0xff5b5b : (parryTint ?? telegraphTint ?? baseTint);
    for (const sprite of this.tintables) {
      sprite.tint = tint;
    }

    if (this.telegraphMark) {
      const showMark = model.state === "telegraph";
      this.telegraphMark.visible = showMark;
      if (showMark) {
        this.telegraphMark.scale.set(1 + Math.sin(model.t * 0.7) * 0.16);
      }
    }

    if (model.justLanded > 0) {
      const sq = model.justLanded / 9;
      this.body.scale.y = this.scaleF * (1 - 0.16 * sq);
      this.body.scale.x = model.facing * this.scaleF * (1 + 0.12 * sq);
    }

    this.body.alpha = model.invul > 0 && Math.floor(model.t / 3) % 2 === 0 ? 0.5 : 1;
    if (model.state !== "dead") this.alpha = 1;

    const weaponKind = model.weapon ? model.weapon.kind : null;
    if (this.currentWeaponKind !== weaponKind) {
      this.currentWeaponKind = weaponKind;
      this.setWeaponGraphic(model.weapon);
    }

    if (this.hpBar) {
      const showBar = !model.boss && model.vulnerable && model.hp < model.maxHp;
      this.hpBar.visible = showBar;
      if (showBar) {
        this.redrawEnemyHp(model.hp, model.maxHp);
      }
    }

    if (this.mode === "sheet") this.poseSheet(model);
    else poseLegacyRig(this, model);
  }
}
