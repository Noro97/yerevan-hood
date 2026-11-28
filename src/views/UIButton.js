import { Container, Graphics, Text } from "pixi.js";
import { ARM_FONT } from "../core/Constants.js";
import { sfx } from "../core/SoundManager.js";

const PALETTES = {
  primary: {
    fill: 0xd98a26,
    hover: 0xf0a63b,
    press: 0xb56d16,
    border: 0xffe49a,
    hoverBorder: 0xfff5d4,
    text: 0xfffaf0,
    stroke: 0x261206,
    shadow: 0x5c3008,
    gloss: 0xffe8b0,
  },
  accent: {
    fill: 0xc24938,
    hover: 0xdc5d4a,
    press: 0x993326,
    border: 0xffbaa6,
    hoverBorder: 0xffe4d8,
    text: 0xfffaf0,
    stroke: 0x2a0c0a,
    shadow: 0x541610,
    gloss: 0xffc6b5,
  },
  secondary: {
    fill: 0x271a3b,
    hover: 0x392656,
    press: 0x1c122c,
    border: 0x8f74bc,
    hoverBorder: 0xffd98a,
    text: 0xf2ebfc,
    stroke: 0x120a1f,
    shadow: 0x0e0818,
    gloss: 0xb79ae6,
  },
  chip: {
    fill: 0x1c132b,
    hover: 0x2e2046,
    press: 0x150e22,
    border: 0x5d4880,
    hoverBorder: 0xd9b8ff,
    text: 0xd6c8ec,
    stroke: 0x10081a,
    shadow: 0x0b0614,
    gloss: 0x8f74bc,
  },
  chipActive: {
    fill: 0x3c2754,
    hover: 0x4d336b,
    press: 0x2e1c42,
    border: 0xffd98a,
    hoverBorder: 0xfff0c4,
    text: 0xffe59c,
    stroke: 0x160c22,
    shadow: 0x140a20,
    gloss: 0xffe59c,
  },
  icon: {
    fill: 0x150e22,
    hover: 0x2b1e42,
    press: 0x100a1a,
    border: 0x8c73b8,
    hoverBorder: 0xffd98a,
    text: 0xffd98a,
    stroke: 0x10081a,
    shadow: 0x0a0612,
    gloss: 0xc9a0ff,
  },
};

/**
 * Reusable interactive PixiJS v8 arcade button with hover lift, press dip, active state,
 * disabled/locked styling, and keyboard focus highlight.
 */
export class UIButton extends Container {
  constructor({
    label = "",
    subLabel = "",
    x = 0,
    y = 0,
    width = 180,
    height = 42,
    radius = 10,
    variant = "secondary",
    fontSize = 15,
    active = false,
    disabled = false,
    silent = false,
    onClick = null,
  } = {}) {
    super();
    this.btnW = width;
    this.btnH = height;
    this.radius = radius;
    this.variant = variant;
    this.active = active;
    this.disabled = disabled;
    this.silent = silent;
    this.onClick = onClick;
    this.hovered = false;
    this.pressed = false;
    this.focused = false;
    this.baseY = y;

    // Position around center so hover scale expands evenly from the middle
    this.position.set(x + width / 2, y + height / 2);

    this.bg = new Graphics();
    this.addChild(this.bg);

    this.labelText = new Text({
      text: label,
      style: {
        fontFamily: ARM_FONT,
        fontSize,
        fill: 0xffffff,
        fontWeight: "900",
        stroke: { color: 0x120d1d, width: Math.max(2, fontSize / 6.5) },
        letterSpacing: 0.7,
      },
    });
    this.labelText.anchor.set(0.5);
    this.addChild(this.labelText);

    this.subText = null;
    if (subLabel) {
      this.labelText.y = -7;
      this.subText = new Text({
        text: subLabel,
        style: {
          fontFamily: ARM_FONT,
          fontSize: Math.max(10, fontSize - 4),
          fill: 0xcab8e0,
          fontWeight: "600",
          letterSpacing: 0.4,
        },
      });
      this.subText.anchor.set(0.5);
      this.subText.y = 10;
      this.addChild(this.subText);
    }

    this.eventMode = disabled ? "none" : "static";
    this.cursor = disabled ? "default" : "pointer";
    this.alpha = disabled ? 0.45 : 1;

    this.on("pointerover", () => {
      if (this.disabled) return;
      this.hovered = true;
      this.redraw();
    });
    this.on("pointerout", () => {
      this.hovered = false;
      this.pressed = false;
      this.redraw();
    });
    this.on("pointerdown", (e) => {
      if (this.disabled) return;
      e.stopPropagation();
      this.pressed = true;
      this.redraw();
    });
    this.on("pointerupoutside", () => {
      this.pressed = false;
      this.redraw();
    });
    this.on("pointertap", (e) => {
      if (this.disabled) return;
      e.stopPropagation();
      this.pressed = false;
      this.redraw();
      if (!this.silent) {
        try { sfx.unlock(); sfx.pickup(); } catch { /* ignore in headless */ }
      }
      if (this.onClick) this.onClick();
    });

    this.redraw();
  }

  setFocused(on) {
    this.focused = Boolean(on);
    this.redraw();
  }

  setLabel(text) {
    this.labelText.text = text;
  }

  triggerClick() {
    if (this.disabled) return false;
    if (!this.silent) {
      try { sfx.unlock(); sfx.pickup(); } catch { /* ignore in headless */ }
    }
    if (this.onClick) this.onClick();
    return true;
  }

  redraw() {
    const key = this.variant === "chip" && this.active ? "chipActive" : this.variant;
    const p = PALETTES[key] ?? PALETTES.secondary;
    const w = this.btnW;
    const h = this.btnH;
    const hw = w / 2;
    const hh = h / 2;
    const r = this.radius;

    const fill = this.pressed ? p.press : this.hovered ? p.hover : p.fill;
    const border = this.focused || this.hovered ? p.hoverBorder : p.border;
    const borderW = this.focused ? 2.5 : this.variant === "primary" || this.active ? 2 : 1.5;

    this.bg.clear();
    // Soft arcade drop shadow
    this.bg.roundRect(-hw, -hh + 3, w, h, r).fill({ color: p.shadow, alpha: 0.8 });
    // Main button fill
    this.bg.roundRect(-hw, -hh, w, h, r).fill({ color: fill, alpha: this.variant === "icon" ? 0.78 : 0.96 });
    // Subtle top bevel sheen
    this.bg.roundRect(-hw + 3, -hh + 2, w - 6, Math.max(4, h * 0.34), Math.max(2, r - 2))
      .fill({ color: p.gloss, alpha: this.pressed ? 0.05 : 0.14 });
    // Outer frame
    this.bg.roundRect(-hw, -hh, w, h, r).stroke({ width: borderW, color: border, alpha: 0.95 });

    if (this.focused && !this.disabled) {
      this.bg.roundRect(-hw - 3, -hh - 3, w + 6, h + 6, r + 2)
        .stroke({ width: 1.5, color: 0xffe49a, alpha: 0.55 });
    }

    this.labelText.style.fill = p.text;
    this.labelText.style.stroke.color = p.stroke;

    const targetScale = this.pressed ? 0.97 : this.hovered ? 1.03 : 1.0;
    this.scale.set(targetScale);
    this.y = this.baseY + hh + (this.pressed ? 1.5 : 0);
  }
}
