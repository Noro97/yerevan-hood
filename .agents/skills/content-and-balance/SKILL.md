---
name: content-and-balance
description: >-
  Use when adding or tuning enemies, bosses, weapons, pickups, drop tables, or wave
  progression in Yerevan Hood to keep gameplay, Studio panels, and docs in sync.
---

# Content & Balance — Yerevan Hood

Use this checklist whenever adding or rebalancing game content so nothing becomes unreachable or desynchronized between normal gameplay and Studio.

## 1. Edit the Single Source of Truth
- **Combat & drop numbers:** `src/data/combat.js` (permanent defaults) or `src/data/tuning/balance.js` (Studio-saved overrides). Any newly added tunable MUST be registered in `TABLES` or `SCALARS` in `combat.js` so `BalancePanel`, `tuningSnapshot()`, and `resetTuning()` include it.
- **Item sizes & weapon grips:** `src/data/items.js` (permanent defaults) or `src/data/tuning/items.js` (Studio overrides). Never scale items ad-hoc in views, and always equip fighters from `WEAPONS[kind]` (or `{ ...WEAPONS[kind], ... }`) instead of ad-hoc inline weapon defs.
- **Street layout & props:** `src/data/level.js`.

## 2. Verify Full Reachability Loop
Whenever adding or changing a **weapon or pickup**:
1. Check how the player actually obtains it in normal play: `LOOT_TABLE` in `src/data/combat.js`, `CombatSystem.onKill`, or wave/boss drops. Never ship a weapon reachable only in Studio.
2. Check all interaction paths:
   - Pickup (`CombatSystem.applyPickup`) and HUD label (`HUDView.js`).
   - Primary attack & combo finisher (`FighterModel.getActiveHit`, `FighterView.placeWeapon`) — verify whether 3rd-hit `hook` should use the weapon or bare fists.
   - Throw (`CombatSystem.throwWeapon`, `updateThrows`) and knockdown drop (`CombatSystem.landHit`).
   - Special traits (e.g., `shield` blocking both melee AND bullets with durability consumption; `shatter` on throw).
3. Check Studio parity: `src/studio/panels/SpawnPanel.js` (`ENEMIES`, `PICKUPS`), `ItemLabPanel.js`, and `BalancePanel.js`.

Whenever adding or changing an **enemy or boss**:
1. Edit `src/data/enemies.js` (`ENEMY_ARCHETYPES`, `BOSSES`, `STUDIO_ENEMIES`, `buildWaveQueue`) — both `GameplayScene` and Studio's `SpawnPanel`/`ScreensPanel` read from it directly.
2. Check AI behavior (`FighterModel.updateAI`), enrage/boss bar triggers, and death drops (`CombatSystem.onKill`).

## 3. Validate & Document
- Run `npm run lint && npm test && npm run assets:audit`.
- Update tables in `DOCUMENTATION.md` and `README.md` if player-facing items, weapons, or enemy archetypes changed.
- Note whether `tests/e2e/golden/*.json` needs re-recording (`UPDATE_GOLDEN=1 npm run test:e2e`).
