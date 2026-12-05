/**
 * Persistent Kond Street Trophy / Achievement definitions («ԿՈՆԴԻ ԼԵԳԵՆԴ»).
 * Pure ESM data module with zero PixiJS/DOM imports so it runs in Node unit tests.
 */

export const ACHIEVEMENTS = [
  { id: "firstParry", icon: "01", accent: 0x7ef3ff },
  { id: "combo15", icon: "02", accent: 0xff9a44 },
  { id: "mangalChef", icon: "03", accent: 0xff6a5e },
  { id: "hydrantBlast", icon: "04", accent: 0x62e6ff },
  { id: "binStrike", icon: "05", accent: 0xd8c8f2 },
  { id: "noHitWave", icon: "06", accent: 0xffe14a },
  { id: "gagoDown", icon: "07", accent: 0xffb347 },
  { id: "madoDown", icon: "08", accent: 0x7ec850 },
  { id: "vachoDown", icon: "09", accent: 0xffe14a },
  { id: "bossRush", icon: "10", accent: 0xff7a6a },
  { id: "rankS", icon: "11", accent: 0xfff5b8 },
  { id: "coopBrothers", icon: "12", accent: 0x7ac8ff },
];

export const ACHIEVEMENT_IDS = ACHIEVEMENTS.map((a) => a.id);

const BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

export function getAchievement(id) {
  return BY_ID[id] ?? null;
}

export function countUnlocked(map) {
  if (!map || typeof map !== "object") return 0;
  let n = 0;
  for (const id of ACHIEVEMENT_IDS) {
    if (map[id]) n++;
  }
  return n;
}
