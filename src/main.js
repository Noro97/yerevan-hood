import { GameApp } from "./core/GameApp.js";
import { RemoteGamepad } from "./core/RemoteGamepad.js";
import { TitleScene } from "./scenes/TitleScene.js";

const isTest = new URLSearchParams(location.search).has("test");

const LOAD_COPY = {
  hy: {
    stages: [
      "ՊԱՏՐԱՍՏՈՒՄ ԵՆՔ ԿՈՆԴԻ ՓՈՂՈՑԸ…",
      "ԲԵՌՆՈՒՄ ԵՆՔ ՄԱՐՏԻԿՆԵՐԻՆ…",
      "ՎԱՌՈՒՄ ԵՆՔ ԼԱՊՏԵՐՆԵՐԸ…",
      "ՄԱՐՏԸ ՍԿՍՎՈՒՄ Է…",
    ],
    tips: [
      "ՀՈՒՇՈՒՄ · Փայտի 3-րդ հարվածը (J·J·J) հակառակորդին ուղարկում է թռիչքի ամբոխի միջով",
      "ՀՈՒՇՈՒՄ · Տուֆի քարը (E) ջարդում է վահանով թշնամու պաշտպանությունը",
      "ՀՈՒՇՈՒՄ · Սեղմիր K ընկած թշնամու կողքին՝ վերջնական հարվածի համար",
      "ՀՈՒՇՈՒՄ · Միացրու 2-րդ հեռախոսը և կռվեք միասին «2 ԽԱՂԱՑՈՂ» ռեժիմում",
      "ՀՈՒՇՈՒՄ · Կափարիչով ժամանակին հարվածը հետ է ուղարկում փամփուշտները",
    ],
  },
  ru: {
    stages: [
      "ГОТОВИМ УЛИЦЫ КОНДА…",
      "ЗАГРУЖАЕМ БОЙЦОВ…",
      "ЗАЖИГАЕМ ФОНАРИ ЕРЕВАНА…",
      "БОЙ НАЧИНАЕТСЯ…",
    ],
    tips: [
      "СОВЕТ · 3-й удар битой (J·J·J) запускает врага хоумраном сквозь толпу",
      "СОВЕТ · Туфовый кирпич (E) насквозь пробивает щит Щитовика",
      "СОВЕТ · Нажми K рядом с лежачим врагом для добивания",
      "СОВЕТ · Подключи 2-й телефон прямо во время боя для коопа на двоих",
      "СОВЕТ · Вовремя взмахни крышкой бака, чтобы отразить пулю обратно",
    ],
  },
  en: {
    stages: [
      "WARMING UP KOND STREET…",
      "LOADING KOND FIGHTERS…",
      "LIGHTING THE STREETLAMPS…",
      "READY TO BRAWL…",
    ],
    tips: [
      "TIP · 3rd Bat hit (J·J·J) sends enemies flying as a crowd-clearing homerun",
      "TIP · Throw a Tuff Brick (E) to smash straight through Shielder lids",
      "TIP · Press K beside a downed enemy for a heavy Ground Stomp",
      "TIP · Connect a 2nd phone mid-run for seamless Drop-In 2P Co-op",
      "TIP · Time a trash-lid swing to parry and ricochet enemy bullets back",
    ],
  },
};

function readInitialLang() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q && LOAD_COPY[q]) return q;
  try {
    const saved = localStorage.getItem("yerevan-hood.lang");
    if (saved && LOAD_COPY[saved]) return saved;
  } catch { /* ignore */ }
  return "hy";
}

function createLoadingController() {
  const copy = LOAD_COPY[readInitialLang()] ?? LOAD_COPY.hy;
  const logoImg = document.querySelector(".load-logo");
  if (logoImg?.complete && logoImg.naturalWidth > 0) logoImg.classList.add("loaded");
  const barEl = document.getElementById("load-bar-fill");
  const pctEl = document.getElementById("load-pct");
  const stageEl = document.getElementById("load-stage");
  const countEl = document.getElementById("load-count");
  const tipEl = document.getElementById("load-tip");

  if (tipEl && copy.tips.length) {
    const idx = Math.floor(Math.random() * copy.tips.length);
    tipEl.textContent = copy.tips[idx];
  }
  if (stageEl) stageEl.textContent = copy.stages[0];

  return (loaded, total) => {
    const safeTotal = Math.max(1, total);
    const ratio = Math.max(0, Math.min(1, loaded / safeTotal));
    const pct = Math.round(ratio * 100);
    if (barEl) barEl.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (countEl) countEl.textContent = `${loaded} / ${safeTotal}`;
    if (stageEl) {
      const stageIdx = ratio >= 0.96 ? 3 : (ratio >= 0.65 ? 2 : (ratio >= 0.25 ? 1 : 0));
      stageEl.textContent = copy.stages[stageIdx];
    }
  };
}

const onProgress = createLoadingController();

try {
  const app = new GameApp();
  await app.init({ onProgress, immediateHide: isTest });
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
