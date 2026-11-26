import { test } from "node:test";
import assert from "node:assert/strict";
import { InputManager, mapGamepadState } from "../../src/core/InputManager.js";

function makePad({ axes = [0, 0], pressed = [] } = {}) {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: pressed.includes(i),
    value: pressed.includes(i) ? 1 : 0,
  }));
  return { connected: true, axes, buttons };
}

test("mapGamepadState maps sticks, deadzone, D-pad, and arcade face/shoulder buttons", () => {
  assert.equal(mapGamepadState(null).size, 0);
  assert.equal(mapGamepadState(makePad({ axes: [0.2, -0.2] })).size, 0, "within deadzone");

  const diag = mapGamepadState(makePad({ axes: [0.8, -0.9], pressed: [2, 5] }));
  assert.deepEqual([...diag].sort(), ["ArrowRight", "ArrowUp", "KeyJ", "KeyL"]);

  const actions = mapGamepadState(makePad({ pressed: [0, 1, 3, 4, 8, 9, 13, 14] }));
  assert.deepEqual([...actions].sort(), ["ArrowDown", "ArrowLeft", "Escape", "KeyE", "KeyK", "KeyR", "KeyU", "Space"]);
});

test("InputManager virtual touch and gamepad polling track edges cleanly without re-firing across clear()", () => {
  const input = new InputManager(null);
  const seen = [];
  input.onAnyKeyPress = (code) => seen.push(code);

  // Touch press fires justPressed & onAnyKeyPress once
  input.pressVirtual("KeyJ");
  input.pressVirtual("KeyJ");
  assert.equal(input.isDown("KeyJ"), true);
  assert.equal(input.isPressed("KeyJ"), true);
  assert.deepEqual(seen, ["KeyJ"]);

  input.update();
  assert.equal(input.isPressed("KeyJ"), false);
  assert.equal(input.isDown("KeyJ"), true);

  input.releaseVirtual("KeyJ");
  assert.equal(input.isDown("KeyJ"), false);

  // Gamepad edge detection + clear() preserves padKeys so held buttons do not re-trigger
  const pad = makePad({ pressed: [0] });
  input.pollGamepad([pad]);
  assert.equal(input.isPressed("Space"), true);
  assert.equal(input.isDown("Space"), true);

  input.clear();
  assert.equal(input.isPressed("Space"), false);
  input.pollGamepad([pad]); // still held -> must not synthesize a fresh justPressed
  assert.equal(input.isPressed("Space"), false);

  input.pollGamepad([makePad()]); // release
  assert.equal(input.isDown("Space"), false);
});
