# Yerevan Hood — Project Architecture & Engineering Rules

Yerevan Hood is a 2D side-scrolling beat-'em-up built with plain ES modules, PixiJS v8 (via import map), WebAudio synthesis, PNG texture assets, and an integrated deterministic Testing Studio (`studio.html`).

## 1. Architectural Boundaries (Non-Negotiable)

- **Zero-build browser ESM:** Never add bare npm runtime imports (only `"pixi.js"` via the HTML import map). Use explicit `.js` extensions on all relative imports and avoid TS/JSX/bundler-only syntax.
- **Strict layer separation:**
  - `src/models/` and `src/systems/` MUST stay pure simulation — **never import `pixi.js`, `window`, `document`, or any view**. They must run directly in Node unit tests (`npm test`).
  - `src/views/` MUST only read model state when updating display objects — **rendering never mutates gameplay state**.
  - `src/scenes/` wires models, views, input, camera, waves, and `CombatSystem` (`fx` sink + `listener`).
  - `src/studio/` drives the real `GameplayScene({ studio: true })` frame by frame; production `index.html` must never import studio code or expose debug globals (only `?test` exposes `window.__hood`).
- **Single source of truth for data:**
  - Combat rules, timings, damage, AI, drops, and loot live in `src/data/combat.js` (overrides in `src/data/tuning/balance.js`). Any new tunable MUST be registered in `TABLES` or `SCALARS` in `combat.js` so `BalancePanel`, `tuningSnapshot()`, and `resetTuning()` see it.
  - Item real/display sizes and weapon grips live in `src/data/items.js` (overrides in `src/data/tuning/items.js`). Always equip weapons using `WEAPONS[kind]` (or `{ ...WEAPONS[kind], ... }`) rather than ad-hoc inline weapon objects.
  - Street layout, walkable floor bounds, buildings, and props live in `src/data/level.js`.
  - Asset paths, anchors, rig sockets, and PCA item metrics live in `assets/textures/manifest.json`.
  - Never freeze tunable values in module-level `const` expressions (`const X = HIT.reachAhead * ...`) — read them dynamically so Studio's live Balance/Items tabs work without reload.

## 2. Determinism & Simulation Invariants

- **RNG split:** ALL gameplay decisions (spawns, AI retargeting, attack choice, knockdowns, loot rolls) MUST use `rng.next()` from `src/core/Random.js`. Purely cosmetic randomness (sparks, screen shake, particles, audio noise, new visual animation phases) MUST use `Math.random()` or deterministic hashes (like `x % 60`) so visual tweaks never desync replays or golden traces.
- **Frame-rate independence:** Every timer, animation, HUD transition, and periodic trigger MUST scale by `dt` (60 fps = 1.0). Avoid `tick++` or `Math.floor(frame) % N === 0` (which break on 120Hz/144Hz displays).
- **Entity lifecycle:** Always spawn via `GameplayScene.spawnEntity` and remove via `despawn` / `despawnAll`. Guard `.destroy()` with `!obj.destroyed` if parents may already have destroyed children.
- **Input hygiene:** Clear or consume `justPressed` across scene/mode transitions so a key pressed on Title or Dialogue never triggers an unintended action on the very next frame.
- **Pooled hot-path VFX:** Prefer object pools (`ParticleSystem`, `PopupLayer`) over per-hit `new Graphics()` / `new Text()` allocations.

## 3. Verification Gates

Run before considering any change complete:
1. `npm run lint` — ESLint must pass with 0 errors.
2. `npm test` — all Node unit tests (`tests/unit/*.test.js`) must pass.
3. `npm run assets:audit` — whenever `assets/` or `manifest.json` changes.
4. `npm run test:e2e` — runs headless Chrome against golden traces, all Studio scenarios, Studio tools, and texture error handling.
   - **Golden trace policy:** Only run `UPDATE_GOLDEN=1 npm run test:e2e` when an intentional gameplay/simulation change alters deterministic outcomes, and explain *why* the trace changed.

## 4. Docs, Assets & Tooling Workflow

- **Keep docs synchronized:** Any mechanic, control, weapon, enemy, or architecture change must update `DOCUMENTATION.md` and `README.md` in the same change.
- **Case-sensitive paths:** macOS is case-insensitive, GitHub Pages and Vercel (Linux) are not. Always verify exact filename casing via `npm run assets:audit`.
- **Project skills (`.agents/skills/`):**
  - `architect-feature` — planning new systems, mechanics, or refactors.
  - `bugfix-via-scenario` — reproducing and fixing bugs via unit tests and Studio scenarios.
  - `content-and-balance` — adding or tuning enemies, bosses, weapons, pickups, and waves.
  - `asset-pipeline` — regenerating, slicing, measuring, and auditing PNG textures.
  - `release-gate` — pre-merge / pre-deploy checklist.
- **Installed plugins:** Use **Context7** before writing non-trivial PixiJS v8 / WebAudio / Puppeteer API code; use **Elephant-Goldfish Model (`egm-*`)** subagents to stress-test major architectural plans and roadmaps before coding.
