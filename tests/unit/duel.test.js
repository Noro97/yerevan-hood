import { test } from "node:test";
import assert from "node:assert/strict";
import { ATTACKS, PARRY, WEAPONS } from "../../src/data/combat.js";
import { BulletModel } from "../../src/models/BulletModel.js";
import { rng } from "../../src/core/Random.js";
import { fighter, makeWorld, strike } from "./helpers.js";

/** Two player fighters face to face; `duel: false` gives the same pair as co-op partners. */
function makeDuel({ p1 = {}, p2 = {}, duel = true } = {}) {
  const env = makeWorld({ player: { x: 300, y: 470, facing: 1, ...p1 } });
  const { world } = env;
  const foe = fighter({ x: 336, y: 470, isPlayer: true, facing: -1, ...p2 });
  world.playerModel.playerSlot = 1;
  foe.playerSlot = 2;
  world.players = [world.playerModel, foe];
  world.game.duel = duel;
  return { ...env, me: world.playerModel, foe };
}

const lid = () => ({ kind: "lid", def: WEAPONS.lid, uses: WEAPONS.lid.uses });

/** One simulated frame in the scene's order: fighters first, then hits; hitstop freezes both. */
function step({ world, combat }, fighters) {
  if (world.hitstop > 0) {
    world.hitstop -= 1;
    return;
  }
  for (const f of fighters) f.update(1);
  combat.resolveHits();
}

test("duel: mashing punch lands the whole J-J-J string on the other player", () => {
  rng.seed(3);
  const env = makeDuel();
  const { me, foe, combat } = env;
  const hits = [];
  combat.onEvent = (ev) => { if (ev.type === "hit") hits.push(ev.kind); };
  for (let f = 0; f < 45; f++) {
    me.tryAttack("punch");
    step(env, [me, foe]);
  }
  assert.deepEqual(hits.slice(0, 3), ["punch", "punch", "hook"]);
});

test("duel: a string is not an infinite — the victim can act before the next one starts", () => {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    rng.seed(seed);
    const env = makeDuel({ p2: { hp: 1000 } });
    const { me, foe } = env;
    let escaped = false;
    for (let f = 0; f < 200 && !escaped; f++) {
      me.tryAttack("punch");
      escaped = me.chain === -1 && foe.tryRoll();
      step(env, [me, foe]);
    }
    assert.ok(escaped, `seed ${seed}: the victim rolled out after the hook`);
  }
});

test("mercy frames against enemy gangs keep their full length outside a duel", () => {
  const { world, combat } = makeWorld({ player: { x: 300 }, enemies: [{ x: 336, facing: -1 }] });
  strike(world.enemies[0]);
  combat.resolveHits();
  assert.equal(world.playerModel.hp, 100 - ATTACKS.punch.dmg);
  assert.equal(world.playerModel.invul, 35);
});

test("duel: a timed lid swing parries the other player's punch and leaves them open", () => {
  const { me, foe, combat, world } = makeDuel({ p2: { weapon: lid() } });
  strike(me);
  strike(foe, "punch", 2); // still in lid-bash startup: the parry window is open
  let parried = null;
  combat.onEvent = (ev) => { if (ev.type === "parry") parried = ev; };
  combat.resolveHits();
  assert.equal(parried?.source, "melee");
  assert.equal(foe.hp, 100, "a parry costs no health");
  assert.equal(foe.weapon.uses, WEAPONS.lid.uses, "and no lid wear");
  assert.equal(me.state, "hurt");
  assert.ok(me.hurtTimer >= PARRY.staggerFrames, "attacker is staggered");

  // the opening is real: the staggered attacker can be punished before they recover
  world.hitstop = 0;
  let punished = false;
  for (let f = 0; f < PARRY.staggerFrames && !punished; f++) {
    foe.tryAttack("punch");
    step({ world, combat }, [me, foe]);
    punished = me.hp < 100;
  }
  assert.ok(punished, "the parry can be followed up during the stagger");
});

test("duel: thrown weapons and bullets are parried back at the player who sent them", () => {
  const thrown = makeDuel({ p2: { x: 400, weapon: lid() } });
  thrown.foe.parryWindow = 8;
  thrown.world.spawnThrow({
    x: 380, prevX: 380, gy: 470, ry: 400, vx: 8, life: 40, spin: 0,
    type: "bottle", fromPlayer: true, owner: thrown.me, dmg: 20, meta: null,
  });
  thrown.combat.updateThrows(1);
  assert.equal(thrown.foe.hp, 100);
  assert.equal(thrown.world.throws[0].owner, thrown.foe);
  assert.ok(thrown.world.throws[0].vx < 0, "bottle flies back");
  for (let f = 0; f < 20 && thrown.world.throws.length; f++) thrown.combat.updateThrows(1);
  assert.ok(thrown.me.hp < 100, "and hits the thrower");

  const shot = makeDuel({ p2: { x: 400, weapon: lid() } });
  shot.foe.parryWindow = 8;
  const bullet = new BulletModel({ x: 380, gy: 470, ry: 400, vx: 9.5, dmg: 24, fromPlayer: true, owner: shot.me });
  shot.world.bullets.push(bullet);
  shot.combat.updateBullets(1);
  assert.equal(shot.foe.hp, 100);
  assert.equal(bullet.owner, shot.foe);
  assert.ok(bullet.vx < 0 && bullet.ricocheted, "bullet ricochets");
});

test("co-op partners still never hurt or parry each other", () => {
  const { me, foe, combat } = makeDuel({ duel: false, p2: { weapon: lid() } });
  strike(me);
  strike(foe, "punch", 2);
  const events = [];
  combat.onEvent = (ev) => events.push(ev.type);
  combat.resolveHits();
  assert.equal(me.hp, 100);
  assert.equal(foe.hp, 100);
  assert.deepEqual(events, []);
});
