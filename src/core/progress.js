import { chapterOf } from "./Constants.js";
import { DIFFICULTY_IDS, HERO_IDS } from "../data/combat.js";
import { ACHIEVEMENT_IDS } from "./achievements.js";

const STORAGE_KEY = "yerevan-hood.progress";
const MAX_SCORES = 5;
const VALID_RANKS = new Set(["S", "A", "B", "C"]);

const EMPTY = () => ({
  highScores: [],
  unlockedChapter: 1,
  campaignCleared: false,
  difficulty: "normal",
  hero: "davo",
  bossRushBest: {},
  cascadeBest: { wave: 0, score: 0, rank: null },
  duelStats: { p1Wins: 0, p2Wins: 0 },
  achievements: {},
});

function defaultStorage() {
  if (typeof globalThis.window === "undefined") return null;
  try {
    return globalThis.window.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitizeDifficulty(d) {
  return DIFFICULTY_IDS.includes(d) ? d : "normal";
}

function sanitizeHero(h) {
  return HERO_IDS.includes(h) ? h : "davo";
}

function sanitize(raw) {
  if (!raw || typeof raw !== "object") return EMPTY();
  const scores = Array.isArray(raw.highScores)
    ? raw.highScores
      .filter((e) => e && Number.isFinite(e.score) && e.score > 0 && Number.isFinite(e.wave) && e.wave >= 1)
      .map((e) => {
        const entry = { score: Math.round(e.score), wave: Math.round(e.wave) };
        if (VALID_RANKS.has(e.rank)) entry.rank = e.rank;
        if (DIFFICULTY_IDS.includes(e.difficulty)) entry.difficulty = e.difficulty;
        return entry;
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES)
    : [];
  const ch = Number.isFinite(raw.unlockedChapter) ? Math.max(1, Math.min(3, Math.round(raw.unlockedChapter))) : 1;
  const bossRushBest = {};
  if (raw.bossRushBest && typeof raw.bossRushBest === "object") {
    for (const diff of DIFFICULTY_IDS) {
      const b = raw.bossRushBest[diff];
      if (b && Number.isFinite(b.timeTenths) && b.timeTenths > 0) {
        const clean = {
          timeTenths: Math.max(1, Math.round(b.timeTenths)),
          score: Number.isFinite(b.score) ? Math.max(0, Math.round(b.score)) : 0,
        };
        if (VALID_RANKS.has(b.rank)) clean.rank = b.rank;
        bossRushBest[diff] = clean;
      }
    }
  }
  const cascadeBest = { wave: 0, score: 0, rank: null };
  if (raw.cascadeBest && typeof raw.cascadeBest === "object") {
    const cw = Number.isFinite(raw.cascadeBest.wave) ? Math.max(0, Math.round(raw.cascadeBest.wave)) : 0;
    const cs = Number.isFinite(raw.cascadeBest.score) ? Math.max(0, Math.round(raw.cascadeBest.score)) : 0;
    if (cw > 0 || cs > 0) {
      cascadeBest.wave = cw;
      cascadeBest.score = cs;
      if (VALID_RANKS.has(raw.cascadeBest.rank)) cascadeBest.rank = raw.cascadeBest.rank;
    }
  }
  const duelStats = { p1Wins: 0, p2Wins: 0 };
  if (raw.duelStats && typeof raw.duelStats === "object") {
    if (Number.isFinite(raw.duelStats.p1Wins)) duelStats.p1Wins = Math.max(0, Math.round(raw.duelStats.p1Wins));
    if (Number.isFinite(raw.duelStats.p2Wins)) duelStats.p2Wins = Math.max(0, Math.round(raw.duelStats.p2Wins));
  }
  const achievements = {};
  if (raw.achievements && typeof raw.achievements === "object") {
    for (const id of ACHIEVEMENT_IDS) {
      if (raw.achievements[id]) achievements[id] = true;
    }
  }
  return {
    highScores: scores,
    unlockedChapter: ch,
    campaignCleared: Boolean(raw.campaignCleared),
    difficulty: sanitizeDifficulty(raw.difficulty),
    hero: sanitizeHero(raw.hero),
    bossRushBest,
    cascadeBest,
    duelStats,
    achievements,
  };
}

export function loadProgress(storage = defaultStorage()) {
  if (!storage) return EMPTY();
  try {
    return sanitize(JSON.parse(storage.getItem(STORAGE_KEY)));
  } catch {
    return EMPTY();
  }
}

export function saveProgress(progress, storage = defaultStorage()) {
  const clean = sanitize(progress);
  if (!storage) return clean;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // storage unavailable (private mode / quota): ignore persistence failure
  }
  return clean;
}

export function setDifficulty(difficulty, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const next = sanitizeDifficulty(difficulty);
  if (next === progress.difficulty) return progress;
  progress.difficulty = next;
  return saveProgress(progress, storage);
}

export function setHero(hero, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const next = sanitizeHero(hero);
  if (next === progress.hero) return progress;
  progress.hero = next;
  return saveProgress(progress, storage);
}

export function unlockChapter(chapter, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const next = Math.max(progress.unlockedChapter, Math.min(3, Math.max(1, chapter)));
  if (next === progress.unlockedChapter) return progress;
  progress.unlockedChapter = next;
  return saveProgress(progress, storage);
}

/** Unlocks a persistent achievement id once; returns `{ unlockedNow, progress }`. */
export function unlockAchievement(id, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  if (!ACHIEVEMENT_IDS.includes(id) || progress.achievements[id]) {
    return { unlockedNow: false, progress };
  }
  progress.achievements[id] = true;
  return { unlockedNow: true, progress: saveProgress(progress, storage) };
}

/** Records a finished run (game over or victory) and returns `{ progress, isNewBest }`. */
export function recordRun({ score = 0, wave = 1, victory = false, rank = null, difficulty = null }, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const prevBest = progress.highScores[0]?.score ?? 0;
  const cleanScore = Math.max(0, Math.round(score));
  const cleanWave = Math.max(1, Math.round(wave));

  progress.unlockedChapter = Math.max(progress.unlockedChapter, chapterOf(Math.min(cleanWave, 9)));
  if (victory) {
    progress.campaignCleared = true;
    progress.unlockedChapter = 3;
  }

  let isNewBest = false;
  if (cleanScore > 0) {
    isNewBest = cleanScore > prevBest;
    const entry = { score: cleanScore, wave: cleanWave };
    if (VALID_RANKS.has(rank)) entry.rank = rank;
    if (DIFFICULTY_IDS.includes(difficulty)) entry.difficulty = difficulty;
    progress.highScores = [...progress.highScores, entry]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  }

  return { progress: saveProgress(progress, storage), isNewBest };
}

/** Records a completed 1v1 Courtyard Duel match win for player slot 1 or 2. */
export function recordDuelWin(winnerSlot = 1, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const ds = progress.duelStats ?? { p1Wins: 0, p2Wins: 0 };
  if (winnerSlot === 2) ds.p2Wins = (ds.p2Wins ?? 0) + 1;
  else if (winnerSlot === 1) ds.p1Wins = (ds.p1Wins ?? 0) + 1;
  progress.duelStats = ds;
  return { progress: saveProgress(progress, storage), duelStats: { ...ds } };
}

/** Records a completed Boss Rush run (fastest time wins per difficulty); returns `{ progress, isNewTimeBest, timeTenths }`. */
export function recordBossRush({ elapsedFrames = 0, score = 0, rank = null, difficulty = "normal" }, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const diff = sanitizeDifficulty(difficulty);
  const timeTenths = Math.max(1, Math.round((Math.max(0, elapsedFrames) / 60) * 10));
  const cleanScore = Math.max(0, Math.round(score));
  const prev = progress.bossRushBest[diff];
  const isNewTimeBest = !prev || timeTenths < prev.timeTenths;
  if (isNewTimeBest) {
    const entry = { timeTenths, score: cleanScore };
    if (VALID_RANKS.has(rank)) entry.rank = rank;
    progress.bossRushBest[diff] = entry;
  }
  return { progress: saveProgress(progress, storage), isNewTimeBest, timeTenths };
}

/** Records a Night Yard survival run (highest wave, then score wins); returns `{ progress, isNewBest }`. */
export function recordCascade({ score = 0, wave = 1, rank = null }, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const cleanWave = Math.max(1, Math.round(wave));
  const cleanScore = Math.max(0, Math.round(score));
  const prev = progress.cascadeBest ?? { wave: 0, score: 0, rank: null };
  const isNewBest = cleanScore > 0 && (cleanWave > prev.wave || (cleanWave === prev.wave && cleanScore > prev.score));
  if (isNewBest) {
    progress.cascadeBest = {
      wave: cleanWave,
      score: cleanScore,
      rank: VALID_RANKS.has(rank) ? rank : null,
    };
  }
  return { progress: saveProgress(progress, storage), isNewBest };
}
