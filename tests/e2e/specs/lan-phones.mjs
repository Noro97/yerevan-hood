import assert from "node:assert/strict";
import { startPadServer } from "../../../scripts/pad_server.mjs";
import { openGame } from "../browser.mjs";

export const name = "LAN phones: two real phone pages join a solo fight, play, reload and pause";

/** The game and the phones are separate devices, so none of these tabs may count as hidden or blurred. */
async function keepActive(page) {
  const cdp = await page.createCDPSession();
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
}

/** Opens the phone controller for `slot`; `touch(code)` puts a finger on one of its buttons. */
async function openPhone(browser, padPort, slot, errors) {
  const page = await browser.newPage();
  page.on("pageerror", (e) => errors.push(`phone ${slot}: ${e.message}`));
  await keepActive(page);
  await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${padPort}/pad/?p=${slot}`, { waitUntil: "load" });
  const centerOf = (selector) => page.$eval(selector, (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width };
  });
  return {
    page,
    reload: () => page.reload({ waitUntil: "load" }),
    async touch(code) {
      const { x, y } = await centerOf(`[data-code="${code}"]`);
      await page.touchscreen.touchStart(x, y);
    },
    async holdRight() {
      const { x, y, w } = await centerOf("#dpad-shell");
      await page.touchscreen.touchStart(x + w * 0.36, y);
    },
    release: () => page.touchscreen.touchEnd(),
  };
}

export async function run({ browser, baseUrl }) {
  const bridge = await startPadServer({ port: 0, host: "127.0.0.1" });
  const { page: game, errors } = await openGame(browser, baseUrl, { seed: 5 });
  await keepActive(game);
  const phones = [];
  const seen = (fn, ...args) => game.waitForFunction(fn, { timeout: 5000, polling: 20 }, ...args);
  const holds = (slot, code) => seen((s, c) => {
    const { input } = window.__hood.app;
    return (s === 2 ? input.p2 : input).isDown(c);
  }, slot, code);
  const step = (frames) => game.evaluate((n) => window.__hood.app.step(n), frames);
  const p2State = () => game.evaluate(() => window.__hood.app.scenes.currentScene.player2Model.state);

  try {
    await game.evaluate(async (port) => {
      const [{ RemoteGamepad }, { GameplayScene }] = await Promise.all([
        import("/src/core/RemoteGamepad.js"),
        import("/src/scenes/GameplayScene.js"),
      ]);
      const { app } = window.__hood;
      app.pixiApp.ticker.stop(); // nothing here looks at the picture, and drawing it slows three pages down
      app.remotePad = new RemoteGamepad(app.input, { port, autoConnectLocal: true });
      const scene = new GameplayScene({});
      app.scenes.switchScene(scene);
      for (let i = 0; i < 400 && scene.game.mode !== "playing"; i++) {
        if (scene.game.mode === "dialogue") scene.dialogue.skip();
        app.step(1);
      }
    }, bridge.port);
    await seen(() => window.__hood.app.remotePad.slots[1].connected && window.__hood.app.remotePad.slots[2].connected);

    const phone1 = await openPhone(browser, bridge.port, 1, errors);
    phones.push(phone1);
    await seen(() => window.__hood.app.remotePad.connectedCount === 1);
    await phone1.holdRight();
    await holds(1, "ArrowRight");
    assert.equal(await game.evaluate(() => window.__hood.app.scenes.currentScene.coop), false);

    const phone2 = await openPhone(browser, bridge.port, 2, errors);
    phones.push(phone2);
    await seen(() => Boolean(window.__hood.app.scenes.currentScene.player2Model));
    const walked = await game.evaluate(() => {
      const { app } = window.__hood;
      const p1 = app.scenes.currentScene.playerModel;
      const from = p1.x;
      app.step(20);
      return p1.x - from;
    });
    assert.ok(walked > 20, `P1 keeps walking while P2 drops in (moved ${walked} px)`);
    await phone1.release();

    await phone2.touch("KeyJ");
    await holds(2, "KeyJ");
    await step(2);
    assert.equal(await p2State(), "attack", "phone 2 punches as P2");
    await phone2.release();
    await seen(() => !window.__hood.app.input.p2.isDown("KeyJ"));
    await step(60);

    await phone2.reload();
    await seen(() => window.__hood.app.remotePad.connectedCount === 2);
    await phone2.touch("KeyK");
    await holds(2, "KeyK");
    await step(2);
    assert.equal(await p2State(), "attack", "phone 2 still plays after its page reloads");
    await phone2.release();

    const press = async (code) => {
      await phone2.touch(code);
      await holds(2, code);
      await step(1);
      await phone2.release();
      await seen((c) => !window.__hood.app.input.p2.isDown(c), code);
    };
    const paused = () => game.evaluate(() => window.__hood.app.scenes.currentScene.paused);
    await press("Escape");
    assert.equal(await paused(), true, "phone 2 opens the pause menu");
    await press("KeyJ");
    assert.equal(await paused(), false, "and continues from it");
    assert.deepEqual(errors, [], "page errors");
    return "drop-in, reload and pause from phone 2";
  } finally {
    // closing the pages drops their sockets; a page that already died must not hide the real failure
    await Promise.allSettled([...phones.map((p) => p.page), game].map((page) => page.close()));
    await bridge.close();
  }
}
