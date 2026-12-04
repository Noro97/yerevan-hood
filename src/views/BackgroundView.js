import { Container, Graphics, Sprite, TilingSprite } from "pixi.js";
import { LAYERS, PARALLAX, W, WORLD_W } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";
import level from "../data/level.js";

export { LAYERS };

const TILED_WORLD_LAYERS = new Set(["street", "fences", "cables"]);
const CHAPTER_LAMP_ALPHA = { 1: 0.95, 2: 1.32, 3: 0.72 };
const BIRD_COUNT = 5;
const SMOKE_WISPS_PER_STALL = 12;
const MOTHS_PER_LAMP = 3;

function makeBirdGraphic() {
  const g = new Graphics();
  // Stylized distant swallow/pigeon silhouette (wing flap animated via scale.y -> zero re-tessellation)
  g.moveTo(-9, 2.5).quadraticCurveTo(-4.5, -5.5, 0, -1).quadraticCurveTo(4.5, -5.5, 9, 2.5)
    .stroke({ width: 2.1, color: 0x160d22, cap: "round" });
  return g;
}

function makeSmokeWisp() {
  const g = new Graphics();
  g.circle(0, 0, 14).fill({ color: 0xffffff, alpha: 0.24 });
  g.circle(5, -3, 9).fill({ color: 0xffffff, alpha: 0.2 });
  return g;
}

function makeGrillGlow() {
  const g = new Graphics();
  g.ellipse(0, 0, 26, 22).fill({ color: 0xff9b3a, alpha: 0.14 });
  g.ellipse(0, 2, 14, 14).fill({ color: 0xffcc68, alpha: 0.22 });
  g.blendMode = "add";
  return g;
}

function makeSkyFlash() {
  const g = new Graphics();
  g.rect(0, 0, W, 190).fill({ color: 0xffffff, alpha: 0.55 });
  g.rect(0, 190, W, 130).fill({ color: 0xffffff, alpha: 0.28 });
  g.rect(0, 320, W, 110).fill({ color: 0xffffff, alpha: 0.1 });
  g.blendMode = "add";
  g.alpha = 0;
  g.visible = false;
  return g;
}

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
    this.skyFx = new Container();
    this.mid = new Sprite(tex.mid);

    this.skyFlash = makeSkyFlash();
    this.skyFlashTimer = 0;
    this.skyFlashMax = 1;
    this.skyFlashPeak = 0;
    this.skyFx.addChild(this.skyFlash);

    this.birds = [];
    for (let i = 0; i < BIRD_COUNT; i++) {
      const g = makeBirdGraphic();
      this.skyFx.addChild(g);
      this.birds.push({
        g,
        x: (i / BIRD_COUNT) * (W + 160) - 60 + Math.random() * 70,
        baseY: 82 + (i % 3) * 32 + Math.random() * 18,
        speed: 0.42 + Math.random() * 0.26,
        scale: 0.8 + (i % 3) * 0.22,
        flapPhase: Math.random() * Math.PI * 2,
        flapRate: 0.12 + Math.random() * 0.05,
        bobPhase: Math.random() * Math.PI * 2,
      });
    }

    this.scenery = new Container();
    this.street = new TilingSprite({ texture: tex.street, width: WORLD_W, height: tex.street.height });
    this.fences = new TilingSprite({ texture: tex.fences, width: WORLD_W, height: tex.fences.height });
    this.groundShadow = new Graphics();
    this.buildingLayer = new Container();
    this.nightWindowLayer = new Container();
    this.nightWindowLayer.alpha = 0;
    this.smokeLayer = new Container();
    this.lampGlowLayer = new Container();
    this.cables = new TilingSprite({ texture: tex.cables, width: WORLD_W, height: tex.cables.height });
    this.scenery.addChild(
      this.street, this.fences, this.groundShadow,
      this.buildingLayer, this.nightWindowLayer, this.smokeLayer, this.lampGlowLayer, this.cables,
    );

    this.fore = new TilingSprite({ texture: tex.fore, width: W, height: tex.fore.height });

    this.buildings = [];
    this.smokeWisps = [];
    this.grillGlows = [];
    this.propsList = [];
    this.lampXs = [];
    this.lampGlows = [];
    this.lampMoths = [];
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
    for (const s of this.smokeLayer.removeChildren()) if (!s.destroyed) s.destroy();
    this.smokeWisps = [];
    this.grillGlows = [];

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

      // Building 1 is the Kond Shawarma / Mangal stall: add flickering grill glow & rising smoke plume
      if (b.visible && texIdx === 1) {
        const grillX = b.x + 62 * b.scaleX;
        const grillY = b.y - 54 * b.scaleY;
        const glow = makeGrillGlow();
        glow.position.set(grillX, grillY);
        glow.scale.set(b.scaleX * 0.9, b.scaleY * 0.9);
        this.smokeLayer.addChild(glow);
        this.grillGlows.push({ g: glow, phase: Math.random() * Math.PI * 2 });

        const ventX = b.x + 86 * b.scaleX;
        const ventY = b.y - 88 * b.scaleY;
        for (let i = 0; i < SMOKE_WISPS_PER_STALL; i++) {
          const wisp = makeSmokeWisp();
          this.smokeLayer.addChild(wisp);
          this.smokeWisps.push({
            g: wisp,
            originX: ventX,
            originY: ventY,
            age: (i / SMOKE_WISPS_PER_STALL) * 140,
            maxAge: 120 + Math.random() * 45,
            driftX: 0.18 + Math.random() * 0.14,
            riseY: 0.55 + Math.random() * 0.25,
            phase: Math.random() * Math.PI * 2,
          });
        }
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
    this.lampMoths = [];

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
        for (let m = 0; m < MOTHS_PER_LAMP; m++) {
          const mg = new Graphics();
          mg.circle(0, 0, 1.35).fill(0xfff5d4);
          mg.blendMode = "add";
          this.lampGlowLayer.addChild(mg);
          this.lampMoths.push({
            g: mg,
            propCfg: cfg,
            rx: 10 + Math.random() * 14,
            ry: 6 + Math.random() * 10,
            fx: 0.065 + Math.random() * 0.04,
            fy: 0.09 + Math.random() * 0.055,
            phase: Math.random() * Math.PI * 2,
          });
        }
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

  /** Triggers a dramatic atmospheric sky flash (boss arrival, enrage, or Lightning Super). */
  triggerSkyFlash(color = 0xffe49c, strength = 0.52, duration = 26) {
    if (!this.skyFlash || this.skyFlash.destroyed) return;
    this.skyFlash.tint = color;
    this.skyFlashPeak = Math.max(this.skyFlashPeak * 0.5, strength);
    this.skyFlashMax = Math.max(8, duration);
    this.skyFlashTimer = this.skyFlashMax;
    this.skyFlash.visible = true;
    this.skyFlash.alpha = this.skyFlashPeak;
  }

  /** Gentle chapter-aware street-lamp glow, moths, mangal smoke, birds, sky flash, and Lada alarm. */
  update(dt, chapter = 1) {
    this.animTime += dt;
    const base = CHAPTER_LAMP_ALPHA[chapter] ?? 0.95;
    for (let i = 0; i < this.lampGlows.length; i++) {
      const g = this.lampGlows[i];
      if (!g.destroyed) {
        g.alpha = base * (0.92 + 0.08 * Math.sin(this.animTime * 0.045 + i * 1.7));
      }
    }

    // Nocturnal moths orbiting hanging street lanterns (brightest in Chapter 2 Night & Chapter 3 Gorge)
    const mothVis = chapter === 2 ? 0.85 : (chapter === 3 ? 0.62 : 0.35);
    for (const m of this.lampMoths) {
      if (m.g.destroyed) continue;
      const t = this.animTime;
      const cx = m.propCfg.x;
      const cy = m.propCfg.y - 133 * m.propCfg.scale;
      m.g.position.set(
        cx + Math.sin(t * m.fx + m.phase) * m.rx,
        cy + Math.cos(t * m.fy + m.phase * 1.3) * m.ry,
      );
      m.g.alpha = mothVis * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.28 + m.phase)));
    }

    // Warm rising shawarma/mangal smoke plumes + flickering grill glow in Kond Market
    const smokeColor = chapter === 2 ? 0xe6d4be : 0xf7e9d6;
    const smokeAlphaMul = chapter === 2 ? 0.68 : 0.52;
    for (const gl of this.grillGlows) {
      if (!gl.g.destroyed) {
        const chMul = chapter === 2 ? 1.25 : 0.85;
        gl.g.alpha = chMul * (0.78 + 0.22 * Math.sin(this.animTime * 0.14 + gl.phase));
      }
    }
    for (const w of this.smokeWisps) {
      if (w.g.destroyed) continue;
      w.age += dt;
      if (w.age >= w.maxAge) w.age %= w.maxAge;
      const p = w.age / w.maxAge;
      const sway = Math.sin(w.age * 0.055 + w.phase) * (5 + p * 14);
      w.g.position.set(w.originX + w.driftX * w.age + sway, w.originY - w.riseY * w.age);
      w.g.scale.set(0.45 + p * 1.65, 0.4 + p * 1.3);
      w.g.tint = smokeColor;
      const env = p < 0.16 ? p / 0.16 : Math.max(0, 1 - (p - 0.16) / 0.84);
      w.g.alpha = env * smokeAlphaMul;
    }

    // Distant twilight/dawn bird flock gliding behind Kond roofs (fades gently at deep night)
    const birdAlpha = chapter === 2 ? 0.1 : (chapter === 3 ? 0.65 : 0.82);
    for (const b of this.birds) {
      if (b.g.destroyed) continue;
      b.x += b.speed * dt;
      if (b.x > W + 40) {
        b.x = -30 - Math.random() * 50;
        b.baseY = 82 + Math.random() * 88;
      }
      b.flapPhase += b.flapRate * dt;
      b.bobPhase += 0.032 * dt;
      b.g.position.set(b.x, b.baseY + Math.sin(b.bobPhase) * 6);
      const wing = Math.sin(b.flapPhase);
      b.g.scale.set(b.scale, b.scale * (0.28 + 0.72 * Math.abs(wing)) * (wing >= 0 ? 1 : -0.65));
      b.g.alpha = birdAlpha;
    }

    // Dramatic sky lightning / boss aura flash decay
    if (this.skyFlash && !this.skyFlash.destroyed && this.skyFlashTimer > 0) {
      this.skyFlashTimer = Math.max(0, this.skyFlashTimer - dt);
      const frac = this.skyFlashTimer / this.skyFlashMax;
      // Double-strobe envelope near peak for crisp lightning feel
      const strobe = frac > 0.72 ? (0.7 + 0.3 * Math.sin(frac * 45)) : 1;
      this.skyFlash.alpha = this.skyFlashPeak * frac * frac * strobe;
      if (this.skyFlashTimer <= 0) {
        this.skyFlash.visible = false;
        this.skyFlashPeak = 0;
      }
    }

    // Warm glowing windows fade in smoothly during Chapter 2 (Night) with subtle home life breathe
    const targetWinAlpha = chapter === 2 ? (0.83 + 0.05 * Math.sin(this.animTime * 0.03)) : (chapter === 1 ? 0.16 : 0.0);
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
