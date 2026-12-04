import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import level from "../../src/data/level.js";
import { W, H, WORLD_W, ZONES, PARALLAX } from "../../src/core/Constants.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, "assets/textures/manifest.json"), "utf8"));
// Genuine 2-story Kond buildings whose full rooflines stay visible inside the 540px viewport
const LOW_ROOF_TEXTURES = new Set([0, 1, 3, 8]);

function readPngSize(relPath) {
  const buf = fs.readFileSync(path.join(ROOT, relPath));
  assert.equal(buf.toString("ascii", 12, 16), "IHDR", `${relPath} is not a PNG`);
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe("Kond Street layout & calibration invariants", () => {
  it("WORLD_W and zones cover the entire 5040px street cleanly", () => {
    assert.equal(WORLD_W, level.worldWidth);
    assert.equal(WORLD_W, 5040);
    assert.equal(ZONES.length, 3);
    assert.equal(ZONES[0].minX, 0);
    assert.equal(ZONES[ZONES.length - 1].maxX, WORLD_W);
    for (let i = 0; i < ZONES.length; i++) {
      const z = ZONES[i];
      assert.ok(z.maxX - z.minX >= W, `zone ${z.chapter} narrower than viewport`);
      assert.ok(z.spawnX >= z.minX + 60 && z.spawnX <= z.maxX - 60, `zone ${z.chapter} spawnX outside zone`);
      if (i > 0) {
        assert.ok(z.minX <= ZONES[i - 1].maxX, `gap between zone ${i} and ${i + 1}`);
      }
    }
    assert.ok(level.floor.top < level.floor.bottom && level.floor.bottom <= H);
  });

  it("manifest building dimensions match real PNGs and include foundation metrics", () => {
    for (let i = 0; i < 10; i++) {
      const key = `buildings/building_${i}`;
      const info = manifest[key];
      assert.ok(info, `${key} missing from manifest`);
      const png = readPngSize(info.png);
      const res = info.res ?? 1;
      assert.equal(info.width, png.width / res, `${key} manifest logical width mismatch`);
      assert.equal(info.height, png.height / res, `${key} manifest logical height mismatch`);
      assert.ok(info.facadeWidth > 0 && info.facadeWidth <= info.width, `${key} facadeWidth invalid`);
      assert.ok(info.facadeHeight > 0 && info.facadeHeight <= info.height, `${key} facadeHeight invalid`);
      assert.ok(info.solidBottom > 0 && info.solidBottom <= info.height, `${key} solidBottom invalid`);
    }
  });

  it("no visible building clips world edges and low-rise Kond houses keep full roofs in view", () => {
    for (const [idx, b] of level.buildings.entries()) {
      if (!b.visible) continue;
      const meta = manifest[`buildings/building_${b.texture}`];
      assert.ok(meta, `building #${idx} references missing texture ${b.texture}`);
      const left = b.x;
      const right = b.x + meta.facadeWidth * b.scaleX;
      const top = b.y - meta.facadeHeight * b.scaleY;
      assert.ok(left >= 16, `building #${idx} (b${b.texture}) clips left edge: left=${left.toFixed(1)}`);
      assert.ok(right <= WORLD_W - 16, `building #${idx} (b${b.texture}) clips right edge: right=${right.toFixed(1)}`);
      if (LOW_ROOF_TEXTURES.has(b.texture)) {
        assert.ok(top >= 0, `low-rise building #${idx} (b${b.texture}) clips top: top=${top.toFixed(1)}`);
      }
    }
  });

  it("non-tiled parallax layers cover the full scroll range without right-edge void", () => {
    const maxCamX = WORLD_W - W;
    for (const name of ["far", "mid"]) {
      const meta = manifest[`environment/${name}`];
      const cfg = level.layers[name];
      const rightEdgeAtMaxScroll = cfg.x + meta.width * cfg.scaleX - maxCamX * PARALLAX[name];
      assert.ok(
        rightEdgeAtMaxScroll >= W,
        `${name} exposes right void at maxCamX=${maxCamX}: rightEdge=${rightEdgeAtMaxScroll.toFixed(1)} < ${W}`,
      );
    }
  });

  it("every prop lies within world bounds and no bin collides with a lamppost", () => {
    const lamps = level.props.filter((p) => p.type === "lamp");
    for (const p of level.props) {
      assert.ok(p.x >= 0 && p.x <= WORLD_W, `prop ${p.id} out of world X (${p.x})`);
      assert.ok(p.y >= level.floor.top - 20 && p.y <= H, `prop ${p.id} out of street Y (${p.y})`);
      if (p.type === "bin") {
        for (const l of lamps) {
          assert.ok(Math.abs(p.x - l.x) >= 45, `bin ${p.id} overlaps lamp ${l.id} (${p.x} vs ${l.x})`);
        }
      }
    }
    const vis = level.buildings.filter((b) => b.visible);
    for (let i = 1; i < vis.length; i++) {
      const prev = vis[i - 1];
      const prevMeta = manifest[`buildings/building_${prev.texture}`];
      const prevRight = prev.x + prevMeta.facadeWidth * prev.scaleX;
      assert.ok(prevRight <= vis[i].x + 2, `building #${i - 1} overlaps #${i}: ${prevRight.toFixed(1)} > ${vis[i].x}`);
    }
    // Streetlamp coverage invariant: well-scaled lamps cover all 3 Kond zones with no multi-screen dark gaps
    const sortedLamps = [...lamps].sort((a, b) => a.x - b.x);
    assert.ok(sortedLamps.length >= 10, `expected at least 10 streetlamps across 5040px street, got ${sortedLamps.length}`);
    assert.ok(sortedLamps[0].x <= 360, `first lamp too far right (${sortedLamps[0].x})`);
    assert.ok(sortedLamps[sortedLamps.length - 1].x >= WORLD_W - 360, "last lamp too far from world end");
    for (let i = 1; i < sortedLamps.length; i++) {
      const gap = sortedLamps[i].x - sortedLamps[i - 1].x;
      assert.ok(gap >= 240 && gap <= 700, `lamp gap ${sortedLamps[i - 1].id}->${sortedLamps[i].id} out of range (${gap})`);
    }
    for (const l of sortedLamps) {
      assert.ok(l.scale >= 1.45 && l.scale <= 1.65, `lamp ${l.id} scale ${l.scale} out of calibrated streetlamp range`);
    }
  });
});
