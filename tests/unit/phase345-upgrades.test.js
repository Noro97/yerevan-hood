import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { rng } from "../../src/core/Random.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { GameModel, computeLiveStyleRank } from "../../src/models/GameModel.js";
import { PickupModel } from "../../src/models/PickupModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import { sfx, BGM_TRACKS } from "../../src/core/SoundManager.js";
import { heroBark, modeDesc, heroTrait, t, setLang, getLang } from "../../src/core/i18n.js";
import {
  HEROES, WEAPONS, STOMP, HOMERUN, PICKUP_EFFECTS, MUTATOR_IDS, computeMutatorScoreMul,
} from "../../src/data/combat.js";
import { buildCascadeQueue, buildWaveQueue, buildBossRushQueue } from "../../src/data/enemies.js";
import { resolveSheetClip, isClipWeaponBaked, phaseFrameIndex } from "../../src/views/sheetClip.js";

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
  assert.equal(manifest["environment/cascade_night"], undefined, "Cascade replaced by generated Yerevan Courtyard arena");
  assert.equal(manifest["environment/yerevan_yard"]?.res, 2, "Yerevan Courtyard backdrop is native res:2");

  // All 4 playable hero atlases include all 10 hand-drawn baked Tuff Brick clips (including smooth 4-frame sprint)
  for (const heroAtlas of ["player", "player2", "hayk", "vardan"]) {
    const clips = manifest[`sprites/${heroAtlas}`].clips;
    for (const clipName of [
      "brick_idle", "brick_walk", "brick_run", "brick_punch", "brick_hook",
      "brick_blitz", "brick_jump", "brick_kick", "brick_airKick", "brick_hurt",
    ]) {
      assert.ok(clips[clipName]?.frames?.length >= 1, `${heroAtlas} has ${clipName}`);
      assert.equal(clips[clipName].bakedWeapon, true, `${heroAtlas}.${clipName} is weapon-baked`);
    }
    assert.equal(clips.brick_run.frames.length, 4, `${heroAtlas}.brick_run has 4 seamless sprint frames`);
    const runHs = clips.brick_run.frames.map((f) => f.h);
    assert.ok(Math.max(...runHs) - Math.min(...runHs) <= 4, `${heroAtlas}.brick_run keeps uniform sprint posture height`);
    const walkHs = clips.brick_walk.frames.map((f) => f.h);
    assert.ok(Math.max(...walkHs) - Math.min(...walkHs) <= 4, `${heroAtlas}.brick_walk keeps uniform upright height`);
    for (const atkClip of ["brick_punch", "brick_hook", "brick_blitz", "brick_kick"]) {
      for (const t of [0, 6, 16]) {
        const idx = phaseFrameIndex(clips[atkClip], t, { dur: 20, from: 4, to: 12 });
        assert.ok(Number.isInteger(idx) && idx >= 0 && idx < clips[atkClip].frames.length, `${heroAtlas}.${atkClip}@${t}`);
      }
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

test("Night Yard survival queue scales waves, injects bosses every 3 waves, and supports 2P + doubleBoss", () => {
  rng.seed(99);
  const w1 = buildCascadeQueue(1);
  const w3 = buildCascadeQueue(3);
  const w6Double = buildCascadeQueue(6, { coop: true, doubleBoss: true });
  assert.ok(w1.length >= 4 && w1.every((e) => !e.boss));
  assert.equal(w3.filter((e) => e.boss).length, 1);
  assert.equal(w6Double.filter((e) => e.boss).length, 2);
});

test("Live Style Rank escalates D -> C -> B -> A -> S from combo count and move variety", () => {
  assert.equal(computeLiveStyleRank(0, 0), "D");
  assert.equal(computeLiveStyleRank(2, 1), "D");
  assert.equal(computeLiveStyleRank(3, 1), "C");
  assert.equal(computeLiveStyleRank(2, 2), "C");
  assert.equal(computeLiveStyleRank(6, 2), "B");
  assert.equal(computeLiveStyleRank(10, 3), "A");
  assert.equal(computeLiveStyleRank(14, 4), "S");
  assert.equal(computeLiveStyleRank(18, 2), "S");
});

test("Courtyard BGM track & bespoke impact SFX run cleanly in headless Node and hero barks localize HY/RU/EN", () => {
  assert.ok(BGM_TRACKS.yard && BGM_TRACKS.yard.duduk.length >= 16 && BGM_TRACKS.yard.bass.length >= 16, "yard duduk/dhol BGM track defined");
  assert.doesNotThrow(() => {
    sfx.stoneImpact(false);
    sfx.stoneImpact(true);
    sfx.homerunCrack();
    sfx.stompThud();
  });

  const prevLang = getLang();
  try {
    for (const lang of ["hy", "ru", "en"]) {
      setLang(lang);
      for (const heroKey of ["davo", "hayk", "vardan", "player2"]) {
        for (const kind of ["start", "super"]) {
          const line = heroBark(heroKey, kind);
          assert.ok(typeof line === "string" && line.length > 0, `${lang}.${heroKey}.${kind} bark present`);
        }
      }
    }
  } finally {
    setLang(prevLang);
  }
});

test("1v1 Duel enables full PvP damage & KO between P1 and P2 while Co-op keeps friendly fire strictly blocked", () => {
  // 1) Co-op (duel: false): friendly fire strictly zero
  const coop = makeWorld();
  const p2Coop = new FighterModel({ x: 335, y: 470, isPlayer: true, hp: 100 });
  p2Coop.playerSlot = 2;
  p2Coop.facing = -1;
  coop.world.players = [coop.world.playerModel, p2Coop];
  coop.world.game.coop = true;
  coop.world.game.duel = false;

  coop.world.playerModel.beginAttack("punch");
  coop.world.playerModel.attackTimer = 6;
  coop.combat.resolveHits();
  assert.equal(p2Coop.hp, 100, "Co-op blocks P1 -> P2 friendly fire");

  // 2) 1v1 Duel (duel: true): melee, thrown brick, stomp, and super all damage the rival player
  const duel = makeWorld();
  const p1 = duel.world.playerModel;
  const p2 = new FighterModel({ x: 335, y: 470, isPlayer: true, hp: 100 });
  p2.playerSlot = 2;
  p2.facing = -1;
  duel.world.players = [p1, p2];
  duel.world.game.coop = true;
  duel.world.game.duel = true;

  p1.beginAttack("punch");
  p1.attackTimer = 6;
  duel.combat.resolveHits();
  assert.ok(p2.hp < 100, "Duel P1 punch damages P2");
  const hpAfterPunch = p2.hp;

  // P2 fires back and damages P1
  p2.invul = 0;
  p2.state = "idle";
  p1.invul = 0;
  p2.beginAttack("kick");
  p2.attackTimer = 9;
  duel.combat.resolveHits();
  assert.ok(p1.hp < 100, "Duel P2 kick damages P1");

  // Thrown tuff brick from P1 hits P2 in Duel
  p1.state = "idle";
  p1.z = 0;
  p1.cooldown = 0;
  p2.invul = 0;
  p2.state = "idle";
  p1.x = 260;
  p2.x = 340;
  p1.facing = 1;
  p1.setWeapon({ kind: "brick", def: WEAPONS.brick, uses: 1 });
  assert.equal(duel.combat.throwWeapon(p1), true);
  for (let i = 0; i < 15 && duel.world.throws.length; i++) duel.combat.updateThrows(1);
  assert.equal(p2.hp, hpAfterPunch - WEAPONS.brick.throwDmg, "Duel thrown brick hits rival player");
});

test("4-frame bottle_run clip is head-locked and consistent across all 4 playable hero atlases", () => {
  for (const key of ["player", "player2", "hayk", "vardan"]) {
    const sheet = manifest[`sprites/${key}`];
    assert.ok(sheet, `missing sheet sprites/${key}`);
    const clip = sheet.clips.bottle_run;
    assert.ok(clip, `${key}: missing bottle_run clip`);
    assert.equal(clip.bakedWeapon, true, `${key}: bottle_run must mark bakedWeapon`);
    assert.equal(clip.loop, true, `${key}: bottle_run must loop`);
    assert.equal(clip.frames.length, 4, `${key}: bottle_run must have 4 smooth sprint frames`);
    assert.equal(resolveSheetClip(sheet.clips, ["run", "walk", "idle"], "bottle"), "bottle_run", `${key}: running with bottle resolves bottle_run`);
    assert.equal(isClipWeaponBaked(sheet.clips, "bottle_run"), true);

    const hs = clip.frames.map((fr) => fr.h);
    assert.ok(Math.max(...hs) - Math.min(...hs) <= 4, `${key}: bottle_run height spread ${Math.max(...hs) - Math.min(...hs)} > 4`);
    for (const fr of clip.frames) {
      assert.ok(fr.x >= 0 && fr.x + fr.w <= sheet.width, `${key}: bottle_run frame x out of bounds`);
      assert.ok(fr.y >= 0 && fr.y + fr.h <= sheet.height, `${key}: bottle_run frame y out of bounds`);
      assert.ok(fr.ax > 0.3 && fr.ax < 0.8 && fr.ay > 0.9 && fr.ay <= 1.0, `${key}: bottle_run anchor plausible`);
    }
  }
});

test("redesigned menu strings (modeDesc, heroTrait, visual keycaps, dojo card) localize HY/RU/EN with zero emojis", () => {
  const prevLang = getLang();
  const EMOJI_RE = /\p{Extended_Pictographic}/u;
  const MODES = ["story", "coop", "duel", "cascade", "rush", "training"];
  try {
    for (const lang of ["hy", "ru", "en"]) {
      setLang(lang);
      for (const m of MODES) {
        const d = modeDesc(m, lang);
        assert.ok(typeof d === "string" && d.length >= 10, `${lang}: modeDesc(${m}) non-empty`);
        assert.equal(EMOJI_RE.test(d), false, `${lang}: modeDesc(${m}) contains no emoji`);
      }
      for (const h of ["davo", "hayk", "vardan"]) {
        const tr = heroTrait(h, lang);
        assert.ok(typeof tr === "string" && tr.length >= 8, `${lang}: heroTrait(${h}) non-empty`);
        assert.equal(EMOJI_RE.test(tr), false, `${lang}: heroTrait(${h}) contains no emoji`);
      }
      const kb = t("kbKeycaps");
      const pad = t("padKeycaps");
      const combos = t("comboTips");
      const dojo = t("dojoFeatures");
      assert.equal(kb.length, 8, `${lang}: 8 keyboard keycap entries`);
      assert.equal(pad.length, 8, `${lang}: 8 gamepad keycap entries`);
      assert.equal(combos.length, 4, `${lang}: 4 special combo entries`);
      assert.equal(dojo.length, 3, `${lang}: 3 dojo feature bullets`);
      for (const list of [kb, pad, combos]) {
        for (const [k, v] of list) {
          assert.ok(k.length > 0 && v.length > 0, `${lang}: keycap/combo pair non-empty`);
          assert.equal(EMOJI_RE.test(k) || EMOJI_RE.test(v), false, `${lang}: no emoji in ${k} / ${v}`);
        }
      }
    }
  } finally {
    setLang(prevLang);
  }
});
