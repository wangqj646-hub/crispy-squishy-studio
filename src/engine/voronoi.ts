import type {
  CrackSegment,
  Point2D,
  ShardPolygon,
  ShellLayerSpec,
  ShellMaterial,
  ShellPlate,
} from '../types/game';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ~2.399963 rad
const EPSILON = 1e-6;

interface MaterialShatterProfile {
  speedMult: number;
  spinMult: number;
  tiltMult: number;
  upwardBias: number;
  superellipsePower: number;
}

const MATERIAL_PROFILES: Record<ShellMaterial, MaterialShatterProfile> = {
  ice: {
    speedMult: 1.24,
    spinMult: 1.35,
    tiltMult: 1.32,
    upwardBias: 120,
    superellipsePower: 2.35,
  },
  sugar: {
    speedMult: 1.18,
    spinMult: 1.28,
    tiltMult: 1.24,
    upwardBias: 115,
    superellipsePower: 2.0,
  },
  ceramic: {
    speedMult: 1.12,
    spinMult: 1.1,
    tiltMult: 1.08,
    upwardBias: 105,
    superellipsePower: 2.0,
  },
  chocolate: {
    speedMult: 1.0,
    spinMult: 0.96,
    tiltMult: 1.0,
    upwardBias: 95,
    superellipsePower: 2.25,
  },
  wax: {
    speedMult: 0.94,
    spinMult: 0.9,
    tiltMult: 0.95,
    upwardBias: 90,
    superellipsePower: 2.0,
  },
  pastry: {
    speedMult: 0.86,
    spinMult: 1.16,
    tiltMult: 1.2,
    upwardBias: 85,
    superellipsePower: 2.0,
  },
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

/**
 * Clamps a local-space point inside an ellipse centered at (0, 0).
 */
function clampPointToEllipse(
  p: Point2D,
  rx: number,
  ry: number,
  marginScale = 0.95
): Point2D {
  const ex = Math.max(1, rx * marginScale);
  const ey = Math.max(1, ry * marginScale);
  const x = safeFinite(p.x, 0);
  const y = safeFinite(p.y, 0);
  const norm = Math.hypot(x / ex, y / ey);
  if (norm <= 1) {
    return { x, y };
  }
  return { x: x / norm, y: y / norm };
}

/**
 * Computes distance from an interior point (x0, y0) along unit ray (dx, dy)
 * to the ellipse boundary (x/rx)^2 + (y/ry)^2 = 1.
 */
function rayDistanceToEllipse(
  x0: number,
  y0: number,
  dx: number,
  dy: number,
  rx: number,
  ry: number
): number {
  const a = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);
  if (a <= EPSILON) return 0;
  const b = (2 * x0 * dx) / (rx * rx) + (2 * y0 * dy) / (ry * ry);
  const c = (x0 * x0) / (rx * rx) + (y0 * y0) / (ry * ry) - 1;
  const disc = b * b - 4 * a * c;
  if (disc <= 0) return 0;
  const t = (-b + Math.sqrt(disc)) / (2 * a);
  return t > 0 ? t : 0;
}

/**
 * Clips segment p1 -> p2 against an ellipse centered at (0, 0) assuming p1 is inside.
 * Returns the clipped endpoint and whether it hit the boundary.
 */
function clipSegmentToEllipse(
  p1: Point2D,
  p2: Point2D,
  rx: number,
  ry: number
): { end: Point2D; clipped: boolean } {
  const norm2 = Math.hypot(p2.x / rx, p2.y / ry);
  if (norm2 <= 1) {
    return { end: p2, clipped: false };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const len = Math.hypot(dx, dy);
  if (len <= EPSILON) {
    return { end: clampPointToEllipse(p1, rx, ry, 1), clipped: true };
  }

  const t = rayDistanceToEllipse(p1.x, p1.y, dx / len, dy / len, rx, ry);
  const clampedT = clamp(t, 0, len);
  return {
    end: {
      x: p1.x + (dx / len) * clampedT,
      y: p1.y + (dy / len) * clampedT,
    },
    clipped: true,
  };
}

/**
 * Generates natural jagged hairline crack branches spreading outward from the pointer
 * contact point in local coordinates centered at (0, 0), clipped inside elliptical bounds.
 */
export function generateCrackBranch(
  origin: Point2D,
  boundsRadiusX: number,
  boundsRadiusY: number,
  existingCount: number,
  layerIndex: number
): CrackSegment[] {
  const rx = Math.max(8, safeFinite(boundsRadiusX, 80));
  const ry = Math.max(8, safeFinite(boundsRadiusY, 80));
  const boundRx = rx * 0.96;
  const boundRy = ry * 0.96;
  const safeExisting = Math.max(0, Math.floor(safeFinite(existingCount, 0)));
  const safeLayer = Math.max(0, Math.floor(safeFinite(layerIndex, 0)));

  const start = clampPointToEllipse(origin, rx, ry, 0.88);
  const minR = Math.min(rx, ry);
  const avgR = (rx + ry) * 0.5;

  // Choose primary direction via golden-angle spread so successive cracks fan out cleanly.
  // Pick the direction with healthy interior runway so cracks near a rim don't stub out immediately.
  const baseAngle =
    safeExisting * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.55;
  const candidates = [
    baseAngle,
    baseAngle + Math.PI,
    baseAngle + Math.PI * 0.5,
    baseAngle - Math.PI * 0.5,
  ];
  let bestAngle = baseAngle;
  let bestRunway = -1;
  for (const ang of candidates) {
    const runway = rayDistanceToEllipse(
      start.x,
      start.y,
      Math.cos(ang),
      Math.sin(ang),
      boundRx,
      boundRy
    );
    if (runway > bestRunway) {
      bestRunway = runway;
      bestAngle = ang;
    }
    if (runway >= minR * 0.45) {
      bestAngle = ang;
      bestRunway = runway;
      break;
    }
  }

  const segments: CrackSegment[] = [];
  const primarySteps = 4 + Math.floor(Math.random() * 3); // 4..6 jagged segments
  const targetLength = clamp(
    avgR * (0.48 + Math.random() * 0.42),
    minR * 0.25,
    Math.max(minR * 0.35, bestRunway * 0.96)
  );
  const baseStepLen = targetLength / primarySteps;
  const rootWidth = 1.9 + Math.min(safeExisting, 8) * 0.08 + Math.random() * 0.4;

  let cur: Point2D = { x: start.x, y: start.y };
  let curAngle = bestAngle;
  let zigSign = Math.random() < 0.5 ? 1 : -1;

  const forkJoints: Array<{ pos: Point2D; angle: number; width: number }> = [];

  for (let i = 0; i < primarySteps; i++) {
    const t = i / primarySteps;
    const stepLen = baseStepLen * (0.78 + Math.random() * 0.48);
    if (i > 0) {
      // Crisp crystalline zig-zag alternating slight deflections
      curAngle += zigSign * (0.14 + Math.random() * 0.32);
      zigSign = -zigSign;
    }

    const nextCandidate: Point2D = {
      x: cur.x + Math.cos(curAngle) * stepLen,
      y: cur.y + Math.sin(curAngle) * stepLen,
    };
    const { end, clipped } = clipSegmentToEllipse(
      cur,
      nextCandidate,
      boundRx,
      boundRy
    );

    if (Math.hypot(end.x - cur.x, end.y - cur.y) > 1.2) {
      const width = Math.max(0.55, rootWidth * (1 - t * 0.62));
      const alpha = clamp(0.95 - t * 0.26, 0.55, 1);
      segments.push({
        x1: cur.x,
        y1: cur.y,
        x2: end.x,
        y2: end.y,
        width,
        alpha,
        layerIndex: safeLayer,
      });

      if (i >= 1 && i <= primarySteps - 2 && !clipped) {
        forkJoints.push({ pos: end, angle: curAngle, width });
      }
    }

    cur = end;
    if (clipped) break;
  }

  // Add 1-2 delicate secondary hairline spurs branching off intermediate fracture joints
  const spurCount = Math.min(
    forkJoints.length,
    1 + (Math.random() < 0.6 ? 1 : 0)
  );
  for (let s = 0; s < spurCount; s++) {
    const joint = forkJoints[s];
    const side = s % 2 === 0 ? 1 : -1;
    let spurAngle = joint.angle + side * (0.45 + Math.random() * 0.55);
    let spurCur = { x: joint.pos.x, y: joint.pos.y };
    const spurSteps = 2 + (Math.random() < 0.45 ? 1 : 0);
    const spurStepLen = baseStepLen * (0.52 + Math.random() * 0.28);

    for (let k = 0; k < spurSteps; k++) {
      if (k > 0) {
        spurAngle += (Math.random() - 0.5) * 0.45;
      }
      const nextSpur: Point2D = {
        x: spurCur.x + Math.cos(spurAngle) * spurStepLen,
        y: spurCur.y + Math.sin(spurAngle) * spurStepLen,
      };
      const { end, clipped } = clipSegmentToEllipse(
        spurCur,
        nextSpur,
        boundRx,
        boundRy
      );
      if (Math.hypot(end.x - spurCur.x, end.y - spurCur.y) > 1.0) {
        segments.push({
          x1: spurCur.x,
          y1: spurCur.y,
          x2: end.x,
          y2: end.y,
          width: Math.max(0.5, joint.width * (0.68 - k * 0.16)),
          alpha: clamp(0.8 - k * 0.14, 0.45, 0.9),
          layerIndex: safeLayer,
        });
      }
      spurCur = end;
      if (clipped) break;
    }
  }

  // Fallback safeguard: always return at least 1 valid hairline segment
  if (segments.length === 0) {
    const fallbackEnd = clampPointToEllipse(
      {
        x: start.x + Math.cos(bestAngle) * minR * 0.3,
        y: start.y + Math.sin(bestAngle) * minR * 0.3,
      },
      boundRx,
      boundRy,
      1
    );
    segments.push({
      x1: start.x,
      y1: start.y,
      x2: fallbackEnd.x,
      y2: fallbackEnd.y,
      width: 1.6,
      alpha: 0.9,
      layerIndex: safeLayer,
    });
  }

  return segments;
}

/**
 * Generates a strictly convex superellipse shell contour centered at (0, 0).
 */
function buildShellContour(
  rx: number,
  ry: number,
  power: number,
  vertexCount = 28
): Point2D[] {
  const pts: Point2D[] = [];
  const exp = 2 / Math.max(2, power);
  for (let i = 0; i < vertexCount; i++) {
    const theta = (i / vertexCount) * Math.PI * 2;
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    pts.push({
      x: rx * Math.sign(c) * Math.pow(Math.abs(c), exp),
      y: ry * Math.sign(s) * Math.pow(Math.abs(s), exp),
    });
  }
  return pts;
}

/**
 * Sutherland-Hodgman half-plane clipping for a convex polygon.
 * Keeps points where (p.x - mx) * nx + (p.y - my) * ny <= 0.
 */
function clipPolygonByHalfPlane(
  polygon: Point2D[],
  mx: number,
  my: number,
  nx: number,
  ny: number
): Point2D[] {
  if (polygon.length === 0) return [];
  const out: Point2D[] = [];
  const len = polygon.length;

  let prev = polygon[len - 1];
  let prevDist = (prev.x - mx) * nx + (prev.y - my) * ny;

  for (let i = 0; i < len; i++) {
    const curr = polygon[i];
    const currDist = (curr.x - mx) * nx + (curr.y - my) * ny;

    const prevInside = prevDist <= EPSILON;
    const currInside = currDist <= EPSILON;

    if (currInside) {
      if (!prevInside) {
        const denom = prevDist - currDist;
        const t = Math.abs(denom) > EPSILON ? prevDist / denom : 0.5;
        out.push({
          x: prev.x + (curr.x - prev.x) * t,
          y: prev.y + (curr.y - prev.y) * t,
        });
      }
      out.push(curr);
    } else if (prevInside) {
      const denom = prevDist - currDist;
      const t = Math.abs(denom) > EPSILON ? prevDist / denom : 0.5;
      out.push({
        x: prev.x + (curr.x - prev.x) * t,
        y: prev.y + (curr.y - prev.y) * t,
      });
    }

    prev = curr;
    prevDist = currDist;
  }

  return out;
}

/**
 * Cleans near-duplicate or collinear micro-edges so every shard has crisp angular corners.
 */
function simplifyShardVertices(points: Point2D[], minEdgeLen = 1.1): Point2D[] {
  if (points.length <= 3) return points;
  const deduped: Point2D[] = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = deduped[deduped.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) >= minEdgeLen) {
      deduped.push(p);
    }
  }
  if (
    deduped.length > 3 &&
    Math.hypot(
      deduped[0].x - deduped[deduped.length - 1].x,
      deduped[0].y - deduped[deduped.length - 1].y
    ) < minEdgeLen
  ) {
    deduped.pop();
  }
  return deduped.length >= 3 ? deduped : points;
}

/**
 * Computes exact polygon area & centroid using the shoelace formula.
 */
function computePolygonCentroid(points: Point2D[]): {
  x: number;
  y: number;
  area: number;
} {
  let doubleArea = 0;
  let cx = 0;
  let cy = 0;
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[i];
    const p1 = points[(i + 1) % n];
    const cross = p0.x * p1.y - p1.x * p0.y;
    doubleArea += cross;
    cx += (p0.x + p1.x) * cross;
    cy += (p0.y + p1.y) * cross;
  }

  if (Math.abs(doubleArea) <= EPSILON) {
    let sx = 0;
    let sy = 0;
    for (const p of points) {
      sx += p.x;
      sy += p.y;
    }
    return {
      x: n > 0 ? sx / n : 0,
      y: n > 0 ? sy / n : 0,
      area: 0,
    };
  }

  const inv = 1 / (3 * doubleArea);
  return {
    x: cx * inv,
    y: cy * inv,
    area: Math.abs(doubleArea) * 0.5,
  };
}

/**
 * Generates radial Voronoi seed sites concentrated around the thumb impact point
 * and fanning out in irregular concentric rings across the elliptical shell.
 */
function generateRadialVoronoiSeeds(
  impactX: number,
  impactY: number,
  rx: number,
  ry: number,
  count: number
): Point2D[] {
  const seeds: Point2D[] = [];
  const minR = Math.min(rx, ry);

  // Determine concentric ring partition
  const ringSpecs: Array<{
    n: number;
    rMin: number;
    rMax: number;
    impactWeight: number;
  }> = [];

  if (count <= 8) {
    ringSpecs.push({ n: count, rMin: 0.32, rMax: 0.72, impactWeight: 0.5 });
  } else if (count <= 14) {
    const inner = Math.max(3, Math.round(count * 0.35));
    const outer = count - inner;
    ringSpecs.push(
      { n: inner, rMin: 0.16, rMax: 0.34, impactWeight: 0.85 },
      { n: outer, rMin: 0.55, rMax: 0.82, impactWeight: 0.25 }
    );
  } else {
    const inner = Math.max(4, Math.round(count * 0.26));
    const mid = Math.max(5, Math.round(count * 0.36));
    const outer = Math.max(4, count - inner - mid);
    ringSpecs.push(
      { n: inner, rMin: 0.14, rMax: 0.28, impactWeight: 0.9 },
      { n: mid, rMin: 0.42, rMax: 0.62, impactWeight: 0.45 },
      { n: outer, rMin: 0.72, rMax: 0.88, impactWeight: 0.12 }
    );
  }

  for (let rIdx = 0; rIdx < ringSpecs.length; rIdx++) {
    const spec = ringSpecs[rIdx];
    const phase = Math.random() * Math.PI * 2 + rIdx * 0.67;
    const sector = (Math.PI * 2) / spec.n;
    const centerX = impactX * spec.impactWeight;
    const centerY = impactY * spec.impactWeight;

    for (let i = 0; i < spec.n; i++) {
      const angle = phase + i * sector + (Math.random() - 0.5) * sector * 0.52;
      const frac = spec.rMin + Math.random() * (spec.rMax - spec.rMin);
      const raw: Point2D = {
        x: centerX + Math.cos(angle) * rx * frac,
        y: centerY + Math.sin(angle) * ry * frac,
      };
      seeds.push(clampPointToEllipse(raw, rx, ry, 0.91));
    }
  }

  // Light pairwise repulsion pass so no two Voronoi sites collide or create razor slivers
  const minSep = Math.max(4, (minR * 1.45) / Math.sqrt(count));
  for (let iter = 0; iter < 3; iter++) {
    for (let i = 0; i < seeds.length; i++) {
      for (let j = i + 1; j < seeds.length; j++) {
        const dx = seeds[j].x - seeds[i].x;
        const dy = seeds[j].y - seeds[i].y;
        const dist = Math.hypot(dx, dy);
        if (dist < minSep) {
          const ux = dist > EPSILON ? dx / dist : Math.cos(i * GOLDEN_ANGLE);
          const uy = dist > EPSILON ? dy / dist : Math.sin(i * GOLDEN_ANGLE);
          const push = (minSep - dist) * 0.52;
          seeds[i] = clampPointToEllipse(
            { x: seeds[i].x - ux * push, y: seeds[i].y - uy * push },
            rx,
            ry,
            0.91
          );
          seeds[j] = clampPointToEllipse(
            { x: seeds[j].x + ux * push, y: seeds[j].y + uy * push },
            rx,
            ry,
            0.91
          );
        }
      }
    }
  }

  return seeds;
}

/**
 * Divides the squishy shell silhouette into crisp irregular angular polygons radiating
 * around the impact point using bounded radial Voronoi tessellation clipped cleanly
 * to an elliptical/superellipse contour.
 */
export function generateShatterShards(
  impact: Point2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  count?: number,
  startId = 1
): ShardPolygon[] {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const safeRx = Math.max(12, safeFinite(rx, 80));
  const safeRy = Math.max(12, safeFinite(ry, 80));
  const targetCount =
    count === undefined
      ? 20
      : clamp(Math.round(safeFinite(count, 20)), 4, 48);
  const baseId = Math.floor(safeFinite(startId, 1));

  const profile = MATERIAL_PROFILES[layer.material] ?? MATERIAL_PROFILES.wax;

  // Map impact point into local coordinates relative to (cx, cy), clamped inside the shell
  const localImpact = clampPointToEllipse(
    {
      x: safeFinite(impact.x, safeCx) - safeCx,
      y: safeFinite(impact.y, safeCy) - safeCy,
    },
    safeRx,
    safeRy,
    0.65
  );

  const contour = buildShellContour(
    safeRx,
    safeRy,
    profile.superellipsePower,
    28
  );
  const seeds = generateRadialVoronoiSeeds(
    localImpact.x,
    localImpact.y,
    safeRx,
    safeRy,
    targetCount
  );

  const shards: ShardPolygon[] = [];
  const maxR = Math.max(safeRx, safeRy);

  for (let i = 0; i < seeds.length; i++) {
    const si = seeds[i];
    let cell = contour;

    for (let j = 0; j < seeds.length; j++) {
      if (i === j) continue;
      const sj = seeds[j];
      const mx = (si.x + sj.x) * 0.5;
      const my = (si.y + sj.y) * 0.5;
      const nx = sj.x - si.x;
      const ny = sj.y - si.y;
      if (nx * nx + ny * ny <= EPSILON) continue;
      cell = clipPolygonByHalfPlane(cell, mx, my, nx, ny);
      if (cell.length < 3) break;
    }

    if (cell.length < 3) continue;

    const minEdgeLen = Math.min(1.0, Math.min(safeRx, safeRy) * 0.04);
    const cleanCell = simplifyShardVertices(cell, minEdgeLen);
    if (cleanCell.length < 3) continue;

    const centroid = computePolygonCentroid(cleanCell);

    // Center polygon around (0, 0) with a subtle 3.5% fracture gap inset so edges pop immediately
    const localPoints: Point2D[] = cleanCell.map((p) => ({
      x: (p.x - centroid.x) * 0.965,
      y: (p.y - centroid.y) * 0.965,
    }));

    // Outward explosion vector: biased strongly away from thumb impact + radial shell center
    const fromImpactX = centroid.x - localImpact.x;
    const fromImpactY = centroid.y - localImpact.y;
    const fromImpactDist = Math.hypot(fromImpactX, fromImpactY);

    const fromCenterDist = Math.hypot(centroid.x, centroid.y);
    const fallbackAngle = (i / seeds.length) * Math.PI * 2;

    const impUx =
      fromImpactDist > EPSILON
        ? fromImpactX / fromImpactDist
        : Math.cos(fallbackAngle);
    const impUy =
      fromImpactDist > EPSILON
        ? fromImpactY / fromImpactDist
        : Math.sin(fallbackAngle);

    const cenUx =
      fromCenterDist > EPSILON
        ? centroid.x / fromCenterDist
        : Math.cos(fallbackAngle);
    const cenUy =
      fromCenterDist > EPSILON
        ? centroid.y / fromCenterDist
        : Math.sin(fallbackAngle);

    let dirX = impUx * 0.72 + cenUx * 0.28;
    let dirY = impUy * 0.72 + cenUy * 0.28;
    const dirLen = Math.hypot(dirX, dirY);
    if (dirLen > EPSILON) {
      dirX /= dirLen;
      dirY /= dirLen;
    } else {
      dirX = Math.cos(fallbackAngle);
      dirY = Math.sin(fallbackAngle);
    }

    // Add slight natural tangential flutter so shards fan organically
    const jitterAngle = (Math.random() - 0.5) * 0.26;
    const cosJ = Math.cos(jitterAngle);
    const sinJ = Math.sin(jitterAngle);
    const finalDirX = dirX * cosJ - dirY * sinJ;
    const finalDirY = dirX * sinJ + dirY * cosJ;

    const distNorm = clamp(fromImpactDist / (maxR * 1.4), 0, 1);
    const radialSpeed =
      (185 + distNorm * 235 + Math.random() * 145) * profile.speedMult;

    const vx = finalDirX * radialSpeed;
    const vy =
      finalDirY * radialSpeed -
      (profile.upwardBias * (0.6 + Math.random() * 0.75));

    const spinSign = Math.random() < 0.5 ? -1 : 1;
    const vAngle = spinSign * (2.4 + Math.random() * 6.2) * profile.spinMult;

    const tiltSign = Math.random() < 0.5 ? -1 : 1;
    const tilt = (Math.random() - 0.5) * 0.45;
    const vTilt = tiltSign * (3.0 + Math.random() * 6.0) * profile.tiltMult;

    shards.push({
      id: baseId + shards.length,
      points: localPoints,
      x: safeCx + centroid.x,
      y: safeCy + centroid.y,
      vx,
      vy,
      angle: 0,
      vAngle,
      tilt,
      vTilt,
      color: layer.color,
      highlightColor: layer.highlightColor,
      rimColor: layer.rimColor,
      material: layer.material,
      scale: 1,
      settled: false,
      alpha: 1,
    });
  }

  return shards;
}

/**
 * Clips a segment p1 -> p2 against rectangle [0, width] x [0, height], assuming p1 is inside.
 */
function clipSegmentToRect(
  p1: Point2D,
  p2: Point2D,
  width: number,
  height: number
): { end: Point2D; clipped: boolean } {
  if (p2.x >= 0 && p2.x <= width && p2.y >= 0 && p2.y <= height) {
    return { end: p2, clipped: false };
  }

  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  let tMin = 1;

  if (dx < -EPSILON) {
    tMin = Math.min(tMin, (0 - p1.x) / dx);
  } else if (dx > EPSILON) {
    tMin = Math.min(tMin, (width - p1.x) / dx);
  }

  if (dy < -EPSILON) {
    tMin = Math.min(tMin, (0 - p1.y) / dy);
  } else if (dy > EPSILON) {
    tMin = Math.min(tMin, (height - p1.y) / dy);
  }

  const t = clamp(tMin, 0, 1);
  return {
    end: {
      x: clamp(p1.x + dx * t, 0, width),
      y: clamp(p1.y + dy * t, 0, height),
    },
    clipped: true,
  };
}

/**
 * Samples a point along a polyline at a target arc-length distance from its origin.
 */
function samplePolylineAtDistance(
  pts: Point2D[],
  targetDist: number
): Point2D | null {
  if (pts.length < 2) return null;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const segLen = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    if (acc + segLen >= targetDist && segLen > EPSILON) {
      const f = (targetDist - acc) / segLen;
      return {
        x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f,
        y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f,
      };
    }
    acc += segLen;
  }
  return null;
}

/**
 * Generates dramatic tempered-glass spiderweb cracks across the viewport for
 * the retro candy brick (`fake_screen_crack`) twist.
 */
export function generateFakeScreenCracks(
  originX: number,
  originY: number,
  width: number,
  height: number
): CrackSegment[] {
  const w = Math.max(64, safeFinite(width, 800));
  const h = Math.max(64, safeFinite(height, 600));
  const ox = clamp(safeFinite(originX, w * 0.5), 0, w);
  const oy = clamp(safeFinite(originY, h * 0.5), 0, h);
  const diag = Math.hypot(w, h);

  const segments: CrackSegment[] = [];
  const rayCount = 12;
  const basePhase = Math.random() * Math.PI * 2;
  const rays: Point2D[][] = [];

  // 1. Primary jagged radial fracture rays shooting to screen borders
  for (let r = 0; r < rayCount; r++) {
    let angle =
      basePhase +
      (r / rayCount) * Math.PI * 2 +
      (Math.random() - 0.5) * 0.24;
    const pts: Point2D[] = [{ x: ox, y: oy }];
    let cur: Point2D = { x: ox, y: oy };
    let traveled = 0;
    const maxRayLen = diag * (0.65 + Math.random() * 0.45);
    let stepIdx = 0;

    while (traveled < maxRayLen && stepIdx < 14) {
      const stepLen =
        diag * (0.042 + stepIdx * 0.012) * (0.8 + Math.random() * 0.42);
      if (stepIdx > 0) {
        angle += (Math.random() - 0.5) * 0.22;
      }
      const nextRaw: Point2D = {
        x: cur.x + Math.cos(angle) * stepLen,
        y: cur.y + Math.sin(angle) * stepLen,
      };
      const { end, clipped } = clipSegmentToRect(cur, nextRaw, w, h);
      const segLen = Math.hypot(end.x - cur.x, end.y - cur.y);
      if (segLen > 1.0) {
        const progress = clamp(traveled / (diag * 0.65), 0, 1);
        segments.push({
          x1: cur.x,
          y1: cur.y,
          x2: end.x,
          y2: end.y,
          width: Math.max(0.75, 2.9 - progress * 2.0),
          alpha: clamp(0.98 - progress * 0.34, 0.55, 1),
          layerIndex: 0,
        });
        pts.push(end);
        traveled += segLen;

        // Add dramatic short splinter forks in the inner-to-mid impact zone
        if (stepIdx >= 1 && stepIdx <= 4 && Math.random() < 0.55 && !clipped) {
          const forkSide = Math.random() < 0.5 ? 1 : -1;
          const forkAngle = angle + forkSide * (0.35 + Math.random() * 0.45);
          const forkLen = stepLen * (0.55 + Math.random() * 0.55);
          const forkRaw: Point2D = {
            x: end.x + Math.cos(forkAngle) * forkLen,
            y: end.y + Math.sin(forkAngle) * forkLen,
          };
          const forkClipped = clipSegmentToRect(end, forkRaw, w, h);
          if (
            Math.hypot(forkClipped.end.x - end.x, forkClipped.end.y - end.y) >
            1.5
          ) {
            segments.push({
              x1: end.x,
              y1: end.y,
              x2: forkClipped.end.x,
              y2: forkClipped.end.y,
              width: Math.max(0.6, 1.5 - progress * 0.7),
              alpha: clamp(0.84 - progress * 0.2, 0.5, 0.92),
              layerIndex: 0,
            });
          }
        }
      }

      cur = end;
      stepIdx++;
      if (clipped) break;
    }

    rays.push(pts);
  }

  // 2. Irregular concentric spiderweb rings linking neighboring radial spokes
  const ringRadii = [0.055, 0.115, 0.2, 0.31, 0.44].map((f) => f * diag);
  for (let ringIdx = 0; ringIdx < ringRadii.length; ringIdx++) {
    const baseR = ringRadii[ringIdx];
    const skipProb = ringIdx < 2 ? 0.08 : 0.26;
    const ringWidth = Math.max(0.65, 1.75 - ringIdx * 0.24);
    const ringAlpha = clamp(0.9 - ringIdx * 0.08, 0.55, 0.92);

    for (let r = 0; r < rays.length; r++) {
      if (Math.random() < skipProb) continue;
      const rNext = (r + 1) % rays.length;
      const d1 = baseR * (0.88 + Math.random() * 0.24);
      const d2 = baseR * (0.88 + Math.random() * 0.24);
      const p1 = samplePolylineAtDistance(rays[r], d1);
      const p2 = samplePolylineAtDistance(rays[rNext], d2);
      if (!p1 || !p2) continue;

      // Slight organic midpoint kink so spiderweb rings feel shattered rather than circular
      const midX =
        clamp((p1.x + p2.x) * 0.5 + (Math.random() - 0.5) * baseR * 0.08, 0, w);
      const midY =
        clamp((p1.y + p2.y) * 0.5 + (Math.random() - 0.5) * baseR * 0.08, 0, h);

      segments.push(
        {
          x1: p1.x,
          y1: p1.y,
          x2: midX,
          y2: midY,
          width: ringWidth,
          alpha: ringAlpha,
          layerIndex: 0,
        },
        {
          x1: midX,
          y1: midY,
          x2: p2.x,
          y2: p2.y,
          width: ringWidth,
          alpha: ringAlpha,
          layerIndex: 0,
        }
      );
    }
  }

  return segments;
}

// ============================================================================
// Progressive Voronoi Shell Plate Peeling & Mosaic Fracture System
// ============================================================================

function pointInPolygon(px: number, py: number, poly: Point2D[]): boolean {
  let inside = false;
  const n = poly.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi + EPSILON) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function computePlateRadius(points: Point2D[], centroid: Point2D): number {
  let maxDist = 0;
  for (let i = 0; i < points.length; i++) {
    const d = Math.hypot(points[i].x - centroid.x, points[i].y - centroid.y);
    if (d > maxDist) maxDist = d;
  }
  return maxDist;
}

/**
 * Pre-tessellates a squishy's active shell layer into irregular organic Voronoi plates
 * covering 100% of the silhouette bounding box so pinching any region immediately cracks
 * and detaches real chunks right under the player's finger.
 */
export function generateShellPlates(
  rx: number,
  ry: number,
  material: ShellMaterial,
  count = 18
): ShellPlate[] {
  const safeRx = Math.max(16, safeFinite(rx, 96));
  const safeRy = Math.max(16, safeFinite(ry, 96));
  const targetCount = clamp(Math.round(safeFinite(count, 18)), 8, 36);
  const padRx = safeRx * 1.08;
  const padRy = safeRy * 1.08;

  // Rounded-box superellipse covers round fruits, square puddings, tall phones & scalloped tarts cleanly
  const contour = buildShellContour(padRx, padRy, 5.2, 32);

  // Distribute seeds in organic golden-spiral + jitter pattern with pairwise repulsion
  const seeds: Point2D[] = [];
  const phase = Math.random() * Math.PI * 2;
  for (let i = 0; i < targetCount; i++) {
    const frac = Math.sqrt((i + 0.55) / targetCount);
    const angle = phase + i * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.42;
    const raw: Point2D = {
      x: Math.cos(angle) * padRx * frac * 0.94,
      y: Math.sin(angle) * padRy * frac * 0.94,
    };
    seeds.push({
      x: clamp(raw.x, -padRx * 0.9, padRx * 0.9),
      y: clamp(raw.y, -padRy * 0.9, padRy * 0.9),
    });
  }

  const minSep = Math.max(8, (Math.min(padRx, padRy) * 1.65) / Math.sqrt(targetCount));
  for (let iter = 0; iter < 4; iter++) {
    for (let i = 0; i < seeds.length; i++) {
      for (let j = i + 1; j < seeds.length; j++) {
        const dx = seeds[j].x - seeds[i].x;
        const dy = seeds[j].y - seeds[i].y;
        const dist = Math.hypot(dx, dy);
        if (dist < minSep) {
          const ux = dist > EPSILON ? dx / dist : Math.cos(i * GOLDEN_ANGLE);
          const uy = dist > EPSILON ? dy / dist : Math.sin(i * GOLDEN_ANGLE);
          const push = (minSep - dist) * 0.5;
          seeds[i] = {
            x: clamp(seeds[i].x - ux * push, -padRx * 0.9, padRx * 0.9),
            y: clamp(seeds[i].y - uy * push, -padRy * 0.9, padRy * 0.9),
          };
          seeds[j] = {
            x: clamp(seeds[j].x + ux * push, -padRx * 0.9, padRx * 0.9),
            y: clamp(seeds[j].y + uy * push, -padRy * 0.9, padRy * 0.9),
          };
        }
      }
    }
  }

  const plates: ShellPlate[] = [];
  let nextId = 1;
  // Slightly tighter cells for flaky pastry/ice, chunkier plates for glossy wax/ceramic
  const minArea = material === 'pastry' ? 18 : 24;

  for (let i = 0; i < seeds.length; i++) {
    const si = seeds[i];
    let cell = contour;
    for (let j = 0; j < seeds.length; j++) {
      if (i === j) continue;
      const sj = seeds[j];
      const dx = sj.x - si.x;
      const dy = sj.y - si.y;
      const d = Math.hypot(dx, dy);
      if (d <= EPSILON) continue;
      cell = clipPolygonByHalfPlane(
        cell,
        (si.x + sj.x) * 0.5,
        (si.y + sj.y) * 0.5,
        dx / d,
        dy / d
      );
      if (cell.length < 3) break;
    }

    if (cell.length < 3) continue;
    const cleaned = simplifyShardVertices(cell, 1.4);
    if (cleaned.length < 3) continue;

    const { x: cx, y: cy, area } = computePolygonCentroid(cleaned);
    if (!Number.isFinite(area) || area < minArea) continue;

    const centroid = { x: cx, y: cy };
    plates.push({
      id: nextId++,
      points: cleaned,
      centroid,
      area,
      radius: computePlateRadius(cleaned, centroid),
      cracked: false,
      broken: false,
      shiftX: 0,
      shiftY: 0,
      shiftAngle: 0,
      subLevel: 0,
    });
  }

  return plates;
}

/**
 * Finds the unbroken shell plate directly under `(localX, localY)` plus its closest
 * unbroken neighbors within `radius`, ordered by distance to the finger touch point.
 */
export function findPlatesNearPoint(
  plates: ShellPlate[],
  localX: number,
  localY: number,
  radius: number,
  maxCount = 3
): ShellPlate[] {
  const safeX = safeFinite(localX, 0);
  const safeY = safeFinite(localY, 0);
  const safeRadius = Math.max(12, safeFinite(radius, 52));
  const limit = Math.max(1, Math.floor(maxCount));

  const candidates: Array<{ plate: ShellPlate; dist: number; directHit: boolean }> = [];
  for (let i = 0; i < plates.length; i++) {
    const p = plates[i];
    if (p.broken) continue;
    const cx = p.centroid.x + p.shiftX;
    const cy = p.centroid.y + p.shiftY;
    const dist = Math.hypot(cx - safeX, cy - safeY);
    const directHit = pointInPolygon(safeX - p.shiftX, safeY - p.shiftY, p.points);
    if (directHit || dist <= safeRadius + p.radius * 0.45) {
      candidates.push({ plate: p, dist: directHit ? -1000 + dist : dist, directHit });
    }
  }

  // Fallback: if pointer hit slightly inside an already-broken hole, grab the closest unbroken rim plate!
  if (candidates.length === 0) {
    let best: ShellPlate | null = null;
    let bestDist = Infinity;
    for (let i = 0; i < plates.length; i++) {
      const p = plates[i];
      if (p.broken) continue;
      const d = Math.hypot(p.centroid.x + p.shiftX - safeX, p.centroid.y + p.shiftY - safeY);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best && bestDist <= safeRadius * 2.2 ? [best] : [];
  }

  candidates.sort((a, b) => a.dist - b.dist);
  return candidates.slice(0, limit).map((c) => c.plate);
}

/**
 * Subdivides a cracked shell plate cleanly into 2 smaller irregular convex fragments
 * for authentic secondary crumbling ("越捏越碎") while squeezing or kneading.
 */
export function subdividePlate(plate: ShellPlate, nextIdStart: number): ShellPlate[] {
  if (plate.points.length < 3 || plate.area < 140 || (plate.subLevel ?? 0) >= 1) {
    return [plate];
  }

  const angle = Math.random() * Math.PI;
  const nx = Math.cos(angle);
  const ny = Math.sin(angle);
  const jitter = (Math.random() - 0.5) * plate.radius * 0.18;
  const mx = plate.centroid.x + nx * jitter;
  const my = plate.centroid.y + ny * jitter;

  const halfA = simplifyShardVertices(
    clipPolygonByHalfPlane(plate.points, mx, my, nx, ny),
    1.2
  );
  const halfB = simplifyShardVertices(
    clipPolygonByHalfPlane(plate.points, mx, my, -nx, -ny),
    1.2
  );

  const out: ShellPlate[] = [];
  let id = nextIdStart;
  for (const poly of [halfA, halfB]) {
    if (poly.length < 3) continue;
    const { x: cx, y: cy, area } = computePolygonCentroid(poly);
    if (!Number.isFinite(area) || area < 30) continue;
    const centroid = { x: cx, y: cy };
    const pushDirX = cx - mx;
    const pushDirY = cy - my;
    const pushLen = Math.hypot(pushDirX, pushDirY) || 1;
    out.push({
      id: id++,
      points: poly,
      centroid,
      area,
      radius: computePlateRadius(poly, centroid),
      cracked: true,
      broken: false,
      shiftX: plate.shiftX + (pushDirX / pushLen) * 3.5,
      shiftY: plate.shiftY + (pushDirY / pushLen) * 3.5,
      shiftAngle: plate.shiftAngle + (Math.random() - 0.5) * 0.14,
      subLevel: (plate.subLevel ?? 0) + 1,
    });
  }

  return out.length >= 2 ? out : [plate];
}

/**
 * Detaches a single Voronoi ShellPlate from the squishy and launches it as a 2.5D
 * tumbling ShardPolygon carrying the exact matching crust geometry & sprite UV origin.
 */
export function detachPlateAsShard(
  plate: ShellPlate,
  impactWorld: Point2D,
  cx: number,
  cy: number,
  scaleX: number,
  scaleY: number,
  layer: ShellLayerSpec,
  shardId: number,
  spriteUrl?: string,
  rx?: number,
  ry?: number,
  boost = 1
): ShardPolygon {
  const profile = MATERIAL_PROFILES[layer.material] ?? MATERIAL_PROFILES.wax;
  const safeScaleX = Math.max(0.5, safeFinite(scaleX, 1));
  const safeScaleY = Math.max(0.5, safeFinite(scaleY, 1));

  const worldX = cx + (plate.centroid.x + plate.shiftX) * safeScaleX;
  const worldY = cy + (plate.centroid.y + plate.shiftY) * safeScaleY;

  // Convert polygon vertices to shard-centroid-local coordinates
  const localPoints: Point2D[] = plate.points.map((pt) => ({
    x: (pt.x - plate.centroid.x) * safeScaleX,
    y: (pt.y - plate.centroid.y) * safeScaleY,
  }));

  // Outward radial velocity away from impact & squishy center
  const dx = worldX - impactWorld.x + (worldX - cx) * 0.45;
  const dy = worldY - impactWorld.y + (worldY - cy) * 0.45;
  const dist = Math.hypot(dx, dy);
  const angle = dist > 2 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
  const speed = (180 + Math.random() * 210) * profile.speedMult * clamp(boost, 0.55, 1.8);

  return {
    id: shardId,
    points: localPoints,
    x: worldX,
    y: worldY,
    vx: Math.cos(angle) * speed + (Math.random() - 0.5) * 65,
    vy: Math.sin(angle) * speed - profile.upwardBias * (0.75 + Math.random() * 0.5),
    angle: plate.shiftAngle,
    vAngle: (Math.random() < 0.5 ? -1 : 1) * (3.5 + Math.random() * 7.5) * profile.spinMult,
    tilt: Math.random() * Math.PI * 0.5,
    vTilt: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 8) * profile.tiltMult,
    color: layer.color,
    highlightColor: layer.highlightColor,
    rimColor: layer.rimColor,
    material: layer.material,
    scale: 1,
    settled: false,
    alpha: 1,
    spriteUrl,
    sourceCentroid: { x: plate.centroid.x, y: plate.centroid.y },
    sourceRx: rx,
    sourceRy: ry,
  };
}

