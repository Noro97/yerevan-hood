import { Container, Graphics } from "pixi.js";
import { textureManager } from "../core/TextureManager.js";

/** Thin read-only PixiJS view for interactive kickable Kond street trash bins. */
export class BinView extends Container {
  constructor(scale = 0.88) {
    super();
    this.shadow = new Graphics();
    this.shadow.ellipse(0, 0, 17, 6).fill({ color: 0x0b0812, alpha: 0.34 });
    this.addChild(this.shadow);

    const tex = textureManager.textures.props.bin;
    this.sprite = textureManager.createSprite(tex);
    this.addChild(this.sprite);

    this.scale.set(scale);
  }

  updateView(dt, model) {
    const shakeNorm = model.shake > 0 ? model.shake / 10 : 0;
    const recoilX = shakeNorm > 0 && !model.rolling
      ? Math.sin(model.shake * 2.2) * shakeNorm * 4 * model.hitDir
      : 0;

    this.x = model.x + recoilX;
    this.y = model.y;
    this.zIndex = model.y;
    this.scale.set(model.scale);

    // Lift sprite above shadow during tumble hops and spin around its visual center
    const airborne = model.z > 0;
    const tilt = model.rolling || airborne
      ? model.spin
      : (model.hp < model.maxHp ? 0.14 * model.hitDir : 0) + shakeNorm * 0.12 * model.hitDir;

    this.sprite.y = -model.z;
    this.sprite.rotation = tilt;

    const shadowScale = Math.max(0.55, 1 - model.z * 0.015);
    this.shadow.scale.set(shadowScale, shadowScale);
    this.shadow.alpha = Math.max(0.14, 0.34 - model.z * 0.005);

    const dented = model.hp < model.maxHp;
    this.sprite.tint = model.flash > 5
      ? 0xffffff
      : model.flash > 0
        ? 0xd6ecff
        : dented
          ? 0xd2d8e0
          : 0xffffff;
  }
}
