import { Container, Graphics, Sprite, Text } from "pixi.js";
import { W, H, ARM_FONT } from "../core/Constants.js";
import { LANGS, LANG_LABELS, getLang, t, chapterName } from "../core/i18n.js";
import { textureManager } from "../core/TextureManager.js";
import { UIButton } from "./UIButton.js";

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
  }

  addLangBar(cx, y, btnW, btnH, gap, onChangeLang) {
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

  addLeaderboard(x, y, w, progress, isNewBest = false) {
    const top = progress?.highScores?.slice(0, 3) ?? [];
    if (!isNewBest && !top.length) return;

    const trayH = isNewBest ? 66 : 44;
    const g = new Graphics();
    drawInsetTray(g, x, y, w, trayH);
    this.content.addChild(g);

    let ty = y + 10;
    if (isNewBest) {
      const badge = makeText(t("newRecord"), 13, 0xffe14a, "900", { letterSpacing: 1.2 });
      badge.anchor.set(0.5, 0);
      badge.position.set(x + w / 2, ty);
      this.content.addChild(badge);
      ty += 22;
    }
    if (top.length) {
      const row = top.map((r, i) => `#${i + 1}  ${r.score}  (${t("waveShort", { n: r.wave })})`).join("    ·    ");
      const scores = makeText(row, 12, 0xd8c6f0, "700", { letterSpacing: 0.4 });
      scores.anchor.set(0.5, 0);
      scores.position.set(x + w / 2, ty + (isNewBest ? 2 : 5));
      this.content.addChild(scores);
    }
  }

  /** Title screen with live-feeling Kond card, clickable Play, Chapter tabs, Audio, Language, and Moves modal. */
  showTitle(progress = null, selectedChapter = 1, opts = {}) {
    this.visible = true;
    this.mode = "title";
    this.resetContent(0.54);

    // Top subtitle pill
    const pillG = new Graphics();
    const sub = makeText(t("gameSubtitle"), 13, 0xe4c6ff, "800", { letterSpacing: 2 });
    sub.anchor.set(0.5);
    const pillW = Math.max(240, sub.width + 36);
    pillG.roundRect(W / 2 - pillW / 2, 16, pillW, 26, 13).fill({ color: 0x1a102c, alpha: 0.85 });
    pillG.roundRect(W / 2 - pillW / 2, 16, pillW, 26, 13).stroke({ width: 1.5, color: 0x9b72cf, alpha: 0.8 });
    sub.position.set(W / 2, 29);
    this.content.addChild(pillG, sub);

    // Hero title + tagline
    const title = makeText(t("gameTitle"), 54, 0xffd98a, "900", { letterSpacing: 3 });
    title.anchor.set(0.5);
    title.position.set(W / 2, 78);
    this.titleHero = title;
    this.titleBig = title;
    this.titleHeroBaseY = 78;

    const tagline = makeText(t("gameTagline"), 14, 0xdccff0, "600", { letterSpacing: 0.5 });
    tagline.anchor.set(0.5);
    tagline.position.set(W / 2, 118);
    this.content.addChild(title, tagline);

    // Center menu card
    const cardW = 624, cardH = 368;
    const cardX = (W - cardW) / 2, cardY = 144;
    const cardG = new Graphics();
    drawCard(cardG, cardX, cardY, cardW, cardH, 0xe89a38);
    this.content.addChild(cardG);

    if (opts.showMoves) {
      this.addMovesGrid(cardX + 22, cardY + 24, cardW - 44, 248);
      const closeBtn = new UIButton({
        label: t("backBtn"),
        x: W / 2 - 110,
        y: cardY + 294,
        width: 220,
        height: 46,
        variant: "primary",
        fontSize: 16,
        onClick: () => opts.onToggleMoves?.(false),
      });
      closeBtn.setFocused(true);
      this.content.addChild(closeBtn);
      return;
    }

    // Davo portrait badge anchored left of Play CTA inside the card
    const davoTex = textureManager.textures.portraits?.davo;
    if (davoTex) {
      const pFrame = new Graphics();
      pFrame.roundRect(cardX + 42, cardY + 22, 62, 62, 12).fill({ color: 0x201533 });
      pFrame.roundRect(cardX + 42, cardY + 22, 62, 62, 12).stroke({ width: 2, color: 0xffd98a });
      const sp = new Sprite(davoTex);
      sp.anchor.set(0, 0);
      sp.position.set(cardX + 46, cardY + 26);
      sp.width = 54;
      sp.height = 54;
      this.content.addChild(pFrame, sp);
    }

    // Hero Play CTA button
    this.playBtn = new UIButton({
      label: `▶  ${t("play")}`,
      x: W / 2 - 148,
      y: cardY + 26,
      width: 296,
      height: 54,
      radius: 12,
      variant: "primary",
      fontSize: 22,
      onClick: () => opts.onStart?.(),
    });
    this.playBtn.setFocused(true);
    this.content.addChild(this.playBtn);

    // Chapter selector label + 3 clickable chapter cards
    const chLabel = makeText(t("selectChapter"), 11.5, 0xb8a3d8, "800", { letterSpacing: 1.6 });
    chLabel.anchor.set(0.5, 0);
    chLabel.position.set(W / 2, cardY + 96);
    this.content.addChild(chLabel);

    const unlocked = progress?.unlockedChapter ?? 1;
    const chW = 178, chH = 50, chGap = 14;
    const chStartX = W / 2 - (3 * chW + 2 * chGap) / 2;
    for (let ch = 1; ch <= 3; ch++) {
      const locked = ch > unlocked;
      const selected = ch === selectedChapter;
      const btn = new UIButton({
        label: locked ? `🔒  ${ch}. ${chapterName(ch)}` : `${ch}. ${chapterName(ch)}`,
        x: chStartX + (ch - 1) * (chW + chGap),
        y: cardY + 118,
        width: chW,
        height: chH,
        radius: 10,
        variant: "chip",
        fontSize: 13.5,
        active: selected && !locked,
        disabled: locked,
        onClick: () => opts.onSelectChapter?.(ch),
      });
      this.content.addChild(btn);
    }

    // Moves + Audio controls row
    const rowY = cardY + 186;
    const utilW = 178, utilH = 38, utilGap = 14;
    const utilStartX = W / 2 - (3 * utilW + 2 * utilGap) / 2;
    const muted = Boolean(opts.muted);
    const musicMuted = Boolean(opts.musicMuted);

    this.content.addChild(
      new UIButton({
        label: t("controlsBtn"),
        x: utilStartX,
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "secondary",
        fontSize: 13,
        onClick: () => opts.onToggleMoves?.(true),
      }),
      new UIButton({
        label: muted ? t("sfxOff") : t("sfxOn"),
        x: utilStartX + (utilW + utilGap),
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "chip",
        fontSize: 12.5,
        active: !muted,
        onClick: () => opts.onToggleMute?.(),
      }),
      new UIButton({
        label: musicMuted ? t("musicOff") : t("musicOn"),
        x: utilStartX + 2 * (utilW + utilGap),
        y: rowY,
        width: utilW,
        height: utilH,
        radius: 9,
        variant: "chip",
        fontSize: 12.5,
        active: !musicMuted,
        onClick: () => opts.onToggleMusic?.(),
      }),
    );

    // Language switcher pills (HY | RU | EN)
    this.addLangBar(W / 2, cardY + 242, 98, 34, 12, opts.onChangeLang);

    // Best score tray (or subtle start prompt when fresh save)
    const best = progress?.highScores?.[0];
    if (best) {
      const trayG = new Graphics();
      drawInsetTray(trayG, cardX + 76, cardY + 294, cardW - 152, 46);
      this.content.addChild(trayG);
      const bestText = makeText(t("bestScore", { score: best.score, wave: best.wave }), 13.5, 0xffd98a, "800", { letterSpacing: 0.8 });
      bestText.anchor.set(0.5);
      bestText.position.set(W / 2, cardY + 317);
      this.content.addChild(bestText);
    } else {
      const trayG = new Graphics();
      drawInsetTray(trayG, cardX + 76, cardY + 294, cardW - 152, 46);
      this.content.addChild(trayG);
      const keyTip = makeText("ENTER / SPACE  ·  1–3  ·  M  ·  B", 12, 0xb8a3d8, "700", { letterSpacing: 1.4 });
      keyTip.anchor.set(0.5);
      keyTip.position.set(W / 2, cardY + 317);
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

    const title = makeText(t("paused"), 40, 0xffd98a, "900", { letterSpacing: 2.5 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 18);
    this.titleBig = title;
    this.content.addChild(title);

    // Main action buttons
    const btnY = cardY + 78;
    const btnW = 194, btnH = 44, gap = 14;
    const startX = W / 2 - (3 * btnW + 2 * gap) / 2;
    const resumeBtn = new UIButton({
      label: `▶  ${t("continueBtn")}`,
      x: startX,
      y: btnY,
      width: btnW,
      height: btnH,
      variant: "primary",
      fontSize: 14,
      onClick: () => opts.onResume?.(),
    });
    resumeBtn.setFocused(true);

    this.content.addChild(
      resumeBtn,
      new UIButton({
        label: t("restartBtn"),
        x: startX + (btnW + gap),
        y: btnY,
        width: btnW,
        height: btnH,
        variant: "secondary",
        fontSize: 14,
        onClick: () => opts.onRestart?.(),
      }),
      new UIButton({
        label: t("menuBtn"),
        x: startX + 2 * (btnW + gap),
        y: btnY,
        width: btnW,
        height: btnH,
        variant: "secondary",
        fontSize: 14,
        onClick: () => opts.onTitle?.(),
      }),
    );

    // Settings row: SFX, Music, Language
    const setY = cardY + 138;
    this.content.addChild(
      new UIButton({
        label: muted ? t("sfxOff") : t("sfxOn"),
        x: cardX + 28,
        y: setY,
        width: 156,
        height: 34,
        radius: 8,
        variant: "chip",
        fontSize: 12,
        active: !muted,
        onClick: () => opts.onToggleMute?.(),
      }),
      new UIButton({
        label: musicMuted ? t("musicOff") : t("musicOn"),
        x: cardX + 194,
        y: setY,
        width: 156,
        height: 34,
        radius: 8,
        variant: "chip",
        fontSize: 12,
        active: !musicMuted,
        onClick: () => opts.onToggleMusic?.(),
      }),
    );
    this.addLangBar(cardX + cardW - 156, setY, 78, 34, 8, opts.onChangeLang);

    // Combat 2.0 Move List inset card
    this.addMovesGrid(cardX + 24, cardY + 190, cardW - 48, 226);
  }

  showGameOver(score, wave, meta = null, opts = {}) {
    this.visible = true;
    this.mode = "gameover";
    this.resetContent(0.72);

    const cardW = 600, cardH = 382;
    const cardX = (W - cardW) / 2, cardY = 78;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xe65040);
    this.content.addChild(g);

    const title = makeText(t("gameOver"), 46, 0xff7a6a, "900", { letterSpacing: 2 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 26);
    this.titleBig = title;

    const sub = makeText(t("gameOverSub", { score, wave }), 18, 0xffd98a, "800");
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 92);

    const info = makeText(t("gameOverInfo"), 14, 0xcab8e0, "500");
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, cardY + 124);

    this.content.addChild(title, sub, info);
    this.addLeaderboard(cardX + 36, cardY + 166, cardW - 72, meta?.progress, meta?.isNewBest);

    const btnY = cardY + 294;
    const retryBtn = new UIButton({
      label: `↻  ${t("restartBtn")}`,
      x: W / 2 - 218,
      y: btnY,
      width: 206,
      height: 50,
      variant: "primary",
      fontSize: 16,
      onClick: () => opts.onRestart?.(),
    });
    retryBtn.setFocused(true);

    const menuBtn = new UIButton({
      label: t("menuBtn"),
      x: W / 2 + 12,
      y: btnY,
      width: 206,
      height: 50,
      variant: "secondary",
      fontSize: 16,
      onClick: () => opts.onTitle?.(),
    });
    this.content.addChild(retryBtn, menuBtn);
  }

  showVictory(score, meta = null, opts = {}) {
    this.visible = true;
    this.mode = "victory";
    this.resetContent(0.68);

    const cardW = 636, cardH = 394;
    const cardX = (W - cardW) / 2, cardY = 72;
    const g = new Graphics();
    drawCard(g, cardX, cardY, cardW, cardH, 0xffe14a);
    this.content.addChild(g);

    const title = makeText(t("victory"), 48, 0xffe14a, "900", { letterSpacing: 2.5 });
    title.anchor.set(0.5, 0);
    title.position.set(W / 2, cardY + 24);
    this.titleBig = title;

    const sub = makeText(t("victorySub", { score }), 19, 0x7ec850, "800");
    sub.anchor.set(0.5, 0);
    sub.position.set(W / 2, cardY + 90);

    const info = makeText(t("victoryInfo"), 14.5, 0xe8dff5, "600");
    info.anchor.set(0.5, 0);
    info.position.set(W / 2, cardY + 124);

    this.content.addChild(title, sub, info);
    this.addLeaderboard(cardX + 36, cardY + 166, cardW - 72, meta?.progress, meta?.isNewBest);

    const btnY = cardY + 306;
    const btnW = 184, gap = 14;
    const startX = W / 2 - (3 * btnW + 2 * gap) / 2;

    const endlessBtn = new UIButton({
      label: `∞  ${t("endlessBtn")}`,
      x: startX,
      y: btnY,
      width: btnW,
      height: 48,
      variant: "accent",
      fontSize: 13.5,
      onClick: () => opts.onEndless?.(),
    });
    endlessBtn.setFocused(true);

    this.content.addChild(
      endlessBtn,
      new UIButton({
        label: t("restartBtn"),
        x: startX + (btnW + gap),
        y: btnY,
        width: btnW,
        height: 48,
        variant: "primary",
        fontSize: 14,
        onClick: () => opts.onRestart?.(),
      }),
      new UIButton({
        label: t("menuBtn"),
        x: startX + 2 * (btnW + gap),
        y: btnY,
        width: btnW,
        height: 48,
        variant: "secondary",
        fontSize: 14,
        onClick: () => opts.onTitle?.(),
      }),
    );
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
