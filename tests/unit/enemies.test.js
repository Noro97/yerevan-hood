import { test } from "node:test";
import assert from "node:assert/strict";
import { rng } from "../../src/core/Random.js";
import { CHARACTERS } from "../../src/core/Constants.js";
import { BOSSES, BOSS_RUSH_WAVES, STUDIO_ENEMIES, bossNameFor, bossRushWaveFor, buildBossRushQueue, buildWaveQueue } from "../../src/data/enemies.js";

test("bossNameFor maps campaign and endless boss waves", () => {
  assert.equal(bossNameFor(1), null);
  assert.equal(bossNameFor(3), "ԳԱԳՈ");
  assert.equal(bossNameFor(6), "ՄԱԴՈ");
  assert.equal(bossNameFor(9), "ՍԵՎ ՎԱՉՈ");
  assert.equal(bossNameFor(10), null);
  assert.equal(bossNameFor(12), "BOSS");
});

test("buildWaveQueue mixes archetypes, gunners, shielders, and bosses deterministically", () => {
  rng.seed(42);
  const w1 = buildWaveQueue(1);
  assert.equal(w1.length, 3);
  assert.equal(w1.some((e) => e.gunner || e.archetype === "shielder" || e.boss), false);

  rng.seed(42);
  const w5 = buildWaveQueue(5);
  assert.ok(w5.some((e) => e.gunner), "wave 5 includes a gunner");
  assert.ok(w5.some((e) => e.archetype === "shielder"), "wave 5 includes a shielder");

  rng.seed(42);
  const w9 = buildWaveQueue(9);
  const boss = w9.find((e) => e.boss);
  assert.equal(boss?.name, BOSSES[9].name);
  assert.equal(boss?.hp, BOSSES[9].hp);
  assert.equal(w9.filter((e) => e.archetype === "shielder").length, 2);

  rng.seed(42);
  const w12 = buildWaveQueue(12);
  const endlessBoss = w12.find((e) => e.boss);
  assert.equal(endlessBoss?.name, "BOSS");
  assert.equal(endlessBoss?.hp, 160 + 12 * 20);
});

test("STUDIO_ENEMIES presets reference valid character textures and share BOSSES stats", () => {
  for (const cfg of Object.values(STUDIO_ENEMIES)) {
    if (cfg.paletteKey) assert.ok(CHARACTERS.includes(cfg.paletteKey), `valid paletteKey: ${cfg.paletteKey}`);
  }
  assert.deepEqual(STUDIO_ENEMIES.Gago, BOSSES[3]);
  assert.deepEqual(STUDIO_ENEMIES.Mado, BOSSES[6]);
  assert.deepEqual(STUDIO_ENEMIES.Vacho, BOSSES[9]);
});

test("buildBossRushQueue builds pure 1v1 boss duels for Gago -> Mado -> Sev Vacho", () => {
  assert.deepEqual(BOSS_RUSH_WAVES, [3, 6, 9]);
  assert.equal(bossRushWaveFor(1), 3);
  assert.equal(bossRushWaveFor(2), 6);
  assert.equal(bossRushWaveFor(3), 9);

  const q1 = buildBossRushQueue(1);
  const q2 = buildBossRushQueue(2);
  const q3 = buildBossRushQueue(3);
  assert.equal(q1.length, 1);
  assert.equal(q2.length, 1);
  assert.equal(q3.length, 1);
  assert.equal(q1[0].bossId, "gago");
  assert.equal(q2[0].bossId, "mado");
  assert.equal(q3[0].bossId, "vacho");
});
