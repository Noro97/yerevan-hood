---
name: bugfix-via-scenario
description: >-
  Use when investigating, reproducing, or fixing any gameplay, combat, physics, UI,
  or Studio bug in Yerevan Hood using deterministic unit tests and Studio scenarios.
---

# Bugfix via Scenario — Yerevan Hood

Every gameplay bug in Yerevan Hood should leave behind a permanent deterministic guard so it can never regress.

## 1. Trace the Root Cause Across Layers
- Locate the exact model (`src/models/`), combat rule (`src/systems/CombatSystem.js`), scene wiring (`src/scenes/`), or view (`src/views/`).
- Check for **parallel code paths** with the same bug (for example: melee block in `CombatSystem.landHit` vs bullet block in `CombatSystem.updateBullets`; `spawnEnemy` vs `spawnCustomEnemy`; `punch` vs `hook` weapon handling).

## 2. Write the Reproducing Test First
Choose the tightest deterministic test layer (or both):
- **Pure simulation / combat / physics / AI bug:** Add a unit test in `tests/unit/combat-system.test.js` or `tests/unit/fighter-model.test.js` using `makeWorld`, `fighter`, `strike`, and fixed `rng.seed(...)`.
- **Full-scene / rendering / input / UI / flow bug:** Add a scenario to `src/studio/scenarios.js` with a clear `id`, `group`, `title`, deterministic `seed`, `setup`, `input`, and `check(t, s)`.
  - If filing a bug without fixing it yet, add `knownBug: "<reason>"` so `tests/e2e/specs/studio-scenarios.mjs` tracks it until fixed.
- Run `npm test` and confirm the new test fails before applying the fix.

## 3. Apply the Minimal, Unified Fix
- Fix the shared root cause (extract a helper like `tryBlock()` if two code paths diverged).
- Keep simulation pure (no Pixi imports in `models/` or `systems/`) and `dt`-scaled.
- Remove any `knownBug` marker once the scenario passes.

## 4. Verify & Check Golden Traces
1. Run `npm run lint && npm test`.
2. Run `npm run test:e2e` (in a Chrome-capable environment).
3. If the bugfix legitimately changed deterministic gameplay outcomes in `tests/e2e/golden/*.json`, verify *why* each sample shifted before re-recording goldens intentionally with `UPDATE_GOLDEN=1 npm run test:e2e`.
