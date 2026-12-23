import { ATTACKS, WEAPONS, GRAB, HIT, SCORE, STYLE, PARRY, BIN, SUPER, COMBAT_DEPTH_BAND, RECOIL, TELEGRAPH, PICKUP_EFFECTS, BOSS_SPECIAL } from "../data/combat.js";
import { BOSSES } from "../data/enemies.js";
import { ITEMS } from "../data/items.js";
import { STORY, ZONES, CHAR_SCALE } from "../core/Constants.js";

/**
 * Studio scenarios. Each one starts from an empty street (player at x=300, y=460, seeded RNG),
 * builds a situation in setup(), feeds scripted input for `frames` frames and asserts in check().
 *
 *   input: [{ at, press: [codes] }, { from, to, hold: [codes] }]  or  (frame, api) => { press, hold }
 *   onFrame(api, frame): per-frame probe, store measurements in api.memo
 *   base: id of another scenario (or "free") whose setup() to use when this one has none
 *   god: keep the player's HP full
 *   knownBug: the scenario describes the intended behaviour and currently fails; the suite
 *             expects it to fail until the fix lands, then flags it so the marker gets removed.
 */

/** The studio's default street: the player and one dummy. Recordings use it as their base. */
export const FREE_PLAY = {
  id: "free",
  title: "Free play",
  setup: (s) => s.dummy(430),
};

const PLAYER_SCALE = 1.08 * CHAR_SCALE;
const DUMMY_RADIUS = 16 * CHAR_SCALE;
const meleeReach = (kind) => ATTACKS[kind].range * PLAYER_SCALE + DUMMY_RADIUS * HIT.reachAhead;

export const SCENARIOS = [
  // ---------- melee ----------
  {
    id: "melee.punch",
    group: "Melee",
    title: "A punch lands on a dummy in reach",
    frames: 25,
    setup: (s) => s.dummy(335),
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      const hits = s.hits({ kind: "punch" });
      t.equal(hits.length, 1, "exactly one punch hit");
      t.equal(s.enemies[0].hp, 500 - ATTACKS.punch.dmg, "dummy lost punch damage");
    },
  },
  {
    id: "melee.chain",
    group: "Melee",
    title: "J-J-J chain finishes with a hook",
    frames: 75,
    setup(s) {
      s.pin(s.dummy(335));
      s.memo.presses = 0;
    },
    // press as soon as the player can act again (hitstop shifts the timeline, so no fixed frames)
    input(f, s) {
      const p = s.player;
      if (s.memo.presses < 3 && (p.state === "idle" || p.state === "walk") && p.cooldown <= 0) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      return null;
    },
    check(t, s) {
      t.equal(s.hits().map((h) => h.kind).join(","), "punch,punch,hook", "hit sequence");
      t.equal(500 - s.enemies[0].hp, ATTACKS.punch.dmg * 2 + ATTACKS.hook.dmg, "total damage");
    },
  },
  {
    id: "melee.whiff",
    group: "Melee",
    title: "Punch and kick whiff on a target beyond reach + lunge",
    frames: 60,
    setup(s) {
      // kick reach + both attacks' lunges (the kick starts where the punch left off) + margin
      const lunge = (kind) => ATTACKS[kind].lunge * (ATTACKS[kind].to - ATTACKS[kind].from + 1);
      s.pin(s.dummy(300 + meleeReach("kick") + lunge("punch") + lunge("kick") + 6));
    },
    input: [{ at: 0, press: ["KeyJ"] }, { at: 30, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.hits().length, 0, "nothing connects");
    },
  },
  {
    id: "melee.lane",
    group: "Melee",
    title: "Attacks miss a target outside the depth lane",
    frames: 25,
    setup: (s) => s.dummy(335, {}, { y: 460 + COMBAT_DEPTH_BAND * CHAR_SCALE + 5 }),
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.hits().length, 0, "no hit");
    },
  },
  {
    id: "melee.air-kick",
    group: "Melee",
    title: "A jump kick knocks down a standing enemy",
    frames: 40,
    setup: (s) => s.pin(s.dummy(330)),
    input: [{ at: 0, press: ["Space"] }, { at: 4, press: ["KeyK"] }],
    check(t, s) {
      const hit = s.hits({ kind: "kick" })[0];
      t.ok(hit, "air kick connects");
      t.equal(hit?.knockdown, true, "air kick always knocks down");
    },
  },

  // ---------- blocking ----------
  {
    id: "block.shielder-front",
    group: "Blocking",
    title: "A shielder blocks a kick from the front",
    frames: 35,
    setup: (s) => s.spawn({ archetype: "shielder", x: 335 }, { dummy: true, facing: -1 }),
    input: [{ at: 0, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.events("block").length, 1, "one block");
      t.equal(s.enemies[0].hp, 50 - Math.max(1, Math.round(ATTACKS.kick.dmg * HIT.blockDamageMul)), "chip damage only");
    },
  },
  {
    id: "block.shielder-back",
    group: "Blocking",
    title: "A shielder hit from behind takes full damage",
    frames: 35,
    setup: (s) => s.spawn({ archetype: "shielder", x: 335 }, { dummy: true, facing: 1 }),
    input: [{ at: 0, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.events("block").length, 0, "not blocked");
      t.equal(s.enemies[0].hp, 50 - ATTACKS.kick.dmg, "full kick damage");
    },
  },
  {
    id: "block.lid-bullet",
    group: "Blocking",
    title: "A lid in hand blocks a bullet from the front",
    frames: 20,
    setup(s) {
      s.give("lid");
      s.setPlayer({ facing: -1 });
      s.bullet({ x: 200, dir: 1 });
    },
    check(t, s) {
      t.equal(s.events("block").length, 1, "bullet blocked");
      t.equal(s.player.hp, 98, "only chip damage");
    },
  },

  // ---------- weapons ----------
  {
    id: "weapon.pistol",
    group: "Weapons",
    title: "A pistol shot hits a dummy down the lane",
    frames: 45,
    setup(s) {
      s.give("pistol");
      s.dummy(520);
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.hits({ source: "bullet" }).length, 1, "bullet hit");
      t.equal(s.enemies[0].hp, 500 - 24, "pistol damage");
      t.equal(s.player.weapon?.ammo, WEAPONS.pistol.ammo - 1, "one round used");
    },
  },
  {
    id: "weapon.stick-swing",
    group: "Weapons",
    title: "A stick swing uses stick damage and wears the stick",
    frames: 25,
    setup(s) {
      s.give("stick");
      s.dummy(345);
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      const hit = s.hits({ weapon: "stick" })[0];
      t.equal(hit?.dmg, WEAPONS.stick.dmg, "stick damage");
      t.equal(s.player.weapon?.uses, WEAPONS.stick.uses - 1, "one use spent");
    },
  },
  {
    id: "weapon.throw-bottle",
    group: "Weapons",
    title: "A thrown bottle hits and shatters",
    frames: 30,
    setup(s) {
      s.give("bottle");
      s.dummy(420);
    },
    input: [{ at: 0, press: ["KeyE"] }],
    check(t, s) {
      t.equal(s.hits({ source: "throw", weapon: "bottle" })[0]?.dmg, WEAPONS.bottle.throwDmg, "throw damage");
      t.equal(s.scene.pickups.filter((p) => p.type === "bottle").length, 0, "no bottle left on the floor");
      t.equal(s.player.weapon, null, "hands empty");
    },
  },
  {
    id: "weapon.throw-stick",
    group: "Weapons",
    title: "A thrown stick drops back on the floor",
    frames: 30,
    setup(s) {
      s.give("stick");
      s.dummy(420);
    },
    input: [{ at: 0, press: ["KeyE"] }],
    check(t, s) {
      t.equal(s.hits({ source: "throw" }).length, 1, "throw hit");
      t.equal(s.scene.pickups.filter((p) => p.type === "stick").length, 1, "stick on the floor");
    },
  },

  // ---------- items & super ----------
  {
    id: "item.crate",
    group: "Items",
    title: "Two punches break a crate and drop loot",
    frames: 50,
    setup: (s) => s.crate(335),
    input: [{ at: 0, press: ["KeyJ"] }, { at: 24, press: ["KeyJ"] }],
    check(t, s) {
      t.ok(s.events("crate").some((e) => e.broken), "crate broken");
      t.equal(s.scene.pickups.length + s.events("pickup").length, 1, "one loot drop (on the floor or already picked up)");
    },
  },
  {
    id: "item.shawarma",
    group: "Items",
    title: "Shawarma heals 30",
    frames: 5,
    setup(s) {
      s.setPlayer({ hp: 50 });
      s.pickup("shawarma", 305);
    },
    check(t, s) {
      t.equal(s.player.hp, 80, "healed");
      t.equal(s.scene.pickups.length, 0, "picked up");
    },
  },
  {
    id: "super.radius",
    group: "Super",
    title: "The super hits everything in its radius and nothing outside",
    frames: 30,
    setup(s) {
      s.scene.game.super = SUPER.max;
      s.dummy(380);
      s.dummy(220);
      s.dummy(300 + SUPER.radius * PLAYER_SCALE + 30);
    },
    input: [{ at: 0, press: ["KeyU"] }],
    check(t, s) {
      t.equal(s.hits({ source: "super" }).length, 2, "two dummies in range hit");
      t.equal(s.scene.game.super, 0, "meter spent");
    },
  },

  // ---------- flow ----------
  {
    id: "flow.ending",
    group: "Flow",
    title: "Enter through the ending dialogue lands on the victory screen",
    frames: 140,
    setup(s) {
      s.scene.showDialogue(STORY.ending, () => s.scene.showVictory());
    },
    input: (f, s) => (s.scene.game.mode === "dialogue" && f % 6 === 0 ? { press: ["Enter"] } : null),
    check(t, s) {
      t.equal(s.scene.game.mode, "victory", "victory screen shown");
      t.equal(s.scene.game.endless, false, "endless not started");
    },
  },

  // ---------- phase 3 fixes (regressions) + known bugs ----------
  {
    id: "melee.juggle",
    group: "Melee",
    title: "Juggle: a punch connects with a knocked-down enemy near the top of its arc",
    frames: 30,
    setup(s) {
      const d = s.dummy(335);
      s.pin(d);
      d.applyHit(1, 1, 0, true);
    },
    input: [{ at: 2, press: ["KeyJ"] }],
    check(t, s) {
      const hit = s.hits({ kind: "punch" })[0];
      t.ok(hit, "the punch connects");
      // knockdown arc peaks at z≈19.9; the punch's active frames span the peak
      t.atLeast(hit?.z ?? 0, 15, "near the top of the arc");
    },
  },
  {
    id: "melee.multi-target",
    group: "Melee",
    title: "One swing hits every enemy in reach",
    frames: 25,
    setup(s) {
      s.dummy(330);
      s.dummy(338, {}, { y: 466 });
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.hits({ kind: "punch" }).length, 2, "both dummies hit");
    },
  },
  {
    id: "ai.engage",
    group: "AI",
    title: "An adjacent, ready enemy attacks within 40 frames",
    frames: 900,
    seed: 11,
    setup(s) {
      s.god();
      s.spawn({ paletteKey: "thug2", hp: 9999, speed: 1.6, aiCool: 60, x: 600 });
      s.memo.streak = 0;
      s.memo.longest = 0;
    },
    onFrame(s) {
      const e = s.enemies[0];
      const p = s.player;
      const adjacent = Math.abs(e.x - p.x) < 45 * e.scaleF;
      const ready = e.alive && e.state !== "attack" && e.state !== "telegraph" && e.state !== "hurt" && e.cooldown <= 0;
      s.memo.streak = adjacent && ready ? s.memo.streak + 1 : 0;
      s.memo.longest = Math.max(s.memo.longest, s.memo.streak);
    },
    check(t, s) {
      t.atMost(s.memo.longest, 40, "longest stall next to the player");
    },
  },
  {
    id: "weapon.shoot-recoil",
    group: "Weapons",
    title: "Firing a pistol doesn't move the shooter",
    frames: 30,
    setup(s) {
      s.give("pistol");
      s.memo.x0 = s.player.x;
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.near(s.player.x, s.memo.x0, 0.5, "player x unchanged");
    },
  },
  {
    id: "block.no-combo",
    group: "Blocking",
    title: "A blocked hit doesn't build combo or score",
    frames: 35,
    setup: (s) => s.spawn({ archetype: "shielder", x: 335 }, { dummy: true, facing: -1 }),
    input: [{ at: 0, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.scene.game.combo, 0, "combo unchanged");
      t.equal(s.scene.game.score, 0, "score unchanged");
    },
  },
  {
    id: "super.rage-popup",
    group: "Super",
    title: "The super's damage popup shows the damage actually dealt",
    frames: 10,
    setup(s) {
      s.scene.game.super = SUPER.max;
      s.scene.game.buffs.rage = 300;
      s.dummy(380);
    },
    // rage is applied to the player's power during the first update, so fire on frame 2
    input: [{ at: 2, press: ["KeyU"] }],
    check(t, s) {
      const dealt = s.hits({ source: "super" })[0]?.dmg;
      t.equal(dealt, SUPER.damage * 2, "rage doubles the super's damage");
      t.ok(s.scene.popupLayer.texts.includes(`-${dealt}`), "popup matches", `dealt ${dealt}, popups: ${s.scene.popupLayer.texts.join(" ")}`);
    },
  },
  {
    id: "bounds.wall-push",
    group: "Bounds",
    title: "Body collisions can't push the player through the left wall",
    frames: 30,
    setup(s) {
      s.setPlayer({ x: 30 });
      s.dummy(36);
      s.memo.minX = Infinity;
    },
    onFrame(s) {
      s.memo.minX = Math.min(s.memo.minX, s.player.x);
    },
    check(t, s) {
      t.atLeast(s.memo.minX, 30, "player never left the street");
    },
  },
  {
    id: "flow.kill-all",
    group: "Flow",
    title: "Kill-all leaves no 'alive' enemy at 0 HP",
    frames: 10,
    setup(s) {
      const e = s.spawn({ x: 420 });
      e.applyHit(1, 1, 0, true);
      e.z = 0;
      e.vz = 0;
    },
    onFrame(s, f) {
      if (f === 2) s.scene.killAllEnemies();
    },
    check(t, s) {
      t.equal(s.enemies.filter((e) => e.alive && e.hp <= 0).length, 0, "no zombie enemies");
      t.equal(s.events("kill").length, 1, "one kill event");
    },
  },
  {
    id: "items.gunner-pistol",
    group: "Items",
    title: "A gunner visibly holds a pistol",
    frames: 3,
    setup(s) {
      s.memo.gunner = s.scene.spawnEnemy({ paletteKey: "gunner", hp: 50, speed: 1.5, power: 1, scale: 1, gunner: true });
    },
    check(t, s) {
      t.ok(s.view(s.memo.gunner)?.hasVisibleWeapon(), "weapon visible (overlay or baked)");
    },
  },
  {
    id: "bounds.loot-floor",
    group: "Bounds",
    title: "Loot respects custom floor bounds",
    frames: 2,
    setup(s) {
      s.scene.setFloorBounds(420, 500);
      s.memo.pickup = s.scene.spawnPickup(500, 395, "coin");
    },
    check(t, s) {
      t.atLeast(s.memo.pickup.y, 420, "pickup inside the walkable strip");
    },
  },
  {
    id: "melee.punch-reach",
    group: "Melee",
    title: "The fist's visual reach matches the punch's hit reach",
    frames: 12,
    input: [{ at: 0, press: ["KeyJ"] }],
    onFrame(s) {
      const p = s.player;
      if (p.state === "attack" && p.attackTimer >= 7 && p.attackTimer <= 9) {
        const reach = s.view(p).getPunchTipWorldX(s.scene.world, p.facing) - p.x;
        s.memo.visual = Math.max(s.memo.visual ?? 0, reach);
      }
    },
    check(t, s) {
      t.near(s.memo.visual ?? 0, meleeReach("punch"), 6, "fist tip vs hit reach (px)");
    },
  },
  {
    id: "weapon.throw-recoil",
    group: "Weapons",
    title: "Throwing a weapon doesn't move the thrower or start a punch chain",
    frames: 30,
    setup(s) {
      s.give("stick");
      s.memo.x0 = s.player.x;
    },
    input: [{ at: 0, press: ["KeyE"] }],
    check(t, s) {
      t.near(s.player.x, s.memo.x0, 0.5, "player x unchanged");
      t.equal(s.player.chainWindow <= 0, true, "no punch-chain window opened");
    },
  },
  {
    id: "weapon.wear-once",
    group: "Weapons",
    title: "A stick swing that hits two enemies wears the stick once",
    frames: 25,
    setup(s) {
      s.give("stick");
      s.dummy(340);
      s.dummy(350, {}, { y: 466 });
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.hits({ weapon: "stick" }).length, 2, "both hit");
      t.equal(s.player.weapon?.uses, WEAPONS.stick.uses - 1, "one use spent");
    },
  },
  {
    id: "ai.floor-bounds",
    group: "AI",
    title: "With custom floor bounds, enemies stay inside and still engage",
    frames: 400,
    seed: 4,
    setup(s) {
      s.god();
      s.scene.setFloorBounds(430, 490);
      s.setPlayer({ y: 432 });
      s.spawn({ paletteKey: "thug1", hp: 9999, x: 560, y: 485 });
      s.memo.minY = Infinity;
      s.memo.maxY = -Infinity;
    },
    onFrame(s) {
      for (const e of s.enemies) {
        s.memo.minY = Math.min(s.memo.minY, e.y);
        s.memo.maxY = Math.max(s.memo.maxY, e.y);
      }
    },
    check(t, s) {
      t.atLeast(s.memo.minY, 430, "never above the top bound");
      t.atMost(s.memo.maxY, 490, "never below the bottom bound");
      t.atLeast(s.events("hit").filter((e) => e.target === s.player).length, 1, "the enemy lands at least one hit");
    },
  },
  {
    id: "items.floor-vs-hand",
    group: "Items",
    title: "Every weapon is the same size on the floor and in a scale-1 hand",
    frames: 2,
    setup(s) {
      s.memo.pairs = Object.keys(WEAPONS).map((kind, i) => {
        const holder = s.dummy(420 + i * 90);
        holder.setWeapon({ kind, def: WEAPONS[kind] });
        return { kind, holder, floor: s.pickup(kind, 440 + i * 90, 520) };
      });
    },
    check(t, s) {
      for (const { kind, holder, floor } of s.memo.pairs) {
        const hand = s.view(holder).weaponSprite;
        const icon = s.scene.pickupViews.get(floor).icon;
        const len = (sprite) => sprite.texture.content.length * s.worldScale(sprite);
        t.near(len(hand) / len(icon), 1, 0.03, `${kind}: hand / floor length`);
      }
    },
  },
  {
    id: "items.rest-on-floor",
    group: "Items",
    title: "Pickups rest on the street instead of sinking into it",
    frames: 40,
    setup(s) {
      s.memo.items = Object.keys(ITEMS).map((type, i) => s.pickup(type, 380 + i * 40, 500));
      s.memo.worst = 0;
    },
    onFrame(s) {
      // the icon's anchor is its lowest opaque row
      for (const p of s.memo.items) {
        const bottom = s.worldPoint(s.scene.pickupViews.get(p).icon).y;
        s.memo.worst = Math.max(s.memo.worst, bottom - p.y);
      }
    },
    check(t, s) {
      t.atMost(s.memo.worst, 0.5, "lowest icon pixel below the ground point (px)");
    },
  },
  {
    id: "items.stick-tip",
    group: "Items",
    title: "At impact a stick's tip is where its hit reaches",
    frames: 14,
    setup(s) {
      s.give("stick");
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    onFrame(s) {
      const p = s.player;
      if (p.state === "attack" && p.attackTimer >= 7 && p.attackTimer <= 9) {
        const w = s.view(p).weaponSprite;
        const c = w.texture.content;
        const tip = s.scene.world.toLocal(w.toGlobal({ x: c.centerX - ITEMS.stick.grip[0], y: c.bottom - ITEMS.stick.grip[1] }));
        s.memo.tip = Math.max(s.memo.tip ?? 0, (tip.x - p.x) * p.facing);
      }
    },
    check(t, s) {
      const reach = WEAPONS.stick.range * PLAYER_SCALE + DUMMY_RADIUS * HIT.reachAhead;
      t.near(s.memo.tip ?? 0, reach, 8, "stick tip vs stick hit reach (px)");
    },
  },
  {
    id: "items.pistol-aim",
    group: "Items",
    title: "A pistol is held low at rest and levelled when firing",
    frames: 8,
    setup(s) {
      s.give("pistol");
      s.memo.dir = {};
    },
    input: [{ at: 4, press: ["KeyJ"] }],
    onFrame(s, f) {
      const w = s.view(s.player).weaponSprite;
      const a = s.scene.world.toLocal(w.toGlobal({ x: 0, y: 0 }));
      const b = s.scene.world.toLocal(w.toGlobal({ x: 0, y: 20 }));
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      s.memo.dir[f] = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    },
    check(t, s) {
      const rest = s.memo.dir[2];
      const firing = s.memo.dir[6];
      t.ok(rest.x > 0.4 && rest.y > 0.3, "at rest: barrel points forward and down", JSON.stringify(rest));
      t.ok(firing.x > 0.9, "firing: barrel points forward", JSON.stringify(firing));
    },
  },
  {
    id: "ui.popups-stack",
    group: "UI",
    title: "Popups that would overlap stack upward instead",
    frames: 8,
    setup(s) {
      s.dummy(330);
      s.dummy(338, {}, { y: 466 });
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      const live = s.scene.popupLayer.live.map((p) => p.t);
      t.equal(live.length, 2, "two damage popups");
      t.atLeast(Math.abs((live[0]?.y ?? 0) - (live[1]?.y ?? 0)), 12, "vertical gap (px)");
    },
  },
  {
    id: "ui.popup-pool",
    group: "UI",
    title: "Popups are recycled: a long fight creates only a handful of Text objects",
    frames: 1800,
    setup(s) {
      // pin both: punch lunges would otherwise carry the player past a knocked-down dummy
      s.pin(s.dummy(335, {}, { hp: 99999 }));
      s.pin(s.player);
      s.memo.created0 = s.scene.popupLayer.created;
    },
    input(f, s) {
      const p = s.player;
      return (p.state === "idle" || p.state === "walk") && p.cooldown <= 0 ? { press: ["KeyJ"] } : null;
    },
    check(t, s) {
      t.atLeast(s.hits().length, 20, "many hits landed");
      t.atMost(s.scene.popupLayer.created - s.memo.created0, 8, "Text objects created");
    },
  },
  {
    id: "ui.block-feedback",
    group: "UI",
    title: "A block reads differently from a hit: steel flash and a chip-damage popup",
    frames: 30,
    setup(s) {
      s.memo.target = s.spawn({ archetype: "shielder", x: 335 }, { dummy: true, facing: -1 });
      s.memo.steel = false;
    },
    input: [{ at: 0, press: ["KeyK"] }],
    onFrame(s) {
      const e = s.memo.target;
      if (e.blockFlash > 0 && e.flash <= 0) s.memo.steel = true;
      s.memo.texts = [...new Set([...(s.memo.texts ?? []), ...s.scene.popupLayer.texts])];
    },
    check(t, s) {
      const chip = Math.max(1, Math.round(ATTACKS.kick.dmg * HIT.blockDamageMul));
      t.ok(s.memo.steel, "steel flash, no damage flash");
      t.ok(s.memo.texts.includes(`-${chip} ԿԼԱՆԿ!`), "popup shows the chip damage", s.memo.texts.join(" | "));
    },
  },
  {
    id: "ui.pause",
    group: "UI",
    title: "Esc pauses everything and shows the pause screen; Esc resumes",
    frames: 70,
    setup(s) {
      s.memo.enemy = s.spawn({ paletteKey: "thug1", x: 650, hp: 999 });
    },
    input: [{ at: 10, press: ["Escape"] }, { at: 41, press: ["Escape"] }],
    onFrame(s, f) {
      if (f === 12) s.memo.x12 = s.memo.enemy.x;
      if (f === 38) {
        s.memo.x38 = s.memo.enemy.x;
        s.memo.paused = s.scene.paused;
        s.memo.title = s.scene.overlay.visible ? s.scene.overlay.titleBig.text : "";
      }
    },
    check(t, s) {
      t.ok(s.memo.paused, "paused after Esc");
      t.equal(s.memo.title, "ԴԱԴԱՐ", "pause screen shown");
      t.equal(s.memo.x38, s.memo.x12, "nothing moves while paused");
      t.ok(!s.scene.paused && s.memo.enemy.x !== s.memo.x38, "resumed after the second Esc");
    },
  },
  {
    id: "ui.mute",
    group: "UI",
    title: "M toggles sound and the HUD shows it",
    frames: 8,
    setup(s) {
      s.memo.initial = s.scene.hud.hudMuted.visible;
    },
    input: [{ at: 1, press: ["KeyM"] }, { at: 4, press: ["KeyM"] }],
    onFrame(s, f) {
      if (f === 2) s.memo.toggled = s.scene.hud.hudMuted.visible;
    },
    check(t, s) {
      t.equal(s.memo.toggled, !s.memo.initial, "indicator flips after one press");
      t.equal(s.scene.hud.hudMuted.visible, s.memo.initial, "back to the original state after two");
    },
  },
  {
    id: "ui.dialogue-skip",
    group: "UI",
    title: "Holding an advance key skips the whole conversation",
    frames: 70,
    setup(s) {
      s.scene.showDialogue(STORY.intro, () => {
        s.memo.doneAt = s.frame;
        s.scene.game.mode = "playing";
      });
    },
    input: [{ from: 0, to: 69, hold: ["Enter"] }],
    check(t, s) {
      t.ok(s.memo.doneAt !== undefined, "dialogue finished");
      t.atMost(s.memo.doneAt ?? Infinity, 50, "within ~¾ s of holding");
    },
  },
  {
    id: "ui.boss-bar",
    group: "UI",
    title: "A living boss gets the named health bar",
    frames: 3,
    setup: (s) => s.spawn({ boss: true, name: "ԳԱԳՈ", paletteKey: "thug1", hp: 120, scale: 1.18, x: 700 }, { dummy: true }),
    check(t, s) {
      t.ok(s.scene.hud.bossName.visible, "boss bar visible");
      t.equal(s.scene.hud.bossName.text, "ԳԱԳՈ", "boss name");
    },
  },
  {
    id: "ui.controls-hint",
    group: "UI",
    title: "The control hint lists every key the game reads",
    frames: 1,
    check(t, s) {
      const hint = s.scene.hud.hudHint.text;
      for (const key of ["WASD", "J/Z", "K/X", "SPACE", "E ", "L/Shift", "U ", "Esc", "M ", "B "]) t.ok(hint.includes(key), `mentions ${key.trim()}`);
      t.atMost(s.scene.hud.hudHint.width, 944, "hint fits inside 960px canvas");
    },
  },
  {
    id: "ui.foreground",
    group: "UI",
    title: "The foreground strip doesn't hide the fighters",
    frames: 1,
    check(t, s) {
      t.atMost(s.scene.bg.fore.alpha, 0.35, "foreground opacity");
    },
  },

  // ---------- phase A regressions ----------
  {
    id: "block.lid-bullet-wear",
    group: "Blocking",
    title: "Blocking a bullet with a lid spends a use and breaks at zero",
    frames: 20,
    setup(s) {
      s.give("lid", { uses: 1 });
      s.setPlayer({ facing: -1 });
      s.bullet({ x: 200, dir: 1 });
    },
    check(t, s) {
      t.equal(s.events("block").length, 1, "bullet blocked");
      t.equal(s.player.weapon, null, "lid broke after its last use");
    },
  },
  {
    id: "items.shielder-drops-lid",
    group: "Items",
    title: "Defeating a shielder drops their trash-can lid",
    frames: 35,
    setup(s) {
      s.spawn({ archetype: "shielder", hp: 5, x: 335 }, { dummy: true, facing: 1 });
    },
    input: [{ at: 0, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.events("kill").length, 1, "shielder killed");
      const hasLid = s.scene.pickups.some((p) => p.type === "lid") || s.player.weapon?.kind === "lid";
      t.ok(hasLid, "lid dropped onto the street");
    },
  },
  {
    id: "weapon.melee-hook",
    group: "Weapons",
    title: "J-J-J chain with a melee weapon keeps the weapon on the hook finisher",
    frames: 75,
    setup(s) {
      s.give("bottle");
      s.pin(s.dummy(340));
      s.memo.presses = 0;
    },
    input(f, s) {
      const p = s.player;
      if (s.memo.presses < 3 && p.canAct) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      return null;
    },
    check(t, s) {
      const hits = s.hits({ weapon: "bottle" });
      t.equal(hits.map((h) => h.kind).join(","), "punch,punch,hook", "all three hits use the bottle");
      t.equal(s.player.weapon?.uses, WEAPONS.bottle.uses - 3, "three uses spent");
      const bonus = Math.max(0, ATTACKS.hook.dmg - ATTACKS.punch.dmg);
      t.equal(500 - s.enemies[0].hp, WEAPONS.bottle.dmg * 3 + bonus, "hook finisher bonus applied");
    },
  },
  {
    id: "weapon.pistol-cooldown",
    group: "Weapons",
    title: "Firing a pistol respects RECOIL.shoot + RECOIL.playerCooldown",
    frames: RECOIL.shoot + RECOIL.playerCooldown + 2,
    setup(s) {
      s.give("pistol");
      s.memo.beforeReady = 0;
    },
    input: () => ({ press: ["KeyJ"] }),
    onFrame(s, f) {
      if (f === RECOIL.shoot + RECOIL.playerCooldown - 1) {
        s.memo.beforeReady = WEAPONS.pistol.ammo - (s.player.weapon?.ammo ?? 0);
      }
    },
    check(t, s) {
      const total = WEAPONS.pistol.ammo - (s.player.weapon?.ammo ?? 0);
      t.equal(s.memo.beforeReady, 1, "only one shot fired before cooldown finishes");
      t.equal(total, 2, "second shot fires once cooldown finishes");
    },
  },
  {
    id: "combat.player-no-air-juggle",
    group: "Bounds",
    title: "A knocked-down player cannot be juggled while airborne",
    frames: 30,
    setup(s) {
      s.player.applyHit(5, -1, 4, true);
      s.player.invul = 0;
      s.memo.everVulnerable = false;
    },
    onFrame(s) {
      if (s.player.state === "down" && s.player.vulnerable) s.memo.everVulnerable = true;
    },
    check(t, s) {
      t.equal(s.memo.everVulnerable, false, "player stayed safe throughout knockdown arc");
    },
  },
  {
    id: "block.shielder-throw",
    group: "Blocking",
    title: "A shielder facing the player blocks a thrown bottle",
    frames: 30,
    setup(s) {
      s.give("bottle");
      s.spawn({ archetype: "shielder", x: 380 }, { dummy: true, facing: -1 });
    },
    input: [{ at: 0, press: ["KeyE"] }],
    check(t, s) {
      t.equal(s.events("block").length, 1, "thrown bottle blocked");
      t.equal(s.enemies[0].hp, 50 - Math.max(1, Math.round(WEAPONS.bottle.throwDmg * HIT.blockDamageMul)), "chip damage only");
      t.equal(s.scene.game.combo, 0, "no combo from blocked throw");
      t.equal(s.scene.pickups.filter((p) => p.type === "bottle").length, 0, "bottle shattered");
    },
  },

  // ---------- phase C: telegraphs, boss patterns, food bonus, HUD ----------
  {
    id: "ai.telegraph-interrupt",
    group: "AI",
    title: "Hitting a telegraphing rusher cancels their wind-up",
    frames: 20,
    setup(s) {
      const r = s.spawn({ archetype: "rusher", paletteKey: "thug3", x: 335, hp: 80 }, { facing: -1, aiTimer: 999 });
      r.startTelegraph("lunge", TELEGRAPH.rusher);
      s.memo.rusher = r;
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.hits({ attacker: s.player }).length, 1, "punch landed");
      t.equal(s.memo.rusher.telegraphKind, null, "telegraph cancelled");
      t.equal(s.hits({ target: s.player }).length, 0, "player took no damage");
    },
  },
  {
    id: "boss.gago-charge",
    group: "AI",
    title: "Gago telegraphs a shoulder charge and floors Davo",
    frames: 55,
    setup(s) {
      s.spawn({ ...BOSSES[3], x: 430 }, { facing: -1, specialCd: 0, aiTimer: 999 });
      s.memo.sawTelegraph = false;
    },
    onFrame(s) {
      if (s.enemies[0]?.state === "telegraph" && s.enemies[0]?.telegraphKind === "charge") s.memo.sawTelegraph = true;
    },
    check(t, s) {
      t.ok(s.memo.sawTelegraph, "charge telegraph displayed");
      const hit = s.hits({ target: s.player, kind: "charge" })[0];
      t.ok(hit, "Gago charge connected");
      t.equal(hit?.knockdown, true, "charge knocks down");
    },
  },
  {
    id: "boss.mado-bottle",
    group: "AI",
    title: "Mado telegraphs and throws a bottle from afar",
    frames: 65,
    setup(s) {
      s.spawn({ ...BOSSES[6], x: 510 }, { facing: -1, specialCd: 0, aiTimer: 999 });
    },
    check(t, s) {
      const hit = s.hits({ source: "throw", target: s.player })[0];
      t.ok(hit, "Mado's bottle hit the player");
      t.equal(hit?.dmg, BOSS_SPECIAL.madoBottleDmg, "boss bottle damage");
    },
  },
  {
    id: "boss.vacho-burst",
    group: "AI",
    title: "Sev Vacho fires a multi-shot Makarov burst",
    frames: 75,
    setup(s) {
      s.god();
      s.spawn({ ...BOSSES[9], x: 540 }, { facing: -1, specialCd: 0, aiTimer: 999 });
      s.memo.bullets = new Set();
    },
    onFrame(s) {
      for (const b of s.scene.bullets) s.memo.bullets.add(b);
    },
    check(t, s) {
      t.atLeast(s.memo.bullets.size, BOSS_SPECIAL.burstShots, "at least burstShots bullets fired");
    },
  },
  {
    id: "item.food-full-hp",
    group: "Items",
    title: "Shawarma at full HP awards bonus score instead of being wasted",
    frames: 5,
    setup(s) {
      s.pickup("shawarma", 305);
    },
    check(t, s) {
      t.equal(s.scene.game.score, PICKUP_EFFECTS.shawarmaFullBonus, "bonus score awarded");
      t.equal(s.scene.pickups.length, 0, "pickup consumed");
    },
  },
  {
    id: "ui.music-mute",
    group: "UI",
    title: "B toggles music mute independently of master sound mute",
    frames: 8,
    setup(s) {
      s.memo.music0 = s.scene.hud.hudMusicMuted.visible;
      s.memo.sound0 = s.scene.hud.hudMuted.visible;
    },
    input: [{ at: 1, press: ["KeyB"] }, { at: 4, press: ["KeyB"] }],
    onFrame(s, f) {
      if (f === 2) {
        s.memo.musicToggled = s.scene.hud.hudMusicMuted.visible;
        s.memo.soundAfter = s.scene.hud.hudMuted.visible;
      }
    },
    check(t, s) {
      t.equal(s.memo.musicToggled, !s.memo.music0, "music indicator flips on B");
      t.equal(s.memo.soundAfter, s.memo.sound0, "master sound indicator unchanged");
      t.equal(s.scene.hud.hudMusicMuted.visible, s.memo.music0, "restored after second B");
    },
  },
  {
    id: "ui.edge-indicators",
    group: "UI",
    title: "Off-screen living enemies show a directional edge indicator on the HUD",
    frames: 3,
    setup(s) {
      s.dummy(975);
    },
    check(t, s) {
      t.ok(s.scene.hud.edgeRight.visible, "right edge indicator shown");
      t.equal(s.scene.hud.edgeRight.text, "1 ▶", "shows count and direction");
    },
  },
  {
    id: "camera.zone-go",
    group: "Flow",
    title: "Zone lock bounds Davo until GO -> unlocks, ratchets camera monotonically, and triggers the next wave",
    frames: 240,
    setup(s) {
      s.scene.lockZone(ZONES[0], { placePlayer: false });
      s.setPlayer({ x: ZONES[0].maxX - 40 });
      s.scene.game.camX = ZONES[0].maxX - 960;
      s.memo.prevMinX = s.scene.game.zoneMinX;
      s.memo.monotonic = true;
      s.memo.sawGo = false;
      s.memo.lockedMaxX = 0;
    },
    input: [{ from: 0, to: 239, hold: ["KeyD"] }],
    onFrame(s, f) {
      const g = s.scene.game;
      if (f < 20) s.memo.lockedMaxX = Math.max(s.memo.lockedMaxX, s.player.x);
      if (f === 20) s.scene.startZoneAdvance(ZONES[1], 4);
      if (s.scene.hud.hudGo.visible) s.memo.sawGo = true;
      if (g.zoneMinX < s.memo.prevMinX) s.memo.monotonic = false;
      s.memo.prevMinX = g.zoneMinX;
    },
    check(t, s) {
      t.atMost(s.memo.lockedMaxX, ZONES[0].maxX - 30, "player stayed inside locked Zone 1");
      t.ok(s.memo.sawGo, "GO -> HUD indicator displayed during zone advance");
      t.ok(s.memo.monotonic, "zoneMinX ratcheted monotonically without snapping back");
      t.equal(s.scene.game.advancingZone, false, "advancingZone cleared on arrival");
      t.equal(s.scene.game.zoneMinX, ZONES[1].minX, "locked to Zone 2 minX");
      t.equal(s.scene.game.zoneMaxX, ZONES[1].maxX, "locked to Zone 2 maxX");
      t.equal(s.scene.game.wave, 4, "triggered wave 4 on reaching Zone 2");
    },
  },
  // ---------- phase 3: Combat 2.0 ----------
  {
    id: "combat.punch-cancel",
    group: "Melee",
    title: "Pressing J right after hitstop cancels recovery directly into punch -> punch -> hook",
    frames: 55,
    setup(s) {
      s.pin(s.dummy(335));
      s.memo.presses = 0;
    },
    input(f, s) {
      const p = s.player;
      if (s.memo.presses === 0 && p.canAct) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      if (s.memo.presses < 3 && p.state === "attack" && p.hitDone && p.attackTimer >= ATTACKS.punch.cancelFrom) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      return null;
    },
    check(t, s) {
      t.equal(s.hits().map((h) => h.kind).join(","), "punch,punch,hook", "cancel chain landed punch,punch,hook");
      t.equal(500 - s.enemies[0].hp, ATTACKS.punch.dmg * 2 + ATTACKS.hook.dmg, "full combo damage");
    },
  },
  {
    id: "combat.sprint-blitz",
    group: "Melee",
    title: "Double-tap right sprints and run + J launches a knockdown blitz tackle",
    frames: 45,
    setup(s) {
      s.dummy(430);
      s.memo.sawRun = false;
    },
    input: [
      { at: 0, press: ["KeyD"] },
      { from: 0, to: 1, hold: ["KeyD"] },
      { at: 4, press: ["KeyD"] },
      { from: 4, to: 14, hold: ["KeyD"] },
      { at: 15, press: ["KeyJ"] },
    ],
    onFrame(s) {
      if (s.player.state === "run") s.memo.sawRun = true;
    },
    check(t, s) {
      t.ok(s.memo.sawRun, "entered run state on double-tap");
      const hit = s.hits({ kind: "blitz" })[0];
      t.ok(hit, "blitz connected");
      t.equal(hit?.knockdown, true, "blitz knocks down");
    },
  },
  {
    id: "combat.grab-knee",
    group: "Melee",
    title: "Unarmed walk-in auto-clinches; 3 knees hold twice and floor on the 3rd",
    frames: 75,
    setup(s) {
      s.dummy(330);
      s.memo.sawGrab = false;
    },
    input(f, s) {
      const p = s.player;
      if (p.state === "grab") {
        return p.grabKneeTimer <= 0 ? { press: ["KeyJ"] } : null;
      }
      return !s.memo.sawGrab ? { hold: ["KeyD"] } : null;
    },
    onFrame(s) {
      if (s.player.state === "grab") s.memo.sawGrab = true;
    },
    check(t, s) {
      t.ok(s.memo.sawGrab, "auto-clinch engaged");
      const knees = s.hits({ source: "grab", kind: "knee" });
      t.equal(knees.length, GRAB.maxKnees, "landed maxKnees strikes");
      t.equal(knees[knees.length - 1]?.knockdown, true, "final knee knocked down");
      t.equal(s.player.grabTarget, null, "released cleanly");
    },
  },
  {
    id: "combat.grab-throw-bowling",
    group: "Melee",
    title: "Shoulder throw out of a clinch bowls through a second enemy behind them",
    frames: 65,
    setup(s) {
      s.memo.victim = s.dummy(330);
      s.memo.bystander = s.dummy(410);
      s.memo.thrown = false;
    },
    input(f, s) {
      const p = s.player;
      if (p.state === "grab" && !s.memo.thrown) {
        s.memo.thrown = true;
        return { hold: ["KeyD"], press: ["KeyK"] };
      }
      return !s.memo.thrown ? { hold: ["KeyD"] } : null;
    },
    check(t, s) {
      t.ok(s.memo.thrown, "threw grabbed enemy");
      t.equal(s.hits({ source: "grab", kind: "throw" }).length, 1, "victim took throw damage");
      const bowl = s.hits({ source: "bowling" })[0];
      t.ok(bowl, "bowling hit connected on bystander");
      t.equal(bowl?.target, s.memo.bystander, "hit bystander");
      t.equal(bowl?.dmg, GRAB.bowlingDmg, "bowling damage");
    },
  },
  {
    id: "bounds.car-collision",
    group: "Bounds",
    title: "Player cannot walk through a parked Lada from the bumper or the street side",
    frames: 70,
    setup(s) {
      s.memo.lada = s.scene.getObstacles().find((o) => o.id === "lada_1");
      s.scene.game.camX = s.memo.lada.left - 240;
      s.setPlayer({ x: s.memo.lada.left - 35, y: 398 });
    },
    input(f) {
      return f < 35 ? { hold: ["KeyD"] } : { hold: ["KeyW"] };
    },
    onFrame(s, f) {
      const p = s.player;
      const l = s.memo.lada;
      if (f === 34) {
        s.memo.bumperX = p.x;
        // Now test walking straight up from the street into the Lada's doors
        p.x = (l.left + l.right) / 2;
        p.y = l.bottom + 30;
      }
    },
    check(t, s) {
      const l = s.memo.lada;
      const hb = s.player.hurtbox;
      t.atMost(s.memo.bumperX, l.left - hb.rx + 1, "stopped at front bumper");
      t.atLeast(s.player.y, l.bottom + hb.ry - 1, "stopped cleanly in front of tires");
    },
  },
  {
    id: "bounds.car-ai-detour",
    group: "Bounds",
    title: "Enemy AI walks around a parked Lada instead of getting stuck on the bumper",
    frames: 180,
    setup(s) {
      const l = s.scene.getObstacles().find((o) => o.id === "lada_1");
      s.memo.lada = l;
      s.scene.game.camX = l.left - 240;
      s.setPlayer({ x: l.left - 55, y: 398 });
      s.memo.enemy = s.spawn({ paletteKey: "thug1", x: l.right + 45, y: 398, speed: 2.0 });
    },
    check(t, s) {
      const l = s.memo.lada;
      t.atMost(s.memo.enemy.x, l.left + 10, "enemy navigated around Lada to player side");
    },
  },
  {
    id: "ai.crowd-flank",
    group: "AI",
    title: "Four melee enemies cap active attackers to 2 and split left/right flanks",
    frames: 5,
    setup(s) {
      s.setPlayer({ x: 480, y: 460 });
      s.memo.crowd = [
        s.spawn({ paletteKey: "thug1", x: 530, y: 460 }),
        s.spawn({ paletteKey: "thug2", x: 560, y: 460 }),
        s.spawn({ paletteKey: "thug3", x: 590, y: 460 }),
        s.spawn({ paletteKey: "thug1", x: 620, y: 460 }),
      ];
    },
    check(t, s) {
      const active = s.memo.crowd.filter((e) => e.aiSlot === 1);
      const holding = s.memo.crowd.filter((e) => e.aiSlot === 0);
      t.equal(active.length, 2, "two active melee slots");
      t.equal(holding.length, 2, "two waiting orbiters");
      t.ok(active[0].aiSide !== active[1].aiSide, "active slots flank both sides");
    },
  },
  {
    id: "fx.crate-and-ko-slowmo",
    group: "UI",
    title: "Crates react with shake/flash on hit and final-enemy KO triggers KO slow-mo",
    frames: 30,
    setup(s) {
      s.memo.crate = s.crate(345, 460);
      s.memo.enemy = s.spawn({ paletteKey: "thug1", hp: 5, x: 345, y: 460 }, { dummy: true });
    },
    input: [{ at: 0, press: ["KeyJ"] }],
    onFrame(s) {
      if (s.memo.crate.shake > 0) s.memo.crateShook = true;
      if (s.scene.game.koSlowMo > 0) s.memo.sawSlowMo = true;
    },
    check(t, s) {
      t.ok(s.memo.crateShook, "crate visibly shook on first hit");
      t.equal(s.memo.crate.hp, 1, "crate damaged to cracked state");
      t.ok(s.memo.sawSlowMo, "final enemy KO triggered KO slow-mo");
    },
  },
  {
    id: "ui.difficulty-and-rank",
    group: "UI",
    title: "Hard difficulty scales wave enemy HP/power and Victory renders S/A/B/C rank with stats",
    frames: 5,
    setup(s) {
      s.scene.game.difficulty = "hard";
      s.scene.game.wave = 9;
      s.scene.game.score = 7200;
      s.scene.game.stats = { kos: 42, maxCombo: 15, damageTaken: 85, damageDealt: 1800, elapsedFrames: 12000 };
      const scaled = s.scene.createEnemy({ paletteKey: "thug1", hp: 40, power: 1.0, aiCool: 60 }, 520, 460);
      s.memo.scaledHp = scaled.hp;
      s.memo.scaledPower = scaled.power;
      s.scene.showVictory();
    },
    check(t, s) {
      t.equal(s.memo.scaledHp, 50, "hard difficulty scales wave enemy HP by 1.25x");
      t.atLeast(s.memo.scaledPower, 1.29, "hard difficulty scales wave enemy power by 1.3x");
      t.equal(s.scene.lastRunMeta?.grade?.rank, "S", "clean wave 9 hard victory awards S rank");
      t.equal(s.scene.overlay.navButtons.length, 3, "Victory overlay registers 3 navigable buttons");
    },
  },
  {
    id: "ui.pause-gamepad-nav",
    group: "UI",
    title: "D-pad/Arrows move focus across Pause buttons and A/Space activates the focused button",
    frames: 10,
    input: [
      { at: 1, press: ["Escape"] },
      { at: 3, press: ["ArrowRight"] },
      { at: 5, press: ["ArrowLeft"] },
      { at: 7, press: ["Space"] },
    ],
    onFrame(s, f) {
      if (f === 4) s.memo.movedFocus = s.scene.overlay.focusIndex;
      if (f === 6) s.memo.backFocus = s.scene.overlay.focusIndex;
    },
    check(t, s) {
      t.equal(s.memo.movedFocus, 1, "ArrowRight moved pause focus to Restart");
      t.equal(s.memo.backFocus, 0, "ArrowLeft returned pause focus to Continue");
      t.equal(s.scene.paused, false, "Space/Gamepad A activated Continue and resumed");
    },
  },
  {
    id: "combat.style-and-finishers",
    group: "Melee",
    title: "Combo finishers score SCORE.finisher and ×5 combo fires Tier 1 style title & bonus",
    frames: 65,
    setup(s) {
      s.pin(s.dummy(332));
      s.pin(s.dummy(344));
      s.memo.presses = 0;
    },
    input(f, s) {
      const p = s.player;
      if (s.memo.presses === 0 && p.canAct) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      if (s.memo.presses < 3 && p.state === "attack" && p.hitDone && p.attackTimer >= ATTACKS.punch.cancelFrom) {
        s.memo.presses++;
        return { press: ["KeyJ"] };
      }
      return null;
    },
    check(t, s) {
      t.atLeast(s.scene.game.combo, STYLE.tier1, "reached Tier 1 combo count");
      t.equal(s.scene.game.styleTier, 1, "styleTier escalated to 1");
      t.equal(s.events("style").length, 1, "style event emitted once");
      t.atLeast(s.scene.game.stats.finishers, 2, "hook finisher tracked on both targets");
      t.equal(s.scene.game.score, SCORE.punch * 4 + SCORE.finisher * 2 + STYLE.bonus1, "finisher + style bonus awarded");
      t.ok(s.scene.hud.hudCombo.visible && s.scene.hud.hudCombo.text.includes("×6"), "HUD renders style title");
    },
  },
  {
    id: "block.lid-parry-ricochet",
    group: "Blocking",
    title: "Timed lid swing parries an incoming bullet back into the shooter with 0 damage & 0 wear",
    frames: 35,
    setup(s) {
      s.give("lid", { uses: 3 });
      s.setPlayer({ facing: -1 });
      s.memo.shooter = s.dummy(190, { facing: 1 });
      s.bullet({ x: 255, dir: 1 });
    },
    input: [{ at: 2, press: ["KeyJ"] }],
    check(t, s) {
      t.equal(s.events("parry").length, 1, "bullet parried");
      t.equal(s.player.hp, s.player.maxHp, "0 damage taken");
      t.equal(s.player.weapon?.uses, 3, "0 lid durability lost");
      t.equal(s.memo.shooter.hp, 500 - Math.round(9 * PARRY.ricochetDmgMul), "ricocheted bullet hit the shooter");
    },
  },
  {
    id: "block.lid-parry-melee",
    group: "Blocking",
    title: "Active lid parry staggers a melee attacker wide open with 0 damage & 0 lid wear",
    frames: 25,
    setup(s) {
      s.give("lid", { uses: 3 });
      s.setPlayer({ facing: 1 });
      s.memo.attacker = s.spawn({ paletteKey: "thug1", x: 334, hp: 100 }, { dummy: true, facing: -1 });
      Object.assign(s.memo.attacker, { state: "attack", attackKind: "punch", attackTimer: 1, hitDone: false });
    },
    input: [{ at: 2, press: ["KeyJ"] }],
    onFrame(s) {
      if (s.memo.attacker.hurtTimer >= PARRY.staggerFrames - 2) s.memo.staggered = true;
    },
    check(t, s) {
      t.equal(s.events("parry").length, 1, "melee attack parried");
      t.equal(s.player.hp, s.player.maxHp, "0 damage taken");
      t.equal(s.player.weapon?.uses, 3, "0 lid wear");
      t.ok(s.memo.staggered, "attacker entered extended stagger");
    },
  },
  {
    id: "env.kickable-bin-bowling",
    group: "Items",
    title: "Kicking a Kond street trash bin bowls over enemies down the lane and breaks on 2nd kick",
    frames: 110,
    setup(s) {
      s.memo.bin = s.bin(336, 460);
      s.memo.e1 = s.dummy(395, { y: 460 });
      s.memo.e2 = s.dummy(435, { y: 460 });
    },
    input: [{ at: 0, press: ["KeyK"] }],
    check(t, s) {
      t.equal(s.events("bin").filter((e) => e.action === "kick").length, 1, "bin kicked");
      const binHits = s.hits({ source: "bin" });
      t.equal(binHits.length, 2, "rolling bin bowled both enemies");
      t.equal(s.memo.e1.hp, 500 - BIN.dmg, "first enemy took bin damage");
      t.equal(s.memo.e2.hp, 500 - BIN.dmg, "second enemy took bin damage");
      t.equal(s.memo.bin.hp, BIN.hp - 1, "bin survived first kick with dented HP");
    },
  },
  {
    id: "env.bin-zone-stay",
    group: "Flow",
    title: "Street trash bins stay anchored in their own zones instead of sliding with GO -> advance",
    frames: 220,
    setup(s) {
      s.scene.lockZone(ZONES[0], { placePlayer: false });
      s.setPlayer({ x: ZONES[0].maxX - 40 });
      s.scene.game.camX = ZONES[0].maxX - 960;
      s.memo.b1 = s.scene.bins.find((b) => b.id === "bin_1");
      s.memo.b2 = s.scene.bins.find((b) => b.id === "bin_2");
      s.memo.b3 = s.scene.bins.find((b) => b.id === "bin_3");
      s.memo.x1 = s.memo.b1?.x;
      s.memo.x2 = s.memo.b2?.x;
      s.memo.x3 = s.memo.b3?.x;
    },
    input: [{ from: 0, to: 219, hold: ["KeyD"] }],
    onFrame(s, f) {
      if (f === 10) s.scene.startZoneAdvance(ZONES[1], 4);
    },
    check(t, s) {
      t.equal(s.scene.game.zoneMinX, ZONES[1].minX, "reached Zone 2");
      t.equal(s.memo.b1?.x, s.memo.x1, "bin_1 stayed anchored back in Zone 1");
      t.equal(s.memo.b2?.x, s.memo.x2, "bin_2 stayed anchored in Zone 2");
      t.equal(s.memo.b3?.x, s.memo.x3, "bin_3 stayed anchored in Zone 3");
    },
  },
  {
    id: "ui.hud2-buffs-combo-portrait",
    group: "UI",
    title: "HUD 2.0 renders active buff timer pills, combo decay bar, reactive portrait hurt FX, and wounded enemy HP bars",
    frames: 16,
    setup(s) {
      s.memo.enemy = s.dummy(345, { hp: 100 });
      s.scene.game.buffs.speed = 300;
      s.scene.game.buffs.rage = 240;
      s.scene.game.combo = 5;
      s.scene.game.comboTimer = 90;
    },
    onFrame(s, f) {
      if (f === 3) {
        s.memo.enemy.applyHit(40, 1, 6, true);
        s.player.applyHit(15, -1, 4, false);
      }
      if (f === 5) {
        s.memo.portraitHurt = s.scene.hud.portraitHurt;
        s.memo.enemyBarVisible = s.scene.enemyViews.get(s.memo.enemy)?.hpBar?.visible ?? false;
        s.memo.speedVis = s.scene.hud.speedPill.root.visible;
        s.memo.rageVis = s.scene.hud.ragePill.root.visible;
        s.memo.rageX = s.scene.hud.ragePill.root.x;
        s.memo.speedX = s.scene.hud.speedPill.root.x;
        s.memo.comboBarVis = s.scene.hud.comboBar.visible;
      }
    },
    check(t, s) {
      t.ok(s.memo.portraitHurt > 0, "Davo portrait triggered hurt reaction");
      t.ok(s.memo.enemyBarVisible, "wounded knocked-down enemy keeps HP bar visible");
      t.ok(s.memo.speedVis && s.memo.rageVis, "both Tan and Cognac buff pills rendered");
      t.atLeast(s.memo.rageX, s.memo.speedX + 100, "buff pills laid out without overlap");
      t.ok(s.memo.comboBarVis, "combo decay bar visible under active combo");
    },
  },
  {
    id: "fx.night-lightmap",
    group: "UI",
    title: "Chapter 2 deep night builds a multiplicative lightmap that dims shadows and illuminates pools under lamps",
    frames: 6,
    setup(s) {
      s.scene.setChapterMood(2);
    },
    check(t, s) {
      const bg = s.scene.bg;
      t.equal(bg.chapter, 2, "BackgroundView switched to Chapter 2 Night");
      t.equal(bg.lightmap.blendMode, "multiply", "lightmap uses multiply blend mode");
      t.ok(bg.starLayer.alpha > 0.5, "night sky stars enabled in Chapter 2");
      t.atLeast(bg.lampGlows.length, 10, "all calibrated streetlamp glows mounted");
      const ctx = bg.lightmapCtx;
      if (ctx) {
        // Sample pixel directly under lamp_2 (x=852, y=440) vs dark alley midpoint (x=575, y=440)
        const lit = ctx.getImageData(Math.round(852 / 4), Math.round(440 / 4), 1, 1).data;
        const dim = ctx.getImageData(Math.round(575 / 4), Math.round(440 / 4), 1, 1).data;
        t.atLeast(lit[0], 210, "under-lamp red channel restores near-normal brightness");
        t.atMost(dim[0], 95, "between-lamps shadow stays genuinely dim at night");
      }
    },
  },
  {
    id: "ui.kond-corner-perk-draft",
    group: "UI",
    title: "Kond Corner drafts 3 perks, grants 1 free pick, and lets 3 coins buy a 2nd perk cleanly",
    frames: 48,
    setup(s) {
      s.scene.game.coins = 3;
      s.memo.done = false;
      s.scene.openPerkDraft(() => {
        s.memo.done = true;
        s.scene.game.mode = "playing";
      });
    },
    input: [
      { at: 2, press: ["Digit1"] }, // too early: the draft ignores choices for its first half second
      { at: 34, press: ["Digit1"] },
      { at: 38, press: ["Digit1"] },
    ],
    onFrame(s, f) {
      if (f === 4) s.memo.earlyCount = s.scene.game.perks.length;
      if (f === 36) {
        s.memo.afterFreeMode = s.scene.game.mode;
        s.memo.afterFreeCount = s.scene.game.perks.length;
      }
    },
    check(t, s) {
      t.equal(s.memo.earlyCount, 0, "a press carried over from the fight picks nothing");
      t.equal(s.memo.afterFreeMode, "perk", "stayed open for optional coin-bought 2nd perk");
      t.equal(s.memo.afterFreeCount, 1, "first perk granted free");
      t.equal(s.scene.game.perks.length, 2, "second perk bought with 3 coins");
      t.equal(s.scene.game.coins, 0, "spent 3 coins");
      t.equal(s.memo.done, true, "onDone callback resumed gameplay");
      t.equal(s.scene.overlay.visible, false, "perk overlay hidden after completion");
      t.ok(s.scene.hud.hudPerks.visible, "HUD displays active perk badges");
    },
  },
  {
    id: "boss.phase2-mado-vacho",
    group: "Bosses",
    title: "Enraged Mado throws twin fanned bottles and enraged Sev Vacho projects laser aim beam & corner-escapes",
    frames: 36,
    setup(s) {
      s.setPlayer({ x: 320, y: 460 });
      s.memo.mado = s.spawn({ boss: true, bossId: "mado", paletteKey: "thug3", x: 560, y: 460, hp: 180 }, { facing: -1 });
      s.memo.mado.hp = 60;
      s.memo.mado.enraged = true;
      s.memo.mado.startTelegraph("toss", 3);

      s.memo.vacho = s.spawn({ boss: true, bossId: "vacho", paletteKey: "boss", weapon: "pistol", x: 520, y: 495, hp: 280 }, { facing: -1 });
      s.memo.vacho.hp = 100;
      s.memo.vacho.enraged = true;
      s.memo.vacho.startTelegraph("burst", 14);
    },
    onFrame(s, f) {
      if (f === 5) {
        s.memo.beamVisible = s.scene.enemyViews.get(s.memo.vacho)?.aimBeam?.visible ?? false;
        s.memo.fanThrows = s.scene.throws.length;
      }
    },
    check(t, s) {
      t.equal(s.memo.fanThrows, 2, "enraged Mado launched twin fanned bottles");
      t.ok(s.memo.beamVisible, "Sev Vacho burst telegraph renders laser sightline");
    },
  },
  {
    id: "coop.two-player-brawl-and-revive",
    group: "Flow",
    title: "2P Co-op spawns red-tracksuit P2, enforces zero friendly fire, fights via P2 channel, and revives teammate",
    frames: 115,
    setup(s) {
      const p2 = s.scene.enableCoop();
      p2.x = 340;
      p2.y = 460;
      p2.facing = 1;
      s.setPlayer({ x: 300, y: 460 });
      s.memo.p2 = p2;
      s.memo.dummy = s.dummy(378, { y: 460, hp: 200 });
    },
    onFrame(s, f) {
      if (f === 2) {
        // Trigger P1 punch right toward P2 AND P2 punch right toward enemy simultaneously
        s.scene.app.input.justPressed.add("KeyJ");
        s.scene.app.input.keys.add("KeyJ");
        s.scene.app.input.p2.justPressed.add("KeyJ");
        s.scene.app.input.p2.keys.add("KeyJ");
      } else if (f === 3) {
        s.scene.app.input.keys.delete("KeyJ");
        s.scene.app.input.p2.keys.delete("KeyJ");
      } else if (f === 16) {
        s.memo.p2Palette = s.scene.player2View?.paletteKey ?? null;
        s.memo.p2HpAfterP1Punch = s.memo.p2.hp;
        s.memo.p1HpAfterFight = s.scene.playerModel.hp;
        s.memo.p2HitDmg = 200 - s.memo.dummy.hp;
        s.memo.p2HudVisible = s.scene.hud.p2Group.visible;
        // Knock out P2 and verify P1 standing nearby revives P2 after ~90 frames
        s.memo.p2.kill();
      } else if (f === 22) {
        s.memo.p2Downed = s.memo.p2.coopDown;
        s.memo.reviveUiVisible = s.scene.player2View?.reviveGroup?.visible ?? false;
      }
    },
    check(t, s) {
      t.equal(s.memo.p2Palette, "player2", "P2 renders with dedicated red-tracksuit sprite atlas");
      t.equal(s.memo.p2HpAfterP1Punch, s.memo.p2.maxHp, "P1 punch directly into P2 deals zero friendly-fire damage");
      t.equal(s.memo.p1HpAfterFight, s.scene.playerModel.maxHp, "P1 takes zero friendly-fire damage");
      t.ok(s.memo.p2HitDmg > 0, "P2 punched enemy via isolated P2 channel");
      t.ok(s.memo.p2HudVisible, "P2 bottom-left HUD card rendered in co-op");
      t.equal(s.memo.p2Downed, true, "fallen P2 entered coopDown state instead of instant Game Over");
      t.ok(s.memo.reviveUiVisible, "overhead revive progress badge shown on downed P2");
      t.equal(s.memo.p2.coopDown, false, "P1 proximity revived downed P2");
      t.equal(s.memo.p2.alive, true, "revived P2 is back in action");
      t.ok(s.memo.p2.hp > 0, "revived P2 restored partial HP");
    },
  },
  {
    id: "combat.hitstop-input-buffer",
    group: "Combat",
    title: "Pressing Kick during hitstop buffers the input and executes on the very first frame hitstop ends",
    frames: 12,
    input: [{ at: 1, press: ["KeyK"] }],
    setup(s) {
      s.setPlayer({ x: 300, y: 460 });
      s.scene.hitstop = 3;
      s.memo.kickedDuringHitstop = false;
      s.memo.kickedAfterHitstop = false;
    },
    onFrame(s, f) {
      if (f === 2) s.memo.kickedDuringHitstop = s.player.state === "attack";
      if (f === 5) s.memo.kickedAfterHitstop = s.player.state === "attack" && s.player.attackKind === "kick";
    },
    check(t, s) {
      t.equal(s.memo.kickedDuringHitstop, false, "Kick waits while hitstop is active");
      t.ok(s.memo.kickedAfterHitstop, "buffered Kick during hitstop executed immediately once hitstop ended");
    },
  },
  {
    id: "env.mangal-sizzle-and-boss-bark",
    group: "Bosses",
    title: "Slamming an enemy into Chapter 2 Mangal sears them & boss Phase 2 triggers non-blocking portrait bark",
    frames: 14,
    setup(s) {
      s.scene.setChapterMood(2);
      s.scene.game.camX = 1600;
      s.setPlayer({ x: 1680, y: 404 });
      s.memo.victim = s.dummy(1715, { y: 404, hp: 100 });
      s.memo.victim.kbX = 6;
      s.memo.boss = s.spawn({ boss: true, bossId: "mado", paletteKey: "thug3", x: 1920, y: 460, hp: 180 }, { facing: -1 });
      s.memo.boss.hp = 60;
    },
    onFrame(s, f) {
      if (f === 4) {
        s.memo.barkVis = s.scene.hud.barkGroup.visible;
        s.memo.grillFlare = s.scene.bg.grillFlareTimer;
      }
    },
    check(t, s) {
      t.equal(s.events("mangal").length, 1, "mangal slam event emitted");
      t.ok(s.memo.victim.hp < 100, "enemy took mangal sear damage");
      t.ok(s.memo.grillFlare > 0, "Shawarma/Mangal grill flared bright orange");
      t.equal(s.memo.boss.enraged, true, "boss entered Phase 2 enrage");
      t.ok(s.memo.barkVis, "non-blocking boss Phase 2 portrait bark appeared in HUD");
    },
  },
  {
    id: "ui.hero-select-and-training",
    group: "Flow",
    title: "Kond Training Yard spawns self-healing dummy, practice gunner, weapon rack, and applies Vardan hero stats",
    frames: 16,
    setup(s) {
      s.scene.training = true;
      s.scene.heroId = "vardan";
      s.scene.spawnPlayer();
      s.scene.startTrainingYard();
      s.memo.dummy = s.scene.trainingDummy;
      s.memo.rackCount = s.scene.pickups.length;
    },
    onFrame(s, f) {
      if (f === 4 && s.memo.dummy) {
        s.memo.dummy.hp = 40;
      }
      if (f === 8) {
        s.memo.hudText = s.scene.hud.hudObjective.text;
      }
    },
    check(t, s) {
      t.equal(s.player.maxHp, 125, "Vardan spawned with 125 max HP");
      t.atLeast(s.memo.rackCount, 4, "weapon rack spawned at least 4 weapons");
      t.ok(s.memo.dummy && s.memo.dummy.hp > 40, "training dummy self-healed after taking damage");
      t.ok(s.scene.trainingGunner && s.scene.trainingGunner.alive, "practice gunner active for parry drills");
      t.ok((s.memo.hudText ?? "").length > 0, "training yard HUD hint displayed");
    },
  },
  {
    id: "env.hydrant-water-jet-and-rain",
    group: "Flow",
    title: "Punching a curb fire hydrant erupts a cyan water jet blasting enemies in Chapter 2 Night Rain",
    frames: 36,
    setup(s) {
      s.scene.setChapterMood(2);
      const hyd = s.scene.hydrants.find((h) => h.id === "hydrant_2") ?? s.scene.hydrants[0];
      s.memo.hyd = hyd;
      s.scene.game.camX = Math.max(0, hyd.x - 420);
      s.setPlayer({ x: hyd.x - 36, y: 400, facing: 1 });
      s.memo.victim = s.dummy(hyd.x + 34, { y: 408, hp: 100 });
    },
    input: [{ at: 2, press: ["KeyJ"] }],
    onFrame(s, f) {
      if (f === 18) {
        const node = s.scene.bg.hydrantNodes.get(s.memo.hyd.id);
        s.memo.geyserVisible = Boolean(node?.geyser?.visible);
        s.memo.rainVisible = Boolean(s.scene.bg.rainLayer?.visible);
        s.memo.rainAlpha = s.scene.bg.rainAlpha;
      }
    },
    check(t, s) {
      t.equal(s.memo.hyd.burst, true, "curb fire hydrant popped open");
      t.ok(s.memo.geyserVisible, "cyan water geyser graphic rendered");
      t.ok(s.memo.victim.hp < 100, "pressurized water jet damaged nearby enemy");
      t.ok(s.memo.rainVisible && s.memo.rainAlpha > 0.2, "Yerevan Night rain layer faded in");
    },
  },
  {
    id: "ui.trophy-toast-and-volume",
    group: "UI",
    title: "Gold Trophy toast queues & animates cleanly in HUD without blocking combat",
    frames: 26,
    setup(s) {
      s.scene.hud.showTrophy("01", "Steel Lid", "Land a Perfect Lid Parry", 50);
      s.scene.hud.showTrophy("02", "Fire of Kond", "Reach a ×15 hit combo", 50);
    },
    onFrame(s, f) {
      if (f === 14) {
        s.memo.vis = s.scene.hud.trophyGroup.visible;
        s.memo.alpha = s.scene.hud.trophyGroup.alpha;
        s.memo.title = s.scene.hud.trophyTitle.text;
        s.memo.queued = s.scene.hud.trophyQueue.length;
      }
    },
    check(t, s) {
      t.ok(s.memo.vis, "trophy toast visible in HUD");
      t.ok(s.memo.alpha > 0.8, "trophy toast faded cleanly in");
      t.equal(s.memo.title, "Steel Lid", "active trophy title rendered");
      t.equal(s.memo.queued, 1, "second simultaneous trophy queued cleanly in FIFO");
    },
  },
  {
    id: "combat.stomp-otg",
    group: "Combat",
    title: "Ground Stomp (OTG Kick) strikes downed enemy once per knockdown",
    frames: 30,
    input: [{ at: 4, press: ["KeyK"] }, { at: 24, press: ["KeyK"] }],
    setup(s) {
      s.setPlayer({ x: 300, y: 470, facing: 1 });
      const e = s.scene.spawnCustomEnemy({ paletteKey: "thug1", hp: 60 }, 326, 470);
      e.state = "down";
      e.z = 0;
      e.downTimer = 8;
      s.memo.e = e;
    },
    check(t, s) {
      t.ok(s.memo.e.hp < 60, "downed enemy damaged by OTG stomp");
      t.ok(s.memo.e.otgHit, "otgHit locks out infinite OTG loop");
      t.equal(s.events("hit").filter((ev) => ev.source === "stomp").length, 1, "strictly 1 stomp per knockdown");
    },
  },
  {
    id: "combat.brick-guardbreak",
    group: "Combat",
    title: "Thrown Tuff Brick shatters Shielder frontal guard and knocks down",
    frames: 35,
    input: [{ at: 2, press: ["KeyE"] }],
    setup(s) {
      s.setPlayer({ x: 280, y: 470, facing: 1 });
      s.player.setWeapon({ kind: "brick", def: WEAPONS.brick, uses: 1 });
      const sh = s.scene.spawnCustomEnemy({ archetype: "shielder", paletteKey: "shielder", hp: 80 }, 375, 470);
      sh.facing = -1;
      s.memo.sh = sh;
    },
    check(t, s) {
      t.equal(s.memo.sh.hp, 80 - WEAPONS.brick.throwDmg, "brick deals full throw damage through shield");
      t.ok(s.events("hit").some((ev) => ev.guardBreak === true), "emits guardBreak event");
    },
  },
  {
    id: "combat.bat-homerun",
    group: "Combat",
    title: "Wooden Bat 3rd-hit hook launches enemy across the street into crowd",
    frames: 40,
    setup(s) {
      s.setPlayer({ x: 300, y: 470, facing: 1 });
      s.player.setWeapon({ kind: "stick", def: WEAPONS.stick, uses: 5 });
      const e1 = s.scene.spawnCustomEnemy({ paletteKey: "thug1", hp: 90 }, 346, 470);
      const e2 = s.scene.spawnCustomEnemy({ paletteKey: "thug2", hp: 90 }, 435, 470);
      s.memo.e1 = e1;
      s.memo.e2 = e2;
      s.player.beginAttack("hook");
    },
    check(t, s) {
      t.ok(s.events("hit").some((ev) => ev.homerun === true), "hook with stick emits homerun");
      t.ok(s.memo.e2.hp < 90, "bystander behind victim struck by bowling flight");
    },
  },
  {
    id: "modes.night-cascade",
    group: "Modes",
    title: "Yerevan Courtyard arena locks to illuminated pink-tuff yard with Pulpulak, Besedka, coffee & brick",
    frames: 24,
    setup(s) {
      s.scene.cascade = true;
      s.scene.mutators = ["rain"];
      s.scene.bg.setYardMode(true);
      s.scene.bg.setForceRain(true);
      s.scene.floorTop = 436;
      s.scene.floorBottom = 532;
      s.scene.lockZone({ minX: 0, maxX: 960, spawnX: 320 }, { placePlayer: true });
      s.scene.spawnPickup(420, 482, "coffee");
      s.scene.spawnPickup(510, 482, "brick");
    },
    onFrame(s, f) {
      if (f === 20) {
        s.memo.yardVisible = s.scene.bg.yardBackdrop.visible;
        s.memo.rainAlpha = s.scene.bg.rainAlpha;
      }
    },
    check(t, s) {
      t.ok(s.memo.yardVisible, "Yerevan Courtyard native backdrop active");
      t.ok(s.memo.rainAlpha > 0.3, "Always Rain mutator drives rain streaks in Yerevan Courtyard");
      t.equal(s.scene.getObstacles().length, 0, "Kond Lada obstacles excluded from Yerevan Courtyard");
    },
  },
  {
    id: "modes.duel-pvp",
    group: "Modes",
    title: "1v1 Courtyard Duel enables PvP damage between P1 & P2 with Best-of-3 scoreboard and Style Rank HUD",
    frames: 32,
    input: [{ at: 3, press: ["KeyJ"] }],
    setup(s) {
      s.scene.duel = true;
      s.scene.game.duel = true;
      s.scene.bg.setYardMode(true);
      s.scene.floorTop = 436;
      s.scene.floorBottom = 532;
      const p2 = s.scene.enableCoop();
      s.setPlayer({ x: 380, y: 476, facing: 1 });
      p2.x = 418;
      p2.y = 476;
      p2.facing = -1;
      s.memo.p2 = p2;
    },
    onFrame(s, f) {
      if (f === 14) {
        s.memo.p2Hp = s.memo.p2.hp;
        s.memo.duelHudVis = s.scene.hud.duelHudGroup.visible;
        s.memo.yardVis = s.scene.bg.yardBackdrop.visible;
        // Let P2 recover and punch P1 back via P2 channel
        s.memo.p2.invul = 0;
        s.memo.p2.state = "idle";
        s.memo.p2.cooldown = 0;
        s.player.invul = 0;
        s.scene.app.input.p2.justPressed.add("KeyJ");
        s.scene.app.input.p2.keys.add("KeyJ");
      } else if (f === 15) {
        s.scene.app.input.p2.keys.delete("KeyJ");
      } else if (f === 28) {
        s.memo.p1Hp = s.player.hp;
      }
    },
    check(t, s) {
      t.ok(s.memo.p2Hp < s.memo.p2.maxHp, "P1 punch dealt PvP damage to P2 in 1v1 Duel");
      t.ok(s.memo.p1Hp < s.player.maxHp, "P2 counter-punch dealt PvP damage to P1 in 1v1 Duel");
      t.ok(s.memo.duelHudVis, "1v1 Duel scoreboard + round pips rendered in HUD");
      t.ok(s.memo.yardVis, "1v1 Duel takes place in the Yerevan Courtyard arena");
      t.equal(s.scene.getObstacles().length, 0, "1v1 Courtyard Duel has no Kond Lada obstacles");
    },
  },
  {
    id: "modes.duel-combo",
    group: "Modes",
    title: "1v1 Duel: mashing punch lands the full punch-punch-hook string on the other player",
    frames: 60,
    input: (f) => (f % 3 === 0 ? { press: ["KeyJ"] } : null),
    setup(s) {
      s.scene.duel = true;
      s.scene.game.duel = true;
      const p2 = s.scene.enableCoop();
      s.setPlayer({ x: 380, y: 476, facing: 1 });
      Object.assign(p2, { x: 418, y: 476, facing: -1 });
    },
    check(t, s) {
      const kinds = s.events("hit").filter((ev) => ev.attacker === s.player).map((ev) => ev.kind);
      t.equal(kinds.slice(0, 3).join(" "), "punch punch hook", "the whole string connects");
    },
  },
  {
    id: "fx.roll-trail",
    group: "Feedback",
    title: "A dodge roll leaves afterimages that match the fighter and fade out",
    frames: 45,
    input: [{ at: 2, hold: ["KeyD"], press: ["KeyL"] }],
    setup: (s) => s.setPlayer({ x: 300, y: 470, facing: 1 }),
    onFrame(s) {
      const ghosts = s.scene.particles.liveGhosts;
      s.memo.max = Math.max(s.memo.max ?? 0, ghosts.length);
      if (ghosts.length && !s.memo.first) {
        const { sprite, body } = s.scene.playerView;
        const g = ghosts[0].s;
        s.memo.first = { sameFrame: g.texture === sprite.texture, sameScale: Math.abs(g.scale.x) === Math.abs(body.scale.x) };
      }
    },
    check(t, s) {
      t.ok(s.memo.max >= 2, `several afterimages during the roll (max ${s.memo.max})`);
      t.ok(s.memo.first?.sameFrame && s.memo.first?.sameScale, "the first one copies the fighter's pose and size");
      t.equal(s.scene.particles.liveGhosts.length, 0, "all of them faded and returned to the pool");
    },
  },
];
