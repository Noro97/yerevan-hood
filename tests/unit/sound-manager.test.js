import { test } from "node:test";
import assert from "node:assert/strict";
import { BGM_TRACKS, SoundManager } from "../../src/core/SoundManager.js";

test("BGM_TRACKS define aligned chapter and Armenian duduk/dhol boss grooves with faster enraged tempo", () => {
  for (const key of [1, 2, 3, "boss", "bossEnraged"]) {
    const tr = BGM_TRACKS[key];
    assert.ok(tr && tr.stepMs > 0, `track ${key} has positive stepMs`);
    const len = tr.bass.length;
    assert.ok(len === 16 || len === 32, `track ${key} has 16 or 32 steps`);
    assert.equal(tr.kick.length, len);
    assert.equal(tr.snare.length, len);
    assert.equal(tr.hat.length, len);
    if (key === "boss" || key === "bossEnraged") {
      assert.equal(tr.duduk.length, len);
      assert.equal(tr.drone.length, len);
      assert.equal(tr.tom.length, len);
      assert.ok(tr.duduk.some((v) => Array.isArray(v) && v[0] > 0), `track ${key} has duduk melody`);
    }
  }
  assert.ok(BGM_TRACKS.bossEnraged.stepMs < BGM_TRACKS.boss.stepMs, "enraged boss groove is faster");
});

test("SoundManager switches chapter/boss tracks and runs new combat accents safely without AudioContext", () => {
  const sm = new SoundManager();
  sm.startMusic("boss");
  assert.equal(sm.desiredChapter, "boss");
  assert.ok(sm.bgmTimer !== null);

  sm.startMusic("bossEnraged");
  assert.equal(sm.desiredChapter, "bossEnraged");

  sm.startMusic("unknown-track");
  assert.equal(sm.desiredChapter, 1, "unknown track falls back cleanly to chapter 1");

  // All new combat accents & duduk synth must be safe no-ops in headless/muted environments
  assert.doesNotThrow(() => {
    sm.comboFinisher();
    sm.koSlowMo(false);
    sm.koSlowMo(true);
    sm.enrageRoar();
    sm.grabBreak();
    sm.parry();
    sm.binKick();
    sm.weaponLow();
    sm.carAlarm();
    sm.playDuduk(440, 0.3);
    sm.startAmbience(1);
    sm.startAmbience(2);
    sm.startAmbience(3);
    sm.setMuted(true);
    sm.setMusicPaused(true);
    sm.stopAmbience();
  });

  assert.equal(sm.ambienceActive, false);
  assert.equal(sm.ambienceChapter, 3);
  sm.startAmbience(99);
  assert.equal(sm.ambienceChapter, 1, "invalid ambience chapter falls back to 1");
  sm.stopAmbience();

  sm.stopMusic();
  assert.equal(sm.bgmTimer, null);
  assert.equal(sm.desiredChapter, null);
});
