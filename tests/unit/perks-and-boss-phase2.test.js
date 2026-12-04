import test from "node:test";
import assert from "node:assert/strict";
import { rng } from "../../src/core/Random.js";
import { BOSS_PHASE2, PARRY, PERKS, SUPER, WEAPONS } from "../../src/data/combat.js";
import { GameModel, rollPerkOffers } from "../../src/models/GameModel.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";

function makeWorld() {
  const game = new GameModel();
  game.reset("normal");
  const player = new FighterModel({ x: 300, y: 460, isPlayer: true, hp: 100 });
  const enemies = [];
  const throws = [];
  const bullets = [];
  const pickups = [];
  const crates = [];
  const bins = [];
  const world = {
    game,
    playerModel: player,
    enemies,
    throws,
    bullets,
    pickups,
    crates,
    bins,
    hitstop: 0,
    activeMinX: 0,
    activeMaxX: 1700,
    getFloorBounds: () => ({ top: 416, bottom: 516 }),
    spawnPickup: (x, y, type, meta) => {
      const m = new PickupModel({ x, y, type, meta });
      pickups.push(m);
      return m;
    },
    spawnBullet: (b) => { bullets.push(b); return b; },
    spawnThrow: (t) => { throws.push(t); return t; },
    despawn: (kind, m) => {
      const map = { enemy: enemies, throw: throws, bullet: bullets, pickup: pickups, crate: crates, bin: bins };
      const list = map[kind];
      const i = list?.indexOf(m) ?? -1;
      if (i !== -1) list.splice(i, 1);
    },
  };
  const fx = { spark() {}, popup() {}, sound() {}, particles() {}, propHit() {} };
  const combat = new CombatSystem(world, fx);
  return { world, game, player, enemies, throws, bullets, pickups, combat };
}

test("rollPerkOffers deterministically drafts 3 unowned perks using seeded RNG", () => {
  rng.seed(42);
  const a = rollPerkOffers([], 3);
  rng.seed(42);
  const b = rollPerkOffers([], 3);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
  assert.equal(new Set(a).size, 3);

  const rest = rollPerkOffers(a, 3);
  assert.equal(rest.length, 3);
  for (const id of rest) assert.ok(!a.includes(id), `${id} should not repeat owned perk`);
});

test("all 6 Kond Corner perks apply real combat effects and prevent weapon-drop exploit", () => {
  const { game, player, combat, pickups, throws, bullets } = makeWorld();

  // Coin counter increments on coin pickup
  combat.applyPickup(new PickupModel({ x: 300, y: 460, type: "coin" }));
  assert.equal(game.coins, 1);

  // ironFist boosts hook & blitz damage
  player.beginAttack("hook");
  player.attackTimer = 6;
  const baseHookDmg = player.getActiveHit().dmg;
  assert.equal(combat.applyPerk("ironFist"), true);
  assert.equal(combat.applyPerk("ironFist"), false, "duplicate perk rejected");
  assert.equal(player.getActiveHit().dmg, Math.round(baseHookDmg * PERKS.heavyHookDmgMul));

  // craftsman adds +2 uses to fresh weapons, and throwing/re-picking cannot farm uses infinitely
  assert.equal(combat.applyPerk("craftsman"), true);
  player.state = "idle";
  player.cooldown = 0;
  combat.applyPickup(new PickupModel({ x: 300, y: 460, type: "stick" }));
  const expectedUses = WEAPONS.stick.uses + PERKS.weaponBonusUses;
  assert.equal(player.weapon.uses, expectedUses);
  combat.throwWeapon();
  assert.equal(throws.length, 1);
  // Advance throw until it lands as a pickup
  for (let f = 0; f < 60; f++) combat.updateThrows(1);
  assert.equal(pickups.length, 1);
  player.state = "idle";
  player.cooldown = 0;
  combat.applyPickup(pickups[0]);
  assert.equal(player.weapon.uses, expectedUses, "re-picking thrown weapon must not re-apply craftsman bonus");

  // spark gives instant super and boosts super gain
  const beforeSpark = game.super;
  combat.applyPerk("spark");
  assert.equal(game.super, Math.min(SUPER.max, beforeSpark + PERKS.sparkInstantSuper));
  game.super = 0;
  combat.addSuper(10);
  assert.equal(game.super, Math.round(10 * PERKS.superGainMul));

  // parryMaster equips lid if unarmed, extends parry window, and amplifies ricochet damage
  player.setWeapon(null);
  combat.applyPerk("parryMaster");
  assert.equal(player.weapon?.kind, "lid");
  player.beginAttack("punch");
  player.attackTimer = PARRY.swingWindow + 2;
  assert.equal(player.isParrying(), true, "extended parry swing window active");
  const enemy = new FighterModel({ x: 380, y: 460, isPlayer: false, hp: 100 });
  enemy.facing = -1;
  player.facing = 1;
  combat.fireBullet(enemy, -1);
  const baseBulletDmg = bullets[0].dmg;
  bullets[0].x = player.x + 10;
  bullets[0].prevX = player.x + 20;
  combat.updateBullets(1);
  assert.equal(bullets[0].fromPlayer, true);
  assert.equal(bullets[0].dmg, Math.round(baseBulletDmg * PARRY.ricochetDmgMul * PERKS.parryDmgMul));

  // alleyRunner lowers roll cooldown
  combat.applyPerk("alleyRunner");
  player.state = "idle";
  player.rollCd = 0;
  assert.equal(player.tryRoll(), true);
  assert.equal(player.rollCd, PERKS.quickRollCd);

  // ironBelly raises max HP, full-heals, and boosts shawarma healing
  player.hp = 40;
  const oldMax = player.maxHp;
  combat.applyPerk("ironBelly");
  assert.equal(player.maxHp, oldMax + PERKS.ironBellyMaxHp);
  assert.equal(player.hp, player.maxHp);
  player.hp = 50;
  combat.applyPickup(new PickupModel({ x: 300, y: 460, type: "shawarma" }));
  assert.equal(player.hp, 50 + Math.round(30 * PERKS.foodHealMul));
});

test("Boss Phase 2: enraged Gago hyper-charge, Mado twin bottle fan & shockwave sweep, Vacho corner escape", () => {
  const { player, enemies, throws, combat } = makeWorld();
  const bounds = { top: 416, bottom: 516, left: 40, right: 920 };

  // Gago Phase 2 hyper-charge lunges faster when enraged
  const gagoNormal = new FighterModel({ x: 500, y: 460, hp: 120 });
  gagoNormal.boss = true;
  gagoNormal.bossId = "gago";
  gagoNormal.facing = -1;
  gagoNormal.beginAttack("charge");
  gagoNormal.attackTimer = 5;
  gagoNormal.update(1);
  const normalStep = 500 - gagoNormal.x;

  const gagoEnraged = new FighterModel({ x: 500, y: 460, hp: 50 });
  gagoEnraged.boss = true;
  gagoEnraged.bossId = "gago";
  gagoEnraged.enraged = true;
  gagoEnraged.facing = -1;
  gagoEnraged.beginAttack("charge");
  gagoEnraged.attackTimer = 5;
  gagoEnraged.update(1);
  const enragedStep = 500 - gagoEnraged.x;
  assert.ok(enragedStep > normalStep * 1.15, `enraged Gago charge (${enragedStep}) faster than normal (${normalStep})`);

  // Mado Phase 2 twin bottle fan + sweep shockwave & bonus reach
  const mado = new FighterModel({ x: 600, y: 460, hp: 80 });
  mado.boss = true;
  mado.bossId = "mado";
  mado.enraged = true;
  mado.facing = -1;
  mado.startTelegraph("toss", 1);
  mado.update(1);
  assert.equal(mado.triggerThrow, "bottleFan");
  combat.enemyThrow(mado, mado.triggerThrow);
  assert.equal(throws.length, 2, "enraged Mado throws 2 fanned bottles");
  assert.notEqual(throws[0].gy, throws[1].gy, "fanned bottles cover staggered lanes");

  mado.state = "idle";
  mado.startTelegraph("sweep", 1);
  mado.update(1);
  assert.equal(mado.triggerSweepWave, true, "enraged Mado sweep emits shockwave ring");
  mado.attackTimer = 10;
  const enragedSweepRange = mado.getActiveHit().range;
  mado.enraged = false;
  assert.ok(enragedSweepRange > mado.getActiveHit().range, "enraged Mado sweep gains extended reach");

  // Sev Vacho Phase 2 corner escape roll away from edge when crowded
  const vacho = new FighterModel({ x: 890, y: 460, hp: 100 });
  vacho.boss = true;
  vacho.bossId = "vacho";
  vacho.enraged = true;
  vacho.specialCd = 0;
  vacho.escapeCd = 0;
  player.x = 830;
  player.y = 460;
  enemies.push(vacho);
  vacho.updateAI(1, player, enemies, bounds);
  assert.equal(vacho.state, "roll", "cornered enraged Vacho executes tactical roll");
  assert.equal(vacho.rollDirX, -1, "rolls away from right wall toward center arena");
  assert.equal(vacho.escapeCd, BOSS_PHASE2.vachoEscapeCd);
});
