# Yerevan Hood — Roadmap & Strategy

## Vision
A crisp, atmospheric browser-based 2D side-scrolling beat-'em-up set in Yerevan's **Kond** neighborhood — blending classic arcade feel (*Streets of Rage*, *River City Ransom*, *Metal Slug*) with a deterministic, zero-build engineering foundation and an in-browser Testing Studio.

## Current Baseline (v0.1.0)
- **Playable campaign:** 3 chapters / 9 waves (Gago → Mado → Sev Vacho) + Endless mode, dialogue cutscenes, 72 PNG textures, procedural WebAudio SFX.
- **Engineering foundation:** Pure simulation (`models/` + `CombatSystem`), seeded RNG, ESLint, 28 Node unit tests, 33 Studio scenarios, 3 golden traces, live Studio editors (Balance, Level, Items, Rig, Recorder).

---

## Phase A — Urgent Bugfixes & Core Polish (Completed)
Goal: eliminate all player-visible gameplay bugs, Studio desyncs, and doc drift while expanding deterministic test coverage.

- [x] Make trash-can lid (`lid`) genuinely obtainable in normal gameplay (shielder drop on defeat).
- [x] Unify frontal shield blocking (`CombatSystem.tryBlock`) so bullet blocks wear player `lid` uses and ignore airborne `down` fighters.
- [x] Prevent wave 9 victory cutscene from firing before the player picks up grandpa's medal (with directional HUD prompt and brief popup delay).
- [x] Fix 3rd-hit combo finisher (`hook`) when holding a melee weapon so damage, reach, durability wear, arm swing, and knockdown RNG stay consistent.
- [x] Consume the title-screen keypress on transition from `TitleScene` → `GameplayScene` (`SceneManager.switchScene` clears input; `InputManager` ignores OS key repeat on `justPressed`).
- [x] Enforce `cooldown <= 0` (`FighterModel.canAct`) on player pistol shots (`CombatSystem.tryShoot`) and weapon throws (`CombatSystem.throwWeapon`).
- [x] Grant player mercy invulnerability frames on knockdown and prevent enemy air-juggles against downed players.
- [x] Make `HUDView.updateView`, landing dust (`landedBurst`), and running dust (`walkDustTimer`) `dt`-independent for 120Hz/144Hz monitors.
- [x] Call `sfx.unlock()` on first `keydown` / `pointerdown` user gesture so Safari/iOS WebAudio unlocks reliably.
- [x] Fix Studio issues: dynamic `HIT.reachAhead`, `WEAPONS.*.range`, and `SUPER.spin` in `FighterView` & `RigPanel`; double-destroy guards in `BackgroundView.buildProps` & `GameplayScene.clearWorld`; `visibilitychange` studio guard + state reset in `startStudio()`; `baseSpeed`/`basePower` support in `InspectorPanel`.
- [x] Fix stale procedural-graphics claim in `README.md` and sync `DOCUMENTATION.md`.
- [x] Add unit tests (`tests/unit/`) and Studio scenarios (`src/studio/scenarios.js`) covering every Phase A fix.
- [x] Verify all 48 Studio scenarios and refresh `tests/e2e/golden/*.json` for the intentional Phase A combat fixes (`npm run test:e2e` 4/4 passing).

---

## Phase B — Architectural Unification & CI (Completed)
Goal: remove duplicated definitions, pin external runtime dependencies, and automate checks without premature over-fragmentation.

- [x] Consolidate enemy archetypes, bosses, and `buildWaveQueue(n)` into one `src/data/enemies.js` shared by `GameplayScene` (unifying `spawnEnemy`/`spawnCustomEnemy`) and Studio `SpawnPanel`/`ScreensPanel`.
- [x] Extract one private swept-projectile helper (`findSweptTarget`) inside `CombatSystem` shared by `updateBullets` and `updateThrows` (and align throw shield / boss knockdown rules).
- [x] Move impact sparks (`spawnSpark`) onto `ParticleSystem.spark` and delete `GameplayScene.effects` (zero per-hit `Graphics` allocations, no second pool).
- [x] Remove procedural remnants (`TUFF`, unused palette/face color props in `Constants.js`) and deduplicate `LAYERS` / `FLOOR_*` / `stateDigest`.
- [x] Pin exact `pixi.js@8.23.0` version in `index.html` and `studio.html` import maps.
- [x] Add GitHub Actions workflow (`.github/workflows/ci.yml`) running `lint`, `test`, `assets:audit`, and `test:e2e`.

---

## Phase C — Gameplay Depth & Atmosphere (Completed)
Goal: elevate replayability, combat clarity, and audio-visual polish.

- [x] Distinct boss attack patterns & enraged phases for **Gago** (shoulder charge), **Mado** (wide extra-lane sweep + bottle toss), and **Sev Vacho** (2/3-shot Makarov burst + close charge), cycling in Endless mode.
- [x] Enemy attack telegraphs (`state = "telegraph"`, `!` warning mark, crouch/aim wind-up, interruptible on hit) before rusher lunges, gunner shots, and boss specials.
- [x] Food pickup polish: convert shawarma (+100) and khorovats (+200) to bonus score with coin chime when player is at full HP.
- [x] Persistent top-5 high-score table & chapter select (`src/core/progress.js`, `localStorage`, Title/GameOver/Victory UI, `T` return-to-title) and off-screen `◀ N` / `N ▶` enemy edge indicators in `HUDView`.
- [x] Procedural 3-chapter WebAudio BGM grooves in `SoundManager.js` with independent `B` toggle, pause/tab-hide muting, and Studio Sound board controls.

---

## Phase D — Platform Reach & Distribution (Core Completed)
Goal: make Yerevan Hood playable everywhere and effortless to ship.

- [x] Gamepad API support (`InputManager.pollGamepad` + `mapGamepadState`, standard layout, tested in Node).
- [x] Responsive touch controls (`src/core/TouchControls.js`, 8-way thumbstick + action cluster, auto-detected on coarse pointers or `?touch`, never mounted in Studio).
- [ ] Connect Vercel auto-deploy from `main` + optional packaging for itch.io / Telegram Mini App.

---

## Architectural Guardrails (Non-Goals)
- **No heavy build pipeline** (Webpack/Vite/TypeScript migration) unless bundle/offline requirements clearly outweigh the simplicity of zero-build ES modules.
- **No non-deterministic gameplay shortcuts:** Studio replayability and golden traces remain first-class invariants.
- **No framework bloat:** Keep views thin over PixiJS v8 and models framework-free.
