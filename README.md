# Yerevan Hood — Kond Street Brawler

A 2D side-scrolling beat-'em-up (with a shooter twist) built with [PixiJS v8](https://pixijs.com), set in a Yerevan neighborhood: 100% `res: 2` Retina pink tuff buildings, Mount Ararat and the TV tower on the horizon, a parked Lada, laundry lines, Armenian shop signs, plus a dedicated `res: 2` **Yerevan Courtyard («ԵՐԵՎԱՆՅԱՆ ԲԱԿ / Ереванский двор»)** arena (`environment/yerevan_yard.png` — volcanic pink-tuff balconies with laundry, Mount Ararat under a starry crescent sky, carved stone Pulpulak fountain, grapevine-draped iron Besedka with backgammon table, festoon Edison lights & cobra streetlamps) powering both **Night Yard** endless survival and **1v1 Courtyard Duel** local PvP. All 10 character atlases (Davo, emerald-tracksuit **Hayk**, obsidian-and-gold **Vardan**, crimson-red **Player 2**, and 6 enemy archetypes) run on crisp `res: 2` multi-frame sprite sheets alongside `res: 2` portraits, buildings, props, pickups, and an arcade title logo (`assets/textures/manifest.json`, 63 textures). All the art, the courtyard and the title logo included, is AI-generated with Google's image model, and all sounds are synthesized with WebAudio.

## The story

Sev Vacho's crew rolled into Kond from across the gorge. They took **grandpa's war medal**, **Tatik's pension**, and little **Armo's bike**. Davo goes out for a conversation.

Three chapters, nine waves, told through dialogue cutscenes:

1. **ԲԱԿԸ · The Yard** — get the bike back from **Gago** (boss, wave 3)
2. **ՇՈՒԿԱՆ · The Market** — take the pension back from **Mado** (boss, wave 6)
3. **ՁՈՐԸ · The Gorge** — face **Sev Vacho** himself for the medal (final boss, wave 9)

Beat the story and unlock **endless mode** for high-score runs.

## Run it

The game uses ES modules, so it needs a local web server (opening `index.html` via `file://` won't work). PixiJS loads from a CDN, so you need an internet connection.

```sh
cd yerevan-hood
npm run serve        # or: npx serve .  /  python3 -m http.server 8080
```

Then open the printed localhost URL. For the testing studio see [Development & testing](#development--testing).

**Install as a standalone desktop app (PWA):** Open [yerevan-hood.vercel.app](https://yerevan-hood.vercel.app) or [GitHub Pages](https://noro97.github.io/yerevan-hood/) (or `http://127.0.0.1:8124/`) in Chrome, then click the **Install** icon in the address bar (or `⋮ → Cast, save, and share → Install page as app`). Yerevan Hood launches in its own clean standalone window with no browser tabs, address bar, or bookmarks bar, backed by `manifest.webmanifest`, `sw.js`, and custom PNG app icons (`assets/icons/`).

## Controls

| Key | Action |
| --- | --- |
| ← → ↑ ↓ or WASD | Move (8-directional, with momentum) — **double-tap ← / → to sprint** |
| J or Z | Punch / swing weapon / **fire pistol** — chain **J·J·J** cancel combo into a hook finisher (**Wooden Bat 3rd-hit Homerun** launches victims through crowds as bowling projectiles!); **sprint + J** launches a knockdown **Blitz** tackle |
| K or X | Kick (slower, stronger, chance to floor enemies) — **press K next to a downed enemy for a Ground Stomp (OTG)** (once per knockdown) |
| Walk into enemy (unarmed) | **Auto-clinch grab** — press **J** for up to 3× knees, **K** (or **←/→ + J**) for a **bowling-pin shoulder throw** through crowds, **Space** to jump free |
| Space | **Jump** — jump over bullets! |
| J or K in the air | **Flying kick** — always knocks down |
| E | **Throw** the held weapon (bottles shatter and floor the target) |
| L or Shift | **Dodge roll** — brief invulnerability |
| U | **ԿԱՅԾԱԿ super** — whirlwind that floors everyone nearby (needs a full meter) |
| Esc | Pause / resume (also pauses when you switch tabs) |
| M | Sound on / off |
| B | Music (BGM) on / off |
| N | Toggle Deep Kond Night lighting anytime (Chapter 2 enters Night automatically) |
| F | Fullscreen toggle (also via `⛶` HUD button) |
| J / Space / Enter | Advance dialogue — hold to skip it |
| R / Enter / T | Restart · Enter at victory = endless mode · T = return to title |
| ← → / 1–3 (title) | Select unlocked chapter |

**Dual-Phone 2-Player Co-op (`2P CO-OP`), Red-Tracksuit Player 2 & Wireless Phone Controllers:** Plug-and-play **Gamepad API** support covering both combat and full menu navigation on Title, Pause, Game Over, and Victory screens (Left Stick / D-pad move & navigate, X punch/fire/confirm, B kick/back, A jump/confirm, Y throw, RB/RT roll, LB/LT super, Start pause, Select restart). Select **`PLAY → 2P CO-OP`** (or connect Phone 2 mid-run for seamless **Drop-In Co-op**, with all the perks the run already has!) to team up on one screen with **Player 2 in a dedicated crimson-red tracksuit (`sprites/player2.png` + `portraits/player2.png`)** — matching the main fighter's full 78-frame moveset and baked weapon clips — complete with **zero friendly fire** across every combat source (melee, grabs, supers, bullets, throws, kicked bins, and bursting hydrants), **2P dynamic wave & boss HP scaling (`COOP`)**, independent Super meters, **Team Super («Kond Brothers»)** when both players trigger Super within ~1 s near each other (full-screen double lightning + `1.85×` damage), **P1 vs P2 duel stats & MVP badge** on Results screens, **dual-phone READY-up match start**, crimson bottom-left P2 HUD card, and **1.5 s proximity teammate revive** (plus auto-revive on wave clear). If one player steps away for a few seconds, the camera follows the other and pulls the idle fighter along. **Both players can play simultaneously from two phones** (or Keyboard P1 + Phone/Gamepad P2):
- **Zero-setup Dual-QR Online P2P & Upgraded Hood Pad (`pad/`):** Click **`PHONE PADS · 0/2`** in **Fight Setup (`2P CO-OP` / `1v1 DUEL` / `NIGHT YARD`)**, **Settings**, or **Pause** (or press **`P`**) to display side-by-side **`PLAYER 1 · BLUE`** and **`PLAYER 2 · RED`** QR codes, each with its own persistent 6-character room code and live status badge. Player 2's QR (`?r=CODE&p=2`) automatically opens **Hood Pad** in a crimson-red **`P2`** theme, receives P2's own independent HP / Super / Weapon live HUD telemetry, includes an **`S / M / L` button-size customizer** (persisted in `localStorage`), **contextual clinch-grab face labels** (`PUNCH → KNEE`, `KICK → THROW` with gold rim glow while grabbing), quick **`P1 / P2` slot switching**, and pairs over an **ultra-low-latency unordered WebRTC DataChannel** (`ordered: false, maxRetransmits: 0`, `seq` deduplication + 12 ms loss-armor copy, 50 ms anti-Wi-Fi-sleep keepalive, zero-reflow network-first touch handling, live one-way `ms DIRECT/P2P/LAN` badge, and a 4-frame hitstop/recovery combat input buffer).
- **Dual-Slot Local LAN Microservice (offline/dev):** Run `npm run pad` (it also starts the game on `http://127.0.0.1:8124/`), scan either Player 1 or Player 2 on `http://127.0.0.1:8125/pair` (or the in-game Dual QR modal, which auto-upgrades `127.0.0.1` to your Mac's LAN IP), and play with two phones over local Wi-Fi with isolated per-slot binary WebSocket input & telemetry.

Items are picked up by walking over them. Landing hits charges the gold super meter.

### Enemy archetypes

- **Rushers** (maroon shirt and apron) telegraph a crouch wind-up before sprinting in with long lunging punches — interrupt or roll through them.
- **Grapplers** (big, green) are slow but their grab always slams you down — and knocks your weapon loose.
- **Shielders** (blue, trash-can lid) block frontal hits, bullets, and throws down to scraps — flank them, floor them, or juggle them.
- **Gunners** (red) keep range, flash a brief aim cue, and shoot; jump the bullets.
- **Crowd flanking AI:** at most two melee thugs attack simultaneously from opposite flanks while the rest of the crew circles and waits for an opening — preventing cheap mob pile-ups.
- **Bosses & Phase 2 escalations:** each boss brings a signature attack (**Gago** shoulder charge, **Mado** wide sweep & bottle toss, **Sev Vacho** Makarov burst & rush), their own **Armenian duduk & battle dhol boss theme** (which accelerates when enraged at half health), dramatic **sky flashes**, **non-blocking portrait battle-barks**, and unique **Phase 2 mechanics below 50% HP**: **Gago** summons 2 flanking rushers with dust-trail hyper-charges, **Mado** throws twin staggered bottle fans & triggers fiery sweep shockwaves, and **Sev Vacho** projects a glowing **laser aim sightline** (prime lid-parry bait!) and performs tactical corner-escape rolls.
- **Kond Corner Chapter Perks (`ԿՈՆԴԻ ԱՆԿՅՈՒՆ`):** after defeating Gago (Ch. 1) and Mado (Ch. 2), choose **1 of 3 free run-long upgrades** (*Iron Hook*, *Street Craft*, *Kond Spark*, *Steel Parry*, *Alley Runner*, *Tatik's Feast*) — and if you collected **3+ coins**, spend 3 coins to grab an optional **2nd perk**!
- **3 Distinct `res: 2` Kond Heroes, P2 Fighter Styles, 1v1 Courtyard Duel, Night Yard Survival, Run Mutators & Training Yard (`DOJO`):** Choose between **Davo** (navy tracksuit, balanced 100 HP baseline), **Hayk** (dedicated emerald-green & white tracksuit atlas `sprites/hayk.png` + `portraits/hayk.png`, agile 90 HP, `+18%` speed, fast recovery & short roll cooldown), and **Vardan** (dedicated obsidian-black & gold tracksuit atlas `sprites/vardan.png` + `portraits/vardan.png`, brawler 125 HP, `+22%` power, guaranteed hook knockdown) with real portrait thumbnails and localized **individual hero battle barks** right in HUD. Select P2's fighting style (**Davo / Hayk / Vardan** stats on Crimson P2) directly in Fight Setup or via Phone 2 `← / →`. Toggle stackable **Run Mutators** (**Always Rain** `+15%`, **Turbo 1.25×** `+15%`, **Double Boss** `+25%`, **Weapons Only** `+15%`), enter **Night Yard (`NIGHT YARD`)** endless survival in the authentic **Yerevan Courtyard** (1P or 2P co-op endless waves under balconies, Edison string lights, Pulpulak fountain & grapevine Besedka with persisted best wave/score and its own Armenian duduk/dhol evening track), challenge a friend in **1v1 Courtyard Duel (`1v1 DUEL`)** (Best-of-3 local PvP with 60 s round clock, round-win pips, top-bar P1 vs P2 HUD, periodic center weapon/coffee drops, 30% Super carryover, and persistent lifetime series tally), or launch **`DOJO`** anytime to drill combos, all 5 weapons (including Tuff Brick & Kond Coffee), and Perfect Lid Parries against a self-healing sparring dummy and practice gunner.
- **12 Persistent Achievements («ԿՈՆԴԻ ԼԵԳԵՆԴ»), Redesigned Context-Aware Menus & 10-Bar Volume Controls:** Unlock 12 localized trophies (Perfect Parry, ×15 combo, Mangal slam, Hydrant blast, Bin strike, No-Hit Wave, Gago/Mado/Sev Vacho KOs, Boss Rush, S Rank, 2P Co-op) with live non-blocking gold **Trophy Toasts** in HUD and a Title **`TROPHIES`** cabinet (`T` shortcut). The **Main Title** features a top-right quick utility bar (`PADS 0/2` live P1/P2 status pill, vector speaker Mute toggle, and `ՀԱՅ | РУС | ENG` switcher), an interactive clickable standing hero, and a unified bottom records strip. **Fight Setup** adapts dynamically per mode with zero greyed-out dead rows — showing mode descriptions, a twilight-sky **Fighter Specs** card (`HP / SPEED / POWER` bars + unique trait), a framed **Boss Gauntlet** portrait preview (`Gago ▸ Mado ▸ Sev Vacho`) with speedrun best time in Boss Rush, a **Night Yard Record** card, a **1v1 Duel** P2 style + series tally layout, and a clean **Kond Training Dojo** card. Open the 2-tab **Visual Keycap Controls & Moves** modal (`KEYBOARD` / `PHONE & GAMEPAD` + Special Combos tray) from Title or inline inside Pause, dial **SFX** and **Music** volume via interactive **10-segment visual bar meters** in Settings and Pause, toggle **Night (N)** / **Fullscreen (F)** directly from Pause Quick Tools, and use **`CHANGE FIGHTER`** on Game Over to jump straight back to Fight Setup.
- **Living Kond atmosphere, 100% `res: 2` street & Yerevan Night Rain:** All 9 visible Kond street facades (`ԿՈՆԴ`, `ՇԱՈՒՐՄԱ`, `ԽԱՆՈՒԹ 24/7`, `ARARAT 73`, `ՎԱՐՍԱՎԻՐԱՆՈՑ`, courtyard block, `ՎՈՒԼԿԱՆԻԶԱՑԻԱ`, `ԿՈՆԴ` archway, `ՄԹԵՐՔ / GROCERIES`) render at native **`res: 2` Retina resolution** alongside 11 calibrated post-Soviet cobra-head streetlamps (`props/lamp.png`, `res: 2`, `scale: 1.52`) backed by a **multiplicative world lightmap** (`blendMode: "multiply"`) and **feathered wet night asphalt reflections**: buildings, street, props, crates, bins, and fighters dim naturally into nocturnal shadow between lamps and brighten smoothly underneath every glowing sodium cone (Chapter 1 Dusk → **Chapter 2 Deep Kond Night** with **diagonal rain streaks, asphalt splash ripples, distant sheet lightning, gentle rain patter ambience**, starry sky & glowing windows → Chapter 3 Pre-Dawn; press **`N`** anytime to toggle Deep Night). Paired with **pooled fading asphalt impact cracks** under heavy slams/stomps/brick shatters, distant twilight/dawn sky birds, rising shawarma/mangal smoke plumes, flickering grill glow, nocturnal lantern moths, chapter-tuned breeze motes, procedural formant vocal combat cries (`voiceKiai` / `voiceSuper`), and whisper-soft WebAudio evening ambience.

### Health & damage

- Floating damage numbers on every hit; green popups for heals and buffs.
- Both Davo's (with reactive framed portrait — red damage shudder, golden 100% Super aura, orange `RAGE` / cyan `TAN` rims), **wounded enemies'** (overhead mini HP bars with damage ghost trail that track jump/juggle height), and the **boss's** HP bars show a pale **ghost trail** of recent damage; Davo's HUD also renders visual **Tan / Cognac buff timer pills** with draining bars, a **combo decay timer bar** beneath the combo counter, a `⛶` fullscreen toggle (`F`), and a live weapon icon + durability/ammo readout that flashes red/gold with an audio click on the final charge/round. Active trash-can lid **Perfect Parry** windows flash a cyan steel gleam on Davo, and combo finishers / perfect parries trigger target micro-shudder and punchy camera zoom kicks.
- **Difficulty modes, Boss Rush, Live Style Rank (`D → S`) & arcade ranks (`S / A / B / C`):** pick **Easy**, **Normal**, or **Hard** on the Title screen (scales enemy HP, damage, aggression, wave healing, and score multiplier), or jump straight into **`BOSS RUSH`** to battle **Gago → Mado → Sev Vacho** back-to-back with a live speedrun clock (`M:SS.d`) and persistent personal-best times per difficulty. During combat, mixing punches, kicks, hooks, blitzes, grabs, stomps, weapons, parries, and supers escalates a real-time **Style Rank medallion (`D → C → B → A → S`)** beside the combo counter; Game Over and Victory screens display a live **S / A / B / C** rank medallion and run stats (KOs, max combo, damage taken, time) alongside the persistent top-5 leaderboard.
- **Interactive menus & single-language UI (`ՀԱՅ` / `РУС` / `ENG`):** Clickable buttons on the Title, Moves, Pause, Game Over, and Victory screens (plus a clickable HUD pause button) with live language switching (Armenian default, Russian, or English — one clean language on screen at a time, no bilingual clutter).
- **Mercy invulnerability**: after taking a hit you blink and can't be re-hit for a moment — no more gang stunlocks. Same after getting up from a knockdown. In a 1v1 Duel the window is much shorter, so punch strings connect on the other player.
- Bosses get a big named health bar at the top of the screen and enrage at half health.
- Clearing a chapter unlocks the next Kond Street zone with a classic arcade `GO →` prompt across the 5040 px 3-zone street.
- Beating a chapter boss grants **+10 max HP** (River City Ransom-style growth).

### Throwing & dropping weapons

- **E throws your held weapon**: bottles shatter on impact for 20 damage and an automatic knockdown; sticks and pistols fly, hit for less, and land as pickups with their remaining uses/ammo.
- Getting knocked down **drops your weapon** on the pavement — pick it back up before someone else reaches it.
- Beaten gunners drop their Makarov with only the rounds they had left; beaten shielders drop their trash-can lid.

### Physics

- Momentum-based movement with easing and diagonal normalization.
- Full z-axis: jumps and launches follow a gravity arc, shadows shrink with height.
- Knockdowns: kicks (35%), sticks (50%), and flying kicks (always) send enemies to the pavement with classic wake-up invulnerability. Bosses resist and can floor *you*.
- Jumping clears gunner bullets — time it right.

## Items & bonuses

Inspired by the genre classics — Streets of Rage's disposable weapons and food, River City Ransom's coins and buffs, Metal Slug's limited-ammo guns:

| Item | Effect |
| --- | --- |
| Shawarma | +30 HP (or +100 score at full HP) |
| Khorovats skewer | Full heal (or +200 score at full HP) |
| Tan (yogurt drink) | Speed boost, 10 s |
| Ararat cognac | RAGE — double damage, 8 s |
| Kond coffee (սուրճ) | Instant **+40% Super meter** charge |
| Coin | +75 score |
| Stick (փայտ) | Melee weapon, 8 swings, long range — **3rd-hit `J·J·J` Homerun** sends victims flying horizontally through crowds! |
| Bottle (շիշ) | Melee weapon, 4 swings, breaks (native 4-frame head-locked `bottle_run` sprint cycle across all 4 heroes) |
| Tuff brick (տուֆ) | 1-use heavy volcanic stone weapon (18 melee / 28 thrown) that **shatters Shielder lids (Guard Break)** and knocks down |
| Makarov pistol | 6 rounds, 24 dmg per shot |
| Trash-can lid (կափարիչ) | Melee weapon that **blocks** frontal hits and bullets; **timed swing or snap-turn triggers a Perfect Parry** (0 damage, 0 wear, melee stagger, and **bullet/bottle ricochet**!) |
| Grandpa's medal | +500 score — the story's prize (wave 9) |

- **Interactive street props, Curb Fire Hydrants & Mangal hazard:** **wooden crates** crack and wobble on the first hit before shattering into random loot; **street trash bins** can be kicked or punched down the lane to bowl over enemies and break after two launches to pop off a pickupable **lid** or loot; **cast-iron curb fire hydrants** across all 3 zones can be punched, shot, or hit with thrown weapons to pop their cap and erupt a pressurized **cyan water geyser** (`sfx.waterJet()`) that damages, knocks down, and blasts nearby thugs across the curb; **parked Ladas** act as solid cover that rock on their suspension, flash headlights/taillights, and trip a car alarm when struck by bullets, throws, rolling bins, or slammed enemies; and slamming or shoulder-throwing enemies into the **Chapter 2 `ՇԱՈՒՐՄԱ` Mangal grill** sears them for bonus burn damage, flares fiery embers with a `sizzle` sound, and can knock a fresh **shawarma** onto the street!
- **Gunners** (red jackets) appear from wave 4: they keep their distance and shoot. Dodge vertically, close the gap, or **ricochet bullets back with a trash-can lid parry** — they drop their pistol when beaten.
- **Combo finishers & style titles:** `J·J·J` hooks, Sprint Blitz tackles, flying air kicks, final clinch knees, and shoulder throws award bonus finisher score; reaching **×5 / ×10 / ×15** combos unlocks escalating localized style titles (`ՏԱՔԱՑԱՎ! / ԿՈՆԴԻ ԿՐԱԿ! / ԱՆԿԱՍԵԼԻ!`) with milestone bonus points. +35 HP between waves, +50 HP and +10 max HP after a boss; bosses always drop loot.

## Development & testing

```bash
npm install
npm run studio         # http://127.0.0.1:8124 (game) and /studio.html — studio can save data files
npm run pad            # the game on :8124 plus http://<LAN-IP>:8125 — phone gamepad bridge + QR pairing (/pair)
npm run serve          # plain static server on :8123 (studio edits then download instead of saving)
npm run check          # lint + unit tests + headless browser tests
```

**Studio** (`studio.html`) runs the real game scene one fixed frame at a time with a seeded RNG
(play / pause / step at 0.1–8×; click a fighter to inspect it):

| Tab | What it does |
|---|---|
| Scenarios | one-click setups with pass/fail checks — *Run* instantly or *Watch* in real time |
| Inspect / Spawn | live fighter state and editable fields; spawn enemies, bosses, weapons, items, waves |
| Balance | every number in `src/data/combat.js`, live; *Save* writes only the changes to `src/data/tuning/balance.js` |
| Level | floor, layers, buildings and props of `src/data/level.js` (drag props/buildings on the canvas) |
| Items | the shared item size table next to a metre ruler; saves to `src/data/tuning/items.js` |
| Rig | all characters in any pose, frame by frame; texture gallery |
| Record | record keyboard play, replay it exactly, turn it into a scenario snippet for `scenarios.js` |
| Screens | preview dialogue, banners, game over, victory, pause, HUD states, popups; sound board |
| View | hit/hurt boxes, lanes, reach, projectiles, rig pivots, velocity, push radius, metre ruler |

Scenarios live in `src/studio/scenarios.js`; ones marked `knownBug` describe intended behaviour
that is still broken and are expected to fail until fixed.

**Tests**: `npm test` runs Node unit tests for the models, `CombatSystem` and the data tables;
`npm run test:e2e` runs headless Chrome (set `CHROME_PATH` if Chrome isn't in the default
location) — three seeded golden playthroughs that must not change unless intended
(`UPDATE_GOLDEN=1` re-records them), scene-flow checks of the real game (pause, restart, zones,
music, menus, phone ready-up, co-op), two real phone pages playing over the LAN bridge, every studio scenario, and the studio tools.
