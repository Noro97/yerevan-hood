import test from "node:test";
import assert from "node:assert/strict";
import { InputManager } from "../../src/core/InputManager.js";
import { codesToMask } from "../../src/core/padProtocol.js";
import { GameModel } from "../../src/models/GameModel.js";
import { FighterModel, assignAttackSlots, nearestAlivePlayer } from "../../src/models/FighterModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";

test("InputManager in coopMode routes Phone Pad and 2nd Gamepad to P2 while keeping P1 keyboard isolated", () => {
  const input = new InputManager(null);
  input.setCoopMode(true);

  // Remote phone pad feeds P2, NOT P1
  input.applyRemoteState(codesToMask(["ArrowRight", "KeyJ"]), 1);
  assert.equal(input.isDown("ArrowRight"), false, "P1 not affected by phone pad in co-op");
  assert.equal(input.p2.isDown("ArrowRight"), true, "P2 moves right from phone pad");
  assert.equal(input.p2.isPressed("KeyJ"), true, "P2 punches from phone pad");
  assert.equal(input.p2.remoteSprintDir, 1, "P2 sprint dir forwarded from phone pad");
  assert.equal(input.isAnyPressed("KeyJ"), true, "shared menu helper sees P2 confirm");

  input.update();
  assert.equal(input.p2.isPressed("KeyJ"), false, "P2 justPressed cleared on update()");

  // Single physical gamepad in co-op drives P2 (Keyboard P1 + Controller P2)
  input.applyRemoteState(0, 0);
  const pad0 = { connected: true, axes: [0.9, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
  input.pollGamepad([pad0]);
  assert.equal(input.isDown("ArrowRight"), false);
  assert.equal(input.p2.isDown("ArrowRight"), true);

  // Two physical gamepads: pad0 -> P1, pad1 -> P2
  const pad1 = { connected: true, axes: [-0.9, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
  input.pollGamepad([pad0, pad1]);
  assert.equal(input.isDown("ArrowRight"), true, "pad0 drives P1 when 2 pads attached");
  assert.equal(input.p2.isDown("ArrowLeft"), true, "pad1 drives P2 when 2 pads attached");
});

test("2P Co-op CombatSystem: both players hit enemies without friendly fire, build separate Super meters, and revive cleanly", () => {
  const game = new GameModel();
  game.reset("normal");
  game.coop = true;

  const p1 = new FighterModel({ x: 300, y: 460, isPlayer: true, hp: 100 });
  p1.playerSlot = 1;
  const p2 = new FighterModel({ x: 325, y: 460, isPlayer: true, hp: 100 });
  p2.playerSlot = 2;
  const enemy = new FighterModel({ x: 350, y: 460, isPlayer: false, hp: 100 });

  const enemies = [enemy];
  const pickups = [new PickupModel({ x: 325, y: 460, type: "tan" })];
  const world = {
    game,
    playerModel: p1,
    players: [p1, p2],
    enemies,
    crates: [],
    bins: [],
    pickups,
    bullets: [],
    throws: [],
    hitstop: 0,
    spawnPickup() {},
    spawnBullet() {},
    spawnThrow() {},
    despawn(kind, m) {
      if (kind === "pickup") pickups.splice(pickups.indexOf(m), 1);
    },
  };
  const fx = { spark() {}, popup() {}, sound() {}, particles() {}, propHit() {} };
  const combat = new CombatSystem(world, fx);

  // P1 punch right through P2 hits enemy only (friendly fire OFF!)
  p1.facing = 1;
  p1.beginAttack("punch");
  p1.attackTimer = 6;
  combat.resolveHits();
  assert.equal(p2.hp, 100, "zero friendly fire on P2");
  assert.ok(enemy.hp < 100, "enemy hit by P1");
  assert.ok(game.super > 0 && game.super2 === 0, "P1 hit charges P1 super only");

  // P2 punch charges P2's independent super meter
  enemy.state = "idle";
  enemy.invul = 0;
  p2.facing = 1;
  p2.beginAttack("kick");
  p2.attackTimer = 8;
  combat.resolveHits();
  assert.ok(game.super2 > 0, "P2 hit charges P2 independent super meter");

  // P2 picking up Tan buffs buffs2 (not P1's buffs)
  combat.updatePickups(1);
  assert.equal(pickups.length, 0);
  assert.ok(game.buffs2.speed > 0 && game.buffs.speed === 0, "P2 pickup applies to P2 buffs2");

  // Nearest alive player + multi-player flanking slot assignment
  const eNearP1 = new FighterModel({ x: 260, y: 460, hp: 50 });
  const eNearP2 = new FighterModel({ x: 420, y: 460, hp: 50 });
  assert.equal(nearestAlivePlayer(eNearP1, [p1, p2]), p1);
  assert.equal(nearestAlivePlayer(eNearP2, [p1, p2]), p2);
  assignAttackSlots([eNearP1, eNearP2], [p1, p2]);
  assert.equal(eNearP1.aiSlot, 1);
  assert.equal(eNearP2.aiSlot, 1);

  // Teammate downed & revive
  p2.kill();
  p2.coopDown = true;
  p2.update(100);
  assert.equal(p2.removed, false, "coopDown teammate does not despawn");
  assert.equal(nearestAlivePlayer(eNearP2, [p1, p2]), p1, "AI shifts to living P1 while P2 is down");
  p2.revive(0.45);
  assert.equal(p2.coopDown, false);
  assert.equal(p2.alive, true);
  assert.equal(p2.hp, 45);
  assert.equal(p2.state, "rise");
});
