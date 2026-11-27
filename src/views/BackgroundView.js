import { Container, Graphics, Sprite, TilingSprite } from "pixi.js";
import { LAYERS, PARALLAX, W, WORLD_W } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";
import level from "../data/level.js";

export { LAYERS };

const TILED_WORLD_LAYERS = new Set(["street", "fences", "cables"]);
const CHAPTER_LAMP_ALPHA = { 1: 0.95, 2: 1.25, 3: 0.72 };

function makeLampGlow() {
  const g = new Graphics();
  // Soft multi-layer feathered volumetric glow around the hanging lantern at (0, -133)
  g.circle(0, -133, 34).fill({ color: 0xffc864, alpha: 0.06 });
  g.circle(0, -133, 22).fill({ color: 0xffd682, alpha: 0.11 });
  g.circle(0, -133, 12).fill({ color: 0xfff0be, alpha: 0.22 });
  // Feathered nested light cones (zero harsh geometric spotlight edges)
  g.poly([-14, -124, 14, -124, 86, 44, -86, 44]).fill({ color: 0xffc660, alpha: 0.025 });
  g.poly([-10, -124, 10, -124, 62, 42, -62, 42]).fill({ color: 0xffcf70, alpha: 0.032 });
  g.poly([-6, -124, 6, -124, 38, 38, -38, 38]).fill({ color: 0xffe096, alpha: 0.032 });
  // Feathered warm asphalt light pool
  g.ellipse(0, 38, 82, 20).fill({ color: 0xffc660, alpha: 0.035 });
  g.ellipse(0, 38, 56, 14).fill({ color: 0xffd27a, alpha: 0.05 });
  g.ellipse(0, 38, 32, 8).fill({ color: 0xffe4a0, alpha: 0.05 });
  g.blendMode = "add";
  return g;
}

/**
 * The street, built from src/data/level.js. Sky / far / mid scroll with parallax; street, fences,
 * buildings, lamp light cones and cables are world scenery; props are y-sorted with the fighters
 * in the scene's actors layer; fore is drawn in front of everything.
 */
export class BackgroundView {
  constructor() {
    const tex = textureManager.textures;
    this.level = level;

    this.sky = new Sprite(tex.sky);
    this.far = new Sprite(tex.far);
    this.mid = new Sprite(tex.mid);

    this.scenery = new Container();
    this.street = new TilingSprite({ texture: tex.street, width: WORLD_W, height: tex.street.height });
    this.fences = new TilingSprite({ texture: tex.fences, width: WORLD_W, height: tex.fences.height });
    this.groundShadow = new Graphics();
    this.buildingLayer = new Container();
    this.lampGlowLayer = new Container();
    this.cables = new TilingSprite({ texture: tex.cables, width: WORLD_W, height: tex.cables.height });
    this.scenery.addChild(this.street, this.fences, this.groundShadow, this.buildingLayer, this.lampGlowLayer, this.cables);

    this.fore = new TilingSprite({ texture: tex.fore, width: W, height: tex.fore.height });

    this.buildings = [];
    this.propsList = [];
    this.lampXs = [];
    this.lampGlows = [];
    this.actorsRef = null;
    this.camX = 0;
    this.animTime = 0;

    this.applyLayers();
    this.buildBuildings();
  }

  applyLayers() {
    const worldW = this.level.worldWidth ?? WORLD_W;
    for (const name of LAYERS) {
      const t = this.level.layers[name];
      const sprite = this[name];
      if (TILED_WORLD_LAYERS.has(name)) {
        sprite.position.set(t.x, t.y);
        sprite.width = worldW;
        sprite.height = sprite.texture.height * t.scaleY;
        sprite.tileScale.set(t.scaleX, t.scaleY);
      } else if (name === "fore") {
        sprite.position.set(0, t.y);
        sprite.width = W;
        sprite.height = sprite.texture.height * t.scaleY;
        sprite.tileScale.set(t.scaleX, t.scaleY);
      } else {
        sprite.position.set(t.x, t.y);
        sprite.scale.set(t.scaleX, t.scaleY);
      }
      sprite.alpha = t.alpha;
      sprite.visible = t.visible;
    }
    this.drawGroundShadow(worldW);
    this.updateCamera(this.camX);
  }

  /** Soft ambient-occlusion shadow grounding courtyard walls & building foundations onto the sidewalk. */
  drawGroundShadow(worldW) {
    const baseY = this.level.buildings?.[0]?.y ?? 382;
    this.groundShadow.clear();
    this.groundShadow.rect(0, baseY - 2, worldW, 5).fill({ color: 0x160f1d, alpha: 0.34 });
    this.groundShadow.rect(0, baseY + 3, worldW, 5).fill({ color: 0x160f1d, alpha: 0.16 });
    this.groundShadow.rect(0, baseY + 8, worldW, 5).fill({ color: 0x160f1d, alpha: 0.06 });
  }

  buildBuildings() {
    const textures = textureManager.textures.buildings;
    for (const sprite of this.buildings) sprite.destroy();
    this.buildings = this.level.buildings.map((b) => {
      const sprite = textureManager.createSprite(textures[b.texture % textures.length]);
      sprite.position.set(b.x, b.y);
      sprite.scale.set(b.scaleX, b.scaleY);
      sprite.visible = b.visible;
      this.buildingLayer.addChild(sprite);
      return sprite;
    });
  }

  /** Props are y-sorted with the fighters, so they live in the scene's actors layer. */
  buildProps(actors) {
    this.actorsRef = actors;
    for (const p of this.propsList) if (!p.sprite.destroyed) p.sprite.destroy();
    for (const g of this.lampGlowLayer.removeChildren()) if (!g.destroyed) g.destroy();
    this.lampGlows = [];

    this.propsList = this.level.props.map((cfg) => {
      const tex = textureManager.textures.props;
      const sprite = textureManager.createSprite(tex[cfg.type] || tex.lamp);
      actors.addChild(sprite);
      let glow = null;
      if (cfg.type === "lamp") {
        glow = makeLampGlow();
        this.lampGlowLayer.addChild(glow);
        this.lampGlows.push(glow);
      }
      const prop = { cfg, sprite, glow, id: cfg.id, type: cfg.type, x: cfg.x, y: cfg.y };
      this.placeProp(prop);
      return prop;
    });
    this.updateLamps();
  }

  /** Lamp positions for the fighters' warm lamp glow; refreshed whenever props move. */
  updateLamps() {
    this.lampXs = this.propsList.filter((p) => p.type === "lamp").map((p) => p.x);
  }

  placeProp(prop) {
    const { cfg, sprite, glow } = prop;
    Object.assign(prop, { x: cfg.x, y: cfg.y, type: cfg.type });
    sprite.position.set(cfg.x, cfg.y);
    sprite.scale.set(cfg.scale);
    sprite.zIndex = cfg.y;
    if (glow && !glow.destroyed) {
      glow.position.set(cfg.x, cfg.y);
      glow.scale.set(cfg.scale);
    }
    this.updateLamps();
  }

  /** Gentle chapter-aware street-lamp glow breathing (purely cosmetic, dt-scaled). */
  update(dt, chapter = 1) {
    this.animTime += dt;
    const base = CHAPTER_LAMP_ALPHA[chapter] ?? 0.95;
    for (let i = 0; i < this.lampGlows.length; i++) {
      const g = this.lampGlows[i];
      if (!g.destroyed) {
        g.alpha = base * (0.92 + 0.08 * Math.sin(this.animTime * 0.045 + i * 1.7));
      }
    }
  }

  /** Re-reads everything from the level data (studio Level tab). */
  applyLevel() {
    this.applyLayers();
    this.buildBuildings();
    if (this.actorsRef && !this.actorsRef.destroyed) this.buildProps(this.actorsRef);
  }

  updateCamera(camX) {
    this.camX = camX;
    for (const [name, factor] of Object.entries(PARALLAX)) {
      if (name === "fore") {
        this.fore.tilePosition.x = this.level.layers.fore.x - camX * factor;
      } else {
        this[name].x = this.level.layers[name].x - camX * factor;
      }
    }
  }
}
