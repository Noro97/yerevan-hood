import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { resolveSheetClip, isClipWeaponBaked } from "../../src/views/sheetClip.js";

const F = [{ x: 0, y: 0, w: 60, h: 140 }];

describe("Weapon-baked sprite clip routing", () => {
  const clips = {
    idle: { frames: F },
    walk: { frames: F },
    run: { frames: F },
    punch: { frames: F },
    hook: { frames: F },
    shoot: { frames: F },
    stick_idle: { bakedWeapon: true, frames: F },
    stick_punch: { bakedWeapon: true, frames: F },
    pistol_shoot: { bakedWeapon: true, frames: F },
    lid_idle: { bakedWeapon: true, frames: F },
    lid_block: { bakedWeapon: true, frames: F },
    stick_run: { bakedWeapon: true, frames: F },
    stick_jump: { bakedWeapon: true, frames: F },
    stick_airKick: { bakedWeapon: true, frames: F },
    stick_kick: { bakedWeapon: true, frames: F },
    stick_hurt: { bakedWeapon: true, frames: F },
  };

  it("prefers weapon-prefixed baked clip when available", () => {
    assert.equal(resolveSheetClip(clips, ["idle"], "stick"), "stick_idle");
    assert.equal(resolveSheetClip(clips, ["punch"], "stick"), "stick_punch");
    assert.equal(resolveSheetClip(clips, ["run", "walk", "idle"], "stick"), "stick_run");
    assert.equal(resolveSheetClip(clips, ["jump", "idle"], "stick"), "stick_jump");
    assert.equal(resolveSheetClip(clips, ["airKick", "kick", "jump", "idle"], "stick"), "stick_airKick");
    assert.equal(resolveSheetClip(clips, ["kick", "punch"], "stick"), "stick_kick");
    assert.equal(resolveSheetClip(clips, ["hurt", "idle"], "stick"), "stick_hurt");
    assert.equal(resolveSheetClip(clips, ["shoot", "punch", "idle"], "pistol"), "pistol_shoot");
    assert.equal(resolveSheetClip(clips, ["block", "idle"], "lid"), "lid_block");
  });

  it("falls back per-candidate so missing stick_walk uses walk instead of freezing on stick_idle", () => {
    assert.equal(resolveSheetClip(clips, ["walk", "idle"], "stick"), "walk");
    assert.equal(resolveSheetClip(clips, ["run", "walk", "idle"], "lid"), "run");
    assert.equal(resolveSheetClip(clips, ["hook", "punch"], "stick"), "hook");
  });

  it("falls back cleanly to base clips when unarmed or weapon has no baked sheet yet", () => {
    assert.equal(resolveSheetClip(clips, ["idle"], null), "idle");
    assert.equal(resolveSheetClip(clips, ["punch"], "bottle"), "punch");
    assert.equal(resolveSheetClip(clips, ["block", "idle"], "bottle"), "idle");
  });

  it("flags bakedWeapon clips so FighterView suppresses the overlay weaponSprite", () => {
    assert.equal(isClipWeaponBaked(clips, "stick_punch"), true);
    assert.equal(isClipWeaponBaked(clips, "lid_block"), true);
    assert.equal(isClipWeaponBaked(clips, "punch"), false);
    assert.equal(isClipWeaponBaked(clips, "walk"), false);
  });
});
