import { test } from "node:test";
import assert from "node:assert/strict";
import { ATTACKS, WEAPONS } from "../../src/data/combat.js";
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
