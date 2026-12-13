import { Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { DIFFICULTY_IDS, HERO_IDS, MUTATOR_IDS, computeMutatorScoreMul, getHero } from "../data/combat.js";
import { formatSpeedrunTime, computeCoopMvp } from "../models/GameModel.js";
import { LANGS, LANG_LABELS, getLang, t, chapterName, difficultyName, perkInfo, heroInfo, mutatorName, achievementInfo } from "../core/i18n.js";
import { ACHIEVEMENTS, countUnlocked } from "../core/achievements.js";
import { textureManager } from "../core/TextureManager.js";
import { sfx } from "../core/SoundManager.js";
import { encodeQr } from "../core/qr.js";
import { UIButton } from "./UIButton.js";

const RANK_STYLE = {
  S: { fill: 0xffe14a, border: 0xfff5b8, bg: 0x3b2a0c },
  A: { fill: 0x7ec850, border: 0xc2f0a0, bg: 0x162f18 },
  B: { fill: 0x7ac8ff, border: 0xc4e6ff, bg: 0x14263d },
  C: { fill: 0xe6a874, border: 0xffd5b0, bg: 0x301e14 },
};

function formatTime(totalSeconds = 0) {
  const s = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function makeText(text, size, fill, weight = "700", opts = {}) {
  return new Text({
    text,
    style: {
      fontFamily: ARM_FONT,
      fontSize: size,
      fill,
      fontWeight: weight,
      stroke: { color: 0x120a1f, width: Math.max(2, size / 7.5) },
      letterSpacing: opts.letterSpacing ?? 0.8,
      align: opts.align ?? "center",
      lineHeight: opts.lineHeight ?? Math.round(size * 1.38),
      ...(opts.wordWrapWidth ? { wordWrap: true, wordWrapWidth: opts.wordWrapWidth } : {}),
    },
  });
}

function drawCard(g, x, y, w, h, accentColor = 0xe89a38) {
  // Deep shadow halo
  g.roundRect(x - 4, y + 6, w + 8, h + 6, 18).fill({ color: 0x06030c, alpha: 0.55 });
  // Main dusk glass card
  g.roundRect(x, y, w, h, 14).fill({ color: 0x140d22, alpha: 0.9 });
  // Top Kond apricot-tuff accent trim
  g.roundRect(x + 18, y + 1, w - 36, 3, 2).fill({ color: accentColor, alpha: 0.95 });
  // Crisp outer double border
  g.roundRect(x, y, w, h, 14).stroke({ width: 2, color: 0x5c447e, alpha: 0.9 });
  g.roundRect(x + 4, y + 4, w - 8, h - 8, 11).stroke({ width: 1, color: 0xffd98a, alpha: 0.22 });
}

function drawInsetTray(g, x, y, w, h) {
  g.roundRect(x, y, w, h, 10).fill({ color: 0x0c0716, alpha: 0.65 });
  g.roundRect(x, y, w, h, 10).stroke({ width: 1, color: 0x453263, alpha: 0.8 });
}

function createTitleScrimTexture() {
  if (typeof document === "undefined") return Texture.EMPTY;
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d");
  const leftGrad = ctx.createLinearGradient(0, 0, W * 0.64, 0);
  leftGrad.addColorStop(0, "rgba(10, 6, 20, 0.90)");
  leftGrad.addColorStop(0.55, "rgba(14, 8, 28, 0.72)");
  leftGrad.addColorStop(0.82, "rgba(14, 8, 28, 0.28)");
  leftGrad.addColorStop(1, "rgba(14, 8, 28, 0.0)");
  ctx.fillStyle = leftGrad;
  ctx.fillRect(0, 0, W, H);
  const botGrad = ctx.createLinearGradient(0, H - 90, 0, H);
  botGrad.addColorStop(0, "rgba(8, 4, 16, 0.0)");
  botGrad.addColorStop(1, "rgba(8, 4, 16, 0.62)");
  ctx.fillStyle = botGrad;
  ctx.fillRect(0, H - 90, W, 90);
  return Texture.from(c);
}

/**
 * Interactive overlays for Title, Play Setup, Trophies, Controls, Settings, Pause, Game Over, Victory.
 * Single-language only (HY / RU / EN) with clickable PixiJS buttons, zero emojis, and full keyboard parity.
 */
export class OverlayView extends Container {
  constructor() {
    super();
    this.visible = false;
    this.mode = "hidden";

    this.dim = new Graphics();
    this.scrimTex = createTitleScrimTexture();
    this.scrim = new Sprite(this.scrimTex);
    this.scrim.visible = false;
    this.addChild(this.dim, this.scrim);

    this.content = new Container();
    this.addChild(this.content);

    // References exposed for animations and Studio scenario inspection
    this.titleHero = null;
    this.titleBig = null;
    this.titleHeroBaseY = 74;
    this.playBtn = null;
    this.navButtons = [];
    this.focusIndex = 0;
  }

  resetContent(dimAlpha = 0.62, { useScrim = false } = {}) {
    this.dim.clear();
    if (useScrim && this.scrimTex !== Texture.EMPTY) {
      this.scrim.visible = true;
    } else {
      this.scrim.visible = false;
      this.dim.rect(0, 0, W, H).fill({ color: 0x0a0614, alpha: dimAlpha });
      // Subtle warm dusk vignette band along top & bottom edges
      this.dim.rect(0, 0, W, 64).fill({ color: 0x1a0b24, alpha: 0.28 });
      this.dim.rect(0, H - 56, W, 56).fill({ color: 0x080410, alpha: 0.36 });
    }

    for (const child of this.content.removeChildren()) {
      if (!child.destroyed) child.destroy({ children: true, texture: false });
    }
    this.titleHero = null;
    this.titleBig = null;
    this.playBtn = null;
    this.navButtons = [];
    this.focusIndex = 0;
  }

  registerNav(btn) {
    if (btn && !btn.disabled) this.navButtons.push(btn);
    return btn;
  }

  setFocusIndex(index) {
    if (!this.navButtons.length) {
      this.focusIndex = 0;
      return;
    }
    const n = this.navButtons.length;
    this.focusIndex = ((index % n) + n) % n;
    for (let i = 0; i < n; i++) {
      const btn = this.navButtons[i];
      if (btn && !btn.destroyed) btn.setFocused(i === this.focusIndex);
    }
  }

  moveFocus(delta) {
    if (!this.navButtons.length) return;
    this.setFocusIndex(this.focusIndex + delta);
    try { sfx.unlock(); sfx.pickup(); } catch { /* ignore in headless */ }
  }

  activateFocused() {
    const btn = this.navButtons[this.focusIndex];
    if (!btn || btn.destroyed) return false;
    return btn.triggerClick();
  }

  addLangBar(cx, y, btnW, btnH, gap, onChangeLang, { register = false, focusedLang = null } = {}) {
    const activeLang = getLang();
    const totalW = LANGS.length * btnW + (LANGS.length - 1) * gap;
    const startX = cx - totalW / 2;
    LANGS.forEach((code, idx) => {
      const btn = new UIButton({
        label: LANG_LABELS[code],
        x: startX + idx * (btnW + gap),
        y,
        width: btnW,
        height: btnH,
        radius: 8,
        variant: "chip",
        fontSize: 12,
        active: code === activeLang,
        onClick: () => onChangeLang?.(code),
      });
      if (focusedLang && code === focusedLang) btn.setFocused(true);
      if (register) this.registerNav(btn);
      this.content.addChild(btn);
    });
  }

  addMovesGrid(x, y, w, h) {
    const g = new Graphics();
    drawInsetTray(g, x, y, w, h);
    this.content.addChild(g);

    const hdr = makeText(t("movesTitle"), 12, 0xffd98a, "900", { letterSpacing: 1.4 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(x + w / 2, y + 10);
    this.content.addChild(hdr);

    const col1 = t("movesCol1");
    const col2 = t("movesCol2");
    const colW = (w - 36) / 2;

    const leftText = makeText(col1.join("\n"), 11.5, 0xe8dff5, "600", {
      align: "left", lineHeight: 22, letterSpacing: 0.2,
    });
    leftText.position.set(x + 16, y + 34);
    this.content.addChild(leftText);

    const rightText = makeText(col2.join("\n"), 11.5, 0xe8dff5, "600", {
      align: "left", lineHeight: 22, letterSpacing: 0.2,
    });
    rightText.position.set(x + 22 + colW, y + 34);
    this.content.addChild(rightText);
  }

  /** Renders a sleek side-by-side Dual-Phone QR pairing modal for P1 (Blue) & P2 (Red) over WebRTC or LAN. */
  addPadModal(cardX, cardY, cardW, cardH, padInfo, onClose, onNewCode = null) {
    const hdr = makeText(t("padModalTitle"), 19, 0xffd98a, "900", { letterSpacing: 1.5 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 16);
    this.content.addChild(hdr);

    const p1 = padInfo?.p1 ?? padInfo ?? {};
    const p2 = padInfo?.p2 ?? { slot: 2, roomCode: "", pairUrl: "", status: "waiting", isPhoneConnected: false };
    const isLocalOnly = Boolean(p1.isLocalOnly && p2.isLocalOnly);
    const subTxt = makeText(isLocalOnly ? t("padDualLocalHint") : t("padDualHint"), 11, isLocalOnly ? 0xffd98a : 0xd6c8ee, "700", {
      letterSpacing: 0.25,
    });
    subTxt.anchor.set(0.5, 0);
    subTxt.position.set(cardX + cardW / 2, cardY + 42);
    this.content.addChild(subTxt);

    const slots = [
      { info: p1, slot: 1, title: t("padPlayer1"), accent: 0x7ab8ff, trim: 0xffd98a, bg: 0x101428, border: 0x5274b8 },
      { info: p2, slot: 2, title: t("padPlayer2"), accent: 0xff8a82, trim: 0xff5a52, bg: 0x240f17, border: 0xc94949 },
    ];
    const gap = 20;
    const padX = 24;
    const colW = Math.floor((cardW - padX * 2 - gap) / 2);
    const colY = cardY + 68;
    const colH = cardH - 138;

    const statusMap = {
      connected: { text: t("padStatusReady"), fill: 0x7ef3a8, bg: 0x133022, border: 0x45d47b },
      connecting: { text: t("padStatusConnecting"), fill: 0xffd98a, bg: 0x332712, border: 0xe8a838 },
      waiting: { text: t("padStatusWait"), fill: 0xdccff0, bg: 0x1c122e, border: 0x7557a8 },
    };

    slots.forEach(({ info, slot, title, accent, trim, bg, border }, idx) => {
      const sx = cardX + padX + idx * (colW + gap);
      const panel = new Graphics();
      panel.roundRect(sx, colY, colW, colH, 12).fill({ color: bg, alpha: 0.9 });
      panel.roundRect(sx, colY, colW, colH, 12).stroke({ width: 1.6, color: border, alpha: 0.9 });
      panel.roundRect(sx + 16, colY + 1, colW - 32, 3, 1.5).fill({ color: trim, alpha: 0.95 });
      this.content.addChild(panel);

      const sTitle = makeText(title, 12.5, accent, "900", { letterSpacing: 1.3 });
      sTitle.anchor.set(0.5, 0);
      sTitle.position.set(sx + colW / 2, colY + 10);
      this.content.addChild(sTitle);

      // Crisp vector QR box centered in each player column
      const qrSize = 152;
      const qrX = Math.round(sx + (colW - qrSize) / 2);
      const qrY = colY + 36;
      const qrG = new Graphics();
      qrG.roundRect(qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 11).fill({ color: 0xfffaf0 });
      qrG.roundRect(qrX - 5, qrY - 5, qrSize + 10, qrSize + 10, 11).stroke({ width: 2.5, color: trim });
      if (info?.pairUrl) {
        try {
          const matrix = encodeQr(info.pairUrl);
          const n = matrix.length;
          const quiet = 2;
          const cell = qrSize / (n + quiet * 2);
          for (let r = 0; r < n; r++) {
            for (let c = 0; c < n; c++) {
              if (matrix[r][c]) {
                qrG.rect(qrX + (c + quiet) * cell, qrY + (r + quiet) * cell, cell + 0.15, cell + 0.15);
              }
            }
          }
          qrG.fill(0x120a1f);
        } catch { /* ignore */ }
      }
      this.content.addChild(qrG);

      // Room code strip + rotate button
      const codeY = qrY + qrSize + 14;
      const boxW = colW - 28;
      const boxX = sx + 14;
      const codeG = new Graphics();
      drawInsetTray(codeG, boxX, codeY, boxW, 44);
      this.content.addChild(codeG);

      const codeLbl = makeText(t("padRoomLabel"), 8.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.2 });
      codeLbl.position.set(boxX + 12, codeY + 5);
      const spaced = (info?.roomCode || "------").split("").join(" ");
      const codeTxt = makeText(spaced, 17, 0xffe14a, "900", { align: "left", letterSpacing: 2 });
      codeTxt.position.set(boxX + 12, codeY + 18);
      this.content.addChild(codeLbl, codeTxt);

      if (onNewCode) {
        const refreshBtn = new UIButton({
          label: "↻",
          x: boxX + boxW - 36,
          y: codeY + 7,
          width: 30,
          height: 30,
          radius: 7,
          variant: "icon",
          fontSize: 15,
          onClick: () => onNewCode(slot),
        });
        this.content.addChild(refreshBtn);
      }

      // Live connection status pill
      const st = statusMap[info?.status] ?? statusMap.waiting;
      const stY = codeY + 52;
      const stG = new Graphics();
      stG.roundRect(boxX, stY, boxW, 30, 8).fill({ color: st.bg, alpha: 0.94 });
      stG.roundRect(boxX, stY, boxW, 30, 8).stroke({ width: 1.4, color: st.border, alpha: 0.95 });
      const stTxt = makeText(st.text, 10.5, st.fill, "900", { align: "center", letterSpacing: 0.7 });
      stTxt.anchor.set(0.5);
      stTxt.position.set(boxX + boxW / 2, stY + 15);
      this.content.addChild(stG, stTxt);
    });

    // Close button
    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 56,
      width: 220,
      height: 42,
      variant: "primary",
      fontSize: 15,
      onClick: () => onClose?.(),
    });
    this.registerNav(closeBtn);
    this.setFocusIndex(0);
    this.content.addChild(closeBtn);
  }

  /** Renders the 12 persistent Kond Legend achievements in a clean 2×6 trophy cabinet grid (zero emojis). */
  addTrophiesModal(cardX, cardY, cardW, cardH, progress, onClose) {
    const unlockedMap = progress?.achievements ?? {};
    const done = countUnlocked(unlockedMap);
    const hdr = makeText(t("trophiesTitle", { done, total: ACHIEVEMENTS.length }), 17.5, 0xffe14a, "900", { letterSpacing: 1.4 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 18);
    this.content.addChild(hdr);

    const cols = 2;
    const padX = 24;
    const gapX = 12;
    const gapY = 8;
    const cellW = Math.floor((cardW - padX * 2 - gapX) / cols);
    const cellH = 46;
    const startX = cardX + padX;
    const startY = cardY + 52;

    ACHIEVEMENTS.forEach((ach, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = startX + col * (cellW + gapX);
      const cy = startY + row * (cellH + gapY);
      const unlocked = Boolean(unlockedMap[ach.id]);
      const info = achievementInfo(ach.id);
      const accent = ach.accent ?? 0xffe14a;

      const box = new Graphics();
      box.roundRect(cx, cy, cellW, cellH, 9).fill({
        color: unlocked ? 0x261a39 : 0x140d21,
        alpha: unlocked ? 0.94 : 0.78,
      });
      box.roundRect(cx, cy, cellW, cellH, 9).stroke({
        width: unlocked ? 1.5 : 1,
        color: unlocked ? accent : 0x453463,
        alpha: unlocked ? 0.92 : 0.65,
      });
      // Crisp custom vector hexagonal medal crest
      const hx = cx + 23, hy = cy + cellH / 2, hr = 13;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const ang = (Math.PI / 3) * k - Math.PI / 6;
        pts.push(hx + Math.cos(ang) * hr, hy + Math.sin(ang) * hr);
      }
      box.poly(pts).fill({ color: unlocked ? 0x362412 : 0x1a1228 });
      box.poly(pts).stroke({ width: unlocked ? 1.6 : 1.1, color: unlocked ? accent : 0x5c4a7d });
      this.content.addChild(box);

      const numTxt = makeText(ach.icon, 9.5, unlocked ? accent : 0x6f5e8f, "900", { letterSpacing: 0.4 });
      numTxt.anchor.set(0.5);
      numTxt.position.set(hx, hy);
      const nameTxt = makeText(info.name, 11.5, unlocked ? 0xfff5dc : 0x9b8ab8, "800", { align: "left", letterSpacing: 0.25 });
      nameTxt.position.set(cx + 44, cy + 7);
      const descTxt = makeText(info.desc, 9.5, unlocked ? 0xd8c8f2 : 0x736391, "600", { align: "left", letterSpacing: 0.15 });
      descTxt.position.set(cx + 44, cy + 24);
      this.content.addChild(numTxt, nameTxt, descTxt);
    });

    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 56,
      width: 220,
      height: 42,
      variant: "primary",
      fontSize: 15,
      onClick: () => onClose?.(),
    });
    this.registerNav(closeBtn);
    this.setFocusIndex(0);
    this.content.addChild(closeBtn);
  }

  /** Renders a sleek minimal arcade menu row (no clunky box, warm gold left accent on focus/hover). */
  addArcadeMenuItem({ label, badge = "", x, y, width = 286, height = 40, focused = false, onClick, onHover }) {
    const row = new Container();
    row.position.set(x, y);
    row.eventMode = "static";
    row.cursor = "pointer";

    const bg = new Graphics();
    const txt = makeText(label, focused ? 21 : 19, focused ? 0xfff6da : 0xd8cceb, "900", {
      align: "left",
      letterSpacing: 1.6,
      strokeWidth: 4,
    });
    txt.anchor.set(0, 0.5);
    txt.position.set(focused ? 22 : 12, height / 2);

    let badgeTxt = null;
    if (badge) {
      badgeTxt = makeText(badge, 12, focused ? 0xffd98a : 0x8e7cb0, "800", { align: "right", letterSpacing: 1 });
      badgeTxt.anchor.set(1, 0.5);
      badgeTxt.position.set(width - 14, height / 2);
    }

    const redraw = (isActive) => {
      bg.clear();
      bg.rect(0, 0, width, height).fill({ color: 0x000000, alpha: 0.001 });
      if (isActive) {
        bg.roundRect(0, 2, width, height - 4, 8).fill({ color: 0x3b2452, alpha: 0.68 });
        bg.roundRect(0, 2, width, height - 4, 8).stroke({ width: 1.2, color: 0xffd98a, alpha: 0.42 });
        bg.roundRect(0, 4, 5, height - 8, 2.5).fill({ color: 0xffe14a, alpha: 0.98 });
      }
      txt.style.fill = isActive ? 0xfff6da : 0xd8cceb;
      txt.style.fontSize = isActive ? 21 : 19;
      txt.x = isActive ? 22 : 12;
      if (badgeTxt) badgeTxt.style.fill = isActive ? 0xffd98a : 0x8e7cb0;
    };
    redraw(focused);

    row.on("pointerover", () => {
      redraw(true);
      onHover?.();
    });
    row.on("pointerout", () => {
      if (!focused) redraw(false);
    });
    row.on("pointertap", (e) => {
      e.stopPropagation();
      try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
      onClick?.();
    });

    row.addChild(bg, txt);
    if (badgeTxt) row.addChild(badgeTxt);
    this.content.addChild(row);
    return row;
  }

  /** Renders a minimal top-right text language strip (HY · RU · EN) with crisp gold active underline. */
  addMinimalLangStrip(rightX, y, onChangeLang) {
    const activeLang = getLang();
    const itemW = 46;
    const gap = 4;
    const totalW = LANGS.length * itemW + (LANGS.length - 1) * gap + 18;
    const leftX = rightX - totalW;

    const pill = new Graphics();
    pill.roundRect(leftX, y, totalW, 28, 14).fill({ color: 0x120b20, alpha: 0.72 });
    pill.roundRect(leftX, y, totalW, 28, 14).stroke({ width: 1, color: 0x6f5899, alpha: 0.5 });
    this.content.addChild(pill);

    LANGS.forEach((code, idx) => {
      const active = code === activeLang;
      const cx = leftX + 9 + idx * (itemW + gap) + itemW / 2;
      const hit = new Container();
      hit.position.set(cx - itemW / 2, y);
      hit.eventMode = "static";
      hit.cursor = "pointer";
      const hBg = new Graphics();
      hBg.rect(0, 0, itemW, 28).fill({ color: 0x000000, alpha: 0.001 });
      if (active) {
        hBg.roundRect(9, 23, itemW - 18, 2.2, 1).fill({ color: 0xffe14a });
      }
      const lbl = makeText(LANG_LABELS[code], 11, active ? 0xffe14a : 0xb5a4d4, active ? "900" : "700", { letterSpacing: 0.8 });
      lbl.anchor.set(0.5);
      lbl.position.set(itemW / 2, 13.5);
      hit.addChild(hBg, lbl);
      hit.on("pointerover", () => { if (!active) lbl.style.fill = 0xffffff; });
      hit.on("pointerout", () => { if (!active) lbl.style.fill = 0xb5a4d4; });
      hit.on("pointertap", (e) => {
        e.stopPropagation();
        try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
        onChangeLang?.(code);
      });
      this.content.addChild(hit);
    });
  }

  /** Renders the focused Settings modal (SFX/Music volume steppers, Language, and Phone Pad pairing). */
  addSettingsModal(cardX, cardY, cardW, cardH, opts) {
    const hdr = makeText(t("settingsTitle"), 22, 0xffd98a, "900", { letterSpacing: 2 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 20);
    this.content.addChild(hdr);

    const trayX = cardX + 28, trayW = cardW - 56;
    const audioY = cardY + 66;
    const audioG = new Graphics();
    drawInsetTray(audioG, trayX, audioY, trayW, 114);
    this.content.addChild(audioG);

    const audioLbl = makeText(t("audioLabel"), 10.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
    audioLbl.position.set(trayX + 16, audioY + 10);
    this.content.addChild(audioLbl);

    const muted = Boolean(opts.muted);
    const musicMuted = Boolean(opts.musicMuted);
    const sfxPct = Math.round((opts.volume ?? 1) * 100);
    const musPct = Math.round((opts.musicVolume ?? 0.55) * 100);

    const drawVolRow = (rowY, label, isMuted, pct, onToggle, onStep) => {
      const nameTxt = makeText(label, 13, 0xf2ebfc, "800", { align: "left", letterSpacing: 0.9 });
      nameTxt.anchor.set(0, 0.5);
      nameTxt.position.set(trayX + 18, rowY + 16);
      this.content.addChild(nameTxt);

      const toggleBtn = new UIButton({
        label: isMuted ? "OFF" : `${pct}%`,
        x: trayX + trayW - 208,
        y: rowY,
        width: 112,
        height: 32,
        radius: 8,
        variant: "chip",
        fontSize: 12,
        active: !isMuted,
        onClick: () => onToggle?.(),
      });
      const minusBtn = new UIButton({
        label: "−", x: trayX + trayW - 88, y: rowY, width: 34, height: 32, radius: 8, variant: "secondary", fontSize: 16,
        onClick: () => onStep?.(-0.1),
      });
      const plusBtn = new UIButton({
        label: "+", x: trayX + trayW - 48, y: rowY, width: 34, height: 32, radius: 8, variant: "secondary", fontSize: 16,
        onClick: () => onStep?.(0.1),
      });
      this.content.addChild(toggleBtn, minusBtn, plusBtn);
    };

    drawVolRow(audioY + 32, t("sfxVolLabel"), muted, sfxPct, opts.onToggleMute, opts.onStepVolume);
    drawVolRow(audioY + 72, t("musicVolLabel"), musicMuted, musPct, opts.onToggleMusic, opts.onStepMusicVolume);

    const langLbl = makeText(t("languageLabel"), 10.5, 0xb8a3d8, "800", { letterSpacing: 1.5 });
    langLbl.anchor.set(0.5, 0);
    langLbl.position.set(cardX + cardW / 2, cardY + 194);
    this.content.addChild(langLbl);
    this.addLangBar(cardX + cardW / 2, cardY + 214, 118, 34, 12, opts.onChangeLang);

    if (opts.onTogglePad) {
      const cnt = opts.padInfo?.connectedCount ?? (opts.padInfo?.isPhoneConnected ? 1 : 0);
      const padBtn = new UIButton({
        label: cnt > 0 ? t("padBtnDual", { n: cnt }) : t("padBtn"),
        x: cardX + cardW / 2 - 140,
        y: cardY + 266,
        width: 280,
        height: 36,
        radius: 9,
        variant: "secondary",
        fontSize: 12.5,
        active: cnt > 0,
        onClick: () => opts.onTogglePad?.(true, "settings"),
      });
      this.content.addChild(padBtn);
    }

    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 58,
      width: 220,
      height: 42,
      variant: "primary",
      fontSize: 15,
      onClick: () => opts.onClose?.(),
    });
    this.registerNav(closeBtn);
    this.setFocusIndex(0);
    this.content.addChild(closeBtn);
  }

  addRunStatsTray(x, y, w, meta) {
    if (!meta?.grade) return 0;
    const trayH = 92;
    const g = new Graphics();
    drawInsetTray(g, x, y, w, trayH);

    // Arcade Rank Medallion (left side)
    const rank = meta.grade.rank ?? "C";
    const rs = RANK_STYLE[rank] ?? RANK_STYLE.C;
    const bx = x + 16, by = y + 12, bw = 68, bh = 68;
    g.roundRect(bx, by, bw, bh, 12).fill({ color: rs.bg, alpha: 0.96 });
    g.roundRect(bx, by, bw, bh, 12).stroke({ width: 2.5, color: rs.border, alpha: 0.95 });
    g.roundRect(bx + 4, by + 4, bw - 8, bh - 8, 9).stroke({ width: 1, color: rs.fill, alpha: 0.35 });
    this.content.addChild(g);

    const rankHdr = makeText(t("rankLabel"), 9.5, rs.border, "800", { letterSpacing: 1.4 });
    rankHdr.anchor.set(0.5, 0);
    rankHdr.position.set(bx + bw / 2, by + 6);
    const rankLetter = makeText(rank, 38, rs.fill, "900", { letterSpacing: 0 });
    rankLetter.anchor.set(0.5, 0.5);
    rankLetter.position.set(bx + bw / 2, by + 44);
    this.content.addChild(rankHdr, rankLetter);

    // 2×2 Run Stats Grid (right side)
    const stats = meta.stats ?? {};
    const cells = [
      [t("statKos"), String(stats.kos ?? 0), 0xffd98a],
      [t("statMaxCombo"), `×${stats.maxCombo ?? 0}`, 0xffe14a],
      [t("statDamageTaken"), String(stats.damageTaken ?? 0), 0xff9a8a],
      [t("statTime"), formatTime(meta.grade.timeSeconds ?? 0), 0x9fd8ff],
    ];
    const gridX = bx + bw + 20;
    const colW = (w - (gridX - x) - 16) / 2;
    cells.forEach(([label, val, color], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const cx = gridX + col * colW;
      const cy = y + 14 + row * 36;
      const lbl = makeText(label, 10, 0xb8a3d8, "700", { align: "left", letterSpacing: 0.8 });
      lbl.position.set(cx, cy);
      const vTxt = makeText(val, 15.5, color, "900", { align: "left", letterSpacing: 0.5 });
      vTxt.position.set(cx, cy + 13);
      this.content.addChild(lbl, vTxt);
    });
    return trayH;
  }

  /** Renders a sleek P1 (Blue) vs P2 (Red) Co-op Duel Stats & MVP strip on Results screens. */
  addCoopDuelStrip(x, y, w, meta) {
    if (!meta?.coop) return 0;
    const stats = meta.stats ?? {};
    const mvp = computeCoopMvp(stats);
    const h = 44;
    const gap = 12;
    const colW = Math.floor((w - gap) / 2);
    const cols = [
      {
        slot: 1,
        label: `P1 · ${heroInfo(meta.heroId ?? "davo").name}`,
        kos: stats.p1Kos ?? 0,
        dmg: stats.p1Damage ?? 0,
        bg: 0x10162b,
        border: mvp === 1 ? 0xffe14a : 0x5274b8,
        color: 0xffd98a,
      },
      {
        slot: 2,
        label: `P2 · ${t("p2Name")}`,
        kos: stats.p2Kos ?? 0,
        dmg: stats.p2Damage ?? 0,
        bg: 0x260f18,
        border: mvp === 2 ? 0xffe14a : 0xc94949,
        color: 0xff8a82,
      },
    ];
    cols.forEach((c, idx) => {
      const cx = x + idx * (colW + gap);
      const box = new Graphics();
      box.roundRect(cx, y, colW, h, 9).fill({ color: c.bg, alpha: 0.92 });
      box.roundRect(cx, y, colW, h, 9).stroke({ width: mvp === c.slot ? 2 : 1.3, color: c.border, alpha: 0.95 });
      const titleTxt = makeText(c.label, 11, c.color, "900", { align: "left", letterSpacing: 1 });
      titleTxt.position.set(cx + 12, y + 6);
      const valTxt = makeText(`${t("statKos")}: ${c.kos}  ·  DMG: ${c.dmg}`, 11, 0xf2ebfc, "700", { align: "left", letterSpacing: 0.4 });
      valTxt.position.set(cx + 12, y + 23);
      this.content.addChild(box, titleTxt, valTxt);
      if (mvp === c.slot) {
        const badge = makeText(t("coopMvp"), 10, 0xffe14a, "900", { align: "right", letterSpacing: 1 });
        badge.anchor.set(1, 0);
        badge.position.set(cx + colW - 10, y + 6);
        this.content.addChild(badge);
      }
    });
    return h;
  }

  addLeaderboard(x, y, w, progress, isNewBest = false, meta = null) {
    if (meta?.cascade) {
      const cb = progress?.cascadeBest;
      if (!isNewBest && !(cb?.wave > 0)) return 0;
      const trayH = isNewBest ? 58 : 38;
      const g = new Graphics();
      drawInsetTray(g, x, y, w, trayH);
      this.content.addChild(g);
      let ty = y + 8;
      if (isNewBest) {
        const badge = makeText(t("newRecord"), 12.5, 0xffe14a, "900", { letterSpacing: 1.2 });
        badge.anchor.set(0.5, 0);
        badge.position.set(x + w / 2, ty);
        this.content.addChild(badge);
        ty += 20;
      }
      if (cb?.wave > 0) {
        const line = makeText(t("cascadeBestLine", { wave: cb.wave, score: cb.score }), 12, 0x7ac8ff, "800", { letterSpacing: 0.5 });
        line.anchor.set(0.5, 0);
        line.position.set(x + w / 2, ty + (isNewBest ? 2 : 4));
        this.content.addChild(line);
      }
      return trayH;
    }
    const top = progress?.highScores?.slice(0, 3) ?? [];
    if (!isNewBest && !top.length) return 0;

    const trayH = isNewBest ? 58 : 38;
    const g = new Graphics();
    drawInsetTray(g, x, y, w, trayH);
    this.content.addChild(g);

    let ty = y + 8;
    if (isNewBest) {
      const badge = makeText(t("newRecord"), 12.5, 0xffe14a, "900", { letterSpacing: 1.2 });
      badge.anchor.set(0.5, 0);
      badge.position.set(x + w / 2, ty);
      this.content.addChild(badge);
      ty += 20;
    }
    if (top.length) {
      const row = top.map((r, i) => {
        const rk = r.rank ? ` [${r.rank}]` : "";
        return `#${i + 1}  ${r.score}${rk}  (${t("waveShort", { n: r.wave })})`;
      }).join("   ·   ");
      const scores = makeText(row, 11.5, 0xd8c6f0, "700", { letterSpacing: 0.3 });
      scores.anchor.set(0.5, 0);
      scores.position.set(x + w / 2, ty + (isNewBest ? 2 : 4));
      this.content.addChild(scores);
    }
    return trayH;
  }

  /** Clean arcade Title screen: painted res:2 logo + 4 minimal main items + focused Play/Trophies/Controls/Settings sub-screens. */
  showTitle(progress = null, selectedChapter = 1, opts = {}) {
    this.visible = true;
    this.mode = "title";
    const screen = opts.screen ?? "main";
    const difficulty = opts.difficulty ?? progress?.difficulty ?? "normal";
    const hero = opts.hero ?? progress?.hero ?? "davo";
    const playMode = opts.playMode ?? "story";
    const heroCfg = getHero(hero);

    if (screen === "trophies" || screen === "moves" || screen === "settings" || (screen === "pad" && opts.padInfo)) {
      this.resetContent(0.68);
      const cardW = screen === "settings" ? 540 : (screen === "pad" ? 740 : 668);
      const cardH = screen === "trophies" ? 454 : (screen === "pad" ? 456 : (screen === "settings" ? (opts.onTogglePad ? 386 : 332) : 410));
      const cardX = (W - cardW) / 2;
      const cardY = Math.round((H - cardH) / 2);
      const cardG = new Graphics();
      drawCard(cardG, cardX, cardY, cardW, cardH, 0xe89a38);
      this.content.addChild(cardG);

      if (screen === "trophies") {
        this.addTrophiesModal(cardX, cardY, cardW, cardH, progress, () => opts.onSetScreen?.("main"));
      } else if (screen === "moves") {
        this.addMovesGrid(cardX + 24, cardY + 24, cardW - 48, 296);
        const closeBtn = new UIButton({
          label: t("backBtn"),
          x: W / 2 - 110,
          y: cardY + cardH - 64,
          width: 220,
          height: 44,
          variant: "primary",
          fontSize: 15.5,
          onClick: () => opts.onSetScreen?.("main"),
        });
        this.registerNav(closeBtn);
        this.setFocusIndex(0);
        this.content.addChild(closeBtn);
      } else if (screen === "pad") {
        this.addPadModal(cardX, cardY, cardW, cardH, opts.padInfo, () => opts.onClosePad?.(), opts.onNewPadCode);
      } else {
        this.addSettingsModal(cardX, cardY, cardW, cardH, { ...opts, onClose: () => opts.onSetScreen?.("main") });
      }
      return;
    }

    // Main screen & Fight Setup keep live Kond Street + standing hero(es) completely vivid on the right
    this.resetContent(0, { useScrim: true });
    this.addMinimalLangStrip(W - 24, 18, opts.onChangeLang);

    // Subtle right-side hero ground nameplate(s) underneath the live standing fighter(s)
    if (opts.showHeroBadge !== false) {
      const hi = heroInfo(hero);
      const hero2 = opts.hero2 ?? "davo";
      if (playMode === "coop" || playMode === "duel") {
        const p1X = 690, p2X = 838, plateY = 486;
        const p1Ready = Boolean(opts.readyP1);
        const p2Ready = Boolean(opts.readyP2);
        const p1G = new Graphics();
        p1G.roundRect(p1X - 66, plateY, 132, 36, 9).fill({ color: p1Ready ? 0x132b1c : 0x120b20, alpha: 0.86 });
        p1G.roundRect(p1X - 66, plateY, 132, 36, 9).stroke({ width: p1Ready ? 1.8 : 1.3, color: p1Ready ? 0x7ef3a8 : 0xffd98a, alpha: 0.9 });
        const hn1 = makeText(`P1 · ${hi.name}`, 11.5, 0xfff6dc, "900", { letterSpacing: 1.2 });
        hn1.anchor.set(0.5, 0);
        hn1.position.set(p1X, plateY + 4);
        const ht1 = makeText(p1Ready ? t("readyTag") : hi.tag, 9, p1Ready ? 0x7ef3a8 : 0xffd98a, "800", { letterSpacing: 0.6 });
        ht1.anchor.set(0.5, 0);
        ht1.position.set(p1X, plateY + 20);

        const p2G = new Graphics();
        p2G.roundRect(p2X - 66, plateY, 132, 36, 9).fill({ color: p2Ready ? 0x132b1c : 0x200c14, alpha: 0.86 });
        p2G.roundRect(p2X - 66, plateY, 132, 36, 9).stroke({ width: p2Ready ? 1.8 : 1.3, color: p2Ready ? 0x7ef3a8 : 0xff5a52, alpha: 0.9 });
        const hi2 = heroInfo(hero2);
        const p2Label = hero2 === "davo" ? `P2 · ${t("p2Name")}` : `P2 · ${hi2.name}`;
        const hn2 = makeText(p2Label, 11.5, 0xffd8d4, "900", { letterSpacing: 1.2 });
        hn2.anchor.set(0.5, 0);
        hn2.position.set(p2X, plateY + 4);
        const ht2 = makeText(p2Ready ? t("readyTag") : hi2.tag, 9, p2Ready ? 0x7ef3a8 : 0xff8a82, "800", { letterSpacing: 0.6 });
        ht2.anchor.set(0.5, 0);
        ht2.position.set(p2X, plateY + 20);
        this.content.addChild(p1G, hn1, ht1, p2G, hn2, ht2);
      } else {
        const plateX = 745, plateY = 486;
        const plateG = new Graphics();
        plateG.roundRect(plateX - 78, plateY, 156, 36, 9).fill({ color: 0x120b20, alpha: 0.78 });
        plateG.roundRect(plateX - 78, plateY, 156, 36, 9).stroke({ width: 1.2, color: heroCfg.accent ?? 0xffd98a, alpha: 0.75 });
        const hn = makeText(hi.name, 12.5, 0xfff6dc, "900", { letterSpacing: 1.6 });
        hn.anchor.set(0.5, 0);
        hn.position.set(plateX, plateY + 4);
        const ht = makeText(hi.tag, 9.5, heroCfg.accent ?? 0xffd98a, "700", { letterSpacing: 0.6 });
        ht.anchor.set(0.5, 0);
        ht.position.set(plateX, plateY + 20);
        this.content.addChild(plateG, hn, ht);
      }
    }

    // PLAY SETUP sub-screen: clean left-side panel leaving the live fighter visible on the right
    if (screen === "play") {
      const setupFocus = opts.setupFocus ?? 5;
      const hero2 = opts.hero2 ?? "davo";
      const mutators = Array.isArray(opts.mutators) ? opts.mutators : [];
      const mutCursor = opts.mutatorCursor ?? 0;
      const cardX = 34, cardY = 18, cardW = 540, cardH = 504;
      const cardG = new Graphics();
      const cardTrim = playMode === "duel" ? 0xff5a52 : (playMode === "cascade" ? 0x7ac8ff : 0xe89a38);
      drawCard(cardG, cardX, cardY, cardW, cardH, cardTrim);
      this.content.addChild(cardG);

      const hdr = makeText(t("playSetupTitle"), 18.5, 0xffd98a, "900", { align: "left", letterSpacing: 1.8 });
      hdr.position.set(cardX + 24, cardY + 12);
      this.content.addChild(hdr);

      const innerX = cardX + 22;
      const innerW = cardW - 44;

      // Row 0: Spacious 3×2 Mode Grid (Story | 2P Co-op | 1v1 Duel / Night Yard | Boss Rush | Dojo)
      const modeLbl = makeText(t("selectMode"), 10, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
      modeLbl.position.set(innerX + 2, cardY + 40);
      this.content.addChild(modeLbl);
      const modes = [
        { id: "story", label: t("modeCampaign") },
        { id: "coop", label: t("coopBtn") },
        { id: "duel", label: t("duelBtn") },
        { id: "cascade", label: t("cascadeBtn") },
        { id: "rush", label: t("bossRushBtn") },
        { id: "training", label: t("trainingBtn") },
      ];
      const mGapX = 8, mGapY = 6;
      const mW = Math.floor((innerW - mGapX * 2) / 3);
      modes.forEach((m, idx) => {
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const active = playMode === m.id;
        const btn = new UIButton({
          label: m.label,
          x: innerX + col * (mW + mGapX),
          y: cardY + 55 + row * (30 + mGapY),
          width: mW,
          height: 30,
          radius: 8,
          variant: "chip",
          fontSize: 10.5,
          active,
          onClick: () => opts.onSelectMode?.(m.id),
        });
        if (setupFocus === 0 && active) btn.setFocused(true);
        this.content.addChild(btn);
      });

      // Row 1: Fighter P1 (3 chips with real res:2 hero portrait thumbnails)
      const heroLbl = makeText(t("selectHero"), 10, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
      heroLbl.position.set(innerX + 2, cardY + 127);
      const heroTag = makeText(heroInfo(hero).tag, 10.5, heroCfg.accent ?? 0xffd98a, "800", { align: "right", letterSpacing: 0.6 });
      heroTag.anchor.set(1, 0);
      heroTag.position.set(innerX + innerW - 2, cardY + 126);
      this.content.addChild(heroLbl, heroTag);

      const hGap = 10;
      const hW = Math.floor((innerW - hGap * 2) / 3);
      HERO_IDS.forEach((id, idx) => {
        const active = id === hero;
        const hi = heroInfo(id);
        const hDef = getHero(id);
        const btn = new UIButton({
          label: hi.name,
          x: innerX + idx * (hW + hGap),
          y: cardY + 142,
          width: hW,
          height: 36,
          radius: 9,
          variant: "chip",
          fontSize: 12.2,
          active,
          onClick: () => opts.onSelectHero?.(id),
        });
        const pTex = textureManager.textures.portraits?.[hDef.portraitKey];
        if (pTex) {
          const frame = new Graphics();
          frame.roundRect(-hW / 2 + 6, -12, 24, 24, 5).fill({ color: 0x120a20 });
          frame.roundRect(-hW / 2 + 6, -12, 24, 24, 5).stroke({ width: 1.3, color: active ? (hDef.accent ?? 0xffd98a) : 0x5d4880 });
          const sp = new Sprite(pTex);
          sp.anchor.set(0.5);
          sp.width = 20;
          sp.height = 20;
          sp.position.set(-hW / 2 + 18, 0);
          btn.addChild(frame, sp);
          btn.labelText.x = 12;
        }
        if (setupFocus === 1 && active) btn.setFocused(true);
        this.content.addChild(btn);
      });

      // Row 2: P2 Fighting Style in 1v1 Duel OR Chapter Selector in Campaign/Co-op/Yard
      if (playMode === "duel") {
        const p2Lbl = makeText(t("p2StyleLabel"), 10, 0xff8a82, "800", { align: "left", letterSpacing: 1.5 });
        p2Lbl.position.set(innerX + 2, cardY + 186);
        const ds = progress?.duelStats;
        if (ds && (ds.p1Wins > 0 || ds.p2Wins > 0)) {
          const tally = makeText(t("duelLifetime", { p1: ds.p1Wins, p2: ds.p2Wins }), 10, 0xffd98a, "800", { align: "right", letterSpacing: 0.5 });
          tally.anchor.set(1, 0);
          tally.position.set(innerX + innerW - 2, cardY + 186);
          this.content.addChild(tally);
        }
        this.content.addChild(p2Lbl);
        HERO_IDS.forEach((id, idx) => {
          const active = id === hero2;
          const hi2 = heroInfo(id);
          const btn = new UIButton({
            label: `${hi2.name}`,
            subLabel: hi2.tag,
            x: innerX + idx * (hW + hGap),
            y: cardY + 201,
            width: hW,
            height: 38,
            radius: 9,
            variant: "chip",
            fontSize: 11.5,
            active,
            onClick: () => opts.onSelectHero2?.(id),
          });
          if (setupFocus === 2 && active) btn.setFocused(true);
          this.content.addChild(btn);
        });
      } else {
        const chapterEnabled = playMode === "story" || playMode === "coop";
        const chLbl = makeText(t("selectChapter"), 10, chapterEnabled ? 0xb8a3d8 : 0x6f5e8f, "800", { align: "left", letterSpacing: 1.5 });
        chLbl.position.set(innerX + 2, cardY + 186);
        this.content.addChild(chLbl);
        if (playMode === "cascade" && progress?.cascadeBest?.wave > 0) {
          const cb = progress.cascadeBest;
          const cbTxt = makeText(t("cascadeBestLine", { wave: cb.wave, score: cb.score }), 10, 0x7ac8ff, "800", { align: "right", letterSpacing: 0.6 });
          cbTxt.anchor.set(1, 0);
          cbTxt.position.set(innerX + innerW - 2, cardY + 186);
          this.content.addChild(cbTxt);
        }
        const unlocked = progress?.unlockedChapter ?? 1;
        for (let ch = 1; ch <= 3; ch++) {
          const locked = ch > unlocked;
          const selected = ch === selectedChapter;
          const btn = new UIButton({
            label: `${ch}. ${chapterName(ch)}`,
            subLabel: locked ? t("lockedTag") : "",
            x: innerX + (ch - 1) * (hW + hGap),
            y: cardY + 201,
            width: hW,
            height: 38,
            radius: 9,
            variant: "chip",
            fontSize: 11.8,
            active: chapterEnabled && selected && !locked,
            disabled: !chapterEnabled || locked,
            onClick: () => opts.onSelectChapter?.(ch),
          });
          if (chapterEnabled && setupFocus === 2 && selected && !locked) btn.setFocused(true);
          this.content.addChild(btn);
        }
      }

      // Row 3: Difficulty (or P2 Style in 2P Co-op? Keep Difficulty for AI modes, show P2 Style neatly in Coop!)
      const diffEnabled = playMode !== "training" && playMode !== "duel";
      const diffLbl = makeText(t("selectDifficulty"), 10, diffEnabled ? 0xb8a3d8 : 0x6f5e8f, "800", { align: "left", letterSpacing: 1.5 });
      diffLbl.position.set(innerX + 2, cardY + 247);
      this.content.addChild(diffLbl);
      DIFFICULTY_IDS.forEach((id, idx) => {
        const active = id === difficulty;
        const btn = new UIButton({
          label: difficultyName(id),
          x: innerX + idx * (hW + hGap),
          y: cardY + 262,
          width: hW,
          height: 32,
          radius: 8,
          variant: "chip",
          fontSize: 11.8,
          active: diffEnabled && active,
          disabled: !diffEnabled,
          onClick: () => opts.onSelectDifficulty?.(id),
        });
        if (diffEnabled && setupFocus === 3 && active) btn.setFocused(true);
        this.content.addChild(btn);
      });

      // Row 4: Toggleable Run Mutators (RAIN | TURBO | 2× BOSS | WEAPONS) + Score Multiplier
      const mutEnabled = playMode !== "training";
      const mutMul = computeMutatorScoreMul(mutators);
      const mutLbl = makeText(t("mutatorsLabel"), 10, mutEnabled ? 0xb8a3d8 : 0x6f5e8f, "800", { align: "left", letterSpacing: 1.5 });
      mutLbl.position.set(innerX + 2, cardY + 302);
      this.content.addChild(mutLbl);
      if (mutEnabled && mutMul > 1 && playMode !== "duel") {
        const bonusTxt = makeText(t("mutatorsBonus", { mul: mutMul.toFixed(2) }), 10.5, 0xffe14a, "900", { align: "right", letterSpacing: 0.8 });
        bonusTxt.anchor.set(1, 0);
        bonusTxt.position.set(innerX + innerW - 2, cardY + 301);
        this.content.addChild(bonusTxt);
      }
      const mutGap = 8;
      const mutW = Math.floor((innerW - mutGap * 3) / 4);
      MUTATOR_IDS.forEach((id, idx) => {
        const active = mutators.includes(id);
        const disabled = !mutEnabled || (playMode === "duel" && id === "doubleBoss");
        const btn = new UIButton({
          label: mutatorName(id),
          x: innerX + idx * (mutW + mutGap),
          y: cardY + 317,
          width: mutW,
          height: 30,
          radius: 8,
          variant: "chip",
          fontSize: 10.2,
          active: !disabled && active,
          disabled,
          onClick: () => opts.onToggleMutator?.(id),
        });
        if (!disabled && setupFocus === 4 && idx === mutCursor) btn.setFocused(true);
        this.content.addChild(btn);
      });

      if ((playMode === "coop" || playMode === "duel" || playMode === "cascade") && opts.onTogglePad) {
        const cnt = opts.padInfo?.connectedCount ?? (opts.padInfo?.isPhoneConnected ? 1 : 0);
        const padBtn = new UIButton({
          label: t("padBtnDual", { n: cnt }),
          x: innerX,
          y: cardY + 360,
          width: innerW,
          height: 34,
          radius: 9,
          variant: "secondary",
          fontSize: 12.2,
          active: cnt > 0,
          onClick: () => opts.onTogglePad?.(true, "play"),
        });
        this.content.addChild(padBtn);
      }

      const startBtn = new UIButton({
        label: t("startFightBtn"),
        x: innerX,
        y: cardY + cardH - 58,
        width: 318,
        height: 44,
        radius: 12,
        variant: (playMode === "rush" || playMode === "duel") ? "accent" : "primary",
        fontSize: 16,
        onClick: () => opts.onLaunch?.(),
      });
      startBtn.setFocused(setupFocus === 5);
      this.playBtn = startBtn;

      const backBtn = new UIButton({
        label: t("backBtn"),
        x: innerX + 332,
        y: cardY + cardH - 58,
        width: innerW - 332,
        height: 44,
        radius: 12,
        variant: "secondary",
        fontSize: 13.5,
        onClick: () => opts.onSetScreen?.("main"),
      });
      this.content.addChild(startBtn, backBtn);
      return;
    }

    // MAIN TITLE SCREEN — Iconic Painted Logo + 4 Clean Arcade Menu Items
    const logoTex = textureManager.textures.logo;
    if (logoTex) {
      const logo = new Sprite(logoTex);
      logo.anchor.set(0.5);
      const targetW = 356;
      const sc = targetW / logoTex.width;
      logo.scale.set(sc);
      logo.position.set(228, 122);
      this.titleHero = logo;
      this.titleBig = logo;
      this.titleHeroBaseY = 122;
      this.content.addChild(logo);
    } else {
      const fallback = makeText(t("gameTitle"), 46, 0xffd98a, "900", { align: "left", letterSpacing: 3 });
      fallback.position.set(54, 72);
      this.titleHero = fallback;
      this.titleBig = fallback;
      this.titleHeroBaseY = 72;
      this.content.addChild(fallback);
    }

    const subBar = new Graphics();
    subBar.roundRect(54, 224, 26, 3, 1.5).fill({ color: 0xffe14a, alpha: 0.95 });
    const tagline = makeText(t("gameSubtitle"), 11.5, 0xe4d4f7, "800", { align: "left", letterSpacing: 2.2 });
    tagline.position.set(90, 217);
    this.content.addChild(subBar, tagline);

    const menuIndex = opts.menuIndex ?? 0;
    const trophyDone = countUnlocked(progress?.achievements);
    const items = [
      { label: t("play"), onClick: () => opts.onSetScreen?.("play") },
      { label: t("trophiesBtn"), badge: `${trophyDone}/${ACHIEVEMENTS.length}`, onClick: () => opts.onSetScreen?.("trophies") },
      { label: t("controlsBtn"), onClick: () => opts.onSetScreen?.("moves") },
      { label: t("settingsBtn"), onClick: () => opts.onSetScreen?.("settings") },
    ];
    items.forEach((item, idx) => {
      const row = this.addArcadeMenuItem({
        label: item.label,
        badge: item.badge ?? "",
        x: 52,
        y: 256 + idx * 46,
        width: 332,
        height: 40,
        focused: menuIndex === idx,
        onClick: item.onClick,
        onHover: () => opts.onHoverMenu?.(idx),
      });
      if (idx === 0) this.playBtn = row;
    });

    const best = progress?.highScores?.[0];
    const rushBest = progress?.bossRushBest?.[difficulty];
    if (best || rushBest) {
      const parts = [];
      if (best) {
        const rankBadge = best.rank ? ` · ${t("rankLabel")} ${best.rank}` : "";
        parts.push(`${t("bestScore", { score: best.score, wave: best.wave })}${rankBadge}`);
      }
      if (rushBest) {
        parts.push(t("bossRushBest", { time: formatSpeedrunTime(rushBest.timeTenths * 6) }));
      }
      const recTxt = makeText(parts.join("   |   "), 11.5, 0xffd98a, "800", { align: "left", letterSpacing: 0.6 });
      recTxt.position.set(54, 476);
      this.content.addChild(recTxt);
    }

    const hintTxt = makeText("↑↓  ·  ENTER", 10, 0x9b8ab8, "700", { align: "left", letterSpacing: 1.6 });
    hintTxt.position.set(54, 502);
    this.content.addChild(hintTxt);
  }

  showPause(muted, musicMuted = false, opts = {}) {
    this.visible = true;
    this.mode = "pause";
    this.resetContent(0.68);

    const cardW = opts.showPad ? 740 : 668;
    const cardH = opts.showPad ? 456 : 442;
    const cardX = (W - cardW) / 2, cardY = Math.round((H - cardH) / 2);
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, opts.showPad ? 0xe89a38 : 0xc9a0ff);
    this.content.addChild(g);

    if (opts.showPad && opts.padInfo) {
      this.addPadModal(cardX, cardY, cardW, cardH, opts.padInfo, () => opts.onTogglePad?.(false), opts.onNewPadCode);
      return;
    }

    const title = makeText(t("paused"), 40, 0xffd98a, "900", { letterSpacing: 2.5 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 18);
    this.titleBig = title;
    this.content.addChild(title);

    if (opts.onTogglePad) {
      const cnt = opts.padInfo?.connectedCount ?? (opts.padInfo?.isPhoneConnected ? 1 : 0);
      const padBtn = new UIButton({
        label: cnt > 0 ? t("padBtnDual", { n: cnt }) : t("padBtn"),
        x: cardX + cardW - 172,
        y: cardY + 22,
        width: 150,
        height: 34,
        radius: 9,
        variant: "chip",
        fontSize: 11,
        active: cnt > 0,
        onClick: () => opts.onTogglePad?.(true),
      });
      this.content.addChild(padBtn);
    }

    // Main action buttons
    const btnY = cardY + 78;
    const btnW = 194, btnH = 44, gap = 14;
    const startX = W / 2 - (3 * btnW + 2 * gap) / 2;
    const resumeBtn = this.registerNav(new UIButton({
      label: t("continueBtn"),
      x: startX,
      y: btnY,
      width: btnW,
      height: btnH,
      variant: "primary",
      fontSize: 14,
      onClick: () => opts.onResume?.(),
    }));
    const restartBtn = this.registerNav(new UIButton({
      label: t("restartBtn"),
      x: startX + (btnW + gap),
      y: btnY,
      width: btnW,
      height: btnH,
      variant: "secondary",
      fontSize: 14,
      onClick: () => opts.onRestart?.(),
    }));
    const menuBtn = this.registerNav(new UIButton({
      label: t("menuBtn"),
      x: startX + 2 * (btnW + gap),
      y: btnY,
      width: btnW,
      height: btnH,
      variant: "secondary",
      fontSize: 14,
      onClick: () => opts.onTitle?.(),
    }));
    this.content.addChild(resumeBtn, restartBtn, menuBtn);

    // Settings row: SFX Volume stepper, Music Volume stepper, and Language switcher
    const setY = cardY + 134;
    const sfxPct = Math.round((opts.volume ?? 1) * 100);
    const musPct = Math.round((opts.musicVolume ?? 0.55) * 100);

    const sfxBtn = this.registerNav(new UIButton({
      label: muted ? `${t("sfxVolLabel")}: OFF` : `${t("sfxVolLabel")} ${sfxPct}%`,
      x: cardX + 24,
      y: setY,
      width: 110,
      height: 32,
      radius: 8,
      variant: "chip",
      fontSize: 11,
      active: !muted,
      onClick: () => opts.onToggleMute?.(),
    }));
    const sfxDown = new UIButton({
      label: "−", x: cardX + 138, y: setY, width: 28, height: 32, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => opts.onStepVolume?.(-0.1),
    });
    const sfxUp = new UIButton({
      label: "+", x: cardX + 170, y: setY, width: 28, height: 32, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => opts.onStepVolume?.(0.1),
    });

    const musicBtn = this.registerNav(new UIButton({
      label: musicMuted ? `${t("musicVolLabel")}: OFF` : `${t("musicVolLabel")} ${musPct}%`,
      x: cardX + 210,
      y: setY,
      width: 120,
      height: 32,
      radius: 8,
      variant: "chip",
      fontSize: 11,
      active: !musicMuted,
      onClick: () => opts.onToggleMusic?.(),
    }));
    const musDown = new UIButton({
      label: "−", x: cardX + 334, y: setY, width: 28, height: 32, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => opts.onStepMusicVolume?.(-0.1),
    });
    const musUp = new UIButton({
      label: "+", x: cardX + 366, y: setY, width: 28, height: 32, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => opts.onStepMusicVolume?.(0.1),
    });

    this.content.addChild(sfxBtn, sfxDown, sfxUp, musicBtn, musDown, musUp);
    this.addLangBar(cardX + cardW - 134, setY, 70, 32, 6, opts.onChangeLang, { register: true });

    this.setFocusIndex(opts.focusIndex ?? 0);

    // Combat 2.0 Move List inset card
    this.addMovesGrid(cardX + 24, cardY + 184, cardW - 48, 232);
  }

  /** Displays the 1v1 Courtyard Duel match winner screen with round tally, portraits & rematch button. */
  showDuelResult(meta = {}, opts = {}) {
    this.visible = true;
    this.mode = "victory";
    this.resetContent(0.72);

    const winner = meta.duelWinner ?? 1;
    const isP1 = winner === 1;
    const cardW = 560, cardH = 382;
    const cardX = (W - cardW) / 2, cardY = Math.round((H - cardH) / 2);
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, isP1 ? 0xffe14a : 0xff5a52);
    this.content.addChild(g);

    const winLabel = isP1 ? t("duelP1Wins") : t("duelP2Wins");
    const title = makeText(winLabel, 38, isP1 ? 0xffe14a : 0xff7a70, "900", { letterSpacing: 2 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 24);
    this.titleBig = title;

    const p1Name = heroInfo(meta.heroId ?? "davo").name;
    const p2Name = meta.hero2Id && meta.hero2Id !== "davo" ? heroInfo(meta.hero2Id).name : t("p2Name");
    const scoreLine = makeText(
      `P1 ${p1Name}   ${meta.duelWins1 ?? 0}  —  ${meta.duelWins2 ?? 0}   ${p2Name} P2`,
      18, 0xfff6dc, "900", { letterSpacing: 1.2 },
    );
    scoreLine.anchor.set(0.5, 0);
    scoreLine.position.set(W / 2, cardY + 86);
    this.content.addChild(title, scoreLine);

    // Side-by-side P1 & P2 Winner/Runner-up portraits inside inset tray
    const trayG = new Graphics();
    drawInsetTray(trayG, cardX + 36, cardY + 128, cardW - 72, 118);
    this.content.addChild(trayG);

    const p1Key = getHero(meta.heroId ?? "davo").portraitKey ?? "davo";
    const cards = [
      { cx: W / 2 - 120, texKey: p1Key, label: `P1 · ${p1Name}`, won: isP1, border: isP1 ? 0xffe14a : 0x5d4880 },
      { cx: W / 2 + 120, texKey: "player2", label: `P2 · ${p2Name}`, won: !isP1, border: !isP1 ? 0xff5a52 : 0x5d4880 },
    ];
    for (const c of cards) {
      const fr = new Graphics();
      fr.roundRect(c.cx - 34, cardY + 140, 68, 68, 12).fill({ color: 0x160e26 });
      fr.roundRect(c.cx - 34, cardY + 140, 68, 68, 12).stroke({ width: c.won ? 2.6 : 1.4, color: c.border });
      this.content.addChild(fr);
      const tex = textureManager.textures.portraits?.[c.texKey];
      if (tex) {
        const sp = new Sprite(tex);
        sp.anchor.set(0.5);
        sp.width = 60;
        sp.height = 60;
        sp.position.set(c.cx, cardY + 174);
        sp.alpha = c.won ? 1 : 0.62;
        this.content.addChild(sp);
      }
      const nm = makeText(c.label, 12, c.won ? 0xffe49c : 0xa592c4, "800", { letterSpacing: 0.8 });
      nm.anchor.set(0.5, 0);
      nm.position.set(c.cx, cardY + 216);
      this.content.addChild(nm);
    }

    const ds = meta.duelStats;
    if (ds) {
      const lt = makeText(t("duelLifetime", { p1: ds.p1Wins ?? 0, p2: ds.p2Wins ?? 0 }), 12, 0xcab8e0, "800", { letterSpacing: 0.8 });
      lt.anchor.set(0.5, 0);
      lt.position.set(W / 2, cardY + 266);
      this.content.addChild(lt);
    }

    const btnY = cardY + 306;
    const rematchBtn = this.registerNav(new UIButton({
      label: t("duelRematch"),
      x: W / 2 - 208,
      y: btnY,
      width: 198,
      height: 48,
      variant: "primary",
      fontSize: 15.5,
      onClick: () => opts.onRematch?.(),
    }));
    const menuBtn = this.registerNav(new UIButton({
      label: t("menuBtn"),
      x: W / 2 + 10,
      y: btnY,
      width: 198,
      height: 48,
      variant: "secondary",
      fontSize: 15.5,
      onClick: () => opts.onTitle?.(),
    }));
    this.content.addChild(rematchBtn, menuBtn);
    this.setFocusIndex(opts.focusIndex ?? 0);
  }

  showGameOver(score, wave, meta = null, opts = {}) {
    this.visible = true;
    this.mode = "gameover";
    this.resetContent(0.72);

    const cardW = 620, cardH = 446;
    const cardX = (W - cardW) / 2, cardY = 46;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xe65040);
    this.content.addChild(g);

    const title = makeText(t("gameOver"), 42, 0xff7a6a, "900", { letterSpacing: 2 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 20);
    this.titleBig = title;

    const diffSuffix = meta?.difficulty ? `  ·  ${difficultyName(meta.difficulty)}` : "";
    const mutSuffix = (meta?.mutatorScoreMul ?? 1) > 1 ? `  ·  ×${meta.mutatorScoreMul.toFixed(2)}` : "";
    const subText = meta?.bossRush
      ? `${t("bossRushOverSub", { n: Math.max(1, meta.bossRushRound || 1), time: formatSpeedrunTime(meta.stats?.elapsedFrames ?? 0) })}${diffSuffix}${mutSuffix}`
      : (meta?.cascade
        ? `${t("cascadeBestLine", { wave, score })}${diffSuffix}${mutSuffix}`
        : `${t("gameOverSub", { score, wave })}${diffSuffix}${mutSuffix}`);
    const sub = makeText(subText, 16.5, 0xffd98a, "800");
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 78);

    const info = makeText(t("gameOverInfo"), 13.5, 0xcab8e0, "500");
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, cardY + 106);
    this.content.addChild(title, sub, info);

    let cursorY = cardY + 138;
    const statsH = this.addRunStatsTray(cardX + 34, cursorY, cardW - 68, meta);
    if (statsH > 0) cursorY += statsH + 10;
    const duelH = this.addCoopDuelStrip(cardX + 34, cursorY, cardW - 68, meta);
    if (duelH > 0) cursorY += duelH + 10;
    this.addLeaderboard(cardX + 34, cursorY, cardW - 68, meta?.progress, meta?.isNewBest, meta);

    const btnY = cardY + 372;
    const retryBtn = this.registerNav(new UIButton({
      label: t("restartBtn"),
      x: W / 2 - 218,
      y: btnY,
      width: 206,
      height: 48,
      variant: "primary",
      fontSize: 15.5,
      onClick: () => opts.onRestart?.(),
    }));
    const menuBtn = this.registerNav(new UIButton({
      label: t("menuBtn"),
      x: W / 2 + 12,
      y: btnY,
      width: 206,
      height: 48,
      variant: "secondary",
      fontSize: 15.5,
      onClick: () => opts.onTitle?.(),
    }));
    this.content.addChild(retryBtn, menuBtn);
    this.setFocusIndex(opts.focusIndex ?? 0);
  }

  showVictory(score, meta = null, opts = {}) {
    this.visible = true;
    this.mode = "victory";
    this.resetContent(0.68);

    const cardW = 648, cardH = 454;
    const cardX = (W - cardW) / 2, cardY = 42;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xffe14a);
    this.content.addChild(g);

    const isRush = Boolean(meta?.bossRush);
    const title = makeText(isRush ? t("bossRushVictory") : t("victory"), isRush ? 36 : 44, 0xffe14a, "900", { letterSpacing: 2.2 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 18);
    this.titleBig = title;

    const diffSuffix = meta?.difficulty ? `  ·  ${difficultyName(meta.difficulty)}` : "";
    const subText = isRush
      ? `${t("bossRushVictorySub", { time: formatSpeedrunTime(meta?.stats?.elapsedFrames ?? 0), score })}${diffSuffix}`
      : `${t("victorySub", { score })}${diffSuffix}`;
    const sub = makeText(subText, 17, 0x7ec850, "800");
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 76);

    const infoStr = isRush
      ? (meta?.isNewTimeBest ? t("newBestTime") : t("bossRushInfo"))
      : t("victoryInfo");
    const info = makeText(infoStr, 14, isRush && meta?.isNewTimeBest ? 0xffe14a : 0xe8dff5, isRush && meta?.isNewTimeBest ? "900" : "600");
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, cardY + 106);
    this.content.addChild(title, sub, info);

    let cursorY = cardY + 138;
    const statsH = this.addRunStatsTray(cardX + 34, cursorY, cardW - 68, meta);
    if (statsH > 0) cursorY += statsH + 10;
    const duelH = this.addCoopDuelStrip(cardX + 34, cursorY, cardW - 68, meta);
    if (duelH > 0) cursorY += duelH + 10;
    this.addLeaderboard(cardX + 34, cursorY, cardW - 68, meta?.progress, isRush ? false : meta?.isNewBest);

    const btnY = cardY + 380;
    if (isRush) {
      const restartBtn = this.registerNav(new UIButton({
        label: `↻  ${t("restartBtn")}`,
        x: W / 2 - 218,
        y: btnY,
        width: 206,
        height: 46,
        variant: "primary",
        fontSize: 15,
        onClick: () => opts.onRestart?.(),
      }));
      const menuBtn = this.registerNav(new UIButton({
        label: t("menuBtn"),
        x: W / 2 + 12,
        y: btnY,
        width: 206,
        height: 46,
        variant: "secondary",
        fontSize: 15,
        onClick: () => opts.onTitle?.(),
      }));
      this.content.addChild(restartBtn, menuBtn);
    } else {
      const btnW = 186, gap = 14;
      const startX = W / 2 - (3 * btnW + 2 * gap) / 2;

      const endlessBtn = this.registerNav(new UIButton({
        label: `∞  ${t("endlessBtn")}`,
        x: startX,
        y: btnY,
        width: btnW,
        height: 46,
        variant: "accent",
        fontSize: 13.5,
        onClick: () => opts.onEndless?.(),
      }));
      const restartBtn = this.registerNav(new UIButton({
        label: t("restartBtn"),
        x: startX + (btnW + gap),
        y: btnY,
        width: btnW,
        height: 46,
        variant: "primary",
        fontSize: 14,
        onClick: () => opts.onRestart?.(),
      }));
      const menuBtn = this.registerNav(new UIButton({
        label: t("menuBtn"),
        x: startX + 2 * (btnW + gap),
        y: btnY,
        width: btnW,
        height: 46,
        variant: "secondary",
        fontSize: 14,
        onClick: () => opts.onTitle?.(),
      }));
      this.content.addChild(endlessBtn, restartBtn, menuBtn);
    }
    this.setFocusIndex(opts.focusIndex ?? 0);
  }

  /** Between-chapter Kond Corner upgrade draft (choose 1 of 3 free; optional 2nd pick for coins). */
  showPerkDraft(offers = [], opts = {}) {
    this.visible = true;
    this.mode = "perk";
    this.resetContent(0.7);

    const coins = opts.coins ?? 0;
    const extraCost = opts.extraCost ?? 3;
    const freeTaken = Boolean(opts.freeTaken);
    const canBuyExtra = freeTaken && coins >= extraCost && offers.length > 0;

    const cardW = 756, cardH = 398;
    const cardX = (W - cardW) / 2, cardY = 68;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xffe14a);
    this.content.addChild(g);

    const title = makeText(t("perkTitle"), 32, 0xffe14a, "900", { letterSpacing: 2.2 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 18);
    this.titleBig = title;

    const subText = freeTaken
      ? t("perkSubtitleExtra", { coins, cost: extraCost })
      : t("perkSubtitle");
    const sub = makeText(subText, 13, freeTaken ? 0xffe14a : 0xe4d6fa, "700", { letterSpacing: 0.8 });
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 62);

    const coinPillG = new Graphics();
    const coinTxt = makeText(t("perkCoinsOwned", { coins }), 11.5, 0xffd98a, "800", { letterSpacing: 0.8 });
    coinTxt.anchor.set(1, 0.5);
    const cpW = Math.max(122, coinTxt.width + 24);
    coinPillG.roundRect(cardX + cardW - cpW - 20, cardY + 18, cpW, 28, 9).fill({ color: 0x261a0e, alpha: 0.9 });
    coinPillG.roundRect(cardX + cardW - cpW - 20, cardY + 18, cpW, 28, 9).stroke({ width: 1.4, color: 0xd4af37, alpha: 0.95 });
    coinTxt.position.set(cardX + cardW - 32, cardY + 32);
    this.content.addChild(title, sub, coinPillG, coinTxt);

    const ICONS = {
      ironFist: { glyph: "HK", color: 0xff9a44 },
      craftsman: { glyph: "CR", color: 0xe8cf9e },
      spark: { glyph: "SP", color: 0xffe14a },
      parryMaster: { glyph: "PR", color: 0x7ef3ff },
      alleyRunner: { glyph: "RN", color: 0x9fd8ff },
      ironBelly: { glyph: "HP", color: 0x7ec850 },
    };

    const count = offers.length;
    const itemW = 216, itemH = 204, gap = 18;
    const totalW = count * itemW + Math.max(0, count - 1) * gap;
    const startX = W / 2 - totalW / 2;
    const rowY = cardY + 96;

    offers.forEach((perkId, idx) => {
      const info = perkInfo(perkId);
      const ic = ICONS[perkId] ?? { glyph: "UP", color: 0xffd98a };
      const px = startX + idx * (itemW + gap);

      const box = new Graphics();
      drawInsetTray(box, px, rowY, itemW, itemH);
      box.roundRect(px + 12, rowY + 1, itemW - 24, 3, 2).fill({ color: ic.color, alpha: 0.92 });
      const cx = px + itemW / 2, cy = rowY + 42, r = 22;
      box.poly([cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy]).fill({ color: 0x1d1330, alpha: 0.96 });
      box.poly([cx, cy - r, cx + r, cy, cx, cy + r, cx - r, cy]).stroke({ width: 2, color: ic.color, alpha: 0.95 });
      this.content.addChild(box);

      const numBadge = makeText(`${idx + 1}`, 11, 0xb8a3d8, "900");
      numBadge.position.set(px + 10, rowY + 8);
      const glyph = makeText(ic.glyph, 15, ic.color, "900", { letterSpacing: 1 });
      glyph.anchor.set(0.5);
      glyph.position.set(cx, cy);

      const name = makeText(info.name, 13.5, 0xffffff, "900", { letterSpacing: 0.6, wordWrapWidth: itemW - 20 });
      name.anchor.set(0.5, 0);
      name.position.set(px + itemW / 2, rowY + 74);

      const desc = makeText(info.desc, 11, 0xd8c8f0, "600", {
        letterSpacing: 0.2, lineHeight: 16, wordWrapWidth: itemW - 24,
      });
      desc.anchor.set(0.5, 0);
      desc.position.set(px + itemW / 2, rowY + 102);

      const pickLabel = freeTaken ? t("perkCoinCost", { cost: extraCost }) : t("perkFree");
      const pickBtn = this.registerNav(new UIButton({
        label: pickLabel,
        x: px + 18,
        y: rowY + itemH - 44,
        width: itemW - 36,
        height: 34,
        radius: 9,
        variant: freeTaken ? "accent" : "primary",
        fontSize: 12.5,
        disabled: freeTaken && !canBuyExtra,
        onClick: () => opts.onPick?.(perkId),
      }));
      this.content.addChild(numBadge, glyph, name, desc, pickBtn);
    });

    if (freeTaken) {
      const contBtn = this.registerNav(new UIButton({
        label: t("continueBtn"),
        x: W / 2 - 120,
        y: cardY + cardH - 64,
        width: 240,
        height: 44,
        variant: "secondary",
        fontSize: 15,
        onClick: () => opts.onContinue?.(),
      }));
      this.content.addChild(contBtn);
    } else {
      const tip = makeText(t("perkHint"), 11.5, 0xb8a3d8, "700", { letterSpacing: 1 });
      tip.anchor.set(0.5);
      tip.position.set(W / 2, cardY + cardH - 36);
      this.content.addChild(tip);
    }

    const defaultFocus = freeTaken ? Math.max(0, this.navButtons.length - 1) : 0;
    this.setFocusIndex(opts.focusIndex ?? defaultFocus);
  }

  hide() {
    this.visible = false;
    this.mode = "hidden";
  }

  updateView(frame, mode) {
    if (!this.visible) return;
    if (mode === "title" && this.titleHero && !this.titleHero.destroyed) {
      this.titleHero.y = this.titleHeroBaseY + Math.sin(frame * 0.04) * 4;
    }
  }
}
