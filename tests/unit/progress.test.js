import { test } from "node:test";
import assert from "node:assert/strict";
import { loadProgress, recordRun, unlockChapter } from "../../src/core/progress.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("loadProgress returns clean defaults on empty or corrupt storage", () => {
  const s = memoryStorage();
  assert.deepEqual(loadProgress(s), { highScores: [], unlockedChapter: 1, campaignCleared: false });
  s.setItem("yerevan-hood.progress", "{not-json");
  assert.deepEqual(loadProgress(s), { highScores: [], unlockedChapter: 1, campaignCleared: false });
});

test("recordRun keeps top 5 sorted scores, detects new best, and ignores zero scores", () => {
  const s = memoryStorage();
  const zero = recordRun({ score: 0, wave: 1, victory: false }, s);
  assert.equal(zero.isNewBest, false);
  assert.equal(zero.progress.highScores.length, 0);

  for (const [score, wave] of [[500, 2], [1200, 4], [800, 3], [2400, 7], [1500, 5], [900, 3]]) {
    recordRun({ score, wave, victory: false }, s);
  }
  const latest = loadProgress(s);
  assert.equal(latest.highScores.length, 5);
  assert.deepEqual(latest.highScores.map((r) => r.score), [2400, 1500, 1200, 900, 800]);
  assert.equal(latest.unlockedChapter, 3);

  const champ = recordRun({ score: 5000, wave: 9, victory: true }, s);
  assert.equal(champ.isNewBest, true);
  assert.equal(champ.progress.campaignCleared, true);
  assert.equal(champ.progress.highScores[0].score, 5000);
});

test("unlockChapter monotonically unlocks chapters 1 through 3", () => {
  const s = memoryStorage();
  assert.equal(unlockChapter(2, s).unlockedChapter, 2);
  assert.equal(unlockChapter(1, s).unlockedChapter, 2);
  assert.equal(unlockChapter(9, s).unlockedChapter, 3);
});
