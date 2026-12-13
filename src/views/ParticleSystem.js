import { Container, Graphics, Sprite } from "pixi.js";

const MAX_LIVE = 240;
const MAX_RINGS = 24;
const MAX_CASINGS = 24;
const MAX_GHOSTS = 12;
const MAX_CRACKS = 16;
const AMBIENT_COUNT = 14;
const AMBIENT_COLORS = { 1: 0xffd98a, 2: 0xffe8a8, 3: 0xffb878 };

/**
 * Pooled particle & combat-VFX emitter. Particles, shockwave rings, shell casings, and
 * sheet-mode afterimages are pre-drawn once and recycled across bursts — zero per-hit
 * allocation and zero per-spawn Graphics re-tessellation.
 */
export class ParticleSystem {
  constructor(parent) {
    this.actorsParent = parent;
    this.root = new Container();
    this.root.zIndex = 9990; // above fighters inside the y-sorted actors layer
    parent.addChild(this.root);

    this.pool = [];
    this.live = [];
    this.ringPool = [];
    this.liveRings = [];
    this.casingPool = [];
    this.liveCasings = [];
    this.ghostPool = [];
    this.liveGhosts = [];
    this.crackPool = [];
    this.liveCracks = [];
    this.ambientMotes = [];
  }

  /** Purely cosmetic ambient dust / firefly motes drifting across the visible street strip. */
  updateAmbient(dt, camX, chapter = 1) {
    if (!this.ambientMotes.length) {
      for (let i = 0; i < AMBIENT_COUNT; i++) {
        const g = new Graphics();
        g.circle(0, 0, 1.8).fill(0xffffff);
        g.blendMode = "add";
        this.root.addChild(g);
        this.ambientMotes.push({
          g,
          x: camX + Math.random() * 980,
          y: 120 + Math.random() * 380,
          vx: 0.14 + Math.random() * 0.24,
          phase: Math.random() * Math.PI * 2,
          scale: 0.65 + Math.random() * 0.9,
        });
      }
    }
    const color = AMBIENT_COLORS[chapter] ?? 0xffd98a;
    const baseAlpha = chapter === 2 ? 0.36 : (chapter === 3 ? 0.3 : 0.22);
    const windMul = chapter === 3 ? 1.55 : (chapter === 2 ? 0.8 : 1.0);
    const lift = chapter === 3 ? -0.14 : (chapter === 1 ? -0.05 : 0);
    for (const m of this.ambientMotes) {
      m.phase += dt * (chapter === 2 ? 0.055 : 0.045);
      m.x += m.vx * windMul * dt;
      m.y += (Math.sin(m.phase) * 0.22 + lift) * dt;
      if (m.x < camX - 40) m.x = camX + 1000 + Math.random() * 40;
      else if (m.x > camX + 1020) m.x = camX - 30 - Math.random() * 30;
      if (m.y < 90) m.y = 480;
      else if (m.y > 510) m.y = 110;
      m.g.tint = color;
      m.g.position.set(m.x, m.y);
      m.g.scale.set(m.scale);
      m.g.alpha = baseAlpha * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(m.phase * 1.4)));
    }
  }

  obtain(color, size, shape) {
    let p = this.pool.pop();
    if (!p) {
      p = { g: new Graphics(), vx: 0, vy: 0, life: 0, maxLife: 0, gravity: 0, baseSize: 1, shape: "" };
    }
    // Draw unit-sized white geometry only when the shape changes; drive color/size via tint & scale
    if (p.shape !== shape) {
      p.shape = shape;
      p.g.clear();
      if (shape === "rect") p.g.rect(-0.5, -0.35, 1, 0.7).fill(0xffffff);
      else p.g.circle(0, 0, 0.5).fill(0xffffff);
    }
    p.baseSize = size;
    p.g.tint = color;
    p.g.visible = true;
    p.g.alpha = 1;
    p.g.scale.set(size);
    this.root.addChild(p.g);
    return p;
  }

  emit({ x, y, count = 6, colors, speed = 2, life = 22, gravity = 0.12, size = 3, shape = "circle", upBias = 0.6, spread = Math.PI * 2 }) {
    for (let i = 0; i < count; i++) {
      if (this.live.length >= MAX_LIVE) break;
      const color = colors[(Math.random() * colors.length) | 0];
      const p = this.obtain(color, size * (0.7 + Math.random() * 0.6), shape);
      const a = -Math.PI / 2 + (Math.random() - 0.5) * spread;
      const v = speed * (0.4 + Math.random() * 0.9);
      p.vx = Math.cos(a) * v;
      p.vy = Math.sin(a) * v - upBias;
      p.life = p.maxLife = life * (0.7 + Math.random() * 0.6);
      p.gravity = gravity;
      p.g.position.set(x + (Math.random() - 0.5) * 8, y + (Math.random() - 0.5) * 4);
      this.live.push(p);
    }
  }

  /** Pooled expanding shockwave ring (flat isometric ring for ground supers, circular for impacts). */
  ring(x, y, opts = {}) {
    if (this.liveRings.length >= MAX_RINGS) return;
    const { color = 0xffe7b0, scale = 1.4, life = 14, flat = false } = opts ?? {};
    let r = this.ringPool.pop();
    if (!r) {
      const g = new Graphics();
      g.circle(0, 0, 20).stroke({ width: 2.5, color: 0xffffff });
      r = { g, life: 0, maxLife: 0, endScale: 1, flat: false };
    }
    r.life = r.maxLife = life;
    r.endScale = scale;
    r.flat = Boolean(flat);
    r.g.tint = color;
    r.g.alpha = 0.9;
    r.g.position.set(x, y);
    r.g.scale.set(0.25, r.flat ? 0.11 : 0.25);
    r.g.visible = true;
    this.root.addChild(r.g);
    this.liveRings.push(r);
  }

  /** Pooled ejected brass pistol casing with spin and a crisp asphalt bounce. */
  casing(x, y, opts = {}) {
    if (this.liveCasings.length >= MAX_CASINGS) return;
    const { dir = 1, floorY = y + 48 } = opts ?? {};
    let c = this.casingPool.pop();
    if (!c) {
      const g = new Graphics();
      g.rect(-2.5, -1, 5, 2).fill(0xf2c94c);
      c = { g, vx: 0, vy: 0, rotV: 0, floorY: 0, life: 0, maxLife: 0, bounced: false };
    }
    c.vx = -dir * (1.8 + Math.random() * 1.4);
    c.vy = -(2.4 + Math.random() * 1.4);
    c.rotV = -dir * (0.28 + Math.random() * 0.22);
    c.floorY = floorY + (Math.random() - 0.5) * 4;
    c.life = c.maxLife = 36;
    c.bounced = false;
    c.g.position.set(x, y);
    c.g.rotation = Math.random() * Math.PI;
    c.g.alpha = 1;
    c.g.visible = true;
    this.root.addChild(c.g);
    this.liveCasings.push(c);
  }

  /** Pooled sprite-sheet afterimage sorted just behind the fighter inside actors layer. */
  afterimage(fighterView, model, color = 0x7ac8ff) {
    if (!fighterView || fighterView.mode !== "sheet" || !fighterView.sprite?.texture) return;
    if (this.liveGhosts.length >= MAX_GHOSTS || !this.actorsParent || this.actorsParent.destroyed) return;
    let gh = this.ghostPool.pop();
    if (!gh) {
      gh = { s: new Sprite(), life: 0, maxLife: 0 };
    }
    const s = gh.s;
    const body = fighterView.body;
    s.texture = fighterView.sprite.texture;
    s.anchor.set(fighterView.sprite.anchor.x, fighterView.sprite.anchor.y);
    s.pivot.set(body.pivot.x, body.pivot.y);
    s.rotation = body.rotation;
    s.scale.set(body.scale.x, body.scale.y);
    s.position.set(fighterView.x + body.x, fighterView.y + body.y);
    s.tint = color;
    s.alpha = 0.45;
    s.zIndex = model.y - 0.5;
    s.visible = true;
    gh.life = gh.maxLife = 10;
    this.actorsParent.addChild(s);
    this.liveGhosts.push(gh);
  }

  /** Pooled flat radial asphalt impact crack placed beneath fighters (zIndex 360) that fades gently. */
  crack(x, y, scale = 1) {
    if (!this.actorsParent || this.actorsParent.destroyed) return;
    if (this.liveCracks.length >= MAX_CRACKS) {
      const oldest = this.liveCracks.shift();
      if (oldest) {
        oldest.g.visible = false;
        oldest.g.parent?.removeChild(oldest.g);
        this.crackPool.push(oldest);
      }
    }
    let cr = this.crackPool.pop();
    if (!cr) {
      const g = new Graphics();
      // Flattened isometric crack center + 6 jagged radiating asphalt fissures (drawn once!)
      g.ellipse(0, 0, 14, 5.2).fill({ color: 0x0b0712, alpha: 0.42 });
      const rays = [
        [-28, -4, -14, -1.5, -24, -7],
        [29, -3, 15, -1, 25, -6],
        [-22, 7, -11, 3.5, -18, 9],
        [24, 6.5, 12, 3, 19, 8.5],
        [-7, -9, -3, -4.5, -9, -7.5],
        [9, 9.5, 4.5, 4.8, 12, 7.5],
      ];
      for (const [ex, ey, mx, my, bx, by] of rays) {
        g.moveTo(0, 0).lineTo(mx, my).lineTo(ex, ey).stroke({ width: 1.8, color: 0x09060f, alpha: 0.85, cap: "round" });
        g.moveTo(mx, my).lineTo(bx, by).stroke({ width: 1.1, color: 0x161124, alpha: 0.65, cap: "round" });
        g.moveTo(0, 0.8).lineTo(mx, my + 0.8).stroke({ width: 0.8, color: 0x7b728c, alpha: 0.25 });
      }
      cr = { g, life: 0, maxLife: 240 };
    }
    const sc = Math.max(0.55, Math.min(2.0, typeof scale === "number" ? scale : 1));
    cr.life = cr.maxLife = 240;
    cr.g.position.set(x, y + 1);
    cr.g.scale.set(sc);
    cr.g.alpha = 0.82;
    cr.g.zIndex = 360;
    cr.g.visible = true;
    this.actorsParent.addChild(cr.g);
    this.liveCracks.push(cr);
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const p = this.live[i];
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.g.x += p.vx * dt;
      p.g.y += p.vy * dt;
      const t = Math.max(0, p.life / p.maxLife);
      p.g.alpha = t;
      p.g.scale.set(p.baseSize * (0.5 + t * 0.6));
      if (p.life <= 0) {
        p.g.visible = false;
        this.root.removeChild(p.g);
        this.pool.push(p);
        this.live.splice(i, 1);
      }
    }

    for (let i = this.liveRings.length - 1; i >= 0; i--) {
      const r = this.liveRings[i];
      r.life -= dt;
      const p = 1 - Math.max(0, r.life / r.maxLife);
      const sx = 0.25 + (r.endScale - 0.25) * (1 - Math.pow(1 - p, 2));
      r.g.scale.set(sx, r.flat ? sx * 0.42 : sx);
      r.g.alpha = Math.max(0, (1 - p) * 0.85);
      if (r.life <= 0) {
        r.g.visible = false;
        this.root.removeChild(r.g);
        this.ringPool.push(r);
        this.liveRings.splice(i, 1);
      }
    }

    for (let i = this.liveCasings.length - 1; i >= 0; i--) {
      const c = this.liveCasings[i];
      c.life -= dt;
      c.vy += 0.28 * dt;
      c.g.x += c.vx * dt;
      c.g.y += c.vy * dt;
      c.g.rotation += c.rotV * dt;
      if (c.g.y >= c.floorY) {
        c.g.y = c.floorY;
        if (!c.bounced) {
          c.bounced = true;
          c.vy = -Math.abs(c.vy) * 0.38;
          c.vx *= 0.55;
          c.rotV *= 0.5;
        } else {
          c.vy = 0;
          c.vx *= Math.pow(0.75, dt);
          c.rotV = 0;
        }
      }
      const t = Math.max(0, c.life / c.maxLife);
      c.g.alpha = t < 0.35 ? t / 0.35 : 1;
      if (c.life <= 0) {
        c.g.visible = false;
        this.root.removeChild(c.g);
        this.casingPool.push(c);
        this.liveCasings.splice(i, 1);
      }
    }

    for (let i = this.liveGhosts.length - 1; i >= 0; i--) {
      const gh = this.liveGhosts[i];
      gh.life -= dt;
      gh.s.alpha = Math.max(0, (gh.life / gh.maxLife) * 0.45);
      if (gh.life <= 0) {
        gh.s.visible = false;
        gh.s.parent?.removeChild(gh.s);
        this.ghostPool.push(gh);
        this.liveGhosts.splice(i, 1);
      }
    }

    for (let i = this.liveCracks.length - 1; i >= 0; i--) {
      const cr = this.liveCracks[i];
      cr.life -= dt;
      const frac = Math.max(0, cr.life / cr.maxLife);
      cr.g.alpha = frac < 0.35 ? (frac / 0.35) * 0.82 : 0.82;
      if (cr.life <= 0) {
        cr.g.visible = false;
        cr.g.parent?.removeChild(cr.g);
        this.crackPool.push(cr);
        this.liveCracks.splice(i, 1);
      }
    }
  }

  /** Releases all pooled and live Graphics/Sprites without touching shared atlas textures. */
  destroy() {
    for (const p of [...this.live, ...this.pool]) {
      if (!p.g.destroyed) p.g.destroy();
    }
    for (const r of [...this.liveRings, ...this.ringPool]) {
      if (!r.g.destroyed) r.g.destroy();
    }
    for (const c of [...this.liveCasings, ...this.casingPool]) {
      if (!c.g.destroyed) c.g.destroy();
    }
    for (const gh of [...this.liveGhosts, ...this.ghostPool]) {
      if (!gh.s.destroyed) gh.s.destroy({ texture: false });
    }
    for (const cr of [...this.liveCracks, ...this.crackPool]) {
      if (!cr.g.destroyed) cr.g.destroy();
    }
    for (const m of this.ambientMotes) {
      if (!m.g.destroyed) m.g.destroy();
    }
    this.live.length = 0;
    this.pool.length = 0;
    this.liveRings.length = 0;
    this.ringPool.length = 0;
    this.liveCasings.length = 0;
    this.casingPool.length = 0;
    this.liveGhosts.length = 0;
    this.ghostPool.length = 0;
    this.liveCracks.length = 0;
    this.crackPool.length = 0;
    this.ambientMotes.length = 0;
  }

  /** ground dust: running, landing, knockdowns */
  dust(x, y, count = 5) {
    this.emit({ x, y, count, colors: [0x6a6373, 0x7a7480, 0x59525f], speed: 1.3, life: 18, gravity: -0.01, size: 3.5, upBias: 0.4, spread: Math.PI * 0.9 });
  }

  /** wood splinters from crates */
  debris(x, y) {
    this.emit({ x, y: y - 16, count: 12, colors: [0x9a7340, 0x7e5c30, 0xc99c5e], speed: 3.2, life: 26, gravity: 0.22, size: 4, shape: "rect", upBias: 1.6 });
  }

  /** shattering bottle glass */
  glass(x, y) {
    this.emit({ x, y, count: 14, colors: [0x9fe8d8, 0x6fc8b4, 0xe8fff8], speed: 3.6, life: 20, gravity: 0.24, size: 3, shape: "rect", upBias: 1.2 });
  }

  /** pink volcanic Yerevan tuff stone shards from Tuff Brick impacts */
  stone(x, y) {
    this.emit({ x, y, count: 14, colors: [0xd48472, 0xb25f52, 0xe8a894, 0x7a403a], speed: 3.4, life: 24, gravity: 0.26, size: 4, shape: "rect", upBias: 1.5 });
  }

  /** golden KO burst */
  burst(x, y, big = false) {
    this.emit({ x, y, count: big ? 26 : 14, colors: [0xffd98a, 0xffb347, 0xfff3c0], speed: big ? 4.5 : 3.2, life: 30, gravity: 0.1, size: big ? 5 : 4, upBias: 1.4 });
    this.ring(x, y, { color: big ? 0xffd98a : 0xffb347, scale: big ? 2.8 : 1.7, life: big ? 20 : 14 });
  }

  /** quick impact puff at a hit point */
  puff(x, y) {
    this.emit({ x, y, count: 4, colors: [0xffe7b0, 0xf0e8f8], speed: 1.8, life: 12, gravity: 0, size: 2.6, upBias: 0.3 });
  }

  /** pooled impact sparks (hits, blocks, muzzle flash, shatter) */
  spark(x, y, big = false, color = null) {
    const base = color ?? (big ? 0xffb347 : 0xffe7b0);
    this.emit({
      x,
      y,
      count: big ? 10 : 6,
      colors: [base, 0xffffff],
      speed: big ? 4.4 : 3.2,
      life: 10,
      gravity: 0.04,
      size: big ? 4 : 3,
      shape: "rect",
      upBias: 0,
      spread: Math.PI * 2,
    });
    if (big) {
      this.ring(x, y, { color: base, scale: 1.35, life: 12 });
    }
  }
}
