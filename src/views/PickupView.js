import { Container, Graphics, GraphicsContext, Sprite } from "pixi.js";
import { textureManager } from "../core/TextureManager.js";
import { floorLength } from "../data/items.js";

const HOVER = 3;

// Shared unit-ellipse GraphicsContext prevents per-pickup GPU buffer allocation or leak on despawn
const GLOW_CTX = new GraphicsContext()
  .ellipse(0, 0, 22, 8).fill({ color: 0xffffff, alpha: 0.22 })
  .ellipse(0, 0, 14, 5).fill({ color: 0xffffff, alpha: 0.35 });

const GLOW_TINT = {
  medal: 0xffe14a,
  coin: 0xffd060,
  shawarma: 0x7ec850,
  khorovats: 0x7ec850,
  tan: 0x8be2ff,
  cognac: 0xffa84c,
  stick: 0xfff0d4,
  bottle: 0x9fe8d8,
  pistol: 0xffe7b0,
  lid: 0xc8d8eb,
};

/** A pickup resting on the street (or spinning through the air when thrown). */
export class PickupView extends Container {
  constructor(type) {
    super();
    this.type = type;

    this.shadow = textureManager.createSprite(textureManager.textures.pickupShadow);
    this.glow = new Graphics(GLOW_CTX);
    this.glow.tint = GLOW_TINT[type] ?? 0xffe7b0;
    this.glow.blendMode = "add";
    this.icon = new Sprite(textureManager.textures.pickups[type] || textureManager.textures.pickups.shawarma);
    this.addChild(this.shadow, this.glow, this.icon);

    this.applySize();
    this.setFlying(false);
  }

  /** Scales the icon from the shared size table; called again when the studio edits sizes. */
  applySize() {
    const tex = this.icon.texture;
    const s = floorLength(this.type) / (tex.content?.length ?? tex.width);
    this.icon.scale.set(s);
    const shadowTex = this.shadow.texture;
    const baseScale = Math.max(0.6, (tex.width * s * 0.85) / shadowTex.width);
    this.shadow.scale.set(baseScale);
    this.glowBaseScale = Math.max(0.65, (tex.width * s * 0.62) / 22);
    this.glow.scale.set(this.glowBaseScale);
  }

  /** On the floor the icon rests on its lowest opaque row; in flight it spins around its centre. */
  setFlying(flying) {
    const tex = this.icon.texture;
    const c = tex.content ?? { bottom: tex.height, centerX: tex.width / 2 };
    this.icon.anchor.set(c.centerX / tex.width, flying ? 0.5 : c.bottom / tex.height);
    this.shadow.visible = !flying;
    this.glow.visible = !flying;
  }

  updateView(dt, model) {
    this.x = model.x;
    this.y = model.y;
    this.zIndex = model.y;
    // hovers between resting on the street and HOVER px above it
    this.icon.y = -((model.bobOffset + HOVER) / 2);
    if (this.glow.visible) {
      const pulse = 0.5 + 0.5 * Math.sin((model.t ?? 0) * 0.1);
      const isKey = this.type === "medal";
      this.glow.alpha = (isKey ? 0.65 : 0.35) + pulse * (isKey ? 0.35 : 0.32);
      const mul = (isKey ? 1.15 : 0.92) + pulse * 0.16;
      this.glow.scale.set(this.glowBaseScale * mul);
    }
  }
}
