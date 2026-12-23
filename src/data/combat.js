// Combat tuning: the single source of truth for hit, damage, projectile, loot and movement numbers.
// Units: pixels at character scale 1 (multiplied by the fighter's scaleF where noted), frames at 60 fps.
//
// These are the documented defaults. The studio's Balance tab edits the live values and saves
// only the changes to ./tuning/balance.js, which is applied at the bottom of this file. Plain
// numbers are `let` exports so edits reach every importer through ES live bindings.
import overrides from "./tuning/balance.js";
import { clone, deepAssign, diff, getPath, setPath } from "./patch.js";

export let GRAVITY = 0.72;
export let JUMP_VEL = 9.6; // a punchy ~26-frame jump arc
export let BASE_SPEED = 2.7;

export const ATTACKS = {
  punch: { dur: 18, from: 4, to: 12, cancelFrom: 8, range: 54, dmg: 9, kb: 4, lunge: 1.8 },
  kick: { dur: 25, from: 7, to: 16, range: 64, dmg: 14, kb: 8, lunge: 1.5, extraLane: 4 },
  // 3rd hit of the J-J-J chain: slower, harder, sends them flying
  hook: { dur: 22, from: 5, to: 13, range: 58, dmg: 15, kb: 9, lunge: 2.6, extraLane: 6 },
  // Combat 2.0: sprint blitz shoulder tackle and clinch knee strike
  blitz: { dur: 24, from: 4, to: 15, range: 64, dmg: 17, kb: 10, lunge: 6.5, extraLane: 6, knockdown: true },
  knee: { dur: 14, from: 3, to: 7, range: 40, dmg: 8, kb: 3, lunge: 0 },
  // Boss signature attacks (reused by getActiveHit, resolveHits, BalancePanel & OverlayRenderer)
  charge: { dur: 28, from: 4, to: 18, range: 62, dmg: 16, kb: 10, lunge: 8.5, knockdown: true },
  sweep: { dur: 26, from: 8, to: 16, range: 76, dmg: 16, kb: 10, lunge: 1.6, extraLane: 16, knockdown: true },
};

export const RUN = {
  doubleTapWindow: 16,
  speedMul: 1.65,
  maxSpeedMul: 2.0,
};

export const GRAB = {
  triggerDistX: 42,
  triggerDistY: 20,
  snapDist: 26,
  holdMaxFrames: 110,
  bossHoldFactor: 0.45,
  maxKnees: 3,
  bossMaxKnees: 2,
  throwDmg: 14,
  throwSpeed: 10.5,
  throwArcVz: 6.5,
  bowlingDmg: 12,
  bowlingRadius: 36,
  breakCooldown: 45,
};

export const AIR_KICK = { range: 60, dmg: 17, kb: 9 };

export const WEAPONS = {
  stick: { melee: true, range: 68, dmg: 16, kb: 6, uses: 8, throwDmg: 16, label: "ՓԱՅՏ" },
  bottle: { melee: true, range: 58, dmg: 13, kb: 5, uses: 4, throwDmg: 20, shatter: true, label: "ՇԻՇ" },
  pistol: { melee: false, ammo: 6, dmg: 24, throwDmg: 10, label: "ՄԱԿԱՐՈՎ" },
  lid: { melee: true, range: 54, dmg: 8, kb: 4, uses: 6, throwDmg: 14, shield: true, label: "ԿԱՓԱԿ" },
  brick: { melee: true, range: 52, dmg: 18, kb: 9, uses: 1, throwDmg: 28, shatter: true, shieldBreak: true, label: "ՏՈՒՖ" },
};

// Ground Stomp (OTG kick on downed enemies — strictly 1 per knockdown) and Wooden Bat Homerun launch.
export const STOMP = {
  rangeX: 54,
  depth: 30,
  dmg: 12,
  kb: 4,
  superGain: 7,
  score: 20,
};

export const HOMERUN = {
  speed: 11.4,
  vz: 5.8,
  score: 30,
};

// Max |Δy| between attacker and target lanes (× the smaller scaleF for melee).
export let COMBAT_DEPTH_BAND = 36;
export let PROJECTILE_DEPTH_BAND = 26;

export const HIT = {
  stickExtraLane: 8,
  groundTargetMaxZ: 18, // × target scaleF: ground attacks pass under jumping targets higher than this
  juggleMaxZ: 28, // knocked-down targets can be juggled by ground attacks up to this height (a knockdown peaks ≈ 20)
  jumpAttackMinZ: 6, // attacker z above this is a jumping attack
  jumpAttackZTolerance: 22, // × attacker scaleF
  airKickBelow: 8, // × attacker scaleF
  airKickAbove: 65, // × target scaleF
  reachBehind: 0.9, // × target hurtbox radius
  reachAhead: 0.95, // × target hurtbox radius
  blockDamageMul: 0.25,
  blockKnockback: 2,
  hitstopPunch: 2.5,
  hitstopHeavy: 4,
  hitstopBlocked: 3,
  crateMaxZ: 24, // × attacker scaleF
  crateReachBehind: 8, // × attacker scaleF
  crateReachAhead: 16, // × attacker scaleF
};

export const KNOCKDOWN = {
  playerKick: 0.35,
  playerHook: 0.6,
  playerStick: 0.5,
  bossHit: 0.5,
  enemyKick: 0.18,
  bossResist: 0.6,
};

export let COMBO_WINDOW = 110;

export const SCORE = {
  punch: 10,
  kick: 15,
  ranged: 20,
  finisher: 25,
  parry: 40,
  binBowl: 25,
  kill: 100,
  killPerWave: 20,
  bossKill: 300,
};

// Combo milestone style titles & score bonuses (awarded once per combo streak).
export const STYLE = {
  tier1: 5,
  bonus1: 50,
  tier2: 10,
  bonus2: 120,
  tier3: 15,
  bonus3: 250,
};

// Active trash-can lid parry timing (lid swing frames or snap-turn toward threat).
export const PARRY = {
  swingWindow: 12,
  turnWindow: 10,
  hitstop: 6,
  staggerFrames: 34,
  counterKb: 6,
  ricochetSpeedMul: 1.35,
  ricochetDmgMul: 2.5,
  superGain: 14,
};

// 1v1 Courtyard Duel. The long mercy window protects a player from gang stunlock; between two players
// it would eat every follow-up, so an unfloored hit only gives this many frames (a J-J cancel lands after 8).
export const DUEL = {
  hitMercy: 6,
};

// Interactive kickable Kond street trash bins (spawned from level.props type="bin").
export const BIN = {
  hp: 2,
  kickSpeed: 9.2,
  hopVz: 4.2,
  friction: 0.945,
  minRollSpeed: 1.6,
  dmg: 18,
  kb: 9,
  radius: 34,
  lidDropChance: 0.55,
};

export const SUPER = {
  max: 100,
  gainPunch: 5,
  gainHeavy: 7,
  gainRanged: 6,
  damage: 38,
  radius: 160, // × player scaleF
  depth: 42, // × player scaleF
  maxTargetZ: 40, // × target scaleF
  knockback: 11,
  spin: 20,
  invul: 26,
  shake: 16,
  hitstop: 5,
};

export const BULLET = {
  speed: 9.5,
  enemyDamage: 9, // player shots use WEAPONS.pistol.dmg
  muzzleX: 26,
  muzzleHeight: 96, // × owner scaleF: shoulder height of the rig, where the levelled arm holds the gun
  knockback: 5,
  blockedDamage: 2,
  blockedKnockback: 2,
  maxTargetZ: 20, // × target scaleF: jumped over
  sweepPad: 12,
  cratePad: 14,
};

export const THROW = {
  speed: 8,
  life: 46,
  startX: 24,
  height: 92, // × thrower scaleF: release point just under the shoulder
  knockback: 7,
  fallbackDamage: 14,
  maxTargetZ: 22, // × target scaleF
  sweepPad: 16,
  cratePad: 18,
};

// Cumulative thresholds: the first entry whose limit is above the roll wins.
export const LOOT_TABLE = [
  [0.25, "shawarma"],
  [0.41, "coin"],
  [0.53, "stick"],
  [0.62, "bottle"],
  [0.71, "brick"],
  [0.79, "tan"],
  [0.86, "coffee"],
  [0.92, "khorovats"],
  [0.96, "cognac"],
  [1, "pistol"],
];

export const DROPS = {
  base: 0.28,
  perWave: 0.02,
  max: 0.45,
  gunnerAmmoMin: 3,
  gunnerAmmoRange: 4,
  medalWave: 9,
};

export const PICKUP_EFFECTS = {
  shawarmaHeal: 30,
  shawarmaFullBonus: 100,
  khorovatsFullBonus: 200,
  speedBuff: 600,
  rageBuff: 480,
  coffeeSuperGain: 40,
  coinScore: 75,
  medalScore: 500,
};

// Wind-up telegraph frames before dangerous enemy / boss attacks (interruptible on hit).
export const TELEGRAPH = {
  rusher: 16,
  gunner: 20,
  boss: 22,
};

export const BOSS_SPECIAL = {
  cooldown: 165,
  enragedCooldown: 105,
  initialCooldown: 85,
  maxRange: 460,
  chargeMinDist: 65,
  chargeMaxDist: 175,
  sweepMaxDist: 145,
  burstMinDist: 105,
  burstShots: 2,
  enragedBurstShots: 3,
  burstGap: 12,
  madoBottleDmg: 12,
};

// Distinct Boss Phase 2 mechanics activated below 50% HP (enraged).
export const BOSS_PHASE2 = {
  gagoAdds: 2,
  gagoChargeLungeMul: 1.25,
  madoFanSpread: 22,
  madoEnragedSweepBonus: 14,
  vachoEscapeEdge: 110,
  vachoEscapeTriggerDist: 95,
  vachoEscapeCd: 150,
  vachoRollSpeed: 6.2,
};

// Interactive Chapter 2 Shawarma / Mangal grill hazard (slamming enemies into the hot spit).
export const MANGAL = {
  dmg: 14,
  score: 35,
  minSlamSpeed: 2.6,
  topBand: 28,
  cooldown: 45,
  shawarmaDropChance: 0.35,
};

// Interactive Kond curb fire hydrants: punch/shoot to pop the cap and erupt a pressurized water jet.
export const HYDRANT = {
  dmg: 14,
  kb: 8.5,
  radiusX: 74,
  depthBand: 58,
  duration: 105,
  hitInterval: 22,
  score: 180,
  triggerDistX: 46,
  triggerDepth: 34,
};

// Between-chapter Kond Corner upgrades (choose 1 of 3 free; spend coins for an optional 2nd pick).
export const PERK_IDS = ["ironFist", "craftsman", "spark", "parryMaster", "alleyRunner", "ironBelly"];

export const PERKS = {
  heavyHookDmgMul: 1.35,
  weaponBonusUses: 2,
  superGainMul: 1.4,
  sparkInstantSuper: 35,
  parryExtraFrames: 4,
  parryDmgMul: 1.5,
  quickRollCd: 24,
  quickRollSpeedMul: 1.12,
  ironBellyMaxHp: 25,
  foodHealMul: 1.35,
  extraPerkCoins: 3,
};

// Non-attacking recoil poses (shooting, throwing): no lunge, no hit, no combo chain.
export const RECOIL = {
  shoot: 16,
  throw: 14,
  playerCooldown: 5,
  enemyCooldown: 20,
};

export const AI = {
  standoff: 36, // × scaleF: preferred distance to the player
  bossStandoff: 42, // × scaleF
  gunnerStandoff: 215,
  deadzoneX: 6,
  deadzoneY: 5,
  laneJitter: 12, // × scaleF: random lane offset while approaching
  retargetMin: 18,
  retargetRange: 22,
  flipSideChance: 0.18,
  punchChance: 0.65,
  rusherReach: 75, // × scaleF: rushers start their lunging punch from further out
  attackLaneFactor: 0.6, // attack once within this share of the real melee lane
  separationX: 34,
  separationY: 16,
  separationPush: 0.6,
  shootLane: 14, // × scaleF
  shootMinDistance: 80,
  shootCooldownMin: 140,
  shootCooldownRange: 60,
  cooldownBase: 55,
  cooldownRange: 45,
  maxAttackers: 2,      // max simultaneous non-boss melee attackers (left + right pincer)
  flankOrbitX: 112,     // × scaleF: holding distance for circling enemies waiting for a slot
  flankOrbitY: 42,      // × scaleF: vertical lane spread for waiting crowd enemies
};

export const DIFFICULTY_IDS = ["easy", "normal", "hard"];

export const DIFFICULTIES = {
  easy: { enemyHp: 0.8, enemyPower: 0.75, aiCool: 1.2, waveHeal: 1.35, scoreMul: 0.85 },
  normal: { enemyHp: 1.0, enemyPower: 1.0, aiCool: 1.0, waveHeal: 1.0, scoreMul: 1.0 },
  hard: { enemyHp: 1.25, enemyPower: 1.3, aiCool: 0.8, waveHeal: 0.7, scoreMul: 1.35 },
};

export function getDifficulty(id = "normal") {
  return DIFFICULTIES[id] ?? DIFFICULTIES.normal;
}

export const HERO_IDS = ["davo", "hayk", "vardan"];

// Distinct playable Kond heroes (davo preserves exact 1.0 baseline stats for golden traces).
export const HEROES = {
  davo: { hp: 100, speedMul: 1.0, powerMul: 1.0, rollCd: 42, scale: 1.08, attackCd: 5, hookKd: 0.6, tint: 0xffffff, spriteKey: "player", portraitKey: "davo", accent: 0xffd98a, superColor: 0xffe14a },
  hayk: { hp: 90, speedMul: 1.18, powerMul: 0.92, rollCd: 28, scale: 1.04, attackCd: 3, hookKd: 0.55, tint: 0xffffff, spriteKey: "hayk", portraitKey: "hayk", accent: 0x5be89b, superColor: 0x5be89b },
  vardan: { hp: 125, speedMul: 0.88, powerMul: 1.22, rollCd: 48, scale: 1.15, attackCd: 6, hookKd: 1.0, tint: 0xffffff, spriteKey: "vardan", portraitKey: "vardan", accent: 0xf4c44e, superColor: 0xffa83c },
};

export function getHero(id = "davo") {
  return HEROES[id] ?? HEROES.davo;
}

// 2P Co-op dynamic scaling and Team Super ("Kond Brothers") tuning.
export const COOP = {
  waveCountMul: 1.4,
  aliveCapBonus: 2,
  bossHpMul: 1.25,
  foodBonusChance: 0.14,
  teamSuperWindow: 65,
  teamSuperDist: 280,
  teamSuperDmgMul: 1.85,
  teamSuperBonusScore: 250,
  idleCameraFrames: 180, // a player with no input for this long stops holding the camera back
};

// Optional replayability Run Mutators (stackable score bonus, disabled by default).
export const MUTATOR_IDS = ["rain", "turbo", "doubleBoss", "weaponsOnly"];

export const MUTATORS = {
  rain: { scoreBonus: 0.15 },
  turbo: { paceMul: 1.25, scoreBonus: 0.15 },
  doubleBoss: { scoreBonus: 0.25 },
  weaponsOnly: { scoreBonus: 0.15 },
};

export function computeMutatorScoreMul(mutators = []) {
  if (!Array.isArray(mutators) || !mutators.length) return 1;
  let bonus = 0;
  const seen = new Set();
  for (const id of mutators) {
    if (seen.has(id) || !MUTATORS[id]) continue;
    seen.add(id);
    bonus += MUTATORS[id].scoreBonus ?? 0;
  }
  return Math.round((1 + bonus) * 100) / 100;
}

const TABLES = {
  ATTACKS, AIR_KICK, WEAPONS, STOMP, HOMERUN, RUN, GRAB, HIT, KNOCKDOWN, SCORE, STYLE, PARRY, DUEL, BIN, SUPER, BULLET, THROW,
  LOOT_TABLE, DROPS, PICKUP_EFFECTS, RECOIL, TELEGRAPH, BOSS_SPECIAL, BOSS_PHASE2, MANGAL, HYDRANT, PERKS, AI, DIFFICULTIES, HEROES, COOP, MUTATORS,
};

const SCALARS = {
  GRAVITY: [() => GRAVITY, (v) => (GRAVITY = v)],
  JUMP_VEL: [() => JUMP_VEL, (v) => (JUMP_VEL = v)],
  BASE_SPEED: [() => BASE_SPEED, (v) => (BASE_SPEED = v)],
  COMBAT_DEPTH_BAND: [() => COMBAT_DEPTH_BAND, (v) => (COMBAT_DEPTH_BAND = v)],
  PROJECTILE_DEPTH_BAND: [() => PROJECTILE_DEPTH_BAND, (v) => (PROJECTILE_DEPTH_BAND = v)],
  COMBO_WINDOW: [() => COMBO_WINDOW, (v) => (COMBO_WINDOW = v)],
};

/** Every tunable value as one plain object: { GRAVITY, ..., ATTACKS: {...}, ... }. */
export function tuningSnapshot() {
  return clone({
    ...Object.fromEntries(Object.entries(SCALARS).map(([k, [get]]) => [k, get()])),
    ...TABLES,
  });
}

export function setTuning(path, value) {
  const [head] = path.split(".");
  if (SCALARS[head]) SCALARS[head][1](value);
  else setPath(TABLES, path, value);
}

export function getTuning(path) {
  const [head] = path.split(".");
  return SCALARS[head] ? SCALARS[head][0]() : getPath(TABLES, path);
}

export function applyTuning(patch) {
  for (const [key, value] of Object.entries(patch ?? {})) {
    if (SCALARS[key]) SCALARS[key][1](value);
    else if (TABLES[key]) {
      if (Array.isArray(TABLES[key])) TABLES[key].splice(0, TABLES[key].length, ...clone(value));
      else deepAssign(TABLES[key], value);
    }
  }
}

export const TUNING_DEFAULTS = tuningSnapshot();

/** Only the values that differ from the defaults — what the studio saves. */
export const tuningChanges = () => diff(TUNING_DEFAULTS, tuningSnapshot());

export function resetTuning() {
  applyTuning(TUNING_DEFAULTS);
}

applyTuning(overrides);
