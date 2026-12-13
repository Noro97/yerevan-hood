import level from "../data/level.js";

export const W = 960;
export const H = 540;
export const WORLD_W = level.worldWidth ?? 5040;
export const ZONES = level.zones ?? [
  { chapter: 1, minX: 0, maxX: 1640, spawnX: 260 },
  { chapter: 2, minX: 1460, maxX: 3140, spawnX: 1760 },
  { chapter: 3, minX: 2960, maxX: 5040, spawnX: 3320 },
];
export const PARALLAX = { far: 0.18, mid: 0.40, fore: 1.25 };
export const zoneForChapter = (ch) => ZONES.find((z) => z.chapter === ch) ?? ZONES[0];

export const FLOOR_TOP = level.floor.top;
export const FLOOR_BOTTOM = level.floor.bottom;
export const FINAL_WAVE = 9;

export const CHAR_SCALE = 0.78;

export { ATTACKS, AIR_KICK, WEAPONS, COMBAT_DEPTH_BAND, PROJECTILE_DEPTH_BAND, GRAVITY, JUMP_VEL, BASE_SPEED } from "../data/combat.js";
import { chapterName, getStory } from "./i18n.js";

export const ARM_FONT = '"Noto Sans Armenian", "Arial Unicode MS", Arial, sans-serif';

// Shared texture key registries (single source of truth for TextureManager, BackgroundView, RigPanel).
export const LAYERS = ["sky", "far", "mid", "street", "fences", "cables", "fore"];
export const CHARACTERS = ["player", "player2", "hayk", "vardan", "thug1", "thug2", "thug3", "gunner", "shielder", "boss"];
export const PORTRAITS = ["davo", "player2", "hayk", "vardan", "tatik", "armo", "gago", "mado", "vacho"];

// Prop and crate scales (world props aren't part of the item size table in data/items.js)
export const SCALE_CONFIG = {
  PROP_SCALES: {
    lada: 2.2,
    lamp: 1.32,
    bin: 0.88,
    tree: 1.54,
  },
  CRATE_SCALE: 0.9,
};

export const STORY = {
  get intro() { return getStory("intro"); },
  get pre3() { return getStory("pre3"); },
  get post3() { return getStory("post3"); },
  get pre6() { return getStory("pre6"); },
  get post6() { return getStory("post6"); },
  get pre9() { return getStory("pre9"); },
  get ending() { return getStory("ending"); },
};

export const CHAPTERS = {
  get 1() { return chapterName(1); },
  get 2() { return chapterName(2); },
  get 3() { return chapterName(3); },
};

export const chapterOf = (wave) => (wave <= 3 ? 1 : wave <= 6 ? 2 : 3);
