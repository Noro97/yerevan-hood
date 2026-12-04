---
name: asset-pipeline
description: >-
  Use when adding, regenerating, slicing, measuring, or auditing PNG textures,
  character rigs, weapon sprites, pickups, or manifest.json in Yerevan Hood.
---

# Asset Pipeline — Yerevan Hood

All 52 game textures live under `assets/textures/` and are indexed by `assets/textures/manifest.json`.

## 1. Registration & Naming Rules
- Keep filenames lowercase and exact-case (Linux deploys on GitHub Pages and Vercel fail on case mismatches).
- Preserve registration rules documented in `scratch_prompt_sheet.md` (or future `docs/art-prompts.md`):
  - **Buildings:** ground contact line 20 px above bottom edge, left column 20 px from left.
  - **Character sprite atlases (`assets/textures/sprites/*.png`):** all 7 characters (`player`, `thug1`, `thug2`, `thug3`, `gunner`, `shielder`, `boss`) use `res: 2` packed sprite-sheet atlases sliced via `scripts/slice_spritesheet.py`, with per-clip frames, anchors, `bakedWeapon` flags, and hand/tip/muzzle sockets stored in `manifest.json`.
  - **Weapons & pickups:** opaque bounds measured by PCA (`length`, `bottom`, `centerX`) so `src/data/items.js` sizes floor and in-hand items identically.

## 2. Pipeline Commands
Run from repo root (Python venv is at `.venv/`):
- **Slice a character sprite-sheet spec & update `manifest.json`:**
  ```sh
  npm run assets:slice -- path/to/spec.json --preview scratch/preview.png
  ```
- **Measure pickup/weapon/crate PCA metrics into `manifest.json`:**
  ```sh
  npm run assets:measure
  ```
- **Audit all textures (existence, exact case, 0–1 anchors, sockets, content metrics, no orphan PNGs):**
  ```sh
  npm run assets:audit
  ```
- **Optional visual reference sheet (gitignored, do not commit):**
  ```sh
  node scripts/generate_reference_sheet.mjs
  ```

## 3. Verification
1. `npm run assets:audit` must exit 0 with zero problems.
2. `npm test` (specifically `tests/unit/items.test.js`) must pass.
3. Visually verify in Studio (`npm run studio` → `http://127.0.0.1:8124/studio.html`):
   - **Rig** tab (+ `View → Rig pivots`) for character part alignment.
   - **Items** tab (`Lay out item lab`) for floor-vs-hand scale parity and ground contact.
4. Confirm `assets/textures_reference_sheet.png` and `scratch/` remain gitignored.
