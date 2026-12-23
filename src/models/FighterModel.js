import { rng } from "../core/Random.js";
import { GRAVITY, JUMP_VEL, BASE_SPEED, CHAR_SCALE, FLOOR_TOP, FLOOR_BOTTOM, WORLD_W } from "../core/Constants.js";
import {
  ATTACKS, AIR_KICK, AI, BOSS_SPECIAL, BOSS_PHASE2, COMBAT_DEPTH_BAND, GRAB, HIT, PARRY, PERKS, RECOIL, RUN, TELEGRAPH, getHero,
} from "../data/combat.js";
import { steerAroundObstacles } from "../systems/obstacles.js";

const DEFAULT_BOUNDS = { top: FLOOR_TOP, bottom: FLOOR_BOTTOM, left: 40, right: WORLD_W - 40 };

let nextId = 1;

export class FighterModel {
  constructor({ x, y, isPlayer = false, scale = 1, hp = 100, speed = 2.4, power = 1, heroId = null }) {
    this.id = nextId++;
    this.label = isPlayer ? "player" : "enemy";
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vz = 0;
    this.vx = 0;
    this.vy = 0;
    this.isPlayer = isPlayer;
    this.heroId = heroId ?? (isPlayer ? "davo" : null);
    this.playerSlot = isPlayer ? 1 : 0; // 1 = P1, 2 = P2, 0 = enemy
    this.coopDown = false;
    this.reviveProgress = 0;
    this.scaleF = scale * CHAR_SCALE;
    this.hp = hp;
    this.maxHp = hp;
    this.speed = speed;
    this.power = power;
    this.baseSpeed = null;
    this.basePower = null;
    this.facing = isPlayer ? 1 : -1;

    this.state = "idle"; // idle | walk | run | grab | grabbed | telegraph | attack | recoil | hurt | roll | down | rise | dead
    this.t = Math.floor(x % 60); // Desync animation loops
    this.attackKind = null;
    this.attackTimer = 0;
    this.telegraphKind = null; // null | lunge | shoot | charge | sweep | toss | burst
    this.telegraphTimer = 0;
    this.telegraphDur = 0;
    this.recoilKind = null;
    this.recoilTimer = 0;
    this.hitDone = false;
    this.airKick = false;
    this.cooldown = 0;
    this.hurtTimer = 0;
    this.downTimer = 0;
    this.otgHit = false;
    this.riseTimer = 0;
    this.deadTimer = 0;
    this.flash = 0;
    this.blockFlash = 0;
    this.parryWindow = 0; // Active lid snap-turn parry frames
    this.invul = 0; // Mercy invulnerability frames (player only)
    this.kbX = 0;

    // Sprint (double-tap horizontal)
    this.running = false;
    this.runDir = 0;
    this.lastTapDir = 0;
    this.lastTapTimer = 0;

    // Auto-clinch grab & bowling-pin throw flight
    this.grabTarget = null;
    this.grabbedBy = null;
    this.grabTimer = 0;
    this.grabKnees = 0;
    this.grabKneeTimer = 0;
    this.grabThrowTimer = 0;
    this.grabCd = 0;
    this.thrownVx = 0;
    this.thrownByPlayer = false;
    this.thrownHitIds = null;

    // Combo chain (player): J,J,J — third hit becomes a hook
    this.chain = 0;
    this.chainWindow = 0;
    this.rollTimer = 0;
    this.rollCd = 0;
    this.rollDirX = 1;
    this.rollDirY = 0;
    // Landing feedback (view squash + one-shot dust burst)
    this.peakZ = 0;
    this.justLanded = 0;
    this.landedBurst = false;
    this.superSpin = 0;
    this.archetype = null; // null | rusher | grappler | shielder
    this.lungeMul = 1;
    this.enraged = false;
    this.moveX = 0;
    this.moveY = 0;
    this.removed = false;

    this.boss = false;
    this.bossId = null; // null | gago | mado | vacho
    this.specialCd = 0;
    this.escapeCd = 0;
    this.mangalCd = 0;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.gunner = false;
    this.dummy = false;
    this.weaponScale = 1.0;
    this.aiCool = 0;
    this.shootCd = 0;
    this.triggerShoot = false;
    this.triggerThrow = null;
    this.triggerSweepWave = false;
    this.aiTimer = 0;
    this.aiSide = rng.next() < 0.5 ? -1 : 1;
    this.aiOffY = 0;
    this.aiSlot = 1;      // 1 = active attacker slot, 0 = holding/circling crowd slot
    this.aiOrbitY = 0;

    this.weapon = null;
    this.perks = new Set();
    this.idleFrames = 0;  // players: time since their controls were last touched
  }

  hasPerk(id) {
    return this.perks?.has(id) ?? false;
  }

  setWeapon(weapon) {
    this.weapon = weapon;
  }

  get alive() {
    return this.state !== "dead";
  }

  get vulnerable() {
    if (!this.alive || this.invul > 0 || this.state === "rise" || this.state === "roll") return false;
    // a downed enemy is safe on the ground, but airborne they can be JUGGLED; players cannot be air-juggled
    if (this.state === "down") return !this.isPlayer && this.z > 8;
    return true;
  }

  get canAct() {
    return this.z <= 0 && (this.state === "idle" || this.state === "walk" || this.state === "run") && this.cooldown <= 0;
  }

  /** True during active lid-bash startup or a fresh snap-turn toward a frontal threat. */
  isParrying() {
    if (!this.isPlayer || !this.alive || !this.weapon?.def?.shield) return false;
    if (this.state === "down" || this.state === "hurt" || this.state === "rise" || this.state === "roll") return false;
    if (this.parryWindow > 0) return true;
    const swingWin = PARRY.swingWindow + (this.hasPerk("parryMaster") ? PERKS.parryExtraFrames : 0);
    return this.state === "attack"
      && (this.attackKind === "punch" || this.attackKind === "hook")
      && this.attackTimer <= swingWin;
  }

  resetSprint() {
    this.running = false;
    this.runDir = 0;
    this.lastTapDir = 0;
    this.lastTapTimer = 0;
  }

  /** Feeds a single horizontal press edge (+1 / -1) for double-tap sprint detection. */
  feedTap(dir) {
    if (!this.isPlayer || !dir) return false;
    if (this.z > 0 || !["idle", "walk", "run"].includes(this.state)) {
      this.lastTapDir = 0;
      this.lastTapTimer = 0;
      return false;
    }
    if (this.lastTapDir === dir && this.lastTapTimer > 0) {
      this.running = true;
      this.runDir = dir;
      this.facing = dir;
      this.lastTapDir = 0;
      this.lastTapTimer = 0;
      return true;
    }
    this.lastTapDir = dir;
    this.lastTapTimer = RUN.doubleTapWindow;
    return false;
  }

  /** Symmetrically clears both sides of a clinch grab (safe to call on holder or victim). */
  releaseGrab(cooldown = GRAB.breakCooldown) {
    if (this.grabTarget) {
      const victim = this.grabTarget;
      this.grabTarget = null;
      if (victim.grabbedBy === this) victim.grabbedBy = null;
      if (victim.state === "grabbed") victim.state = "idle";
      victim.grabTimer = 0;
      victim.grabCd = Math.max(victim.grabCd, cooldown);
      if (this.state === "grab") this.state = "idle";
      this.grabTimer = 0;
      this.grabKnees = 0;
      this.grabKneeTimer = 0;
      this.grabCd = Math.max(this.grabCd, cooldown);
    }
    if (this.grabbedBy) {
      const holder = this.grabbedBy;
      this.grabbedBy = null;
      if (holder.grabTarget === this) holder.grabTarget = null;
      if (holder.state === "grab") holder.state = "idle";
      holder.grabTimer = 0;
      holder.grabKnees = 0;
      holder.grabKneeTimer = 0;
      holder.grabCd = Math.max(holder.grabCd, cooldown);
      if (this.state === "grabbed") this.state = "idle";
      this.grabTimer = 0;
      this.grabCd = Math.max(this.grabCd, cooldown);
    }
  }

  setMove(dx, dy) {
    this.moveX = dx;
    this.moveY = dy;
  }

  get hurtbox() {
    return {
      rx: 16 * this.scaleF,
      ry: 9 * this.scaleF,
      h: 88 * this.scaleF,
    };
  }

  jump() {
    if (this.z > 0) return false;
    if (this.state !== "idle" && this.state !== "walk" && this.state !== "run") return false;
    this.resetSprint();
    this.vz = JUMP_VEL;
    this.z = 0.01;
    return true;
  }

  /** Internal attack start (used by both tryAttack and telegraph completion). */
  beginAttack(kind) {
    this.state = "attack";
    this.attackKind = kind;
    this.attackTimer = 0;
    this.hitDone = false;
  }

  tryAttack(kind) {
    const cur = this.state === "attack" ? ATTACKS[this.attackKind] : null;
    const canCancel = Boolean(
      this.isPlayer && this.state === "attack" && this.hitDone && cur?.cancelFrom
      && this.attackTimer >= cur.cancelFrom && (kind === "punch" || kind === "kick")
    );
    if (!this.canAct && !canCancel) return false;
    const wasRunning = this.state === "run" || this.running;
    this.resetSprint();

    if (this.isPlayer && kind === "punch" && wasRunning && (!this.weapon || this.weapon.def?.melee)) {
      this.chain = 0;
      this.beginAttack("blitz");
      return true;
    }

    // player punch strings chain into a hook on the 3rd press (including cancel windows)
    if (this.isPlayer && kind === "punch") {
      const cancelingFromPunch = canCancel && this.attackKind === "punch";
      this.chain = (this.chainWindow > 0 || cancelingFromPunch) ? this.chain + 1 : 0;
      if (this.chain >= 2) {
        kind = "hook";
        this.chain = -1; // next punch restarts the string
      }
    } else if (this.isPlayer) {
      this.chain = 0;
    }
    this.beginAttack(kind);
    return true;
  }

  /** Interruptible wind-up cue before a dangerous enemy or boss move. */
  startTelegraph(kind, duration) {
    this.state = "telegraph";
    this.telegraphKind = kind;
    this.telegraphTimer = duration;
    this.telegraphDur = duration;
    this.attackKind = null;
    this.hitDone = true;
  }

  clearPendingActions() {
    this.telegraphKind = null;
    this.telegraphTimer = 0;
    this.telegraphDur = 0;
    this.burstLeft = 0;
    this.burstTimer = 0;
    this.triggerShoot = false;
    this.triggerThrow = null;
  }

  tryRoll({ force = false, dirX = null } = {}) {
    // Allow 1-3 frame jump-takeoff cancel so simultaneous Jump+Throw (R1) chords roll cleanly
    const earlyJump = this.z > 0 && this.z <= 18 && this.vz > 0 && !this.airKick;
    if (!force && ((this.z > 0 && !earlyJump) || this.rollCd > 0)) return false;
    if (!force && this.state !== "idle" && this.state !== "walk" && this.state !== "run") return false;
    if (earlyJump) {
      this.z = 0;
      this.vz = 0;
    }
    this.resetSprint();
    this.state = "roll";
    this.rollTimer = 14;
    const baseRollCd = this.isPlayer ? getHero(this.heroId).rollCd : 42;
    this.rollCd = this.isPlayer && this.hasPerk("alleyRunner") ? Math.min(baseRollCd, PERKS.quickRollCd) : baseRollCd;
    this.rollDirX = dirX !== null ? Math.sign(dirX) || this.facing : (this.moveX !== 0 ? Math.sign(this.moveX) : this.facing);
    this.rollDirY = dirX !== null ? 0 : (this.moveY !== 0 ? Math.sign(this.moveY) : 0);
    this.facing = this.rollDirX;
    this.invul = force ? 14 : 16;
    return true;
  }

  /** Shooting / throwing pose: no lunge, no hit, doesn't feed the punch chain. */
  startRecoil(kind) {
    this.resetSprint();
    this.state = "recoil";
    this.recoilKind = kind;
    this.recoilTimer = RECOIL[kind];
    this.attackKind = null;
    this.hitDone = true;
  }

  /** Revives a downed co-op teammate back into action with wake-up invulnerability. */
  revive(hpFraction = 0.45) {
    this.coopDown = false;
    this.reviveProgress = 0;
    this.removed = false;
    this.deadTimer = 0;
    this.hp = Math.max(1, Math.round(this.maxHp * hpFraction));
    this.state = "rise";
    this.riseTimer = 0;
    this.invul = 65;
    this.flash = 0;
    this.kbX = 0;
  }

  /** Immediate death regardless of invulnerability or knockdown (studio, kill-all). */
  kill() {
    this.clearPendingActions();
    this.releaseGrab(0);
    this.resetSprint();
    this.thrownVx = 0;
    this.thrownByPlayer = false;
    this.thrownHitIds = null;
    this.hp = 0;
    this.state = "dead";
    this.deadTimer = 0;
    this.vz = Math.max(this.vz, 3);
    this.z = Math.max(this.z, 0.01);
  }

  tryAirKick() {
    if (this.z <= 0 || this.airKick) return false;
    this.airKick = true;
    this.hitDone = false;
    return true;
  }

  getActiveHit() {
    if (this.airKick && !this.hitDone && this.z > 4) {
      return {
        range: AIR_KICK.range * this.scaleF,
        dmg: Math.round(AIR_KICK.dmg * this.power),
        kb: AIR_KICK.kb,
        kind: "kick",
        knockdown: true,
      };
    }
    if (this.state !== "attack" || this.hitDone) return null;
    const a = ATTACKS[this.attackKind];
    if (this.attackTimer < a.from || this.attackTimer > a.to) return null;
    
    let { range, dmg, kb } = a;
    const w = this.weapon;
    const isMeleeWeapon = Boolean(w && w.def && w.def.melee && (this.attackKind === "punch" || this.attackKind === "hook"));
    if (isMeleeWeapon) {
      const hookBonus = this.attackKind === "hook" ? Math.max(0, ATTACKS.hook.dmg - ATTACKS.punch.dmg) : 0;
      range = w.def.range;
      dmg = w.def.dmg + hookBonus;
      kb = this.attackKind === "hook" ? Math.max(w.def.kb, a.kb) : w.def.kb;
    }
    if (this.isPlayer && this.hasPerk("ironFist") && (this.attackKind === "hook" || this.attackKind === "blitz")) {
      dmg *= PERKS.heavyHookDmgMul;
    }
    if (this.boss && this.bossId === "mado" && this.enraged && this.attackKind === "sweep") {
      range += BOSS_PHASE2.madoEnragedSweepBonus;
    }
    return {
      range: range * this.scaleF,
      dmg: Math.round(dmg * this.power),
      kb,
      kind: this.attackKind,
      knockdown: Boolean(a.knockdown),
      extraLane: a.extraLane || 0,
      weapon: isMeleeWeapon ? w : null,
    };
  }

  applyHit(dmg, dir, kb, knockdown = false, { keepGrab = false } = {}) {
    if (!this.vulnerable) return false;
    this.clearPendingActions();
    this.resetSprint();
    // airborne juggle: keep them floating, no state change
    if (this.state === "down" && this.z > 8) {
      this.hp -= dmg;
      this.flash = 8;
      this.vz = Math.max(this.vz, 4.2);
      this.kbX = dir * kb * 0.6;
      this.downTimer = 0;
      if (this.hp <= 0) {
        this.state = "dead";
        this.deadTimer = 0;
        return true;
      }
      return false;
    }

    // Clinch knee hit that keeps the victim locked in the grab (when surviving)
    if (keepGrab && this.state === "grabbed" && this.hp - dmg > 0) {
      this.hp -= dmg;
      this.flash = 8;
      return false;
    }

    // Any normal hit or lethal blow breaks grab symmetrically
    if (this.grabTarget || this.grabbedBy) {
      this.releaseGrab(GRAB.breakCooldown);
    }

    this.hp -= dmg;
    this.flash = 8;
    this.kbX = dir * kb;

    if (this.hp <= 0) {
      this.state = "dead";
      this.deadTimer = 0;
      this.vz = Math.max(this.vz, 3); // Pop up on death blow
      this.z = Math.max(this.z, 0.01);
      return true;
    }
    if (knockdown) {
      this.state = "down";
      this.downTimer = 0;
      this.otgHit = false;
      this.vz = 5;
      this.z = Math.max(this.z, 0.01);
      this.kbX = dir * kb * 1.3;
      this.airKick = false;
      if (this.isPlayer) this.invul = Math.max(this.invul, 35);
      return false;
    }
    this.state = "hurt";
    this.hurtTimer = 13;
    if (this.isPlayer) this.invul = 35; // Mercy frames against gang stunlock
    return false;
  }

  /** Reach at which this fighter's punch would land on `target` (mirrors CombatSystem.resolveHits). */
  punchReach(target) {
    return ATTACKS.punch.range * this.scaleF + target.hurtbox.rx * HIT.reachAhead;
  }

  updateAI(dt, playerModel, otherEnemies, bounds = DEFAULT_BOUNDS, obstacles = []) {
    if (!this.alive || !playerModel || !playerModel.alive) return;
    if (this.dummy || this.archetype === "dummy") {
      this.setMove(0, 0);
      return;
    }
    if (this.state !== "idle" && this.state !== "walk") return;

    this.aiTimer -= dt;
    if (this.specialCd > 0) this.specialCd -= dt;
    if (this.escapeCd > 0) this.escapeCd -= dt;
    const isHolding = !this.boss && !this.gunner && this.aiSlot === 0;
    if (this.aiTimer <= 0) {
      this.aiTimer = AI.retargetMin + rng.next() * AI.retargetRange;
      if (this.boss || this.gunner) {
        this.aiSide = this.x >= playerModel.x ? 1 : -1;
        if (!this.gunner && rng.next() < AI.flipSideChance) this.aiSide *= -1;
      }
      this.aiOffY = (rng.next() - 0.5) * AI.laneJitter * this.scaleF;
    }

    const pdx = playerModel.x - this.x;
    const laneDiff = Math.abs(playerModel.y - this.y);
    const reach = this.archetype === "rusher" ? AI.rusherReach * this.scaleF : this.punchReach(playerModel);
    const attackLane = COMBAT_DEPTH_BAND * Math.min(this.scaleF, playerModel.scaleF) * AI.attackLaneFactor;
    // Close enough to swing: stop drifting off the player's lane so the swing can land.
    const engaged = !this.gunner && !isHolding && Math.abs(pdx) < reach;

    const standoff = this.gunner
      ? AI.gunnerStandoff
      : (isHolding ? AI.flankOrbitX : (this.boss ? AI.bossStandoff : AI.standoff)) * this.scaleF;
    const laneOffset = isHolding ? this.aiOrbitY : (this.gunner || engaged ? 0 : this.aiOffY);
    const tx = Math.max(bounds.left, Math.min(bounds.right, playerModel.x + this.aiSide * standoff));
    const ty = Math.max(bounds.top, Math.min(bounds.bottom, playerModel.y + laneOffset));
    const dx = tx - this.x, dy = ty - this.y;

    let mx = 0, my = 0;
    if (Math.abs(dx) > AI.deadzoneX) mx = Math.sign(dx);
    if (Math.abs(dy) > AI.deadzoneY) my = Math.sign(dy);

    for (const o of otherEnemies) {
      if (o === this || !o.alive) continue;
      const sx = this.x - o.x, sy = this.y - o.y;
      if (Math.abs(sx) < AI.separationX && Math.abs(sy) < AI.separationY) {
        mx += Math.sign(sx || 1) * AI.separationPush;
        my += Math.sign(sy || 1) * AI.separationPush;
      }
    }
    const hb = this.hurtbox;
    const steered = steerAroundObstacles(this.x, this.y, tx, mx, my, hb.rx, hb.ry, obstacles, bounds);
    this.setMove(Math.max(-1, Math.min(1, steered.mx)), Math.max(-1, Math.min(1, steered.my)));
    // Waiting crowd enemies always square up facing Davo while circling
    if (isHolding && Math.abs(steered.mx) < 0.05 && pdx !== 0) {
      this.facing = Math.sign(pdx);
    }

    if (this.boss && this.bossId && this.specialCd <= 0 && this.cooldown <= 0 && Math.abs(pdx) <= BOSS_SPECIAL.maxRange) {
      if (this.tryBossSpecial(pdx, laneDiff, bounds)) return;
    }

    if (this.gunner) {
      this.shootCd -= dt;
      if (this.shootCd <= 0 && laneDiff < AI.shootLane * this.scaleF && Math.abs(pdx) > AI.shootMinDistance) {
        this.facing = Math.sign(pdx) || this.facing;
        this.shootCd = AI.shootCooldownMin + rng.next() * AI.shootCooldownRange;
        this.startTelegraph("shoot", TELEGRAPH.gunner);
      } else if (Math.abs(pdx) < this.punchReach(playerModel) && laneDiff < attackLane && this.cooldown <= 0) {
        // close-range pistol whip
        this.facing = Math.sign(pdx) || this.facing;
        this.tryAttack("punch");
      }
    } else if (!isHolding && Math.abs(pdx) < reach && laneDiff < attackLane && this.cooldown <= 0) {
      this.facing = Math.sign(pdx) || this.facing;
      if (this.archetype === "rusher") {
        this.startTelegraph("lunge", TELEGRAPH.rusher);
      } else {
        const kind =
          this.archetype === "grappler" ? "kick"
          : rng.next() < AI.punchChance ? "punch" : "kick";
        this.tryAttack(kind);
      }
    }
  }

  /** Distinct chapter boss signature moves: Gago charge, Mado sweep/bottle fan, Vacho burst/escape/charge. */
  tryBossSpecial(pdx, laneDiff, bounds = DEFAULT_BOUNDS) {
    const absX = Math.abs(pdx);
    const cd = this.enraged ? BOSS_SPECIAL.enragedCooldown : BOSS_SPECIAL.cooldown;
    const laneTol = 42 * this.scaleF;
    const facing = Math.sign(pdx) || this.facing;

    if (this.bossId === "gago") {
      if (absX >= BOSS_SPECIAL.chargeMinDist && absX <= BOSS_SPECIAL.chargeMaxDist && laneDiff < laneTol) {
        this.facing = facing;
        this.specialCd = cd;
        this.startTelegraph("charge", TELEGRAPH.boss);
        return true;
      }
    } else if (this.bossId === "mado") {
      if (absX <= BOSS_SPECIAL.sweepMaxDist && laneDiff < laneTol) {
        this.facing = facing;
        this.specialCd = cd;
        this.startTelegraph("sweep", TELEGRAPH.boss);
        return true;
      }
      if (absX > BOSS_SPECIAL.sweepMaxDist && laneDiff < 32 * this.scaleF) {
        this.facing = facing;
        this.specialCd = cd;
        this.startTelegraph("toss", TELEGRAPH.boss);
        return true;
      }
    } else if (this.bossId === "vacho") {
      // Phase 2: cornered enraged Sev Vacho executes a tactical evasive roll toward center arena
      if (this.enraged && this.escapeCd <= 0 && absX < BOSS_PHASE2.vachoEscapeTriggerDist) {
        const distL = this.x - bounds.left;
        const distR = bounds.right - this.x;
        if (Math.min(distL, distR) < BOSS_PHASE2.vachoEscapeEdge) {
          const away = distL <= distR ? 1 : -1;
          this.tryRoll({ force: true, dirX: away });
          this.escapeCd = BOSS_PHASE2.vachoEscapeCd;
          this.specialCd = 26;
          return true;
        }
      }
      if (absX >= BOSS_SPECIAL.burstMinDist && laneDiff < 28 * this.scaleF) {
        this.facing = facing;
        this.specialCd = cd;
        this.startTelegraph("burst", TELEGRAPH.boss);
        return true;
      }
      if (absX < BOSS_SPECIAL.burstMinDist && laneDiff < laneTol) {
        this.facing = facing;
        this.specialCd = cd;
        this.startTelegraph("charge", Math.max(12, TELEGRAPH.boss - 4));
        return true;
      }
    }
    return false;
  }

  /** Executes the move whose telegraph wind-up just completed. */
  finishTelegraph() {
    const kind = this.telegraphKind;
    this.telegraphKind = null;
    this.telegraphTimer = 0;
    this.telegraphDur = 0;
    if (kind === "lunge") {
      this.beginAttack("punch");
    } else if (kind === "charge" || kind === "sweep") {
      this.beginAttack(kind);
      if (kind === "sweep" && this.bossId === "mado" && this.enraged) {
        this.triggerSweepWave = true;
      }
    } else if (kind === "shoot") {
      this.state = "idle";
      this.triggerShoot = true;
    } else if (kind === "toss") {
      this.state = "idle";
      this.triggerThrow = this.bossId === "mado" && this.enraged ? "bottleFan" : "bottle";
    } else if (kind === "burst") {
      this.state = "idle";
      const total = this.enraged ? BOSS_SPECIAL.enragedBurstShots : BOSS_SPECIAL.burstShots;
      this.burstLeft = Math.max(0, total - 1);
      this.burstTimer = BOSS_SPECIAL.burstGap;
      this.triggerShoot = true;
    } else {
      this.state = "idle";
    }
  }

  update(dt) {
    this.t += dt;
    if (this.cooldown > 0) this.cooldown -= dt;
    if (this.mangalCd > 0) this.mangalCd = Math.max(0, this.mangalCd - dt);
    if (this.flash > 0) this.flash -= dt;
    if (this.blockFlash > 0) this.blockFlash -= dt;
    if (this.parryWindow > 0) this.parryWindow = Math.max(0, this.parryWindow - dt);
    if (this.invul > 0) this.invul -= dt;
    if (this.chainWindow > 0) this.chainWindow -= dt;
    if (this.rollCd > 0) this.rollCd -= dt;
    if (this.justLanded > 0) this.justLanded -= dt;
    if (this.superSpin > 0) this.superSpin -= dt;
    if (this.lastTapTimer > 0) {
      this.lastTapTimer -= dt;
      if (this.lastTapTimer <= 0) this.lastTapDir = 0;
    }
    if (this.grabCd > 0) this.grabCd -= dt;
    if (this.grabKneeTimer > 0) this.grabKneeTimer -= dt;
    if (this.grabThrowTimer > 0) this.grabThrowTimer -= dt;

    this.x += this.kbX * dt;
    this.kbX *= Math.pow(0.86, dt);

    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dt;
      this.vz -= GRAVITY * dt;
      this.peakZ = Math.max(this.peakZ, this.z);
      if (this.z <= 0) {
        this.z = 0;
        this.vz = 0;
        if (this.peakZ > 14) {
          this.justLanded = 9; // squash trigger
          this.landedBurst = true; // one-shot dust trigger
        }
        this.peakZ = 0;
        if (this.airKick) {
          this.airKick = false;
          this.cooldown = Math.max(this.cooldown, 8);
        }
      }
    }

    switch (this.state) {
      case "idle":
      case "walk":
      case "run": {
        const moving = this.moveX !== 0 || this.moveY !== 0;
        if (this.moveX !== 0) {
          const nextFacing = Math.sign(this.moveX);
          if (this.isPlayer && this.weapon?.def?.shield && nextFacing !== this.facing) {
            this.parryWindow = PARRY.turnWindow + (this.hasPerk("parryMaster") ? PERKS.parryExtraFrames : 0);
          }
          this.facing = nextFacing;
        }
        if (this.running && (this.moveX !== this.runDir || this.z > 0)) {
          this.running = false;
          this.runDir = 0;
        }
        const diag = this.moveX !== 0 && this.moveY !== 0 ? 0.72 : 1;

        if (moving) {
          const airFactor = this.z > 0 ? 0.45 : 1.0;
          const runCap = (this.baseSpeed ?? BASE_SPEED) * RUN.maxSpeedMul;
          const moveSpeed = this.running ? Math.min(this.speed * RUN.speedMul, runCap) : this.speed;
          const txv = this.moveX * moveSpeed * diag * airFactor;
          const tyv = this.moveY * this.speed * 0.7 * diag * airFactor;
          const ease = Math.min(1, 0.32 * dt);
          this.vx += (txv - this.vx) * ease;
          this.vy += (tyv - this.vy) * ease;
          this.state = this.running ? "run" : "walk";
        } else {
          // Crisper deceleration when stopping — eliminates ice-skating idle
          const decelEase = Math.min(1, 0.48 * dt);
          this.vx += (0 - this.vx) * decelEase;
          this.vy += (0 - this.vy) * decelEase;
          if (Math.abs(this.vx) < 0.15) this.vx = 0;
          if (Math.abs(this.vy) < 0.15) this.vy = 0;
          this.state = (this.vx !== 0 || this.vy !== 0) ? "walk" : "idle";
        }

        this.x += this.vx * dt;
        this.y += this.vy * dt;
        break;
      }
      case "grab": {
        this.vx = 0;
        this.vy = 0;
        if (!this.grabTarget || !this.grabTarget.alive || this.grabTarget.state !== "grabbed") {
          this.releaseGrab(GRAB.breakCooldown);
          break;
        }
        this.grabTimer -= dt;
        if (this.grabTimer <= 0) this.releaseGrab(GRAB.breakCooldown);
        break;
      }
      case "grabbed": {
        this.vx = 0;
        this.vy = 0;
        if (!this.grabbedBy || !this.grabbedBy.alive || this.grabbedBy.state !== "grab") {
          this.releaseGrab(GRAB.breakCooldown);
        }
        break;
      }
      case "telegraph": {
        this.vx *= Math.pow(0.75, dt);
        this.vy *= Math.pow(0.75, dt);
        this.telegraphTimer -= dt;
        if (this.telegraphTimer <= 0) this.finishTelegraph();
        break;
      }
      case "attack": {
        this.vx *= Math.pow(0.8, dt);
        this.vy *= Math.pow(0.8, dt);
        this.attackTimer += dt;
        const a = ATTACKS[this.attackKind];
        if (this.attackTimer >= a.from && this.attackTimer <= a.to) {
          const bossLungeMul = this.boss && this.bossId === "gago" && this.enraged && this.attackKind === "charge"
            ? BOSS_PHASE2.gagoChargeLungeMul : 1;
          this.x += this.facing * a.lunge * this.lungeMul * bossLungeMul * dt;
        }
        if (this.attackTimer >= a.dur) {
          this.state = "idle";
          this.cooldown = this.isPlayer ? getHero(this.heroId).attackCd : (this.aiCool || AI.cooldownBase) + rng.next() * AI.cooldownRange;
          // open the chain window so the next J continues the string
          if (this.isPlayer && (this.attackKind === "punch" || this.attackKind === "hook")) {
            this.chainWindow = 24;
          }
        }
        break;
      }
      case "recoil": {
        this.vx *= Math.pow(0.8, dt);
        this.vy *= Math.pow(0.8, dt);
        if (this.recoilKind === "shoot" && this.burstLeft > 0) {
          this.burstTimer -= dt;
          if (this.burstTimer <= 0) {
            this.burstLeft--;
            this.burstTimer = BOSS_SPECIAL.burstGap;
            this.triggerShoot = true;
            break;
          }
        }
        this.recoilTimer -= dt;
        if (this.recoilTimer <= 0) {
          this.state = "idle";
          this.cooldown = this.isPlayer ? RECOIL.playerCooldown : RECOIL.enemyCooldown;
        }
        break;
      }
      case "roll": {
        this.rollTimer -= dt;
        const rollSpeed = this.boss ? BOSS_PHASE2.vachoRollSpeed : 5.4;
        this.x += this.rollDirX * rollSpeed * dt;
        this.y += this.rollDirY * 2.2 * dt;
        if (this.rollTimer <= 0) this.state = "idle";
        break;
      }
      case "hurt": {
        this.vx *= Math.pow(0.7, dt);
        this.vy *= Math.pow(0.7, dt);
        this.hurtTimer -= dt;
        if (this.hurtTimer <= 0) this.state = "idle";
        break;
      }
      case "down": {
        this.vx = 0;
        this.vy = 0;
        const airborne = this.z > 0;
        if (airborne && this.thrownVx !== 0) {
          this.x += this.thrownVx * dt;
        }
        if (!airborne) {
          if (this.thrownVx !== 0 || this.thrownByPlayer) {
            this.thrownVx = 0;
            this.thrownByPlayer = false;
            this.thrownHitIds = null;
            this.landedBurst = true;
          }
          this.downTimer += dt;
        } else {
          this.downTimer = Math.min(this.downTimer + dt, 9);
        }
        if (!airborne && this.downTimer > 42) {
          this.state = "rise";
          this.riseTimer = 0;
          this.otgHit = false;
        }
        break;
      }
      case "rise": {
        this.riseTimer += dt;
        if (this.riseTimer >= 18) {
          this.state = "idle";
          if (this.isPlayer) this.invul = 30; // Wake-up protection
        }
        break;
      }
      case "dead": {
        if (this.z > 0 && this.thrownVx !== 0) {
          this.x += this.thrownVx * dt;
        } else if (this.z <= 0 && (this.thrownVx !== 0 || this.thrownByPlayer)) {
          this.thrownVx = 0;
          this.thrownByPlayer = false;
          this.thrownHitIds = null;
        }
        if (!this.coopDown) {
          this.deadTimer += dt;
          if (this.deadTimer > 85) this.removed = true;
        }
        break;
      }
    }

    this.moveX = 0;
    this.moveY = 0;
  }
}

/** Picks the closest living player to `enemy` deterministically (for 2P co-op targeting). */
export function nearestAlivePlayer(enemy, playersOrSingle) {
  if (!playersOrSingle) return null;
  if (!Array.isArray(playersOrSingle)) return playersOrSingle.alive ? playersOrSingle : null;
  let best = null;
  let bestDist = Infinity;
  for (const p of playersOrSingle) {
    if (!p || !p.alive) continue;
    const d = Math.hypot(enemy.x - p.x, (enemy.y - p.y) * 1.6);
    if (d < bestDist || (d === bestDist && p.id < (best?.id ?? Infinity))) {
      best = p;
      bestDist = d;
    }
  }
  return best;
}

function assignSlotsForTarget(eligible, playerModel, bounds, maxActive) {
  const leftPinned = playerModel.x - bounds.left < 90;
  const rightPinned = bounds.right - playerModel.x < 90;

  eligible.sort((a, b) => {
    const da = Math.hypot(a.x - playerModel.x, (a.y - playerModel.y) * 1.6);
    const db = Math.hypot(b.x - playerModel.x, (b.y - playerModel.y) * 1.6);
    return da - db || a.id - b.id;
  });

  let activeLeft = 0;
  let activeRight = 0;
  const perSideCap = Math.max(1, Math.ceil(maxActive / 2));

  for (let i = 0; i < eligible.length; i++) {
    const e = eligible[i];
    const naturalSide = e.x >= playerModel.x ? 1 : -1;
    if (i < maxActive) {
      e.aiSlot = 1;
      e.aiOrbitY = 0;
      let side = naturalSide;
      if (leftPinned) side = 1;
      else if (rightPinned) side = -1;
      else if (side === -1 && activeLeft >= perSideCap) side = 1;
      else if (side === 1 && activeRight >= perSideCap) side = -1;
      e.aiSide = side;
      if (side === -1) activeLeft++;
      else activeRight++;
    } else {
      e.aiSlot = 0;
      const rank = i - maxActive;
      const side = leftPinned ? 1 : rightPinned ? -1 : (rank % 2 === 0 ? -naturalSide : naturalSide);
      e.aiSide = side;
      e.aiOrbitY = (rank % 2 === 0 ? -1 : 1) * AI.flankOrbitY * e.scaleF;
    }
  }
}

/**
 * Assigns deterministic Streets-of-Rage flanking attack slots to melee enemies each frame:
 * at most `AI.maxAttackers` non-boss melee fighters engage each living player directly
 * (splitting left & right flanks), while extra enemies orbit at `AI.flankOrbitX`. Zero RNG calls.
 */
export function assignAttackSlots(enemies, playersOrSingle, bounds = DEFAULT_BOUNDS) {
  if (!playersOrSingle || !enemies?.length) return;
  const alivePlayers = Array.isArray(playersOrSingle)
    ? playersOrSingle.filter((p) => p && p.alive)
    : (playersOrSingle.alive ? [playersOrSingle] : []);
  if (!alivePlayers.length) return;

  const maxActive = Math.max(1, Math.round(AI.maxAttackers ?? 2));
  const groups = new Map(alivePlayers.map((p) => [p, []]));
  for (const e of enemies) {
    if (!e || !e.alive || e.dummy || e.archetype === "dummy") continue;
    if (e.boss || e.gunner) {
      e.aiSlot = 1;
      e.aiOrbitY = 0;
      continue;
    }
    if (e.state === "down" || e.state === "grabbed" || e.state === "rise") {
      e.aiSlot = 0;
      continue;
    }
    const target = alivePlayers.length === 1 ? alivePlayers[0] : nearestAlivePlayer(e, alivePlayers);
    if (target) groups.get(target).push(e);
  }
  for (const [player, list] of groups) {
    if (list.length) assignSlotsForTarget(list, player, bounds, maxActive);
  }
}
