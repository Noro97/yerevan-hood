import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ACHIEVEMENTS, ACHIEVEMENT_IDS, getAchievement, countUnlocked } from "../../src/core/achievements.js";
import { unlockAchievement, loadProgress } from "../../src/core/progress.js";
import { achievementInfo, LANGS } from "../../src/core/i18n.js";
import { sfx } from "../../src/core/SoundManager.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

describe("12 Kond Legend Achievements & Audio Volume Controls", () => {
  it("defines 12 unique achievements localized across HY, RU, and EN", () => {
    assert.equal(ACHIEVEMENTS.length, 12);
    assert.equal(new Set(ACHIEVEMENT_IDS).size, 12);
    for (const id of ACHIEVEMENT_IDS) {
      assert.ok(getAchievement(id)?.icon, `${id} has icon`);
      for (const lang of LANGS) {
        const info = achievementInfo(id, lang);
        assert.ok(info.name && info.name !== id, `${id} localized name in ${lang}`);
        assert.ok(info.desc && info.desc.length > 4, `${id} localized desc in ${lang}`);
      }
    }
  });

  it("unlockAchievement persists once, ignores duplicates and unknown ids", () => {
    const s = memoryStorage();
    const first = unlockAchievement("firstParry", s);
    assert.equal(first.unlockedNow, true);
    assert.equal(countUnlocked(first.progress.achievements), 1);

    const dup = unlockAchievement("firstParry", s);
    assert.equal(dup.unlockedNow, false);
    assert.equal(countUnlocked(dup.progress.achievements), 1);

    const bad = unlockAchievement("not_a_real_trophy", s);
    assert.equal(bad.unlockedNow, false);
    assert.equal(countUnlocked(loadProgress(s).achievements), 1);
  });

  it("SoundManager clamps and steps SFX and Music volume safely without AudioContext", () => {
    const prevVol = sfx.volume;
    const prevMus = sfx.musicVolume;
    try {
      sfx.setVolume(0.5);
      sfx.stepVolume(0.2);
      assert.equal(sfx.volume, 0.7);
      sfx.stepVolume(0.8);
      assert.equal(sfx.volume, 1);
      sfx.stepVolume(-2);
      assert.equal(sfx.volume, 0);

      sfx.setMusicVolume(0.4);
      sfx.stepMusicVolume(0.15);
      assert.equal(sfx.musicVolume, 0.55);
      sfx.stepMusicVolume(-1);
      assert.equal(sfx.musicVolume, 0);

      // Unmuting restores audible default volume if saved at 0
      sfx.setMuted(true);
      sfx.setMuted(false);
      assert.equal(sfx.volume, 1);
      sfx.setMusicMuted(true);
      sfx.setMusicMuted(false);
      assert.equal(sfx.musicVolume, 0.55);
    } finally {
      sfx.setVolume(prevVol);
      sfx.setMusicVolume(prevMus);
    }
  });
});
