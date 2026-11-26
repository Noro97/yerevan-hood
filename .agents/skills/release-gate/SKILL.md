---
name: release-gate
description: >-
  Use before merging a PR, tagging a milestone, or deploying Yerevan Hood to GitHub Pages
  or Vercel to verify tests, assets, docs, and production safety.
---

# Release Gate — Yerevan Hood

Run this checklist before shipping changes to `main` or deploying to production.

## 1. Automated Verification
```sh
npm run lint
npm test
npm run assets:audit
npm run test:e2e
```
- All unit tests, Studio scenarios (zero unexpected failures or unexpected passes on `knownBug`), Studio tool checks, texture error checks, and golden traces must pass.
- If `UPDATE_GOLDEN=1` was used, confirm the golden diff matches the intended gameplay change.

## 2. Production Safety Checks
- `index.html` must NOT load `src/studio/*` or expose debug globals without `?test`.
- Check `git status`: no stray scratch files, generated reference sheets (`assets/textures_reference_sheet.png`), or unintended edits to `src/data/tuning/*.js` unless intentionally saved from Studio.
- Verify `index.html` and `studio.html` CDN import map URLs load cleanly.

## 3. Documentation Sync
- Check `README.md` (controls, items, run commands, graphics/audio description).
- Check `DOCUMENTATION.md` (mechanics, architecture tree, data tables, deployment notes).
- Check `ROADMAP.md` (mark completed items, update next milestone).

## 4. Deployment
- **GitHub Pages:** pushing to `main` auto-deploys `https://noro97.github.io/yerevan-hood/`.
- **Vercel:** redeploy manually via CLI until git auto-deploy is wired:
  ```sh
  vercel --prod --scope noro97s-projects
  ```
- Smoke-test live URL: title screen → intro dialogue → wave 1 combat → pause (`Esc`) → mute (`M`) → no console errors.
