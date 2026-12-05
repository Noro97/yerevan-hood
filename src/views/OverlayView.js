import { Container, Graphics, Sprite, Text } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { DIFFICULTY_IDS, HERO_IDS, getHero } from "../data/combat.js";
import { formatSpeedrunTime } from "../models/GameModel.js";
import { LANGS, LANG_LABELS, getLang, t, chapterName, difficultyName, perkInfo, heroInfo, achievementInfo } from "../core/i18n.js";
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

/**
 * Interactive card-based overlays for Title, Moves, Pause, Game Over, and Victory.
 * Single-language only (HY / RU / EN) with clickable PixiJS buttons and full keyboard parity.
 */
export class OverlayView extends Container {
  constructor() {
    super();
    this.visible = false;
    this.mode = "hidden";

    this.dim = new Graphics();
    this.addChild(this.dim);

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

  resetContent(dimAlpha = 0.62) {
    this.dim.clear();
    this.dim.rect(0, 0, W, H).fill({ color: 0x0a0614, alpha: dimAlpha });
    // Subtle warm dusk vignette band along top & bottom edges
    this.dim.rect(0, 0, W, 64).fill({ color: 0x1a0b24, alpha: 0.28 });
    this.dim.rect(0, H - 56, W, 56).fill({ color: 0x080410, alpha: 0.36 });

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

  /** Renders an in-game scannable Retina QR code + room code for WebRTC phone gamepad pairing. */
  addPadModal(cardX, cardY, cardW, cardH, padInfo, onClose, onNewCode = null) {
    const hdr = makeText(`📱  ${t("padModalTitle")}`, 20, 0xffd98a, "900", { letterSpacing: 1.6 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 20);
    this.content.addChild(hdr);

    // Crisp vector QR box on the left
    const qrBoxSize = 208;
    const qrX = cardX + 36;
    const qrY = cardY + 66;
    const qrG = new Graphics();
    qrG.roundRect(qrX - 6, qrY - 6, qrBoxSize + 12, qrBoxSize + 12, 14).fill({ color: 0xfffaf0 });
    qrG.roundRect(qrX - 6, qrY - 6, qrBoxSize + 12, qrBoxSize + 12, 14).stroke({ width: 3, color: 0xffd98a });

    if (padInfo?.pairUrl) {
      try {
        const matrix = encodeQr(padInfo.pairUrl);
        const n = matrix.length;
        const quiet = 2;
        const cell = qrBoxSize / (n + quiet * 2);
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (matrix[r][c]) {
              qrG.rect(qrX + (c + quiet) * cell, qrY + (r + quiet) * cell, cell + 0.15, cell + 0.15);
            }
          }
        }
        qrG.fill(0x120a1f);
      } catch { /* fallback if URL somehow exceeds QR v5 */ }
    }
    this.content.addChild(qrG);

    // Right column: instructions, big room code, live connection status
    const colX = qrX + qrBoxSize + 28;
    const colW = cardX + cardW - colX - 28;

    const hintText = padInfo?.isLocalOnly ? t("padLocalHint") : t("padScanHint");
    const hint = makeText(hintText, 12, padInfo?.isLocalOnly ? 0xffd98a : 0xe8dff5, "700", {
      align: "left", lineHeight: 19, letterSpacing: 0.2, wordWrapWidth: colW,
    });
    hint.position.set(colX, qrY + 2);
    this.content.addChild(hint);

    // Room code inset box
    const codeY = qrY + 62;
    const codeBox = new Graphics();
    drawInsetTray(codeBox, colX, codeY, colW, 64);
    this.content.addChild(codeBox);

    const codeLbl = makeText(t("padRoomLabel"), 10, 0xb8a3d8, "800", { align: "left", letterSpacing: 1.4 });
    codeLbl.position.set(colX + 14, codeY + 8);
    const spacedCode = (padInfo?.roomCode || "------").split("").join(" ");
    const codeTxt = makeText(spacedCode, 25, 0xffe14a, "900", { align: "left", letterSpacing: 2.5 });
    codeTxt.position.set(colX + 14, codeY + 25);
    this.content.addChild(codeLbl, codeTxt);

    if (onNewCode) {
      const refreshBtn = new UIButton({
        label: "↻",
        x: colX + colW - 44,
        y: codeY + 14,
        width: 34,
        height: 34,
        radius: 8,
        variant: "icon",
        fontSize: 16,
        onClick: () => onNewCode(),
      });
      this.content.addChild(refreshBtn);
    }

    // Compact URL display beneath code
    const shortUrl = (padInfo?.pairUrl || "").replace(/^https?:\/\//, "");
    const urlTxt = makeText(shortUrl, 10.5, 0x9fd8ff, "600", { align: "left", letterSpacing: 0.2 });
    urlTxt.position.set(colX + 2, codeY + 72);
    this.content.addChild(urlTxt);

    // Live connection status pill
    const status = padInfo?.status ?? "waiting";
    const statusMap = {
      connected: { text: t("padStatusReady"), fill: 0x7ef3a8, bg: 0x133022, border: 0x45d47b },
      connecting: { text: t("padStatusConnecting"), fill: 0xffd98a, bg: 0x332712, border: 0xe8a838 },
      waiting: { text: t("padStatusWait"), fill: 0xdccff0, bg: 0x1e1432, border: 0x7557a8 },
    };
    const st = statusMap[status] ?? statusMap.waiting;
    const stY = codeY + 98;
    const stG = new Graphics();
    stG.roundRect(colX, stY, colW, 38, 10).fill({ color: st.bg, alpha: 0.92 });
    stG.roundRect(colX, stY, colW, 38, 10).stroke({ width: 1.5, color: st.border, alpha: 0.95 });
    const stTxt = makeText(st.text, 12.5, st.fill, "900", { align: "center", letterSpacing: 0.8 });
    stTxt.anchor.set(0.5);
    stTxt.position.set(colX + colW / 2, stY + 19);
    this.content.addChild(stG, stTxt);

    // Close button
    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 68,
      width: 220,
      height: 44,
      variant: "primary",
      fontSize: 15.5,
      onClick: () => onClose?.(),
    });
    this.registerNav(closeBtn);
    this.setFocusIndex(0);
    this.content.addChild(closeBtn);
  }

  /** Renders the 12 persistent Kond Legend achievements in a clean 2×6 trophy cabinet grid. */
  addTrophiesModal(cardX, cardY, cardW, cardH, progress, onClose) {
    const unlockedMap = progress?.achievements ?? {};
    const done = countUnlocked(unlockedMap);
    const hdr = makeText(t("trophiesTitle", { done, total: ACHIEVEMENTS.length }), 17.5, 0xffe14a, "900", { letterSpacing: 1.4 });
    hdr.anchor.set(0.5, 0);
    hdr.position.set(cardX + cardW / 2, cardY + 16);
    this.content.addChild(hdr);

    const cols = 2;
    const padX = 22;
    const gapX = 12;
    const gapY = 7;
    const cellW = Math.floor((cardW - padX * 2 - gapX) / cols);
    const cellH = 42;
    const startX = cardX + padX;
    const startY = cardY + 48;

    ACHIEVEMENTS.forEach((ach, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const cx = startX + col * (cellW + gapX);
      const cy = startY + row * (cellH + gapY);
      const unlocked = Boolean(unlockedMap[ach.id]);
      const info = achievementInfo(ach.id);

      const box = new Graphics();
      box.roundRect(cx, cy, cellW, cellH, 9).fill({
        color: unlocked ? 0x2a1d3e : 0x160e24,
        alpha: unlocked ? 0.94 : 0.72,
      });
      box.roundRect(cx, cy, cellW, cellH, 9).stroke({
        width: unlocked ? 1.6 : 1,
        color: unlocked ? 0xffe14a : 0x4b386b,
        alpha: unlocked ? 0.92 : 0.65,
      });
      this.content.addChild(box);

      const icon = makeText(unlocked ? ach.icon : "🔒", 16, unlocked ? 0xffe14a : 0x7a6999, "900", { letterSpacing: 0 });
      icon.anchor.set(0.5);
      icon.position.set(cx + 21, cy + cellH / 2);
      const nameTxt = makeText(info.name, 11, unlocked ? 0xfff4d4 : 0x9b8ab8, "800", { align: "left", letterSpacing: 0.25 });
      nameTxt.position.set(cx + 38, cy + 5);
      const descTxt = makeText(info.desc, 9.5, unlocked ? 0xd8c8f2 : 0x7a6999, "600", { align: "left", letterSpacing: 0.15 });
      descTxt.position.set(cx + 38, cy + 21);
      this.content.addChild(icon, nameTxt, descTxt);
    });

    const closeBtn = new UIButton({
      label: t("backBtn"),
      x: cardX + cardW / 2 - 110,
      y: cardY + cardH - 54,
      width: 220,
      height: 40,
      variant: "primary",
      fontSize: 15,
      onClick: () => onClose?.(),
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

  addLeaderboard(x, y, w, progress, isNewBest = false) {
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

  /** Title screen with live-feeling Kond card, clickable Play, Difficulty, Chapter tabs, Audio, Language, and Moves modal. */
  showTitle(progress = null, selectedChapter = 1, opts = {}) {
    this.visible = true;
    this.mode = "title";
    this.resetContent(0.54);

    const difficulty = opts.difficulty ?? progress?.difficulty ?? "normal";
    const hero = opts.hero ?? progress?.hero ?? "davo";
    const focusRow = opts.focusRow ?? 0;
    const utilCol = opts.utilCol ?? 0;

    // Top subtitle pill
    const pillG = new Graphics();
    const sub = makeText(t("gameSubtitle"), 12.5, 0xe4c6ff, "800", { letterSpacing: 2 });
    sub.anchor.set(0.5);
    const pillW = Math.max(230, sub.width + 34);
    pillG.roundRect(W / 2 - pillW / 2, 12, pillW, 24, 12).fill({ color: 0x1a102c, alpha: 0.85 });
    pillG.roundRect(W / 2 - pillW / 2, 12, pillW, 24, 12).stroke({ width: 1.5, color: 0x9b72cf, alpha: 0.8 });
    sub.position.set(W / 2, 24);
    this.content.addChild(pillG, sub);

    // Hero title + tagline
    const title = makeText(t("gameTitle"), 48, 0xffd98a, "900", { letterSpacing: 3 });
    title.anchor.set(0.5);
    title.position.set(W / 2, 68);
    this.titleHero = title;
    this.titleBig = title;
    this.titleHeroBaseY = 68;

    const tagline = makeText(t("gameTagline"), 13.5, 0xdccff0, "600", { letterSpacing: 0.5 });
    tagline.anchor.set(0.5);
    tagline.position.set(W / 2, 104);
    this.content.addChild(title, tagline);

    // Center menu card
    const cardW = 636, cardH = 398;
    const cardX = (W - cardW) / 2, cardY = 124;
    const cardG = new Graphics();
    drawCard(cardG, cardX, cardY, cardW, cardH, 0xe89a38);
    this.content.addChild(cardG);

    if (opts.showMoves) {
      this.addMovesGrid(cardX + 22, cardY + 24, cardW - 44, 272);
      const closeBtn = new UIButton({
        label: t("backBtn"),
        x: W / 2 - 110,
        y: cardY + 320,
        width: 220,
        height: 46,
        variant: "primary",
        fontSize: 16,
        onClick: () => opts.onToggleMoves?.(false),
      });
      this.registerNav(closeBtn);
      this.setFocusIndex(0);
      this.content.addChild(closeBtn);
      return;
    }

    if (opts.showPad && opts.padInfo) {
      this.addPadModal(cardX, cardY, cardW, cardH, opts.padInfo, () => opts.onTogglePad?.(false), opts.onNewPadCode);
      return;
    }

    if (opts.showTrophies) {
      this.addTrophiesModal(cardX, cardY, cardW, cardH, progress, () => opts.onToggleTrophies?.(false));
      return;
    }

    const hasPadBtn = Boolean(opts.onTogglePad);
    const row0Shift = hasPadBtn ? 0 : 48;
    // Selected hero portrait badge anchored left of Play CTA inside the card
    const heroCfg = getHero(hero);
    const davoTex = textureManager.textures.portraits?.davo;
    if (davoTex) {
      const pFrame = new Graphics();
      pFrame.roundRect(cardX + 18 + row0Shift, cardY + 21, 48, 48, 10).fill({ color: 0x201533 });
      pFrame.roundRect(cardX + 18 + row0Shift, cardY + 21, 48, 48, 10).stroke({ width: 2, color: heroCfg.accent ?? 0xffd98a });
      const sp = new Sprite(davoTex);
      sp.anchor.set(0, 0);
      sp.position.set(cardX + 22 + row0Shift, cardY + 25);
      sp.width = 40;
      sp.height = 40;
      sp.tint = heroCfg.tint ?? 0xffffff;
      this.content.addChild(pFrame, sp);
    }

    const playCol = opts.playCol ?? 0;
    // Row 0: Hero Play CTA + 2P Co-op CTA + Boss Rush CTA + Phone Pad QR trigger
    this.playBtn = new UIButton({
      label: `▶  ${t("play")}`,
      x: cardX + 76 + row0Shift,
      y: cardY + 20,
      width: 146,
      height: 50,
      radius: 12,
      variant: "primary",
      fontSize: 17.5,
      onClick: () => opts.onStart?.(),
    });
    this.playBtn.setFocused(focusRow === 0 && playCol === 0);
    this.content.addChild(this.playBtn);

    const coopBtn = new UIButton({
      label: t("coopBtn"),
      x: cardX + 230 + row0Shift,
      y: cardY + 20,
      width: 136,
      height: 50,
      radius: 12,
      variant: "secondary",
      fontSize: 13.5,
      onClick: () => opts.onStartCoop?.(),
    });
    coopBtn.setFocused(focusRow === 0 && playCol === 1);
    this.content.addChild(coopBtn);

    const rushBtn = new UIButton({
      label: t("bossRushBtn"),
      x: cardX + 374 + row0Shift,
      y: cardY + 20,
      width: 130,
      height: 50,
      radius: 12,
      variant: "accent",
      fontSize: 13,
      onClick: () => opts.onStartBossRush?.(),
    });
    rushBtn.setFocused(focusRow === 0 && playCol === 2);
    this.content.addChild(rushBtn);

    // Compact Phone Gamepad QR trigger balanced on the right side
    if (hasPadBtn) {
      const linked = Boolean(opts.padInfo?.isPhoneConnected);
      const padBtn = new UIButton({
        label: linked ? t("padBtnLinked") : t("padBtn"),
        x: cardX + 512,
        y: cardY + 24,
        width: 108,
        height: 42,
        radius: 10,
        variant: "chip",
        fontSize: 10.5,
        active: linked,
        onClick: () => opts.onTogglePad?.(true),
      });
      this.content.addChild(padBtn);
    }

    // Row 1: Fighter selector (left 3 pills) + Difficulty selector (right 3 pills) cleanly balanced side-by-side
    const leftGroupX = cardX + 22;
    const rightGroupX = cardX + 332;
    const heroLabel = makeText(t("selectHero"), 10, 0xb8a3d8, "800", { letterSpacing: 1.3 });
    heroLabel.anchor.set(0.5, 0);
    heroLabel.position.set(leftGroupX + 144, cardY + 78);
    const diffLabel = makeText(t("selectDifficulty"), 10, 0xb8a3d8, "800", { letterSpacing: 1.3 });
    diffLabel.anchor.set(0.5, 0);
    diffLabel.position.set(rightGroupX + 141, cardY + 78);
    this.content.addChild(heroLabel, diffLabel);

    const heroW = 92, heroH = 32, heroGap = 6;
    HERO_IDS.forEach((id, idx) => {
      const active = id === hero;
      const hi = heroInfo(id);
      const btn = new UIButton({
        label: hi.name,
        x: leftGroupX + idx * (heroW + heroGap),
        y: cardY + 95,
        width: heroW,
        height: heroH,
        radius: 8,
        variant: "chip",
        fontSize: 11.5,
        active,
        onClick: () => opts.onSelectHero?.(id),
      });
      if (focusRow === 1 && active) btn.setFocused(true);
      this.content.addChild(btn);
    });

    const diffW = 90, diffH = 32, diffGap = 6;
    DIFFICULTY_IDS.forEach((id, idx) => {
      const active = id === difficulty;
      const btn = new UIButton({
        label: difficultyName(id),
        x: rightGroupX + idx * (diffW + diffGap),
        y: cardY + 95,
        width: diffW,
        height: diffH,
        radius: 8,
        variant: "chip",
        fontSize: 11.5,
        active,
        onClick: () => opts.onSelectDifficulty?.(id),
      });
      if (focusRow === 2 && active) btn.setFocused(true);
      this.content.addChild(btn);
    });

    // Live selected fighter trait summary
    const heroDesc = makeText(heroInfo(hero).tag, 10.5, heroCfg.accent ?? 0xffd98a, "700", { letterSpacing: 0.4 });
    heroDesc.anchor.set(0.5, 0);
    heroDesc.position.set(W / 2, cardY + 131);
    this.content.addChild(heroDesc);

    // Row 2: Chapter selector label + 3 clickable chapter cards
    const chLabel = makeText(t("selectChapter"), 10.5, 0xb8a3d8, "800", { letterSpacing: 1.5 });
    chLabel.anchor.set(0.5, 0);
    chLabel.position.set(W / 2, cardY + 150);
    this.content.addChild(chLabel);

    const unlocked = progress?.unlockedChapter ?? 1;
    const chW = 180, chH = 40, chGap = 14;
    const chStartX = W / 2 - (3 * chW + 2 * chGap) / 2;
    for (let ch = 1; ch <= 3; ch++) {
      const locked = ch > unlocked;
      const selected = ch === selectedChapter;
      const btn = new UIButton({
        label: locked ? `🔒  ${ch}. ${chapterName(ch)}` : `${ch}. ${chapterName(ch)}`,
        x: chStartX + (ch - 1) * (chW + chGap),
        y: cardY + 167,
        width: chW,
        height: chH,
        radius: 10,
        variant: "chip",
        fontSize: 13,
        active: selected && !locked,
        disabled: locked,
        onClick: () => opts.onSelectChapter?.(ch),
      });
      if (focusRow === 3 && selected && !locked) btn.setFocused(true);
      this.content.addChild(btn);
    }

    // Row 3: Training Dojo + Moves + Audio controls
    const rowY = cardY + 219;
    const utilW = 140, utilH = 34, utilGap = 10;
    const utilStartX = W / 2 - (4 * utilW + 3 * utilGap) / 2;
    const muted = Boolean(opts.muted);
    const musicMuted = Boolean(opts.musicMuted);

    const utilBtns = [
      new UIButton({
        label: t("trainingBtn"),
        x: utilStartX,
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "secondary",
        fontSize: 11.5,
        onClick: () => opts.onStartTraining?.(),
      }),
      new UIButton({
        label: t("controlsBtn"),
        x: utilStartX + (utilW + utilGap),
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "secondary",
        fontSize: 11.5,
        onClick: () => opts.onToggleMoves?.(true),
      }),
      new UIButton({
        label: muted ? t("sfxOff") : t("sfxOn"),
        x: utilStartX + 2 * (utilW + utilGap),
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "chip",
        fontSize: 11.5,
        active: !muted,
        onClick: () => opts.onToggleMute?.(),
      }),
      new UIButton({
        label: musicMuted ? t("musicOff") : t("musicOn"),
        x: utilStartX + 3 * (utilW + utilGap),
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "chip",
        fontSize: 11.5,
        active: !musicMuted,
        onClick: () => opts.onToggleMusic?.(),
      }),
    ];
    utilBtns.forEach((btn, idx) => {
      if (focusRow === 4 && idx === utilCol) btn.setFocused(true);
      this.content.addChild(btn);
    });

    // Row 4: Language switcher pills (HY | RU | EN) + Trophies Cabinet badge cleanly balanced
    const trophyDone = countUnlocked(progress?.achievements);
    const langW = 86, langGap = 8, trophyW = 162, groupGap = 18;
    const totalRow5W = 3 * langW + 2 * langGap + groupGap + trophyW;
    const row5Left = W / 2 - totalRow5W / 2;
    this.addLangBar(row5Left + (3 * langW + 2 * langGap) / 2, cardY + 266, langW, 32, langGap, opts.onChangeLang, {
      focusedLang: focusRow === 5 ? getLang() : null,
    });
    const trophyBtn = new UIButton({
      label: `${t("trophiesBtn")}  ${trophyDone}/${ACHIEVEMENTS.length}`,
      x: row5Left + 3 * langW + 2 * langGap + groupGap,
      y: cardY + 266,
      width: trophyW,
      height: 32,
      radius: 8,
      variant: "chip",
      fontSize: 11,
      active: trophyDone > 0,
      onClick: () => opts.onToggleTrophies?.(true),
    });
    this.content.addChild(trophyBtn);

    // Best score / Boss Rush best time tray (or clean controls prompt when fresh save)
    const best = progress?.highScores?.[0];
    const rushBest = progress?.bossRushBest?.[difficulty];
    const trayG = new Graphics();
    drawInsetTray(trayG, cardX + 40, cardY + 314, cardW - 80, 44);
    this.content.addChild(trayG);
    if (best || rushBest) {
      const parts = [];
      if (best) {
        const rankBadge = best.rank ? ` · ${t("rankLabel")} ${best.rank}` : "";
        parts.push(`${t("bestScore", { score: best.score, wave: best.wave })}${rankBadge}`);
      }
      if (rushBest) {
        const timeStr = formatSpeedrunTime(rushBest.timeTenths * 6);
        parts.push(t("bossRushBest", { time: timeStr }));
      }
      const bestText = makeText(parts.join("   |   "), parts.length > 1 ? 11.5 : 13, 0xffd98a, "800", { letterSpacing: 0.5 });
      bestText.anchor.set(0.5);
      bestText.position.set(W / 2, cardY + 336);
      this.content.addChild(bestText);
    } else {
      const keyTip = makeText("ENTER / A  ·  ↑↓←→  ·  1–3  ·  M  ·  B", 11.5, 0xb8a3d8, "700", { letterSpacing: 1.3 });
      keyTip.anchor.set(0.5);
      keyTip.position.set(W / 2, cardY + 336);
      this.content.addChild(keyTip);
    }
  }

  showPause(muted, musicMuted = false, opts = {}) {
    this.visible = true;
    this.mode = "pause";
    this.resetContent(0.68);

    const cardW = 668, cardH = 442;
    const cardX = (W - cardW) / 2, cardY = 48;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xc9a0ff);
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
      const linked = Boolean(opts.padInfo?.isPhoneConnected);
      const padBtn = new UIButton({
        label: linked ? t("padBtnLinked") : t("padBtn"),
        x: cardX + cardW - 154,
        y: cardY + 22,
        width: 132,
        height: 34,
        radius: 9,
        variant: "chip",
        fontSize: 11.5,
        active: linked,
        onClick: () => opts.onTogglePad?.(true),
      });
      this.content.addChild(padBtn);
    }

    // Main action buttons
    const btnY = cardY + 78;
    const btnW = 194, btnH = 44, gap = 14;
    const startX = W / 2 - (3 * btnW + 2 * gap) / 2;
    const resumeBtn = this.registerNav(new UIButton({
      label: `▶  ${t("continueBtn")}`,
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
      label: muted ? `${t("sfxVolLabel")}: ✕` : `${t("sfxVolLabel")} ${sfxPct}%`,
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
      label: musicMuted ? `${t("musicVolLabel")}: ✕` : `${t("musicVolLabel")} ${musPct}%`,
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
    const subText = meta?.bossRush
      ? `${t("bossRushOverSub", { n: Math.max(1, meta.bossRushRound || 1), time: formatSpeedrunTime(meta.stats?.elapsedFrames ?? 0) })}${diffSuffix}`
      : `${t("gameOverSub", { score, wave })}${diffSuffix}`;
    const sub = makeText(subText, 16.5, 0xffd98a, "800");
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 78);

    const info = makeText(t("gameOverInfo"), 13.5, 0xcab8e0, "500");
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, cardY + 106);
    this.content.addChild(title, sub, info);

    let cursorY = cardY + 138;
    const statsH = this.addRunStatsTray(cardX + 34, cursorY, cardW - 68, meta);
    if (statsH > 0) cursorY += statsH + 14;
    this.addLeaderboard(cardX + 34, cursorY, cardW - 68, meta?.progress, meta?.isNewBest);

    const btnY = cardY + 372;
    const retryBtn = this.registerNav(new UIButton({
      label: `↻  ${t("restartBtn")}`,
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
    if (statsH > 0) cursorY += statsH + 14;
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

    const title = makeText(`★  ${t("perkTitle")}  ★`, 32, 0xffe14a, "900", { letterSpacing: 2.2 });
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
      ironFist: { glyph: "👊", color: 0xff9a44 },
      craftsman: { glyph: "🔧", color: 0xe8cf9e },
      spark: { glyph: "⚡", color: 0xffe14a },
      parryMaster: { glyph: "🛡", color: 0x7ef3ff },
      alleyRunner: { glyph: "💨", color: 0x9fd8ff },
      ironBelly: { glyph: "🍖", color: 0x7ec850 },
    };

    const count = offers.length;
    const itemW = 216, itemH = 204, gap = 18;
    const totalW = count * itemW + Math.max(0, count - 1) * gap;
    const startX = W / 2 - totalW / 2;
    const rowY = cardY + 96;

    offers.forEach((perkId, idx) => {
      const info = perkInfo(perkId);
      const ic = ICONS[perkId] ?? { glyph: "★", color: 0xffd98a };
      const px = startX + idx * (itemW + gap);

      const box = new Graphics();
      drawInsetTray(box, px, rowY, itemW, itemH);
      box.roundRect(px + 12, rowY + 1, itemW - 24, 3, 2).fill({ color: ic.color, alpha: 0.92 });
      box.circle(px + itemW / 2, rowY + 42, 24).fill({ color: 0x1d1330, alpha: 0.95 });
      box.circle(px + itemW / 2, rowY + 42, 24).stroke({ width: 2, color: ic.color, alpha: 0.9 });
      this.content.addChild(box);

      const numBadge = makeText(`${idx + 1}`, 11, 0xb8a3d8, "900");
      numBadge.position.set(px + 10, rowY + 8);
      const glyph = makeText(ic.glyph, 24, ic.color, "900", { letterSpacing: 0 });
      glyph.anchor.set(0.5);
      glyph.position.set(px + itemW / 2, rowY + 42);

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
        label: `▶  ${t("continueBtn")}`,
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
