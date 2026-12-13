import { test } from "node:test";
import assert from "node:assert/strict";
import { loadProgress, recordRun, recordBossRush, recordCascade, recordDuelWin, setDifficulty, unlockChapter } from "../../src/core/progress.js";
import { computeRunRank, formatSpeedrunTime } from "../../src/models/GameModel.js";

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
  };
}

test("loadProgress returns clean defaults on empty or corrupt storage", () => {
  const s = memoryStorage();
  const expected = {
    highScores: [],
    unlockedChapter: 1,
    campaignCleared: false,
    difficulty: "normal",
    hero: "davo",
    bossRushBest: {},
    cascadeBest: { wave: 0, score: 0, rank: null },
    duelStats: { p1Wins: 0, p2Wins: 0 },
    achievements: {},
  };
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

test("recordBossRush persists fastest time per difficulty and formatSpeedrunTime formats M:SS.d", () => {
  assert.equal(formatSpeedrunTime(0), "0:00.0");
  assert.equal(formatSpeedrunTime(3660), "1:01.0");
  assert.equal(formatSpeedrunTime(5058), "1:24.3");

  const s = memoryStorage();
  const r1 = recordBossRush({ elapsedFrames: 5400, score: 2100, rank: "A", difficulty: "normal" }, s);
  assert.equal(r1.isNewTimeBest, true);
  assert.equal(r1.progress.bossRushBest.normal.timeTenths, 900);

  // Slower run does not overwrite personal best
  const slower = recordBossRush({ elapsedFrames: 6000, score: 2600, rank: "S", difficulty: "normal" }, s);
  assert.equal(slower.isNewTimeBest, false);
  assert.equal(slower.progress.bossRushBest.normal.timeTenths, 900);

  // Faster run overwrites personal best; separate difficulties track independently
  const faster = recordBossRush({ elapsedFrames: 4230, score: 2400, rank: "S", difficulty: "normal" }, s);
  assert.equal(faster.isNewTimeBest, true);
  assert.equal(faster.progress.bossRushBest.normal.timeTenths, 705);
  assert.equal(faster.progress.bossRushBest.normal.rank, "S");

  const hard = recordBossRush({ elapsedFrames: 5100, score: 3100, rank: "S", difficulty: "hard" }, s);
  assert.equal(hard.isNewTimeBest, true);
  assert.equal(hard.progress.bossRushBest.normal.timeTenths, 705);
  assert.equal(hard.progress.bossRushBest.hard.timeTenths, 850);
});

test("recordCascade tracks highest wave and tie-breaks by score", () => {
  const s = memoryStorage();
  const c1 = recordCascade({ wave: 4, score: 2200, rank: "B" }, s);
  assert.equal(c1.isNewBest, true);
  assert.deepEqual(c1.progress.cascadeBest, { wave: 4, score: 2200, rank: "B" });

  // Lower wave does not overwrite best even with higher score
  const lower = recordCascade({ wave: 3, score: 5000, rank: "A" }, s);
  assert.equal(lower.isNewBest, false);
  assert.equal(lower.progress.cascadeBest.wave, 4);

  // Same wave higher score overwrites
  const tieWin = recordCascade({ wave: 4, score: 3100, rank: "A" }, s);
  assert.equal(tieWin.isNewBest, true);
  assert.deepEqual(tieWin.progress.cascadeBest, { wave: 4, score: 3100, rank: "A" });

  // Higher wave overwrites
  const higher = recordCascade({ wave: 7, score: 2800, rank: "S" }, s);
  assert.equal(higher.isNewBest, true);
  assert.deepEqual(higher.progress.cascadeBest, { wave: 7, score: 2800, rank: "S" });
});

test("recordDuelWin persists lifetime P1 vs P2 couch tally and ignores invalid slots", () => {
  const s = memoryStorage();
  assert.deepEqual(recordDuelWin(1, s).duelStats, { p1Wins: 1, p2Wins: 0 });
  assert.deepEqual(recordDuelWin(2, s).duelStats, { p1Wins: 1, p2Wins: 1 });
  assert.deepEqual(recordDuelWin(2, s).duelStats, { p1Wins: 1, p2Wins: 2 });
  assert.deepEqual(recordDuelWin(0, s).duelStats, { p1Wins: 1, p2Wins: 2 });
  assert.deepEqual(loadProgress(s).duelStats, { p1Wins: 1, p2Wins: 2 });
});
