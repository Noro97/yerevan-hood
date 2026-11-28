/**
 * Pure sprite-atlas clip resolution and phase frame selection for FighterView.
 * Kept free of PixiJS imports so weapon-clip routing can be unit-tested directly in Node.
 */

export const ATTACK_FALLBACKS = {
  charge: ["charge", "blitz", "punch"],
  sweep: ["sweep", "hook", "kick", "punch"],
  blitz: ["blitz", "charge", "punch"],
  hook: ["hook", "punch"],
  kick: ["kick", "punch"],
  knee: ["knee", "grab", "kick", "punch"],
  lunge: ["punch"],
  toss: ["throw", "hook", "punch"],
  punch: ["punch"],
};

/**
 * Picks the best matching clip in an atlas. For each candidate name, prefers a weapon-baked
 * variant (`${weaponKind}_${name}`) when `weaponKind` is active, before falling back to the
 * base clip `name`. Checking per-candidate ensures missing e.g. `stick_walk` falls back to
 * `walk` rather than freezing on `stick_idle`.
 */
export function resolveSheetClip(clips, candidates, weaponKind = null) {
  for (const name of candidates) {
    if (weaponKind) {
      const wName = `${weaponKind}_${name}`;
      if (clips[wName]?.frames?.length) return wName;
    }
    if (clips[name]?.frames?.length) return name;
  }
  return Object.keys(clips)[0];
}

/** Maps an attack's timer into its startup / active / recovery frame ranges. */
export function phaseFrameIndex(clip, t, a) {
  const n = clip.frames.length;
  if (n <= 1) return 0;
  const phases = clip.phases;
  if (!phases || !a) {
    const dur = Math.max(1, a?.dur ?? 18);
    return Math.min(n - 1, Math.floor((Math.max(0, t) / dur) * n));
  }
  const pick = ([lo, hi], frac) => {
    const count = Math.max(1, hi - lo + 1);
    return Math.min(hi, lo + Math.floor(Math.max(0, Math.min(0.9999, frac)) * count));
  };
  if (t < a.from) return pick(phases.startup, t / Math.max(1, a.from));
  if (t <= a.to) return pick(phases.active, (t - a.from) / Math.max(1, a.to - a.from + 0.001));
  return pick(phases.recovery, (t - a.to) / Math.max(1, a.dur - a.to));
}

/** Maps a recoil timer (shoot/throw) from phases.active[0] through the final recovery frame. */
export function recoilFrameIndex(clip, recoilTimer, dur) {
  const n = clip?.frames?.length ?? 0;
  if (n <= 1) return 0;
  const start = Math.max(0, Math.min(n - 1, clip.phases?.active?.[0] ?? 0));
  const span = n - start;
  if (span <= 1) return start;
  const safeDur = Math.max(1, dur || 12);
  const frac = Math.max(0, Math.min(0.9999, 1 - Math.max(0, recoilTimer) / safeDur));
  return start + Math.floor(frac * span);
}

/** True when the active clip already has the held weapon painted into its frames. */
export function isClipWeaponBaked(clips, clipName) {
  return Boolean(clips?.[clipName]?.bakedWeapon);
}
