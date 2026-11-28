import { test } from "node:test";
import assert from "node:assert/strict";
import { loadProgress, recordRun, setDifficulty, unlockChapter } from "../../src/core/progress.js";
import { computeRunRank } from "../../src/models/GameModel.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("loadProgress returns clean defaults on empty or corrupt storage", () => {
  const s = memoryStorage();
  const expected = { highScores: [], unlockedChapter: 1, campaignCleared: false, difficulty: "normal" };
  assert.deepEqual(loadProgress(s), expected);
  s.setItem("yerevan-hood.progress", "{not-json");
  assert.deepEqual(loadProgress(s), expected);
});

test("recordRun keeps top 5 sorted scores, detects new best, preserves rank/difficulty, and ignores zero scores", () => {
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

  const champ = recordRun({ score: 5000, wave: 9, victory: true, rank: "S", difficulty: "hard" }, s);
  assert.equal(champ.isNewBest, true);
  assert.equal(champ.progress.campaignCleared, true);
  assert.equal(champ.progress.highScores[0].score, 5000);
  assert.equal(champ.progress.highScores[0].rank, "S");
  assert.equal(champ.progress.highScores[0].difficulty, "hard");
});

test("setDifficulty persists valid difficulties and falls back to normal on invalid values", () => {
  const s = memoryStorage();
  assert.equal(setDifficulty("hard", s).difficulty, "hard");
  assert.equal(loadProgress(s).difficulty, "hard");
  assert.equal(setDifficulty("easy", s).difficulty, "easy");
  assert.equal(setDifficulty("impossible", s).difficulty, "normal");
});

test("computeRunRank awards deterministic S/A/B/C grades from progress, combo, defense, score, and difficulty", () => {
  const sRank = computeRunRank({
    score: 7500, wave: 9, victory: true, difficulty: "normal",
    stats: { kos: 48, maxCombo: 16, damageTaken: 90, elapsedFrames: 14400 },
  });
  assert.equal(sRank.rank, "S");
  assert.equal(sRank.timeSeconds, 240);

  const bRank = computeRunRank({
    score: 1800, wave: 4, victory: false, difficulty: "normal",
    stats: { kos: 15, maxCombo: 7, damageTaken: 170, elapsedFrames: 6000 },
  });
  assert.equal(bRank.rank, "B");

  const cRank = computeRunRank({
    score: 120, wave: 1, victory: false, difficulty: "easy",
    stats: { kos: 1, maxCombo: 2, damageTaken: 100, elapsedFrames: 900 },
  });
  assert.equal(cRank.rank, "C");

  const hardVsEasy = [
    computeRunRank({ score: 4200, wave: 9, victory: true, difficulty: "hard", stats: { maxCombo: 10, damageTaken: 220 } }),
    computeRunRank({ score: 4200, wave: 9, victory: true, difficulty: "easy", stats: { maxCombo: 10, damageTaken: 220 } }),
  ];
  assert.ok(hardVsEasy[0].points > hardVsEasy[1].points, "hard difficulty boosts grade points over easy");
});

test("unlockChapter monotonically unlocks chapters 1 through 3", () => {
  const s = memoryStorage();
  assert.equal(unlockChapter(2, s).unlockedChapter, 2);
  assert.equal(unlockChapter(1, s).unlockedChapter, 2);
  assert.equal(unlockChapter(9, s).unlockedChapter, 3);
});
