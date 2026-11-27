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

export const CHAR_SCALE = 0.62;

export { ATTACKS, AIR_KICK, WEAPONS, COMBAT_DEPTH_BAND, PROJECTILE_DEPTH_BAND, GRAVITY, JUMP_VEL, BASE_SPEED } from "../data/combat.js";

export const ARM_FONT = '"Noto Sans Armenian", "Arial Unicode MS", Arial, sans-serif';

// Shared texture key registries (single source of truth for TextureManager, BackgroundView, RigPanel).
export const LAYERS = ["sky", "far", "mid", "street", "fences", "cables", "fore"];
export const CHARACTERS = ["player", "thug1", "thug2", "thug3", "gunner", "shielder", "boss"];
export const PORTRAITS = ["davo", "tatik", "armo", "gago", "mado", "vacho"];

// Prop and crate scales (world props aren't part of the item size table in data/items.js)
export const SCALE_CONFIG = {
  PROP_SCALES: {
    lada: 1.82,
    lamp: 1.24,
    bin: 0.72,
    tree: 1.48,
  },
  CRATE_SCALE: 0.74,
};

const D = (name, face, text) => ({ name, face, text });

export const STORY = {
  intro: [
    D("ՏԱՏԻԿ", "tatik", "Davo jan! Sev Vacho's crew came from across the gorge… They took grandpa's war medal. And my whole pension!"),
    D("ԱՐՄՈ", "armo", "And my bike, axper! Gago grabbed it and laughed in my face!"),
    D("ԴԱՎՈ", "davo", "Ara, calm down. Both of you. Eat something. I'm going out for a little… conversation."),
    D("ՏԱՏԻԿ", "tatik", "Be careful, balés. The whole hood is crawling with them!"),
  ],
  pre3: [
    D("ԳԱԳՈ", "gago", "Oooo, Davo himself! Welcome to MY yard now. Nice evening for a beating, che?"),
    D("ԴԱՎՈ", "davo", "The bike, Gago. Hand it over and you can still walk home."),
    D("ԳԱԳՈ", "gago", "Khelok ches, ara… GET HIM!"),
  ],
  post3: [
    D("ԴԱՎՈ", "davo", "The bike goes home to Armo. Now the market — Mado is sitting on Tatik's pension."),
  ],
  pre6: [
    D("ՄԱԴՈ", "mado", "Stop right there, hero. This market pays US now. Every dram. Even the lavash."),
    D("ԴԱՎՈ", "davo", "Tatik's pension, Mado. All of it. I'm not asking twice."),
    D("ՄԱԴՈ", "mado", "Then come and count it yourself."),
  ],
  post6: [
    D("ԴԱՎՈ", "davo", "Pension's safe. One thing left — grandpa's medal. Vacho… I'm coming to the gorge."),
  ],
  pre9: [
    D("ՍԵՎ ՎԱՉՈ", "vacho", "The famous Davo. You broke my whole crew, axper. For what — an old man's medal?"),
    D("ԴԱՎՈ", "davo", "That medal is worth more than your entire 'empire', Vacho."),
    D("ՍԵՎ ՎԱՉՈ", "vacho", "Kond is MINE now."),
    D("ԴԱՎՈ", "davo", "Kond belongs to nobody. Kond IS Kond."),
  ],
  ending: [
    D("ՏԱՏԻԿ", "tatik", "The medal… Davo jan, you brought it home. Grandpa would be proud of you."),
    D("ԱՐՄՈ", "armo", "AXPER! You're a legend! The whole hood is talking about it!"),
    D("ԴԱՎՈ", "davo", "Fire up the khorovats. Tonight the whole hood eats together."),
  ],
};

export const CHAPTERS = {
  1: "ԲԱԿԸ · THE YARD",
  2: "ՇՈՒԿԱՆ · THE MARKET",
  3: "ՁՈՐԸ · THE GORGE",
};

export const chapterOf = (wave) => (wave <= 3 ? 1 : wave <= 6 ? 2 : 3);
