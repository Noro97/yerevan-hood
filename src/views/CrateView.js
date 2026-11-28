import { Container, Graphics } from "pixi.js";
import { SCALE_CONFIG } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";

export class CrateView extends Container {
  constructor() {
    super();
    const tex = textureManager.textures.crate;
    this.sprite = textureManager.createSprite(tex);
    this.addChild(this.sprite);

    // Pre-allocated splinter/crack overlay revealed when crate is damaged (hp < maxHp)
    this.crack = new Graphics();
    this.crack
      .moveTo(-14, -34).lineTo(-4, -22).lineTo(-10, -11).lineTo(2, -5)
      .moveTo(10, -32).lineTo(2, -19).lineTo(12, -9)
      .stroke({ width: 2, color: 0x1e120a, alpha: 0.85 });
    this.crack
      .moveTo(-13, -34).lineTo(-3, -22).lineTo(-9, -11)
      .stroke({ width: 1, color: 0xe8c488, alpha: 0.45 });
    this.crack.visible = false;
    this.addChild(this.crack);

    this.scale.set(SCALE_CONFIG.CRATE_SCALE);
  }

  updateView(dt, model) {
    const shakeNorm = model.shake > 0 ? model.shake / 12 : 0;
    const recoilX = shakeNorm > 0 ? Math.sin(model.shake * 2.1) * shakeNorm * 5.5 * model.hitDir : 0;
    this.x = model.x + recoilX;
    this.y = model.y;
    this.zIndex = model.y;

    const damaged = model.hp < (model.maxHp ?? 2);
    this.crack.visible = damaged;
    this.rotation = shakeNorm > 0 ? model.hitDir * shakeNorm * 0.11 : (damaged ? 0.035 * model.hitDir : 0);

    const s = SCALE_CONFIG.CRATE_SCALE;
    const sq = shakeNorm * 0.1;
    this.scale.set(s * (1 + sq), s * (1 - sq));

    this.sprite.tint = model.flash > 5 ? 0xffffff : model.flash > 0 ? 0xffd088 : (damaged ? 0xebdcc4 : 0xffffff);
  }
}
