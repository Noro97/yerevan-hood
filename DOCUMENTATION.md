# Yerevan Hood — Technical & Game Documentation

A 2D side-scrolling beat-'em-up (with a light shooter layer) set in the **Kond**
neighborhood of Yerevan. Built with **PixiJS v8** (loaded from CDN via import map),
plain ES modules, no build step. Characters, props and backgrounds are PNG textures
listed in `assets/textures/manifest.json`; all sound is synthesized at runtime with
the WebAudio API.

- **Live (GitHub Pages):** https://noro97.github.io/yerevan-hood/
- **Live (Vercel):** https://yerevan-hood.vercel.app

Exact numbers (damage, ranges, chances, AI timings, movement) live in
`src/data/combat.js` and are shown live in the studio's Balance tab — this document
describes the rules and points there rather than repeating values that change.

---

## 1. Concept & Story

Sev Vacho's crew crossed the gorge into Kond and robbed the neighborhood:
**grandpa's war medal**, **Tatik's pension**, and little **Armo's bike**. You play
**Davo**, who goes out for a "conversation." The campaign is **3 chapters / 9 waves**,
told through dialogue cutscenes with character portraits:

| Chapter | Name | Waves | Boss (wave) |
|---|---|---|---|
| 1 | ԲԱԿԸ · The Yard | 1–3 | **Gago** (3) — has the bike |
| 2 | ՇՈՒԿԱՆ · The Market | 4–6 | **Mado** (6) — sitting on the pension |
| 3 | ՁՈՐԸ · The Gorge | 7–9 | **Sev Vacho** (9) — has the medal |

Beating wave 9 plays the ending and unlocks **Endless mode** for high-score runs.
Each chapter shifts the lighting mood (dusk → night → dawn).

---

## 2. Controls

| Key | Action |
|---|---|
| ← → ↑ ↓ / WASD | Move (8-directional, momentum-based) — **double-tap ← / → to sprint** |
| J / Z | Punch · swing a melee weapon · **fire the pistol** · **3rd-hit stick Homerun** launches victims through crowds · **sprint + J** = knockdown **Blitz** tackle |
| K / X | Kick (slower, stronger, can knock down) · **K near a downed enemy = Ground Stomp (OTG, 1 per knockdown)** |
| Walk into enemy (unarmed) | **Auto-clinch grab**: **J** = knee (3rd knee floors), **K** or **←/→ + J** = bowling-pin shoulder throw, **Space** = break free |
| Space | **Jump** (jump over bullets) |
| J or K while airborne | **Flying kick** (always knocks down) |
| E | **Throw** the held weapon |
| L / Shift | **Dodge roll** (brief invulnerability, short cooldown) |
| U | **ԿԱՅԾԱԿ super** — whirlwind around Davo (needs a full meter) |
| Esc | Pause / resume (the game also pauses when the tab is hidden) |
| M | Sound on / off (remembered) |
| B | Music (BGM) on / off (remembered) |
| N | Toggle Deep Kond Night lighting override (`GameplayScene.toggleNightMode`; Chapter 2 enables Night automatically) |
| F | Borderless fullscreen toggle (`GameApp.toggleFullscreen`, also `⛶` button in HUD) |
| J / Space / Enter | Advance dialogue — **hold** to skip the whole conversation |
| R / Enter / T | Restart after game over · Enter on victory → Endless mode · T → Trophies cabinet (Title) / Title screen (Game Over) |
| ← → / 1–3 (title) | Select hero (**Davo / Hayk / Vardan**), difficulty, or unlocked chapter (progress, hero, top-5 scores & 12 achievements saved in `localStorage`) |

- **Gamepad API (`InputManager.pollGamepad`):** standard controller layout polled per
  real-time frame (skipped during synchronous `app.step()` replays for determinism):
  Left Stick / D-pad move (and navigate Title, Pause, Game Over, and Victory menus),
  X punch/fire/confirm, B kick/back, A jump/confirm, Y throw, RB/RT dodge roll,
  LB/LT super, Start pause, Select restart. In 2P modes the first gamepad is P1's and the second
  P2's, and they stay so if one drops out and comes back (`assignPads`). A gamepad that was alone
  from the start drives P2, or P1 if the partner dropped in mid-run.
- **Dual-Phone 2-Player Co-op (`InputManager.coopMode` + `GameplayScene({ coop: true })`):**
  Launched via **`PLAY → 2P CO-OP`** (or triggered mid-run via **Drop-In Co-op** when Phone 2 links during solo play, over WebRTC or LAN; P2 gets every perk the run already has, and P1 keeps the keys they hold and their gamepad). Previews P1 & red-tracksuit P2 side-by-side on Kond Street with **dual-phone READY-up** launch and 1-click **`PHONE PADS · 0/2`** pairing. Spawns **Player 2** on the dedicated `res: 2` **crimson-red tracksuit sprite atlas (`sprites/player2.png`, 78 frames / 58 clips) & portrait (`portraits/player2.png`)** with crimson ring/badge, crimson bottom-left P2 HUD card with reactive hurt/super portrait, **2P dynamic wave & boss HP scaling (`COOP`)**, independent Super (`game.super2`) and buff (`game.buffs2`) tracking, **Team Super («Kond Brothers»)** full-screen double lightning when both players trigger Super within `COOP.teamSuperWindow` frames near each other, **P1 vs P2 duel stats & MVP badge** on Game Over / Victory screens (`computeCoopMvp`), **strict zero friendly fire** across all combat sources (`CombatSystem` melee guard, grabs, supers, bullets, thrown weapons, kicked bins, hydrants), closest-player pickup priority, nearest-player enemy targeting & per-player flanking attack slots (`assignAttackSlots`), midpoint camera tracking (a player with no input for `COOP.idleCameraFrames` stops counting, so an absent partner is pulled along instead of blocking the next zone), a pause menu both players can drive, and **proximity teammate revive** (90 frames standing beside a downed teammate restores 45% HP; wave clears auto-revive at 50% HP; Game Over only triggers when both players are down). In `coopMode`, `InputManager.applyRemoteState(mask, sprintDir, slot)` explicitly isolates **Phone Slot 1 → P1** and **Phone Slot 2 → P2** so two phones play simultaneously with zero crosstalk; in solo and on the Title both phones drive P1, but `onAnyKeyPress(code, slot)` still names the phone, which is what READY-up relies on (alongside Keyboard P1 `WASD + J/K/Space/E/L/U`, Gamepad #1/#2, and shared keyboard P2 arrows).
- **Dual-Slot Wireless Phone Gamepads (Zero-Server WebRTC P2P + Local LAN `npm run pad`):**
  - The game itself (`index.html`) targets **desktop browsers only** (no on-screen mobile touch overlay).
  - **Side-by-Side Dual QR Pairing & Upgraded Hood Pad (`src/core/padRtc.js`, `src/core/qr.js`, `src/core/RemoteGamepad.js`, `pad/`):** Opening **Phone Pads** from Fight Setup, Settings, or Pause (or pressing `P`) invokes `RemoteGamepad.startDualP2P()` and renders two independent scannable Retina QR cards — **`PLAYER 1 · BLUE`** and **`PLAYER 2 · RED`** (`?r=CODE2&p=2`) — each with its own persisted 6-character room code, per-slot `↻` rotate button, and live connection badge. Scanning P2 switches **Hood Pad** to a crimson-red **`P2`** theme, isolates binary control frames to `input.p2`, streams independent 6-byte live telemetry (`MSG_TELEMETRY`) per player slot (`RemoteGamepad.sendTelemetry(state, slot)`), and adds **`S / M / L` button-size scaling** (`--pad-scale` with automatic touch geometry cache invalidation), **contextual grab face labels** (`PUNCH → KNEE`, `KICK → THROW` with gold glow when `tel.grabbing` is active), and quick **`P1 / P2` slot switching**. Uses bundled-ICE Offer/Answer over `ntfy.sh` + backup WebTorrent tracker upgrading to a **true unordered WebRTC DataChannel** (`ordered: false, maxRetransmits: 0`) with 5-byte `seq`-numbered state packets (`isNewerSeq` deduplication + 12 ms single shadow-copy loss armor), 1-byte 50 ms active-play Wi-Fi anti-sleep keepalives (`MSG_KEEPALIVE`), zero-reflow cached button/D-pad geometry with network-first packet dispatch in `pad/pad.js`, live one-way latency & route readout (`DIRECT / P2P / LAN`), a 4-frame combat input buffer in `GameplayScene` (capturing presses during hitstop & late recovery), and `powerPreference: "high-performance"` in `GameApp`.
  - **Dual-Slot Local LAN Microservice (`npm run pad` → `scripts/pad_server.mjs`):** Optional offline local WebSocket bridge on port `8125` supporting `?role=host&slot=1|2` and `?role=pad&slot=1|2` with per-slot state/telemetry/rumble isolation, `/pair` side-by-side P1+P2 QR card, and automatic localhost-to-LAN QR rewriting. The bridge tells the game how many phones hold each slot whenever one joins or leaves (`MSG_STATUS`), and packet numbers are ignored on this ordered transport, so a reloaded phone page keeps working. The same command serves the game on port `8124`, or reuses a running `npm run studio` (`ensureGameServer`), so the browser never falls back to an old copy cached by `sw.js`. Both transports remain disabled in `?test` and Studio so replays stay 100% deterministic.

**Combo string & Combat 2.0:** `J·J·J` supports recovery **hit-cancels** (`ATTACKS.punch.cancelFrom`) into `punch → punch → hook`; holding a melee weapon applies its reach and adds the hook finisher bonus on the 3rd hit. Double-tapping left/right engages **sprint** (`RUN`, capped with Tan speed boost) and `run + J` launches a knockdown **Blitz** shoulder tackle. Walking unarmed into a standing enemy auto-clinches into a **grab** (`GRAB`), showing a contextual HUD prompt (`J` knees, `K` / `←J` bowling-pin shoulder throw through crowds).

Items are picked up by walking over them.

---

## 3. Game Systems

### 3.1 Combat & hit resolution
`CombatSystem.resolveHits()` runs every frame. For every fighter in an attack's
active frames (or a flying kick) it asks `FighterModel.getActiveHit()` for range,
damage, knockback and kind, then hits **every** target in reach — in front, within the
attack's range plus the target's body radius, and inside the melee depth lane. A
weapon loses one use per swing however many enemies it hits.

- **Height:** ground attacks pass under jumping targets; a **knocked-down** enemy
  can be juggled by ground attacks while airborne (up to near the top of its arc).
- **Knockdowns** are rolled per hit (player kicks, hooks and stick hits; enemy kicks;
  boss attacks; grapplers always slam). Bosses often resist being floored.
- **Blocks & Perfect Lid Parry (`PARRY`):** shielders, and the player holding a trash-can lid,
  block frontal melee hits, bullets, and thrown weapons — chip damage only, no knockdown,
  a steel-blue flash and a grey `-N ԿԼԱՆԿ!` popup (a passive block feeds no combo, score,
  or super). When Davo holds a **lid** and actively times a frontal **lid swing** (`J`,
  within `PARRY.swingWindow`) or **snap-turns** toward an incoming threat (`PARRY.turnWindow`),
  Davo flashes an icy-cyan steel parry gleam (`FighterView`) and executes a **Perfect Parry**:
  0 damage, 0 lid wear, `SCORE.parry` + super meter, extended hit-stop, camera zoom punch,
  and cyan shockwave — **ricocheting enemy bullets back** (`2.5×` damage), **deflecting enemy
  thrown bottles**, or **staggering melee attackers** wide open. In a 1v1 Duel the same parry
  works against the other player's punches, throws and bullets.
- **Feedback:** pooled impact sparks, expanding shockwave rings on heavy hits/finishers/supers,
  bouncing brass pistol casings, sheet-mode afterimages on `blitz`/`roll`/`super`, impact
  puffs, hit-stop with purely visual target micro-shudder (`FighterView.applyHitstopShake`),
  micro zoom-punch on combo finishers and perfect parries, **KO slow-mo** (`GameModel.koSlowMo`,
  `0.3×` time dilation + zoom punch on final wave enemy and boss KOs), screen shake, and pooled
  floating damage numbers that stack instead of overlapping.

### 3.2 Health & damage
- Davo's HP bar, **wounded non-boss enemies'** overhead mini HP bars (`FighterView.hpBar`, tracking airborne `z` and staying visible through knockdowns), and the top **boss health bar** (which animates an arcade left-to-right intro
  charge whenever a new boss enters) all show a `dt`-independent trailing **ghost bar** behind
  recent damage; Davo's HUD also renders a **reactive framed portrait** (hurt micro-shudder + red flash, pulsing golden 100% Super aura, and orange `RAGE` / cyan `TAN` buff rims), **visual Tan/Cognac buff timer pills** with draining bars, a **combo decay timer bar** beneath the popping combo counter, a cached `res: 2` icon for the held weapon alongside
  durability/ammo (pulsing red/gold with a dry `weaponLow` audio click on the final charge/round),
  a live speedrun clock (`M:SS.d`) in **Boss Rush** mode (`Gago → Mado → Sev Vacho` with per-difficulty
  best times in `progress.js`), a clickable `⛶` fullscreen button (`F`), and a contextual grab-clinch prompt while holding an enemy.
- **Mercy invulnerability** after being hit and after getting up — prevents gang
  stun-locks. `FighterModel.vulnerable` gates all damage. In a 1v1 Duel a hit that doesn't floor
  you gives only `DUEL.hitMercy` frames, so the `J-J-J` string connects on the other player; the
  hook's slow recovery leaves the victim room to roll out, so it is not an infinite.
- **Bosses** show a large named health bar at the top of the screen and **enrage at
  half HP** (faster, harder hitting, red pulse).
- Between waves the player heals **+35 HP**; after a boss wave **+50 HP and +10 max
  HP** (River City Ransom-style growth).

### 3.3 Weapons (pickup, swing, throw, drop)
Defined in `WEAPONS` (`src/data/combat.js`); sizes in hand and on the floor come from
one table in `src/data/items.js`.

| Weapon | Use | Notes |
|---|---|---|
| Stick (ՓԱՅՏ) | melee, limited swings | longest melee reach, extra depth lane, often floors; **3rd-hit `hook` triggers a Homerun horizontal bowling launch** (`HOMERUN`) |
| Bottle (ՇԻՇ) | melee, few swings | thrown, it always **shatters** and floors the target; native baked clips including a smooth 4-frame head-locked `bottle_run` sprint cycle (`fps: 12`) across all 4 playable hero atlases |
| Tuff Brick (ՏՈՒՖ) | 1-use heavy melee / throw | **Guard Break** (`shieldBreak: true`) smashes straight through Shielder lids & knocks down with volcanic stone shatter; all 10 native baked `brick_*` clips (`idle`, `walk`, 4-frame `run`, `punch`, `hook`, `blitz`, `jump`, `kick`, `airKick`, `hurt`) across all 4 playable hero atlases |
| Makarov (ՄԱԿԱՐՈՎ) | 6 rounds | J fires a bullet; held at the low ready, levelled when firing |
| Trash-can lid (ԿԱՓԱԿ) | melee, limited uses | **blocks** frontal hits and bullets (passive costs 1 use); timed swing / snap-turn performs a **Perfect Parry** (0 wear, melee stagger, bullet/bottle ricochet) |

- **Ground Stomp / OTG (`STOMP`), Kond Coffee (`coffee`), Run Mutators (`MUTATORS`), Live Style Rank (`D → S`), Yerevan Courtyard (`yardMode`) & 1v1 Duel (`duel`):**
  - Pressing **`K`** grounded next to a downed enemy lands a single **Ground Stomp** per knockdown (`FighterModel.otgHit` resets on rise to prevent OTG infinites), triggering `sfx.stompThud()` and a pooled asphalt impact crack decal (`ParticleSystem.crack`).
  - **Kond Coffee (`pickups/coffee.png`)** instantly adds `PICKUP_EFFECTS.coffeeSuperGain` (`+40`) to the picker's Super meter.
  - **Dedicated `res: 2` Hero Atlases, Portraits & Battle Barks:** **Hayk** (`sprites/hayk.png`, `portraits/hayk.png` — emerald-green tracksuit) and **Vardan** (`sprites/vardan.png`, `portraits/vardan.png` — obsidian charcoal & gold stripes) render native untinted atlases (`tint: 0xffffff`), swap HUD portraits & Fight Setup thumbnails automatically, and deliver localized HY/RU/EN **individual hero battle barks** (`heroBark()` in `src/core/i18n.js`).
  - **Live Style Rank Medallion (`computeLiveStyleRank` in `src/models/GameModel.js`):** tracks combo length and distinct move variety (`game.styleMoves`) to escalate a real-time `D → C → B → A → S` badge docked cleanly beside the combo counter in `HUDView`.
  - **Run Mutators (`MUTATOR_IDS`):** toggleable in Fight Setup (`rain`, `turbo`, `doubleBoss`, `weaponsOnly`) stacking score bonuses via `computeMutatorScoreMul()`.
  - **Yerevan Courtyard Arena (`environment/yerevan_yard.png`, `BackgroundView.buildYardArena` / `setYardMode`):** single-screen `960×540` hand-painted `res: 2` (`1920×1080`) twilight Yerevan courtyard (`floorTop = 436`, `floorBottom = 532`, zero Kond Lada obstacles) depicting pink volcanic-tuff apartments with laundry & balconies, Mount Ararat under a starry crescent sky, carved stone Pulpulak fountain, grapevine-draped green iron Besedka with backgammon table, Edison string lights & twin cobra streetlamps, accented only by subtle pixel-calibrated additive light twinkles & Pulpulak water sparkle (clear twilight sky by default, optional rain via the `rain` mutator).
  - **Night Yard Survival (`GameplayScene({ cascade: true })`):** endless escalating waves (`buildCascadeQueue`) in the Yerevan Courtyard with Kond Corner perks every 3 waves, 1P/2P Drop-In support, `BGM_TRACKS.yard` soundtrack, and persistent `cascadeBest` records (`recordCascade`).
  - **1v1 Courtyard Duel (`GameplayScene({ duel: true, hero, hero2 })`):** Best-of-3 local couch PvP in the Yerevan Courtyard with a 60 s round clock, round-win pips, top-bar P1 vs P2 HUD, periodic center weapon/coffee drops, 30% Super carryover between rounds, selectable P2 fighting style (`hero2` via Fight Setup or Phone 2 `← / →`), `CombatSystem.getOpponents` PvP routing (strictly gated on `game.duel === true` so Co-op friendly fire remains zero), `OverlayView.showDuelResult`, and persistent lifetime `duelStats` (`recordDuelWin`).
  - **Context-Aware Arcade UI (`OverlayView.js`, `TitleScene.js`, `GameplayScene.js`):** Smooth `dt`-scaled ~140 ms screen/modal transitions (`OverlayView.triggerTransition` / `updateView`). Main Title exposes a top-right quick utility bar (`PADS 0/2` live P1 blue / P2 red status dots, vector speaker Mute pill, and `ՀԱՅ | РУС | ENG` switcher), interactive clickable standing hero(es) & ground nameplates, and a unified bottom records pill. Fight Setup (`screen === "play"`) eliminates all disabled grey rows by adapting its middle layout per mode (Chapters in Story/Co-op; P2 Style + lifetime tally + 3 Duel Mutators in 1v1 Duel; Night Yard Record card in Night Yard; framed `Gago ▸ Mado ▸ Sev Vacho` Boss Gauntlet portrait showcase + speedrun record in Boss Rush; clean Dojo features card in Training) alongside a twilight-sky **Fighter Specs** card (`HP / SPEED / POWER` bars + localized `heroTrait()`) and `validSetupRows()` keyboard row skipping. Includes a 2-tab (`KEYBOARD` / `PHONE & GAMEPAD`) beveled **Visual Keycap Moves** modal (`OverlayView.addVisualMovesModal`, also accessible inline inside Pause via `MOVES` or `H`), interactive **10-segment visual volume bar meters** (`OverlayView.addVolumeBarRow`) in Settings and Pause, Pause **Quick Tools** (`MOVES`, `PADS`, `NIGHT (N)`, `FULL (F)`), and **`CHANGE FIGHTER`** on Game Over (`returnToTitle("play")` → `TitleScene({ initialScreen: "play" })`).

- **E throws** the held weapon. Bottles shatter; other weapons land as pickups that
  keep their remaining uses / ammo.
- Shooting and throwing use a short **recoil** pose — no lunge, no punch chain.
- Getting knocked down **drops** your weapon. Gunners carry a visible pistol and drop
  it on death with 3–6 rounds; shielders drop their trash-can lid on death.
- In wave 9, defeating Sev Vacho drops **grandpa's medal**; the wave waits for Davo to
  pick up the medal before starting the ending cutscene.

### 3.4 Pickups & loot

| Item | Effect |
|---|---|
| Shawarma | +30 HP (or +100 bonus score at full HP) |
| Khorovats skewer | Full heal (or +200 bonus score at full HP) |
| Tan (yogurt drink) | Speed ×1.5 for ~10 s |
| Ararat cognac | RAGE — damage ×2 for ~8 s |
| Coin | +75 score |
| Medal | +500 score (story reward, wave 9) |
| Stick / Bottle / Pistol / Lid | Equip the weapon |

Loot comes from a weighted table (`LOOT_TABLE`) via crate breaks, broken street bins, and enemy kills
(drop chance grows with the wave, capped); bosses always drop. **Crates** break after
two punches, or one bullet or thrown weapon; a non-breaking hit triggers a hollow
`woodHit` thud, hit flash, directional recoil wobble, and visible crack lines. At most 4 stand at
once; `lockZone` clears the ones left on the previous street so every chapter gets its own.
**Interactive street trash bins (`BinModel` / `BinView`, spawned from `level.props` `type="bin"`):**
striking or shooting a Kond curb bin launches it tumbling down the combat lane (`BIN`),
bowling over enemies for knockdown + `SCORE.binBowl`, smashing crates in its path, tripping
parked Lada alarms on impact, and shattering after `BIN.hp` launches to drop a **lid**
(`BIN.lidDropChance`) or random loot.
**Interactive Chapter 2 Shawarma / Mangal Grill (`MANGAL`, `getMangalZones` in `obstacles.js`, `CombatSystem.checkMangalSlam`):**
slamming or shoulder-throwing an enemy into the glowing `ՇԱՈՒՐՄԱ` counter along the top sidewalk sears them for bonus burn damage, pops ember sparks & `BackgroundView.triggerMangalFlare()`, plays `sfx.sizzle()`, awards combo/super/score, and has a seeded chance (once per grill per wave) to knock a fresh **shawarma** onto the street.
**Kond Corner Between-Chapter Perks (`PERKS`, `rollPerkOffers`, `CombatSystem.applyPerk`, `OverlayView.showPerkDraft`):**
after Boss 1 (Gago) and Boss 2 (Mado), opens a deterministic 1-of-3 upgrade draft (`ironFist`, `craftsman`, `spark`, `parryMaster`, `alleyRunner`, `ironBelly`). First pick is always free; players with `≥ PERKS.extraPerkCoins` (3) coins can buy an optional second perk (HUD displays live `🪙N` coin counter and active perk glyphs).
The perk draft, Game Over, Victory and Duel result screens ignore confirm keys for their first
~0.5 s (`MENU_GUARD_FRAMES`), so attack mashing can't skip them. Every overlay is modal: its backdrop
swallows clicks meant for the dialogue or HUD underneath.

### 3.5 Waves & difficulty
`GameplayScene.fillSpawnQueue(n)` builds each wave; enemies trickle in with at most
4 alive at once (5 from wave 7).

- Thug count `min(2 + ceil(n·0.7), 8)` (boss waves: 3 + the boss); HP, power and
  attack rate grow with the wave.
- **Archetypes** mix in as waves climb: **rushers** (wave 2+, fast lunging punch),
  **grapplers** (wave 3+, tanky, every hit floors you), **shielders** (wave 5+, lid
  blocks frontal hits — flank, floor or juggle them), **gunners** (wave 4+, keep
  their distance and shoot; pistol-whip when cornered).
- **Bosses & Phase 2 (`BOSS_PHASE2`):** on waves 3 / 6 / 9 (and scaling every 3rd wave in endless mode). Each boss brings telegraphed specials plus distinct **Phase 2 mechanics below 50% HP** accompanied by a **non-blocking portrait battle-bark toast** (`HUDView.showBark`): **Gago** summons 2 flanking rushers & dust/afterimage hyper-charges; **Mado** throws twin staggered bottle fans & emits fiery sweep shockwaves with extended reach; **Sev Vacho** projects an additive **laser aim sightline** (`FighterView.aimBeam`) before his 3-shot burst and performs tactical corner-escape rolls. Final wave enemy and boss KOs trigger dramatic **KO slow-mo** plus a camera **zoom punch**.
- **Enemy AI, flanking & telegraphs:** `assignAttackSlots()` deterministically caps
  simultaneous non-boss melee attackers to `AI.maxAttackers` (default `2`) split across
  opposite left/right flanks while remaining crowd enemies hold/orbit at `AI.flankOrbitX`
  with vertical `AI.flankOrbitY` spacing (yielding slots immediately when floored or
  grabbed). Rushers, gunners, and boss specials flash an interruptible `!` wind-up
  (`state = "telegraph"`) before executing. Off-screen living enemies show directional
  `◀ N` / `N ▶` edge indicators on the HUD.

### 3.6 Scoring, difficulty, combos, ranks & super
- **Difficulty modes (`DIFFICULTIES` in `src/data/combat.js`):** selectable on the Title
  screen (`Easy` / `Normal` / `Hard`, persisted in `localStorage`) and editable live in
  Studio's Balance tab. Scales wave enemy HP, attack & projectile power, AI attack
  cooldowns, between-wave healing, and score multiplier (`Normal` is `1.0×` across the
  board; Easy/Hard show a compact badge next to Wave in the HUD).
- **Combos, finishers, style titles, super & arcade rank (`S / A / B / C`):** Points for punches,
  kicks, ranged hits, **combo finishers** (`SCORE.finisher` on `hook`, `blitz`, flying `airKick`,
  final clinch `knee`, and `grabThrow`), perfect lid parries (`SCORE.parry`), and trash-bin
  bowling (`SCORE.binBowl`); kills give a base plus a per-wave bonus (more for bosses); coins and
  the medal add score. The combo counter grows with every landed (not blocked) hit and resets
  after a short window; hitting **×5 / ×10 / ×15** milestones (`STYLE`) triggers one-shot
  localized style titles (`ՏԱՔԱՑԱՎ! / ԿՈՆԴԻ ԿՐԱԿ! / ԱՆԿԱՍԵԼԻ!`), bonus score, and escalating
  HUD combo styling. Landed hits also charge the **ԿԱՅԾԱԿ** meter; the super hits everything
  within its radius around Davo for heavy damage and knockdown. `GameModel.stats` tracks KOs,
  max combo, finishers, parries, damage taken, damage dealt, and elapsed play time;
  `computeRunRank()` grades every finished run (`S` / `A` / `B` / `C`) on Game Over and Victory
  alongside the top-5 leaderboard.

### 3.7 Physics
A lightweight 2.5D model on `FighterModel`:
- **8-direction movement** with velocity easing and diagonal normalization.
- **Z-axis** (`z, vz`) for jumps and launches under gravity; shadows shrink with
  height; bullets pass under jumping fighters.
- **Knockback** (`kbX`) with exponential friction; body collisions push overlapping
  fighters apart, then everyone is resolved against solid 2.5D prop obstacles
  (`src/systems/obstacles.js` — e.g. parked `lada` cars, which also block bullets/throws,
  guide enemy AI cleanly around bumpers, and react to bullets, throws, or high-speed
  enemy slams with suspension rock, blinking headlights/taillights, and a twin-tone
  `carAlarm` SFX) and clamped back onto the street.
- The walkable strip is `level.floor` in `src/data/level.js`; the street is **5040 px**
  wide on a 960×540 logical stage (rendered at up to **2× Retina** backing resolution in
  `GameApp`), divided into **3 chapter zones** (`Yard`, `Market`, `Gorge`) calibrated for
  bold arcade fighter proportions (`CHAR_SCALE = 0.78`, Davo ~`118 px` tall). Clearing a
  chapter unlocks the next zone with a classic `GO →` prompt and a monotonic
  `zoneMinX` camera ratchet.
- **Single-language UI & interactive menus (`src/core/i18n.js`, `src/views/UIButton.js`):**
  - All menus, HUD labels, combat popups, wave banners, boss titles, and story dialogues
    render in **one active language at a time** (**Armenian** default, **Russian**, or
    **English** — zero duplicated bilingual strings), persisted in `localStorage` and
    switchable live from both the Title and Pause screens.
  - Title, Moves, Pause, Game Over, and Victory screens use interactive Kond glass-tuff
    cards with clickable PixiJS v8 buttons (`UIButton`) alongside full keyboard, gamepad,
    and touch support. The HUD pairs a framed Davo portrait card (top-left) with a score
    card and clickable pause button (`❚❚`, top-right).

### 3.8 Rendering pipeline & VFX
- **Universal `res: 2` character sprite-sheet atlases (`FighterView` + `sheetClip.js`):**
  All 7 playable/enemy characters render from single pre-sliced `res: 2` PNG atlases (`sprites/<char>.png`, sliced once in logical units by `TextureManager` with zero legacy 4-part rig fallback):
  - **Davo (`sprites/player.png`, `2030×1910 px`):** **78 unique frames / 58 clips** covering 18 unarmed clips plus **40 weapon-baked clips** (`idle`, `walk`, `run`, `punch`, `hook`, `kick`, `blitz`, `jump`, `airKick`, `hurt`, plus `pistol_shoot` muzzle/smoke and `lid_block` for all 4 weapons).
  - **Thug 1 / Grappler / Boss ԳԱԳՈ (`sprites/thug1.png`, `1932×588 px`):** **18 unique frames / 9 clips**.
  - **Thug 2 (`sprites/thug2.png`, `1916×430 px`):** **17 unique frames / 9 clips**.
  - **Thug 3 / Boss ՄԱԴՈ (`sprites/thug3.png`, `1988×584 px`):** **17 unique frames / 10 clips** (including `sweep` & `throw`).
  - **Gunner (`sprites/gunner.png`, `1996×374 px`):** **15 unique frames / 8 clips** (Makarov pistol & muzzle-flash recoil baked into every clip via `bakedWeapon: true`).
  - **Shielder (`sprites/shielder.png`, `1864×590 px`):** **16 unique frames / 9 clips** (galvanized trash-can lid baked into every clip including `block` brace).
  - **Boss ՍԵՎ ՎԱՉՈ (`sprites/boss.png`, `1918×442 px`):** **16 unique frames / 9 clips** (Makarov pistol, muzzle flash/smoke recoil, and `charge` shoulder rush baked into every clip).
  Generated from single-row strips via `scripts/slice_spritesheet.py` (analytical `#FF00FF` chroma-key + despill + geodesic connected-component split). Clips flagged `bakedWeapon: true` automatically hide the overlay `weaponSprite`; Studio's Rig panel supports per-frame hand socket overrides saved to `src/data/tuning/sockets.js`.
- **High-res `res: 2` items, pickups & street props:** All 10 pickups, 4 weapon sprites,
  `props/lamp` (post-Soviet Yerevan cobra-head sodium streetlamp), `props/lada` (VAZ-2106 with translucent windows), `props/bin`, and `objects/crate` render
  at `res: 2` with logical-unit metrics (`scripts/measure_items.py`), subtle
  shared-`GraphicsContext` additive floor halos (hidden while thrown), and matching
  floor/in-hand sizing (`src/data/items.js`).
- **3 Playable Kond Heroes (`HEROES` in `src/data/combat.js`) & Kond Training Yard (`GameplayScene({ training: true })`):**
  Choose **Davo** (100 HP, 1.0× speed/power — exact golden-trace baseline), **Hayk** (90 HP, 1.18× speed, fast 28f roll cooldown & quicker attacks, cyan super), or **Vardan** (125 HP, 1.22× power, guaranteed 100% hook knockdown, orange super) on the Title screen (persisted in `progress.js`; P2's fighting style is independently selectable in Fight Setup or via Phone 2 `← / →`). Launching **`DOJO`** opens an isolated Zone 1 training yard with a self-healing sparring dummy, low-damage practice gunner for Perfect Lid Parry drills, 6-item weapon/coffee rack, auto-refilling super/HP, and live HUD combo/damage/parry readout.
- **12 Persistent Achievements (`src/core/achievements.js` + `progress.js`) & Pause Volume Steppers:**
  12 localized Kond Legend trophies (`firstParry`, `combo15`, `mangalChef`, `hydrantBlast`, `binStrike`, `noHitWave`, `gagoDown`, `madoDown`, `vachoDown`, `bossRush`, `rankS`, `coopBrothers`) hooked via non-exclusive `CombatSystem.onEvent` (so Studio's `combat.listener` is never overwritten). Newly unlocked trophies queue into a non-blocking gold top-center toast (`HUDView.showTrophy`, FIFO queued, `dt`-scaled) and populate the Title **`TROPHIES`** 2×6 cabinet (`OverlayView.addTrophiesModal`). Pause menu includes live **SFX** and **Music** volume `− / +` steppers (`SoundManager.stepVolume` / `stepMusicVolume`, persisted in `localStorage`).
- **Street, 100% `res: 2` Kond Facades, Yerevan Night Rain & Curb Hydrants:** sky / far / mid layers scroll with parallax (`0.18 / 0.40`), street / fences /
  cables / fore tile seamlessly via PixiJS v8 `TilingSprite`; **all 9 visible Kond building facades** (`building_0`..`building_8`) render at native **`res: 2` Retina resolution** anchored to their
  measured `solidBottom` foundation line over a soft ambient-occlusion contact shadow
  (`groundShadow`); **feathered wet-asphalt night reflections** (`wetAsphaltLayer`) shimmer softly beneath every streetlamp and glowing Market storefront; warm additive **night window glows** (`nightWindowLayer`) live behind `actors`
  and fade in during Chapter 2 (Night) alongside **pooled diagonal Yerevan Night Rain** (`rainLayer` streaks, `rainSplashLayer` expanding asphalt splash rings, occasional distant night lightning flashes, and a gentle filtered rain patter ambience bed). **3 interactive curb fire hydrants** (`level.hydrants`, `HYDRANT`, `CombatSystem.triggerHydrant` / `updateHydrants`) pop open on melee/bullet/throw hits to erupt pressurized cyan water geysers that blast & knock down nearby enemies (`sfx.waterJet()`). **11 calibrated streetlamps** (`scale: 1.52`, aligned to
  building seams) power a 1/4-res **multiplicative world lightmap** (`BackgroundView.lightmap`,
  `blendMode: "multiply"`, mounted inside `GameplayScene.worldOverlay` above `world` so it
  composites cleanly onto the opaque framebuffer without filter-buffer artifacts): buildings,
  props, crates, bins, street, and fighters dim in ambient twilight/night shadows while soft
  radial lamp pools restore full normal clarity directly underneath every lantern, topped by
  Gaussian-feathered additive **street-lamp glow cones** (`lampGlowLayer`) and twinkling upper-sky
  stars (`starLayer`) synced live when dragging props in Studio.
- **Pooled VFX (`ParticleSystem`):** Unit-tinted particles (zero per-spawn re-tessellation),
  dust, wood debris, glass shards, KO bursts, impact puffs, expanding shockwave rings,
  bouncing brass pistol casings, sheet-mode afterimages (`blitz`, `roll`, `super`), and
  14 pooled chapter-themed **ambient air motes** (dusk dust, night fireflies, dawn embers),
  cleaned up via `ParticleSystem.destroy()` on scene reset/exit.
- **Per-chapter color grade** (`ColorMatrixFilter`) plus mood tint; warm lamp glow on
  nearby fighters; **living Kond atmosphere** (`BackgroundView` + `ParticleSystem` — distant
  dusk/dawn bird flock gliding behind Kond roofs, rising shawarma/mangal smoke plumes and
  flickering grill glow in Chapter 2 Market, luminous nocturnal moths orbiting street lanterns,
  chapter-tuned ambient dust/breeze motes, and dramatic additive sky flashes on Sev Vacho's
  arrival, boss enrage, and Davo's Lightning Super); landing squash-and-stretch; roll and super
  spin poses.

### 3.9 Audio
`SoundManager` (singleton `sfx`) synthesizes every sound effect with oscillators and a
cached filtered-noise buffer (`swing`, `hit`, `heavyHit`, `comboFinisher`, `woodHit`,
`bottleHit`, `stoneImpact`, `homerunCrack`, `stompThud`, `grab`, `grabThrow`, `grabBreak`, `bowling`, `binKick`, `sizzle`, `waterJet`, `weaponLow`, `clang`, `parry`,
`carAlarm`, `gunshot`, `crateBreak`, `glassBreak`, `coin`, `pickup`, `super`, `voiceKiai`, `voiceSuper`, `voiceMilestone`, `hurt`,
`ko`, `koSlowMo`, `enrageRoar`, `wave`) plus six procedural WebAudio BGM grooves (`BGM_TRACKS`): three
16-step chapter street tracks (dusk / night / dawn with an **Armenian dhol** percussion
layer), a dedicated 32-step evening **Yerevan Courtyard (`yard`)** groove (warm atmospheric Hijaz duduk + synth bass + dhol), and two 32-step **Boss themes** (`boss` and faster `bossEnraged`) featuring a
synthesized **Armenian duduk** double-reed lead (with formant filter, pitch scoop,
vibrato, and low *dam* drone) over heavy battle dhol percussion. `GameplayScene` switches
automatically into the boss theme when a boss is active, ramps to `bossEnraged` with an
`enrageRoar` sting at 50% HP, and returns to the chapter or courtyard groove once the boss falls. A
whisper-soft procedural **Kond evening ambience** bed (`startAmbience` / `stopAmbience`,
filtered pink noise with slow breeze LFO retuned per chapter from courtyard air to gorge wind)
runs underneath and fades cleanly on mute or pause.
Playback is guarded against muted / suspended contexts (preventing Safari resume bursts).
Mute all audio with `M` or toggle music independently with `B` (both remembered in
`localStorage`; volumes, all 6 BGM tracks, and all SFX preview live in Studio's Screens
tab).

---

## 4. Architecture

```
index.html / studio.html   # import map (pixi.js → CDN) + PWA tags + mount points
manifest.webmanifest / sw.js # root PWA manifest (standalone/fullscreen) & network-first offline SW
assets/icons/              # PNG app icons (192x192, 512x512, maskable 512x512, 180x180 Apple touch)
src/main.js                # game entry: GameApp.init() → TitleScene + SW registration (skipped on ?test)
src/core/                  # GameApp (ticker, fixed step, step(n), Retina resolution),
                           # SceneManager, Scene, InputManager, SoundManager, TextureManager,
                           # i18n (single-language HY/RU/EN), achievements, progress, Random (seeded), Constants
src/data/                  # combat.js (tuning defaults + live API), enemies.js (archetypes,
                           # bosses, wave queue), items.js (size table), level.js (street
                           # layout), tuning/*.js (studio-saved overrides)
src/models/                # pure state + logic, no Pixi: GameModel, FighterModel (physics,
                           # state machine, AI), BulletModel, CrateModel, BinModel, PickupModel
src/systems/CombatSystem.js  # hits, blocks, lid parry/ricochet, bins, knockdowns, bullets, throws, super, kills, loot
src/systems/obstacles.js     # solid 2.5D prop collision (parked cars), AI detour, projectile cover
src/views/                 # Pixi rendering driven by models: BackgroundView, FighterView,
                           # PickupView, CrateView, BinView, BulletView, HUDView, DialogueView,
                           # OverlayView, UIButton, PopupLayer, ParticleSystem
src/scenes/                # TitleScene, GameplayScene (the controller: waves, spawns, input,
                           # camera, pause/mute, wiring models ↔ views ↔ CombatSystem)
src/studio/                # testing studio (see README)
scripts/                   # asset pipeline, asset audit, studio server
tests/                     # unit (Node) and e2e (headless Chrome) suites
```

`CombatSystem` has no Pixi dependency: it mutates models, asks the scene to spawn /
despawn entities, and reports cosmetic effects through an `fx` sink and structured
events through a `listener` (the studio's combat log and scenario checks use them).
Gameplay randomness goes through the seeded `rng`, so a seed plus inputs replays a run
exactly; cosmetic randomness (sparks, shake, particles, audio) uses `Math.random`.

### 4.1 Game loop
`GameApp` runs one Pixi ticker: clamp `dt ≤ 2.5` (or exactly 1 with `fixedStep`),
`sceneManager.update(dt)`, then clear the just-pressed keys. `app.step(n)` runs frames
synchronously for tests and the studio.

### 4.2 Update order (GameplayScene, per frame)
1. Pause / mute keys; dialogue (advance or hold-to-skip); game-over / victory keys.
2. Player input → movement intent, attacks, jump, roll, throw, shoot, super.
3. Buff timers; trickle-spawn from the wave queue.
4. Player and enemy updates (AI → physics), bounds, body collisions, re-clamp.
5. Lamp glow, landing dust, boss enrage.
6. `combat.resolveHits()`, `updateBullets`, `updateThrows`; particles; combo decay;
   `updatePickups`; effects and popups.
7. `syncViews()` — every view reads its model.
8. Remove dead enemies; wave cleared / player death checks.
9. Camera (follow, shake, zoom punch, parallax), HUD, overlay.

### 4.3 State machine (FighterModel.state)
`idle / walk / run → grab / grabbed | telegraph → attack (punch, hook, kick, blitz, charge, sweep) | recoil (shoot, throw) | roll → hurt → down → rise → dead`.
Models hold all logic; `FighterView` reads state, timers and `z` to select sprite-atlas
clips — rendering never mutates game state.

### 4.4 Mode flow (GameModel.mode)
`title → dialogue → perk → banner → playing → (gameover | victory)`, with dialogue, between-chapter Kond Corner perk drafts, and banner interludes between waves and around bosses. Pause is a separate flag on the scene.

---

## 5. Data files

| File | What it holds |
|---|---|
| `src/data/combat.js` | documented defaults: attacks, weapons, lanes, hit / knockdown / block rules, super, bullets, throws, loot, AI, movement |
| `src/data/tuning/balance.js` | studio-saved changes to those defaults (only changed values) |
| `src/data/enemies.js` | enemy archetypes, chapter bosses, Studio spawn presets, and `buildWaveQueue(n)` |
| `src/data/items.js` · `tuning/items.js` | item size table (real metres × readability) and its saved changes |
| `src/data/level.js` | street layout: floor, layers, buildings, props |
| `src/core/Constants.js` | stage and world size, texture registries (`LAYERS`, `CHARACTERS`, `PORTRAITS`), story script, chapter titles |
| `assets/textures/manifest.json` | every texture: file, anchor, resolution, sprite clips & hand sockets, item measurements |

---

## 6. Running locally
ES modules need a server (not `file://`); PixiJS needs internet (CDN).
```sh
npm install
npm run studio     # game + studio on http://127.0.0.1:8124 (studio can save data files)
npm run serve      # plain static server on :8123
npm run check      # lint + unit + headless browser tests
```
See README → "Development & testing" for the studio and the test suites.

---

## 7. Deployment
- **GitHub Pages:** repo `Noro97/yerevan-hood`, served from `main` root — auto-builds
  on every push to `main`.
- **Vercel:** zero-config static deploy via the CLI; redeploy with
  `vercel --prod --scope noro97s-projects`. (Not yet wired to git auto-deploy.)
- Both deploy the repository as-is, so `studio.html` is reachable too; it only changes
  state in the visitor's own tab (saving needs the local studio server).
