# Yerevan Hood — Roadmap & Strategy

## Vision
A crisp, atmospheric browser-based 2D side-scrolling beat-'em-up set in Yerevan's **Kond** neighborhood — blending classic arcade feel (*Streets of Rage*, *River City Ransom*, *Metal Slug*) with a deterministic, zero-build engineering foundation and an in-browser Testing Studio.

## Current Baseline (v0.6.0 — Dual-Phone 2P Multiplayer, Red-Tracksuit Player 2, Arcade Logo/Menu Overhaul & 100% `res: 2` Kond Street)
- **Playable campaign & modes:** **Dual-Phone 2P Co-op** with dedicated crimson-red tracksuit **Player 2 (`sprites/player2.png` + `portraits/player2.png`)**, side-by-side P1+P2 QR pairing modal (both players playable simultaneously from phones over WebRTC P2P or LAN `npm run pad`, with independent per-slot HUD telemetry & crimson P2 phone theme), strict zero friendly fire across every combat source, and proximity teammate revive; 3 playable Kond heroes (**Davo / Hayk / Vardan**), interactive **Kond Training Yard (`DOJO`)**, 3 chapters / 9 waves across a calibrated **5040 px** 3-zone Kond Street, **Kond Corner perks**, Endless mode, Boss Rush, **12 persistent achievements**, and Pause/Settings SFX/Music volume steppers.
- **Visuals & living world:** **55 PNG textures (19.21 MB)** — hand-painted `res: 2` arcade title logo (`ui/logo`), **100% of visible Kond buildings (`building_0..8`)**, all 8 character atlases (`player`, `player2`, 5 enemies, boss) on `res: 2` multi-frame sheets, all 14 `res: 2` pickups/weapons, and `res: 2` streetlamps/Lada/bin/crate; minimal emoji-free arcade Title menu with live fighter showcase; multiplicative night lighting + feathered wet asphalt reflections + **Yerevan Night Rain**, **interactive curb fire hydrants**, **Kond alley cats**, interactive Ch. 2 Mangal hazard, single-language `ՀԱՅ / РУС / ENG` UI, and WebAudio SFX + formant combat voices + duduk/dhol BGM.
- **Engineering foundation:** Pure simulation (`models/` + `CombatSystem`), seeded RNG, ESLint, **120 Node unit tests**, **81 Studio scenarios**, 3 deterministic golden traces, live Studio editors (Balance, Level, Items, Rig/Sockets, Recorder, Screens), standalone installable Desktop/Mobile PWA (`manifest.webmanifest`, `sw.js`, PNG app icons), and dual-slot Wireless Phone Gamepads.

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
- [x] Wireless Phone Gamepad (Zero-Server WebRTC P2P + Local LAN `npm run pad`): desktop-only game browser + dedicated full-landscape console phone controller (`pad/`, `src/core/padProtocol.js`, `src/core/padRtc.js`, `src/core/qr.js`, `src/core/RemoteGamepad.js`, `scripts/pad_server.mjs`) with in-game Title/Pause QR pairing right on Vercel & GitHub Pages, 50/50 D-pad/Stick + 4-button full-thumb chord diamond, always-landscape CSS rotation, Wake Lock, and hit rumble.
- [ ] Connect Vercel auto-deploy from `main` + optional packaging for itch.io / Telegram Mini App.

---

## Phase E — Mechanics 2.0, Kond Scale Overhaul & Sprite-Atlas Rollout (In Progress)
- [x] Unified `~52 px/m` Kond Street layout (`5040 px`, 3 chapter zones with monotonic `GO →` camera, `solidBottom` grounded foundations + contact shadows, restored `building_3` & `building_8`, seamless painterly street/fences/cables/fore/tree, animated street-lamp light cones).
- [x] Combat 2.0: punch cancel windows (`J·J·J`), double-tap sprint + knockdown Blitz tackle, unarmed auto-clinch grab with 3× knees and bowling-pin shoulder throws through crowds.
- [x] Sprite-atlas `FighterView` + `sheetClip.js` weapon-baked clip routing, `sprites/player.png` (`res: 2`, `2030×1910 px`, **78 unique frames / 58 clips** covering 100% of Davo's unarmed & 4-weapon locomotion/combat/jump/hurt animations), all 14 `res: 2` pickups/weapons, and `res: 2` street props (`lamp`, `lada`, `bin`, `crate`).
- [x] Pooled combat VFX overhaul (unit-tinted particles, shockwave rings, bouncing brass pistol casings, sheet-mode afterimages, shared-`GraphicsContext` pickup halos, zero-leak cleanup), WebAudio dhol percussion + weapon/grab/bowling SFX, and solid 2.5D parked-car obstacles (`src/systems/obstacles.js` with AI detour & projectile cover).
- [x] Arcade UI & Retina polish: `2×` HiDPI rendering (`GameApp`), larger `CHAR_SCALE = 0.78` fighters (+26%), single-language `i18n` (`ՀԱՅ` / `РУС` / `ENG`, zero bilingual dupes), interactive button-driven Title / Moves / Pause / Game Over / Victory cards (`UIButton`), and framed portrait HUD + clickable pause button.
- [x] Replayability & Controls polish: `Easy` / `Normal` / `Hard` difficulty modes (`DIFFICULTIES` in `combat.js`, saved in `progress.js`), deterministic run stats & arcade **`S / A / B / C`** rank medallion on Game Over / Victory (`computeRunRank`), and full D-pad/Gamepad menu navigation across Title / Pause / Results.
- [x] WebAudio Boss Duduk & Dhol upgrade (`SoundManager.js`): synthesized Armenian duduk double-reed lead + *dam* drone + heavy battle dhol on dynamic `boss` / faster `bossEnraged` themes, plus `koSlowMo` sub-drop, `comboFinisher`, `enrageRoar`, and `grabBreak` combat accents (all previewable in Studio's Sound Board).
- [x] Combat Depth & Street Interactivity: combo finisher score bonuses (`SCORE.finisher`) + one-shot localized style titles at `×5 / ×10 / ×15` (`STYLE`), active trash-can lid **Perfect Parry** (`PARRY` — 0 damage, 0 wear, melee stagger counter, cyan parry-window gleam, and bullet/bottle ricochet with `parry` SFX), interactive kickable Kond street trash bins (`BinModel` / `BinView` — lane bowling, crate smashing, Lada alarm slams, and lid/loot drops on break), hit-stop target micro-shudder + finisher/parry camera zoom punch, and last-charge HUD pulse + `weaponLow` click.
- [x] **Boss Rush Mode (`Gago → Mado → Sev Vacho`) & Arcade Boss Intro Bar:** 1v1 boss gauntlet from the Title screen with live `M:SS.d` speedrun clock, per-difficulty personal best times in `progress.js`, mid-rush shawarma heals, and left-to-right arcade boss HP bar fill-up animation.
- [x] **Phone Gamepad Live Telemetry HUD & Smart Localhost QR:** 6-byte `MSG_TELEMETRY` streaming HP bar, Super bar, held weapon icon/count, glowing **`⚡ SUPER`** pulse at 100%, cyan parry rim glow, and automatic `127.0.0.1` → LAN Wi-Fi QR upgrade when `npm run pad` is active.
- [x] **Living Kond Atmosphere:** distant dusk/dawn gliding bird flock, rising shawarma/mangal smoke plumes + flickering grill glow in Chapter 2 Market, luminous nocturnal moths around street lanterns, dramatic sky flashes on Sev Vacho arrival / boss enrage / Lightning Super, chapter-tuned breeze motes, and whisper-soft procedural WebAudio evening air/gorge wind ambience.
- [x] **Installable Standalone PWA & Arcade HUD 2.0:** root `manifest.webmanifest`, network-first offline `sw.js`, custom PNG icons (`assets/icons/`), reactive Davo portrait frame (hurt shudder + Super/Buff aura rims), visual Tan/Cognac buff timer pills, combo decay timer bar with bounce pop, upgraded wounded-enemy overhead HP bars with ghost trail & `z` tracking, and `F` / `⛶` borderless fullscreen toggle.
- [x] **True Multiplicative Night Lighting & New `res: 2` Kond Streetlamp:** redesigned post-Soviet cobra-head streetlamp (`props/lamp.png`, `res: 2`), 11 seam-aligned lamps (`scale: 1.52`) across the 5040 px street, 1/4-res `blendMode: "multiply"` world lightmap carving normal-brightness pools under every lamp while dimming unlit street/buildings/actors, twinkling `starLayer`, Gaussian-feathered glow cones, and `N` deep-night toggle.
- [x] **Full `res: 2` Character Sprite-Atlas Roster (7/7 Complete) & Legacy Rig Removal:** upgraded all remaining enemies (`thug2`, `thug3`/Mado, `gunner`, `shielder`, `boss`/Sev Vacho) to crisp `res: 2` multi-frame sprite atlases with baked Makarov/lid weapon clips, deleted `src/views/legacyRig.js`, `scripts/slice_all_characters.py`, and all 28 obsolete 4-part character PNGs (`52 textures, 12.83 MB`).
- [x] **Kond Corner Chapter Perks & Distinct Boss Phase 2 Mechanics:** deterministic 1-of-3 run upgrades between chapters (`PERKS`, free pick + optional 3-coin extra pick), Gago flanking adds & dust hyper-charge, Mado twin bottle fan & shockwave sweep, and Sev Vacho additive laser aim sightline + tactical corner-escape rolls.
- [x] **Local 2-Player Co-op (`👥 2P CO-OP`):** playable teammate **Hayk (P2)** with isolated `InputManager.p2` routing (Phone Pad auto-P2 + live P2 telemetry, Gamepad #2, or shared keyboard), bottom-left P2 HUD card, independent Super/buffs, zero friendly fire, multi-player AI slot assignment, midpoint camera, and proximity teammate revive.
- [x] **Flagship `res: 2` Building Facades & Feathered Wet Night Asphalt Reflections:** upgraded `building_0` (`ԿՈՆԴ`), `building_1` (`ՇԱՈՒՐՄԱ`), and `building_5` (courtyard block) to crisp `res: 2` textures with Gaussian-feathered nocturnal street reflections beneath lamps & Market storefronts (remaining secondary facades can follow cleanly on the same `res: 2` pipeline).
- [x] **Interactive Chapter 2 Mangal Hazard, Boss Portrait Barks & Formant Vocal SFX:** slamming/throwing enemies into the glowing `ՇԱՈՒՐՄԱ` grill triggers `MANGAL` burn damage, coal flare, `sizzle` SFX, and seeded shawarma drops; boss Phase 2 triggers non-blocking arcade portrait bark toasts (`HUDView.showBark`); layered procedural formant vocal combat cries (`voiceKiai`, `voiceSuper`, `voiceMilestone`).
- [x] **3 Playable Kond Heroes & Kond Training Yard (`🥊 DOJO`):** playable **Davo**, **Hayk**, and **Vardan** (`HEROES` in `combat.js`, Title selector, distinct HP/speed/power/roll/hook knockdown/super color, distinct P2 co-op pairing) plus interactive Training Yard with self-healing dummy, practice gunner for parry drills, 4-weapon rack, and live HUD telemetry.
- [x] **Yerevan Night Rain, Interactive Curb Fire Hydrants & Kond Alley Cats:** pooled diagonal night rain streaks, expanding asphalt splash ripples, distant sheet lightning, and filtered rain patter ambience in Chapter 2 Night; 3 interactive cast-iron curb fire hydrants (`HYDRANT`, `sfx.waterJet()`) erupting pressurized cyan water geysers that knock down nearby thugs; cosmetic perched Kond alley cats that spook & scurry away on heavy combat.
- [x] **12 Persistent Achievements («ԿՈՆԴԻ ԼԵԳԵՆԴ») & Pause Volume Controls:** `src/core/achievements.js` + `progress.js`, non-blocking FIFO gold Trophy Toasts (`HUDView.showTrophy`), Title **`🏆 TROPHIES`** 2×6 cabinet modal, and persisted SFX/Music `− / +` volume steppers in the Pause screen.
- [x] **100% `res: 2` Retina Kond Street Buildings (9/9 Visible Facades Complete):** upgraded all remaining visible Kond facades (`building_2` `ԽԱՆՈՒԹ 24/7`, `building_3` `ARARAT 73`, `building_4` `ՎԱՐՍԱՎԻՐԱՆՈՑ`, `building_6` `ՎՈՒԼԿԱՆԻԶԱՑԻԱ`, `building_7` `ԿՈՆԴ` archway, `building_8` `ՄԹԵՐՔ / GROCERIES`) to native `res: 2` (`52 textures, 15.22 MB`), bringing the entire 5040 px street to uniform Retina quality.
- [x] **Dual-Phone 2P Multiplayer & Red-Tracksuit Player 2 (`sprites/player2.png` + `portraits/player2.png`):** generated dedicated `res: 2` crimson-red tracksuit sprite atlas (78 frames / 58 clips) & portrait matching Davo's full moveset, upgraded `RemoteGamepad`, `InputManager`, `padRtc`, `pad_server.mjs`, `pad/` (crimson P2 theme, zero emojis), and `OverlayView` to pair **two phones simultaneously** via side-by-side P1/P2 QR codes with independent per-slot HUD telemetry, live dual-fighter preview in Fight Setup, and verified zero friendly fire across every combat source.
- [x] Crowd flanking & attack-slot pacing (`assignAttackSlots` caps simultaneous melee attackers to `AI.maxAttackers` on opposite left/right flanks while extra thugs orbit), dramatic final-wave/boss KO slow-mo, tactile wooden crate wobble/cracks, interactive parked-Lada suspension rock + blinking headlights + car alarm SFX, and living Kond atmosphere (Chapter 2 warm glowing building windows + pooled ambient air motes).

---

## Architectural Guardrails (Non-Goals)
- **No heavy build pipeline** (Webpack/Vite/TypeScript migration) unless bundle/offline requirements clearly outweigh the simplicity of zero-build ES modules.
- **No non-deterministic gameplay shortcuts:** Studio replayability and golden traces remain first-class invariants.
- **No framework bloat:** Keep views thin over PixiJS v8 and models framework-free.
