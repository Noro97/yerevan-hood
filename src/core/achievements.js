/**
 * Persistent Kond Street Trophy / Achievement definitions («ԿՈՆԴԻ ԼԵԳԵՆԴ»).
 * Pure ESM data module with zero PixiJS/DOM imports so it runs in Node unit tests.
 */

export const ACHIEVEMENTS = [
  { id: "firstParry", icon: "🛡" },
  { id: "combo15", icon: "🔥" },
  { id: "mangalChef", icon: "🍢" },
  { id: "hydrantBlast", icon: "💦" },
  { id: "binStrike", icon: "🗑" },
  { id: "noHitWave", icon: "✨" },
  { id: "gagoDown", icon: "🚲" },
  { id: "madoDown", icon: "💵" },
  { id: "vachoDown", icon: "🏅" },
  { id: "bossRush", icon: "⚡" },
  { id: "rankS", icon: "⭐" },
  { id: "coopBrothers", icon: "👥" },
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
