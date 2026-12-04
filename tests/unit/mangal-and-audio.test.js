import test from "node:test";
import assert from "node:assert/strict";
import level from "../../src/data/level.js";
import { MANGAL } from "../../src/data/combat.js";
import { getMangalZones } from "../../src/systems/obstacles.js";
import { GameModel } from "../../src/models/GameModel.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import { SoundManager } from "../../src/core/SoundManager.js";

test("getMangalZones derives interactive Chapter 2 Shawarma/Mangal zone from level.buildings", () => {
  const zones = getMangalZones(level.buildings);
  assert.ok(zones.length >= 1, "at least one Shawarma/Mangal building found");
  const z = zones[0];
  assert.ok(z.right > z.left + 80);
  assert.ok(z.grillX > z.left && z.grillX < z.right);
});

test("slamming an enemy into the Chapter 2 Mangal deals burn damage, awards score, and enforces cooldown", () => {
  const zones = getMangalZones(level.buildings);
  const z = zones[0];
  const game = new GameModel();
  game.reset("normal");
  const player = new FighterModel({ x: z.grillX - 40, y: 404, isPlayer: true, hp: 100 });
  const enemy = new FighterModel({ x: z.grillX, y: 404, isPlayer: false, hp: 80 });
  enemy.kbX = 6;
  const sounds = [];
  let flared = false;
  const world = {
    game,
    playerModel: player,
    players: [player],
    enemies: [enemy],
    crates: [],
    bins: [],
    pickups: [],
    bullets: [],
    throws: [],
    hitstop: 0,
    mangalDropped: new Set(),
    spawnPickup() {},
    spawnBullet() {},
    spawnThrow() {},
    despawn() {},
  };
  const fx = {
    spark() {},
    popup() {},
    sound(name) { sounds.push(name); },
    particles() {},
    propHit() {},
    mangalFlare() { flared = true; },
  };
  const combat = new CombatSystem(world, fx);

  const hit1 = combat.checkMangalSlam(enemy, Math.abs(enemy.kbX), zones, level.floor.top);
  assert.equal(hit1, true, "enemy slammed into mangal triggered burn");
  assert.equal(enemy.hp, 80 - MANGAL.dmg, "dealt exact MANGAL.dmg");
  assert.equal(game.score, MANGAL.score, "awarded MANGAL.score");
  assert.equal(flared, true, "triggered visual mangal flare");
  assert.ok(sounds.includes("sizzle"), "played sizzle SFX");
  assert.equal(enemy.mangalCd, MANGAL.cooldown, "applied per-enemy mangal cooldown");

  // Second immediate check on same enemy is blocked by cooldown
  assert.equal(combat.checkMangalSlam(enemy, 8, zones, level.floor.top), false);
});

test("SoundManager sizzle and formant vocal cues run safely without AudioContext", () => {
  const sm = new SoundManager();
  assert.doesNotThrow(() => {
    sm.sizzle();
    sm.voiceKiai(1.0);
    sm.voiceSuper();
    sm.voiceMilestone(2);
  });
});
