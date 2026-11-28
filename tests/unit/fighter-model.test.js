import { test } from "node:test";
import assert from "node:assert/strict";
import { ATTACKS, WEAPONS, TELEGRAPH, BOSS_SPECIAL, AI } from "../../src/data/combat.js";
import { assignAttackSlots } from "../../src/models/FighterModel.js";
import { fighter } from "./helpers.js";

test("third punch inside the chain window becomes a hook", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true });
  const kinds = [];
  for (let i = 0; i < 3; i++) {
    assert.ok(p.tryAttack("punch"));
    kinds.push(p.attackKind);
    while (p.state === "attack") p.update(1);
    p.cooldown = 0;
  }
  assert.deepEqual(kinds, ["punch", "punch", "hook"]);
});

test("hits are only active inside the attack's active frames", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true });
  p.tryAttack("kick");
  const active = [];
  for (let t = 0; t < ATTACKS.kick.dur; t++) {
    p.attackTimer = t;
    if (p.getActiveHit()) active.push(t);
  }
  assert.equal(active[0], ATTACKS.kick.from);
  assert.equal(active.at(-1), ATTACKS.kick.to);
});

test("a melee weapon replaces punch range and damage", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true, weapon: { kind: "stick", def: WEAPONS.stick, uses: 3 } });
  p.tryAttack("punch");
  p.attackTimer = ATTACKS.punch.from;
  const hit = p.getActiveHit();
  assert.equal(hit.dmg, WEAPONS.stick.dmg);
  assert.equal(hit.weapon.kind, "stick");
});

test("vulnerability: rolling and grounded knockdown are safe, airborne knockdown can be juggled", () => {
  const f = fighter({ x: 0, y: 470 });
  assert.ok(f.vulnerable);
  f.state = "roll";
  assert.ok(!f.vulnerable);
  f.state = "down";
  f.z = 0;
  assert.ok(!f.vulnerable);
  f.z = 12;
  assert.ok(f.vulnerable);
});

test("player gets mercy frames when hurt; lethal damage kills", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true, hp: 20 });
  assert.equal(p.applyHit(5, 1, 4), false);
  assert.equal(p.state, "hurt");
  assert.ok(p.invul > 0);
  p.invul = 0;
  assert.equal(p.applyHit(50, 1, 4), true);
  assert.equal(p.state, "dead");
});

test("knockdown launches the target", () => {
  const e = fighter({ x: 0, y: 470 });
  e.applyHit(5, 1, 6, true);
  assert.equal(e.state, "down");
  assert.ok(e.vz > 0 && e.z > 0);
});

test("AI attacks from where its punch would actually land", () => {
  const player = fighter({ x: 300, y: 470, isPlayer: true, scale: 1.08 });
  const e = fighter({ x: 300 + 34, y: 470 });
  e.aiTimer = 999;
  e.updateAI(1, player, [e]);
  assert.equal(e.state, "attack");
});

test("melee weapon hook preserves weapon reach and adds hook finisher bonus", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true, weapon: { kind: "stick", def: WEAPONS.stick, uses: 3 } });
  Object.assign(p, { state: "attack", attackKind: "hook", attackTimer: ATTACKS.hook.from, hitDone: false });
  const hit = p.getActiveHit();
  assert.equal(hit.range, WEAPONS.stick.range * p.scaleF);
  assert.equal(hit.dmg, WEAPONS.stick.dmg + (ATTACKS.hook.dmg - ATTACKS.punch.dmg));
  assert.equal(hit.kb, Math.max(WEAPONS.stick.kb, ATTACKS.hook.kb));
  assert.equal(hit.weapon.kind, "stick");
});

test("knocked-down player gets mercy frames and cannot be air-juggled", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true, hp: 100 });
  p.applyHit(5, 1, 6, true);
  assert.equal(p.state, "down");
  assert.ok(p.invul >= 35, "player receives mercy frames on knockdown");
  p.invul = 0;
  p.z = 20;
  assert.equal(p.vulnerable, false, "player cannot be juggled while airborne in down state");
});

test("landing from height sets a one-shot landedBurst flag", () => {
  const p = fighter({ x: 0, y: 470, isPlayer: true });
  p.jump();
  while (p.z > 0) p.update(1);
  assert.equal(p.landedBurst, true);
  assert.ok(p.justLanded > 0);
});

test("rusher and gunner telegraph before attacking and cancel cleanly when hit", () => {
  const player = fighter({ x: 300, y: 470, isPlayer: true });
  const rusher = fighter({ x: 345, y: 470, archetype: "rusher" });
  rusher.aiTimer = 999;
  rusher.updateAI(1, player, [rusher]);
  assert.equal(rusher.state, "telegraph");
  assert.equal(rusher.telegraphKind, "lunge");
  // interrupting the telegraph cancels the attack
  rusher.applyHit(5, 1, 2);
  assert.equal(rusher.state, "hurt");
  assert.equal(rusher.telegraphKind, null);

  // uninterrupted gunner telegraph fires on completion
  const gunner = fighter({ x: 500, y: 470 });
  gunner.gunner = true;
  gunner.aiTimer = 999;
  gunner.shootCd = 0;
  gunner.updateAI(1, player, [gunner]);
  assert.equal(gunner.state, "telegraph");
  assert.equal(gunner.telegraphKind, "shoot");
  for (let i = 0; i < TELEGRAPH.gunner; i++) gunner.update(1);
  assert.equal(gunner.triggerShoot, true);
});

test("boss signature patterns: Gago charge, Mado sweep/toss, Vacho multi-shot burst", () => {
  const player = fighter({ x: 300, y: 470, isPlayer: true });

  // Gago charge at mid range -> telegraphs then starts charge attack with guaranteed knockdown
  const gago = fighter({ x: 460, y: 470 });
  gago.boss = true;
  gago.bossId = "gago";
  gago.aiTimer = 999;
  gago.updateAI(1, player, [gago]);
  assert.equal(gago.state, "telegraph");
  assert.equal(gago.telegraphKind, "charge");
  for (let i = 0; i < TELEGRAPH.boss; i++) gago.update(1);
  assert.equal(gago.state, "attack");
  assert.equal(gago.attackKind, "charge");
  gago.attackTimer = ATTACKS.charge.from;
  assert.equal(gago.getActiveHit().knockdown, true);

  // Mado close -> sweep (extraLane); Mado far -> bottle toss
  const madoNear = fighter({ x: 410, y: 470 });
  madoNear.boss = true;
  madoNear.bossId = "mado";
  madoNear.aiTimer = 999;
  madoNear.updateAI(1, player, [madoNear]);
  assert.equal(madoNear.telegraphKind, "sweep");
  for (let i = 0; i < TELEGRAPH.boss; i++) madoNear.update(1);
  assert.equal(madoNear.attackKind, "sweep");
  madoNear.attackTimer = ATTACKS.sweep.from;
  assert.ok(madoNear.getActiveHit().extraLane > 0);

  const madoFar = fighter({ x: 520, y: 470 });
  madoFar.boss = true;
  madoFar.bossId = "mado";
  madoFar.aiTimer = 999;
  madoFar.updateAI(1, player, [madoFar]);
  assert.equal(madoFar.telegraphKind, "toss");
  for (let i = 0; i < TELEGRAPH.boss; i++) madoFar.update(1);
  assert.equal(madoFar.triggerThrow, "bottle");

  // Vacho enraged burst -> 3 shots spaced by BOSS_SPECIAL.burstGap
  const vacho = fighter({ x: 520, y: 470 });
  vacho.boss = true;
  vacho.bossId = "vacho";
  vacho.enraged = true;
  vacho.aiTimer = 999;
  vacho.updateAI(1, player, [vacho]);
  assert.equal(vacho.telegraphKind, "burst");
  let shots = 0;
  for (let i = 0; i < TELEGRAPH.boss + BOSS_SPECIAL.burstGap * 3 + 5; i++) {
    vacho.update(1);
    if (vacho.triggerShoot) {
      vacho.triggerShoot = false;
      shots++;
      vacho.startRecoil("shoot");
    }
  }
  assert.equal(shots, BOSS_SPECIAL.enragedBurstShots);
});

test("assignAttackSlots caps simultaneous melee attackers and flanks left/right", () => {
  const player = fighter({ x: 480, y: 460, isPlayer: true });
  const enemies = [
    fighter({ x: 520, y: 460 }),
    fighter({ x: 540, y: 460 }),
    fighter({ x: 560, y: 460 }),
    fighter({ x: 580, y: 460 }),
  ];
  assignAttackSlots(enemies, player);

  const active = enemies.filter((e) => e.aiSlot === 1);
  const holding = enemies.filter((e) => e.aiSlot === 0);
  assert.equal(active.length, AI.maxAttackers, "caps active melee attackers to AI.maxAttackers");
  assert.equal(holding.length, 4 - AI.maxAttackers, "extra enemies hold/orbit outside");
  assert.notEqual(active[0].aiSide, active[1].aiSide, "active attackers split onto opposite left/right flanks");

  // Holding enemies never initiate melee attacks even when standing in reach
  holding[0].x = player.x + 30;
  holding[0].y = player.y;
  holding[0].cooldown = 0;
  holding[0].updateAI(1, player, enemies);
  assert.notEqual(holding[0].state, "attack", "holding enemy respects attack slot cap");

  // Knocking down an active attacker immediately hands its slot to the next waiting fighter
  active[0].state = "down";
  assignAttackSlots(enemies, player);
  assert.equal(active[0].aiSlot, 0, "downed fighter yields slot");
  assert.equal(enemies.filter((e) => e.aiSlot === 1).length, AI.maxAttackers, "replacement enemy promoted");
});
