import { rng } from "../core/Random.js";
import { COOP } from "./combat.js";

// Single source of truth for enemy archetypes, chapter bosses, Studio spawn presets,
// and wave spawn queue generation. Pure simulation data (no Pixi dependency).

export const THUG_PALETTES = ["thug1", "thug2", "thug3"];

export const ENEMY_ARCHETYPES = {
  rusher: { archetype: "rusher", paletteKey: "thug3", speed: 2.2, lungeMul: 3.2, aiCool: 60 },
  grappler: { archetype: "grappler", paletteKey: "thug1", scale: 1.16, speed: 1.1, aiCool: 95 },
  shielder: { archetype: "shielder", paletteKey: "shielder", speed: 1.2, scale: 1.06, aiCool: 80 },
  gunner: { gunner: true, paletteKey: "gunner", speed: 1.5, power: 1, scale: 1 },
};

export const BOSSES = {
  3: { boss: true, bossId: "gago", name: "ԳԱԳՈ", paletteKey: "thug1", hp: 120, speed: 1.5, power: 0.95, scale: 1.18, aiCool: 55 },
  6: { boss: true, bossId: "mado", name: "ՄԱԴՈ", paletteKey: "thug3", hp: 180, speed: 1.4, power: 1.05, scale: 1.24, aiCool: 55 },
  9: { boss: true, bossId: "vacho", name: "ՍԵՎ ՎԱՉՈ", paletteKey: "boss", weapon: "pistol", hp: 280, speed: 1.3, power: 1.2, scale: 1.34, aiCool: 55 },
};

const ENDLESS_BOSS_IDS = ["gago", "mado", "vacho"];

/** Campaign waves corresponding to Boss Rush rounds 1..3 (Gago -> Mado -> Sev Vacho). */
export const BOSS_RUSH_WAVES = [3, 6, 9];

export function bossRushWaveFor(round) {
  const idx = Math.max(0, Math.min(BOSS_RUSH_WAVES.length - 1, (round | 0) - 1));
  return BOSS_RUSH_WAVES[idx];
}

/** Pure 1v1 (or double-boss mutator) boss duel spawn queue for Boss Rush round 1..3. */
export function buildBossRushQueue(round, { coop = false, doubleBoss = false } = {}) {
  const wave = bossRushWaveFor(round);
  const makeBoss = () => {
    const cfg = { ...BOSSES[wave] };
    if (coop) cfg.hp = Math.round(cfg.hp * COOP.bossHpMul);
    return cfg;
  };
  return doubleBoss ? [makeBoss(), makeBoss()] : [makeBoss()];
}

/** Presets shown in Studio's Spawn tab, derived from the same archetype and boss tables. */
export const STUDIO_ENEMIES = {
  thug1: { paletteKey: "thug1" },
  thug2: { paletteKey: "thug2" },
  thug3: { paletteKey: "thug3" },
  rusher: { ...ENEMY_ARCHETYPES.rusher },
  grappler: { ...ENEMY_ARCHETYPES.grappler, hp: 75 },
  gunner: { ...ENEMY_ARCHETYPES.gunner },
  shielder: { ...ENEMY_ARCHETYPES.shielder, hp: 65 },
  Gago: { ...BOSSES[3] },
  Mado: { ...BOSSES[6] },
  Vacho: { ...BOSSES[9] },
  dummy: { archetype: "dummy" },
};

export function bossNameFor(wave) {
  if (BOSSES[wave]) return BOSSES[wave].name;
  if (wave > 9 && wave % 3 === 0) return "BOSS";
  return null;
}

export function bossConfigFor(wave) {
  if (BOSSES[wave]) return { ...BOSSES[wave] };
  const bossId = ENDLESS_BOSS_IDS[Math.max(0, Math.floor(wave / 3) - 1) % ENDLESS_BOSS_IDS.length];
  return {
    boss: true,
    bossId,
    name: "BOSS",
    paletteKey: "boss",
    ...(bossId === "vacho" ? { weapon: "pistol" } : {}),
    hp: 160 + wave * 20,
    speed: 1.25,
    power: 1.1 + wave * 0.05,
    scale: 1.3,
    aiCool: 55,
  };
}

/** Builds the deterministic spawn queue for wave `n` using the seeded gameplay RNG. */
export function buildWaveQueue(n, { coop = false, doubleBoss = false } = {}) {
  const queue = [];
  const bossName = bossNameFor(n);
  // gentler late-game curve: fewer thugs, slower damage growth; scaled up cleanly in 2P co-op
  const baseCount = bossName ? 3 : Math.min(2 + Math.ceil(n * 0.7), 8);
  const count = coop ? Math.min(12, Math.max(baseCount + 1, Math.round(baseCount * COOP.waveCountMul))) : baseCount;

  for (let i = 0; i < count; i++) {
    const cfg = {
      paletteKey: THUG_PALETTES[(i + n) % THUG_PALETTES.length],
      hp: 26 + n * 6,
      speed: 1.25 + rng.next() * 0.6 + n * 0.05,
      power: 0.5 + n * 0.045,
      scale: 0.98 + rng.next() * 0.1,
      aiCool: Math.max(45, 85 - n * 4),
    };
    if (n >= 2 && i % 4 === 1) {
      Object.assign(cfg, ENEMY_ARCHETYPES.rusher, { hp: Math.round(cfg.hp * 0.8) });
    } else if (n >= 3 && i % 5 === 2) {
      Object.assign(cfg, ENEMY_ARCHETYPES.grappler, {
        hp: Math.round(cfg.hp * 1.5),
        power: cfg.power * 1.2,
      });
    }
    queue.push(cfg);
  }

  // shielders: trash-lid tanks that must be flanked or floored
  if (n >= 5) {
    const num = (n >= 8 ? 2 : 1) + (coop && n >= 6 ? 1 : 0);
    for (let i = 0; i < num; i++) {
      queue.push({
        ...ENEMY_ARCHETYPES.shielder,
        hp: 30 + n * 7,
        power: 0.5 + n * 0.04,
      });
    }
  }

  if (n >= 4) {
    const gunners = Math.min(coop ? 3 : 2, 1 + Math.floor((n - 4) / 4) + (coop && n >= 7 ? 1 : 0));
    for (let i = 0; i < gunners; i++) {
      queue.push({
        ...ENEMY_ARCHETYPES.gunner,
        hp: 24 + n * 6,
      });
    }
  }

  if (bossName) {
    const bosses = doubleBoss ? 2 : 1;
    for (let b = 0; b < bosses; b++) {
      const bCfg = bossConfigFor(n);
      if (coop) bCfg.hp = Math.round(bCfg.hp * COOP.bossHpMul);
      queue.push(bCfg);
    }
  }

  return queue;
}

/**
 * Escalating survival wave queue for the Night Cascade bonus arena:
 * mixed Kond street squads from wave 1, rotating chapter bosses every 3 waves,
 * and dual/enraged boss climaxes on wave 9+ or when the Double Boss mutator is active.
 */
export function buildCascadeQueue(wave = 1, { coop = false, doubleBoss = false } = {}) {
  const n = Math.max(1, Math.round(wave));
  const queue = [];
  const isBossWave = n % 3 === 0;
  const baseCount = isBossWave ? 3 : Math.min(3 + Math.ceil(n * 0.75), 9);
  const count = coop ? Math.min(12, Math.max(baseCount + 1, Math.round(baseCount * COOP.waveCountMul))) : baseCount;

  for (let i = 0; i < count; i++) {
    const cfg = {
      paletteKey: THUG_PALETTES[(i + n) % THUG_PALETTES.length],
      hp: 28 + n * 7,
      speed: 1.3 + rng.next() * 0.55 + Math.min(0.65, n * 0.05),
      power: 0.55 + Math.min(0.85, n * 0.05),
      scale: 0.98 + rng.next() * 0.1,
      aiCool: Math.max(42, 82 - n * 4),
    };
    if (i % 4 === 1) {
      Object.assign(cfg, ENEMY_ARCHETYPES.rusher, { hp: Math.round(cfg.hp * 0.85) });
    } else if (n >= 2 && i % 5 === 2) {
      Object.assign(cfg, ENEMY_ARCHETYPES.grappler, { hp: Math.round(cfg.hp * 1.45), power: cfg.power * 1.15 });
    }
    queue.push(cfg);
  }

  if (n >= 2) {
    const shielders = Math.min(2 + (coop ? 1 : 0), 1 + Math.floor(n / 4));
    for (let i = 0; i < shielders; i++) {
      queue.push({ ...ENEMY_ARCHETYPES.shielder, hp: 32 + n * 7, power: 0.55 + Math.min(0.6, n * 0.04) });
    }
  }
  if (n >= 3) {
    const gunners = Math.min(coop ? 3 : 2, 1 + Math.floor(n / 5));
    for (let i = 0; i < gunners; i++) {
      queue.push({ ...ENEMY_ARCHETYPES.gunner, hp: 26 + n * 6 });
    }
  }

  if (isBossWave) {
    const bossCount = doubleBoss || n >= 12 ? 2 : 1;
    const bossIndex = Math.floor(n / 3) - 1;
    for (let b = 0; b < bossCount; b++) {
      const waveMap = [3, 6, 9][(bossIndex + b) % 3];
      const base = BOSSES[waveMap];
      const scaleHp = 1 + Math.max(0, n - 3) * 0.06;
      const bCfg = {
        ...base,
        hp: Math.round(base.hp * scaleHp * (coop ? COOP.bossHpMul : 1)),
        power: Math.min(1.65, base.power + Math.max(0, n - 3) * 0.03),
      };
      queue.push(bCfg);
    }
  }
  return queue;
}
