/**
 * Pure 2.5D solid prop obstacle collision, AI detour steering, and projectile cover.
 * Free of PixiJS / DOM imports so it runs directly in Node unit tests.
 */

// Ground footprints in logical texture units (multiplied by prop.scale):
//   left / right: bumper-to-bumper X offsets from prop.x
//   back / front: depth offsets behind / in front of prop.y (near-side tires touch prop.y)
export const PROP_COLLIDERS = {
  lada: { left: -50, right: 49, back: 12, front: 3 },
};

/** Derives world-space interactive Chapter 2 Shawarma/Mangal counter zones from level.buildings. */
export function getMangalZones(buildings) {
  if (!Array.isArray(buildings) || buildings.length === 0) return [];
  const out = [];
  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    if (!b?.visible || (b.texture % 10) !== 1) continue;
    const sx = b.scaleX ?? 1;
    out.push({
      id: `mangal_${i}`,
      left: b.x + 26 * sx,
      right: b.x + 114 * sx,
      grillX: b.x + 62 * sx,
      grillY: b.y - 44 * (b.scaleY ?? 1),
    });
  }
  return out;
}

/** Derives world-space interactive Kond curb fire hydrants from level.hydrants. */
export function getHydrantZones(hydrants) {
  if (!Array.isArray(hydrants) || hydrants.length === 0) return [];
  return hydrants.map((h, i) => ({
    id: h.id ?? `hydrant_${i + 1}`,
    x: h.x,
    y: h.y,
    burst: false,
    timer: 0,
    hitTick: 0,
    owner: null,
  }));
}

/** Derives world-space solid obstacle AABBs dynamically from level.props. */
export function getPropObstacles(props) {
  if (!Array.isArray(props) || props.length === 0) return [];
  const out = [];
  for (const p of props) {
    const col = PROP_COLLIDERS[p.type];
    if (!col) continue;
    const s = p.scale ?? 1;
    out.push({
      id: p.id,
      type: p.type,
      left: p.x + col.left * s,
      right: p.x + col.right * s,
      top: p.y - col.back * s,
      bottom: p.y + col.front * s,
    });
  }
  return out;
}

/**
 * Resolves a body's footprint (rx, ry) against one solid obstacle AABB.
 * Exits that would push the body outside walkable `bounds` are disqualified so curb-parked
 * cars never shove fighters above `floorTop` only to be clamped back inside the car.
 */
export function resolveObstacleCollision(body, rx, ry, obs, bounds = null) {
  const minX = obs.left - rx;
  const maxX = obs.right + rx;
  const minY = obs.top - ry;
  const maxY = obs.bottom + ry;

  if (body.x <= minX || body.x >= maxX || body.y <= minY || body.y >= maxY) {
    return null;
  }

  const candidates = [
    { axis: "x", dir: -1, pos: minX, pen: body.x - minX, valid: !bounds || minX >= bounds.left },
    { axis: "x", dir: 1, pos: maxX, pen: maxX - body.x, valid: !bounds || maxX <= bounds.right },
    { axis: "y", dir: -1, pos: minY, pen: body.y - minY, valid: !bounds || minY >= bounds.top },
    { axis: "y", dir: 1, pos: maxY, pen: maxY - body.y, valid: !bounds || maxY <= bounds.bottom },
  ];

  let best = null;
  for (const c of candidates) {
    if (!c.valid) continue;
    if (!best || c.pen < best.pen) best = c;
  }
  if (!best) {
    for (const c of candidates) {
      if (!best || c.pen < best.pen) best = c;
    }
  }

  if (best.axis === "x") body.x = best.pos;
  else body.y = best.pos;
  return { axis: best.axis, dir: best.dir };
}

/** Resolves a fighter or point against all solid obstacles and zeroes inward velocity/knockback. */
export function resolvePropCollisions(body, rx, ry, obstacles, bounds = null) {
  if (!obstacles?.length) return null;
  let lastHit = null;
  for (const obs of obstacles) {
    const hit = resolveObstacleCollision(body, rx, ry, obs, bounds);
    if (!hit) continue;
    lastHit = { ...hit, obs };
    if (hit.axis === "x") {
      if (hit.dir < 0) {
        if (body.vx > 0) body.vx = 0;
        if (body.kbX > 0) body.kbX = 0;
        if (body.thrownVx > 0) body.thrownVx = 0;
      } else {
        if (body.vx < 0) body.vx = 0;
        if (body.kbX < 0) body.kbX = 0;
        if (body.thrownVx < 0) body.thrownVx = 0;
      }
    } else if (hit.dir < 0) {
      if (body.vy > 0) body.vy = 0;
    } else if (body.vy < 0) {
      body.vy = 0;
    }
  }
  return lastHit;
}

/** Steers enemy AI smoothly around solid obstacles (bumper detour + clean side glide). */
export function steerAroundObstacles(x, y, tx, mx, my, rx, ry, obstacles, bounds) {
  if (!obstacles?.length) return { mx, my };
  for (const obs of obstacles) {
    const minX = obs.left - rx;
    const maxX = obs.right + rx;
    const minY = obs.top - ry;
    const maxY = obs.bottom + ry;

    // Already passing alongside the top or bottom edge of the car: glide horizontally without cutting into the doors
    if (x > minX - 4 && x < maxX + 4) {
      if (y >= maxY - 2 && y <= maxY + 6 && my < 0) return { mx, my: 0 };
      if (y <= minY + 2 && y >= minY - 6 && my > 0) return { mx, my: 0 };
    }

    if (!mx || y <= minY - 4 || y >= maxY + 4) continue;

    const blocksRight = mx > 0 && x <= minX + 4 && tx > minX && minX - x <= 48;
    const blocksLeft = mx < 0 && x >= maxX - 4 && tx < maxX && x - maxX <= 48;
    if (!blocksRight && !blocksLeft) continue;

    const aboveY = minY - 6;
    const belowY = maxY + 6;
    const canAbove = !bounds || aboveY >= bounds.top;
    const canBelow = !bounds || belowY <= bounds.bottom;

    let targetY = belowY;
    if (canAbove && canBelow) {
      targetY = Math.abs(y - aboveY) < Math.abs(y - belowY) ? aboveY : belowY;
    } else if (canAbove) {
      targetY = aboveY;
    }
    const detourY = Math.sign(targetY - y) || (canBelow ? 1 : -1);
    const againstBumper = (blocksRight && minX - x <= 10) || (blocksLeft && x - maxX <= 10);
    return { mx: againstBumper ? 0 : mx, my: detourY };
  }
  return { mx, my };
}

/** Swept horizontal segment check for bullets and thrown weapons against solid prop obstacles. */
export function findSweptPropHit(prevX, x, gy, pad, obstacles) {
  if (!obstacles?.length) return null;
  const segMin = Math.min(prevX, x) - pad;
  const segMax = Math.max(prevX, x) + pad;
  const movingRight = x >= prevX;
  let best = null;
  for (const obs of obstacles) {
    if (gy < obs.top || gy > obs.bottom) continue;
    if (segMax < obs.left || segMin > obs.right) continue;
    if (!best || (movingRight ? obs.left < best.left : obs.right > best.right)) {
      best = obs;
    }
  }
  return best;
}
