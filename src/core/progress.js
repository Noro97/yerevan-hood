import { chapterOf } from "./Constants.js";

const STORAGE_KEY = "yerevan-hood.progress";
const MAX_SCORES = 5;

const EMPTY = () => ({ highScores: [], unlockedChapter: 1, campaignCleared: false });

function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitize(raw) {
  if (!raw || typeof raw !== "object") return EMPTY();
  const scores = Array.isArray(raw.highScores)
    ? raw.highScores
      .filter((e) => e && Number.isFinite(e.score) && e.score > 0 && Number.isFinite(e.wave) && e.wave >= 1)
      .map((e) => ({ score: Math.round(e.score), wave: Math.round(e.wave) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES)
    : [];
  const ch = Number.isFinite(raw.unlockedChapter) ? Math.max(1, Math.min(3, Math.round(raw.unlockedChapter))) : 1;
  return { highScores: scores, unlockedChapter: ch, campaignCleared: Boolean(raw.campaignCleared) };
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

export function unlockChapter(chapter, storage = defaultStorage()) {
  const progress = loadProgress(storage);
  const next = Math.max(progress.unlockedChapter, Math.min(3, Math.max(1, chapter)));
  if (next === progress.unlockedChapter) return progress;
  progress.unlockedChapter = next;
  return saveProgress(progress, storage);
}

/** Records a finished run (game over or victory) and returns `{ progress, isNewBest }`. */
export function recordRun({ score = 0, wave = 1, victory = false }, storage = defaultStorage()) {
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
    progress.highScores = [...progress.highScores, { score: cleanScore, wave: cleanWave }]
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_SCORES);
  }

  return { progress: saveProgress(progress, storage), isNewBest };
}
