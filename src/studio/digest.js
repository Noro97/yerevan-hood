const r = (v) => (typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v);

/** Structured simulation snapshot shared by Studio's recorder and E2E golden traces. */
export function snapshotState(scene) {
  const g = scene.game;
  const p = scene.playerModel;
  return [
    g.mode, g.wave, g.score, g.combo, r(g.super), r(g.camX),
    p && [r(p.x), r(p.y), r(p.z), r(p.hp), p.state, p.weapon?.kind ?? "-"],
    scene.enemies.map((e) => [r(e.x), r(e.y), r(e.z), r(e.hp), e.state, e.archetype ?? (e.gunner ? "gun" : "")]),
    scene.pickups.map((k) => k.type).join(","),
    scene.crates.length, scene.bullets.length, scene.throws.length,
  ];
}

/** A compact, comparable snapshot string of the simulation (for replay verification). */
export function stateDigest(scene) {
  return JSON.stringify(snapshotState(scene));
}
