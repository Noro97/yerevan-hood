import { Container, Graphics, Sprite, Texture, TilingSprite } from "pixi.js";
import { H, LAYERS, PARALLAX, W, WORLD_W } from "../core/Constants.js";
import { textureManager } from "../core/TextureManager.js";
import level from "../data/level.js";

export { LAYERS };

const TILED_WORLD_LAYERS = new Set(["street", "fences", "cables"]);
const CHAPTER_LAMP_ALPHA = { 1: 0.94, 2: 1.28, 3: 0.84 };
const BIRD_COUNT = 5;
const STAR_COUNT = 42;
const RAIN_COUNT = 68;
const SPLASH_COUNT = 24;
const SMOKE_WISPS_PER_STALL = 12;
const MOTHS_PER_LAMP = 3;
const ALLEY_CAT_SPOTS = [
  { x: 695, y: 374, facing: -1 },
  { x: 3960, y: 375, facing: 1 },
];
const PIGEON_SPOTS = [
  { x: 525, y: 394, facing: 1 }, { x: 544, y: 396, facing: -1 }, { x: 562, y: 393, facing: -1 },
  { x: 1965, y: 394, facing: 1 }, { x: 1986, y: 396, facing: -1 }, { x: 2004, y: 393, facing: 1 },
  { x: 3530, y: 394, facing: -1 }, { x: 3550, y: 396, facing: 1 }, { x: 3568, y: 393, facing: -1 },
];
const LIGHTMAP_DIV = 4; // 1/4 res world lightmap (1260×135), bilinearly upscaled smoothly across 5040×540
const LAMP_BULB_Y = -178; // Measured sodium-vapor cobra-head lens center relative to anchor (res:2 190px lamp)

// Per-chapter ambient shadow & sky grading:
// Multiply lightmap dims everything outside lamp cones; carved warm-white radial pools restore
// full normal clarity directly underneath each glowing streetlamp.
export const CHAPTER_LIGHTING = {
  1: { // Late Kond Dusk — moody twilight shadows with bright warm pools under lamps
    skyTop: "rgb(142, 128, 168)",
    ambient: "rgb(140, 132, 166)",
    lampStrength: 0.92,
    windowSpill: 0.14,
    skyTint: 0xf4e4f8,
    farTint: 0xebd9f0,
    midTint: 0xdfd0ea,
    starAlpha: 0,
  },
  2: { // Deep Kond Night — genuinely dim nocturnal street & buildings, full clarity ONLY under lamps
    skyTop: "rgb(34, 42, 78)",
    ambient: "rgb(48, 56, 98)",
    lampStrength: 1.0,
    windowSpill: 0.34,
    skyTint: 0x3f4c86,
    farTint: 0x3c4880,
    midTint: 0x364276,
    starAlpha: 0.92,
  },
  3: { // Pre-Dawn Gorge — cool blue-violet twilight with golden horizon & glowing streetlamps
    skyTop: "rgb(116, 112, 150)",
    ambient: "rgb(104, 108, 144)",
    lampStrength: 0.94,
    windowSpill: 0.08,
    skyTint: 0xdccce4,
    farTint: 0xc8bed8,
    midTint: 0xb2accb,
    starAlpha: 0.24,
  },
};

function makeBirdGraphic() {
  const g = new Graphics();
  // Stylized distant swallow/pigeon silhouette (wing flap animated via scale.y -> zero re-tessellation)
  g.moveTo(-9, 2.5).quadraticCurveTo(-4.5, -5.5, 0, -1).quadraticCurveTo(4.5, -5.5, 9, 2.5)
    .stroke({ width: 2.1, color: 0x160d22, cap: "round" });
  return g;
}

function makeStarGraphic(radius) {
  const g = new Graphics();
  g.circle(0, 0, radius).fill(0xfff6dc);
  if (radius >= 1.35) {
    g.circle(0, 0, radius * 2.1).fill({ color: 0xffe8b0, alpha: 0.22 });
  }
  g.blendMode = "add";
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
  g.ellipse(0, 0, 26, 22).fill({ color: 0xff9b3a, alpha: 0.16 });
  g.ellipse(0, 2, 14, 14).fill({ color: 0xffcc68, alpha: 0.26 });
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

/** Crisp Kond curb cast-iron red fire hydrant sprite (body + detachable brass cap + live geyser graphics). */
function makeHydrantNode() {
  const root = new Container();
  const body = new Graphics();
  // Soft sidewalk contact shadow
  body.ellipse(0, 2, 16, 4.5).fill({ color: 0x0c0714, alpha: 0.42 });
  // Cast-iron bolted base flange
  body.roundRect(-11, -5, 22, 6, 2).fill(0x5a181e);
  body.roundRect(-9, -28, 18, 24, 3).fill(0xb92c34);
  // Specular highlight & weathered dark shade
  body.rect(-7, -27, 4, 21).fill({ color: 0xe25b58, alpha: 0.72 });
  body.rect(4, -27, 4, 21).fill({ color: 0x6b141a, alpha: 0.65 });
  // Side brass hose nozzles
  body.roundRect(-14, -22, 5, 7, 2).fill(0xd6a64c);
  body.roundRect(9, -22, 5, 7, 2).fill(0xb88636);
  // Center front steamer cap
  body.circle(0, -18, 4.5).fill(0x881b22);
  body.circle(0, -18, 2.8).fill(0xdcb05c);
  // Upper collar
  body.roundRect(-11, -30, 22, 4, 2).fill(0x982028);

  const cap = new Graphics();
  cap.moveTo(-9, -30).quadraticCurveTo(0, -40, 9, -30).closePath().fill(0xc9353c);
  cap.roundRect(-2.5, -40, 5, 4, 1).fill(0xe4be6a);

  const geyser = new Graphics();
  geyser.visible = false;
  root.addChild(body, cap, geyser);
  return { root, cap, geyser };
}

/** Sleek silhouetted Kond alley cat perched on courtyard walls with amber night eyes & swaying tail. */
function makeAlleyCatNode() {
  const root = new Container();
  const body = new Graphics();
  // Sitting silhouette
  body.ellipse(0, -9, 7.5, 9).fill(0x140d1d);
  body.circle(0, -20, 5.5).fill(0x140d1d);
  // Pointy ears
  body.poly([-5, -23, -3.5, -30, -0.5, -24.5]).fill(0x140d1d);
  body.poly([5, -23, 3.5, -30, 0.5, -24.5]).fill(0x140d1d);
  // Warm amber eyes (stand out subtly at dusk & night)
  body.circle(-2, -20.5, 1.15).fill(0xffcf5a);
  body.circle(2, -20.5, 1.15).fill(0xffcf5a);

  const tail = new Graphics();
  tail.moveTo(0, 0).bezierCurveTo(9, -2, 13, -12, 8, -19).stroke({ width: 2.4, color: 0x140d1d, cap: "round" });
  tail.position.set(5, -4);
  root.addChild(tail, body);
  return { root, tail };
}

/** Plump Kond courtyard pigeon perched on sidewalks; flaps away diagonally when combat breaks out. */
function makePigeonNode() {
  const root = new Container();
  const body = new Graphics();
  body.ellipse(0, -4.5, 5.5, 3.6).fill(0x7c879c);
  body.ellipse(-1, -5, 3.4, 2.2).fill(0x9ca7bd);
  body.circle(4.5, -8.5, 2.6).fill(0x5e6980);
  body.poly([6.5, -8.8, 9.2, -7.8, 6.5, -7.2]).fill(0xe4b054); // beak
  body.poly([-4.5, -4, -9, -2.5, -6, -6.5]).fill(0x464e62); // tail feathers
  body.moveTo(-1, -1).lineTo(-1, 1.5).moveTo(1.5, -1).lineTo(1.5, 1.5).stroke({ width: 1.1, color: 0xc86a5e });

  const wing = new Graphics();
  wing.moveTo(-2, -5.5).quadraticCurveTo(0, -14, 4, -7).quadraticCurveTo(-1, -7.5, -2, -5.5).fill(0x667288);
  wing.visible = false;

  root.addChild(body, wing);
  return { root, body, wing };
}

/** Distant vintage Yerevan Lada silhouette cruising quietly behind Kond buildings along the boulevard. */
function makePassingCarNode() {
  const root = new Container();
  const car = new Graphics();
  // Classic boxy Zhiguli/Lada silhouette
  car.roundRect(-24, -12, 48, 10, 2).fill({ color: 0x191224, alpha: 0.78 });
  car.poly([-14, -12, -8, -20, 10, -20, 16, -12]).fill({ color: 0x1e162c, alpha: 0.82 });
  // Faint cabin glass reflection
  car.poly([-11, -13, -7, -18.5, 8, -18.5, 13, -13]).fill({ color: 0x5c537a, alpha: 0.34 });
  // Wheels
  car.circle(-13, -2, 4.2).fill(0x0b0712);
  car.circle(13, -2, 4.2).fill(0x0b0712);
  // Warm front headlight beam & crimson taillight
  const lights = new Graphics();
  lights.poly([23, -9, 76, -14, 76, 1, 23, -5]).fill({ color: 0xffe9a0, alpha: 0.14 });
  lights.circle(24, -7.5, 2.2).fill({ color: 0xfff3c4, alpha: 0.85 });
  lights.circle(-24, -8, 2.0).fill({ color: 0xff463a, alpha: 0.72 });
  lights.blendMode = "add";
  root.addChild(lights, car);
  return { root, lights };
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

// Shared silky-smooth volumetric lantern bloom + ground pool texture (zero stepped rings!)
function createLampGlowTexture() {
  if (typeof document === "undefined") return Texture.EMPTY;
  const cw = 260;
  const ch = 340;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  const cx = cw / 2;
  const bulbY = 64; // maps to LAMP_BULB_Y (-178) in local lamp coords
  const groundY = bulbY + 218; // maps to y = +40 in local lamp coords

  ctx.globalCompositeOperation = "lighter";

  // 1. Soft atmospheric volumetric haze cone beneath cobra-head lamp (Gaussian-blurred edges -> zero hard lines)
  ctx.save();
  ctx.filter = "blur(10px)";
  ctx.beginPath();
  ctx.moveTo(cx - 12, bulbY + 4);
  ctx.lineTo(cx + 12, bulbY + 4);
  ctx.lineTo(cx + 108, groundY + 12);
  ctx.lineTo(cx - 108, groundY + 12);
  ctx.closePath();
  const coneGrad = ctx.createRadialGradient(cx, bulbY + 6, 6, cx, bulbY + 115, 195);
  coneGrad.addColorStop(0, "rgba(255, 224, 145, 0.14)");
  coneGrad.addColorStop(0.45, "rgba(255, 198, 96, 0.065)");
  coneGrad.addColorStop(0.8, "rgba(255, 180, 74, 0.02)");
  coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = coneGrad;
  ctx.fill();
  ctx.restore();

  // 2. Silky exponential bloom around the warm sodium-vapor glass lens
  const halo = ctx.createRadialGradient(cx, bulbY, 1, cx, bulbY, 58);
  halo.addColorStop(0, "rgba(255, 246, 206, 0.54)");
  halo.addColorStop(0.18, "rgba(255, 220, 132, 0.32)");
  halo.addColorStop(0.42, "rgba(255, 188, 84, 0.14)");
  halo.addColorStop(0.72, "rgba(255, 165, 58, 0.04)");
  halo.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, bulbY, 58, 0, Math.PI * 2);
  ctx.fill();

  // 3. Soft warm asphalt light pool right underneath the lamp (zero concentric rings!)
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(1, 0.26);
  const pool = ctx.createRadialGradient(0, 0, 4, 0, 0, 108);
  pool.addColorStop(0, "rgba(255, 228, 152, 0.22)");
  pool.addColorStop(0.42, "rgba(255, 200, 106, 0.11)");
  pool.addColorStop(0.76, "rgba(255, 182, 82, 0.032)");
  pool.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return Texture.from(canvas);
}

function makeLampGlow(tex) {
  const sp = new Sprite(tex);
  // Anchor so canvas (cw/2, bulbY=64) lands directly at local (0, LAMP_BULB_Y=-178)
  sp.anchor.set(0.5, (64 - LAMP_BULB_Y) / 340);
  sp.blendMode = "add";
  return sp;
}

/** Shared wet-asphalt reflection texture: silky Gaussian-feathered specular streaks with zero hard edges. */
function createWetReflectionTexture() {
  if (typeof document === "undefined") return Texture.EMPTY;
  const cw = 240;
  const ch = 130;
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  const cx = cw / 2;
  const cy = ch / 2;

  ctx.save();
  ctx.filter = "blur(8px)";
  // Ultra-soft elliptical wet sheen base
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1.0, 0.44);
  const baseGrad = ctx.createRadialGradient(0, 0, 4, 0, 0, 96);
  baseGrad.addColorStop(0, "rgba(255, 255, 255, 0.28)");
  baseGrad.addColorStop(0.42, "rgba(255, 255, 255, 0.13)");
  baseGrad.addColorStop(0.78, "rgba(255, 255, 255, 0.03)");
  baseGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // Softly blurred broken horizontal specular ripples (reads like damp asphalt grain, zero sticker edges)
  ctx.save();
  ctx.filter = "blur(3px)";
  for (let i = 0; i < 11; i++) {
    const t = (i / 10) * 2 - 1; // -1..1
    const sy = cy + t * 32;
    const sw = (1 - Math.abs(t) * 0.58) * (42 + ((i * 31) % 34));
    const sx = cx + ((i % 2 === 0 ? -1 : 1) * ((i * 17) % 18));
    const sh = 2.2 + (i % 3) * 0.9;
    const a = (1 - Math.abs(t) * 0.65) * 0.26;
    ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, sw * 0.5, sh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  return Texture.from(canvas);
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
 * buildings, smoke and cables are world scenery; props are y-sorted with fighters in the actors
 * layer; `lightmap` (multiply), `nightWindowLayer` (add), and `lampGlowLayer` (add) render above
 * the world so nocturnal shadows dim buildings, props, and fighters while streetlamp pools restore
 * crisp normal brightness underneath each lantern.
 */
export class BackgroundView {
  constructor() {
    const tex = textureManager.textures;
    this.level = level;

    this.sky = new Sprite(tex.sky);
    this.far = new Sprite(tex.far);
    this.skyFx = new Container();
    this.mid = new Sprite(tex.mid);

    this.starLayer = new Container();
    this.starLayer.alpha = 0;
    this.stars = [];
    for (let i = 0; i < STAR_COUNT; i++) {
      const r = i % 7 === 0 ? 1.45 : (i % 3 === 0 ? 1.1 : 0.8);
      const g = makeStarGraphic(r);
      const sx = ((i * 197 + 43) % (W - 24)) + 12;
      const sy = 14 + ((i * 73 + 19) % 178);
      g.position.set(sx, sy);
      this.starLayer.addChild(g);
      this.stars.push({ g, phase: Math.random() * Math.PI * 2, rate: 0.04 + Math.random() * 0.06 });
    }
    this.skyFx.addChild(this.starLayer);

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
    this.wetReflectTexture = createWetReflectionTexture();
    this.wetAsphaltLayer = new Container();
    this.wetAsphaltLayer.alpha = 0;
    this.wetReflections = [];
    this.rainSplashLayer = new Graphics();
    this.fences = new TilingSprite({ texture: tex.fences, width: WORLD_W, height: tex.fences.height });
    this.passingCarLayer = new Container();
    this.alleyCatLayer = new Container();
    this.pigeonLayer = new Container();
    this.groundShadow = new Graphics();
    this.buildingLayer = new Container();
    this.nightWindowLayer = new Container();
    this.nightWindowLayer.alpha = 0;
    this.smokeLayer = new Container();
    this.cables = new TilingSprite({ texture: tex.cables, width: WORLD_W, height: tex.cables.height });
    this.yardBackdrop = new Container();
    this.yardBackdrop.visible = false;
    this.yardFx = new Graphics();
    this.yardFx.blendMode = "add";
    this.yardFx.visible = false;
    this.yardStringBulbs = [];
    this.scenery.addChild(
      this.street, this.wetAsphaltLayer, this.rainSplashLayer, this.fences, this.passingCarLayer,
      this.alleyCatLayer, this.groundShadow, this.buildingLayer, this.nightWindowLayer,
      this.smokeLayer, this.cables, this.pigeonLayer, this.yardBackdrop, this.yardFx,
    );

    // Pooled Yerevan Night Rain streaks (screen-space, zero per-frame allocations)
    this.rainLayer = new Graphics();
    this.rainLayer.visible = false;
    this.rainAlpha = 0;
    this.rainThunderTimer = 260 + Math.random() * 240;
    this.rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
      x: Math.random() * (W + 120) - 40,
      y: Math.random() * H,
      len: 14 + Math.random() * 14,
      speed: 11.5 + Math.random() * 5.5,
      alpha: 0.22 + Math.random() * 0.28,
    }));
    this.rainSplashes = Array.from({ length: SPLASH_COUNT }, () => ({
      x: Math.random() * W,
      y: 406 + Math.random() * 120,
      age: Math.random() * 22,
      maxAge: 16 + Math.random() * 12,
    }));

    // Perched Kond alley cats on courtyard fences (purely cosmetic, spook on heavy combat)
    this.alleyCats = ALLEY_CAT_SPOTS.map((spot) => {
      const node = makeAlleyCatNode();
      node.root.position.set(spot.x, spot.y);
      node.root.scale.x = spot.facing;
      this.alleyCatLayer.addChild(node.root);
      return {
        ...node,
        homeX: spot.x,
        homeY: spot.y,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        state: "idle", // "idle" | "flee" | "away"
        timer: 0,
        phase: Math.random() * Math.PI * 2,
      };
    });

    // Perched Kond courtyard pigeons (bob peacefully, scatter diagonally on loud combat)
    this.pigeons = PIGEON_SPOTS.map((spot) => {
      const node = makePigeonNode();
      node.root.position.set(spot.x, spot.y);
      node.root.scale.x = spot.facing;
      this.pigeonLayer.addChild(node.root);
      return {
        ...node,
        homeX: spot.x,
        homeY: spot.y,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        state: "idle", // "idle" | "fly" | "away"
        timer: 0,
        phase: Math.random() * Math.PI * 2,
      };
    });

    // Subtle passing vintage Lada silhouette cruising along the distant avenue behind buildings
    const carNode = makePassingCarNode();
    carNode.root.visible = false;
    this.passingCarLayer.addChild(carNode.root);
    this.passingCar = {
      ...carNode,
      active: false,
      x: -100,
      y: 368,
      vx: 2.2,
      dir: 1,
      cooldown: 160 + Math.random() * 180,
    };

    this.yardMode = false;
    this.forceRain = false;
    this.hydrantNodes = new Map();

    // Post-world lighting layers (mounted above world+actors by GameplayScene so multiply
    // composites onto the opaque main framebuffer without transparent-sky filter artifacts)
    this.lightmapCanvas = null;
    this.lightmapCtx = null;
    this.lightmapTexture = null;
    this.lightmap = this.createLightmapSprite();
    this.lampGlowTexture = createLampGlowTexture();
    this.lampGlowLayer = new Container();

    this.fore = new TilingSprite({ texture: tex.fore, width: W, height: tex.fore.height });

    this.buildings = [];
    this.smokeWisps = [];
    this.grillGlows = [];
    this.grillFlareTimer = 0;
    this.propsList = [];
    this.lampXs = [];
    this.lampGlows = [];
    this.lampMoths = [];
    this.actorsRef = null;
    this.skipInteractiveBins = true;
    this.chapter = 1;
    this.camX = 0;
    this.animTime = 0;

    this.applyLayers();
    this.buildBuildings();
    this.buildYardArena(tex);
    this.setChapter(1);
  }

  /**
   * Composes an authentic enclosed Yerevan Courtyard ("ԵՐԵՎԱՆՅԱՆ ԲԱԿ / Ереванский двор") arena
   * from native res:2 pink-tuff apartment blocks, Kond archway, wrought-iron tuff garden wall framing
   * Mount Ararat, traditional carved stone Pulpulak fountain, grapevine Besedka with backgammon table,
   * festoon balcony string lights, and twin courtyard streetlamps.
   */
  buildYardArena(tex) {
    const root = this.yardBackdrop;
    root.removeChildren();
    this.yardStringBulbs = [];

    // 1. Evening courtyard asphalt floor + gentle wet reflection sheen
    const yardFloor = new TilingSprite({ texture: tex.street, width: W, height: tex.street.height });
    yardFloor.position.set(0, 382);
    yardFloor.tint = 0xb8b0cc;
    root.addChild(yardFloor);

    for (const [rx, ry, scX] of [[186, 456, 1.05], [468, 438, 0.72], [764, 456, 1.05]]) {
      const ref = new Sprite(this.wetReflectTexture);
      ref.anchor.set(0.5);
      ref.position.set(rx, ry);
      ref.scale.set(scX, 0.72);
      ref.tint = rx === 468 ? 0xa8ecff : 0xffbe5c;
      ref.blendMode = "add";
      ref.alpha = rx === 468 ? 0.24 : 0.34;
      root.addChild(ref);
    }

    // 2. Full-width volcanic pink-tuff courtyard perimeter wall & wrought-iron railings framing Mount Ararat
    const wall = new Graphics();
    wall.rect(0, 354, W, 46).fill(0x4b3344);
    wall.rect(0, 352, W, 5).fill(0x6b4c5e); // stone coping slab across entire courtyard
    wall.rect(0, 394, W, 6).fill({ color: 0x160f1f, alpha: 0.5 }); // ground AO
    for (let bx = 8; bx < W - 16; bx += 28) {
      wall.rect(bx, 359, 25, 14).fill({ color: 0x5c4052, alpha: 0.72 });
      wall.rect(bx + 12, 376, 25, 14).fill({ color: 0x422d3c, alpha: 0.72 });
    }
    // Wrought-iron railings along the open central courtyard gap (x=370..710) & side alleys
    for (const [xStart, xEnd] of [[156, 234], [372, 704], [892, 960]]) {
      wall.rect(xStart, 326, xEnd - xStart, 2.5).fill(0x221730);
      wall.rect(xStart, 348, xEnd - xStart, 2.5).fill(0x221730);
      for (let rx = xStart + 6; rx <= xEnd - 4; rx += 14) {
        wall.rect(rx, 326, 2, 25).fill(0x271b36);
        wall.poly([rx - 1.5, 326, rx + 1, 320, rx + 3.5, 326]).fill(0x3a2a50);
      }
    }
    // Stone end pilasters flanking the central Ararat vista
    for (const px of [366, 698]) {
      wall.roundRect(px, 318, 16, 80, 2).fill(0x5f4354);
      wall.roundRect(px - 2, 314, 20, 6, 1.5).fill(0x785769);
    }
    root.addChild(wall);

    // Courtyard background mulberry/apricot tree peeking over the garden wall
    if (tex.props?.tree) {
      const midTree = textureManager.createSprite(tex.props.tree);
      midTree.position.set(424, 396);
      midTree.scale.set(1.06);
      midTree.tint = 0x8d88a8;
      root.addChild(midTree);
    }

    // 3. Authentic res:2 Yerevan Pink-Tuff Apartment Blocks + Kond Archway + Glowing Windows
    const yardBuildings = [
      { idx: 0, x: -26, y: 398, sx: 0.96, sy: 0.96, tint: 0xa49abf }, // Left residential pink-tuff balconies
      { idx: 7, x: 222, y: 398, sx: 0.90, sy: 0.90, tint: 0xaa9fc6 }, // Iconic Kond courtyard stone archway
      { idx: 5, x: 672, y: 399, sx: 1.02, sy: 1.02, tint: 0xa49abf }, // Right Yerevan courtyard apartment block
    ];
    for (const b of yardBuildings) {
      const bTex = tex.buildings?.[b.idx];
      if (!bTex) continue;
      const sp = textureManager.createSprite(bTex);
      sp.position.set(b.x, b.y);
      sp.scale.set(b.sx, b.sy);
      sp.tint = b.tint;
      root.addChild(sp);

      const wins = NIGHT_WINDOWS[b.idx];
      if (wins) {
        const wg = new Graphics();
        for (const [dx, dy, rw, rh, col] of wins) {
          const rad = b.idx === 0 && dy < -180 ? 10 : 2;
          wg.roundRect(b.x + (dx + 2) * b.sx, b.y + (dy + 2) * b.sy, Math.max(4, (rw - 4) * b.sx), Math.max(4, (rh - 4) * b.sy), rad)
            .fill({ color: col, alpha: 0.36 });
          wg.roundRect(b.x + dx * b.sx, b.y + dy * b.sy, rw * b.sx, rh * b.sy, rad + 2)
            .fill({ color: col, alpha: 0.12 });
        }
        wg.blendMode = "add";
        root.addChild(wg);
      }
    }

    // Right corner courtyard tree framing the edge
    if (tex.props?.tree) {
      const rTree = textureManager.createSprite(tex.props.tree);
      rTree.position.set(932, 404);
      rTree.scale.set(1.28);
      rTree.tint = 0x8e8aa8;
      root.addChild(rTree);
    }

    // 4. Iconic Yerevan Courtyard Centerpieces: Pulpulak Fountain + Grapevine Besedka & Backgammon Table
    const yardProps = new Graphics();
    // Soft ambient-occlusion shadow strip grounding courtyard wall & structures
    yardProps.rect(0, 396, W, 6).fill({ color: 0x120b1c, alpha: 0.38 });
    yardProps.rect(0, 402, W, 6).fill({ color: 0x120b1c, alpha: 0.14 });

    // --- Traditional Armenian Pulpulak (carved pink volcanic tuff drinking fountain at x=466, y=402) ---
    const px = 466, py = 402;
    yardProps.ellipse(px, py + 2, 26, 5.5).fill({ color: 0x0b0714, alpha: 0.5 });
    yardProps.ellipse(px, py + 4, 15, 2.8).fill({ color: 0x4ca8cc, alpha: 0.22 }); // damp stone splash
    yardProps.roundRect(px - 18, py - 8, 36, 9, 2).fill(0x6d474e); // stepped basalt/tuff plinth
    yardProps.roundRect(px - 18, py - 8, 36, 2, 1).fill(0x98686d); // top bevel
    yardProps.roundRect(px - 13, py - 48, 26, 41, 3).fill(0x8e5c5e); // carved pink tuff stele
    yardProps.rect(px + 9, py - 47, 4, 39).fill({ color: 0x4a2c35, alpha: 0.55 }); // right depth shadow
    yardProps.roundRect(px - 9.5, py - 44, 19, 32, 6).fill(0x6e434a); // arched niche recess
    yardProps.circle(px, py - 36, 5.5).fill(0xb27a74); // carved Armenian rosette medallion
    yardProps.circle(px, py - 36, 2.4).fill(0x5c343d);
    yardProps.roundRect(px - 15, py - 52, 30, 6, 2).fill(0xa86f6d); // carved cornice cap
    yardProps.rect(px - 14, py - 52, 28, 1.8).fill(0xc9928b); // moonlight rim
    // Stone basin + wet glint + brass spout
    yardProps.roundRect(px - 11, py - 18, 22, 8, 2).fill(0x5b3842);
    yardProps.ellipse(px, py - 16, 8.5, 2.4).fill({ color: 0x62c6e8, alpha: 0.58 });
    yardProps.roundRect(px - 2, py - 27, 4, 3, 1).fill(0xe4b862); // brass water spout

    // --- Classic Yerevan Courtyard Besedka (wrought-iron pergola with nocturnal grapevine canopy & nardi table at x=582, y=402) ---
    const bx = 582, by = 402;
    yardProps.ellipse(bx, by + 2, 72, 8.5).fill({ color: 0x0b0714, alpha: 0.46 });
    // Deep warm light pool spilling from the hanging Besedka bulb onto the table & backgammon board
    yardProps.ellipse(bx, by - 26, 44, 24).fill({ color: 0xffc66c, alpha: 0.12 });
    // Dark green wrought-iron posts + side trellis crossbars
    for (const ox of [-56, -24, 24, 56]) {
      yardProps.rect(bx + ox - 2, by - 76, 4, 76).fill(0x1f3d32);
      yardProps.rect(bx + ox - 2, by - 76, 1.2, 76).fill({ color: 0x3b6855, alpha: 0.6 });
    }
    // Delicate back trellis diamond bars
    for (let tx = -54; tx <= 50; tx += 18) {
      yardProps.moveTo(bx + tx, by - 68).lineTo(bx + tx + 14, by - 46)
        .stroke({ width: 1.2, color: 0x1d382e, alpha: 0.72 });
      yardProps.moveTo(bx + tx + 14, by - 68).lineTo(bx + tx, by - 46)
        .stroke({ width: 1.2, color: 0x1d382e, alpha: 0.72 });
    }
    yardProps.moveTo(bx - 60, by - 74).quadraticCurveTo(bx, by - 92, bx + 60, by - 74)
      .stroke({ width: 3.5, color: 0x224337 });
    yardProps.moveTo(bx - 56, by - 68).lineTo(bx + 56, by - 68).stroke({ width: 2.2, color: 0x1b372d });
    // Layered nocturnal grapevine foliage (deep shadow base -> mid leaves -> warm lamp-lit foliage rim)
    for (const [gx, gy, rx, ry, col] of [
      [-48, -74, 19, 10, 0x13261d], [-22, -80, 24, 12, 0x162d21], [16, -81, 24, 12, 0x152b20],
      [46, -74, 19, 10, 0x12241b], [0, -83, 28, 12, 0x193426],
      [-38, -77, 16, 8, 0x204330], [-10, -83, 20, 9, 0x264e37], [24, -80, 18, 9, 0x224632],
      [42, -77, 14, 7, 0x1d3e2d], [2, -76, 28, 7, 0x193626],
      [-30, -83, 10, 4.5, 0x386643], [6, -88, 14, 4.8, 0x3e6f48], [32, -84, 10, 4.5, 0x345e3f],
    ]) {
      yardProps.ellipse(bx + gx, by + gy, rx, ry).fill(col);
    }
    // Dangling vine tendrils & dark purple Armenian grape clusters
    for (const [tx, len] of [[-46, 18], [-18, 14], [14, 16], [46, 20]]) {
      yardProps.moveTo(bx + tx, by - 68).quadraticCurveTo(bx + tx + 3, by - 68 + len * 0.5, bx + tx - 2, by - 68 + len)
        .stroke({ width: 1.4, color: 0x1d3d2c, alpha: 0.85 });
    }
    for (const [gx, gy] of [[-34, -65], [-10, -67], [28, -65]]) {
      yardProps.circle(bx + gx, by + gy, 2.8).fill(0x3f2354);
      yardProps.circle(bx + gx + 2.8, by + gy + 1.8, 2.6).fill(0x522e6b);
      yardProps.circle(bx + gx - 1.8, by + gy + 2.6, 2.3).fill(0x341c46);
      yardProps.circle(bx + gx + 1, by + gy + 4.4, 2.1).fill(0x4a2961);
    }
    // Hanging warm tungsten bulb wire inside the Besedka roof
    yardProps.rect(bx - 0.8, by - 72, 1.6, 9).fill(0x161022);
    this.yardStringBulbs.push({ x: bx, y: by - 61, phase: 0.4 });
    // Wooden courtyard benches & central table with open backgammon board (նարդի)
    yardProps.roundRect(bx - 50, by - 20, 23, 5, 1.5).fill(0x744b32);
    yardProps.rect(bx - 50, by - 20, 23, 1.5).fill(0x9a6948);
    yardProps.rect(bx - 46, by - 15, 3, 15).fill(0x1f3d32);
    yardProps.rect(bx - 32, by - 15, 3, 15).fill(0x1f3d32);
    yardProps.roundRect(bx + 27, by - 20, 23, 5, 1.5).fill(0x744b32);
    yardProps.rect(bx + 27, by - 20, 23, 1.5).fill(0x9a6948);
    yardProps.rect(bx + 31, by - 15, 3, 15).fill(0x1f3d32);
    yardProps.rect(bx + 45, by - 15, 3, 15).fill(0x1f3d32);
    yardProps.roundRect(bx - 25, by - 31, 50, 6, 1.5).fill(0x825336);
    yardProps.rect(bx - 25, by - 31, 50, 1.8).fill(0xae7650);
    yardProps.rect(bx - 16, by - 25, 4, 25).fill(0x1e3b30);
    yardProps.rect(bx + 12, by - 25, 4, 25).fill(0x1e3b30);
    // Open wooden nardi (backgammon) board + white & black checkers resting on the table
    yardProps.roundRect(bx - 14, by - 34.5, 28, 4.2, 1).fill(0xd8a866);
    yardProps.rect(bx - 1, by - 34.5, 2, 4.2).fill(0x4a2914);
    yardProps.circle(bx - 9, by - 33, 1.3).fill(0xf7ead2);
    yardProps.circle(bx - 5.5, by - 33, 1.3).fill(0x281a14);
    yardProps.circle(bx + 6, by - 33, 1.3).fill(0xf7ead2);
    yardProps.circle(bx + 9.5, by - 33, 1.3).fill(0x281a14);

    // 5. Overhead courtyard festoon string-light wires draped between apartment balconies & besedka
    const strings = [
      { x0: 66, y0: 214, cx: 214, cy: 258, x1: 356, y1: 222, count: 6 },
      { x0: 356, y0: 222, cx: 522, cy: 274, x1: 696, y1: 224, count: 7 },
      { x0: 696, y0: 224, cx: 804, cy: 256, x1: 912, y1: 214, count: 4 },
    ];
    for (const s of strings) {
      yardProps.moveTo(s.x0, s.y0).quadraticCurveTo(s.cx, s.cy, s.x1, s.y1)
        .stroke({ width: 1.4, color: 0x160f24, alpha: 0.85 });
      for (let i = 1; i <= s.count; i++) {
        const u = i / (s.count + 1);
        const mu = 1 - u;
        const lx = mu * mu * s.x0 + 2 * mu * u * s.cx + u * u * s.x1;
        const ly = mu * mu * s.y0 + 2 * mu * u * s.cy + u * u * s.y1;
        yardProps.rect(lx - 1, ly, 2, 4).fill(0x1f162e);
        this.yardStringBulbs.push({ x: lx, y: ly + 6, phase: i * 1.15 + s.x0 * 0.02 });
      }
    }
    root.addChild(yardProps);

    // 6. Twin courtyard cobra-head streetlamps with silky feathered additive light cones
    if (tex.props?.lamp) {
      for (const lx of [186, 764]) {
        const lampSp = textureManager.createSprite(tex.props.lamp);
        lampSp.position.set(lx, 408);
        lampSp.scale.set(1.32);
        root.addChild(lampSp);

        const glow = makeLampGlow(this.lampGlowTexture);
        glow.position.set(lx, 408);
        glow.scale.set(1.32);
        glow.alpha = 1.05;
        root.addChild(glow);
      }
    }
  }

  createLightmapSprite() {
    const worldW = this.level.worldWidth ?? WORLD_W;
    if (typeof document === "undefined") {
      const dummy = new Container();
      dummy.visible = false;
      return dummy;
    }
    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(worldW / LIGHTMAP_DIV);
    canvas.height = Math.ceil(H / LIGHTMAP_DIV);
    this.lightmapCanvas = canvas;
    this.lightmapCtx = canvas.getContext("2d");
    this.lightmapTexture = Texture.from(canvas);
    const sprite = new Sprite(this.lightmapTexture);
    sprite.width = worldW;
    sprite.height = H;
    sprite.blendMode = "multiply";
    return sprite;
  }

  /**
   * Re-paints the 1/4-res multiplicative world lightmap for the active chapter and lamp positions.
   * Outside lamp cones the map holds the cool ambient shadow color; under every streetlamp soft
   * radial warm-white light pools lift buildings, street, props, and fighters back to normal clarity.
   */
  rebuildLightmap(chapter = this.chapter) {
    const ctx = this.lightmapCtx;
    const canvas = this.lightmapCanvas;
    if (!ctx || !canvas || !this.lightmapTexture) return;

    const worldW = this.level.worldWidth ?? WORLD_W;
    const targetW = Math.ceil(worldW / LIGHTMAP_DIV);
    const targetH = Math.ceil(H / LIGHTMAP_DIV);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      this.lightmap.width = worldW;
      this.lightmap.height = H;
    }

    const preset = CHAPTER_LIGHTING[chapter] ?? CHAPTER_LIGHTING[1];
    ctx.globalCompositeOperation = "source-over";
    const bgGrad = ctx.createLinearGradient(0, 0, 0, targetH);
    bgGrad.addColorStop(0, preset.skyTop);
    bgGrad.addColorStop(0.32, preset.ambient);
    bgGrad.addColorStop(1, preset.ambient);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, targetW, targetH);

    // Additive warm-white light pools on the lightmap lift pixels smoothly up toward (255, 250, 236) = normal clarity
    ctx.globalCompositeOperation = "lighter";
    const s = 1 / LIGHTMAP_DIV;
    const lamps = this.level.props.filter((p) => p.type === "lamp");
    const str = preset.lampStrength;

    for (const lamp of lamps) {
      const sc = lamp.scale ?? 1.5;
      const lx = lamp.x * s;
      const bulbY = (lamp.y + LAMP_BULB_Y * sc) * s;
      const poolY = (lamp.y + 44) * s;

      // 1. Upper lantern dome: illuminates surrounding building walls, balconies, and lamppost
      const domeR = 112 * sc * s;
      const gDome = ctx.createRadialGradient(lx, bulbY, domeR * 0.06, lx, bulbY, domeR);
      gDome.addColorStop(0, `rgba(255, 246, 218, ${(0.96 * str).toFixed(3)})`);
      gDome.addColorStop(0.4, `rgba(225, 208, 174, ${(0.58 * str).toFixed(3)})`);
      gDome.addColorStop(0.75, `rgba(120, 110, 90, ${(0.18 * str).toFixed(3)})`);
      gDome.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = gDome;
      ctx.beginPath();
      ctx.arc(lx, bulbY, domeR, 0, Math.PI * 2);
      ctx.fill();

      // 2. Focused downward street & fighter pool: normal clarity right under the lamp, deep dim shadows between lamps
      const poolRx = 132 * sc * s;
      const poolRy = 130 * s;
      ctx.save();
      ctx.translate(lx, poolY);
      ctx.scale(1, poolRy / poolRx);
      const gPool = ctx.createRadialGradient(0, 0, poolRx * 0.06, 0, 0, poolRx);
      gPool.addColorStop(0, `rgba(255, 248, 224, ${(0.98 * str).toFixed(3)})`);
      gPool.addColorStop(0.42, `rgba(232, 216, 184, ${(0.64 * str).toFixed(3)})`);
      gPool.addColorStop(0.75, `rgba(125, 114, 92, ${(0.18 * str).toFixed(3)})`);
      gPool.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = gPool;
      ctx.beginPath();
      ctx.arc(0, 0, poolRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Localized warm window glow & subtle storefront spill onto buildings at night
    if (preset.windowSpill > 0) {
      for (const b of this.level.buildings) {
        if (!b.visible) continue;
        const rects = NIGHT_WINDOWS[b.texture % 10];
        if (rects) {
          for (const [rx, ry, rw, rh, col] of rects) {
            const wx = (b.x + (rx + rw * 0.5) * b.scaleX) * s;
            const wy = (b.y + (ry + rh * 0.5) * b.scaleY) * s;
            const wr = Math.max(rw * b.scaleX, rh * b.scaleY) * 0.85 * s;
            const rCol = (col >> 16) & 255;
            const gCol = (col >> 8) & 255;
            const bCol = col & 255;
            const wg = ctx.createRadialGradient(wx, wy, wr * 0.15, wx, wy, wr);
            wg.addColorStop(0, `rgba(${rCol}, ${gCol}, ${bCol}, ${(preset.windowSpill * 1.45).toFixed(3)})`);
            wg.addColorStop(0.55, `rgba(${rCol}, ${gCol}, ${bCol}, ${(preset.windowSpill * 0.55).toFixed(3)})`);
            wg.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = wg;
            ctx.beginPath();
            ctx.arc(wx, wy, wr, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    ctx.globalCompositeOperation = "source-over";
    this.lightmapTexture.source.update();
  }

  /** Applies per-chapter sky tint, starfield visibility, and multiplicative night lightmap. */
  setChapter(chapter = 1) {
    this.chapter = chapter;
    const preset = CHAPTER_LIGHTING[chapter] ?? CHAPTER_LIGHTING[1];
    if (this.yardMode) {
      this.sky.tint = 0x4b5490;
      this.far.tint = 0x48528a;
      this.starLayer.alpha = 0.84;
    } else {
      this.sky.tint = preset.skyTint;
      this.far.tint = preset.farTint;
      this.mid.tint = preset.midTint;
      this.starLayer.alpha = preset.starAlpha;
    }
    this.rebuildLightmap(chapter);
  }

  /** Forces atmospheric Yerevan rain regardless of chapter (used by the Always Rain run mutator). */
  setForceRain(enabled = false) {
    this.forceRain = Boolean(enabled);
  }

  /** Switches the entire stage between scrolling Kond Street and the enclosed Yerevan Courtyard arena. */
  setYardMode(enabled = false) {
    const on = Boolean(enabled);
    this.yardMode = on;
    const kondVis = !on;
    this.far.visible = true;
    this.mid.visible = kondVis;
    this.street.visible = kondVis;
    this.wetAsphaltLayer.visible = kondVis;
    this.fences.visible = kondVis;
    this.passingCarLayer.visible = kondVis;
    this.alleyCatLayer.visible = kondVis;
    this.pigeonLayer.visible = kondVis;
    this.groundShadow.visible = kondVis;
    this.buildingLayer.visible = kondVis;
    this.nightWindowLayer.visible = kondVis;
    this.smokeLayer.visible = kondVis;
    this.cables.visible = kondVis;
    this.fore.visible = kondVis;
    this.lightmap.visible = kondVis;
    this.lampGlowLayer.visible = kondVis;
    for (const p of this.propsList) {
      if (p.sprite && !p.sprite.destroyed) p.sprite.visible = kondVis;
      if (p.carLights && !p.carLights.destroyed) p.carLights.visible = false;
    }
    this.yardBackdrop.visible = on;
    this.yardFx.visible = on;
    if (on) {
      this.far.x = -240;
      this.sky.tint = 0x4b5490;
      this.far.tint = 0x48528a;
      this.starLayer.alpha = 0.84;
    } else {
      this.updateCamera(this.camX);
      this.setChapter(this.chapter);
    }
  }

  /** Backwards-compatible alias for setYardMode(). */
  setCascadeMode(enabled = false) {
    this.setYardMode(enabled);
  }

  destroy() {
    if (this.lightmapTexture && !this.lightmapTexture.destroyed) {
      this.lightmapTexture.destroy(true);
      this.lightmapTexture = null;
    }
    if (this.lampGlowTexture && this.lampGlowTexture !== Texture.EMPTY && !this.lampGlowTexture.destroyed) {
      this.lampGlowTexture.destroy(true);
      this.lampGlowTexture = null;
    }
    if (this.wetReflectTexture && this.wetReflectTexture !== Texture.EMPTY && !this.wetReflectTexture.destroyed) {
      this.wetReflectTexture.destroy(true);
      this.wetReflectTexture = null;
    }
    this.lightmapCanvas = null;
    this.lightmapCtx = null;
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
          g.roundRect(rx - 5, ry - 5, rw + 10, rh + 10, 7).fill({ color: col, alpha: 0.06 });
          g.roundRect(rx + 1, ry + 1, Math.max(4, rw - 2), Math.max(4, rh - 2), 2).fill({ color: col, alpha: 0.22 });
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
        glow = makeLampGlow(this.lampGlowTexture);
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
      this.placeProp(prop, false);
      return prop;
    });
    this.updateLamps();
    this.buildWetReflections();
    this.rebuildLightmap(this.chapter);
  }

  /** Builds damp Kond asphalt puddles & light reflections under streetlamps and glowing storefronts. */
  buildWetReflections() {
    for (const c of this.wetAsphaltLayer.removeChildren()) {
      if (!c.destroyed) c.destroy();
    }
    this.wetReflections = [];

    const addReflection = (x, y, tint, scaleX, scaleY, baseAlpha, phase) => {
      const sp = new Sprite(this.wetReflectTexture);
      sp.anchor.set(0.5);
      sp.position.set(x, y);
      sp.scale.set(scaleX, scaleY);
      sp.tint = tint;
      sp.blendMode = "add";
      sp.alpha = baseAlpha;
      this.wetAsphaltLayer.addChild(sp);
      this.wetReflections.push({ sp, baseAlpha, baseScaleX: scaleX, phase });
    };

    // Warm sodium reflections underneath every calibrated Kond streetlamp
    const lamps = this.level.props.filter((p) => p.type === "lamp");
    lamps.forEach((l, i) => {
      const roadY = 456 + ((i % 3) - 1) * 14;
      addReflection(l.x, roadY, 0xffbe54, 1.05, 0.92, 0.52, i * 1.4);
    });

    // Storefront reflections in Chapter 2 Market: Shawarma grill (orange) & 24/7 Shop (cool cyan-mint)
    for (const b of this.level.buildings) {
      if (!b.visible) continue;
      const idx = b.texture % 10;
      if (idx === 1) {
        addReflection(b.x + 88 * b.scaleX, 444, 0xff8c3c, 0.95, 0.72, 0.44, 2.3);
      } else if (idx === 2) {
        addReflection(b.x + 92 * b.scaleX, 448, 0x8ef5e4, 1.38, 0.85, 0.56, 4.1);
      }
    }
  }

  /** Lamp positions for the fighters' warm lamp glow; refreshed whenever props move. */
  updateLamps() {
    this.lampXs = this.propsList.filter((p) => p.type === "lamp").map((p) => p.x);
  }

  placeProp(prop, refreshLight = true) {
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
    if (refreshLight) {
      this.updateLamps();
      if (cfg.type === "lamp") {
        this.buildWetReflections();
        this.rebuildLightmap(this.chapter);
      }
    }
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

  /** Triggers a bright fiery coal flare on the Kond Shawarma / Mangal grill when an enemy slams into it. */
  triggerMangalFlare(duration = 28) {
    this.grillFlareTimer = Math.max(this.grillFlareTimer, duration);
  }

  /** Spooks any nearby perched Kond alley cat so it leaps off the wall and scurries away. */
  triggerCatSpook(worldX) {
    for (const c of this.alleyCats) {
      if (c.state !== "idle") continue;
      if (Math.abs(c.x - worldX) > 290) continue;
      c.state = "flee";
      const dir = c.x >= worldX ? 1 : -1;
      c.vx = dir * (4.1 + Math.random() * 1.1);
      c.vy = -4.6;
      c.root.scale.x = dir;
      c.timer = 75;
    }
  }

  /** Scatters nearby Kond courtyard pigeons diagonally into the sky on loud combat/hits. */
  triggerPigeons(worldX) {
    if (this.yardMode) return;
    for (const pg of this.pigeons) {
      if (pg.state !== "idle") continue;
      if (Math.abs(pg.x - worldX) > 460) continue;
      pg.state = "fly";
      const dir = (pg.x >= worldX ? 1 : -1) * (Math.random() < 0.25 ? -1 : 1);
      pg.vx = dir * (2.6 + Math.random() * 1.9);
      pg.vy = -(3.0 + Math.random() * 1.6);
      pg.root.scale.x = dir;
      pg.wing.visible = true;
      pg.timer = 95 + Math.random() * 25;
    }
  }

  /** Builds cast-iron curb fire hydrant display nodes inside the y-sorted actors layer. */
  buildHydrants(actors, hydrants = this.level.hydrants ?? []) {
    for (const node of this.hydrantNodes.values()) {
      if (!node.root.destroyed) node.root.destroy({ children: true });
    }
    this.hydrantNodes.clear();
    if (!actors || !hydrants?.length) return;
    for (const h of hydrants) {
      const node = makeHydrantNode();
      node.root.position.set(h.x, h.y);
      node.root.zIndex = h.y;
      actors.addChild(node.root);
      this.hydrantNodes.set(h.id, node);
    }
  }

  /** Read-only view sync for curb fire hydrants: updates popped cap and pressurized cyan water geyser. */
  syncHydrants(hydrants) {
    if (!hydrants?.length) return;
    for (const h of hydrants) {
      const node = this.hydrantNodes.get(h.id);
      if (!node || node.root.destroyed) continue;
      node.root.position.set(h.x, h.y);
      node.root.zIndex = h.y;
      node.cap.visible = !h.burst;
      const g = node.geyser;
      if (h.burst && h.timer > 0) {
        g.visible = true;
        g.clear();
        const t = this.animTime;
        const fade = Math.min(1, h.timer / 24);
        const jetH = (118 + Math.sin(t * 0.55) * 14) * fade;
        const sway = Math.sin(t * 0.42) * 5;
        // Splashing sidewalk water puddle
        g.ellipse(0, 6, 52 * fade, 14 * fade).fill({ color: 0x5ce1ff, alpha: 0.22 * fade });
        g.ellipse(0, 5, 30 * fade, 8 * fade).fill({ color: 0xd8fbff, alpha: 0.34 * fade });
        // Outer pressurized cyan water column with soft curved fountain crest
        g.moveTo(-5, -28)
          .quadraticCurveTo(-12 + sway * 0.4, -28 - jetH * 0.55, -20 + sway, -28 - jetH * 0.92)
          .quadraticCurveTo(sway, -28 - jetH * 1.12, 20 + sway, -28 - jetH * 0.92)
          .quadraticCurveTo(12 + sway * 0.4, -28 - jetH * 0.55, 5, -28)
          .closePath()
          .fill({ color: 0x5ce1ff, alpha: 0.52 * fade });
        // Bright white pressurized inner jet core
        g.moveTo(-2.5, -29)
          .quadraticCurveTo(-5 + sway * 0.3, -29 - jetH * 0.5, -8 + sway, -29 - jetH * 0.88)
          .quadraticCurveTo(sway, -29 - jetH * 1.03, 8 + sway, -29 - jetH * 0.88)
          .quadraticCurveTo(5 + sway * 0.3, -29 - jetH * 0.5, 2.5, -29)
          .closePath()
          .fill({ color: 0xe8fdff, alpha: 0.82 * fade });
        // Billowing white foam crown puffs at the peak of the geyser
        const crownY = -28 - jetH * 0.96;
        g.circle(sway, crownY, 15 * fade).fill({ color: 0xe4fcff, alpha: 0.55 * fade });
        g.circle(sway - 14, crownY + 5, 11 * fade).fill({ color: 0x9ef4ff, alpha: 0.48 * fade });
        g.circle(sway + 14, crownY + 5, 11 * fade).fill({ color: 0x9ef4ff, alpha: 0.48 * fade });
        // Arcing side spray droplets cascading down onto the pavement
        for (let i = -3; i <= 3; i++) {
          const dropPhase = (t * 0.19 + (i + 4) * 0.29) % 1;
          const dx = i * 11 + i * dropPhase * 22 + sway * 0.4;
          const dy = crownY + dropPhase * dropPhase * (jetH + 24);
          g.circle(dx, dy, 1.8 + (1 - dropPhase) * 2.4).fill({ color: 0xdafbff, alpha: (1 - dropPhase) * 0.82 * fade });
        }
      } else {
        g.visible = false;
      }
    }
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

  /** Gentle chapter-aware street-lamp glow, stars, moths, mangal smoke, birds, sky flash, and Lada alarm. */
  update(dt, chapter = this.chapter) {
    this.animTime += dt;
    const base = CHAPTER_LAMP_ALPHA[chapter] ?? 0.94;
    for (let i = 0; i < this.lampGlows.length; i++) {
      const g = this.lampGlows[i];
      if (!g.destroyed) {
        g.alpha = base * (0.93 + 0.07 * Math.sin(this.animTime * 0.045 + i * 1.7));
      }
    }

    // Subtle twinkling stars in the upper night sky
    if (this.starLayer.alpha > 0.01) {
      for (const st of this.stars) {
        if (st.g.destroyed) continue;
        st.g.alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(this.animTime * st.rate + st.phase));
      }
    }

    // Nocturnal moths orbiting hanging street lanterns (brightest in Chapter 2 Night & Chapter 3 Gorge)
    const mothVis = chapter === 2 ? 0.92 : (chapter === 3 ? 0.65 : 0.38);
    for (const m of this.lampMoths) {
      if (m.g.destroyed) continue;
      const t = this.animTime;
      const cx = m.propCfg.x;
      const cy = m.propCfg.y + LAMP_BULB_Y * m.propCfg.scale;
      m.g.position.set(
        cx + Math.sin(t * m.fx + m.phase) * m.rx,
        cy + Math.cos(t * m.fy + m.phase * 1.3) * m.ry,
      );
      m.g.alpha = mothVis * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 0.28 + m.phase)));
    }

    // Warm rising shawarma/mangal smoke plumes + flickering grill glow in Kond Market
    if (this.grillFlareTimer > 0) this.grillFlareTimer = Math.max(0, this.grillFlareTimer - dt);
    const flareMul = this.grillFlareTimer > 0 ? 1 + (this.grillFlareTimer / 28) * 1.9 : 1;
    const smokeColor = chapter === 2 ? 0xe6d4be : 0xf7e9d6;
    const smokeAlphaMul = chapter === 2 ? 0.68 : 0.52;
    for (const gl of this.grillGlows) {
      if (!gl.g.destroyed) {
        const chMul = chapter === 2 ? 1.35 : 0.85;
        gl.g.alpha = Math.min(2.2, chMul * flareMul * (0.78 + 0.22 * Math.sin(this.animTime * 0.14 + gl.phase)));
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
    const birdAlpha = chapter === 2 ? 0.08 : (chapter === 3 ? 0.65 : 0.82);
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

    // Warm glowing windows & wet asphalt street reflections fade in smoothly at night
    const targetWinAlpha = chapter === 2 ? (0.94 + 0.06 * Math.sin(this.animTime * 0.03)) : (chapter === 1 ? 0.24 : 0.08);
    const ease = Math.min(1, 0.1 * dt);
    this.nightWindowLayer.alpha += (targetWinAlpha - this.nightWindowLayer.alpha) * ease;

    const targetWetAlpha = chapter === 2 ? 0.86 : (chapter === 1 ? 0.24 : 0.18);
    this.wetAsphaltLayer.alpha += (targetWetAlpha - this.wetAsphaltLayer.alpha) * ease;
    if (this.wetAsphaltLayer.alpha > 0.02) {
      for (const r of this.wetReflections) {
        if (r.sp.destroyed) continue;
        const ripple = 0.88 + 0.12 * Math.sin(this.animTime * 0.055 + r.phase);
        r.sp.alpha = r.baseAlpha * ripple;
        r.sp.scale.x = r.baseScaleX * (0.97 + 0.03 * Math.sin(this.animTime * 0.04 + r.phase * 1.3));
      }
    }

    // Yerevan Night Rain streaks, asphalt splash rings & distant sheet lightning
    // (Chapter 2 Kond Street night rain, or anywhere when Always Rain mutator is toggled on)
    const targetRain = (this.forceRain || (chapter === 2 && !this.yardMode)) ? 1 : 0;
    this.rainAlpha += (targetRain - this.rainAlpha) * Math.min(1, 0.06 * dt);
    if (this.rainAlpha > 0.02 && !this.rainLayer.destroyed) {
      this.rainLayer.visible = true;
      this.rainLayer.clear();
      const windX = -2.8;
      for (const d of this.rainDrops) {
        d.x += windX * dt;
        d.y += d.speed * dt;
        if (d.y > H + 20 || d.x < -60) {
          d.x = Math.random() * (W + 140);
          d.y = -20 - Math.random() * 40;
        }
        const dx = windX * (d.len / d.speed);
        this.rainLayer
          .moveTo(d.x, d.y)
          .lineTo(d.x + dx, d.y + d.len)
          .stroke({ width: 1.15, color: 0xc2d8ff, alpha: d.alpha * this.rainAlpha });
      }
      this.rainSplashLayer.visible = true;
      this.rainSplashLayer.clear();
      for (const sp of this.rainSplashes) {
        sp.age += dt;
        if (sp.age >= sp.maxAge) {
          sp.age = 0;
          sp.x = this.camX + Math.random() * W;
          sp.y = 406 + Math.random() * 120;
        }
        const p = sp.age / sp.maxAge;
        const rx = 2.5 + p * 8.5;
        const ry = 0.9 + p * 2.6;
        const a = (1 - p) * 0.34 * this.rainAlpha;
        this.rainSplashLayer.ellipse(sp.x, sp.y, rx, ry).stroke({ width: 1, color: 0xd0e6ff, alpha: a });
      }
      if (this.rainAlpha > 0.72) {
        this.rainThunderTimer -= dt;
        if (this.rainThunderTimer <= 0) {
          this.rainThunderTimer = 380 + Math.random() * 340;
          this.triggerSkyFlash(0xc4dcff, 0.24, 15);
        }
      }
    } else {
      if (!this.rainLayer.destroyed) this.rainLayer.visible = false;
      if (!this.rainSplashLayer.destroyed) this.rainSplashLayer.visible = false;
    }

    // Kond alley cats perched on walls (idle tail sway + leap-and-scurry when combat erupts nearby)
    for (const c of this.alleyCats) {
      if (c.root.destroyed) continue;
      if (c.state === "idle") {
        c.root.visible = true;
        c.root.alpha = 1;
        c.root.position.set(c.homeX, c.homeY + Math.sin(this.animTime * 0.06 + c.phase) * 0.5);
        c.tail.rotation = Math.sin(this.animTime * 0.08 + c.phase) * 0.22;
      } else if (c.state === "flee") {
        c.x += c.vx * dt;
        c.vy += 0.32 * dt;
        c.y = Math.min(c.homeY + 12, c.y + c.vy * dt);
        c.timer -= dt;
        c.root.position.set(c.x, c.y);
        c.tail.rotation = -0.45 + Math.sin(this.animTime * 0.6) * 0.2;
        c.root.alpha = Math.max(0, Math.min(1, c.timer / 24));
        if (c.timer <= 0) {
          c.state = "away";
          c.timer = 900;
          c.root.visible = false;
        }
      } else {
        c.timer -= dt;
        if (c.timer <= 0) {
          c.state = "idle";
          c.x = c.homeX;
          c.y = c.homeY;
          c.vx = 0;
          c.vy = 0;
          c.root.visible = true;
        }
      }
    }

    // Kond courtyard pigeons (idle sidewalk pecking + startled upward scatter)
    if (!this.yardMode) {
      for (const pg of this.pigeons) {
        if (pg.root.destroyed) continue;
        if (pg.state === "idle") {
          pg.root.visible = true;
          pg.root.alpha = 1;
          pg.wing.visible = false;
          const peck = Math.sin(this.animTime * 0.12 + pg.phase);
          pg.root.position.set(pg.homeX, pg.homeY + (peck > 0.72 ? 1.2 : 0));
          pg.body.rotation = peck > 0.72 ? 0.18 : 0;
        } else if (pg.state === "fly") {
          pg.x += pg.vx * dt;
          pg.y += pg.vy * dt;
          pg.vy *= Math.pow(0.992, dt);
          pg.timer -= dt;
          pg.root.position.set(pg.x, pg.y);
          pg.body.rotation = -0.22;
          pg.wing.visible = true;
          pg.wing.scale.y = 0.25 + 0.95 * Math.sin(this.animTime * 0.85 + pg.phase);
          pg.root.alpha = Math.max(0, Math.min(1, pg.timer / 26));
          if (pg.timer <= 0) {
            pg.state = "away";
            pg.timer = 960;
            pg.root.visible = false;
          }
        } else {
          pg.timer -= dt;
          if (pg.timer <= 0) {
            pg.state = "idle";
            pg.x = pg.homeX;
            pg.y = pg.homeY;
            pg.vx = 0;
            pg.vy = 0;
            pg.root.visible = true;
          }
        }
      }

      // Subtle distant passing vintage Lada along the back avenue
      const pc = this.passingCar;
      if (pc && !pc.root.destroyed) {
        if (pc.active) {
          pc.x += pc.vx * dt;
          pc.root.position.set(pc.x, pc.y);
          pc.lights.alpha = chapter === 2 ? 1.0 : (chapter === 3 ? 0.7 : 0.45);
          if ((pc.dir > 0 && pc.x > this.camX + W + 160) || (pc.dir < 0 && pc.x < this.camX - 160)) {
            pc.active = false;
            pc.root.visible = false;
            pc.cooldown = 320 + Math.random() * 380;
          }
        } else {
          pc.cooldown -= dt;
          if (pc.cooldown <= 0) {
            pc.active = true;
            pc.dir = Math.random() < 0.5 ? 1 : -1;
            pc.x = pc.dir > 0 ? this.camX - 90 : this.camX + W + 90;
            pc.vx = pc.dir * (2.1 + Math.random() * 1.1);
            pc.root.scale.set(pc.dir * 0.72, 0.72);
            pc.root.position.set(pc.x, pc.y);
            pc.root.visible = true;
          }
        }
      }
    } else if (this.yardFx && !this.yardFx.destroyed) {
      // Yerevan Courtyard live animations: festoon Edison bulbs & shimmering Pulpulak mountain water!
      this.yardFx.clear();
      for (const b of this.yardStringBulbs) {
        const tw = 0.78 + 0.22 * Math.sin(this.animTime * 0.09 + b.phase);
        this.yardFx.circle(b.x, b.y, 12).fill({ color: 0xffc664, alpha: 0.09 * tw });
        this.yardFx.circle(b.x, b.y, 5.5).fill({ color: 0xffe49c, alpha: 0.28 * tw });
        this.yardFx.circle(b.x, b.y, 2.3).fill({ color: 0xfff8dc, alpha: 0.88 * tw });
      }
      // Trickling Armenian Pulpulak fountain jet + sparkling stone basin (x=466, y=376..388)
      const flow = 0.5 + 0.5 * Math.sin(this.animTime * 0.28);
      this.yardFx.moveTo(466, 376).quadraticCurveTo(467, 381, 466, 386)
        .stroke({ width: 1.8, color: 0xbef5ff, alpha: 0.75 });
      this.yardFx.ellipse(466, 386, 5.5 + flow * 3.5, 1.8).fill({ color: 0x9ef0ff, alpha: 0.34 * (1 - flow * 0.3) });
      this.yardFx.circle(466, 374 - flow * 2.5, 1.5).fill({ color: 0xe8fdff, alpha: 0.65 });
    }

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
    else this.rebuildLightmap(this.chapter);
  }

  updateCamera(camX) {
    this.camX = camX;
    if (this.yardMode) {
      this.far.x = -240;
      return;
    }
    for (const [name, factor] of Object.entries(PARALLAX)) {
      if (name === "fore") {
        this.fore.tilePosition.x = this.level.layers.fore.x - camX * factor;
      } else {
        this[name].x = this.level.layers[name].x - camX * factor;
      }
    }
  }
}
