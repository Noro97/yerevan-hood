import { Sprite } from "pixi.js";
import { CHAR_SCALE } from "../core/Constants.js";
import { ATTACKS, RECOIL, WEAPONS, HIT, SUPER } from "../data/combat.js";
import { ITEMS } from "../data/items.js";

const NECK_TUCK = 6;
const FOOT_SINK = 1;
const HAND_INSET = 6;
const LIE_HEIGHT = 12;
const FALL_ANGLE = 1.45;
// At full extension a punch is thrown toward the camera; shortening the arm keeps the fist's
// visible reach in line with the hit reach of ATTACKS.punch.
const PUNCH_FORESHORTEN = 0.3;
const PUNCH_ARM_ROTATION = -1.65;

/**
 * Legacy 4-part procedural puppet rig extracted out of FighterView so unconverted characters
 * keep rendering during the Vertical Slice and can be deleted cleanly in Phase 5.
 */
export function buildLegacyRig(view, charTex) {
  view.backArm = new Sprite();
  view.backLeg = new Sprite();
  view.frontLeg = new Sprite();
  view.torso = new Sprite();
  view.head = new Sprite();
  view.frontArm = new Sprite();
  view.legacyParts = [view.backArm, view.backLeg, view.frontLeg, view.torso, view.head, view.frontArm];
  view.body.addChild(...view.legacyParts);
  layoutLegacyRig(view, charTex);
}

export function layoutLegacyRig(view, charTex) {
  const parts = [
    [view.backArm, charTex.arm], [view.frontArm, charTex.arm],
    [view.backLeg, charTex.leg], [view.frontLeg, charTex.leg],
    [view.torso, charTex.torso], [view.head, charTex.head],
  ];
  for (const [sprite, tex] of parts) {
    sprite.texture = tex;
    sprite.anchor.set(tex.defaultAnchor.x, tex.defaultAnchor.y);
  }
  // NOTE: the leg art has its toes pointing left, so both legs are mirrored to face +x.
  view.backArm.scale.x = -1;
  view.backLeg.scale.x = -1;
  view.frontLeg.scale.x = -1;

  const leg = charTex.leg;
  const sk = charTex.torso.sockets;
  const hipY = -(leg.height * (1 - leg.defaultAnchor.y) - leg.pad) + FOOT_SINK;
  const torsoY = hipY - sk.hipL[1];
  view.backLeg.position.set(sk.hipL[0], hipY);
  view.frontLeg.position.set(sk.hipR[0], hipY);
  view.torso.position.set(0, torsoY);
  view.head.position.set(sk.neck[0], torsoY + sk.neck[1] + NECK_TUCK);
  view.backArm.position.set(sk.shoulderL[0], torsoY + sk.shoulderL[1]);
  view.frontArm.position.set(sk.shoulderR[0], torsoY + sk.shoulderR[1]);

  const arm = charTex.arm;
  view.handY = arm.height * (1 - arm.defaultAnchor.y) - arm.pad - HAND_INSET;
  view.hipY = hipY;
  view.body.pivot.set(0, hipY);
}

export function weaponImpactAngleLegacy(view, kind) {
  const def = WEAPONS[kind];
  const item = ITEMS[kind];
  const tex = view.weaponSprite.texture;
  if (!def?.melee || !item || !tex?.content) return item?.carry ?? 0;
  const nominalTargetReach = 16 * CHAR_SCALE * HIT.reachAhead;
  const reach = def.range + nominalTargetReach / view.scaleF;
  const fist = view.frontArm.x + Math.sin(-PUNCH_ARM_ROTATION) * view.handY * (1 - PUNCH_FORESHORTEN);
  const tipLength = (tex.content.bottom - item.grip[1]) * view.weaponSprite.scale.y;
  const forward = tipLength > 0 ? Math.max(0, Math.min(1, (reach - fist) / tipLength)) : 0;
  return -Math.asin(forward) - PUNCH_ARM_ROTATION;
}

export function placeLegacyWeapon(view, model) {
  if (!view.weaponItem) return;
  const FA = view.frontArm;
  const hand = view.handY * FA.scale.y;
  view.weaponSprite.position.set(FA.x - Math.sin(FA.rotation) * hand, FA.y + Math.cos(FA.rotation) * hand);
  let rel = view.weaponItem.carry;
  const isMeleeSwing = model.state === "attack" && (model.attackKind === "punch" || model.attackKind === "hook") && model.weapon?.def?.melee;
  const isGunAim = (model.state === "recoil" && model.recoilKind === "shoot")
    || (model.state === "telegraph" && (model.telegraphKind === "shoot" || model.telegraphKind === "burst"));
  if (isGunAim) rel = 0;
  else if (isMeleeSwing) {
    const impact = weaponImpactAngleLegacy(view, model.weapon.kind);
    rel = view.weaponItem.carry + (impact - view.weaponItem.carry) * view.punchExtension;
  }
  view.weaponSprite.rotation = FA.rotation + rel;
}

export function poseLegacyRig(view, model) {
  const f = model.facing;
  const FA = view.frontArm;
  const BA = view.backArm;
  const FL = view.frontLeg;
  const BL = view.backLeg;
  const restArm = 0.06;
  const swing = Math.sin(model.t * (model.state === "run" ? 0.42 : 0.25));
  const lyingDrop = (-view.hipY - LIE_HEIGHT) * view.scaleF;
  let lean = 0;
  FA.scale.y = 1;
  view.punchExtension = 0;

  switch (model.state) {
    case "idle":
    case "walk":
    case "run": {
      const moving = model.vx !== 0 || model.vy !== 0;
      if (model.z > 0) {
        if (model.airKick) {
          FL.rotation = -1.5;
          BL.rotation = 0.5;
          FA.rotation = restArm + 0.8;
          BA.rotation = restArm - 1;
          lean = -0.25;
        } else {
          FL.rotation = 0.55;
          BL.rotation = -0.35;
          FA.rotation = restArm - 0.5;
          BA.rotation = restArm + 0.5;
        }
      } else if (model.grabThrowTimer > 0) {
        FA.rotation = -1.8;
        BA.rotation = 0.8;
        FL.rotation = 0.3;
        BL.rotation = -0.35;
        lean = 0.22;
      } else if (moving) {
        const amp = model.state === "run" ? 0.8 : 0.5;
        FL.rotation = swing * amp;
        BL.rotation = -swing * amp;
        FA.rotation = restArm - swing * (amp * 0.85);
        BA.rotation = restArm + swing * (amp * 0.85);
        lean = model.state === "run" ? 0.22 : 0;
        view.body.y += Math.abs(Math.cos(model.t * (model.state === "run" ? 0.42 : 0.25))) * (model.state === "run" ? -4 : -2.5);
      } else {
        const breathe = Math.sin(model.t * 0.07);
        FL.rotation = 0;
        BL.rotation = 0;
        FA.rotation = restArm + breathe * 0.04;
        BA.rotation = restArm - breathe * 0.04;
        view.body.y += breathe * 1.2;
      }
      break;
    }
    case "grab": {
      FA.rotation = -1.25;
      BA.rotation = -1.05;
      if (model.grabKneeTimer > 0) {
        const kp = Math.sin((model.grabKneeTimer / ATTACKS.knee.dur) * Math.PI);
        FL.rotation = -1.25 * kp;
        BL.rotation = 0.25 * kp;
        lean = 0.12 * kp;
      } else {
        FL.rotation = 0.2;
        BL.rotation = -0.2;
        lean = 0.1;
      }
      break;
    }
    case "grabbed": {
      lean = -0.18;
      FA.rotation = 0.45;
      BA.rotation = -0.35;
      FL.rotation = 0.15;
      BL.rotation = -0.15;
      break;
    }
    case "telegraph": {
      const dur = model.telegraphDur || 18;
      const p = Math.max(0, Math.min(1, 1 - model.telegraphTimer / dur));
      if (model.telegraphKind === "shoot" || model.telegraphKind === "burst") {
        FA.rotation = -1.55;
        BA.rotation = restArm + 0.35;
        FL.rotation = 0.2;
        BL.rotation = -0.2;
        lean = -0.06;
      } else {
        FA.rotation = restArm + 0.95 * p;
        BA.rotation = restArm - 0.55 * p;
        FL.rotation = 0.35 * p;
        BL.rotation = -0.35 * p;
        lean = -0.2 * p;
        view.body.y += 4 * p;
      }
      break;
    }
    case "attack": {
      const dur = ATTACKS[model.attackKind]?.dur ?? 18;
      const p = Math.min(model.attackTimer / dur, 1);
      let ext;
      if (p < 0.35) ext = p / 0.35;
      else if (p < 0.6) ext = 1;
      else ext = 1 - (p - 0.6) / 0.4;
      ext = Math.max(0, Math.min(1, ext));

      if (model.attackKind === "charge" || model.attackKind === "blitz") {
        FA.rotation = -1.1 * ext;
        BA.rotation = 0.9 * ext;
        FL.rotation = -0.7 * ext;
        BL.rotation = 0.7 * ext;
        lean = 0.32 * ext;
        view.body.y -= 2 * ext;
      } else if (model.attackKind === "punch" || model.attackKind === "hook" || model.attackKind === "sweep") {
        const isMeleeHook = model.attackKind === "hook" && model.weapon?.def?.melee;
        const armPower = model.attackKind === "sweep" ? 1.35 : (model.attackKind === "hook" && !isMeleeHook ? 1.25 : 1);
        const bodyPower = model.attackKind === "sweep" ? 1.4 : (model.attackKind === "hook" ? 1.25 : 1);
        FA.rotation = restArm + (PUNCH_ARM_ROTATION * armPower - restArm) * ext;
        if (model.attackKind === "punch" || isMeleeHook) {
          FA.scale.y = 1 - PUNCH_FORESHORTEN * ext;
          view.punchExtension = ext;
        }
        BA.rotation = restArm + 0.5 * bodyPower * ext;
        FL.rotation = 0.2 * ext;
        BL.rotation = -0.2 * ext;
        lean = 0.1 * bodyPower * ext;
      } else {
        FL.rotation = -1.6 * ext;
        BL.rotation = 0.3 * ext;
        FA.rotation = restArm + 0.7 * ext;
        BA.rotation = restArm - 0.9 * ext;
        lean = -0.15 * ext;
        view.body.y -= 2 * ext;
      }
      break;
    }
    case "recoil": {
      const p = 1 - Math.max(0, model.recoilTimer) / RECOIL[model.recoilKind];
      if (model.recoilKind === "shoot") {
        FA.rotation = -1.55 - 0.3 * Math.max(0, 1 - p * 4);
        lean = -0.04;
      } else {
        FA.rotation = p < 0.3 ? restArm + 0.9 * (p / 0.3) : restArm + 0.9 - 2.4 * Math.min(1, (p - 0.3) / 0.3);
        lean = p < 0.3 ? -0.08 : 0.08;
      }
      BA.rotation = restArm + 0.3;
      FL.rotation = 0.15;
      BL.rotation = -0.15;
      break;
    }
    case "hurt": {
      lean = -0.22;
      FA.rotation = restArm + 0.6;
      BA.rotation = restArm - 0.4;
      FL.rotation = 0.1;
      BL.rotation = -0.1;
      break;
    }
    case "roll": {
      const p = 1 - Math.max(0, model.rollTimer) / 14;
      lean = p * Math.PI * 2;
      view.body.y += -6 - Math.sin(p * Math.PI) * 8;
      FA.rotation = 1.2;
      BA.rotation = -1.2;
      FL.rotation = 1.4;
      BL.rotation = -1.0;
      break;
    }
    case "down": {
      const fall = model.z > 0 ? Math.min(1, model.downTimer / 10) : 1;
      lean = -FALL_ANGLE * fall;
      view.body.y += lyingDrop * fall;
      FA.rotation = 0.5;
      BA.rotation = -0.4;
      FL.rotation = 0.2;
      BL.rotation = -0.15;
      break;
    }
    case "rise": {
      const p = Math.min(1, model.riseTimer / 18);
      lean = -FALL_ANGLE * (1 - p);
      view.body.y += lyingDrop * (1 - p);
      FA.rotation = restArm;
      BA.rotation = restArm;
      FL.rotation = 0;
      BL.rotation = 0;
      break;
    }
    case "dead": {
      const fall = Math.min(model.deadTimer / 14, 1);
      lean = -FALL_ANGLE * fall;
      view.body.y += lyingDrop * fall;
      FA.rotation = 0.4;
      BA.rotation = -0.3;
      FL.rotation = 0.15;
      BL.rotation = -0.15;
      if (model.deadTimer > 45) {
        view.alpha = Math.max(0, 1 - (model.deadTimer - 45) / 35);
      }
      break;
    }
  }

  if (model.superSpin > 0) {
    const spinDur = SUPER.spin > 0 ? SUPER.spin : 20;
    lean = (1 - model.superSpin / spinDur) * Math.PI * 4;
    view.body.y -= 4;
    FA.rotation = -1.4;
    BA.rotation = 1.4;
  }

  view.body.rotation = lean * f;
  view.body.y += view.hipY * view.body.scale.y;
  placeLegacyWeapon(view, model);
}
