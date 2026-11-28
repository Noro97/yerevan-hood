import { Container, Graphics, Sprite, TilingSprite } from "pixi.js";
import { LAYERS, PARALLAX, W, WORLD_W } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";
import level from "../data/level.js";

export { LAYERS };

const TILED_WORLD_LAYERS = new Set(["street", "fences", "cables"]);
const CHAPTER_LAMP_ALPHA = { 1: 0.95, 2: 1.32, 3: 0.72 };

// Measured lit window patches in anchor-relative coords [dx, dy, w, h, color]
// Derived from assets/textures/buildings/building_0..8.png for warm Chapter 2 (Night) glow.
const NIGHT_WINDOWS = {
  0: [[36, -214, 38, 60, 0xffbe52], [120, -214, 38, 60, 0xffb044], [34, -76, 26, 36, 0xffc864]],
  1: [[42, -176, 36, 44, 0xffc055], [112, -176, 36, 44, 0xffb248], [32, -84, 58, 48, 0xffae3c]],
  2: [
    [25, -238, 22, 26, 0xffc25c], [56, -196, 50, 34, 0xffb850], [160, -194, 22, 26, 0xffcc70],
    [114, -148, 22, 26, 0xffbc54], [160, -104, 22, 26, 0xffc666],
    [4, -56, 178, 50, 0xa8f0e4], // ԽԱՆՈՒԹ 24/7 bright shopfront
  ],
  3: [[32, -166, 36, 36, 0xffc058], [140, -166, 36, 36, 0xffb64c], [24, -94, 92, 54, 0xffcc6e]],
  4: [
    [110, -212, 26, 32, 0xffc05a], [200, -212, 26, 32, 0xffb850], [22, -144, 24, 32, 0xffc460],
    [114, -70, 52, 46, 0xffe4a0], [192, -68, 30, 56, 0xd4efff],
  ],
  5: [
    [42, -176, 30, 28, 0xffbe54], [114, -176, 32, 28, 0xffc662],
    [114, -116, 32, 28, 0xffb84e], [30, -54, 34, 32, 0xffc25c], [168, -54, 30, 32, 0xffb84e],
  ],
  6: [[70, -226, 24, 34, 0xffbe56], [172, -226, 24, 34, 0xffc660], [122, -168, 24, 34, 0xffb84e], [18, -112, 24, 32, 0xffc258]],
  7: [[24, -212, 22, 32, 0xffb648], [72, -212, 22, 32, 0xffc258], [70, -142, 24, 40, 0xffb044]],
  8: [[36, -162, 38, 36, 0xffc660], [138, -162, 104, 40, 0xffd27a], [184, -78, 36, 56, 0xffbe52]],
};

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

function makeCarLights() {
  const g = new Graphics();
  // Feathered multi-layer headlight beam sloping slightly forward-down onto the street
  g.poly([-48, -19, -112, -24, -116, 4, -48, -10]).fill({ color: 0xffec9c, alpha: 0.055 });
  g.poly([-48, -18, -90, -21, -94, -1, -48, -11]).fill({ color: 0xfff3ba, alpha: 0.085 });
  g.poly([-48, -17, -68, -19, -71, -6, -48, -12]).fill({ color: 0xfff9dc, alpha: 0.11 });
  g.ellipse(-84, 0, 28, 7).fill({ color: 0xffeaa0, alpha: 0.055 });
  // Soft concentric headlight lens halo
  g.circle(-49, -16, 10).fill({ color: 0xfff0b8, alpha: 0.09 });
  g.circle(-49, -16, 5.5).fill({ color: 0xfff8d8, alpha: 0.24 });
  g.circle(-49, -16, 2.6).fill({ color: 0xffffff, alpha: 0.65 });
  // Amber front blinker
  g.circle(-47, -12, 6.5).fill({ color: 0xff9824, alpha: 0.16 });
  g.circle(-47, -12, 2.8).fill({ color: 0xffb238, alpha: 0.55 });
  // Soft concentric crimson taillight halo
  g.circle(49, -18, 14).fill({ color: 0xff3b2c, alpha: 0.08 });
  g.circle(49, -18, 7).fill({ color: 0xff4e3d, alpha: 0.20 });
  g.circle(49, -18, 3).fill({ color: 0xff8070, alpha: 0.55 });
  g.blendMode = "add";
  g.visible = false;
  return g;
}

/**
 * The street, built from src/data/level.js. Sky / far / mid scroll with parallax; street, fences,
 * buildings, night window glows, lamp light cones and cables are world scenery; props are y-sorted
 * with the fighters in the scene's actors layer; fore is drawn in front of everything.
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
    this.nightWindowLayer = new Container();
    this.nightWindowLayer.alpha = 0;
    this.lampGlowLayer = new Container();
    this.cables = new TilingSprite({ texture: tex.cables, width: WORLD_W, height: tex.cables.height });
    this.scenery.addChild(
      this.street, this.fences, this.groundShadow,
      this.buildingLayer, this.nightWindowLayer, this.lampGlowLayer, this.cables,
    );

    this.fore = new TilingSprite({ texture: tex.fore, width: W, height: tex.fore.height });

    this.buildings = [];
    this.propsList = [];
    this.lampXs = [];
    this.lampGlows = [];
    this.actorsRef = null;
    this.skipInteractiveBins = true;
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
    const baseY = this.level.buildings?.[0]?.y ?? 389;
    this.groundShadow.clear();
    this.groundShadow.rect(0, baseY - 2, worldW, 5).fill({ color: 0x160f1d, alpha: 0.34 });
    this.groundShadow.rect(0, baseY + 3, worldW, 5).fill({ color: 0x160f1d, alpha: 0.16 });
    this.groundShadow.rect(0, baseY + 8, worldW, 5).fill({ color: 0x160f1d, alpha: 0.06 });
  }

  buildBuildings() {
    const textures = textureManager.textures.buildings;
    for (const sprite of this.buildings) sprite.destroy();
    for (const w of this.nightWindowLayer.removeChildren()) if (!w.destroyed) w.destroy();

    this.buildings = this.level.buildings.map((b) => {
      const texIdx = b.texture % textures.length;
      const sprite = textureManager.createSprite(textures[texIdx]);
      sprite.position.set(b.x, b.y);
      sprite.scale.set(b.scaleX, b.scaleY);
      sprite.visible = b.visible;
      this.buildingLayer.addChild(sprite);

      const rects = NIGHT_WINDOWS[texIdx];
      if (b.visible && rects) {
        const g = new Graphics();
        for (const [rx, ry, rw, rh, col] of rects) {
          g.roundRect(rx - 5, ry - 5, rw + 10, rh + 10, 7).fill({ color: col, alpha: 0.045 });
          g.roundRect(rx + 1, ry + 1, Math.max(4, rw - 2), Math.max(4, rh - 2), 2).fill({ color: col, alpha: 0.16 });
        }
        g.position.set(b.x, b.y);
        g.scale.set(b.scaleX, b.scaleY);
        g.blendMode = "add";
        this.nightWindowLayer.addChild(g);
      }
      return sprite;
    });
  }

  /** Props are y-sorted with the fighters, so they live in the scene's actors layer. */
  buildProps(actors) {
    this.actorsRef = actors;
    for (const p of this.propsList) {
      if (!p.sprite.destroyed) p.sprite.destroy();
      if (p.carLights && !p.carLights.destroyed) p.carLights.destroy();
    }
    for (const g of this.lampGlowLayer.removeChildren()) if (!g.destroyed) g.destroy();
    this.lampGlows = [];

    this.propsList = this.level.props
      .filter((cfg) => !(this.skipInteractiveBins && cfg.type === "bin"))
      .map((cfg) => {
      const tex = textureManager.textures.props;
      const sprite = textureManager.createSprite(tex[cfg.type] || tex.lamp);
      actors.addChild(sprite);
      let glow = null;
      let carLights = null;
      if (cfg.type === "lamp") {
        glow = makeLampGlow();
        this.lampGlowLayer.addChild(glow);
        this.lampGlows.push(glow);
      } else if (cfg.type === "lada") {
        carLights = makeCarLights();
        actors.addChild(carLights);
      }
      const prop = {
        cfg, sprite, glow, carLights,
        id: cfg.id, type: cfg.type, x: cfg.x, y: cfg.y,
        shake: 0, hitDir: 1, alarmTimer: 0,
      };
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
    const { cfg, sprite, glow, carLights } = prop;
    Object.assign(prop, { x: cfg.x, y: cfg.y, type: cfg.type });
    sprite.position.set(cfg.x, cfg.y);
    sprite.scale.set(cfg.scale);
    sprite.rotation = 0;
    sprite.zIndex = cfg.y;
    if (glow && !glow.destroyed) {
      glow.position.set(cfg.x, cfg.y);
      glow.scale.set(cfg.scale);
    }
    if (carLights && !carLights.destroyed) {
      carLights.position.set(cfg.x, cfg.y);
      carLights.scale.set(cfg.scale);
      carLights.zIndex = cfg.y + 0.5;
    }
    this.updateLamps();
  }

  /** Triggers suspension rock and headlight/taillight alarm flashes on a hit parked car. */
  triggerPropHit(propId, dir = 1) {
    const prop = this.propsList.find((p) => p.id === propId);
    if (!prop || prop.type !== "lada") return false;
    prop.shake = 14;
    prop.hitDir = dir || 1;
    prop.alarmTimer = 135;
    return true;
  }

  /** Gentle chapter-aware street-lamp glow, night window glow, and parked-car suspension/alarm animation. */
  update(dt, chapter = 1) {
    this.animTime += dt;
    const base = CHAPTER_LAMP_ALPHA[chapter] ?? 0.95;
    for (let i = 0; i < this.lampGlows.length; i++) {
      const g = this.lampGlows[i];
      if (!g.destroyed) {
        g.alpha = base * (0.92 + 0.08 * Math.sin(this.animTime * 0.045 + i * 1.7));
      }
    }

    // Warm glowing windows fade in smoothly during Chapter 2 (Night)
    const targetWinAlpha = chapter === 2 ? 0.85 : (chapter === 1 ? 0.16 : 0.0);
    const ease = Math.min(1, 0.08 * dt);
    this.nightWindowLayer.alpha += (targetWinAlpha - this.nightWindowLayer.alpha) * ease;

    // Parked Lada suspension shake and blinking alarm headlights
    for (const p of this.propsList) {
      if (p.type !== "lada" || p.sprite.destroyed) continue;
      if (p.shake > 0) {
        p.shake = Math.max(0, p.shake - dt);
        const k = p.shake / 14;
        p.sprite.x = p.cfg.x + Math.sin(p.shake * 2.2) * k * 4.5 * p.hitDir;
        p.sprite.rotation = p.hitDir * Math.sin(p.shake * 1.5) * k * 0.03;
      } else {
        p.sprite.x = p.cfg.x;
        p.sprite.rotation = 0;
      }
      if (p.carLights && !p.carLights.destroyed) {
        if (p.alarmTimer > 0) {
          p.alarmTimer = Math.max(0, p.alarmTimer - dt);
          p.carLights.visible = Math.sin(p.alarmTimer * 0.42) > 0;
          p.carLights.position.set(p.sprite.x, p.sprite.y);
          p.carLights.rotation = p.sprite.rotation;
        } else {
          p.carLights.visible = false;
        }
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
