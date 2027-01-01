import type { SoftbodyNode, SoftbodyState } from '../types/game';

const EPSILON = 1e-6;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Creates a spring-mass perimeter softbody jelly core centered at (cx, cy).
 */
export function createSoftbody(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  nodeCount = 24
): SoftbodyState {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const safeRx = Math.max(10, safeFinite(rx, 70));
  const safeRy = Math.max(10, safeFinite(ry, 70));
  const count = clamp(Math.round(safeFinite(nodeCount, 24)), 8, 64);

  const nodes: SoftbodyNode[] = [];
  for (let i = 0; i < count; i++) {
    const theta = (i / count) * Math.PI * 2;
    const x = safeCx + Math.cos(theta) * safeRx;
    const y = safeCy + Math.sin(theta) * safeRy;
    nodes.push({
      restX: x,
      restY: y,
      x,
      y,
      vx: 0,
      vy: 0,
    });
  }

  return {
    cx: safeCx,
    cy: safeCy,
    radiusX: safeRx,
    radiusY: safeRy,
    nodes,
    squishEnergy: 0,
    kneadProgress: 0,
  };
}

/**
 * Indents nodes nearest the pointer while bulging perpendicular flanks outward
 * for a volume-preserving jelly squish feel.
 */
export function applyPressForce(
  body: SoftbodyState,
  px: number,
  py: number,
  pressure01: number,
  dt: number
): void {
  const nodes = body.nodes;
  if (nodes.length === 0) return;

  const p = clamp(safeFinite(pressure01, 0), 0, 1);
  const stepDt = clamp(safeFinite(dt, 0), 0, 0.05);
  if (p <= 0 || stepDt <= 0) return;

  const ptrX = safeFinite(px, body.cx);
  const ptrY = safeFinite(py, body.cy);
  const rx = Math.max(10, safeFinite(body.radiusX, 70));
  const ry = Math.max(10, safeFinite(body.radiusY, 70));
  const maxR = Math.max(rx, ry);

  const pressDx = ptrX - body.cx;
  const pressDy = ptrY - body.cy;
  const distFromCenter = Math.hypot(pressDx, pressDy);
  const isCenteredPress = distFromCenter <= maxR * 0.08;

  const ux = isCenteredPress ? 0 : pressDx / distFromCenter;
  const uy = isCenteredPress ? 1 : pressDy / distFromCenter;
  const tx = -uy;
  const ty = ux;

  // Indentation radius sized so perpendicular flanks bulge cleanly without being indented
  const indentRadius = maxR * 0.92;
  const indentAccel = maxR * 22 * p;
  const bulgeAccel = maxR * 13.5 * p;
  const maxVel = Math.max(700, maxR * 14);

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    // Outward unit normal at rest
    const rdx = n.restX - body.cx;
    const rdy = n.restY - body.cy;
    const rLen = Math.hypot(rdx, rdy);
    const nx = rLen > EPSILON ? rdx / rLen : 1;
    const ny = rLen > EPSILON ? rdy / rLen : 0;

    if (isCenteredPress) {
      // Pressing dead-center flattens top/bottom subtly and expands perimeter outward (pancake squish)
      const radialSpread = maxR * 9.5 * p * stepDt;
      n.vx = clamp(n.vx + nx * radialSpread, -maxVel, maxVel);
      n.vy = clamp(n.vy + ny * radialSpread, -maxVel, maxVel);
      continue;
    }

    const dPtr = Math.hypot(n.x - ptrX, n.y - ptrY);
    const alignPress = nx * ux + ny * uy;
    const perpAlign = Math.abs(nx * tx + ny * ty);

    let fx = 0;
    let fy = 0;

    // Local thumb indentation pushing nodes near contact inward toward the jelly core
    if (dPtr < indentRadius && alignPress > -0.15) {
      const falloff = 1 - dPtr / indentRadius;
      const weight = falloff * falloff;
      const inwardMag = indentAccel * weight;
      // Push strongly inward along -normal with subtle tangential flare around the thumb
      const awayX = dPtr > EPSILON ? (n.x - ptrX) / dPtr : 0;
      const awayY = dPtr > EPSILON ? (n.y - ptrY) / dPtr : 0;
      const radialComp = awayX * nx + awayY * ny;
      const tangFlareX = awayX - radialComp * nx;
      const tangFlareY = awayY - radialComp * ny;
      fx += (-nx + tangFlareX * 0.25) * inwardMag;
      fy += (-ny + tangFlareY * 0.25) * inwardMag;
    }

    // Volume-preserving perpendicular bulge: flanks swell outward as press side indents
    if (perpAlign > 0.25) {
      const bulgeWeight = perpAlign * perpAlign;
      fx += nx * bulgeAccel * bulgeWeight;
      fy += ny * bulgeAccel * bulgeWeight;
    }

    n.vx = clamp(n.vx + fx * stepDt, -maxVel, maxVel);
    n.vy = clamp(n.vy + fy * stepDt, -maxVel, maxVel);
  }

  body.squishEnergy = clamp(body.squishEnergy + p * stepDt * 2.4, 0, 1);
}

/**
 * Drags and swirls nearby jelly nodes with viscoelastic resistance.
 * Returns normalized kneadIntensity in [0, 1] for snow-crunch audio and crumb mixing.
 */
export function applyKneadDrag(
  body: SoftbodyState,
  px: number,
  py: number,
  dvx: number,
  dvy: number,
  radius: number
): number {
  const nodes = body.nodes;
  if (nodes.length === 0) return 0;

  const ptrX = safeFinite(px, body.cx);
  const ptrY = safeFinite(py, body.cy);
  const dx = safeFinite(dvx, 0);
  const dy = safeFinite(dvy, 0);
  const speed = Math.hypot(dx, dy);
  if (speed <= 1e-4) return 0;

  const r = Math.max(12, safeFinite(radius, 64));
  const rx = Math.max(10, safeFinite(body.radiusX, 70));
  const ry = Math.max(10, safeFinite(body.radiusY, 70));
  const maxR = Math.max(rx, ry);
  const maxVel = Math.max(750, maxR * 14);
  const maxDisp = maxR * 0.52;

  const dirX = dx / speed;
  const dirY = dy / speed;
  // Cap per-call impulse smoothly so both frame deltas (5..35px) and speeds (100..600px/s) feel great
  const impulseMag = Math.min(460, speed * 9.5);
  const complianceMag = Math.min(5.5, speed * 0.14);

  const ptrDistToCenter = Math.hypot((ptrX - body.cx) / rx, (ptrY - body.cy) / ry);
  const insideCore = ptrDistToCenter <= 1.25;

  let totalWeight = 0;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const relX = n.x - ptrX;
    const relY = n.y - ptrY;
    const d = Math.hypot(relX, relY);

    let w = 0;
    if (d < r) {
      w = Math.pow(1 - d / r, 1.45);
    } else if (insideCore) {
      // Soft viscoelastic coupling across the whole jelly when kneading right through its center
      const coreFalloff = clamp(1 - ptrDistToCenter / 1.35, 0, 1);
      w = coreFalloff * 0.24;
    }

    if (w <= 0) continue;
    totalWeight += w;

    // Add gentle tangential swirl component for authentic glossy dough/slime kneading
    const swirlSign = relX * dirY - relY * dirX >= 0 ? 1 : -1;
    const tangX = d > EPSILON ? (-relY / d) * swirlSign : 0;
    const tangY = d > EPSILON ? (relX / d) * swirlSign : 0;

    const pullX = dirX * 0.82 + tangX * 0.22;
    const pullY = dirY * 0.82 + tangY * 0.22;

    n.vx = clamp(n.vx + pullX * impulseMag * w, -maxVel, maxVel);
    n.vy = clamp(n.vy + pullY * impulseMag * w, -maxVel, maxVel);

    // Subtle immediate compliance so the jelly follows finger motion crisply without lag
    const nextX = n.x + dirX * complianceMag * w;
    const nextY = n.y + dirY * complianceMag * w;
    const dispX = nextX - n.restX;
    const dispY = nextY - n.restY;
    const dispLen = Math.hypot(dispX, dispY);
    if (dispLen > maxDisp && dispLen > EPSILON) {
      const s = maxDisp / dispLen;
      n.x = n.restX + dispX * s;
      n.y = n.restY + dispY * s;
    } else {
      n.x = nextX;
      n.y = nextY;
    }
  }

  if (totalWeight <= EPSILON) return 0;

  const coverage = clamp(totalWeight / 2.2, 0.15, 1);
  const speedNorm = clamp(speed / 26, 0, 1);
  const kneadIntensity = clamp(speedNorm * coverage, 0, 1);

  body.kneadProgress = clamp(
    body.kneadProgress + kneadIntensity * 0.032,
    0,
    1
  );
  body.squishEnergy = clamp(body.squishEnergy + kneadIntensity * 0.28, 0, 1);

  return kneadIntensity;
}

/**
 * Fires a lively jelly pop-out jiggle when an outer crispy shell bursts open.
 */
export function applyImpulsePop(body: SoftbodyState, strength: number): void {
  const nodes = body.nodes;
  if (nodes.length === 0) return;

  const s = Math.max(0, safeFinite(strength, 1));
  if (s <= 0) return;

  const maxR = Math.max(
    10,
    safeFinite(body.radiusX, 70),
    safeFinite(body.radiusY, 70)
  );
  const maxVel = Math.max(750, maxR * 14);
  const baseSpeed = Math.min(680, s * 240);
  const phase = Math.random() * Math.PI * 2;

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const rdx = n.restX - body.cx;
    const rdy = n.restY - body.cy;
    const rLen = Math.hypot(rdx, rdy);
    const theta = (i / nodes.length) * Math.PI * 2;
    const nx = rLen > EPSILON ? rdx / rLen : Math.cos(theta);
    const ny = rLen > EPSILON ? rdy / rLen : Math.sin(theta);

    // 3-lobe harmonic modulation gives an organic bouncy pudding wobble instead of rigid scaling
    const harmonic = 1 + 0.24 * Math.cos(3 * theta + phase);
    const v = baseSpeed * harmonic;

    n.vx = clamp(n.vx + nx * v, -maxVel, maxVel);
    n.vy = clamp(n.vy + ny * v, -maxVel, maxVel);
  }

  body.squishEnergy = clamp(body.squishEnergy + Math.min(1, s * 0.65), 0, 1);
}

/**
 * Integrates damped Hooke's law restoring springs + neighbor smoothing springs
 * with sub-stepping and hard safety clamps (NaN-free and immune to huge dt spikes).
 */
export function stepSoftbody(
  body: SoftbodyState,
  dt: number,
  bounciness: number,
  viscosity: number
): void {
  const nodes = body.nodes;
  const count = nodes.length;
  if (count === 0) return;

  const rx = Math.max(10, safeFinite(body.radiusX, 70));
  const ry = Math.max(10, safeFinite(body.radiusY, 70));
  const maxR = Math.max(rx, ry);
  const maxDisp = maxR * 0.55;
  const maxVel = Math.max(800, maxR * 14);

  // Sanitize any corrupted/NaN node state first
  for (let i = 0; i < count; i++) {
    const n = nodes[i];
    if (!Number.isFinite(n.restX)) n.restX = body.cx;
    if (!Number.isFinite(n.restY)) n.restY = body.cy;
    if (!Number.isFinite(n.x)) n.x = n.restX;
    if (!Number.isFinite(n.y)) n.y = n.restY;
    if (!Number.isFinite(n.vx)) n.vx = 0;
    if (!Number.isFinite(n.vy)) n.vy = 0;
  }

  if (!Number.isFinite(dt) || dt <= 0) return;

  const clampedDt = clamp(dt, 0, 0.05);
  const bounce = clamp(safeFinite(bounciness, 0.65), 0.05, 1.0);
  const visc = clamp(safeFinite(viscosity, 0.4), 0.05, 1.0);

  const kRest = 90 + bounce * 155;
  const kNeighbor = 48 + (1 - visc * 0.45) * 58;
  const dampingRate = clamp(3.4 + visc * 8.6 - bounce * 1.9, 2.0, 14.5);

  const substeps = clampedDt > 0.016 ? 3 : 2;
  const h = clampedDt / substeps;
  const damp = Math.exp(-dampingRate * h);

  // Scratch acceleration arrays to keep integration symmetric across neighbors
  const ax = new Float64Array(count);
  const ay = new Float64Array(count);

  for (let step = 0; step < substeps; step++) {
    // Compute mean radial scale for subtle area-preserving internal pressure
    let radialRatioSum = 0;
    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      const restDist = Math.hypot(n.restX - body.cx, n.restY - body.cy);
      const curDist = Math.hypot(n.x - body.cx, n.y - body.cy);
      if (restDist > EPSILON) {
        radialRatioSum += curDist / restDist;
      } else {
        radialRatioSum += 1;
      }
    }
    const avgRadialRatio = radialRatioSum / count;
    const pressureCorrection = clamp(1 - avgRadialRatio, -0.35, 0.35) * 42;

    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      const prev = nodes[(i - 1 + count) % count];
      const next = nodes[(i + 1) % count];

      // 1. Hooke's law restoring spring toward rest ellipse position
      let fx = (n.restX - n.x) * kRest;
      let fy = (n.restY - n.y) * kRest;

      // 2. Neighbor-smoothing springs preserving smooth jelly curvature
      const prevRestDx = prev.restX - n.restX;
      const prevRestDy = prev.restY - n.restY;
      const nextRestDx = next.restX - n.restX;
      const nextRestDy = next.restY - n.restY;

      fx += (prev.x - n.x - prevRestDx + (next.x - n.x - nextRestDx)) * kNeighbor;
      fy += (prev.y - n.y - prevRestDy + (next.y - n.y - nextRestDy)) * kNeighbor;

      // 3. Gentle internal jelly pressure restoring overall plump volume
      const rdx = n.restX - body.cx;
      const rdy = n.restY - body.cy;
      const rLen = Math.hypot(rdx, rdy);
      if (rLen > EPSILON) {
        fx += (rdx / rLen) * pressureCorrection * maxR * 0.4;
        fy += (rdy / rLen) * pressureCorrection * maxR * 0.4;
      }

      ax[i] = fx;
      ay[i] = fy;
    }

    // Semi-implicit Euler update with exponential damping & hard safety clamps
    for (let i = 0; i < count; i++) {
      const n = nodes[i];
      n.vx = clamp((n.vx + ax[i] * h) * damp, -maxVel, maxVel);
      n.vy = clamp((n.vy + ay[i] * h) * damp, -maxVel, maxVel);

      n.x += n.vx * h;
      n.y += n.vy * h;

      const dispX = n.x - n.restX;
      const dispY = n.y - n.restY;
      const dispLen = Math.hypot(dispX, dispY);
      if (dispLen > maxDisp && dispLen > EPSILON) {
        const scale = maxDisp / dispLen;
        n.x = n.restX + dispX * scale;
        n.y = n.restY + dispY * scale;
        // Dampen outward radial velocity upon hitting safety collar
        n.vx *= 0.5;
        n.vy *= 0.5;
      }
    }
  }

  // Update squishEnergy smoothly from live deformation & kinetic energy
  let energyAccum = 0;
  for (let i = 0; i < count; i++) {
    const n = nodes[i];
    const dispNorm = Math.hypot(n.x - n.restX, n.y - n.restY) / (maxR * 0.25);
    const velNorm = Math.hypot(n.vx, n.vy) / (maxR * 3.5);
    energyAccum += Math.min(1, dispNorm * 0.65 + velNorm * 0.55);
  }
  const instantEnergy = clamp(energyAccum / count, 0, 1);
  const decay = Math.exp(-3.6 * clampedDt);
  body.squishEnergy = clamp(
    Math.max(instantEnergy, body.squishEnergy * decay),
    0,
    1
  );
  if (!Number.isFinite(body.kneadProgress)) {
    body.kneadProgress = 0;
  }
}
