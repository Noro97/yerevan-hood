import test from "node:test";
import assert from "node:assert/strict";
import { InputManager } from "../../src/core/InputManager.js";
import { codesToMask } from "../../src/core/padProtocol.js";
import { GameModel, computeCoopMvp } from "../../src/models/GameModel.js";
import { buildWaveQueue } from "../../src/data/enemies.js";
import { FighterModel, assignAttackSlots, nearestAlivePlayer } from "../../src/models/FighterModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { BinModel } from "../../src/models/BinModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import { WEAPONS } from "../../src/data/combat.js";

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

const gamepad = (ax = 0) => ({ connected: true, axes: [ax, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });

test("Losing one of two gamepads leaves the other one with its own player", () => {
  const input = new InputManager(null);
  input.setCoopMode(true);
  input.pollGamepad([gamepad(0.9), gamepad(-0.9)]);

  input.pollGamepad([gamepad(0.9), null]); // P2's battery died
  assert.equal(input.isDown("ArrowRight"), true, "P1 keeps the first gamepad");
  assert.equal(input.p2.keys.size, 0, "P2 stands still instead of taking P1's gamepad");

  input.pollGamepad([gamepad(0.9), gamepad(-0.9)]); // and it is back
  assert.equal(input.isDown("ArrowRight"), true);
  assert.equal(input.p2.isDown("ArrowLeft"), true);

  input.pollGamepad([null, gamepad(-0.9)]); // now P1's died
  assert.equal(input.keys.size, 0);
  assert.equal(input.p2.isDown("ArrowLeft"), true, "P2 keeps the second gamepad");
});

test("Drop-in keeps whatever P1 is holding and leaves P1 their gamepad", () => {
  const keyboard = new InputManager(null);
  keyboard.onKeyDown({ code: "KeyD", repeat: false });
  keyboard.update();
  keyboard.setCoopMode(true, { dropIn: true });
  assert.equal(keyboard.isDown("KeyD"), true, "P1 keeps running");
  assert.equal(keyboard.isPressed("KeyD"), false, "a held key is not a fresh press");
  keyboard.onKeyUp({ code: "KeyD" });
  assert.equal(keyboard.isDown("KeyD"), false, "and it still releases");

  // the arrows become P2's keys, so a held one must not get stuck on P1
  const arrows = new InputManager(null);
  arrows.onKeyDown({ code: "ArrowRight", repeat: false, preventDefault() {} });
  arrows.setCoopMode(true, { dropIn: true });
  arrows.onKeyUp({ code: "ArrowRight" });
  assert.equal(arrows.isDown("ArrowRight"), false);

  const phone = new InputManager(null);
  phone.applyRemoteState(codesToMask(["ArrowRight"]), 1, 1);
  phone.setCoopMode(true, { dropIn: true });
  assert.equal(phone.isDown("ArrowRight"), true, "phone 1 only sends changes, so its hold must survive");
  assert.equal(phone.remoteSprintDir, 1);
  phone.applyRemoteState(0, 0, 1);
  assert.equal(phone.isDown("ArrowRight"), false);

  const pad = new InputManager(null);
  pad.pollGamepad([gamepad(0.9)]);
  pad.setCoopMode(true, { dropIn: true });
  pad.pollGamepad([gamepad(0.9)]);
  assert.equal(pad.isDown("ArrowRight"), true, "P1 keeps the only gamepad: P2 came with their own controls");
  assert.equal(pad.p2.keys.size, 0);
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

test("Dual-Phone 2P InputManager drives P1 (slot 1) & P2 (slot 2) simultaneously with zero crosstalk", () => {
  const input = new InputManager(null);
  input.setCoopMode(true);

  input.applyRemoteState(codesToMask(["ArrowRight", "KeyJ"]), 1, 1);
  input.applyRemoteState(codesToMask(["ArrowLeft", "KeyK"]), -1, 2);

  assert.equal(input.isDown("ArrowRight"), true, "Slot 1 phone moves P1 right");
  assert.equal(input.isPressed("KeyJ"), true, "Slot 1 phone punches P1");
  assert.equal(input.remoteSprintDir, 1);
  assert.equal(input.isDown("ArrowLeft"), false, "Slot 2 phone does not bleed into P1");

  assert.equal(input.p2.isDown("ArrowLeft"), true, "Slot 2 phone moves P2 left");
  assert.equal(input.p2.isPressed("KeyK"), true, "Slot 2 phone kicks P2");
  assert.equal(input.p2.remoteSprintDir, -1);
  assert.equal(input.p2.isDown("ArrowRight"), false, "Slot 1 phone does not bleed into P2");

  // Disconnecting Phone 2 clears ONLY P2 while keeping Phone 1 held state intact
  input.clearRemote(2);
  assert.equal(input.p2.isDown("ArrowLeft"), false);
  assert.equal(input.p2.remoteSprintDir, 0);
  assert.equal(input.isDown("ArrowRight"), true, "P1 remains held after P2 phone disconnects");
});

test("2P Co-op zero friendly-fire invariant holds across melee, grab, super, bullets, throws, bins, and hydrants", () => {
  const game = new GameModel();
  game.reset("normal");
  game.coop = true;
  game.super = 100;
  game.super2 = 100;

  const p1 = new FighterModel({ x: 300, y: 460, isPlayer: true, hp: 100 });
  p1.playerSlot = 1;
  const p2 = new FighterModel({ x: 322, y: 460, isPlayer: true, hp: 100 });
  p2.playerSlot = 2;
  const enemy = new FighterModel({ x: 365, y: 460, isPlayer: false, hp: 500 });

  const bullets = [];
  const throws = [];
  const bins = [];
  const hydrants = [];

  const world = {
    game,
    playerModel: p1,
    players: [p1, p2],
    enemies: [enemy],
    crates: [],
    bins,
    hydrants,
    pickups: [],
    bullets,
    throws,
    hitstop: 0,
    spawnPickup() {},
    spawnBullet(b) { bullets.push(b); },
    spawnThrow(t) { throws.push(t); },
    despawn(kind, m) {
      const map = { bullet: bullets, throw: throws };
      const list = map[kind];
      if (list) {
        const idx = list.indexOf(m);
        if (idx !== -1) list.splice(idx, 1);
      }
    },
  };
  const fx = { spark() {}, popup() {}, sound() {}, particles() {}, propHit() {}, hydrantBurst() {} };
  const combat = new CombatSystem(world, fx);

  // 1) Bidirectional melee (P1 -> P2 and P2 -> P1) deals ZERO damage to partner
  p1.facing = 1;
  p1.beginAttack("hook");
  p1.attackTimer = 8;
  combat.resolveHits();
  assert.equal(p2.hp, 100, "P1 hook never hits P2");

  p2.facing = -1;
  p2.beginAttack("kick");
  p2.attackTimer = 10;
  combat.resolveHits();
  assert.equal(p1.hp, 100, "P2 kick never hits P1");

  // Direct landHit guard prevents any accidental friendly fire even if invoked directly
  combat.landHit(p1, { kind: "hook", dmg: 25, kb: 10, range: 60 }, p2);
  assert.equal(p2.hp, 100, "landHit hard guard blocks friendly fire");

  // 2) Auto-clinch walk directly into partner never grabs teammate
  p1.state = "walk";
  p2.state = "idle";
  assert.equal(combat.tryAutoGrab(1, p1), false, "P1 walking into P2 never grabs P2");

  // 3) Lightning Super right next to partner deals ZERO friendly damage while blasting enemy
  p1.state = "idle";
  combat.trySuper(p1);
  assert.equal(p2.hp, 100, "P1 Lightning super never damages P2");
  assert.ok(enemy.hp < 500, "P1 Lightning super hits enemy");

  p2.state = "idle";
  combat.trySuper(p2);
  assert.equal(p1.hp, 100, "P2 Lightning super never damages P1");

  // 4) Pistol bullet fired by P1 straight through P2 passes harmlessly and hits enemy behind
  p1.state = "idle";
  p1.cooldown = 0;
  p1.facing = 1;
  p1.setWeapon({ kind: "pistol", def: WEAPONS.pistol, ammo: 6 });
  enemy.state = "idle";
  enemy.invul = 0;
  const enemyHpBeforeShot = enemy.hp;
  assert.equal(combat.tryShoot(p1), true);
  for (let i = 0; i < 12; i++) combat.updateBullets(1);
  assert.equal(p2.hp, 100, "P1 pistol bullet passes through P2 with zero damage");
  assert.ok(enemy.hp < enemyHpBeforeShot, "P1 pistol bullet still hits enemy behind P2");

  // 5) Thrown bottle from P1 passes straight through P2 and hits enemy behind
  p1.state = "idle";
  p1.cooldown = 0;
  p1.setWeapon({ kind: "bottle", def: WEAPONS.bottle, uses: 4 });
  enemy.state = "idle";
  enemy.invul = 0;
  const enemyHpBeforeThrow = enemy.hp;
  assert.equal(combat.throwWeapon(p1), true);
  for (let i = 0; i < 14; i++) combat.updateThrows(1);
  assert.equal(p2.hp, 100, "P1 thrown bottle passes through P2 with zero damage");
  assert.ok(enemy.hp < enemyHpBeforeThrow, "P1 thrown bottle hits enemy behind P2");

  // 6) Kicked trash bin rolls straight through P2 with zero friendly damage and bowls enemy
  const bin = new BinModel({ id: "bin_ff", x: 310, y: 460 });
  bins.push(bin);
  enemy.state = "idle";
  enemy.invul = 0;
  const enemyHpBeforeBin = enemy.hp;
  combat.kickBin(bin, 1, 460, p1);
  for (let i = 0; i < 12; i++) combat.updateBins(1);
  assert.equal(p2.hp, 100, "kicked trash bin never hits teammate P2");
  assert.ok(enemy.hp < enemyHpBeforeBin, "kicked trash bin bowls enemy");

  // 7) Bursting curb fire hydrant blasts enemy while leaving both P1 & P2 untouched
  const hydrant = { id: "hyd_ff", x: 320, y: 460, burst: false, timer: 0, hitTick: 0 };
  hydrants.push(hydrant);
  enemy.state = "idle";
  enemy.invul = 0;
  enemy.x = 330;
  const enemyHpBeforeHyd = enemy.hp;
  combat.triggerHydrant(hydrant, p1);
  combat.updateHydrants(1);
  assert.equal(p1.hp, 100, "hydrant geyser never hits P1");
  assert.equal(p2.hp, 100, "hydrant geyser never hits P2");
  assert.ok(enemy.hp < enemyHpBeforeHyd, "hydrant geyser blasts enemy");
});

test("2P Co-op scales waves & boss HP, tracks P1 vs P2 MVP stats, and triggers Team Super (Kond Brothers)", () => {
  const soloW3 = buildWaveQueue(3, { coop: false });
  const coopW3 = buildWaveQueue(3, { coop: true });
  assert.ok(coopW3.length > soloW3.length, "2P co-op spawns extra thugs per wave");
  const soloBoss = soloW3.find((e) => e.boss);
  const coopBoss = coopW3.find((e) => e.boss);
  assert.ok(coopBoss.hp > soloBoss.hp, "2P co-op scales boss HP upward");

  const game = new GameModel();
  game.reset("normal");
  game.coop = true;
  game.super = 100;
  game.super2 = 100;

  const p1 = new FighterModel({ x: 300, y: 460, isPlayer: true, hp: 100 });
  p1.playerSlot = 1;
  const p2 = new FighterModel({ x: 360, y: 460, isPlayer: true, hp: 100 });
  p2.playerSlot = 2;
  const farEnemy = new FighterModel({ x: 740, y: 500, isPlayer: false, hp: 60 });
  const events = [];
  const world = {
    game,
    playerModel: p1,
    players: [p1, p2],
    enemies: [farEnemy],
    crates: [],
    bins: [],
    hydrants: [],
    pickups: [],
    bullets: [],
    throws: [],
    hitstop: 0,
    spawnPickup() {},
    spawnBullet() {},
    spawnThrow() {},
    despawn() {},
  };
  const fx = { spark() {}, popup() {}, sound() {}, particles() {}, propHit() {}, teamSuper() {} };
  const combat = new CombatSystem(world, fx);
  combat.listener = (ev) => events.push(ev);

  // P1 fires normal Super -> arms teamSuperWindow
  assert.equal(combat.trySuper(p1), true);
  assert.ok(game.teamSuperWindow > 0 && game.teamSuperSlot === 1);
  assert.equal(farEnemy.hp, 60, "far enemy outside normal Super radius");

  // P2 fires Super shortly after while standing near P1 -> escalates into full-screen TEAM SUPER!
  assert.equal(combat.trySuper(p2), true);
  assert.ok(events.some((e) => e.type === "teamSuper"), "second partner super triggers teamSuper event");
  assert.equal(farEnemy.alive, false, "full-screen Team Super KOs far enemy across the screen");
  assert.equal(game.stats.p2Kos, 1, "P2 credited with Team Super KO");
  assert.ok(game.stats.p2Damage > 0 && game.stats.p1Damage === 0);
  assert.equal(computeCoopMvp(game.stats), 2, "P2 named co-op MVP");
});
