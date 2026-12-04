import { test } from "node:test";
import assert from "node:assert/strict";
import { rng } from "../../src/core/Random.js";
import { CHAR_SCALE } from "../../src/core/Constants.js";
import { ATTACKS, WEAPONS, SCORE, STYLE, PARRY, BIN, SUPER, COMBO_WINDOW, LOOT_TABLE, PICKUP_EFFECTS, RECOIL, BOSS_SPECIAL, COMBAT_DEPTH_BAND } from "../../src/data/combat.js";
import { CrateModel } from "../../src/models/CrateModel.js";
import { BinModel } from "../../src/models/BinModel.js";
import { BulletModel } from "../../src/models/BulletModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { makeWorld, strike } from "./helpers.js";

test("a player punch in reach damages the enemy and feeds combo, score and super", () => {
  rng.seed(1);
  const { world, combat, events } = makeWorld({ enemies: [{ x: 330, facing: -1 }] });
  strike(world.playerModel, "punch");
  combat.resolveHits();
  const e = world.enemies[0];
  assert.equal(e.hp, 100 - ATTACKS.punch.dmg);
  assert.equal(world.game.combo, 1);
  assert.equal(world.game.comboTimer, COMBO_WINDOW);
  assert.equal(world.game.score, SCORE.punch);
  assert.equal(world.game.super, SUPER.gainPunch);
  assert.ok(world.playerModel.hitDone);
  assert.ok(events.some(([k, v]) => k === "popup" && v === `-${ATTACKS.punch.dmg}`));
});

test("no hit outside the depth lane or behind the attacker", () => {
  const offLane = makeWorld({ enemies: [{ x: 330, y: 470 + 40 }] });
  strike(offLane.world.playerModel);
  offLane.combat.resolveHits();
  assert.equal(offLane.world.enemies[0].hp, 100);

  const behind = makeWorld({ enemies: [{ x: 250 }] });
  strike(behind.world.playerModel);
  behind.combat.resolveHits();
  assert.equal(behind.world.enemies[0].hp, 100);
});

test("a shielder facing the attacker blocks; from behind the hit lands in full", () => {
  rng.seed(3);
  const front = makeWorld({ enemies: [{ x: 330, facing: -1, archetype: "shielder" }] });
  strike(front.world.playerModel, "kick");
  front.combat.resolveHits();
  assert.equal(front.world.enemies[0].hp, 100 - Math.max(1, Math.round(ATTACKS.kick.dmg * 0.25)));
  const chip = Math.max(1, Math.round(ATTACKS.kick.dmg * 0.25));
  assert.ok(front.events.some(([k, v]) => k === "popup" && v === `-${chip} ԿԼԱՆԿ!`), "block popup shows the chip damage");
  assert.ok(front.world.enemies[0].blockFlash > 0 && front.world.enemies[0].flash === 0, "steel flash instead of the hit flash");

  const back = makeWorld({ enemies: [{ x: 330, facing: 1, archetype: "shielder" }] });
  strike(back.world.playerModel, "kick");
  back.combat.resolveHits();
  assert.equal(back.world.enemies[0].hp, 100 - ATTACKS.kick.dmg);
});

test("a lid in the player's hands blocks bullets coming from the front and wears on each block", () => {
  const { world, combat } = makeWorld({ player: { facing: -1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 2 } } });
  world.bullets.push(new BulletModel({ x: 290, gy: 470, ry: 420, vx: 9.5, dmg: 9, fromPlayer: false }));
  combat.updateBullets(1);
  assert.equal(world.playerModel.hp, 98);
  assert.equal(world.playerModel.weapon?.uses, 1);
  assert.equal(world.bullets.length, 0);

  // second block breaks the lid
  world.playerModel.invul = 0;
  world.playerModel.state = "idle";
  world.bullets.push(new BulletModel({ x: 290, gy: 470, ry: 420, vx: 9.5, dmg: 9, fromPlayer: false }));
  combat.updateBullets(1);
  assert.equal(world.playerModel.weapon, null);
});

test("an airborne knocked-down shielder does not block bullets", () => {
  const { world, combat } = makeWorld({ enemies: [{ x: 340, facing: -1, archetype: "shielder" }] });
  const e = world.enemies[0];
  e.state = "down";
  e.z = 12;
  world.bullets.push(new BulletModel({ x: 330, gy: 470, ry: 420, vx: 9.5, dmg: 24, fromPlayer: true }));
  combat.updateBullets(1);
  assert.equal(e.hp, 100 - 24);
});

test("breaking a crate drops loot", () => {
  rng.seed(5);
  const { world, combat } = makeWorld();
  const crate = new CrateModel({ x: 330, y: 470 });
  world.crates.push(crate);
  combat.hitCrate(crate, 1);
  assert.equal(world.crates.length, 1);
  combat.hitCrate(crate, 1);
  assert.equal(world.crates.length, 0);
  assert.equal(world.pickups.length, 1);
  assert.ok(LOOT_TABLE.some(([, type]) => type === world.pickups[0].type));
});

test("shawarma heals up to max HP; a weapon is not picked up while holding one", () => {
  const { world, combat } = makeWorld({ player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 2 } } });
  world.playerModel.hp = 90;
  assert.ok(combat.applyPickup(new PickupModel({ x: 0, y: 0, type: "shawarma" })));
  assert.equal(world.playerModel.hp, 100);
  assert.equal(combat.applyPickup(new PickupModel({ x: 0, y: 0, type: "bottle" })), false);
});

test("a killed gunner always drops a pistol with 3-6 rounds", () => {
  for (let seed = 1; seed <= 20; seed++) {
    rng.seed(seed);
    const { world, combat } = makeWorld({ enemies: [{ x: 330 }] });
    world.enemies[0].gunner = true;
    combat.onKill(world.enemies[0]);
    assert.equal(world.pickups[0].type, "pistol");
    assert.ok(world.pickups[0].meta.ammo >= 3 && world.pickups[0].meta.ammo <= 6);
  }
});

test("body collisions push overlapping fighters apart symmetrically", () => {
  const { world, combat } = makeWorld({ enemies: [{ x: 305 }] });
  const before = world.playerModel.x + world.enemies[0].x;
  combat.resolveBodyCollisions();
  assert.ok(world.enemies[0].x - world.playerModel.x > 5);
  assert.ok(Math.abs(world.playerModel.x + world.enemies[0].x - before) < 1e-9);
});

test("ground attacks juggle a knocked-down target near the top of its arc", () => {
  rng.seed(2);
  const { world, combat } = makeWorld({ enemies: [{ x: 330 }] });
  const e = world.enemies[0];
  e.applyHit(1, 1, 0, true);
  for (let i = 0; i < 7; i++) e.update(1);
  assert.ok(e.z > 15, `target is high in the air (z=${e.z})`);
  strike(world.playerModel);
  combat.resolveHits();
  assert.equal(e.hp, 100 - 1 - ATTACKS.punch.dmg);
});

test("a jumping (not knocked-down) target still dodges ground attacks", () => {
  const { world, combat } = makeWorld({ enemies: [{ x: 330 }] });
  const e = world.enemies[0];
  e.jump();
  for (let i = 0; i < 6; i++) e.update(1);
  strike(world.playerModel);
  combat.resolveHits();
  assert.equal(e.hp, 100);
});

test("one swing hits every enemy in reach and wears a weapon once", () => {
  rng.seed(4);
  const { world, combat } = makeWorld({
    player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 5 } },
    enemies: [{ x: 335, facing: -1 }, { x: 345, y: 476, facing: -1 }],
  });
  strike(world.playerModel);
  combat.resolveHits();
  assert.deepEqual(world.enemies.map((e) => e.hp), [100 - WEAPONS.stick.dmg, 100 - WEAPONS.stick.dmg]);
  assert.equal(world.playerModel.weapon.uses, 4);
  assert.equal(world.game.combo, 2);
});

test("a blocked hit builds no combo, score or super", () => {
  rng.seed(3);
  const { world, combat } = makeWorld({ enemies: [{ x: 330, facing: -1, archetype: "shielder" }] });
  strike(world.playerModel, "kick");
  combat.resolveHits();
  assert.equal(world.game.combo, 0);
  assert.equal(world.game.score, 0);
  assert.equal(world.game.super, 0);
});

test("shooting and throwing use a recoil pose: no lunge, no punch chain", () => {
  const { world, combat } = makeWorld({ player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 5 } } });
  const p = world.playerModel;
  const x0 = p.x;
  combat.throwWeapon();
  assert.equal(p.state, "recoil");
  while (p.state === "recoil") p.update(1);
  assert.equal(p.x, x0);
  assert.ok(p.chainWindow <= 0);

  combat.fireBullet(p, 1);
  assert.equal(world.bullets[0].dmg, WEAPONS.pistol.dmg);
});

test("kill() kills even an invulnerable, grounded fighter", () => {
  const { world } = makeWorld({ enemies: [{ x: 400 }] });
  const e = world.enemies[0];
  e.applyHit(1, 1, 0, true);
  e.z = 0;
  e.invul = 50;
  e.kill();
  assert.equal(e.alive, false);
  assert.equal(e.hp, 0);
});

test("a killed shielder drops its trash-can lid; wave 9 boss drops the medal first", () => {
  rng.seed(10);
  const s = makeWorld({ enemies: [{ x: 330, archetype: "shielder", weapon: { kind: "lid", def: { ...WEAPONS.lid, melee: false } } }] });
  s.combat.onKill(s.world.enemies[0]);
  assert.equal(s.world.enemies[0].weapon, null);
  assert.equal(s.world.pickups[0]?.type, "lid");

  const b = makeWorld({ enemies: [{ x: 330, archetype: "shielder" }] });
  b.world.game.wave = 9;
  b.world.enemies[0].boss = true;
  b.combat.onKill(b.world.enemies[0]);
  assert.equal(b.world.pickups[0]?.type, "medal");
});

test("tryShoot() and throwWeapon() enforce canAct cooldown", () => {
  const { world, combat } = makeWorld({ player: { weapon: { kind: "pistol", def: WEAPONS.pistol, ammo: 2 } } });
  const p = world.playerModel;
  assert.equal(combat.tryShoot(), true);
  assert.equal(p.weapon.ammo, 1);
  assert.equal(world.bullets.length, 1);

  // drain recoil -> player enters cooldown = RECOIL.playerCooldown
  while (p.state === "recoil") p.update(1);
  assert.equal(p.cooldown, RECOIL.playerCooldown);
  assert.equal(combat.tryShoot(), false, "cannot shoot during cooldown");
  assert.equal(combat.throwWeapon(), false, "cannot throw during cooldown");

  for (let i = 0; i < RECOIL.playerCooldown; i++) p.update(1);
  assert.equal(combat.tryShoot(), true, "can shoot once cooldown finishes");
  assert.equal(p.weapon, null, "empty pistol is discarded");
});

test("melee weapon hook finisher deals bonus damage and wears the weapon once", () => {
  rng.seed(7);
  const { world, combat } = makeWorld({
    player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 4 } },
    enemies: [{ x: 350, facing: -1 }],
  });
  strike(world.playerModel, "hook");
  combat.resolveHits();
  const expectedDmg = WEAPONS.stick.dmg + (ATTACKS.hook.dmg - ATTACKS.punch.dmg);
  assert.equal(world.enemies[0].hp, 100 - expectedDmg);
  assert.equal(world.playerModel.weapon.uses, 3);
});

test("picking up grandpa's medal awards score and sets waveClearDelay", () => {
  const { world, combat } = makeWorld();
  assert.ok(combat.applyPickup(new PickupModel({ x: 300, y: 470, type: "medal" })));
  assert.equal(world.game.score, PICKUP_EFFECTS.medalScore);
  assert.ok(world.game.waveClearDelay > 0);
});

test("a shielder blocks thrown weapons from the front and takes full damage from behind", () => {
  const front = makeWorld({
    player: { weapon: { kind: "bottle", def: WEAPONS.bottle, uses: 4 } },
    enemies: [{ x: 332, facing: -1, archetype: "shielder" }],
  });
  front.combat.throwWeapon();
  front.combat.updateThrows(1);
  const chip = Math.max(1, Math.round(WEAPONS.bottle.throwDmg * 0.25));
  assert.equal(front.world.enemies[0].hp, 100 - chip);
  assert.equal(front.world.enemies[0].state, "hurt", "blocked throw does not knock down");
  assert.equal(front.world.game.combo, 0, "blocked throw adds no combo");
  assert.equal(front.world.pickups.length, 0, "bottle still shatters on the shield");

  const back = makeWorld({
    player: { weapon: { kind: "bottle", def: WEAPONS.bottle, uses: 4 } },
    enemies: [{ x: 332, facing: 1, archetype: "shielder" }],
  });
  back.combat.throwWeapon();
  back.combat.updateThrows(1);
  assert.equal(back.world.enemies[0].hp, 100 - WEAPONS.bottle.throwDmg);
  assert.equal(back.world.enemies[0].state, "down", "unblocked bottle knocks down");
  assert.equal(back.world.game.combo, 1);
});

test("thrown weapons respect boss knockdown resistance", () => {
  let resisted = 0;
  let floored = 0;
  for (let seed = 1; seed <= 30; seed++) {
    rng.seed(seed);
    const { world, combat } = makeWorld({
      player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 4 } },
      enemies: [{ x: 332, facing: -1 }],
    });
    world.enemies[0].boss = true;
    combat.throwWeapon();
    combat.updateThrows(1);
    if (world.enemies[0].state === "down") floored++;
    else resisted++;
  }
  assert.ok(resisted > 0 && floored > 0, `expected both resist (${resisted}) and knockdown (${floored})`);
});

test("food picked up at full HP awards bonus score and plays the coin chime", () => {
  const { world, combat, events } = makeWorld();
  assert.ok(combat.applyPickup(new PickupModel({ x: 300, y: 470, type: "shawarma" })));
  assert.equal(world.game.score, PICKUP_EFFECTS.shawarmaFullBonus);
  assert.ok(events.some(([k, v]) => k === "sound" && v === "coin"));

  assert.ok(combat.applyPickup(new PickupModel({ x: 300, y: 470, type: "khorovats" })));
  assert.equal(world.game.score, PICKUP_EFFECTS.shawarmaFullBonus + PICKUP_EFFECTS.khorovatsFullBonus);
});

test("enemy thrown bottle hits the player, respects lid block, and never awards player combo", () => {
  const unblocked = makeWorld({ enemies: [{ x: 336, facing: -1 }] });
  unblocked.combat.enemyThrow(unblocked.world.enemies[0], "bottle");
  unblocked.combat.updateThrows(1);
  assert.equal(unblocked.world.playerModel.hp, 100 - BOSS_SPECIAL.madoBottleDmg);
  assert.equal(unblocked.world.game.combo, 0);
  assert.equal(unblocked.world.pickups.length, 0);

  const blocked = makeWorld({
    player: { facing: 1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 3 } },
    enemies: [{ x: 336, facing: -1 }],
  });
  blocked.combat.enemyThrow(blocked.world.enemies[0], "bottle");
  blocked.combat.updateThrows(1);
  const chip = Math.max(1, Math.round(BOSS_SPECIAL.madoBottleDmg * 0.25));
  assert.equal(blocked.world.playerModel.hp, 100 - chip);
  assert.equal(blocked.world.playerModel.weapon.uses, 2);
});

test("boss sweep extraLane reaches targets outside the standard melee depth band", () => {
  const { world, combat } = makeWorld({
    enemies: [{ x: 340, y: 470 + COMBAT_DEPTH_BAND * CHAR_SCALE + 6, facing: -1 }],
  });
  const boss = world.enemies[0];
  Object.assign(boss, { state: "attack", attackKind: "sweep", attackTimer: ATTACKS.sweep.from, hitDone: false });
  combat.resolveHits();
  assert.ok(world.playerModel.hp < 100, "sweep extraLane reached the player");
});

test("non-breaking crate hit sets wobble/flash state, plays woodHit, and decays via update(dt)", () => {
  const { world, combat, events } = makeWorld();
  const crate = new CrateModel({ x: 330, y: 470 });
  world.crates.push(crate);
  combat.hitCrate(crate, 1, 1);
  assert.equal(crate.hp, 1);
  assert.ok(crate.flash > 0 && crate.shake > 0, "crate flashes and wobbles on impact");
  assert.equal(crate.hitDir, 1);
  assert.ok(events.some(([k, v]) => k === "sound" && v === "woodHit"), "plays hollow wood hit sound");
  for (let i = 0; i < 30; i++) crate.update(1);
  assert.equal(crate.flash, 0);
  assert.equal(crate.shake, 0);
});

test("KO slow-mo triggers on final wave enemy KO and scales higher on boss KO", () => {
  // Mid-wave kill does not trigger KO slow-mo and plays standard ko sound
  const mid = makeWorld({ enemies: [{ x: 330 }, { x: 420 }] });
  mid.world.enemies[0].kill();
  mid.combat.onKill(mid.world.enemies[0]);
  assert.equal(mid.world.game.koSlowMo, 0);
  assert.ok(mid.events.some(([k, v]) => k === "sound" && v === "ko"));

  // Final wave enemy triggers wave-finisher KO slow-mo + sub-drop sound
  mid.world.enemies[1].kill();
  mid.combat.onKill(mid.world.enemies[1]);
  assert.ok(mid.world.game.koSlowMo >= 15 && mid.world.game.zoomPunch >= 10);
  assert.ok(mid.events.some(([k, v]) => k === "sound" && v === "koSlowMo"));

  // Boss KO triggers stronger dramatic slow-mo + zoom punch even if minions remain
  const bossWorld = makeWorld({ enemies: [{ x: 330 }, { x: 420 }] });
  bossWorld.world.enemies[0].boss = true;
  bossWorld.world.enemies[0].kill();
  bossWorld.combat.onKill(bossWorld.world.enemies[0]);
  assert.ok(bossWorld.world.game.koSlowMo > mid.world.game.koSlowMo);
  assert.ok(bossWorld.world.game.zoomPunch > mid.world.game.zoomPunch);
  assert.ok(bossWorld.events.some(([k, v]) => k === "sound" && v === "koSlowMo"));

  // Unarmed hook finisher plays the comboFinisher accent
  const hookWorld = makeWorld({ enemies: [{ x: 330, facing: -1 }] });
  strike(hookWorld.world.playerModel, "hook");
  hookWorld.combat.resolveHits();
  assert.ok(hookWorld.events.some(([k, v]) => k === "sound" && v === "comboFinisher"));
});

test("difficulty scales score multiplier and enemy projectile damage while tracking run stats", () => {
  rng.seed(21);
  const hard = makeWorld({ enemies: [{ x: 330, hp: ATTACKS.punch.dmg, facing: -1 }] });
  hard.world.game.difficulty = "hard";
  strike(hard.world.playerModel, "punch");
  hard.combat.resolveHits();
  assert.equal(hard.world.game.stats.kos, 1);
  assert.equal(hard.world.game.stats.maxCombo, 1);
  assert.equal(hard.world.game.stats.damageDealt, ATTACKS.punch.dmg);
  assert.ok(hard.world.game.score > SCORE.punch + SCORE.kill, "hard difficulty boosts score");

  const easy = makeWorld({ enemies: [{ x: 340, facing: -1 }] });
  easy.world.game.difficulty = "easy";
  easy.combat.fireBullet(easy.world.enemies[0], -1);
  const hardShot = makeWorld({ enemies: [{ x: 340, facing: -1 }] });
  hardShot.world.game.difficulty = "hard";
  hardShot.combat.fireBullet(hardShot.world.enemies[0], -1);
  assert.ok(hardShot.world.bullets[0].dmg > easy.world.bullets[0].dmg, "hard enemy bullets deal more damage than easy");

  // Taking damage increments stats.damageTaken
  hardShot.world.bullets[0].x = 305;
  hardShot.combat.updateBullets(1);
  assert.equal(hardShot.world.game.stats.damageTaken, hardShot.world.playerModel.maxHp - hardShot.world.playerModel.hp);
});

test("combo finishers award SCORE.finisher and style milestones award one-shot bonuses at ×5 / ×10 / ×15", () => {
  rng.seed(31);
  const { world, combat } = makeWorld({ enemies: [{ x: 330, hp: 500, facing: -1 }] });
  const styleEvents = [];
  combat.listener = (ev) => { if (ev.type === "style") styleEvents.push(ev); };

  // Hook finisher scores SCORE.finisher instead of SCORE.punch and tracks stats.finishers
  strike(world.playerModel, "hook");
  combat.resolveHits();
  assert.equal(world.game.score, SCORE.finisher);
  assert.equal(world.game.stats.finishers, 1);

  // Reach ×5, ×10, ×15 style milestones cleanly once per streak
  for (let i = 1; i < STYLE.tier3; i++) {
    combat.bumpCombo();
  }
  assert.equal(world.game.combo, STYLE.tier3);
  assert.equal(world.game.styleTier, 3);
  assert.deepEqual(styleEvents.map((e) => e.tier), [1, 2, 3]);
  assert.equal(world.game.score, SCORE.finisher + STYLE.bonus1 + STYLE.bonus2 + STYLE.bonus3);

  // Extra combo hits above tier 3 do not re-fire tier 3 bonus
  combat.bumpCombo();
  assert.equal(styleEvents.length, 3);
});

test("perfect lid parry reflects bullets, deflects bottles, and staggers melee attackers with 0 wear", () => {
  rng.seed(32);
  // 1. Bullet ricochet via active lid swing
  const bul = makeWorld({
    player: { facing: -1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 3 } },
    enemies: [{ x: 200, hp: 100, facing: 1 }],
  });
  Object.assign(bul.world.playerModel, { state: "attack", attackKind: "punch", attackTimer: 3, hitDone: false });
  bul.world.bullets.push(new BulletModel({ x: 292, gy: 470, ry: 420, vx: 9.5, dmg: 9, fromPlayer: false }));
  bul.combat.updateBullets(1);
  assert.equal(bul.world.playerModel.hp, 100, "0 damage taken on bullet ricochet");
  assert.equal(bul.world.playerModel.weapon.uses, 3, "0 lid wear on perfect parry");
  assert.equal(bul.world.bullets.length, 1, "bullet remains alive after ricochet");
  assert.equal(bul.world.bullets[0].fromPlayer, true);
  assert.equal(bul.world.bullets[0].ricocheted, true);
  assert.ok(bul.world.bullets[0].vx < -9.5, "ricocheted bullet reverses and accelerates");
  assert.equal(bul.world.game.score, SCORE.parry);
  assert.equal(bul.world.game.stats.parries, 1);
  assert.ok(bul.events.some(([k, v]) => k === "sound" && v === "parry"));

  // Step ricocheted bullet until it strikes the shooter at x=200
  for (let i = 0; i < 15 && bul.world.bullets.length > 0; i++) bul.combat.updateBullets(1);
  assert.equal(bul.world.enemies[0].hp, 100 - Math.round(9 * PARRY.ricochetDmgMul), "ricocheted bullet damages shooter");

  // 2. Melee stagger via snap-turn parryWindow
  const mel = makeWorld({
    player: { facing: 1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 3 } },
    enemies: [{ x: 332, facing: -1 }],
  });
  mel.world.playerModel.parryWindow = PARRY.turnWindow;
  strike(mel.world.enemies[0], "punch");
  mel.combat.resolveHits();
  assert.equal(mel.world.playerModel.hp, 100, "0 damage on melee parry");
  assert.equal(mel.world.playerModel.weapon.uses, 3, "0 lid wear on melee parry");
  assert.equal(mel.world.enemies[0].state, "hurt");
  assert.ok(mel.world.enemies[0].hurtTimer >= PARRY.staggerFrames, "attacker staggered wide open");

  // 3. Thrown bottle deflect
  const thr = makeWorld({
    player: { facing: 1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 3 } },
    enemies: [{ x: 336, facing: -1 }],
  });
  thr.world.playerModel.parryWindow = PARRY.turnWindow;
  thr.combat.enemyThrow(thr.world.enemies[0], "bottle");
  thr.combat.updateThrows(1);
  assert.equal(thr.world.playerModel.hp, 100);
  assert.equal(thr.world.throws.length, 1);
  assert.equal(thr.world.throws[0].fromPlayer, true, "deflected bottle now belongs to player");
  assert.ok(thr.world.throws[0].vx > 0, "deflected bottle flies back toward boss");
});

test("kickable street trash bins bowl through enemies, slam parked cars, and drop a lid or loot on break", () => {
  rng.seed(33);
  const { world, combat, events } = makeWorld({
    enemies: [{ x: 390, y: 460, hp: 100, facing: -1 }, { x: 430, y: 460, hp: 100, facing: -1 }],
  });
  world.playerModel.y = 460;
  const bin = new BinModel({ id: "bin_test", x: 332, y: 452 });
  world.bins.push(bin);

  // Kick 1 launches bin tumbling across the lane into both enemies
  strike(world.playerModel, "kick");
  combat.resolveHits();
  assert.equal(bin.hp, BIN.hp - 1);
  assert.ok(bin.rolling, "bin launched into rolling state");
  assert.ok(events.some(([k, v]) => k === "sound" && v === "binKick"));

  for (let i = 0; i < 45; i++) combat.updateBins(1);
  assert.equal(world.enemies[0].hp, 100 - BIN.dmg, "first enemy bowled over");
  assert.equal(world.enemies[1].hp, 100 - BIN.dmg, "second enemy bowled over");
  assert.equal(world.enemies[0].state, "down");
  assert.equal(world.bins.length, 1, "bin survives first launch");

  // Kick 2 finishes the bin's durability -> breaks when roll stops and drops lid or loot
  world.playerModel.x = bin.x - 24;
  world.playerModel.y = bin.y;
  strike(world.playerModel, "punch");
  combat.resolveHits();
  assert.equal(bin.hp, 0);
  for (let i = 0; i < 90 && world.bins.length > 0; i++) combat.updateBins(1);
  assert.equal(world.bins.length, 0, "bin broke after final launch");
  assert.equal(world.pickups.length, 1, "broken bin dropped lid or loot");
  const dropped = world.pickups[0].type;
  assert.ok(dropped === "lid" || LOOT_TABLE.some(([, type]) => type === dropped));
});

test("stationary trash bins stay anchored in their own zones during zone lock and GO advance", () => {
  const { world, combat } = makeWorld();
  world.activeMinX = 0;
  world.activeMaxX = 1640;

  const zone1Bin = new BinModel({ id: "bin_1", x: 432, y: 390 });
  const zone2Bin = new BinModel({ id: "bin_2", x: 3032, y: 390 });
  const zone3Bin = new BinModel({ id: "bin_3", x: 4115, y: 390 });
  world.bins.push(zone1Bin, zone2Bin, zone3Bin);

  // While locked in Zone 1, Zone 2 & Zone 3 bins must remain at their authored positions
  combat.updateBins(1);
  assert.equal(zone1Bin.x, 432, "Zone 1 bin stays put");
  assert.equal(zone2Bin.x, 3032, "Zone 2 bin is not pulled back to Zone 1 maxX");
  assert.equal(zone3Bin.x, 4115, "Zone 3 bin is not pulled back to Zone 1 maxX");

  // During GO -> advance into Zone 2, ratcheting activeMinX past bin_1 must NOT drag bin_1 along
  world.activeMaxX = 3140;
  for (let minX = 100; minX <= 1460; minX += 120) {
    world.activeMinX = minX;
    combat.updateBins(1);
  }
  assert.equal(zone1Bin.x, 432, "Zone 1 bin stays behind when camera/zoneMinX advances");
  assert.equal(zone2Bin.x, 3032, "Zone 2 bin stays at its authored spot");

  // A kicked bin rolling inside the active zone still bounces off the active zone edges
  const kicked = new BinModel({ id: "bin_kicked", x: 1495, y: 450 });
  world.bins.push(kicked);
  kicked.kick(-1, 450);
  for (let i = 0; i < 6; i++) combat.updateBins(1);
  assert.ok(kicked.x >= world.activeMinX + 22, "kicked bin bounces off active zone left edge");
  assert.ok(kicked.vx > 0, "kicked bin reversed velocity on zone wall bounce");
});

test("finishers and perfect parries trigger zoomPunch/shake and last-charge weapons play weaponLow", () => {
  rng.seed(34);
  // 1. Combo finisher triggers crisp micro zoomPunch + camera shake
  const fin = makeWorld({ enemies: [{ x: 330, hp: 100, facing: -1 }] });
  strike(fin.world.playerModel, "hook");
  fin.combat.resolveHits();
  assert.ok(fin.world.game.zoomPunch >= 5, "finisher kicks zoomPunch");
  assert.ok(fin.world.game.shake >= 6, "finisher kicks camera shake");

  // 2. Perfect parry triggers zoomPunch + shake
  const par = makeWorld({
    player: { facing: 1, weapon: { kind: "lid", def: WEAPONS.lid, uses: 3 } },
    enemies: [{ x: 332, facing: -1 }],
  });
  par.world.playerModel.parryWindow = PARRY.turnWindow;
  strike(par.world.enemies[0], "punch");
  par.combat.resolveHits();
  assert.ok(par.world.game.zoomPunch >= 7, "parry kicks zoomPunch");
  assert.ok(par.world.game.shake >= 6, "parry kicks camera shake");

  // 3. Pistol dropping to 1 round plays weaponLow; melee dropping to 1 use plays weaponLow
  const gun = makeWorld({
    player: { weapon: { kind: "pistol", def: WEAPONS.pistol, ammo: 2 } },
    enemies: [{ x: 460, hp: 100 }],
  });
  assert.equal(gun.combat.tryShoot(), true);
  assert.equal(gun.world.playerModel.weapon.ammo, 1);
  assert.ok(gun.events.some(([k, v]) => k === "sound" && v === "weaponLow"), "pistol 2->1 plays weaponLow");

  const bat = makeWorld({
    player: { weapon: { kind: "stick", def: WEAPONS.stick, uses: 2 } },
    enemies: [{ x: 335, hp: 100 }],
  });
  strike(bat.world.playerModel, "punch");
  bat.combat.resolveHits();
  assert.equal(bat.world.playerModel.weapon.uses, 1);
  assert.ok(bat.events.some(([k, v]) => k === "sound" && v === "weaponLow"), "bat 2->1 plays weaponLow");
});
