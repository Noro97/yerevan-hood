import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { HERO_IDS, HEROES, getHero, tuningSnapshot, resetTuning } from "../../src/data/combat.js";
import { FighterModel } from "../../src/models/FighterModel.js";
import { CombatSystem } from "../../src/systems/CombatSystem.js";
import { GameModel } from "../../src/models/GameModel.js";
import { rng } from "../../src/core/Random.js";
import { setHero, loadProgress } from "../../src/core/progress.js";

function noopFx() {
  return {
    popup() {}, shake() {}, hitSparks() {}, burst() {}, dust() {},
    ring() {}, hitstop() {}, flash() {}, skyFlash() {}, sfx() {},
    spawnPickup() {}, spawnThrown() {}, spawnBullet() {}, spawnProp() {},
    dropLid() {}, onBossEnrage() {}, onMangalFlare() {}, onBossHit() {},
    onPlayerHurt() {}, onEnemyKill() {}, onComboBreak() {},
  };
}

describe("Playable Kond Heroes (Davo, Hayk, Vardan)", () => {
  it("exposes 3 distinct heroes registered in tuningSnapshot", () => {
    resetTuning();
    assert.deepEqual(HERO_IDS, ["davo", "hayk", "vardan"]);
    const snap = tuningSnapshot();
    assert.ok(snap.HEROES, "HEROES registered in TABLES");
    assert.equal(getHero("davo").hp, 100);
    assert.equal(getHero("davo").speedMul, 1);
    assert.equal(getHero("davo").powerMul, 1);
    assert.ok(getHero("hayk").speedMul > getHero("davo").speedMul, "Hayk is faster than Davo");
    assert.ok(getHero("hayk").rollCd < getHero("davo").rollCd, "Hayk has shorter roll cooldown");
    assert.ok(getHero("vardan").hp > getHero("davo").hp, "Vardan has more max HP than Davo");
    assert.ok(getHero("vardan").powerMul > getHero("davo").powerMul, "Vardan hits harder than Davo");
    assert.equal(getHero("vardan").hookKd, 1, "Vardan hook guarantees knockdown");
    assert.equal(getHero("unknown"), HEROES.davo, "fallback to Davo for unknown id");
  });

  it("applies hero-specific roll and attack cooldowns in FighterModel", () => {
    const hayk = new FighterModel({ isPlayer: true, heroId: "hayk", x: 300, y: 460 });
    const vardan = new FighterModel({ isPlayer: true, heroId: "vardan", x: 300, y: 460 });
    assert.equal(hayk.tryRoll(1), true);
    assert.equal(vardan.tryRoll(1), true);
    assert.equal(hayk.rollCd, HEROES.hayk.rollCd);
    assert.equal(vardan.rollCd, HEROES.vardan.rollCd);
    assert.ok(hayk.rollCd < vardan.rollCd);
  });

  it("guarantees hook knockdown for Vardan even on high rng rolls", () => {
    const game = new GameModel();
    const fx = noopFx();
    const origNext = rng.next.bind(rng);
    rng.next = () => 0.99;
    try {
      const combat = new CombatSystem({ game }, fx);
      const vardan = new FighterModel({ isPlayer: true, heroId: "vardan", x: 300, y: 460 });
      const davo = new FighterModel({ isPlayer: true, heroId: "davo", x: 300, y: 460 });
      const enemy = new FighterModel({ isPlayer: false, x: 340, y: 460, hp: 100 });
      assert.equal(combat.rollKnockdown(davo, { kind: "hook", knockdown: false }, enemy), false, "Davo 0.6 fails against 0.99");
      assert.equal(combat.rollKnockdown(vardan, { kind: "hook", knockdown: false }, enemy), true, "Vardan 1.0 succeeds even against 0.99");
    } finally {
      rng.next = origNext;
    }
  });

  it("persists selected hero via setHero and sanitizes invalid ids", () => {
    const afterHayk = setHero("hayk");
    assert.equal(afterHayk.hero, "hayk");
    const afterInvalid = setHero("nope");
    assert.equal(afterInvalid.hero, "davo");
    assert.equal(loadProgress().hero, "davo");
  });
});
