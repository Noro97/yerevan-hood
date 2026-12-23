import {
  ATTACKS, WEAPONS, STOMP, HOMERUN, GRAB, COMBAT_DEPTH_BAND, PROJECTILE_DEPTH_BAND, HIT, KNOCKDOWN, COMBO_WINDOW,
  SCORE, STYLE, PARRY, DUEL, PERKS, PERK_IDS, BIN, MANGAL, HYDRANT, SUPER, BULLET, THROW, LOOT_TABLE, DROPS, PICKUP_EFFECTS,
  BOSS_SPECIAL, BOSS_PHASE2, COOP, getDifficulty, getHero, computeMutatorScoreMul,
} from "../data/combat.js";
import { BulletModel } from "../models/BulletModel.js";
import { computeLiveStyleRank } from "../models/GameModel.js";
import { WORLD_W } from "../core/Constants.js";
import { rng } from "../core/Random.js";
import { t as tr, weaponLabel } from "../core/i18n.js";
import { findSweptPropHit } from "./obstacles.js";

/**
 * Combat rules — melee hits, blocks, knockdowns, bullets, thrown weapons, the super,
 * kills, loot and pickups. Pure simulation with no Pixi dependency, so it runs in Node tests.
 *
 * `world` owns the entities and their views (GameplayScene, or a stub in tests):
 *   playerModel, enemies, crates, pickups, bullets, throws, game, hitstop,
 *   spawnPickup(x, y, type, meta), spawnBullet(model), spawnThrow(throwModel), despawn(kind, model)
 * `fx` receives cosmetic events only:
 *   spark(x, y, big, color), popup(x, y, text, color, size), sound(name), particles(kind, x, y, arg)
 * `listener` (optional) receives a structured event for every hit, block, kill, crate hit,
 * pickup and super — the studio's combat log and scenario checks read these.
 */
export class CombatSystem {
  constructor(world, fx) {
    this.world = world;
    this.fx = fx;
    this.listener = null;
    this.onEvent = null;
  }

  emit(event) {
    if (this.listener) this.listener(event);
    if (this.onEvent) this.onEvent(event);
  }

  get game() {
    return this.world.game;
  }

  /** All active player fighters (1 in solo, 2 in local co-op or 1v1 duel). */
  getPlayers() {
    if (this.world.players?.length) return this.world.players;
    return this.world.playerModel ? [this.world.playerModel] : [];
  }

  /** Valid combat targets for `attacker`: strictly enemies in Co-op/Story; opponent player in 1v1 Duel. */
  getOpponents(attacker) {
    if (!attacker?.isPlayer) return this.getPlayers();
    if (this.game?.duel) {
      return this.getPlayers().filter((pl) => pl && pl !== attacker);
    }
    return this.world.enemies;
  }

  /** True when a blow is worth parrying: it comes from an enemy, or from the other player in a duel. */
  isHostile(attackerIsPlayer) {
    return !attackerIsPlayer || Boolean(this.game?.duel);
  }

  /** Duel: trades the anti-gang mercy frames of a hit that didn't floor the player for a short window. */
  trimDuelMercy(t) {
    if (this.game?.duel && t.isPlayer && t.state === "hurt") t.invul = Math.min(t.invul, DUEL.hitMercy);
  }

  getSuper(p = this.world.playerModel) {
    return p?.playerSlot === 2 ? (this.game.super2 ?? 0) : (this.game.super ?? 0);
  }

  setSuper(p, val) {
    const clamped = Math.max(0, Math.min(SUPER.max, val));
    if (p?.playerSlot === 2) this.game.super2 = clamped;
    else this.game.super = clamped;
  }

  getBuffs(p = this.world.playerModel) {
    return p?.playerSlot === 2 ? (this.game.buffs2 ?? this.game.buffs) : this.game.buffs;
  }

  getObstacles() {
    return this.world.getObstacles?.() ?? this.world.obstacles ?? [];
  }

  difficultyDef() {
    return getDifficulty(this.game?.difficulty);
  }

  addScore(points) {
    const mul = this.difficultyDef().scoreMul * computeMutatorScoreMul(this.game?.mutators);
    this.game.score += mul === 1 ? points : Math.round(points * mul);
  }

  bumpCombo(moveKind = null) {
    this.game.combo++;
    this.game.comboTimer = COMBO_WINDOW;
    if (moveKind && this.game.styleMoves) this.game.styleMoves.add(moveKind);
    const prevRank = this.game.styleRank ?? "D";
    const nextRank = computeLiveStyleRank(this.game.combo, this.game.styleMoves?.size ?? 0);
    this.game.styleRank = nextRank;
    if (nextRank === "S" && prevRank !== "S") {
      this.fx.sound("voiceMilestone", 3);
    }
    if (this.game.stats) {
      this.game.stats.maxCombo = Math.max(this.game.stats.maxCombo, this.game.combo);
    }
    this.checkStyleMilestone();
  }

  /** Awards one-shot style titles & bonus score at ×5 / ×10 / ×15 combo milestones. */
  checkStyleMilestone() {
    const c = this.game.combo;
    const prevTier = this.game.styleTier ?? 0;
    let tier = prevTier;
    let bonus = 0;
    let key = null;
    let color = 0xffcf5c;
    let sound = "coin";

    if (c >= STYLE.tier3 && prevTier < 3) {
      tier = 3;
      bonus = STYLE.bonus3;
      key = "styleTier3";
      color = 0xffe14a;
      sound = "comboFinisher";
    } else if (c >= STYLE.tier2 && prevTier < 2) {
      tier = 2;
      bonus = STYLE.bonus2;
      key = "styleTier2";
      color = 0xff7b42;
    } else if (c >= STYLE.tier1 && prevTier < 1) {
      tier = 1;
      bonus = STYLE.bonus1;
      key = "styleTier1";
      color = 0xffcf5c;
    }
    if (tier === prevTier || !key) return;

    this.game.styleTier = tier;
    this.addScore(bonus);
    this.emit({ type: "style", tier, combo: c, bonus });
    const p = this.world.playerModel;
    if (p) {
      this.fx.popup(p.x, p.y - 118 * p.scaleF, `${tr(key)} +${bonus}`, color, tier >= 3 ? 19 : 17);
    }
    this.fx.sound(sound);
    this.fx.sound("voiceMilestone", tier);
  }

  recordDamage(target, dmg, attacker = null) {
    if (!this.game.stats || dmg <= 0) return;
    if (target?.isPlayer) {
      this.game.stats.damageTaken += dmg;
    } else {
      this.game.stats.damageDealt += dmg;
      if (attacker?.playerSlot === 2) this.game.stats.p2Damage = (this.game.stats.p2Damage ?? 0) + dmg;
      else this.game.stats.p1Damage = (this.game.stats.p1Damage ?? 0) + dmg;
    }
  }

  addSuper(amount, pm = this.world.playerModel) {
    const mul = pm?.hasPerk?.("spark") ? PERKS.superGainMul : 1;
    const gain = mul === 1 ? amount : Math.round(amount * mul);
    this.setSuper(pm, this.getSuper(pm) + gain);
  }

  /** Grants a run-long Kond Corner perk to all active players and applies any immediate bonus. */
  applyPerk(perkId) {
    if (!PERK_IDS.includes(perkId)) return false;
    if (!this.game.perks) this.game.perks = [];
    if (this.game.perks.includes(perkId)) return false;
    this.game.perks.push(perkId);
    for (const pm of this.getPlayers()) this.grantPerk(pm, perkId);
    this.emit({ type: "perk", perkId });
    return true;
  }

  /** Gives one player a perk of the run (also used to catch up a player who drops in later). */
  grantPerk(pm, perkId) {
    if (!pm.perks) pm.perks = new Set();
    pm.perks.add(perkId);
    if (perkId === "craftsman" && pm.weapon) {
      if (typeof pm.weapon.uses === "number") pm.weapon.uses += PERKS.weaponBonusUses;
      if (typeof pm.weapon.ammo === "number") pm.weapon.ammo += PERKS.weaponBonusUses;
      pm.weapon.crafted = true;
    } else if (perkId === "spark") {
      this.setSuper(pm, this.getSuper(pm) + PERKS.sparkInstantSuper);
    } else if (perkId === "parryMaster" && !pm.weapon) {
      const bonus = pm.hasPerk("craftsman") ? PERKS.weaponBonusUses : 0;
      pm.setWeapon({ kind: "lid", def: WEAPONS.lid, uses: WEAPONS.lid.uses + bonus, crafted: bonus > 0 });
    } else if (perkId === "ironBelly") {
      pm.maxHp += PERKS.ironBellyMaxHp;
      pm.hp = pm.maxHp;
    }
  }

  registerRangedHit(attacker = this.world.playerModel, moveTag = "ranged") {
    this.bumpCombo(moveTag);
    this.addScore(SCORE.ranged);
    this.addSuper(SUPER.gainRanged, attacker);
  }

  throwWeapon(p = this.world.playerModel) {
    const w = p?.weapon;
    if (!w || !p.canAct) return false;
    const meta = { uses: w.uses, ammo: w.ammo, crafted: Boolean(w.crafted) };
    p.setWeapon(null);

    this.world.spawnThrow({
      x: p.x + p.facing * THROW.startX,
      prevX: p.x + p.facing * THROW.startX,
      gy: p.y,
      ry: p.y - THROW.height * p.scaleF,
      vx: p.facing * THROW.speed,
      life: THROW.life,
      spin: 0,
      type: w.kind,
      fromPlayer: true,
      owner: p,
      meta,
    });
    this.fx.sound("swing");
    p.startRecoil("throw");
    return true;
  }

  /** Enemy/boss thrown projectile (Mado's single bottle or Phase 2 twin bottle fan). */
  enemyThrow(owner, type = "bottle", dmg = BOSS_SPECIAL.madoBottleDmg) {
    const dir = owner.facing;
    const scaledDmg = Math.max(1, Math.round(dmg * this.difficultyDef().enemyPower));
    const bounds = this.world.getFloorBounds?.() ?? { top: 420, bottom: 520 };
    const shots = type === "bottleFan"
      ? [
        { type: "bottle", dy: -BOSS_PHASE2.madoFanSpread, speedMul: 0.96 },
        { type: "bottle", dy: BOSS_PHASE2.madoFanSpread, speedMul: 0.82 },
      ]
      : [{ type, dy: 0, speedMul: 0.9 }];
    for (const s of shots) {
      const gy = Math.max(bounds.top, Math.min(bounds.bottom, owner.y + s.dy));
      this.world.spawnThrow({
        x: owner.x + dir * THROW.startX,
        prevX: owner.x + dir * THROW.startX,
        gy,
        ry: gy - THROW.height * owner.scaleF,
        vx: dir * (THROW.speed * s.speedMul),
        life: THROW.life,
        spin: 0,
        type: s.type,
        fromPlayer: false,
        owner,
        dmg: scaledDmg,
        meta: null,
      });
    }
    this.fx.sound("swing");
    owner.startRecoil("throw");
  }

  /** Player pistol shot: enforces canAct (grounded, idle/walk, cooldown <= 0) and ammo consumption. */
  tryShoot(p = this.world.playerModel) {
    const w = p?.weapon;
    if (!w || w.kind !== "pistol" || !p.canAct) return false;
    this.fireBullet(p, p.facing);
    w.ammo--;
    if (w.ammo === 1) this.fx.sound("weaponLow");
    if (w.ammo <= 0) p.setWeapon(null);
    return true;
  }

  /** Swept horizontal segment check shared by bullets and thrown weapons. */
  findSweptTarget(list, prevX, x, gy, pad, filter = null) {
    const minX = Math.min(prevX, x) - pad;
    const maxX = Math.max(prevX, x) + pad;
    for (const item of list) {
      if (filter && !filter(item)) continue;
      if (item.x >= minX && item.x <= maxX && Math.abs(item.y - gy) <= PROJECTILE_DEPTH_BAND) {
        return item;
      }
    }
    return null;
  }

  updateThrows(dt) {
    const { throws, enemies, crates, playerModel } = this.world;
    const players = this.getPlayers();
    for (let i = throws.length - 1; i >= 0; i--) {
      const th = throws[i];
      const fromPlayer = th.fromPlayer !== false;
      const prevX = th.prevX !== undefined ? th.prevX : th.x;
      th.prevX = th.x;
      th.x += th.vx * dt;
      th.life -= dt;
      th.spin += 0.38 * dt * Math.sign(th.vx);

      let stopped = th.life <= 0;
      if (!stopped) {
        const targets = this.game?.duel && fromPlayer
          ? players.filter((p) => p && p !== th.owner && p.vulnerable)
          : (fromPlayer ? enemies : players.filter((p) => p && p.vulnerable));
        const t = this.findSweptTarget(
          targets, prevX, th.x, th.gy, THROW.sweepPad,
          (e) => e.vulnerable && e.z <= THROW.maxTargetZ * e.scaleF,
        );
        if (t) {
          const wDef = WEAPONS[th.type];
          const rawDmg = th.dmg ?? (wDef ? wDef.throwDmg : THROW.fallbackDamage);
          const dir = Math.sign(th.vx);
          if (this.isHostile(fromPlayer) && this.tryParry(t, dir)) {
            th.vx = -th.vx * 1.15;
            th.fromPlayer = true;
            th.owner = t;
            th.life = THROW.life;
            th.prevX = th.x;
            th.x += Math.sign(th.vx) * 16;
            this.applyParryReward(t, th.x, th.ry, "parryShout");
            this.emit({ type: "parry", source: "throw", weapon: th.type, target: t });
            continue;
          }
          const guardBreak = Boolean(wDef?.shieldBreak);
          const wouldBlock = (t.archetype === "shielder" || Boolean(t.weapon?.def?.shield)) && t.facing === -dir && t.state !== "down";
          const brokeGuard = guardBreak && wouldBlock;
          const blocked = guardBreak ? false : this.tryBlock(t, dir);
          const dmg = blocked ? Math.max(1, Math.round(rawDmg * HIT.blockDamageMul)) : rawDmg;
          const wantsKd = !blocked && th.type !== "pistol";
          const kd = wantsKd && !(t.boss && rng.next() < KNOCKDOWN.bossResist);
          const z = t.z;
          const killed = t.applyHit(dmg, dir, blocked ? HIT.blockKnockback : THROW.knockback, kd);
          this.trimDuelMercy(t);
          const atkOwner = th.owner ?? (fromPlayer ? playerModel : null);
          this.recordDamage(t, dmg, atkOwner);
          this.emit({
            type: blocked ? "block" : "hit", source: "throw", weapon: th.type, fromPlayer,
            attacker: atkOwner, target: t, dmg, z, knockdown: kd, guardBreak: brokeGuard, killed,
          });
          if (blocked) {
            this.markBlocked(t);
            this.fx.spark(th.x, th.ry, false, 0xb9c2cc);
            this.fx.popup(t.x, t.y - 75 * t.scaleF, `-${dmg} ${tr("clang")}`, 0xb9c2cc, 13);
            this.fx.sound("clang");
          } else {
            this.fx.popup(
              t.x, t.y - 75 * t.scaleF,
              brokeGuard ? `${tr("guardBreakPopup")} -${dmg}` : `-${dmg}`,
              brokeGuard ? 0xffe14a : (fromPlayer ? 0xffe7b0 : 0xff6a5e),
              brokeGuard ? 17 : 15,
            );
            this.fx.spark(th.x, th.ry, true, th.type === "bottle" ? 0x9fe8d8 : (th.type === "brick" ? 0xe09884 : 0xffb347));
            this.fx.sound(th.type === "bottle" ? "glassBreak" : (th.type === "brick" ? "stoneImpact" : "heavyHit"), brokeGuard);
            if (th.type === "brick") {
              this.fx.particles("stone", t.x, t.y - 36 * t.scaleF);
              this.fx.particles("crack", t.x, t.y, 1.0);
              this.game.shake = Math.max(this.game.shake ?? 0, brokeGuard ? 10 : 7);
              this.world.hitstop = HIT.hitstopHeavy;
            }
            if (fromPlayer) this.registerRangedHit(atkOwner, th.type === "brick" ? "brick" : "throw");
          }
          if (fromPlayer) {
            if (killed) this.onKill(t, atkOwner);
          } else if (killed) {
            this.game.shake = 12;
          }
          stopped = true;
        }
      }
      if (!stopped && fromPlayer) {
        const c = this.findSweptTarget(crates, prevX, th.x, th.gy, THROW.cratePad);
        if (c) {
          this.hitCrate(c, 2, Math.sign(th.vx) || 1);
          stopped = true;
        }
      }
      if (!stopped && fromPlayer) {
        const bin = this.findSweptTarget(this.world.bins ?? [], prevX, th.x, th.gy, THROW.cratePad, (b) => !b.removed);
        if (bin) {
          this.kickBin(bin, Math.sign(th.vx) || 1, null, th.owner ?? playerModel, 0.8);
          stopped = true;
        }
      }
      if (!stopped && fromPlayer) {
        const hyd = this.findSweptTarget(this.world.hydrants ?? [], prevX, th.x, th.gy, 18, (h) => !h.burst);
        if (hyd) {
          this.triggerHydrant(hyd, th.owner ?? playerModel);
          stopped = true;
        }
      }
      if (!stopped) {
        const obs = findSweptPropHit(prevX, th.x, th.gy, 6, this.getObstacles());
        if (obs) {
          const dir = Math.sign(th.vx) || 1;
          const edgeX = th.vx >= 0 ? obs.left : obs.right;
          th.x = th.vx >= 0 ? obs.left - 8 : obs.right + 8;
          this.fx.propHit?.(obs.id, dir);
          if (!fromPlayer || WEAPONS[th.type]?.shatter) {
            this.fx.sound("glassBreak");
          } else {
            this.fx.spark(edgeX, th.ry, false, 0xb9c2cc);
            this.fx.sound("clang");
          }
          stopped = true;
        }
      }
      if (stopped) {
        this.world.despawn("throw", th);
        if (!fromPlayer || (WEAPONS[th.type] && WEAPONS[th.type].shatter)) {
          // bottles & tuff bricks shatter on impact/landing
          const isBrick = th.type === "brick";
          this.fx.spark(th.x, th.gy - 18, true, isBrick ? 0xe09884 : 0x9fe8d8);
          this.fx.particles(isBrick ? "stone" : "glass", th.x, th.gy - 18);
          if (isBrick) this.fx.particles("crack", th.x, th.gy, 0.85);
          if (th.life <= 0) this.fx.sound(isBrick ? "stoneImpact" : "glassBreak");
        } else {
          this.world.spawnPickup(th.x, th.gy, th.type, th.meta);
        }
      }
    }
  }

  fireBullet(owner, dir) {
    const ry = owner.y - BULLET.muzzleHeight * owner.scaleF;
    const enemyDmg = Math.max(1, Math.round(BULLET.enemyDamage * this.difficultyDef().enemyPower));
    this.world.spawnBullet(new BulletModel({
      x: owner.x + dir * BULLET.muzzleX,
      gy: owner.y,
      ry,
      vx: dir * BULLET.speed,
      dmg: owner.isPlayer ? WEAPONS.pistol.dmg : enemyDmg,
      fromPlayer: owner.isPlayer,
      owner,
    }));

    this.fx.spark(owner.x + dir * 30, ry, false, 0xfff3c0);
    this.fx.particles("casing", owner.x + dir * 10, ry, { dir, floorY: owner.y });
    this.fx.sound("gunshot");
    owner.startRecoil("shoot");
  }

  updateBullets(dt) {
    const { bullets, enemies, crates, playerModel } = this.world;
    const players = this.getPlayers();
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      b.update(dt, this.game.camX);

      let dead = b.removed;
      if (!dead) {
        const targets = this.game?.duel && b.fromPlayer
          ? players.filter((p) => p && p !== b.owner && p.vulnerable)
          : (b.fromPlayer
            ? enemies.filter((e) => e.vulnerable)
            : players.filter((p) => p && p.vulnerable));

        const t = this.findSweptTarget(
          targets, b.prevX, b.x, b.gy, BULLET.sweepPad,
          (e) => e.z <= BULLET.maxTargetZ * e.scaleF,
        );
        if (t) {
          const bulletDir = Math.sign(b.vx);
          if (this.isHostile(b.fromPlayer) && this.tryParry(t, bulletDir)) {
            b.vx = -b.vx * PARRY.ricochetSpeedMul;
            b.fromPlayer = true;
            b.owner = t;
            const perkMul = t.hasPerk?.("parryMaster") ? PERKS.parryDmgMul : 1;
            b.dmg = Math.max(1, Math.round(b.dmg * PARRY.ricochetDmgMul * perkMul));
            b.ricocheted = true;
            b.life = 110;
            b.prevX = b.x;
            b.x += Math.sign(b.vx) * 14;
            this.applyParryReward(t, b.x, b.ry, "parryRicochet");
            this.emit({ type: "parry", source: "bullet", target: t, bullet: b });
            continue;
          }
          const blocked = this.tryBlock(t, bulletDir);

          const dmg = blocked ? BULLET.blockedDamage : b.dmg;
          const z = t.z;
          const killed = t.applyHit(dmg, bulletDir, blocked ? BULLET.blockedKnockback : BULLET.knockback);
          this.trimDuelMercy(t);
          const bOwner = b.owner ?? (b.fromPlayer ? playerModel : null);
          this.recordDamage(t, dmg, bOwner);
          this.emit({ type: blocked ? "block" : "hit", source: "bullet", fromPlayer: b.fromPlayer, target: t, dmg, z, killed });
          if (blocked) {
            this.markBlocked(t);
            this.fx.spark(b.x, b.ry, false, 0xb9c2cc);
            this.fx.popup(t.x, t.y - 75 * t.scaleF, `-${dmg} ${tr("clang")}`, 0xb9c2cc, 13);
            this.fx.sound("clang");
          } else {
            this.fx.spark(b.x, b.ry, false);
            this.fx.popup(t.x, t.y - 75 * t.scaleF, `-${b.dmg}`, b.fromPlayer ? 0xffe7b0 : 0xff6a5e);
            this.fx.sound("heavyHit");
          }
          if (b.fromPlayer) {
            if (!blocked) this.registerRangedHit(bOwner);
            if (killed) this.onKill(t, bOwner);
          } else if (killed) {
            this.game.shake = 12;
          }
          dead = true;
          b.removed = true;
        }
      }

      if (!dead && b.fromPlayer) {
        const c = this.findSweptTarget(crates, b.prevX, b.x, b.gy, BULLET.cratePad);
        if (c) {
          this.hitCrate(c, 2, Math.sign(b.vx) || 1);
          dead = true;
          b.removed = true;
        }
      }
      if (!dead && b.fromPlayer) {
        const bin = this.findSweptTarget(this.world.bins ?? [], b.prevX, b.x, b.gy, BULLET.cratePad, (bn) => !bn.removed);
        if (bin) {
          this.kickBin(bin, Math.sign(b.vx) || 1, null, b.owner ?? playerModel, 0.7);
          dead = true;
          b.removed = true;
        }
      }
      if (!dead && b.fromPlayer) {
        const hyd = this.findSweptTarget(this.world.hydrants ?? [], b.prevX, b.x, b.gy, 18, (h) => !h.burst);
        if (hyd) {
          this.triggerHydrant(hyd, b.owner ?? playerModel);
          dead = true;
          b.removed = true;
        }
      }

      if (!dead) {
        const obs = findSweptPropHit(b.prevX, b.x, b.gy, 4, this.getObstacles());
        if (obs) {
          const dir = Math.sign(b.vx) || 1;
          const hitX = b.vx >= 0 ? obs.left : obs.right;
          this.fx.spark(hitX, b.ry, false, 0xb9c2cc);
          this.fx.sound("clang");
          this.fx.propHit?.(obs.id, dir);
          dead = true;
          b.removed = true;
        }
      }

      if (dead) this.world.despawn("bullet", b);
    }
  }

  applyPickup(p, pm = this.world.playerModel) {
    if (!pm) return false;
    const px = pm.x, py = pm.y - 95 * pm.scaleF;
    const buffs = this.getBuffs(pm);
    let sound = p.type === "coin" ? "coin" : "pickup";
    switch (p.type) {
      case "shawarma":
        if (pm.hp >= pm.maxHp) {
          this.addScore(PICKUP_EFFECTS.shawarmaFullBonus);
          this.fx.popup(px, py, tr("fullHpBonus", { bonus: PICKUP_EFFECTS.shawarmaFullBonus }), 0xd4af37);
          sound = "coin";
        } else {
          const healAmt = Math.round(PICKUP_EFFECTS.shawarmaHeal * (pm.hasPerk?.("ironBelly") ? PERKS.foodHealMul : 1));
          pm.hp = Math.min(pm.maxHp, pm.hp + healAmt);
          this.fx.popup(px, py, `+${healAmt}`, 0x7ec850);
        }
        break;
      case "khorovats":
        if (pm.hp >= pm.maxHp) {
          this.addScore(PICKUP_EFFECTS.khorovatsFullBonus);
          this.fx.popup(px, py, tr("fullHpBonus", { bonus: PICKUP_EFFECTS.khorovatsFullBonus }), 0xd4af37);
          sound = "coin";
        } else {
          pm.hp = pm.maxHp;
          this.fx.popup(px, py, tr("khorovatsFull"), 0x7ec850);
        }
        break;
      case "tan":
        buffs.speed = PICKUP_EFFECTS.speedBuff;
        this.fx.popup(px, py, tr("tanPickup"), 0x9fd8ff);
        break;
      case "cognac":
        buffs.rage = PICKUP_EFFECTS.rageBuff;
        this.fx.popup(px, py, tr("cognacPickup"), 0xffb347);
        break;
      case "coffee":
        this.addSuper(PICKUP_EFFECTS.coffeeSuperGain, pm);
        this.fx.particles("ring", pm.x, pm.y - 30 * pm.scaleF, { color: 0xffe14a, scale: 1.5, life: 14 });
        this.fx.popup(px, py, tr("coffeePickup"), 0xffe14a, 15);
        sound = "coin";
        break;
      case "coin":
        this.game.coins = (this.game.coins ?? 0) + 1;
        this.addScore(PICKUP_EFFECTS.coinScore);
        this.fx.popup(px, py, `+${PICKUP_EFFECTS.coinScore}`, 0xd4af37);
        break;
      case "medal":
        this.addScore(PICKUP_EFFECTS.medalScore);
        this.game.waveClearDelay = 30;
        this.fx.popup(px, py, tr("medalPickup", { score: PICKUP_EFFECTS.medalScore }), 0xd4af37, 18);
        break;
      case "stick":
      case "bottle":
      case "pistol":
      case "lid":
      case "brick": {
        if (pm.weapon || pm.state === "grab") return false;
        const def = WEAPONS[p.type];
        if (!def) return false;
        const bonus = pm.hasPerk?.("craftsman") && !p.meta?.crafted ? PERKS.weaponBonusUses : 0;
        const baseUses = p.meta?.uses ?? def.uses;
        const baseAmmo = p.meta?.ammo ?? def.ammo;
        pm.setWeapon({
          kind: p.type,
          def,
          uses: typeof baseUses === "number" ? baseUses + bonus : baseUses,
          ammo: typeof baseAmmo === "number" ? baseAmmo + bonus : baseAmmo,
          crafted: Boolean(p.meta?.crafted || bonus > 0),
        });
        this.fx.popup(px, py, weaponLabel(p.type, def.label), 0xe8cf9e);
        break;
      }
    }
    this.fx.sound(sound);
    this.emit({ type: "pickup", item: p.type, target: pm });
    return true;
  }

  updatePickups(dt) {
    const { pickups } = this.world;
    const alivePlayers = this.getPlayers().filter((pm) => pm && pm.alive);
    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      p.update(dt);

      const ordered = alivePlayers.length > 1
        ? [...alivePlayers].sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
        : alivePlayers;
      for (const pm of ordered) {
        if (Math.abs(pm.x - p.x) < 30 && Math.abs(pm.y - p.y) < 24) {
          if (this.applyPickup(p, pm)) {
            p.removed = true;
            this.world.despawn("pickup", p);
            break;
          }
        }
      }
    }
  }

  lootRoll() {
    if (this.game?.mutators?.includes("weaponsOnly")) {
      const pool = ["stick", "bottle", "brick", "pistol", "lid"];
      return pool[Math.floor(rng.next() * pool.length) % pool.length];
    }
    const r = rng.next();
    return LOOT_TABLE.find(([limit]) => r < limit)[1];
  }

  // ԿԱՅԾԱԿ: whirlwind super — costs a full meter, clears the space around the player
  trySuper(p = this.world.playerModel) {
    if (this.getSuper(p) < SUPER.max || !p || !p.alive || p.z > 0) return false;
    // Allow canceling early attack startup (<= 5 frames before hit) so simultaneous Punch+Kick chords fire Super cleanly
    const earlyAttack = p.state === "attack" && !p.hitDone && p.attackTimer <= 5;
    if (!["idle", "walk", "run", "grab"].includes(p.state) && !earlyAttack) return false;
    if (earlyAttack) {
      p.state = "idle";
      p.attackKind = null;
      p.attackTimer = 0;
      p.hitDone = false;
    }
    if (p.state === "grab") p.releaseGrab(GRAB.breakCooldown);
    const slot = p.playerSlot ?? 1;
    const partner = this.game.coop && !this.game.duel
      ? this.getPlayers().find((pl) => pl && pl !== p && pl.alive)
      : null;
    const isTeamSuper = Boolean(
      partner
      && (this.game.teamSuperWindow ?? 0) > 0
      && this.game.teamSuperSlot !== slot
      && Math.abs(partner.x - p.x) <= COOP.teamSuperDist,
    );

    p.resetSprint();
    this.setSuper(p, 0);
    p.superSpin = SUPER.spin;
    p.invul = Math.max(p.invul, isTeamSuper ? SUPER.invul + 16 : SUPER.invul);
    this.game.shake = isTeamSuper ? SUPER.shake + 6 : SUPER.shake;
    this.world.hitstop = isTeamSuper ? SUPER.hitstop + 3 : SUPER.hitstop;

    if (isTeamSuper) {
      this.game.teamSuperWindow = 0;
      this.game.teamSuperSlot = 0;
      this.addScore(COOP.teamSuperBonusScore);
      const midX = (p.x + partner.x) / 2;
      const midY = (p.y + partner.y) / 2;
      this.fx.popup(midX, midY - 134 * p.scaleF, tr("teamSuperShout"), 0xffe14a, 24);
      this.fx.particles("burst", midX, midY - 40, true);
      this.fx.particles("ring", p.x, p.y, { color: 0xffe14a, scale: 4.8, life: 22, flat: true });
      this.fx.particles("ring", partner.x, partner.y, { color: 0xff5a52, scale: 4.8, life: 22, flat: true });
      this.fx.particles("crack", midX, midY, 1.6);
      this.fx.teamSuper?.();
    } else {
      if (this.game.coop) {
        this.game.teamSuperWindow = COOP.teamSuperWindow;
        this.game.teamSuperSlot = slot;
      }
      const supColor = p.playerSlot === 2 ? 0xff5a52 : (getHero(p.heroId).superColor ?? 0xffe14a);
      this.fx.popup(p.x, p.y - 120 * p.scaleF, tr("superShout"), supColor, 22);
      this.fx.particles("burst", p.x, p.y - 40, true);
      this.fx.particles("ring", p.x, p.y, { color: supColor, scale: 3.4, life: 18, flat: true });
    }
    this.fx.sound("super");
    this.emit({ type: isTeamSuper ? "teamSuper" : "super", attacker: p });

    const effRadius = isTeamSuper ? 960 : SUPER.radius * p.scaleF;
    const effDepth = isTeamSuper ? 260 : SUPER.depth * p.scaleF;
    const dmgMul = isTeamSuper ? COOP.teamSuperDmgMul : 1;
    const superTargets = this.getOpponents(p);
    for (const e of superTargets) {
      if (!e.alive) continue;
      const dx = e.x - p.x;
      if (Math.abs(dx) > effRadius || Math.abs(e.y - p.y) > effDepth) continue;
      if (e.z > SUPER.maxTargetZ * e.scaleF) continue;
      e.invul = 0; // the storm respects no block
      if (!e.vulnerable) continue; // ...but grounded knockdowns stay safe
      const dmg = Math.round(SUPER.damage * p.power * dmgMul * (this.game.duel ? 0.65 : 1));
      const z = e.z;
      const killed = e.applyHit(dmg, Math.sign(dx) || 1, SUPER.knockback, true);
      this.recordDamage(e, dmg, p);
      this.emit({ type: "hit", source: isTeamSuper ? "teamSuper" : "super", attacker: p, target: e, dmg, z, killed });
      this.fx.popup(e.x, e.y - 75 * e.scaleF, `-${dmg}`, isTeamSuper ? 0xff8a52 : 0xffe14a, isTeamSuper ? 18 : 15);
      this.fx.particles("burst", e.x, e.y - 35 * e.scaleF);
      if (killed) this.onKill(e, p);
    }
    return true;
  }

  onKill(t, attacker = null) {
    this.emit({ type: "kill", target: t, attacker });
    const game = this.game;
    if (game.duel && t?.isPlayer) {
      game.shake = 14;
      game.zoomPunch = 18;
      game.koSlowMo = 26;
      this.fx.particles("burst", t.x, t.y - 40, true);
      this.fx.sound("koSlowMo", true);
      return;
    }
    if (game.stats) {
      game.stats.kos++;
      if (attacker?.playerSlot === 2) game.stats.p2Kos = (game.stats.p2Kos ?? 0) + 1;
      else game.stats.p1Kos = (game.stats.p1Kos ?? 0) + 1;
    }
    this.addScore(SCORE.kill + game.wave * SCORE.killPerWave + (t.boss ? SCORE.bossKill : 0));
    game.shake = t.boss ? 14 : 7;
    this.fx.particles("burst", t.x, t.y - 40, t.boss);
    if (t.boss) {
      game.zoomPunch = 18;
      game.koSlowMo = 26;
      this.fx.sound("koSlowMo", true);
    } else if (game.spawnQueue.length === 0 && this.world.enemies.every((e) => !e.alive || e === t)) {
      game.zoomPunch = Math.max(game.zoomPunch, 12);
      game.koSlowMo = Math.max(game.koSlowMo ?? 0, 18);
      this.fx.sound("koSlowMo", false);
    } else {
      this.fx.sound("ko");
    }
    const coopDropBoost = game.coop ? COOP.foodBonusChance : 0;
    if (t.boss && game.wave === DROPS.medalWave && !game.endless && !game.bossRush) {
      this.world.spawnPickup(t.x, t.y, "medal");
    } else if (t.gunner) {
      // their pistol survives with whatever they hadn't fired yet
      t.setWeapon(null);
      this.world.spawnPickup(t.x, t.y, "pistol", { ammo: DROPS.gunnerAmmoMin + Math.floor(rng.next() * DROPS.gunnerAmmoRange) });
    } else if (t.archetype === "shielder") {
      t.setWeapon(null);
      this.world.spawnPickup(t.x, t.y, "lid");
    } else if (rng.next() < Math.min(DROPS.max + coopDropBoost, DROPS.base + coopDropBoost + game.wave * DROPS.perWave) || t.boss) {
      this.world.spawnPickup(t.x, t.y, this.lootRoll());
    }
  }

  hitCrate(c, dmg, dir = 1) {
    const broken = c.hit(dmg, dir);
    this.emit({ type: "crate", target: c, dmg, broken });
    this.fx.spark(c.x, c.y - 16, false, 0xd9b380);
    this.fx.particles("debris", c.x, c.y);
    if (broken) {
      this.fx.sound("crateBreak");
      this.world.despawn("crate", c);
      this.world.spawnPickup(c.x, c.y, this.lootRoll());
    } else {
      this.fx.sound("woodHit");
    }
  }

  /**
   * Ground Stomp (OTG Kick): when pressing Kick near a downed grounded enemy, stomp them once
   * per knockdown (`otgHit` prevents any infinite loop). Returns true if a stomp connected.
   */
  tryStomp(p = this.world.playerModel) {
    if (!p || !p.alive || p.z > 0 || p.cooldown > 0) return false;
    if (!["idle", "walk", "run"].includes(p.state)) return false;

    let best = null;
    let bestDist = Infinity;
    for (const e of this.getOpponents(p)) {
      if (!e || !e.alive || e.state !== "down" || e.z > 6 || e.otgHit) continue;
      const dx = Math.abs(e.x - p.x);
      const dy = Math.abs(e.y - p.y);
      const maxX = STOMP.rangeX * Math.max(p.scaleF, e.scaleF);
      const maxY = STOMP.depth * Math.min(p.scaleF, e.scaleF);
      if (dx <= maxX && dy <= maxY && dx < bestDist) {
        best = e;
        bestDist = dx;
      }
    }
    if (!best) return false;

    if (best.x !== p.x) p.facing = Math.sign(best.x - p.x);
    p.beginAttack("kick");
    p.hitDone = true; // Stomp resolves immediately instead of swinging at standing targets

    best.otgHit = true;
    const dmg = Math.max(1, Math.round(STOMP.dmg * p.power));
    best.hp -= dmg;
    best.flash = 8;
    best.kbX = p.facing * STOMP.kb;
    let killed = false;
    if (best.hp <= 0) {
      best.state = "dead";
      best.deadTimer = 0;
      killed = true;
    } else {
      best.downTimer = Math.min(best.downTimer, 24);
    }
    this.recordDamage(best, dmg, p);
    this.emit({
      type: "hit", source: "stomp", kind: "stomp", weapon: null,
      attacker: p, target: best, dmg, z: 0, knockdown: false, killed,
    });
    this.fx.spark(best.x, best.y - 10, true, 0xffe14a);
    this.fx.particles("dust", best.x, best.y, 8);
    this.fx.particles("crack", best.x, best.y, 0.9);
    this.fx.popup(best.x, best.y - 48 * best.scaleF, `${tr("stompPopup")} -${dmg}`, 0xffe14a, 16);
    this.fx.sound("stompThud");
    this.world.hitstop = HIT.hitstopHeavy;
    this.game.shake = Math.max(this.game.shake ?? 0, 5);
    this.addSuper(STOMP.superGain, p);
    this.bumpCombo("stomp");
    this.addScore(STOMP.score);
    if (killed) this.onKill(best, p);
    return true;
  }

  /** Streets of Rage auto-clinch: unarmed player walking/sprinting into a standing enemy locks a grab. */
  tryAutoGrab(moveX, p = this.world.playerModel) {
    const dir = Math.sign(moveX || 0);
    if (!p || !p.alive || p.weapon || p.z > 0 || p.grabCd > 0 || dir === 0) return false;
    if (p.state !== "walk" && p.state !== "run") return false;

    let best = null;
    let bestDist = Infinity;
    for (const e of this.getOpponents(p)) {
      if (!e || !e.alive || e.z > 0 || e.grabCd > 0 || e.grabbedBy) continue;
      if (e.state !== "idle" && e.state !== "walk") continue;
      if ((e.archetype === "shielder" || e.weapon?.def?.shield) && e.facing === -dir) continue;
      const dx = (e.x - p.x) * dir;
      const maxX = GRAB.triggerDistX * Math.max(p.scaleF, e.scaleF);
      const maxY = GRAB.triggerDistY * Math.min(p.scaleF, e.scaleF);
      if (dx >= 0 && dx <= maxX && Math.abs(e.y - p.y) <= maxY && dx < bestDist) {
        best = e;
        bestDist = dx;
      }
    }
    if (!best) return false;

    p.resetSprint();
    p.state = "grab";
    p.facing = dir;
    p.grabTarget = best;
    p.grabKnees = 0;
    p.grabKneeTimer = 0;
    const holdFrames = Math.round(GRAB.holdMaxFrames * (best.boss ? GRAB.bossHoldFactor : 1));
    p.grabTimer = holdFrames;

    best.clearPendingActions();
    best.state = "grabbed";
    best.grabbedBy = p;
    best.facing = -dir;
    best.grabTimer = holdFrames;

    const snap = GRAB.snapDist * p.scaleF;
    const minX = (this.world.activeMinX ?? 0) + 30;
    const maxX = (this.world.activeMaxX ?? 3400) - 30;
    let ex = p.x + dir * snap;
    if (ex < minX) {
      ex = minX;
      p.x = ex - dir * snap;
    } else if (ex > maxX) {
      ex = maxX;
      p.x = ex - dir * snap;
    }
    best.x = ex;
    best.y = p.y;

    this.fx.sound("grab");
    this.emit({ type: "grab", attacker: p, target: best });
    return true;
  }

  /** Knee strike inside a clinch grab; final knee knocks down and releases. */
  grabKnee(p = this.world.playerModel) {
    if (!p || p.state !== "grab" || !p.grabTarget || p.grabKneeTimer > 0) return false;
    const e = p.grabTarget;
    if (!e.alive || e.state !== "grabbed") {
      p.releaseGrab(GRAB.breakCooldown);
      return false;
    }
    p.grabKnees++;
    p.grabKneeTimer = ATTACKS.knee.dur;
    const maxKnees = e.boss ? GRAB.bossMaxKnees : GRAB.maxKnees;
    const isFinal = p.grabKnees >= maxKnees;
    const dmg = Math.round(ATTACKS.knee.dmg * p.power);
    const z = e.z;
    const killed = e.applyHit(dmg, p.facing, isFinal ? ATTACKS.hook.kb : ATTACKS.knee.kb, isFinal, { keepGrab: !isFinal });
    this.recordDamage(e, dmg, p);

    this.emit({
      type: "hit", source: "grab", kind: "knee", weapon: null,
      attacker: p, target: e, dmg, z, knockdown: isFinal, killed,
    });
    const hitX = (p.x + e.x) / 2;
    const hitY = e.y - 36 * e.scaleF;
    this.fx.spark(hitX, hitY, isFinal);
    this.fx.popup(e.x, e.y - 75 * e.scaleF, `-${dmg}`, isFinal ? 0xffb347 : 0xffe7b0);
    this.fx.sound(isFinal ? "heavyHit" : "hit");
    this.fx.particles("puff", hitX, hitY);
    this.world.hitstop = isFinal ? HIT.hitstopHeavy : HIT.hitstopPunch;

    this.addSuper(isFinal ? SUPER.gainHeavy : SUPER.gainPunch, p);
    this.bumpCombo("knee");
    if (isFinal && this.game.stats) this.game.stats.finishers++;
    this.addScore(isFinal ? SCORE.finisher : SCORE.punch);
    if (killed) this.onKill(e, p);
    return true;
  }

  /** Overhead shoulder throw out of a clinch: launches victim as a bowling projectile. */
  grabThrow(throwDir = 0, p = this.world.playerModel) {
    if (!p || p.state !== "grab" || !p.grabTarget) return false;
    const e = p.grabTarget;
    if (!e.alive || e.state !== "grabbed") {
      p.releaseGrab(GRAB.breakCooldown);
      return false;
    }
    const dir = Math.sign(throwDir) || -p.facing;
    p.facing = dir;
    const fistMul = p.hasPerk?.("ironFist") ? PERKS.heavyHookDmgMul : 1;
    const dmg = Math.round(GRAB.throwDmg * p.power * fistMul);
    const z = e.z;

    p.releaseGrab(GRAB.breakCooldown);
    const killed = e.applyHit(dmg, dir, 0, true);
    this.recordDamage(e, dmg, p);
    e.vz = GRAB.throwArcVz;
    e.z = Math.max(e.z, 0.01);
    e.kbX = 0;
    e.thrownVx = dir * GRAB.throwSpeed;
    e.thrownByPlayer = true;
    e.thrownOwner = p;
    e.thrownHitIds = new Set();

    p.grabThrowTimer = 14;
    p.cooldown = 8;

    this.emit({
      type: "hit", source: "grab", kind: "throw", weapon: null,
      attacker: p, target: e, dmg, z, knockdown: true, killed,
    });
    this.fx.spark(e.x, e.y - 48 * e.scaleF, true);
    this.fx.popup(e.x, e.y - 80 * e.scaleF, `-${dmg}`, 0xffb347);
    this.fx.sound("grabThrow");
    this.fx.particles("puff", e.x, e.y - 40 * e.scaleF);
    this.world.hitstop = HIT.hitstopHeavy;

    this.addSuper(SUPER.gainHeavy, p);
    this.bumpCombo("grabThrow");
    if (this.game.stats) this.game.stats.finishers++;
    this.addScore(SCORE.finisher);
    if (killed) this.onKill(e, p);
    return true;
  }

  resolveBowlingHits() {
    const { playerModel, enemies } = this.world;
    for (const proj of enemies) {
      if (!proj.thrownByPlayer || proj.z <= 0 || proj.thrownVx === 0) continue;
      if (!proj.thrownHitIds) proj.thrownHitIds = new Set();
      const dir = Math.sign(proj.thrownVx) || 1;
      for (const other of enemies) {
        if (other === proj || !other.vulnerable || proj.thrownHitIds.has(other.id)) continue;
        const maxX = GRAB.bowlingRadius * Math.max(proj.scaleF, other.scaleF);
        const maxY = COMBAT_DEPTH_BAND * Math.min(proj.scaleF, other.scaleF);
        if (Math.abs(other.x - proj.x) > maxX || Math.abs(other.y - proj.y) > maxY) continue;
        proj.thrownHitIds.add(other.id);
        const owner = proj.thrownOwner ?? playerModel;
        const dmg = Math.round(GRAB.bowlingDmg * (owner?.power ?? 1));
        const kd = !(other.boss && rng.next() < KNOCKDOWN.bossResist);
        const z = other.z;
        const killed = other.applyHit(dmg, dir, 7, kd);
        this.recordDamage(other, dmg, owner);
        this.emit({
          type: "hit", source: "bowling", kind: "throw", weapon: null,
          attacker: owner, target: other, dmg, z, knockdown: kd, killed,
        });
        this.fx.spark(other.x, other.y - 42 * other.scaleF, true);
        this.fx.popup(other.x, other.y - 75 * other.scaleF, `-${dmg}`, 0xffb347);
        this.fx.sound("bowling");
        this.fx.particles("puff", other.x, other.y - 42 * other.scaleF);
        this.addSuper(SUPER.gainHeavy, owner);
        this.bumpCombo("bowling");
        this.addScore(SCORE.kick);
        if (killed) this.onKill(other, owner);
      }
    }
  }

  resolveBodyCollisions() {
    const { enemies } = this.world;
    const alivePlayers = this.getPlayers().filter((p) => p && p.alive);
    const fighters = [...alivePlayers, ...enemies];

    for (let i = 0; i < fighters.length; i++) {
      const f1 = fighters[i];
      if (!f1 || !f1.alive || f1.z > 8 || f1.state === "down") continue;
      for (let j = i + 1; j < fighters.length; j++) {
        const f2 = fighters[j];
        if (!f2 || !f2.alive || f2.z > 8 || f2.state === "down") continue;
        if (f1.grabTarget === f2 || f2.grabTarget === f1) continue;

        const dx = f1.x - f2.x;
        const dy = (f1.y - f2.y) * 2.0; // isometric depth compression
        const dist = Math.hypot(dx, dy);
        const minDist = (18 * f1.scaleF) + (18 * f2.scaleF);

        if (dist < minDist && dist > 0.001) {
          const overlap = (minDist - dist) / dist;
          const pushX = dx * overlap * 0.25;
          const pushY = (dy / 2.0) * overlap * 0.25;

          f1.x += pushX;
          f1.y += pushY;
          f2.x -= pushX;
          f2.y -= pushY;
        }
      }
    }
  }

  rollKnockdown(atk, hit, t) {
    let kd = Boolean(hit.knockdown);
    if (!kd && atk.isPlayer) {
      const hookChance = atk.heroId === "davo" ? KNOCKDOWN.playerHook : (getHero(atk.heroId).hookKd ?? KNOCKDOWN.playerHook);
      if (hit.kind === "kick" && rng.next() < KNOCKDOWN.playerKick) kd = true;
      else if (hit.kind === "hook" && rng.next() < hookChance) kd = true;
      else if (hit.weapon && hit.weapon.kind === "stick" && rng.next() < KNOCKDOWN.playerStick) kd = true;
    } else if (!kd && !atk.isPlayer) {
      if (atk.archetype === "grappler") kd = true; // the bear hug always slams
      else if (atk.boss && rng.next() < KNOCKDOWN.bossHit) kd = true;
      else if (hit.kind === "kick" && rng.next() < KNOCKDOWN.enemyKick) kd = true;
    }
    if (kd && t.boss && rng.next() < KNOCKDOWN.bossResist) kd = false;
    return kd;
  }

  /** Every active swing hits every target and crate in reach once (getActiveHit stops after hitDone). */
  resolveHits() {
    const { enemies } = this.world;
    const players = this.getPlayers();
    const all = [...players, ...enemies];
    for (const atk of all) {
      if (!atk || (atk.state !== "attack" && !atk.airKick)) continue;
      const hit = atk.getActiveHit();
      if (!hit) continue;

      const targets = this.getOpponents(atk);
      let landed = null;
      for (const t of targets) {
        if (t && this.inReach(atk, hit, t)) {
          this.landHit(atk, hit, t);
          landed = t;
        }
      }
      const crateHit = atk.isPlayer && this.hitCratesInReach(atk, hit);
      const binHit = atk.isPlayer && this.hitBinsInReach(atk, hit);
      const hydrantHit = atk.isPlayer && this.hitHydrantsInReach(atk, hit);

      if (landed || crateHit || binHit || hydrantHit) atk.hitDone = true;
      if (landed && atk.isPlayer && hit.weapon) this.wearWeapon(atk, hit.weapon, landed);
    }
    this.resolveBowlingHits();
  }

  inReach(atk, hit, t) {
    if (!t.vulnerable) return false;
    if (atk.airKick) {
      if (atk.z < t.z - HIT.airKickBelow * atk.scaleF || atk.z > t.z + HIT.airKickAbove * t.scaleF) return false;
    } else if (atk.z > HIT.jumpAttackMinZ) {
      if (Math.abs(t.z - atk.z) > HIT.jumpAttackZTolerance * atk.scaleF) return false;
    } else if (t.z > (t.state === "down" ? HIT.juggleMaxZ : HIT.groundTargetMaxZ * t.scaleF)) {
      return false;
    }

    const extraLane = ((hit.weapon && hit.weapon.kind === "stick") ? HIT.stickExtraLane : 0) + (hit.extraLane || 0);
    const maxLaneDist = (COMBAT_DEPTH_BAND + extraLane) * Math.min(atk.scaleF, t.scaleF);
    if (Math.abs(t.y - atk.y) > maxLaneDist) return false;

    const tRadius = t.hurtbox ? t.hurtbox.rx : 16 * t.scaleF;
    const dx = (t.x - atk.x) * atk.facing;
    return dx >= -tRadius * HIT.reachBehind && dx <= hit.range + tRadius * HIT.reachAhead;
  }

  /** True when the player actively times a lid swing or snap-turn into a frontal attack. */
  tryParry(t, incomingDir) {
    if (!t?.isParrying?.()) return false;
    return t.facing === -incomingDir;
  }

  /** Shared perfect-parry reward: zero damage, zero lid wear, hitstop, combo/score/super & cyan flash. */
  applyParryReward(t, x, y, labelKey) {
    this.markBlocked(t);
    t.parryWindow = 0;
    if (t.state === "attack") t.hitDone = true;
    t.invul = Math.max(t.invul, 14);
    this.world.hitstop = PARRY.hitstop;
    this.game.zoomPunch = Math.max(this.game.zoomPunch ?? 0, 7);
    this.game.shake = Math.max(this.game.shake ?? 0, 6);
    this.addSuper(PARRY.superGain, t);
    this.bumpCombo("parry");
    this.addScore(SCORE.parry);
    if (this.game.stats) this.game.stats.parries++;
    this.fx.spark(x, y, true, 0x7ef3ff);
    this.fx.particles("ring", x, y, { color: 0x7ef3ff, scale: 1.75, life: 14 });
    this.fx.popup(t.x, t.y - 95 * t.scaleF, tr(labelKey), 0x7ef3ff, 17);
    this.fx.sound("parry");
  }

  /** Checks frontal shield block (shielder or lid) and wears the player's lid on block. */
  tryBlock(t, incomingDir) {
    if (t.state === "down") return false;
    const hasShield = t.archetype === "shielder" || Boolean(t.weapon?.def?.shield);
    if (!hasShield || t.facing !== -incomingDir) return false;
    if (t.isPlayer && t.weapon && typeof t.weapon.uses === "number") {
      t.weapon.uses--;
      if (t.weapon.uses === 1) this.fx.sound("weaponLow");
      if (t.weapon.uses <= 0) {
        this.fx.spark(t.x, t.y - 40 * t.scaleF, true, 0xb9c2cc);
        t.setWeapon(null);
      }
    }
    return true;
  }

  landHit(atk, hit, t) {
    // Hard friendly-fire invariant in Co-op/Story: players NEVER hurt each other (only 1v1 Duel allows PvP)
    if (!this.game?.duel && atk?.isPlayer && t?.isPlayer) return;
    const hitX = (atk.x + t.x) / 2;
    const hitY = t.y - 42 * t.scaleF;

    // Active lid swing or snap-turn perfect parry staggers melee attackers wide open
    if (this.isHostile(atk.isPlayer) && this.tryParry(t, atk.facing)) {
      atk.hitDone = true;
      if (atk.isPlayer) atk.invul = 0; // leftover mercy frames must not shrug off the stagger
      atk.applyHit(0, -atk.facing, PARRY.counterKb, false);
      this.trimDuelMercy(atk);
      atk.hurtTimer = Math.max(atk.hurtTimer, PARRY.staggerFrames);
      atk.cooldown = Math.max(atk.cooldown, 30);
      this.applyParryReward(t, hitX, hitY, "parryShout");
      this.emit({ type: "parry", source: "melee", kind: hit.kind, attacker: atk, target: t });
      return;
    }

    let kd = this.rollKnockdown(atk, hit, t);

    // shielders or fighters equipped with a trash lid block frontal hits — unless shattered by a Tuff Brick!
    let dmg = hit.dmg;
    const guardBreak = Boolean(hit.weapon?.def?.shieldBreak);
    const wouldBlock = (t.archetype === "shielder" || Boolean(t.weapon?.def?.shield)) && t.facing === -atk.facing && t.state !== "down";
    const brokeGuard = guardBreak && wouldBlock;
    const blocked = guardBreak ? false : this.tryBlock(t, atk.facing);
    if (blocked) {
      dmg = Math.max(1, Math.round(dmg * HIT.blockDamageMul));
      kd = false;
    } else if (guardBreak) {
      kd = !(t.boss && rng.next() < KNOCKDOWN.bossResist);
    }

    const isHomerun = Boolean(atk.isPlayer && !blocked && hit.kind === "hook" && hit.weapon?.kind === "stick");
    if (isHomerun && (!t.boss || kd)) kd = true;

    const z = t.z;
    const killed = t.applyHit(dmg, atk.facing, blocked ? HIT.blockKnockback : hit.kb, kd);
    this.trimDuelMercy(t);
    if (isHomerun && (!t.boss || kd)) {
      // Wooden Bat Homerun: send the victim sailing across Kond Street as a bowling projectile!
      if (!killed) t.state = "down";
      t.downTimer = 0;
      t.vz = HOMERUN.vz;
      t.z = Math.max(t.z, 0.01);
      t.kbX = 0;
      t.thrownVx = atk.facing * HOMERUN.speed;
      t.thrownByPlayer = true;
      t.thrownOwner = atk;
      t.thrownHitIds = new Set();
    }
    this.recordDamage(t, dmg, atk);
    this.emit({
      type: blocked ? "block" : "hit", source: "melee", kind: hit.kind, weapon: hit.weapon?.kind ?? null,
      attacker: atk, target: t, dmg, z, knockdown: kd, guardBreak: brokeGuard, homerun: isHomerun, killed,
    });
    const isFinisher = atk.isPlayer && !blocked && (hit.kind === "hook" || hit.kind === "blitz" || Boolean(atk.airKick));
    if (blocked) {
      this.markBlocked(t);
      this.fx.spark(hitX, hitY, false, 0xb9c2cc);
      this.fx.popup(t.x, t.y - 75 * t.scaleF, `-${dmg} ${tr("clang")}`, 0xb9c2cc, 13);
      this.fx.sound("clang");
      this.world.hitstop = HIT.hitstopBlocked;
    } else {
      this.fx.spark(hitX, hitY, hit.kind !== "punch" || guardBreak);
      this.fx.popup(
        t.x, t.y - 75 * t.scaleF,
        brokeGuard ? `${tr("guardBreakPopup")} -${dmg}` : `-${dmg}`,
        atk.isPlayer ? (isFinisher || brokeGuard ? 0xffe14a : hit.kind === "punch" ? 0xffe7b0 : 0xffb347) : 0xff6a5e,
        isFinisher || brokeGuard ? 17 : 15,
      );
      if (isHomerun) {
        this.fx.popup(t.x, t.y - 104 * t.scaleF, tr("homerunPopup"), 0xffe14a, 19);
        this.fx.particles("ring", hitX, hitY, { color: 0xffe14a, scale: 2.1, life: 15 });
        this.addScore(HOMERUN.score);
        this.game.zoomPunch = Math.max(this.game.zoomPunch ?? 0, 9);
        this.game.shake = Math.max(this.game.shake ?? 0, 9);
      }
      const wKind = hit.weapon?.kind;
      if (wKind === "brick") {
        this.fx.particles("stone", hitX, hitY);
        this.fx.particles("crack", t.x, t.y, 1.0);
        this.game.shake = Math.max(this.game.shake ?? 0, brokeGuard ? 10 : 7);
      }
      const hitSfx = isHomerun ? "homerunCrack"
        : wKind === "stick" ? "woodHit"
        : wKind === "bottle" ? "bottleHit"
        : wKind === "brick" ? "stoneImpact"
        : wKind === "lid" ? "clang"
        : isFinisher ? "comboFinisher"
        : (hit.kind === "kick" || atk.boss ? "heavyHit" : "hit");
      this.fx.sound(hitSfx, brokeGuard);
      this.world.hitstop = hit.kind === "punch" && !guardBreak ? HIT.hitstopPunch : HIT.hitstopHeavy;
      if (isFinisher) {
        this.game.zoomPunch = Math.max(this.game.zoomPunch ?? 0, 5);
        this.game.shake = Math.max(this.game.shake ?? 0, 6);
      }
    }
    this.fx.particles("puff", hitX, hitY);

    // getting floored knocks the weapon out of your hands
    if (t.isPlayer && t.state === "down" && t.weapon) {
      const w = t.weapon;
      this.world.spawnPickup(t.x + atk.facing * 38, t.y + 6, w.kind, { uses: w.uses, ammo: w.ammo, crafted: Boolean(w.crafted) });
      t.setWeapon(null);
    }

    if (atk.isPlayer) {
      // a block is a stalemate: it doesn't feed combo, score or the super meter
      if (!blocked) {
        this.addSuper(hit.kind === "punch" ? SUPER.gainPunch : SUPER.gainHeavy, atk);
        const moveTag = isHomerun ? "homerun"
          : (hit.weapon ? `w_${hit.weapon.kind}` : (atk.airKick ? "airKick" : hit.kind));
        this.bumpCombo(moveTag);
        if (isFinisher && this.game.stats) this.game.stats.finishers++;
        this.addScore(isFinisher ? SCORE.finisher : hit.kind === "kick" ? SCORE.kick : SCORE.punch);
      }
      if (killed) this.onKill(t, atk);
    } else if (killed) {
      this.game.shake = 12;
    }
  }

  /** A block reads differently from a hit: steel flash instead of the red/white damage flash. */
  markBlocked(t) {
    t.flash = 0;
    t.blockFlash = 8;
  }

  /** One use per swing, however many targets it hit. */
  wearWeapon(atk, weapon, lastTarget) {
    weapon.uses--;
    if (weapon.uses === 1) this.fx.sound("weaponLow");
    if (weapon.uses > 0) return;
    this.fx.spark(lastTarget.x, lastTarget.y - 40 * lastTarget.scaleF, true, 0xd9b380);
    this.fx.sound(weapon.kind === "bottle" ? "glassBreak" : "crateBreak");
    atk.setWeapon(null);
  }

  hitCratesInReach(atk, hit) {
    if (atk.z > HIT.crateMaxZ * atk.scaleF) return false;
    let any = false;
    for (const c of [...this.world.crates]) {
      if (Math.abs(c.y - atk.y) > COMBAT_DEPTH_BAND * atk.scaleF) continue;
      const dx = (c.x - atk.x) * atk.facing;
      if (dx < -HIT.crateReachBehind * atk.scaleF || dx > hit.range + HIT.crateReachAhead * atk.scaleF) continue;
      this.hitCrate(c, 1, atk.facing);
      any = true;
    }
    return any;
  }

  /** Launches any interactive Kond street trash bins within melee reach. */
  hitBinsInReach(atk, hit) {
    const bins = this.world.bins;
    if (!bins?.length || atk.z > HIT.crateMaxZ * atk.scaleF) return false;
    let any = false;
    const laneTol = COMBAT_DEPTH_BAND * atk.scaleF + 6;
    for (const b of [...bins]) {
      if (b.removed) continue;
      if (Math.abs(b.y - atk.y) > laneTol) continue;
      const dx = (b.x - atk.x) * atk.facing;
      if (dx < -HIT.crateReachBehind * atk.scaleF || dx > hit.range + HIT.crateReachAhead * atk.scaleF) continue;
      this.kickBin(b, atk.facing, atk.y, atk);
      any = true;
    }
    return any;
  }

  kickBin(bin, dir = 1, kickerY = null, attacker = null, speedMul = 1) {
    const bounds = this.world.getFloorBounds?.() ?? null;
    if (!bin.kick(dir, kickerY, bounds, speedMul)) return false;
    bin.kicker = attacker ?? this.world.playerModel;
    this.fx.spark(bin.x, bin.y - 20, true, 0xc8d4e0);
    this.fx.particles("dust", bin.x, bin.y, 5);
    this.fx.sound("binKick");
    this.world.hitstop = Math.max(this.world.hitstop ?? 0, HIT.hitstopPunch);
    this.emit({ type: "bin", action: "kick", target: bin, attacker, dir: Math.sign(dir) || 1, hp: bin.hp });
    return true;
  }

  breakBin(bin) {
    this.fx.spark(bin.x, bin.y - 18, true, 0xc8d4e0);
    this.fx.particles("debris", bin.x, bin.y);
    this.fx.sound("clang");
    this.emit({ type: "bin", action: "break", target: bin });
    this.world.despawn("bin", bin);
    const drop = rng.next() < BIN.lidDropChance ? "lid" : this.lootRoll();
    this.world.spawnPickup(bin.x, bin.y, drop);
  }

  /** Advances kicked trash bins, resolves crowd bowling, crate smashes, parked-car slams & loot drops. */
  updateBins(dt) {
    const bins = this.world.bins;
    if (!bins?.length) return;
    const { enemies, crates, playerModel } = this.world;
    const obstacles = this.getObstacles();
    const minX = (this.world.activeMinX ?? 0) + 22;
    const maxX = (this.world.activeMaxX ?? WORLD_W) - 22;
    const worldMinX = 22;
    const worldMaxX = WORLD_W - 22;

    for (let i = bins.length - 1; i >= 0; i--) {
      const bin = bins[i];
      const prevX = bin.x;
      bin.update(dt);

      if (bin.rolling && bin.fromPlayer) {
        const dir = Math.sign(bin.vx) || 1;
        for (const e of enemies) {
          if (!e.vulnerable || e.z > 28 * e.scaleF || bin.hitIds.has(e.id)) continue;
          const maxXDist = BIN.radius * e.scaleF;
          const maxYDist = COMBAT_DEPTH_BAND * e.scaleF;
          if (Math.abs(e.x - bin.x) > maxXDist || Math.abs(e.y - bin.y) > maxYDist) continue;
          bin.hitIds.add(e.id);
          const owner = bin.kicker ?? playerModel;
          const dmg = Math.round(BIN.dmg * (owner?.power ?? 1));
          const kd = !(e.boss && rng.next() < KNOCKDOWN.bossResist);
          const z = e.z;
          const killed = e.applyHit(dmg, dir, BIN.kb, kd);
          this.recordDamage(e, dmg, owner);
          this.emit({
            type: "hit", source: "bin", kind: "bin", weapon: null,
            attacker: owner, target: e, dmg, z, knockdown: kd, killed,
          });
          this.fx.spark(e.x, e.y - 38 * e.scaleF, true, 0xc8d4e0);
          this.fx.popup(e.x, e.y - 78 * e.scaleF, `-${dmg}`, 0xffb347, 16);
          this.fx.sound("bowling");
          this.fx.particles("puff", e.x, e.y - 36 * e.scaleF);
          this.addSuper(SUPER.gainHeavy, owner);
          this.bumpCombo();
          this.addScore(SCORE.binBowl);
          if (killed) this.onKill(e, owner);
          bin.vx *= 0.84;
          bin.vz = Math.max(bin.vz, 2.0);
        }

        const c = this.findSweptTarget(crates, prevX, bin.x, bin.y, 18);
        if (c) {
          this.hitCrate(c, 2, dir);
        }

        const obs = findSweptPropHit(prevX, bin.x, bin.y, 12, obstacles);
        if (obs) {
          bin.x = dir > 0 ? obs.left - 14 : obs.right + 14;
          bin.vx = 0;
          this.fx.spark(bin.x, bin.y - 22, true, 0xc8d4e0);
          this.fx.sound("clang");
          this.fx.propHit?.(obs.id, dir);
          if (bin.hp <= 0) {
            bin.broken = true;
            bin.removed = true;
          }
        }
      }

      // Only moving bins bounce off zone/world walls; stationary bins stay anchored in their own zones.
      if (!bin.removed && bin.vx !== 0) {
        const leftWall = prevX >= minX ? minX : worldMinX;
        const rightWall = prevX <= maxX ? maxX : worldMaxX;
        if (bin.vx < 0 && bin.x < leftWall) {
          bin.x = leftWall;
          bin.vx = bin.hp <= 0 ? 0 : -bin.vx * 0.35;
          this.fx.sound("clang");
          if (bin.hp <= 0) {
            bin.broken = true;
            bin.removed = true;
          }
        } else if (bin.vx > 0 && bin.x > rightWall) {
          bin.x = rightWall;
          bin.vx = bin.hp <= 0 ? 0 : -bin.vx * 0.35;
          this.fx.sound("clang");
          if (bin.hp <= 0) {
            bin.broken = true;
            bin.removed = true;
          }
        }
      }

      if (bin.removed) {
        this.breakBin(bin);
      }
    }
  }

  /**
   * Interactive Chapter 2 Shawarma / Mangal grill hazard: slamming or throwing an enemy into
   * the glowing counter along the top sidewalk sears them for bonus damage, pops sparks & smoke,
   * and can knock a fresh shawarma onto the street (at most once per grill per wave).
   */
  checkMangalSlam(enemy, slamSpeed, mangals, floorTop) {
    if (!enemy || enemy.isPlayer || !enemy.alive || !mangals?.length) return false;
    if (enemy.mangalCd > 0 || slamSpeed < MANGAL.minSlamSpeed) return false;
    if (enemy.y > floorTop + MANGAL.topBand) return false;

    const zone = mangals.find((m) => enemy.x >= m.left && enemy.x <= m.right);
    if (!zone) return false;

    enemy.mangalCd = MANGAL.cooldown;
    const bounceDir = enemy.kbX !== 0 ? -Math.sign(enemy.kbX) : (enemy.thrownVx !== 0 ? -Math.sign(enemy.thrownVx) : 1);
    const dmg = MANGAL.dmg;
    const wasInvul = enemy.invul;
    enemy.invul = 0;
    const killed = enemy.applyHit(dmg, bounceDir, 4.5, !(enemy.boss && rng.next() < KNOCKDOWN.bossResist));
    enemy.invul = wasInvul;
    enemy.vz = Math.max(enemy.vz, 5.5);
    enemy.z = Math.max(enemy.z, 0.01);
    enemy.y = Math.min(floorTop + MANGAL.topBand + 10, enemy.y + 10);

    const owner = enemy.thrownOwner ?? this.world.playerModel;
    this.recordDamage(enemy, dmg, owner);
    this.addSuper(SUPER.gainHeavy, owner);
    this.bumpCombo();
    this.addScore(MANGAL.score);
    this.game.shake = Math.max(this.game.shake ?? 0, 8);
    this.emit({ type: "mangal", target: enemy, zone: zone.id, dmg, killed });

    this.fx.spark(zone.grillX, zone.grillY, true, 0xff7b24);
    this.fx.particles("burst", enemy.x, enemy.y - 42 * enemy.scaleF, false);
    this.fx.particles("ring", enemy.x, enemy.y, { color: 0xff8a30, scale: 1.9, life: 15, flat: true });
    this.fx.popup(enemy.x, enemy.y - 92 * enemy.scaleF, `${tr("mangalSizzle")} -${dmg}`, 0xff8a30, 17);
    this.fx.sound("sizzle");
    this.fx.mangalFlare?.(zone.id);

    if (!this.world.mangalDropped?.has(zone.id) && rng.next() < MANGAL.shawarmaDropChance) {
      this.world.mangalDropped?.add(zone.id);
      this.world.spawnPickup(enemy.x, floorTop + MANGAL.topBand + 14, "shawarma");
    }
    if (killed) this.onKill(enemy, owner);
    return true;
  }

  /** Pops any intact Kond curb fire hydrant within melee reach. */
  hitHydrantsInReach(atk, hit) {
    const hydrants = this.world.hydrants;
    if (!hydrants?.length || atk.z > HIT.crateMaxZ * atk.scaleF) return false;
    let any = false;
    for (const h of hydrants) {
      if (h.burst) continue;
      if (Math.abs(h.y - atk.y) > HYDRANT.triggerDepth * atk.scaleF) continue;
      const dx = (h.x - atk.x) * atk.facing;
      if (dx < -18 || dx > hit.range + HYDRANT.triggerDistX * atk.scaleF) continue;
      this.triggerHydrant(h, atk);
      any = true;
    }
    return any;
  }

  /** Pops a Kond curb fire hydrant cap and launches a pressurized cyan water geyser. */
  triggerHydrant(h, attacker = null) {
    if (!h || h.burst) return false;
    h.burst = true;
    h.timer = HYDRANT.duration;
    h.hitTick = 0;
    h.owner = attacker ?? this.world.playerModel;
    this.game.shake = Math.max(this.game.shake ?? 0, 7);
    this.world.hitstop = Math.max(this.world.hitstop ?? 0, HIT.hitstopPunch);
    this.fx.spark(h.x, h.y - 26, true, 0x7ef3ff);
    this.fx.particles("ring", h.x, h.y, { color: 0x62e6ff, scale: 2.0, life: 16, flat: true });
    this.fx.popup(h.x, h.y - 78, tr("hydrantGeyser"), 0x7ef3ff, 17);
    this.fx.sound("waterJet");
    this.fx.hydrantBurst?.(h.id, h.x);
    this.emit({ type: "hydrant", action: "burst", id: h.id, x: h.x, y: h.y, attacker: h.owner });
    return true;
  }

  /** Advances active hydrant water jets, blasting & knocking down nearby enemies across the curb lane. */
  updateHydrants(dt) {
    const hydrants = this.world.hydrants;
    if (!hydrants?.length) return;
    const { enemies, playerModel } = this.world;
    for (const h of hydrants) {
      if (!h.burst || h.timer <= 0) continue;
      h.timer = Math.max(0, h.timer - dt);
      h.hitTick -= dt;
      if (h.hitTick > 0) continue;
      h.hitTick = HYDRANT.hitInterval;

      for (const e of enemies) {
        if (!e.vulnerable || e.z > 42 * e.scaleF) continue;
        if (Math.abs(e.x - h.x) > HYDRANT.radiusX * e.scaleF) continue;
        if (e.y > h.y + HYDRANT.depthBand) continue;
        const dir = e.x >= h.x ? 1 : -1;
        const owner = h.owner ?? playerModel;
        const dmg = HYDRANT.dmg;
        const kd = !(e.boss && rng.next() < KNOCKDOWN.bossResist);
        const killed = e.applyHit(dmg, dir, HYDRANT.kb, kd);
        e.vz = Math.max(e.vz, 4.6);
        e.z = Math.max(e.z, 0.01);
        this.recordDamage(e, dmg, owner);
        this.addSuper(SUPER.gainPunch, owner);
        this.bumpCombo();
        this.addScore(HYDRANT.score);
        this.fx.spark(e.x, e.y - 38 * e.scaleF, true, 0x7ef3ff);
        this.fx.popup(e.x, e.y - 76 * e.scaleF, `-${dmg}`, 0x7ef3ff, 16);
        this.fx.particles("puff", e.x, e.y - 32 * e.scaleF);
        this.emit({ type: "hydrant", action: "hit", id: h.id, target: e, attacker: owner, dmg, knockdown: kd, killed });
        if (killed) this.onKill(e, owner);
      }
    }
  }
}
