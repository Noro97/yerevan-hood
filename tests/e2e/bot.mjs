/**
 * Plays the game deterministically from state alone (no timers, no Math.random), so with a
 * fixed seed every run is identical. Runs inside the page via page.evaluate — keep it
 * self-contained. Returns a state digest every `sampleEvery` frames.
 */
export async function playAndTrace({ frames, sampleEvery }) {
  const { snapshotState } = await import("/src/studio/digest.js");
  const scene = window.__hood.app.scenes.currentScene;
  const app = scene.app;
  const input = app.input;
  const samples = [];
  let attacks = 0;
  let moveDirX = 0;

  const digest = (f) => [f, ...snapshotState(scene)];

  for (let f = 0; f < frames; f++) {
    const down = new Set();
    const pressed = new Set();
    const g = scene.game;
    const p = scene.playerModel;

    if (g.mode === "dialogue" && f % 6 === 0) pressed.add("Enter");
    if (g.mode === "perk" && f % 12 === 0) pressed.add(g.perkFreeTaken ? "Escape" : "Enter");
    if (g.mode === "gameover" && f % 30 === 0) pressed.add("KeyR");
    if (g.mode === "victory" && f % 30 === 0) pressed.add("Enter");

    if (g.mode === "playing" && p?.alive) {
      if (g.advancingZone) {
        down.add("KeyD");
      } else {
        const foes = scene.enemies.filter((e) => e.alive);
        const target = foes.sort((a, b) => Math.abs(a.x - p.x) + 2 * Math.abs(a.y - p.y) - (Math.abs(b.x - p.x) + 2 * Math.abs(b.y - p.y)))[0]
          ?? scene.pickups[0];
        if (target) {
          const side = target.x >= p.x ? 1 : -1;
          const wantX = foes.length ? target.x - side * 34 : target.x;
          const dx = wantX - p.x;
          const dy = target.y - p.y;
          // Movement hysteresis (>8 engage / <3 release) avoids rapid chatter near standoff
          if (moveDirX === 0 ? Math.abs(dx) > 8 : Math.abs(dx) > 3 && Math.sign(dx) === moveDirX) {
            moveDirX = Math.sign(dx);
          } else if (Math.abs(dx) <= 3 || (moveDirX !== 0 && Math.sign(dx) !== moveDirX && Math.abs(dx) <= 8)) {
            moveDirX = 0;
          } else {
            moveDirX = Math.sign(dx);
          }
          if (moveDirX !== 0) down.add(moveDirX > 0 ? "KeyD" : "KeyA");
          else if (p.facing !== side) down.add(side > 0 ? "KeyD" : "KeyA");
          if (Math.abs(dy) > 3) down.add(dy > 0 ? "KeyS" : "KeyW");

          const inReach = foes.length && Math.abs(target.x - p.x) < 48 && Math.abs(dy) < 10;
          if (p.state === "grab") {
            if (f % 16 === 0) pressed.add("KeyJ");
          } else if (g.super >= 100 && inReach) pressed.add("KeyU");
          else if (p.weapon?.kind === "pistol" && foes.length && Math.abs(dy) < 8 && f % 20 === 0) pressed.add("KeyJ");
          else if (inReach && f % 7 === 0) {
            attacks++;
            pressed.add(attacks % 4 === 0 ? "KeyK" : "KeyJ");
          }
        }
        if (f % 240 === 120) pressed.add("Space");
        if (f % 240 === 132) pressed.add("KeyK");
        if (f % 300 === 0) pressed.add("KeyL");
        if (p.weapon?.def?.melee && f % 400 === 200) pressed.add("KeyE");
      }
    }

    input.keys = down;
    input.justPressed = pressed;
    app.step(1);
    if (f % sampleEvery === 0) samples.push(JSON.stringify(digest(f)));
  }
  const g = scene.game;
  return { samples, summary: { mode: g.mode, wave: g.wave, score: g.score, hp: Math.round(scene.playerModel?.hp ?? 0) } };
}
