/* global flow */
import assert from "node:assert/strict";
import { openGame } from "../browser.mjs";

export const name = "scene flow: pause, restart, zones, music, menus and phone ready-up in the real game";

/** Runs inside the page: helpers shared by every check (the ticker is paused, app.step() drives time). */
function installHelpers() {
  const app = window.__hood.app;
  const press = (...codes) => {
    for (const c of codes) app.input.justPressed.add(c);
    app.step(1);
  };
  window.flow = {
    app,
    press,
    async play(options) {
      const { GameplayScene } = await import("/src/scenes/GameplayScene.js");
      const scene = new GameplayScene(options);
      app.scenes.switchScene(scene);
      window.flow.scene = scene;
      return scene;
    },
    /** Skips dialogue and the wave banner until the fight is on. */
    toPlaying(scene) {
      for (let i = 0; i < 400 && scene.game.mode !== "playing"; i++) {
        if (scene.game.mode === "dialogue") scene.dialogue.skip();
        app.step(1);
      }
      return scene.game.mode;
    },
    clearWave(scene) {
      scene.game.spawnQueue = [];
      scene.clearAllEnemies();
    },
  };
}

const CHECKS = {
  async "clicks on the pause screen do not reach the dialogue underneath"(page) {
    await page.evaluate(async () => {
      const s = await flow.play({});
      flow.app.step(3);
      s.pause();
      flow.app.step(1);
    });
    const at = await page.evaluate(() => {
      const r = document.querySelector("#game canvas").getBoundingClientRect();
      return { x: r.x, y: r.y, k: r.width / 960 };
    });
    // Pixi hit-tests against the last rendered frame, so draw one before every click.
    const click = async (x, y) => {
      await page.evaluate(() => flow.app.pixiApp.render());
      await page.mouse.click(at.x + x * at.k, at.y + y * at.k);
    };
    const state = () => page.evaluate(() => {
      const { dialogue, game, paused } = flow.scene;
      return { idx: dialogue.idx, chars: dialogue.chars, visible: dialogue.visible, mode: game.mode, paused };
    });
    const before = await state();
    assert.equal(before.visible, true);
    for (let i = 0; i < 6; i++) await click(75, 510);
    assert.deepEqual(await state(), before);

    // the pause menu's own buttons still work
    const resume = await page.evaluate(() => {
      const b = flow.scene.overlay.navButtons[0].getBounds();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    });
    await click(resume.x, resume.y);
    assert.equal((await state()).paused, false, "Continue button resumes");
    await click(75, 510);
    assert.ok((await state()).chars > before.chars, "the dialogue is clickable again after resuming");
  },

  async "restarting during a dialogue drops that dialogue"(page) {
    const r = await page.evaluate(async () => {
      const s = await flow.play({ startChapter: 2 });
      flow.toPlaying(s);
      s.setWave(6); // opens with the pre-boss dialogue
      const opened = s.game.mode;
      s.pause();
      flow.press("KeyR");
      const visible = s.dialogue.visible;
      const mode = flow.toPlaying(s);
      for (let i = 0; i < 20; i++) s.dialogue.advance();
      flow.app.step(1);
      return { opened, visible, mode, after: s.game.mode, wave: s.game.wave };
    });
    assert.deepEqual(r, { opened: "dialogue", visible: false, mode: "playing", after: "playing", wave: 4 });
  },

  async "every chapter gets crates even if the previous street's were left unbroken"(page) {
    const r = await page.evaluate(async () => {
      const { zoneForChapter } = await import("/src/core/Constants.js");
      const s = await flow.play({});
      flow.toPlaying(s);
      const seen = [];
      for (const chapter of [1, 2, 3]) {
        const zone = zoneForChapter(chapter);
        if (chapter > 1) s.lockZone(zone, { placePlayer: true });
        flow.app.step(120); // camera settles in the new zone
        for (let i = 0; i < 3; i++) s.spawnCrates(1);
        seen.push({ total: s.crates.length, inZone: s.crates.filter((c) => c.x >= zone.minX && c.x <= zone.maxX).length });
      }
      return seen;
    });
    assert.deepEqual(r, [{ total: 4, inZone: 4 }, { total: 4, inZone: 4 }, { total: 4, inZone: 4 }]);
  },

  async "the courtyard keeps its own music during the fight"(page) {
    const r = await page.evaluate(async () => {
      const { sfx } = await import("/src/core/SoundManager.js");
      const out = {};
      for (const [id, options] of Object.entries({ story: {}, cascade: { cascade: true }, duel: { duel: true } })) {
        const s = await flow.play(options);
        flow.toPlaying(s);
        flow.app.step(5);
        out[id] = sfx.desiredChapter;
      }
      const s = await flow.play({ cascade: true });
      s.beginCascadeWave(3);
      flow.toPlaying(s);
      const heard = new Set();
      for (let i = 0; i < 40; i++) {
        flow.app.step(1);
        heard.add(sfx.desiredChapter);
      }
      out.cascadeBossWave = [...heard];
      return out;
    });
    assert.equal(String(r.story), "1");
    assert.equal(r.cascade, "yard");
    assert.equal(r.duel, "yard");
    assert.deepEqual(r.cascadeBossWave, ["boss"], "a boss wave does not flicker between tracks before the boss walks in");
  },

  async "mashing attack does not skip the game over screen or pick a perk"(page) {
    const r = await page.evaluate(async () => {
      const mash = (s, frames, mode) => {
        let held = 0;
        for (let i = 0; i < frames && s.game.mode === mode; i++) {
          if (i % 4 === 0) flow.app.input.justPressed.add("KeyJ");
          flow.app.step(1);
          held++;
        }
        return held;
      };
      const s = await flow.play({});
      flow.toPlaying(s);
      s.playerModel.kill();
      mash(s, 200, "playing");
      const reached = s.game.mode;
      const held = mash(s, 200, "gameover");

      const p = await flow.play({ cascade: true });
      flow.toPlaying(p);
      p.openPerkDraft(() => p.beginCascadeWave(4));
      const perkHeld = mash(p, 200, "perk");
      return { reached, held, afterRestart: s.game.mode, perkHeld, perks: p.game.perks.size ?? p.game.perks.length };
    });
    assert.equal(r.reached, "gameover");
    assert.ok(r.held >= 30 && r.held < 60, `game over stays readable, then accepts input (held ${r.held} frames)`);
    assert.ok(r.perkHeld >= 30 && r.perkHeld < 60, `perk draft stays readable, then accepts input (held ${r.perkHeld} frames)`);
    assert.equal(r.perks, 1);
  },

  async "two phones ready up and start a duel from the title"(page) {
    const r = await page.evaluate(async () => {
      const [{ TitleScene }, { RemoteGamepad }, { encodePadState, codesToMask }] = await Promise.all([
        import("/src/scenes/TitleScene.js"),
        import("/src/core/RemoteGamepad.js"),
        import("/src/core/padProtocol.js"),
      ]);
      const { app } = flow;
      app.remotePad = new RemoteGamepad(app.input, { autoConnectLocal: false });
      Object.defineProperty(app.remotePad, "connectedCount", { get: () => 2 });
      const title = new TitleScene({ initialScreen: "play" });
      app.scenes.switchScene(title);
      title.selectMode("duel");
      const send = (slot, ...codes) => app.remotePad.handleBinaryPacket(encodePadState(codesToMask(codes), 0), slot);
      const out = {};
      const heroes = [title.hero, title.hero2];
      send(2, "ArrowRight");
      send(2);
      out.onlyP2HeroChanged = title.hero === heroes[0] && title.hero2 !== heroes[1];
      send(1, "KeyJ");
      out.afterPhone1 = [title.readyP1, title.readyP2];
      send(2, "KeyJ"); // phone 1 is still holding its button
      const next = app.scenes.currentScene;
      out.launched = next !== title && next.duel === true;
      out.hero2 = next.hero2Id === title.hero2;
      app.remotePad.destroy();
      app.remotePad = null;
      return out;
    });
    assert.deepEqual(r, { onlyP2HeroChanged: true, afterPhone1: [true, false], launched: true, hero2: true });
  },
};

export async function run({ browser, baseUrl }) {
  const failures = [];
  const { page, errors } = await openGame(browser, baseUrl, { seed: 5 });
  await page.evaluate(installHelpers);
  for (const [title, check] of Object.entries(CHECKS)) {
    try {
      await check(page);
    } catch (err) {
      failures.push(`- ${title}\n    ${String(err.message).split("\n").slice(0, 14).join("\n    ")}`);
    }
  }
  await page.close();
  assert.deepEqual(errors, [], "page errors");
  assert.equal(failures.length, 0, `failing flows:\n${failures.join("\n")}`);
  return `${Object.keys(CHECKS).length} flows`;
}
