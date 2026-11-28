import { describe, it } from "node:test";
import assert from "node:assert/strict";
import level from "../../src/data/level.js";
import { BulletModel } from "../../src/models/BulletModel.js";
import { WEAPONS } from "../../src/data/combat.js";
import {
  getPropObstacles,
  resolvePropCollisions,
  steerAroundObstacles,
  findSweptPropHit,
} from "../../src/systems/obstacles.js";
import { makeWorld } from "./helpers.js";

const FLOOR_BOUNDS = {
  top: level.floor.top,
  bottom: level.floor.bottom,
  left: 30,
  right: level.worldWidth - 30,
};

describe("2.5D solid prop obstacles (parked Lada cars)", () => {
  it("derives solid obstacles from level.props including lada_1", () => {
    const obstacles = getPropObstacles(level.props);
    assert.ok(obstacles.length >= 1, "at least one solid car obstacle");
    const lada = obstacles.find((o) => o.id === "lada_1");
    assert.ok(lada, "lada_1 obstacle present");
    assert.ok(lada.right - lada.left > 150 && lada.right - lada.left < 240, "realistic bumper-to-bumper width");
    assert.ok(lada.top < level.floor.top && lada.bottom > level.floor.top, "curb-parked car sits flush against floor.top");
  });

  it("blocks horizontal walk into bumpers and vertical walk into car doors", () => {
    const [lada] = getPropObstacles(level.props);
    const rx = 10.7;
    const ry = 6.0;

    // Walking right into front bumper at curb height
    const fromLeft = { x: lada.left - rx + 4, y: 398, vx: 2.7, vy: 0, kbX: 0, thrownVx: 0 };
    const hitX = resolvePropCollisions(fromLeft, rx, ry, [lada], FLOOR_BOUNDS);
    assert.equal(hitX?.axis, "x");
    assert.equal(hitX?.dir, -1);
    assert.ok(fromLeft.x <= lada.left - rx + 1e-6, "stopped outside left bumper");
    assert.equal(fromLeft.vx, 0, "inward vx cleared");

    // Walking up from the street into the side of the car
    const fromRoad = { x: (lada.left + lada.right) / 2, y: lada.bottom + ry - 3, vx: 0, vy: -2.0, kbX: 0, thrownVx: 0 };
    const hitY = resolvePropCollisions(fromRoad, rx, ry, [lada], FLOOR_BOUNDS);
    assert.equal(hitY?.axis, "y");
    assert.equal(hitY?.dir, 1);
    assert.ok(fromRoad.y >= lada.bottom + ry - 1e-6, "stopped cleanly in front of tires");
    assert.equal(fromRoad.vy, 0, "inward vy cleared");
  });

  it("never pushes a curb-clipped fighter above floorTop only to be clamped back inside the car", () => {
    const [lada] = getPropObstacles(level.props);
    const rx = 10.7;
    const ry = 6.0;
    const stuck = { x: (lada.left + lada.right) / 2, y: level.floor.top + 1, vx: 0, vy: 0, kbX: 0, thrownVx: 0 };
    resolvePropCollisions(stuck, rx, ry, [lada], FLOOR_BOUNDS);
    assert.ok(stuck.y >= lada.bottom + ry - 1e-6, "ejected onto street in front of car instead of above curb");
    assert.ok(stuck.y >= FLOOR_BOUNDS.top && stuck.y <= FLOOR_BOUNDS.bottom, "remains inside walkable strip");
  });

  it("steers enemy AI cleanly around a parked car instead of getting stuck on the bumper", () => {
    const [lada] = getPropObstacles(level.props);
    const rx = 10;
    const ry = 6;
    const steered = steerAroundObstacles(lada.right + rx + 4, 398, lada.left - 80, -1, 0, rx, ry, [lada], FLOOR_BOUNDS);
    assert.equal(steered.my, 1, "detours downward around curb-parked car");
    assert.equal(steered.mx, 0, "sidesteps cleanly instead of grinding bumper");
  });

  it("stops bullets and thrown weapons hitting a parked car", () => {
    const obstacles = getPropObstacles(level.props);
    const lada = obstacles.find((o) => o.id === "lada_1");
    assert.ok(findSweptPropHit(lada.left - 10, lada.left + 5, 400, 4, obstacles), "swept hit detected");
    assert.equal(findSweptPropHit(lada.left - 10, lada.left + 5, lada.bottom + 20, 4, obstacles), null, "street lane clears car");

    const { world, combat, events } = makeWorld({ player: { x: lada.left - 40, y: 400 } });
    world.game.camX = lada.left - 200;
    world.obstacles = obstacles;
    world.bullets.push(new BulletModel({ x: lada.left - 4, gy: 400, ry: 340, vx: 9.5, dmg: 24, fromPlayer: true }));
    combat.updateBullets(1);
    assert.equal(world.bullets.length, 0, "bullet stopped by car body");
    assert.ok(events.some(([k, v]) => k === "sound" && v === "clang"), "metallic clang sound played");
    assert.ok(events.some(([k, id]) => k === "propHit" && id === "lada_1"), "car propHit reaction fired");

    world.throws.push({
      x: lada.left - 2, prevX: lada.left - 10, gy: 400, ry: 350, vx: 8, life: 40, spin: 0,
      type: "stick", fromPlayer: true, owner: world.playerModel, meta: { uses: WEAPONS.stick.uses },
    });
    combat.updateThrows(1);
    assert.equal(world.throws.length, 0, "thrown stick stopped by car");
    assert.equal(world.pickups.length, 1, "dropped beside bumper for retrieval");
    assert.ok(world.pickups[0].x < lada.left, "dropped outside car footprint");
  });
});
