import { GameApp } from "./core/GameApp.js";
import { RemoteGamepad } from "./core/RemoteGamepad.js";
import { TitleScene } from "./scenes/TitleScene.js";

const isTest = new URLSearchParams(location.search).has("test");

try {
  const app = new GameApp();
  await app.init();
  if (RemoteGamepad.isEnabled()) app.remotePad = new RemoteGamepad(app.input);
  app.start(new TitleScene());
  // The automated suite (tests/e2e) drives the game through this handle.
  if (isTest) {
    window.__hood = { app };
  } else if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  }
} catch (err) {
  console.error(err);
  const loading = document.getElementById("loading");
  if (loading) {
    loading.textContent = `Couldn't start the game — ${err.message}`;
    loading.classList.add("error");
  }
}
