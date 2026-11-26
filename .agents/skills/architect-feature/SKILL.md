---
name: architect-feature
description: >-
  Use when planning or architecting a new gameplay feature, system refactor, boss mechanic,
  UI subsystem, or structural change in Yerevan Hood before writing code.
---

# Architect Feature — Yerevan Hood

Follow this workflow to design clean, deterministic features that respect the project's layer boundaries and Studio tooling.

## 1. Ground in Current Code & Docs
- Read `AGENTS.md`, `ROADMAP.md`, and the relevant sections of `DOCUMENTATION.md`.
- Inspect all touchpoints across `src/data/`, `src/models/`, `src/systems/`, `src/views/`, `src/scenes/`, and `src/studio/` to spot overlapping logic before introducing new abstractions.
- If the design uses PixiJS v8, WebAudio, or Puppeteer APIs you are not 100% certain about, query **Context7** (`resolve-library-id` → `query-docs`) first.

## 2. Produce a Layer-Mapped Design
Before editing code, specify:
1. **Data contract (`src/data/`):** Which tunables, tables, or layout fields are added? Confirm they stay compatible with Studio live editing (`patch.js`, `BalancePanel`, `ItemLabPanel`, or `LevelPanel`).
2. **Simulation contract (`src/models/`, `src/systems/`):** Pure JS state transitions, `rng` usage (never `Math.random()`), and structured events emitted via `CombatSystem.emit(...)` + cosmetic callbacks on `fx`.
3. **Rendering & UX (`src/views/`, `src/scenes/`):** Read-only view updates scaled by `dt`, pooling for frequent VFX, and HUD/dialogue/overlay feedback.
4. **Duplication check:** Identify any existing logic (enemy factories, shield checks, projectile sweeps, text helpers) that should be unified rather than copied.
5. **Verification plan:** Which Node unit tests (`tests/unit/`), Studio scenarios (`src/studio/scenarios.js`), and golden traces (`tests/e2e/golden/`) will be added or impacted.

## 3. Stress-Test Large Changes (Optional EGM Review)
For multi-file refactors, new subsystems, or roadmap milestones, run a quick review with EGM subagents before implementing:
- `egm-design` — architecture, edge cases, and coupling risks.
- `egm-zoom-out` — minimalism, YAGNI, and reuse of existing systems.
- `egm-implementation-readiness` — confirm zero ambiguity in execution steps.

## 4. Validate After Implementation
- Run `npm run lint && npm test` (and `npm run test:e2e` when browser execution is available).
- Update `DOCUMENTATION.md` and `README.md` if player-facing mechanics or architecture changed.
