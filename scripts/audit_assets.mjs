#!/usr/bin/env node
// Verifies assets/textures/manifest.json against the files on disk. Exits 1 on any problem,
// so it can gate a commit or CI run (npm run assets:audit).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TEXTURES = path.join(ROOT, "assets", "textures");
const manifest = JSON.parse(fs.readFileSync(path.join(TEXTURES, "manifest.json"), "utf8"));
const keys = Object.keys(manifest);
const problems = [];
// 10 res:2 character atlases (Davo, P2, Hayk, Vardan + 6 enemies) + Yerevan Courtyard + buildings & props ≈ 28 MB; cap at 30 MB.
const MAX_TOTAL_BYTES = 30 * 1024 * 1024;
const REQUIRED_SPRITES = ["player", "player2", "hayk", "vardan", "thug1", "thug2", "thug3", "gunner", "shielder", "boss"];
const WEAPON_CAPABLE = new Set(["player", "player2", "hayk", "vardan", "gunner", "shielder", "boss"]);
const NO_HAND_CLIPS = new Set(["dead", "roll", "down", "kdAir"]);

/** Exact-case existence check: macOS is case-insensitive, the Vercel/Linux deploy isn't. */
function existsExactCase(relPath) {
  let dir = ROOT;
  for (const part of relPath.split("/")) {
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).includes(part)) return false;
    dir = path.join(dir, part);
  }
  return true;
}

function readPngSize(absPath) {
  const buf = fs.readFileSync(absPath);
  if (buf.length < 24 || buf.toString("ascii", 12, 16) !== "IHDR") return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function walkPngs(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkPngs(full, out);
    else if (entry.name.endsWith(".png")) out.push(full);
  }
  return out;
}

let bytes = 0;
const categories = {};
for (const [key, item] of Object.entries(manifest)) {
  const category = key.split("/")[0];
  categories[category] = (categories[category] ?? 0) + 1;

  if (!existsExactCase(item.png)) {
    problems.push(`${key}: file missing (or wrong case) — ${item.png}`);
    continue;
  }
  const absPath = path.join(ROOT, item.png);
  bytes += fs.statSync(absPath).size;
  if (!(item.anchorX >= 0 && item.anchorX <= 1 && item.anchorY >= 0 && item.anchorY <= 1)) {
    problems.push(`${key}: anchor outside 0–1 (${item.anchorX}, ${item.anchorY})`);
  }
  if (/^(pickups|weapons|objects|props)\//.test(key)) {
    const png = readPngSize(absPath);
    const res = item.res ?? 1;
    if (!png) {
      problems.push(`${key}: unreadable PNG header`);
    } else {
      const logW = png.width / res;
      const logH = png.height / res;
      if (Math.abs(logW - item.width) > 0.01 || Math.abs(logH - item.height) > 0.01) {
        problems.push(`${key}: manifest logical size (${item.width}x${item.height}) != PNG/res (${logW}x${logH})`);
      }
    }
  }
  if (/^(pickups|weapons)\//.test(key) && !key.endsWith("pickup_shadow") && !item.content) {
    problems.push(`${key}: no content metrics (run npm run assets:measure)`);
  }
  if (key.startsWith("buildings/")) {
    const png = readPngSize(absPath);
    const res = item.res ?? 1;
    if (!png) {
      problems.push(`${key}: unreadable PNG header`);
    } else {
      const logW = png.width / res;
      const logH = png.height / res;
      if (Math.abs(logW - item.width) > 0.01 || Math.abs(logH - item.height) > 0.01) {
        problems.push(`${key}: manifest logical dimensions (${item.width}x${item.height}) != PNG/res (${logW}x${logH})`);
      }
    }
    if (!item.facadeWidth || !item.facadeHeight) {
      problems.push(`${key}: missing facadeWidth/facadeHeight (run npm run assets:measure)`);
    }
  }
  if (key.startsWith("sprites/")) {
    const charName = key.slice("sprites/".length);
    const png = readPngSize(absPath);
    const res = item.res ?? 1;
    if (!png) {
      problems.push(`${key}: unreadable PNG header`);
    } else {
      const logW = png.width / res;
      const logH = png.height / res;
      if (Math.abs(logW - item.width) > 0.01 || Math.abs(logH - item.height) > 0.01) {
        problems.push(`${key}: manifest logical size (${item.width}x${item.height}) != PNG/res (${logW}x${logH})`);
      }
      if (!item.clips || !item.clips.idle?.frames?.length) {
        problems.push(`${key}: missing clips or idle frames`);
      } else {
        for (const [clipName, clip] of Object.entries(item.clips)) {
          if (!Array.isArray(clip.frames) || clip.frames.length === 0) {
            problems.push(`${key}.${clipName}: empty frames array`);
            continue;
          }
          for (let i = 0; i < clip.frames.length; i++) {
            const f = clip.frames[i];
            if (f.x < 0 || f.y < 0 || f.w <= 0 || f.h <= 0 || f.x + f.w > logW + 0.01 || f.y + f.h > logH + 0.01) {
              problems.push(`${key}.${clipName}[${i}]: frame (${f.x},${f.y},${f.w},${f.h}) exceeds logical bounds (${logW}x${logH})`);
            }
            if (!(f.ax >= 0 && f.ax <= 1 && f.ay >= 0 && f.ay <= 1)) {
              problems.push(`${key}.${clipName}[${i}]: invalid frame anchor (${f.ax}, ${f.ay})`);
            }
            if (WEAPON_CAPABLE.has(charName) && !NO_HAND_CLIPS.has(clipName) && !clip.bakedWeapon) {
              if (!Array.isArray(f.hand) || f.hand.length < 3) {
                problems.push(`${key}.${clipName}[${i}]: missing hand socket [dx, dy, rot] for weapon-capable character`);
              }
            }
            for (const sock of ["tip", "muzzle"]) {
              if (f[sock] !== undefined && (!Array.isArray(f[sock]) || f[sock].length !== 2)) {
                problems.push(`${key}.${clipName}[${i}]: invalid ${sock} socket (expected [dx, dy])`);
              }
            }
          }
        }
      }
    }
  }
}

for (const charName of REQUIRED_SPRITES) {
  if (!(`sprites/${charName}` in manifest)) {
    problems.push(`sprites/${charName}: missing required character sprite atlas`);
  }
}

if (bytes > MAX_TOTAL_BYTES) {
  problems.push(`total texture size ${(bytes / 1024 / 1024).toFixed(2)} MB exceeds ${(MAX_TOTAL_BYTES / 1024 / 1024).toFixed(0)} MB budget`);
}

const listed = new Set(Object.values(manifest).map((i) => path.normalize(i.png)));
for (const abs of walkPngs(TEXTURES)) {
  const rel = path.normalize(path.relative(ROOT, abs));
  if (!listed.has(rel)) problems.push(`${rel}: on disk but not in the manifest`);
}

console.log(`${keys.length} textures, ${(bytes / 1024 / 1024).toFixed(2)} MB`);
console.log(Object.entries(categories).map(([c, n]) => `  ${c}: ${n}`).join("\n"));
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exitCode = 1;
} else {
  console.log("\nall textures present, anchored and measured");
}
