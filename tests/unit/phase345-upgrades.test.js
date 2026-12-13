import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rng } from "../../src/core/Random.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { GameModel } from "../../src/models/GameModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import {
  HEROES, WEAPONS, STOMP, HOMERUN, PICKUP_EFFECTS, MUTATOR_IDS, computeMutatorScoreMul,
} from "../../src/data/combat.js";
import { buildCascadeQueue, buildWaveQueue, buildBossRushQueue } from "../../src/data/enemies.js";
import { resolveSheetClip, isClipWeaponBaked } from "../../src/views/sheetClip.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/textures/manifest.json"), "utf8"));

function makeWorld({ player = {}, enemies = [] } = {}) {
  const game = new GameModel();
  game.reset("normal");
  const playerModel = new FighterModel({ x: 300, y: 470, isPlayer: true, ...player });
  if (player.weapon) playerModel.setWeapon(player.weapon);
  if (player.facing) playerModel.facing = player.facing;

  const enemyModels = enemies.map((e) => {
    const f = new FighterModel({ x: 340, y: 470, isPlayer: false, hp: 100, ...e });
    if (e.archetype) f.archetype = e.archetype;
    if (e.boss) f.boss = true;
    if (e.facing) f.facing = e.facing;
    if (e.weapon) f.setWeapon(e.weapon);
    return f;
  });

  const world = {
    game,
    playerModel,
    players: [playerModel],
    enemies: enemyModels,
    crates: [],
    bins: [],
    hydrants: [],
    pickups: [],
    bullets: [],
    throws: [],
    hitstop: 0,
    spawnPickup(x, y, type, meta) {
      const p = new PickupModel({ x, y, type, meta });
      world.pickups.push(p);
      return p;
    },
    spawnBullet(b) { world.bullets.push(b); },
    spawnThrow(t) { world.throws.push(t); },
    despawn(kind, m) {
      const key = `${kind}s`;
      const i = world[key]?.indexOf(m) ?? -1;
      if (i >= 0) world[key].splice(i, 1);
    },
  };
  const fx = { spark() {}, popup() {}, sound() {}, particles() {}, propHit() {}, teamSuper() {} };
  const combat = new CombatSystem(world, fx);
  return { world, combat };
}

test("Hayk & Vardan have dedicated res:2 atlases & portraits with neutral tint", () => {
  for (const id of ["davo", "hayk", "vardan"]) {
    assert.equal(HEROES[id].tint, 0xffffff, `${id} should render native untinted atlas`);
    assert.ok(manifest[`sprites/${HEROES[id].spriteKey}`], `sprites/${HEROES[id].spriteKey} in manifest`);
    assert.ok(manifest[`portraits/${HEROES[id].portraitKey}`], `portraits/${HEROES[id].portraitKey} in manifest`);
  }
  assert.equal(HEROES.hayk.spriteKey, "hayk");
  assert.equal(HEROES.vardan.spriteKey, "vardan");
  assert.ok(manifest["pickups/brick"]?.content?.length > 0);
  assert.ok(manifest["weapons/brick"]?.content?.length > 0);
  assert.ok(manifest["pickups/coffee"]?.content?.length > 0);
  assert.ok(manifest["environment/cascade_night"]?.res === 2);

  // All 4 playable hero atlases include hand-drawn baked Tuff Brick clips
  for (const heroAtlas of ["player", "player2", "hayk", "vardan"]) {
    const clips = manifest[`sprites/${heroAtlas}`].clips;
    for (const clipName of ["brick_idle", "brick_walk", "brick_run", "brick_punch", "brick_hook", "brick_blitz"]) {
      assert.ok(clips[clipName]?.frames?.length >= 1, `${heroAtlas} has ${clipName}`);
      assert.equal(clips[clipName].bakedWeapon, true, `${heroAtlas}.${clipName} is weapon-baked`);
    }
    const chosen = resolveSheetClip(clips, ["idle"], "brick");
    assert.equal(chosen, "brick_idle");
    assert.equal(isClipWeaponBaked(clips, chosen), true);
  }
});

test("Ground Stomp (OTG kick) strikes downed enemy once per knockdown without infinite loop", () => {
  const { world, combat } = makeWorld({ enemies: [{ x: 325, y: 470, hp: 60 }] });
  const p = world.playerModel;
  const e = world.enemies[0];
  e.state = "down";
  e.z = 0;
  e.downTimer = 10;

  assert.equal(combat.tryStomp(p), true, "first stomp lands on grounded downed enemy");
  assert.equal(e.hp, 60 - STOMP.dmg);
  assert.equal(e.otgHit, true);

  // Even after recovery, a second stomp on the same knockdown is refused (no OTG infinite)
  p.state = "idle";
  p.cooldown = 0;
  assert.equal(combat.tryStomp(p), false, "second stomp on same knockdown is blocked");
  assert.equal(e.hp, 60 - STOMP.dmg);

  // Rising resets otgHit cleanly
  e.downTimer = 43;
  e.update(1);
  assert.equal(e.state, "rise");
  assert.equal(e.otgHit, false);
});

test("Wooden Bat 3rd-hit hook triggers Homerun horizontal bowling launch through crowds", () => {
  rng.seed(11);
  const { world, combat } = makeWorld({
    player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 4 } },
    enemies: [
      { x: 345, y: 470, hp: 100, facing: -1 },
      { x: 430, y: 470, hp: 100, facing: -1 },
    ],
  });
  const p = world.playerModel;
  const [victim, bystander] = world.enemies;
  p.beginAttack("hook");
  p.attackTimer = 7;
  combat.resolveHits();

  assert.equal(victim.thrownByPlayer, true, "victim launched into homerun bowling flight");
  assert.equal(victim.thrownVx, HOMERUN.speed);
  assert.ok(victim.z > 0 && victim.vz > 0);

  // Advance flight so launched victim bowls straight into bystander behind them
  for (let i = 0; i < 16; i++) {
    victim.update(1);
    combat.resolveBowlingHits();
  }
  assert.ok(bystander.hp < 100, "bystander bowled over by homerun victim");
});

test("Tuff Brick smashes straight through Shielder guard (thrown & melee) and Coffee grants +40% Super", () => {
  rng.seed(5);
  const thrown = makeWorld({
    player: { facing: 1, weapon: { kind: "brick", def: WEAPONS.brick, uses: 1 } },
    enemies: [{ x: 370, y: 470, hp: 80, facing: -1, archetype: "shielder" }],
  });
  assert.equal(thrown.combat.throwWeapon(thrown.world.playerModel), true);
  for (let i = 0; i < 15 && thrown.world.throws.length; i++) {
    thrown.combat.updateThrows(1);
  }
  assert.equal(thrown.world.enemies[0].hp, 80 - WEAPONS.brick.throwDmg, "thrown brick bypasses frontal lid block");
  assert.equal(thrown.world.enemies[0].state, "down", "thrown brick knocks down shielder");

  const melee = makeWorld({
    player: { facing: 1, weapon: { kind: "brick", def: WEAPONS.brick, uses: 1 } },
    enemies: [{ x: 340, y: 470, hp: 80, facing: -1, archetype: "shielder" }],
  });
  melee.world.playerModel.beginAttack("punch");
  melee.world.playerModel.attackTimer = 6;
  melee.combat.resolveHits();
  assert.equal(melee.world.enemies[0].hp, 80 - WEAPONS.brick.dmg, "melee brick breaks frontal shielder guard");
  assert.equal(melee.world.playerModel.weapon, null, "1-use brick shatters on hit");

  const cup = new PickupModel({ x: 300, y: 470, type: "coffee" });
  melee.world.game.super = 25;
  assert.equal(melee.combat.applyPickup(cup, melee.world.playerModel), true);
  assert.equal(melee.world.game.super, 25 + PICKUP_EFFECTS.coffeeSuperGain);
});

test("Run Mutators stack score multiplier, bias weaponsOnly loot, and spawn double bosses", () => {
  assert.equal(computeMutatorScoreMul([]), 1);
  assert.equal(computeMutatorScoreMul(["rain", "turbo"]), 1.3);
  assert.equal(computeMutatorScoreMul(MUTATOR_IDS), 1.7);

  rng.seed(42);
  const w3Double = buildWaveQueue(3, { doubleBoss: true });
  assert.equal(w3Double.filter((e) => e.boss).length, 2, "doubleBoss spawns 2 bosses on wave 3");
  const rushDouble = buildBossRushQueue(1, { doubleBoss: true });
  assert.equal(rushDouble.length, 2, "doubleBoss spawns 2 bosses in Boss Rush");

  const { world, combat } = makeWorld();
  world.game.mutators = ["weaponsOnly", "rain"];
  combat.addScore(100);
  assert.equal(world.game.score, 130, "mutator score bonus applied cleanly");
  const wPool = new Set(["stick", "bottle", "brick", "pistol", "lid"]);
  for (let i = 0; i < 20; i++) {
    assert.ok(wPool.has(combat.lootRoll()), "weaponsOnly restricts lootRoll to weapons");
  }
});

test("Night Cascade survival queue scales waves, injects bosses every 3 waves, and supports 2P + doubleBoss", () => {
  rng.seed(99);
  const w1 = buildCascadeQueue(1);
  const w3 = buildCascadeQueue(3);
  const w6Double = buildCascadeQueue(6, { coop: true, doubleBoss: true });
  assert.ok(w1.length >= 4 && w1.every((e) => !e.boss));
  assert.equal(w3.filter((e) => e.boss).length, 1);
  assert.equal(w6Double.filter((e) => e.boss).length, 2);
});
