import { WORLD_W } from "../core/Constants.js";
import { DIFFICULTIES, PERK_IDS } from "../data/combat.js";
import { rng } from "../core/Random.js";

const EMPTY_STATS = () => ({
  kos: 0,
  maxCombo: 0,
  damageTaken: 0,
  damageDealt: 0,
  elapsedFrames: 0,
  finishers: 0,
  parries: 0,
  p1Kos: 0,
  p1Damage: 0,
  p2Kos: 0,
  p2Damage: 0,
});

/** Returns 1 if P1 led the co-op brawl, 2 if P2 led, or 0 on a dead heat. */
export function computeCoopMvp(stats = {}) {
  const s1 = (stats.p1Kos ?? 0) * 120 + (stats.p1Damage ?? 0);
  const s2 = (stats.p2Kos ?? 0) * 120 + (stats.p2Damage ?? 0);
  if (s1 === s2) return 0;
  return s1 > s2 ? 1 : 2;
}

/**
 * Real-time arcade Style Rank (`D` -> `C` -> `B` -> `A` -> `S`) driven by active combo count
 * and distinct move variety (punch, kick, hook, blitz, grab, stomp, weapon, parry, super...).
 */
export function computeLiveStyleRank(combo = 0, variety = 0) {
  const c = Math.max(0, combo | 0);
  const v = Math.max(0, variety | 0);
  if ((c >= 14 && v >= 4) || c >= 18) return "S";
  if ((c >= 10 && v >= 3) || c >= 13) return "A";
  if ((c >= 6 && v >= 2) || c >= 8) return "B";
  if (c >= 3 || (c >= 2 && v >= 2)) return "C";
  return "D";
}

/**
 * Pure deterministic arcade grade (`S` / `A` / `B` / `C`) computed from campaign progress,
 * combo mastery, defense (damage taken per wave), score efficiency, and difficulty modifier.
 */
export function computeRunRank({
  score = 0,
  wave = 1,
  victory = false,
  difficulty = "normal",
  stats = {},
} = {}) {
  const cleanWave = Math.max(1, Math.round(wave || 1));
  const maxCombo = Math.max(0, stats.maxCombo ?? 0);
  const damageTaken = Math.max(0, stats.damageTaken ?? 0);
  const elapsedFrames = Math.max(0, stats.elapsedFrames ?? 0);

  const progressPts = victory ? 35 : Math.min(28, cleanWave * 3.5);
  const comboPts = Math.min(25, (maxCombo / 14) * 25);
  const dmgPerWave = damageTaken / cleanWave;
  const defensePts = dmgPerWave <= 15
    ? 25
    : Math.max(0, 25 * (1 - (dmgPerWave - 15) / 75));
  const scorePts = Math.min(15, (Math.max(0, score) / (cleanWave * 550)) * 15);
  const diffBonus = difficulty === "hard" ? 6 : difficulty === "easy" ? -4 : 0;

  const points = Math.max(0, Math.min(100, Math.round(progressPts + comboPts + defensePts + scorePts + diffBonus)));
  let rank = "C";
  if (points >= 82 && (victory || cleanWave >= 6)) rank = "S";
  else if (points >= 64) rank = "A";
  else if (points >= 42) rank = "B";

  return {
    rank,
    points,
    timeSeconds: Math.round(elapsedFrames / 60),
  };
}

/** Formats 60fps simulation frames into a crisp speedrun clock (`M:SS.d`). */
export function formatSpeedrunTime(frames = 0) {
  const tenthsTotal = Math.max(0, Math.round((Math.max(0, frames) / 60) * 10));
  const tenths = tenthsTotal % 10;
  const totalSec = Math.floor(tenthsTotal / 10);
  const mins = Math.floor(totalSec / 60);
  const secs = String(totalSec % 60).padStart(2, "0");
  return `${mins}:${secs}.${tenths}`;
}

/** Deterministically rolls up to `count` unowned perk IDs using the seeded gameplay RNG. */
export function rollPerkOffers(owned = [], count = 3, rand = rng) {
  const ownedSet = new Set(owned);
  const pool = PERK_IDS.filter((id) => !ownedSet.has(id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand.next() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool.slice(0, Math.max(0, count));
}

export class GameModel {
  constructor() {
    this.mode = "title"; // title | dialogue | perk | banner | playing | gameover | victory
    this.difficulty = "normal";
    this.wave = 0;
    this.score = 0;
    this.coins = 0;
    this.perks = [];
    this.perkOffers = [];
    this.perkFreeTaken = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.styleTier = 0;
    this.styleMoves = new Set();
    this.styleRank = "D";
    this.stats = EMPTY_STATS();

    this.buffs = {
      speed: 0,
      rage: 0,
    };
    this.buffs2 = {
      speed: 0,
      rage: 0,
    };

    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.camX = 0;
    this.zoneMinX = 0;
    this.zoneMaxX = WORLD_W;
    this.advancingZone = false;
    this.nextZone = null;
    this.pendingWave = 0;
    this.shake = 0;
    this.zoomPunch = 0; // camera zoom kick on boss / wave-finisher KOs
    this.koSlowMo = 0;  // dramatic slow-motion frames on boss / final-enemy KOs
    this.super = 0;     // P1 ԿԱՅԾԱԿ meter, 0..100
    this.super2 = 0;    // P2 ԿԱՅԾԱԿ meter, 0..100
    this.teamSuperWindow = 0;
    this.teamSuperSlot = 0;
    this.bannerTimer = 0;
    this.waveClearDelay = 0;
    this.deathTimer = 0;
    this.endless = false;
    this.bossRush = false;
    this.bossRushRound = 0;
    this.cascade = false;
    this.duel = false;
    this.duelRound = 1;
    this.duelWins1 = 0;
    this.duelWins2 = 0;
    this.duelTargetWins = 2;
    this.duelTimer = 3600;
    this.duelRoundEndTimer = 0;
    this.duelWinner = 0;
    this.duelDropTimer = 420;
    this.mutators = [];
    this.coop = false;
  }

  reset(difficulty = this.difficulty) {
    this.mode = "playing";
    this.difficulty = DIFFICULTIES[difficulty] ? difficulty : "normal";
    this.wave = 0;
    this.score = 0;
    this.coins = 0;
    this.perks = [];
    this.perkOffers = [];
    this.perkFreeTaken = false;
    this.combo = 0;
    this.comboTimer = 0;
    this.styleTier = 0;
    this.styleMoves = new Set();
    this.styleRank = "D";
    this.stats = EMPTY_STATS();
    this.buffs.speed = 0;
    this.buffs.rage = 0;
    this.buffs2.speed = 0;
    this.buffs2.rage = 0;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.camX = 0;
    this.zoneMinX = 0;
    this.zoneMaxX = WORLD_W;
    this.advancingZone = false;
    this.nextZone = null;
    this.pendingWave = 0;
    this.shake = 0;
    this.zoomPunch = 0;
    this.koSlowMo = 0;
    this.super = 0;
    this.super2 = 0;
    this.teamSuperWindow = 0;
    this.teamSuperSlot = 0;
    this.bannerTimer = 0;
    this.waveClearDelay = 0;
    this.deathTimer = 0;
    this.endless = false;
    this.bossRush = false;
    this.bossRushRound = 0;
    this.cascade = false;
    this.duel = false;
    this.duelRound = 1;
    this.duelWins1 = 0;
    this.duelWins2 = 0;
    this.duelTargetWins = 2;
    this.duelTimer = 3600;
    this.duelRoundEndTimer = 0;
    this.duelWinner = 0;
    this.duelDropTimer = 420;
    this.mutators = [];
    this.coop = false;
  }
}
