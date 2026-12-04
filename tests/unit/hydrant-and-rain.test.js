import { describe, it } from "node:test";
import assert from "node:assert/strict";
import level from "../../src/data/level.js";
import { HYDRANT, tuningSnapshot, resetTuning } from "../../src/data/combat.js";
import { getHydrantZones } from "../../src/systems/obstacles.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { GameModel } from "../../src/models/GameModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import { sfx } from "../../src/core/SoundManager.js";

describe("Interactive Curb Fire Hydrant & Night Rain SFX", () => {
  it("derives 3 intact Kond curb hydrants from level.hydrants and exposes HYDRANT in tuningSnapshot", () => {
    resetTuning();
    assert.ok(tuningSnapshot().HYDRANT, "HYDRANT registered in TABLES");
    const zones = getHydrantZones(level.hydrants);
    assert.equal(zones.length, 3);
    assert.ok(zones.every((z) => z.burst === false && z.timer === 0));
  });

  it("bursting a hydrant blasts nearby enemies with knockback, damage, score, and expires cleanly", () => {
    const game = new GameModel();
    const player = new FighterModel({ isPlayer: true, x: 1320, y: 400 });
    const enemy = new FighterModel({ isPlayer: false, x: 1380, y: 405, hp: 100 });
    const hydrants = getHydrantZones([{ id: "hydrant_test", x: 1345, y: 394 }]);
    const sounds = [];
    const events = [];
    const fx = {
      spark() {}, popup() {}, particles() {},
      sound(name) { sounds.push(name); },
      hydrantBurst() {},
    };
    const world = {
      game,
      playerModel: player,
      players: [player],
      enemies: [enemy],
      crates: [],
      bins: [],
      hydrants,
      pickups: [],
      bullets: [],
      throws: [],
      hitstop: 0,
      despawn() {},
      spawnPickup() {},
      spawnBullet() {},
      spawnThrow() {},
    };
    const combat = new CombatSystem(world, fx);
    combat.listener = (e) => events.push(e);

    assert.equal(combat.triggerHydrant(hydrants[0], player), true);
    assert.equal(hydrants[0].burst, true);
    assert.equal(hydrants[0].timer, HYDRANT.duration);
    assert.ok(sounds.includes("waterJet"), "plays waterJet SFX on burst");
    assert.equal(combat.triggerHydrant(hydrants[0], player), false, "cannot burst twice");

    // First update tick blasts the nearby enemy
    combat.updateHydrants(1);
    assert.equal(enemy.hp, 100 - HYDRANT.dmg);
    assert.ok(game.score >= HYDRANT.score, "awards hydrant score");
    assert.equal(events.filter((e) => e.type === "hydrant" && e.action === "hit").length, 1);

    // Expire geyser completely
    combat.updateHydrants(HYDRANT.duration + 5);
    assert.equal(hydrants[0].timer, 0);
  });

  it("SoundManager.waterJet runs safely without AudioContext", () => {
    assert.doesNotThrow(() => sfx.waterJet());
  });
});
