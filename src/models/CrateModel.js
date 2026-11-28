export class CrateModel {
  constructor({ x, y, hp = 2 }) {
    this.x = x;
    this.y = y;
    this.hp = hp;
    this.maxHp = hp;
    this.flash = 0;
    this.shake = 0;
    this.hitDir = 1;
    this.removed = false;
  }

  hit(dmg, dir = 1) {
    this.hp -= dmg;
    this.flash = 9;
    this.shake = 12;
    this.hitDir = dir || 1;
    if (this.hp <= 0) {
      this.removed = true;
    }
    return this.removed;
  }

  update(dt) {
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
  }
}
