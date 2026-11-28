import { GRAVITY, BIN } from "../data/combat.js";

/**
 * Pure simulation model for interactive Kond street trash bins (`level.props` type="bin").
 * Kicking or striking a bin launches it tumbling across the lane, bowling down enemies and
 * shattering after its final launch to pop off a trash-can lid or street loot.
 */
export class BinModel {
  constructor({ id = null, x, y, scale = 0.88, hp = BIN.hp, cfg = null } = {}) {
    this.id = id;
    this.cfg = cfg; // Optional link back to level.props entry for Studio LevelPanel editing
    this.x = x;
    this.y = y;
    this.z = 0;
    this.vz = 0;
    this.vx = 0;
    this.spin = 0;
    this.scale = scale;
    this.hp = hp;
    this.maxHp = hp;
    this.fromPlayer = false;
    this.hitIds = new Set();
    this.flash = 0;
    this.shake = 0;
    this.hitDir = 1;
    this.broken = false;
    this.removed = false;
  }

  get rolling() {
    return !this.removed && Math.abs(this.vx) >= BIN.minRollSpeed;
  }

  /** Launches the bin tumbling down the street, nudging curb bins gently into the combat lane. */
  kick(dir = 1, kickerY = null, bounds = null, speedMul = 1) {
    if (this.removed) return false;
    const d = Math.sign(dir) || 1;
    this.hp = Math.max(0, this.hp - 1);
    this.vx = d * BIN.kickSpeed * speedMul;
    this.vz = BIN.hopVz * Math.min(1, speedMul + 0.15);
    this.z = Math.max(this.z, 0.01);
    this.hitDir = d;
    this.flash = 9;
    this.shake = 10;
    this.fromPlayer = true;
    this.hitIds.clear();

    if (typeof kickerY === "number" && Number.isFinite(kickerY)) {
      const dy = kickerY - this.y;
      const shift = Math.sign(dy) * Math.min(Math.abs(dy), 22);
      this.y += shift;
      if (bounds) {
        this.y = Math.max(bounds.top, Math.min(bounds.bottom, this.y));
      }
    }
    return true;
  }

  update(dt) {
    if (this.removed) return;
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);

    if (this.vx !== 0) {
      this.x += this.vx * dt;
      this.spin += this.vx * 0.055 * dt;
      const drag = this.z > 0 ? 0.985 : BIN.friction;
      this.vx *= Math.pow(drag, dt);
      if (Math.abs(this.vx) < 0.25) {
        this.vx = 0;
      }
    }

    if (this.z > 0 || this.vz !== 0) {
      this.z += this.vz * dt;
      this.vz -= GRAVITY * dt;
      if (this.z <= 0) {
        this.z = 0;
        if (Math.abs(this.vz) > 2.2) {
          this.vz = -this.vz * 0.35;
        } else {
          this.vz = 0;
        }
      }
    }

    // Once its final launch slows below bowling speed on the asphalt, burst open for loot/lid
    if (this.hp <= 0 && !this.rolling && this.z <= 0) {
      this.broken = true;
      this.removed = true;
    }
  }
}
