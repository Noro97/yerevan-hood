import { rng } from "../core/Random.js";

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

/** Pure 1v1 boss duel spawn queue for Boss Rush round 1..3. */
export function buildBossRushQueue(round) {
  const wave = bossRushWaveFor(round);
  return [{ ...BOSSES[wave] }];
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
export function buildWaveQueue(n) {
  const queue = [];
  const bossName = bossNameFor(n);
  // gentler late-game curve: fewer thugs, slower damage growth
  const count = bossName ? 3 : Math.min(2 + Math.ceil(n * 0.7), 8);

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
    const num = n >= 8 ? 2 : 1;
    for (let i = 0; i < num; i++) {
      queue.push({
        ...ENEMY_ARCHETYPES.shielder,
        hp: 30 + n * 7,
        power: 0.5 + n * 0.04,
      });
    }
  }

  if (n >= 4) {
    const gunners = Math.min(2, 1 + Math.floor((n - 4) / 4));
    for (let i = 0; i < gunners; i++) {
      queue.push({
        ...ENEMY_ARCHETYPES.gunner,
        hp: 24 + n * 6,
      });
    }
  }

  if (bossName) {
    queue.push(bossConfigFor(n));
  }

  return queue;
}
