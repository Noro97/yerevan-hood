import { Container, Graphics, Rectangle, Sprite, Text, Texture } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { DIFFICULTY_IDS, HERO_IDS, MUTATOR_IDS, computeMutatorScoreMul, getHero } from "../data/combat.js";
import { formatSpeedrunTime, computeCoopMvp } from "../models/GameModel.js";
import { LANGS, LANG_LABELS, getLang, t, chapterName, difficultyName, perkInfo, heroInfo, heroTrait, modeDesc, mutatorName, achievementInfo, bossLabel } from "../core/i18n.js";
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

    // Every overlay is modal: the backdrop swallows clicks meant for the dialogue or HUD underneath.
    this.dim = new Graphics();
    this.dim.eventMode = "static";
    this.dim.hitArea = new Rectangle(0, 0, W, H);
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
    this.transT = 1;
    this.lastScreenKey = "";
  }

  /** Triggers a crisp ~140ms slide-and-fade entrance when switching between distinct screens/modals. */
  triggerTransition(screenKey) {
    if (screenKey && screenKey !== this.lastScreenKey) {
      const firstOpen = this.lastScreenKey === "";
      this.lastScreenKey = screenKey;
      this.transT = 0;
      this.content.alpha = firstOpen ? 0.35 : 0.12;
      this.content.y = 8;
    } else {
      this.transT = 1;
      this.content.alpha = 1;
      this.content.y = 0;
    }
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
    this.transT = 1;
    this.content.alpha = 1;
    this.content.y = 0;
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

  /** Draws a single beveled 3D arcade keycap badge (e.g. `WASD`, `J / Z`, `SPACE`) and returns its width. */
  drawKeycap(x, y, label, accent = 0xffe14a, minW = 54, h = 24) {
    const txt = makeText(label, 9.8, 0xfff6dc, "900", { letterSpacing: 0.6 });
    txt.anchor.set(0.5);
    const w = Math.max(minW, Math.ceil(txt.width + 18));
    const g = new Graphics();
    // 3D drop bevel
    g.roundRect(x, y + 2, w, h, 6).fill({ color: 0x07040e, alpha: 0.92 });
    // Keycap body
    g.roundRect(x, y, w, h, 6).fill({ color: 0x25193a, alpha: 0.96 });
    g.roundRect(x + 2, y + 1, w - 4, 2, 1).fill({ color: 0xffffff, alpha: 0.16 });
    g.roundRect(x, y, w, h, 6).stroke({ width: 1.3, color: accent, alpha: 0.72 });
    txt.position.set(x + w / 2, y + h / 2);
    this.content.addChild(g, txt);
    return w;
  }

  /** Renders a 2-tab visual keycap Controls & Special Combos modal (`kb` | `pad`). */
  addVisualMovesModal(cardX, cardY, cardW, cardH, { tab = "kb", onSelectTab = null, onClose = null } = {}) {
    const padX = 24;
    const innerX = cardX + padX;
    const innerW = cardW - padX * 2;

    // Header + Tab Switcher (KEYBOARD | PHONE / GAMEPAD)
    const hdr = makeText(t("movesTitle"), 17.5, 0xffd98a, "900", { align: "left", letterSpacing: 1.6 });
    hdr.position.set(innerX, cardY + 18);
    this.content.addChild(hdr);

    const tabW = 148, tabH = 30, tabGap = 8;
    const tabX = cardX + cardW - padX - (tabW * 2 + tabGap);
    const kbBtn = new UIButton({
      label: t("movesTabKb"),
      x: tabX,
      y: cardY + 14,
      width: tabW,
      height: tabH,
      radius: 8,
      variant: "chip",
      fontSize: 10.5,
      active: tab === "kb",
      onClick: () => onSelectTab?.("kb"),
    });
    const padBtn = new UIButton({
      label: t("movesTabPad"),
      x: tabX + tabW + tabGap,
      y: cardY + 14,
      width: tabW,
      height: tabH,
      radius: 8,
      variant: "chip",
      fontSize: 10.5,
      active: tab === "pad",
      onClick: () => onSelectTab?.("pad"),
    });
    this.content.addChild(kbBtn, padBtn);

    // 2×4 Keycap Bindings Inset Tray
    const gridY = cardY + 54;
    const gridH = 186;
    const gTray = new Graphics();
    drawInsetTray(gTray, innerX, gridY, innerW, gridH);
    this.content.addChild(gTray);

    const rows = tab === "pad" ? t("padKeycaps") : t("kbKeycaps");
    const colW = Math.floor((innerW - 28) / 2);
    const keyAccent = tab === "pad" ? 0x7ac8ff : 0xffe14a;
    rows.forEach(([keyLabel, desc], idx) => {
      const col = idx < 4 ? 0 : 1;
      const row = idx % 4;
      const rx = innerX + 14 + col * (colW + 10);
      const ry = gridY + 14 + row * 42;
      const capW = this.drawKeycap(rx, ry + 4, keyLabel, keyAccent, 86, 26);
      const dTxt = makeText(desc, 10.8, 0xeee6fa, "700", {
        align: "left", letterSpacing: 0.15, wordWrapWidth: Math.max(90, colW - capW - 14), lineHeight: 14,
      });
      dTxt.anchor.set(0, 0.5);
      dTxt.position.set(rx + capW + 10, ry + 17);
      this.content.addChild(dTxt);
    });

    // Bottom 2×2 Special Combos & Tech Tray
    const comboY = gridY + gridH + 12;
    const comboH = 114;
    const cTray = new Graphics();
    drawInsetTray(cTray, innerX, comboY, innerW, comboH);
    cTray.roundRect(innerX + 14, comboY + 1, innerW - 28, 2, 1).fill({ color: 0xe89a38, alpha: 0.85 });
    this.content.addChild(cTray);

    const cHdr = makeText(t("combosHeader"), 10, 0xffe14a, "900", { align: "left", letterSpacing: 1.4 });
    cHdr.position.set(innerX + 14, comboY + 9);
    this.content.addChild(cHdr);

    const tips = t("comboTips");
    tips.forEach(([tag, desc], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = innerX + 14 + col * (colW + 10);
      const ty = comboY + 30 + row * 40;
      const tagTxt = makeText(tag, 10, 0xffd98a, "900", { align: "left", letterSpacing: 0.7 });
      tagTxt.position.set(tx, ty);
      const descTxt = makeText(desc, 10, 0xd8c8f0, "600", { align: "left", letterSpacing: 0.15 });
      descTxt.position.set(tx, ty + 14);
      this.content.addChild(tagTxt, descTxt);
    });

    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 54,
      width: 220,
      height: 40,
      variant: "primary",
      fontSize: 14.5,
      onClick: () => onClose?.(),
    });
    this.registerNav(closeBtn);
    this.setFocusIndex(0);
    this.content.addChild(closeBtn);
  }

  /** Compact 2×2 special-tech strip shown at the bottom of the Pause card. */
  addCompactCombosBar(x, y, w, h) {
    const g = new Graphics();
    drawInsetTray(g, x, y, w, h);
    g.roundRect(x + 14, y + 1, w - 28, 2, 1).fill({ color: 0xe89a38, alpha: 0.75 });
    this.content.addChild(g);

    const hdr = makeText(t("combosHeader"), 9.8, 0xffe14a, "900", { align: "left", letterSpacing: 1.4 });
    hdr.position.set(x + 14, y + 8);
    this.content.addChild(hdr);

    const tips = t("comboTips");
    const colW = Math.floor((w - 32) / 2);
    tips.forEach(([tag, desc], idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const tx = x + 14 + col * (colW + 10);
      const ty = y + 26 + row * 32;
      const tagTxt = makeText(tag, 9.8, 0xffd98a, "900", { align: "left", letterSpacing: 0.6 });
      tagTxt.position.set(tx, ty);
      const descTxt = makeText(desc, 9.5, 0xd8c8f0, "600", { align: "left", letterSpacing: 0.12 });
      descTxt.position.set(tx, ty + 13);
      this.content.addChild(tagTxt, descTxt);
    });
  }

  /** Interactive 10-segment volume meter row (mute chip + clickable 10-bar meter + minus/plus). */
  addVolumeBarRow(x, y, w, { label, muted, volume, accent = 0xffe14a, onToggle, onSet, onStep }) {
    const pct = Math.round((volume ?? 0) * 100);
    const chipW = 104;
    const toggleBtn = new UIButton({
      label: muted ? `${label}: OFF` : label,
      x,
      y,
      width: chipW,
      height: 30,
      radius: 8,
      variant: "chip",
      fontSize: 10.5,
      active: !muted,
      onClick: () => onToggle?.(),
    });
    this.content.addChild(toggleBtn);

    const stepW = 26;
    const pctW = 38;
    const barsX = x + chipW + 10;
    const barsRight = x + w - stepW * 2 - pctW - 14;
    const barsW = Math.max(80, barsRight - barsX);
    const segs = 10;
    const segGap = 4;
    const segW = (barsW - segGap * (segs - 1)) / segs;
    const filled = muted ? 0 : Math.round((volume ?? 0) * segs);

    for (let i = 0; i < segs; i++) {
      const sx = barsX + i * (segW + segGap);
      const lit = i < filled;
      const seg = new Container();
      seg.position.set(sx, y + 3);
      seg.eventMode = "static";
      seg.cursor = "pointer";
      const sg = new Graphics();
      const segH = 12 + Math.round((i / (segs - 1)) * 12);
      const sy = 24 - segH;
      sg.rect(0, 0, segW, 24).fill({ color: 0x000000, alpha: 0.001 });
      sg.roundRect(0, sy, segW, segH, 2.5).fill({
        color: lit ? accent : 0x261a3b,
        alpha: lit ? 0.94 : 0.85,
      });
      if (lit) {
        sg.roundRect(0, sy, segW, 3, 1.5).fill({ color: 0xffffff, alpha: 0.3 });
      } else {
        sg.roundRect(0, sy, segW, segH, 2.5).stroke({ width: 1, color: 0x453263, alpha: 0.7 });
      }
      seg.addChild(sg);
      seg.on("pointertap", (e) => {
        e.stopPropagation();
        if (onSet) onSet((i + 1) / segs);
        else onStep?.((i + 1) / segs - (volume ?? 0));
      });
      this.content.addChild(seg);
    }

    const pctTxt = makeText(muted ? "0%" : `${pct}%`, 11, muted ? 0x7b6a99 : 0xfff0cc, "900", { align: "right", letterSpacing: 0.4 });
    pctTxt.anchor.set(1, 0.5);
    pctTxt.position.set(x + w - stepW * 2 - 12, y + 15);
    this.content.addChild(pctTxt);

    const minusBtn = new UIButton({
      label: "−", x: x + w - stepW * 2 - 4, y, width: stepW, height: 30, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => onStep?.(-0.1),
    });
    const plusBtn = new UIButton({
      label: "+", x: x + w - stepW, y, width: stepW, height: 30, radius: 7, variant: "secondary", fontSize: 15,
      onClick: () => onStep?.(0.1),
    });
    this.content.addChild(minusBtn, plusBtn);
    return toggleBtn;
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

  /** Top-right quick utility bar for Main Title & Fight Setup: Pads 0/2 pill + Audio toggle + Language pill. */
  addTitleTopBar(opts) {
    this.addMinimalLangStrip(W - 24, 18, opts.onChangeLang);

    // Quick Audio Mute pill with crisp vector speaker glyph (zero emojis)
    const muteX = W - 234;
    const muteY = 18;
    const muted = Boolean(opts.muted);
    const muteBtn = new Container();
    muteBtn.position.set(muteX, muteY);
    muteBtn.eventMode = "static";
    muteBtn.cursor = "pointer";
    const mg = new Graphics();
    const drawSpeaker = (hover) => {
      mg.clear();
      mg.roundRect(0, 0, 36, 28, 14).fill({ color: muted ? 0x24101c : 0x120b20, alpha: hover ? 0.92 : 0.76 });
      mg.roundRect(0, 0, 36, 28, 14).stroke({ width: 1.1, color: muted ? 0xd95858 : (hover ? 0xffe14a : 0x6f5899), alpha: 0.75 });
      const col = muted ? 0xff7a70 : (hover ? 0xffe14a : 0xe4d6fa);
      // Speaker cone
      mg.poly([10, 11, 14, 11, 19, 7.5, 19, 20.5, 14, 17, 10, 17]).fill(col);
      if (muted) {
        mg.moveTo(22, 10.5).lineTo(27.5, 17.5).stroke({ width: 1.8, color: 0xff6a5e, cap: "round" });
        mg.moveTo(27.5, 10.5).lineTo(22, 17.5).stroke({ width: 1.8, color: 0xff6a5e, cap: "round" });
      } else {
        const a0 = -0.7, a1 = 0.7;
        mg.moveTo(19.5 + Math.cos(a0) * 4.2, 14 + Math.sin(a0) * 4.2)
          .arc(19.5, 14, 4.2, a0, a1)
          .stroke({ width: 1.5, color: col, cap: "round" });
        const b0 = -0.65, b1 = 0.65;
        mg.moveTo(19.5 + Math.cos(b0) * 7.2, 14 + Math.sin(b0) * 7.2)
          .arc(19.5, 14, 7.2, b0, b1)
          .stroke({ width: 1.3, color: col, alpha: 0.7, cap: "round" });
      }
    };
    drawSpeaker(false);
    muteBtn.addChild(mg);
    muteBtn.on("pointerover", () => drawSpeaker(true));
    muteBtn.on("pointerout", () => drawSpeaker(false));
    muteBtn.on("pointertap", (e) => {
      e.stopPropagation();
      opts.onToggleMute?.();
    });
    this.content.addChild(muteBtn);

    // Quick Dual-Phone status pill (live P1 blue / P2 red connection dots — 1 click opens Dual QR!)
    if (opts.onTogglePad) {
      const p1On = Boolean(opts.padInfo?.p1?.isPhoneConnected ?? opts.padInfo?.isPhoneConnected);
      const p2On = Boolean(opts.padInfo?.p2?.isPhoneConnected);
      const cnt = (p1On ? 1 : 0) + (p2On ? 1 : 0);
      const padW = 114;
      const padX = muteX - padW - 8;
      const padBtn = new Container();
      padBtn.position.set(padX, muteY);
      padBtn.eventMode = "static";
      padBtn.cursor = "pointer";
      const pg = new Graphics();
      const lbl = makeText(t("padsShort", { n: cnt }), 10.2, cnt > 0 ? 0x7ef3a8 : 0xdccff0, "800", { align: "left", letterSpacing: 0.6 });
      lbl.anchor.set(0, 0.5);
      lbl.position.set(12, 14);
      const drawPadPill = (hover) => {
        pg.clear();
        pg.roundRect(0, 0, padW, 28, 14).fill({ color: cnt > 0 ? 0x112a1d : 0x120b20, alpha: hover ? 0.94 : 0.78 });
        pg.roundRect(0, 0, padW, 28, 14).stroke({ width: 1.1, color: cnt > 0 ? 0x45d47b : (hover ? 0xffe14a : 0x6f5899), alpha: 0.78 });
        // P1 (blue) & P2 (red) live connection indicator dots
        pg.circle(padW - 26, 14, 4).fill(p1On ? 0x52a8ff : 0x261d3a);
        pg.circle(padW - 26, 14, 4).stroke({ width: 1.1, color: p1On ? 0xa8d6ff : 0x5274b8 });
        pg.circle(padW - 14, 14, 4).fill(p2On ? 0xff5a52 : 0x261d3a);
        pg.circle(padW - 14, 14, 4).stroke({ width: 1.1, color: p2On ? 0xffb2ac : 0x994246 });
      };
      drawPadPill(false);
      padBtn.addChild(pg, lbl);
      padBtn.on("pointerover", () => drawPadPill(true));
      padBtn.on("pointerout", () => drawPadPill(false));
      padBtn.on("pointertap", (e) => {
        e.stopPropagation();
        try { sfx.unlock(); sfx.pickup(); } catch { /* ignore */ }
        opts.onTogglePad?.(true, opts.screen ?? "main");
      });
      this.content.addChild(padBtn);
    }
  }

  /** Renders a sleek translucent Fighter Specs card (HP / SPEED / POWER bars + trait) in the right twilight sky. */
  addHeroStatsCard(heroId, x = 612, y = 60, w = 324) {
    const cfg = getHero(heroId);
    const hi = heroInfo(heroId);
    const accent = cfg.accent ?? 0xffd98a;
    const h = 98;

    const g = new Graphics();
    g.roundRect(x, y, w, h, 12).fill({ color: 0x120b20, alpha: 0.8 });
    g.roundRect(x, y, w, h, 12).stroke({ width: 1.4, color: accent, alpha: 0.78 });
    g.roundRect(x + 14, y + 1, w - 28, 2.5, 1.2).fill({ color: accent, alpha: 0.92 });
    this.content.addChild(g);

    const nm = makeText(hi.name, 13.5, 0xfff6dc, "900", { align: "left", letterSpacing: 1.5 });
    nm.position.set(x + 14, y + 8);
    const tg = makeText(hi.tag.toUpperCase(), 9.5, accent, "900", { align: "right", letterSpacing: 1.1 });
    tg.anchor.set(1, 0);
    tg.position.set(x + w - 14, y + 11);
    this.content.addChild(nm, tg);

    // Normalized stat bars: HP (max 135), SPEED (max 1.25), POWER (max 1.3)
    const stats = [
      [t("statHp"), Math.min(1, cfg.hp / 135), 0x7ec850],
      [t("statSpd"), Math.min(1, cfg.speedMul / 1.25), 0x7ac8ff],
      [t("statPwr"), Math.min(1, cfg.powerMul / 1.3), 0xffb347],
    ];
    const barG = new Graphics();
    const labelW = 74;
    const barW = w - labelW - 34;
    stats.forEach(([lbl, frac, col], i) => {
      const ry = y + 30 + i * 16;
      const st = makeText(lbl, 9, 0xcab8e0, "800", { align: "left", letterSpacing: 0.9 });
      st.position.set(x + 14, ry - 1);
      this.content.addChild(st);
      const bx = x + 14 + labelW;
      barG.roundRect(bx, ry + 2, barW, 6.5, 3).fill({ color: 0x090512, alpha: 0.88 });
      barG.roundRect(bx, ry + 2, barW, 6.5, 3).stroke({ width: 0.9, color: 0x3f2d5e, alpha: 0.9 });
      barG.roundRect(bx + 1, ry + 3, Math.max(8, (barW - 2) * frac), 4.5, 2.2).fill(col);
      barG.roundRect(bx + 2, ry + 3, Math.max(4, (barW - 4) * frac), 1.6, 1).fill({ color: 0xffffff, alpha: 0.25 });
    });
    this.content.addChild(barG);

    const trait = makeText(heroTrait(heroId), 9.8, 0xe8dff5, "700", { align: "left", letterSpacing: 0.2 });
    trait.position.set(x + 14, y + 79);
    this.content.addChild(trait);
  }

  /** Renders the focused Settings modal (10-bar SFX/Music volume meters, Language, and Phone Pad pairing). */
  addSettingsModal(cardX, cardY, cardW, cardH, opts) {
    const hdr = makeText(t("settingsTitle"), 22, 0xffd98a, "900", { letterSpacing: 2 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 20);
    this.content.addChild(hdr);

    const trayX = cardX + 26, trayW = cardW - 52;
    const audioY = cardY + 64;
    const audioG = new Graphics();
    drawInsetTray(audioG, trayX, audioY, trayW, 114);
    this.content.addChild(audioG);

    const audioLbl = makeText(t("audioLabel"), 10, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
    audioLbl.position.set(trayX + 14, audioY + 10);
    this.content.addChild(audioLbl);

    this.addVolumeBarRow(trayX + 14, audioY + 32, trayW - 28, {
      label: t("sfxVolLabel"),
      muted: Boolean(opts.muted),
      volume: opts.volume ?? 1,
      accent: 0xffe14a,
      onToggle: opts.onToggleMute,
      onSet: opts.onSetVolume,
      onStep: opts.onStepVolume,
    });
    this.addVolumeBarRow(trayX + 14, audioY + 72, trayW - 28, {
      label: t("musicVolLabel"),
      muted: Boolean(opts.musicMuted),
      volume: opts.musicVolume ?? 0.55,
      accent: 0xc9a0ff,
      onToggle: opts.onToggleMusic,
      onSet: opts.onSetMusicVolume,
      onStep: opts.onStepMusicVolume,
    });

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

  /** Clean arcade Title screen: painted res:2 logo + quick top bar + context-aware Fight Setup + visual Moves/Settings/Trophies. */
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
      this.triggerTransition(`title:${screen}`);
      const cardW = screen === "settings" ? 592 : (screen === "pad" ? 740 : (screen === "moves" ? 740 : 668));
      const cardH = screen === "trophies" ? 454 : (screen === "pad" ? 456 : (screen === "moves" ? 448 : (opts.onTogglePad ? 386 : 332)));
      const cardX = (W - cardW) / 2;
      const cardY = Math.round((H - cardH) / 2);
      const cardG = new Graphics();
      drawCard(cardG, cardX, cardY, cardW, cardH, 0xe89a38);
      this.content.addChild(cardG);

      if (screen === "trophies") {
        this.addTrophiesModal(cardX, cardY, cardW, cardH, progress, () => opts.onSetScreen?.("main"));
      } else if (screen === "moves") {
        this.addVisualMovesModal(cardX, cardY, cardW, cardH, {
          tab: opts.movesTab ?? "kb",
          onSelectTab: opts.onSelectMovesTab,
          onClose: () => opts.onSetScreen?.("main"),
        });
      } else if (screen === "pad") {
        this.addPadModal(cardX, cardY, cardW, cardH, opts.padInfo, () => opts.onClosePad?.(), opts.onNewPadCode);
      } else {
        this.addSettingsModal(cardX, cardY, cardW, cardH, { ...opts, onClose: () => opts.onSetScreen?.("main") });
      }
      return;
    }

    // Main screen & Fight Setup keep live Kond Street / Yerevan Courtyard + standing hero(es) vivid on the right
    this.resetContent(0, { useScrim: true });
    this.triggerTransition(`title:${screen}`);
    this.addTitleTopBar({ ...opts, screen });

    // Right-side live hero ground nameplate(s) + twilight-sky Fighter Specs card (solo)
    const isTwoP = screen === "play" && (playMode === "coop" || playMode === "duel");
    if (isTwoP) {
      const hi = heroInfo(hero);
      const hero2 = opts.hero2 ?? "davo";
      const p1X = 690, p2X = 838, plateY = 486;
      const p1Ready = Boolean(opts.readyP1);
      const p2Ready = Boolean(opts.readyP2);

      const makePlate = (cx, title, sub, bgCol, strokeCol, titleCol, subCol, onClick) => {
        const box = new Container();
        box.position.set(cx - 66, plateY);
        box.eventMode = "static";
        box.cursor = "pointer";
        const g = new Graphics();
        g.roundRect(0, 0, 132, 36, 9).fill({ color: bgCol, alpha: 0.88 });
        g.roundRect(0, 0, 132, 36, 9).stroke({ width: 1.5, color: strokeCol, alpha: 0.92 });
        const hn = makeText(title, 11.2, titleCol, "900", { letterSpacing: 1.1 });
        hn.anchor.set(0.5, 0);
        hn.position.set(66, 4);
        const ht = makeText(sub, 8.8, subCol, "800", { letterSpacing: 0.5 });
        ht.anchor.set(0.5, 0);
        ht.position.set(66, 20);
        box.addChild(g, hn, ht);
        box.on("pointertap", (e) => {
          e.stopPropagation();
          onClick?.();
        });
        this.content.addChild(box);
      };

      makePlate(
        p1X, `P1 · ${hi.name}`, p1Ready ? t("readyTag") : `${hi.tag} · ↻`,
        p1Ready ? 0x132b1c : 0x120b20, p1Ready ? 0x7ef3a8 : 0xffd98a,
        0xfff6dc, p1Ready ? 0x7ef3a8 : 0xffd98a,
        () => opts.onCycleHero?.(1),
      );
      const hi2 = heroInfo(hero2);
      const p2Label = hero2 === "davo" ? `P2 · ${t("p2Name")}` : `P2 · ${hi2.name}`;
      makePlate(
        p2X, p2Label, p2Ready ? t("readyTag") : `${hi2.tag} · ↻`,
        p2Ready ? 0x132b1c : 0x200c14, p2Ready ? 0x7ef3a8 : 0xff5a52,
        0xffd8d4, p2Ready ? 0x7ef3a8 : 0xff8a82,
        () => opts.onCycleHero2?.(1),
      );
    } else {
      // Solo Setup shows rich HP/SPEED/POWER stats card in upper twilight sky; Main Title shows clean clickable nameplate
      if (screen === "play") {
        this.addHeroStatsCard(hero, 608, 58, 328);
      }
      const hi = heroInfo(hero);
      const plateX = 745, plateY = 482;
      const plate = new Container();
      plate.position.set(plateX - 90, plateY);
      plate.eventMode = "static";
      plate.cursor = "pointer";
      const plateG = new Graphics();
      plateG.roundRect(0, 0, 180, 40, 10).fill({ color: 0x120b20, alpha: 0.82 });
      plateG.roundRect(0, 0, 180, 40, 10).stroke({ width: 1.3, color: heroCfg.accent ?? 0xffd98a, alpha: 0.82 });
      const hn = makeText(hi.name, 12.5, 0xfff6dc, "900", { letterSpacing: 1.5 });
      hn.anchor.set(0.5, 0);
      hn.position.set(90, 4);
      const subStr = screen === "main" ? `${hi.tag}  ·  ${t("clickToCycle")}` : t("clickToCycle");
      const ht = makeText(subStr, 9, heroCfg.accent ?? 0xffd98a, "800", { letterSpacing: 0.5 });
      ht.anchor.set(0.5, 0);
      ht.position.set(90, 22);
      plate.addChild(plateG, hn, ht);
      plate.on("pointertap", (e) => {
        e.stopPropagation();
        opts.onCycleHero?.(1);
      });
      this.content.addChild(plate);
    }

    // CONTEXT-AWARE PLAY SETUP sub-screen: shows ONLY controls relevant to the selected mode (zero grey dead buttons!)
    if (screen === "play") {
      const setupFocus = opts.setupFocus ?? 5;
      const hero2 = opts.hero2 ?? "davo";
      const mutators = Array.isArray(opts.mutators) ? opts.mutators : [];
      const mutCursor = opts.mutatorCursor ?? 0;
      const cardX = 30, cardY = 18, cardW = 548, cardH = 504;
      const cardG = new Graphics();
      const cardTrim = playMode === "duel" ? 0xff5a52
        : playMode === "cascade" ? 0x7ac8ff
        : playMode === "rush" ? 0xff9a44
        : playMode === "training" ? 0x7ec850
        : 0xe89a38;
      drawCard(cardG, cardX, cardY, cardW, cardH, cardTrim);
      this.content.addChild(cardG);

      const hdr = makeText(t("playSetupTitle"), 18, 0xffd98a, "900", { align: "left", letterSpacing: 1.8 });
      hdr.position.set(cardX + 24, cardY + 12);
      this.content.addChild(hdr);

      const innerX = cardX + 22;
      const innerW = cardW - 44;

      // Row 0: Spacious 3×2 Mode Grid + crisp 1-line description of the active mode
      const modeLbl = makeText(t("selectMode"), 9.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
      modeLbl.position.set(innerX + 2, cardY + 38);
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
          y: cardY + 52 + row * (29 + mGapY),
          width: mW,
          height: 29,
          radius: 8,
          variant: "chip",
          fontSize: 10.5,
          active,
          onClick: () => opts.onSelectMode?.(m.id),
        });
        if (setupFocus === 0 && active) btn.setFocused(true);
        this.content.addChild(btn);
      });

      const descTxt = makeText(modeDesc(playMode), 10.2, 0xe8dff5, "600", { align: "left", letterSpacing: 0.2 });
      descTxt.position.set(innerX + 2, cardY + 120);
      this.content.addChild(descTxt);

      // Row 1: Fighter P1 Selector (always active, real res:2 portrait thumbnails)
      const heroLbl = makeText(t("selectHero"), 9.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
      heroLbl.position.set(innerX + 2, cardY + 142);
      const heroTag = makeText(heroInfo(hero).tag, 10, heroCfg.accent ?? 0xffd98a, "800", { align: "right", letterSpacing: 0.6 });
      heroTag.anchor.set(1, 0);
      heroTag.position.set(innerX + innerW - 2, cardY + 141);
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
          y: cardY + 157,
          width: hW,
          height: 36,
          radius: 9,
          variant: "chip",
          fontSize: 12,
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

      // Helper for Difficulty row (only drawn for AI modes)
      const drawDifficultyRow = (rowY) => {
        const diffLbl = makeText(t("selectDifficulty"), 9.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
        diffLbl.position.set(innerX + 2, rowY);
        this.content.addChild(diffLbl);
        DIFFICULTY_IDS.forEach((id, idx) => {
          const active = id === difficulty;
          const btn = new UIButton({
            label: difficultyName(id),
            x: innerX + idx * (hW + hGap),
            y: rowY + 14,
            width: hW,
            height: 32,
            radius: 8,
            variant: "chip",
            fontSize: 11.5,
            active,
            onClick: () => opts.onSelectDifficulty?.(id),
          });
          if (setupFocus === 3 && active) btn.setFocused(true);
          this.content.addChild(btn);
        });
      };

      // Helper for Mutators row (3 chips in Duel without 2x Boss, 4 chips in AI modes)
      const drawMutatorsRow = (rowY, ids, showBonus = true) => {
        const mutMul = computeMutatorScoreMul(mutators);
        const mutLbl = makeText(t("mutatorsLabel"), 9.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
        mutLbl.position.set(innerX + 2, rowY);
        this.content.addChild(mutLbl);
        if (showBonus && mutMul > 1) {
          const bonusTxt = makeText(t("mutatorsBonus", { mul: mutMul.toFixed(2) }), 10, 0xffe14a, "900", { align: "right", letterSpacing: 0.8 });
          bonusTxt.anchor.set(1, 0);
          bonusTxt.position.set(innerX + innerW - 2, rowY - 1);
          this.content.addChild(bonusTxt);
        }
        const mGap = 8;
        const mw = Math.floor((innerW - mGap * (ids.length - 1)) / ids.length);
        ids.forEach((id, idx) => {
          const active = mutators.includes(id);
          const btn = new UIButton({
            label: mutatorName(id),
            x: innerX + idx * (mw + mGap),
            y: rowY + 14,
            width: mw,
            height: 30,
            radius: 8,
            variant: "chip",
            fontSize: 10.2,
            active,
            onClick: () => opts.onToggleMutator?.(id),
          });
          if (setupFocus === 4 && idx === mutCursor) btn.setFocused(true);
          this.content.addChild(btn);
        });
      };

      const drawPadRow = (rowY) => {
        if (!opts.onTogglePad) return;
        const cnt = opts.padInfo?.connectedCount ?? (opts.padInfo?.isPhoneConnected ? 1 : 0);
        const padBtn = new UIButton({
          label: t("padBtnDual", { n: cnt }),
          x: innerX,
          y: rowY,
          width: innerW,
          height: 34,
          radius: 9,
          variant: "secondary",
          fontSize: 12,
          active: cnt > 0,
          onClick: () => opts.onTogglePad?.(true, "play"),
        });
        this.content.addChild(padBtn);
      };

      // --- CONTEXTUAL MIDDLE AREA (y = 202..424) ---
      if (playMode === "story" || playMode === "coop") {
        // Chapters 1..3 + Difficulty + Mutators (+ Pads in Co-op)
        const chLbl = makeText(t("selectChapter"), 9.5, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.5 });
        chLbl.position.set(innerX + 2, cardY + 202);
        this.content.addChild(chLbl);
        const unlocked = progress?.unlockedChapter ?? 1;
        for (let ch = 1; ch <= 3; ch++) {
          const locked = ch > unlocked;
          const selected = ch === selectedChapter;
          const btn = new UIButton({
            label: `${ch}. ${chapterName(ch)}`,
            subLabel: locked ? t("lockedTag") : "",
            x: innerX + (ch - 1) * (hW + hGap),
            y: cardY + 216,
            width: hW,
            height: 38,
            radius: 9,
            variant: "chip",
            fontSize: 11.5,
            active: selected && !locked,
            disabled: locked,
            onClick: () => opts.onSelectChapter?.(ch),
          });
          if (setupFocus === 2 && selected && !locked) btn.setFocused(true);
          this.content.addChild(btn);
        }
        drawDifficultyRow(cardY + 264);
        drawMutatorsRow(cardY + 320, MUTATOR_IDS, true);
        if (playMode === "coop") drawPadRow(cardY + 374);
      } else if (playMode === "duel") {
        // 1v1 DUEL: P2 Style + Lifetime Series Tally + 3 Duel Mutators (NO grey Difficulty / NO grey 2x Boss!) + Phones button
        const p2Lbl = makeText(t("p2StyleLabel"), 9.5, 0xff8a82, "800", { align: "left", letterSpacing: 1.5 });
        p2Lbl.position.set(innerX + 2, cardY + 204);
        const ds = progress?.duelStats;
        if (ds && (ds.p1Wins > 0 || ds.p2Wins > 0)) {
          const tally = makeText(t("duelLifetime", { p1: ds.p1Wins, p2: ds.p2Wins }), 10, 0xffd98a, "800", { align: "right", letterSpacing: 0.5 });
          tally.anchor.set(1, 0);
          tally.position.set(innerX + innerW - 2, cardY + 203);
          this.content.addChild(tally);
        }
        this.content.addChild(p2Lbl);
        HERO_IDS.forEach((id, idx) => {
          const active = id === hero2;
          const hi2 = heroInfo(id);
          const btn = new UIButton({
            label: hi2.name,
            subLabel: hi2.tag,
            x: innerX + idx * (hW + hGap),
            y: cardY + 219,
            width: hW,
            height: 40,
            radius: 9,
            variant: "chip",
            fontSize: 11.8,
            active,
            onClick: () => opts.onSelectHero2?.(id),
          });
          if (setupFocus === 2 && active) btn.setFocused(true);
          this.content.addChild(btn);
        });
        drawMutatorsRow(cardY + 276, MUTATOR_IDS.filter((id) => id !== "doubleBoss"), false);
        drawPadRow(cardY + 336);
        const duelCtrl = makeText(t("coopHint"), 9.2, 0xb8a3d8, "600", { align: "left", letterSpacing: 0.15, wordWrapWidth: innerW });
        duelCtrl.position.set(innerX + 2, cardY + 380);
        this.content.addChild(duelCtrl);
      } else if (playMode === "cascade") {
        // NIGHT YARD: Courtyard Best Record Card + Difficulty + Mutators + Phones
        const recY = cardY + 204;
        const recH = 54;
        const rTray = new Graphics();
        drawInsetTray(rTray, innerX, recY, innerW, recH);
        rTray.roundRect(innerX + 12, recY + 1, innerW - 24, 2, 1).fill({ color: 0x7ac8ff, alpha: 0.85 });
        this.content.addChild(rTray);
        const rHdr = makeText(t("yardRecordCard"), 9.5, 0x7ac8ff, "900", { align: "left", letterSpacing: 1.4 });
        rHdr.position.set(innerX + 14, recY + 9);
        const cb = progress?.cascadeBest;
        const rVal = cb?.wave > 0
          ? `${t("cascadeBestLine", { wave: cb.wave, score: cb.score })}${cb.rank ? `  ·  ${t("rankLabel")} ${cb.rank}` : ""}`
          : t("yardFirstRun");
        const rTxt = makeText(rVal, 12.2, cb?.wave > 0 ? 0xffe49c : 0xcab8e0, "800", { align: "left", letterSpacing: 0.4 });
        rTxt.position.set(innerX + 14, recY + 27);
        this.content.addChild(rHdr, rTxt);

        drawDifficultyRow(cardY + 268);
        drawMutatorsRow(cardY + 322, MUTATOR_IDS, true);
        drawPadRow(cardY + 376);
      } else if (playMode === "rush") {
        // BOSS RUSH: Boss Gauntlet Showcase (Gago -> Mado -> Sev Vacho portraits + Personal Best speedrun time!)
        const gY = cardY + 204;
        const gH = 74;
        const gTray = new Graphics();
        drawInsetTray(gTray, innerX, gY, innerW, gH);
        gTray.roundRect(innerX + 12, gY + 1, innerW - 24, 2, 1).fill({ color: 0xff9a44, alpha: 0.88 });
        this.content.addChild(gTray);
        const gHdr = makeText(t("bossGauntletTitle"), 9.5, 0xff9a44, "900", { align: "left", letterSpacing: 1.4 });
        gHdr.position.set(innerX + 14, gY + 8);
        const rb = progress?.bossRushBest?.[difficulty];
        const rbStr = rb ? t("bossRushBest", { time: formatSpeedrunTime(rb.timeTenths * 6) }) : t("rushNoRecord");
        const rbTxt = makeText(rbStr, 9.8, rb ? 0xffe14a : 0x9b8ab8, "800", { align: "right", letterSpacing: 0.5 });
        rbTxt.anchor.set(1, 0);
        rbTxt.position.set(innerX + innerW - 14, gY + 8);
        this.content.addChild(gHdr, rbTxt);

        const bosses = [
          { id: "gago", key: "gago" },
          { id: "mado", key: "mado" },
          { id: "vacho", key: "vacho" },
        ];
        const slotW = Math.floor((innerW - 28) / 3);
        bosses.forEach((b, i) => {
          const bx = innerX + 14 + i * slotW;
          const by = gY + 28;
          const pTex = textureManager.textures.portraits?.[b.key];
          const fr = new Graphics();
          fr.roundRect(bx, by, 34, 34, 7).fill({ color: 0x160d24 });
          fr.roundRect(bx, by, 34, 34, 7).stroke({ width: 1.4, color: i === 2 ? 0xff6a5e : 0xe89a38 });
          this.content.addChild(fr);
          if (pTex) {
            const sp = new Sprite(pTex);
            sp.anchor.set(0.5);
            sp.width = 30;
            sp.height = 30;
            sp.position.set(bx + 17, by + 17);
            this.content.addChild(sp);
          }
          const bn = makeText(`${i + 1}. ${bossLabel(b.id, b.id)}`, 10.5, 0xf6ecff, "800", { align: "left", letterSpacing: 0.5 });
          bn.anchor.set(0, 0.5);
          bn.position.set(bx + 42, by + 17);
          this.content.addChild(bn);
          if (i < 2) {
            const arr = makeText("▸", 12, 0xffd98a, "900");
            arr.anchor.set(0.5);
            arr.position.set(bx + slotW - 10, by + 17);
            this.content.addChild(arr);
          }
        });

        drawDifficultyRow(cardY + 290);
        drawMutatorsRow(cardY + 348, MUTATOR_IDS, true);
      } else {
        // DOJO (TRAINING): Clean focused Dojo Features Card — ZERO greyed-out controls!
        const dY = cardY + 210;
        const dH = 152;
        const dTray = new Graphics();
        drawInsetTray(dTray, innerX, dY, innerW, dH);
        dTray.roundRect(innerX + 14, dY + 1, innerW - 28, 2.5, 1.2).fill({ color: 0x7ec850, alpha: 0.9 });
        this.content.addChild(dTray);

        const dHdr = makeText(t("dojoCardTitle"), 11.5, 0x9ef078, "900", { align: "left", letterSpacing: 1.5 });
        dHdr.position.set(innerX + 18, dY + 14);
        this.content.addChild(dHdr);

        const feats = t("dojoFeatures");
        feats.forEach((line, idx) => {
          const ly = dY + 46 + idx * 32;
          const dot = new Graphics();
          dot.circle(innerX + 24, ly + 7, 3.5).fill(0x7ec850);
          const fTxt = makeText(line, 12, 0xf2ebfc, "700", { align: "left", letterSpacing: 0.25 });
          fTxt.position.set(innerX + 38, ly);
          this.content.addChild(dot, fTxt);
        });
      }

      const startBtn = new UIButton({
        label: t("startFightBtn"),
        x: innerX,
        y: cardY + cardH - 60,
        width: 326,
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
        x: innerX + 338,
        y: cardY + cardH - 60,
        width: innerW - 338,
        height: 44,
        radius: 12,
        variant: "secondary",
        fontSize: 13.5,
        onClick: () => opts.onSetScreen?.("main"),
      });
      this.content.addChild(startBtn, backBtn);
      return;
    }

    // MAIN TITLE SCREEN — Iconic Painted Logo + 4 Clean Arcade Menu Items + Unified Records Strip
    const logoTex = textureManager.textures.logo;
    if (logoTex) {
      const logo = new Sprite(logoTex);
      logo.anchor.set(0.5);
      const targetW = 356;
      const sc = targetW / logoTex.width;
      logo.scale.set(sc);
      logo.position.set(228, 120);
      this.titleHero = logo;
      this.titleBig = logo;
      this.titleHeroBaseY = 120;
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
    subBar.roundRect(54, 222, 26, 3, 1.5).fill({ color: 0xffe14a, alpha: 0.95 });
    const tagline = makeText(t("gameSubtitle"), 11.5, 0xe4d4f7, "800", { align: "left", letterSpacing: 2.2 });
    tagline.position.set(90, 215);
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
        y: 252 + idx * 45,
        width: 336,
        height: 40,
        focused: menuIndex === idx,
        onClick: item.onClick,
        onHover: () => opts.onHoverMenu?.(idx),
      });
      if (idx === 0) this.playBtn = row;
    });

    // Unified compact Records Pill (Campaign Best | Night Yard Best | 1v1 Duel Tally)
    const best = progress?.highScores?.[0];
    const yardBest = progress?.cascadeBest;
    const duelStats = progress?.duelStats;
    const recParts = [];
    if (best) {
      const rk = best.rank ? ` [${best.rank}]` : "";
      recParts.push(`${t("bestScore", { score: best.score, wave: best.wave })}${rk}`);
    }
    if (yardBest?.wave > 0) {
      recParts.push(t("cascadeBestLine", { wave: yardBest.wave, score: yardBest.score }));
    }
    if (duelStats && (duelStats.p1Wins > 0 || duelStats.p2Wins > 0)) {
      recParts.push(`1v1  P1 ${duelStats.p1Wins}—${duelStats.p2Wins} P2`);
    }
    if (recParts.length) {
      const recTxt = makeText(recParts.join("   ·   "), 10.5, 0xffd98a, "800", { align: "left", letterSpacing: 0.45 });
      recTxt.position.set(62, 468);
      const pillW = Math.min(540, Math.ceil(recTxt.width + 24));
      const recBg = new Graphics();
      recBg.roundRect(50, 461, pillW, 26, 8).fill({ color: 0x120b20, alpha: 0.78 });
      recBg.roundRect(50, 461, pillW, 26, 8).stroke({ width: 1, color: 0x6f5899, alpha: 0.55 });
      this.content.addChild(recBg, recTxt);
    }

    const hintTxt = makeText("↑↓  ·  ENTER  ·  P", 10, 0x9b8ab8, "700", { align: "left", letterSpacing: 1.6 });
    hintTxt.position.set(54, 498);
    this.content.addChild(hintTxt);
  }

  showPause(muted, musicMuted = false, opts = {}) {
    this.visible = true;
    this.mode = "pause";
    this.resetContent(0.68);
    const subKey = opts.showPad ? "pause:pad" : (opts.showMoves ? "pause:moves" : "pause:main");
    this.triggerTransition(subKey);

    const cardW = (opts.showPad || opts.showMoves) ? 740 : 684;
    const cardH = opts.showPad ? 456 : (opts.showMoves ? 448 : 420);
    const cardX = (W - cardW) / 2, cardY = Math.round((H - cardH) / 2);
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, opts.showPad ? 0xe89a38 : 0xc9a0ff);
    this.content.addChild(g);

    if (opts.showPad && opts.padInfo) {
      this.addPadModal(cardX, cardY, cardW, cardH, opts.padInfo, () => opts.onTogglePad?.(false), opts.onNewPadCode);
      return;
    }

    if (opts.showMoves) {
      this.addVisualMovesModal(cardX, cardY, cardW, cardH, {
        tab: opts.movesTab ?? "kb",
        onSelectTab: opts.onSelectMovesTab,
        onClose: () => opts.onToggleMoves?.(false),
      });
      return;
    }

    const title = makeText(t("paused"), 36, 0xffd98a, "900", { letterSpacing: 2.5 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 16);
    this.titleBig = title;
    this.content.addChild(title);

    // Main action row (navButtons[0..2] preserved for gamepad/Esc tests!)
    const padX = 24;
    const innerX = cardX + padX;
    const innerW = cardW - padX * 2;
    const btnY = cardY + 68;
    const gap = 12;
    const btnW = Math.floor((innerW - gap * 2) / 3);
    const resumeBtn = this.registerNav(new UIButton({
      label: t("continueBtn"),
      x: innerX,
      y: btnY,
      width: btnW,
      height: 42,
      variant: "primary",
      fontSize: 14,
      onClick: () => opts.onResume?.(),
    }));
    const restartBtn = this.registerNav(new UIButton({
      label: t("restartBtn"),
      x: innerX + (btnW + gap),
      y: btnY,
      width: btnW,
      height: 42,
      variant: "secondary",
      fontSize: 14,
      onClick: () => opts.onRestart?.(),
    }));
    const menuBtn = this.registerNav(new UIButton({
      label: t("menuBtn"),
      x: innerX + 2 * (btnW + gap),
      y: btnY,
      width: btnW,
      height: 42,
      variant: "secondary",
      fontSize: 14,
      onClick: () => opts.onTitle?.(),
    }));
    this.content.addChild(resumeBtn, restartBtn, menuBtn);

    // Quick Tools Strip: MOVES · PHONE PADS · NIGHT (N) · FULL (F)
    const toolY = cardY + 120;
    const tools = [];
    if (opts.onToggleMoves) {
      tools.push({ label: t("controlsBtn"), active: false, onClick: () => opts.onToggleMoves?.(true) });
    }
    if (opts.onTogglePad) {
      const cnt = opts.padInfo?.connectedCount ?? (opts.padInfo?.isPhoneConnected ? 1 : 0);
      tools.push({ label: t("padsShort", { n: cnt }), active: cnt > 0, onClick: () => opts.onTogglePad?.(true) });
    }
    if (opts.onToggleNight) {
      tools.push({ label: t("nightToggle"), active: Boolean(opts.nightActive), onClick: () => opts.onToggleNight?.() });
    }
    if (opts.onToggleFullscreen) {
      tools.push({ label: t("fsToggle"), active: Boolean(opts.isFullscreen), onClick: () => opts.onToggleFullscreen?.() });
    }
    if (tools.length) {
      const tGap = 8;
      const tW = Math.floor((innerW - tGap * (tools.length - 1)) / tools.length);
      tools.forEach((tool, i) => {
        const tb = new UIButton({
          label: tool.label,
          x: innerX + i * (tW + tGap),
          y: toolY,
          width: tW,
          height: 30,
          radius: 8,
          variant: "chip",
          fontSize: 10.5,
          active: tool.active,
          onClick: tool.onClick,
        });
        this.content.addChild(tb);
      });
    }

    // Visual 10-Bar Audio Meters + Language Switcher inside clean glass tray
    const audY = cardY + 160;
    const audH = 122;
    const audG = new Graphics();
    drawInsetTray(audG, innerX, audY, innerW, audH);
    this.content.addChild(audG);

    const sfxChip = this.addVolumeBarRow(innerX + 14, audY + 10, innerW - 28, {
      label: t("sfxVolLabel"),
      muted,
      volume: opts.volume ?? 1,
      accent: 0xffe14a,
      onToggle: opts.onToggleMute,
      onSet: opts.onSetVolume,
      onStep: opts.onStepVolume,
    });
    this.registerNav(sfxChip);

    const musChip = this.addVolumeBarRow(innerX + 14, audY + 46, innerW - 28, {
      label: t("musicVolLabel"),
      muted: musicMuted,
      volume: opts.musicVolume ?? 0.55,
      accent: 0xc9a0ff,
      onToggle: opts.onToggleMusic,
      onSet: opts.onSetMusicVolume,
      onStep: opts.onStepMusicVolume,
    });
    this.registerNav(musChip);

    this.addLangBar(cardX + cardW / 2, audY + 84, 96, 28, 10, opts.onChangeLang, { register: true });

    this.setFocusIndex(opts.focusIndex ?? 0);

    // Compact Special Combos & Tech reference bar at the bottom
    this.addCompactCombosBar(innerX, cardY + 292, innerW, 110);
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
    if (opts.onChangeFighter) {
      const btnW = 176, gap = 12;
      const startX = W / 2 - (3 * btnW + 2 * gap) / 2;
      const retryBtn = this.registerNav(new UIButton({
        label: t("restartBtn"),
        x: startX,
        y: btnY,
        width: btnW,
        height: 46,
        variant: "primary",
        fontSize: 14,
        onClick: () => opts.onRestart?.(),
      }));
      const fighterBtn = this.registerNav(new UIButton({
        label: t("changeFighterBtn"),
        x: startX + (btnW + gap),
        y: btnY,
        width: btnW,
        height: 46,
        variant: "secondary",
        fontSize: 12.5,
        onClick: () => opts.onChangeFighter?.(),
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
      this.content.addChild(retryBtn, fighterBtn, menuBtn);
    } else {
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
    }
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
    this.lastScreenKey = "";
    this.transT = 1;
    this.content.alpha = 1;
    this.content.y = 0;
  }

  updateView(frame, mode, dt = 1) {
    if (!this.visible) return;
    if (this.transT < 1) {
      this.transT = Math.min(1, this.transT + Math.max(0.2, dt) / 8.5);
      const ease = 1 - Math.pow(1 - this.transT, 3);
      this.content.alpha = ease;
      this.content.y = (1 - ease) * 8;
    }
    if (mode === "title" && this.titleHero && !this.titleHero.destroyed) {
      this.titleHero.y = this.titleHeroBaseY + Math.sin(frame * 0.04) * 4;
    }
  }
}
