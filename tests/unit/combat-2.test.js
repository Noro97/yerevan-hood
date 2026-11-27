import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { FighterModel } from "../../src/models/FighterModel.js";
import { ATTACKS, GRAB, RUN, BASE_SPEED } from "../../src/data/combat.js";
import { makeWorld } from "./helpers.js";

describe("Combat 2.0: cancel windows, sprint/blitz, auto-clinch grab & bowling throws", () => {
  it("punch cancel window chains J-J-J into a hook without waiting for full recovery", () => {
    const p = new FighterModel({ x: 300, y: 460, isPlayer: true, scale: 1, hp: 100, speed: BASE_SPEED });
    assert.equal(p.tryAttack("punch"), true);
    assert.equal(p.attackKind, "punch");

    // Advance past cancelFrom and mark hitDone
    for (let f = 0; f < ATTACKS.punch.cancelFrom; f++) p.update(1);
    p.hitDone = true;
    assert.equal(p.state, "attack");

    // Cancel directly into punch #2
    assert.equal(p.tryAttack("punch"), true);
    assert.equal(p.attackKind, "punch");
    assert.equal(p.attackTimer, 0);

    for (let f = 0; f < ATTACKS.punch.cancelFrom; f++) p.update(1);
    p.hitDone = true;

    // Cancel directly into 3rd hit -> hook finisher!
    assert.equal(p.tryAttack("punch"), true);
    assert.equal(p.attackKind, "hook");
  });

  it("double-tap horizontal engages sprint, caps Tan+Sprint speed, and run+J triggers blitz", () => {
    const p = new FighterModel({ x: 300, y: 460, isPlayer: true, scale: 1, hp: 100, speed: BASE_SPEED });
    p.baseSpeed = BASE_SPEED;
    assert.equal(p.feedTap(1), false);
    p.update(4);
    assert.equal(p.feedTap(1), true);
    assert.equal(p.running, true);

    // Combine Tan (1.5x) + Sprint (1.65x) -> must cap at RUN.maxSpeedMul (2.0x)
    p.speed = BASE_SPEED * 1.5;
    for (let f = 0; f < 20; f++) {
      p.setMove(1, 0);
      p.update(1);
    }
    assert.equal(p.state, "run");
    assert.ok(p.vx <= BASE_SPEED * RUN.maxSpeedMul + 0.01, `vx ${p.vx} exceeded cap ${BASE_SPEED * RUN.maxSpeedMul}`);
    assert.ok(p.vx > BASE_SPEED * 1.6, `vx ${p.vx} should be faster than walk`);

    // Pressing J while sprinting launches blitz tackle!
    assert.equal(p.tryAttack("punch"), true);
    assert.equal(p.attackKind, "blitz");
    assert.equal(p.running, false);
  });

  it("unarmed auto-clinch grabs standing enemy, knee #1/#2 hold grab, knee #3 floors & releases", () => {
    const { world, combat } = makeWorld({
      player: { x: 300, y: 460, hp: 100, speed: BASE_SPEED },
      enemies: [{ x: 320, y: 460, hp: 100, speed: 1.5 }],
    });
    const p = world.playerModel;
    const e = world.enemies[0];

    p.setMove(1, 0);
    p.update(1);
    assert.equal(combat.tryAutoGrab(1), true);
    assert.equal(p.state, "grab");
    assert.equal(e.state, "grabbed");
    assert.equal(p.grabTarget, e);
    assert.equal(e.grabbedBy, p);

    // Knee #1 and #2 keep the clinch alive
    assert.equal(combat.grabKnee(), true);
    assert.equal(p.state, "grab");
    assert.equal(e.state, "grabbed");
    for (let f = 0; f < ATTACKS.knee.dur; f++) { p.update(1); e.update(1); }

    assert.equal(combat.grabKnee(), true);
    assert.equal(p.state, "grab");
    assert.equal(e.state, "grabbed");
    for (let f = 0; f < ATTACKS.knee.dur; f++) { p.update(1); e.update(1); }

    // Knee #3 (GRAB.maxKnees) knocks down and releases symmetrically
    assert.equal(combat.grabKnee(), true);
    assert.equal(p.state, "idle");
    assert.equal(p.grabTarget, null);
    assert.equal(e.grabbedBy, null);
    assert.equal(e.state, "down");
    assert.ok(p.grabCd >= GRAB.breakCooldown);
  });

  it("shielder blocks frontal auto-clinch and external hit on Davo breaks grab symmetrically", () => {
    const { world, combat } = makeWorld({
      player: { x: 300, y: 460, hp: 100, speed: BASE_SPEED },
      enemies: [{ x: 320, y: 460, hp: 80, speed: 1.5, archetype: "shielder", facing: -1 }],
    });
    const p = world.playerModel;
    const sh = world.enemies[0];

    p.setMove(1, 0);
    p.update(1);
    assert.equal(combat.tryAutoGrab(1), false, "front-facing shielder blocks grab");

    // Flip shielder away -> grab succeeds
    sh.facing = 1;
    assert.equal(combat.tryAutoGrab(1), true);
    assert.equal(p.state, "grab");

    // Another hit interrupts Davo -> both sides release cleanly
    p.applyHit(10, -1, 4, false);
    assert.equal(p.grabTarget, null);
    assert.equal(sh.grabbedBy, null);
    assert.equal(sh.state, "idle");
  });

  it("shoulder throw launches victim into bowling-pin flight knocking down crowd behind them", () => {
    const { world, combat } = makeWorld({
      player: { x: 300, y: 460, hp: 100, speed: BASE_SPEED },
      enemies: [
        { x: 320, y: 460, hp: 100, speed: 1.5 },
        { x: 390, y: 460, hp: 100, speed: 1.5 },
      ],
    });
    const p = world.playerModel;
    const [victim, bystander] = world.enemies;

    p.setMove(1, 0);
    p.update(1);
    assert.equal(combat.tryAutoGrab(1), true);
    assert.equal(combat.grabThrow(1), true);

    assert.equal(victim.state, "down");
    assert.equal(victim.thrownByPlayer, true);
    assert.ok(victim.thrownVx > 0);

    for (let f = 0; f < 25; f++) {
      p.update(1);
      victim.update(1);
      bystander.update(1);
      combat.resolveHits();
    }

    assert.equal(bystander.hp, 100 - GRAB.bowlingDmg, "bystander took bowling damage exactly once");
    assert.equal(bystander.state, "down", "bystander knocked down by flying enemy");
    assert.equal(victim.thrownVx, 0, "thrownVx cleared on landing");
  });
});
