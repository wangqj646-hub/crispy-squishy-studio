import type {
  CoreSpec,
  DucklingEntity,
  GooSplat,
  ShardPolygon,
  SparkleParticle,
  TwistMechanic,
} from '../types/game';

const EPSILON = 1e-6;
const MAX_TRAY_SHARDS = 140;

const FALLBACK_PARTICLE_COLORS = ['#FF6B9D', '#FFD166', '#6CE5E8', '#C77DFF'];

const BOSS_PIE_SLIPS = [
  '画大饼+1',
  '明年涨薪',
  '格局打开',
  '早点下班',
  '带薪摸鱼',
  '准时干饭',
  'KPI全绿',
  '暴富锦鲤',
];

const GOLD_COIN_COLORS = ['#FFD700', '#FFC300', '#FFE66D', '#F5B700'];
const SAKURA_COLORS = ['#FFB7D5', '#FF8FAB', '#FFE5EC', '#FFC8DD', '#FFAFCC'];
const GALAXY_COLORS = ['#72EFDD', '#C77DFF', '#FF70A6', '#FFE66D', '#80ED99'];
const BUBBLE_COLORS = ['#FF99C8', '#A9DEF9', '#E4C1F9', '#FCF6BD', '#D0F4DE'];
const DUCKLING_COLORS = ['#FFE066', '#FFD43B', '#FFEC99', '#FFC93C', '#FFF0A5'];

interface ShardTableMeta {
  floorY: number;
  bounces: number;
  onTable: boolean;
}

const shardMetaMap = new WeakMap<ShardPolygon, ShardTableMeta>();

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function safeFinite(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Deterministic pseudo-random fraction [0, 1) from shard id so landing depth
 * spreads naturally across the studio desk without storing extra fields on ShardPolygon.
 */
function shardHash01(id: number): number {
  const s = Math.sin(id * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function getOrInitShardMeta(
  shard: ShardPolygon,
  boundsH: number
): ShardTableMeta {
  let meta = shardMetaMap.get(shard);
  if (!meta) {
    const h = shardHash01(shard.id);
    const minFloor = Math.min(boundsH * 0.3, Math.max(24, boundsH - 40));
    const maxFloor = Math.max(minFloor, boundsH - 26);
    const targetFloor = shard.y + 35 + h * Math.min(200, boundsH * 0.34);
    meta = {
      floorY: clamp(targetFloor, minFloor, maxFloor),
      bounces: shard.settled ? 2 : 0,
      onTable: shard.settled,
    };
    shardMetaMap.set(shard, meta);
  }
  return meta;
}

/**
 * Steps flying & settled shell shards with 2.5D gravity, gentle tabletop bounce,
 * desk friction, finger kneading crunch interaction, and smooth tray count capping.
 * Returns normalized crunchEnergy in [0, 1] for snow-crunch ASMR audio.
 */
export function stepShards(
  shards: ShardPolygon[],
  dt: number,
  boundsW: number,
  boundsH: number,
  pointer?: { x: number; y: number; vx: number; vy: number; down: boolean }
): number {
  const stepDt =
    Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
  if (stepDt <= 0 || shards.length === 0) return 0;

  const w = Math.max(64, safeFinite(boundsW, 800));
  const h = Math.max(64, safeFinite(boundsH, 600));
  const margin = Math.min(22, Math.min(w, h) * 0.12);

  const gravity = 860;
  const airDrag = Math.exp(-0.95 * stepDt);
  const tableDrag = Math.exp(-7.2 * stepDt);
  const spinDrag = Math.exp(-5.4 * stepDt);

  const ptrDown = Boolean(pointer && pointer.down);
  const ptrX = pointer ? safeFinite(pointer.x, 0) : 0;
  const ptrY = pointer ? safeFinite(pointer.y, 0) : 0;
  const ptrVx = pointer ? safeFinite(pointer.vx, 0) : 0;
  const ptrVy = pointer ? safeFinite(pointer.vy, 0) : 0;
  const ptrSpeed = Math.hypot(ptrVx, ptrVy);
  const pushRadius = 60;

  let crunchAccum = 0;

  for (let i = 0; i < shards.length; i++) {
    const s = shards[i];
    const meta = getOrInitShardMeta(s, h);

    // 1. Finger kneading / crunching interaction against settled or sliding shards
    if (ptrDown) {
      const dx = s.x - ptrX;
      const dy = s.y - ptrY;
      const d = Math.hypot(dx, dy);
      if (d < pushRadius) {
        const proximity = 1 - d / pushRadius;
        const ux = d > EPSILON ? dx / d : Math.cos(s.id * 2.1);
        const uy = d > EPSILON ? dy / d : Math.sin(s.id * 2.1);

        const pushSpeed = 120 + Math.min(340, ptrSpeed * 0.65);
        s.vx += (ux * pushSpeed + ptrVx * 0.45) * proximity * Math.min(1, stepDt * 18);
        s.vy += (uy * pushSpeed + ptrVy * 0.45) * proximity * Math.min(1, stepDt * 18);
        s.vAngle += (Math.random() - 0.5) * 9 * proximity;
        s.vTilt += (Math.random() - 0.5) * 5.5 * proximity;
        s.settled = false;
        meta.onTable = true;
        meta.bounces = Math.max(meta.bounces, 2);

        const motionFactor = 0.25 + clamp(ptrSpeed / 260, 0, 1) * 0.75;
        crunchAccum += proximity * motionFactor;
      }
    }

    // 2. Integrate airborne vs tabletop-sliding motion
    if (!s.settled) {
      if (!meta.onTable) {
        s.vy += gravity * stepDt;
        s.vx *= airDrag;
        s.vy *= airDrag;

        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;
        s.angle += s.vAngle * stepDt;
        s.tilt += s.vTilt * stepDt;

        // Gentle tabletop bounce onto individual scattered desk depth
        if (s.y >= meta.floorY && s.vy > 0) {
          s.y = meta.floorY;
          meta.bounces += 1;
          if (meta.bounces >= 2 || Math.abs(s.vy) < 48) {
            meta.onTable = true;
            s.vy *= -0.18;
            s.vx *= 0.62;
            s.vAngle *= 0.5;
            s.vTilt *= 0.35;
          } else {
            s.vy = -s.vy * 0.38;
            s.vx *= 0.72;
            s.vAngle *= 0.62;
            s.vTilt *= 0.52;
          }
        }
      } else {
        // Sliding flat across the marble studio mat
        s.vx *= tableDrag;
        s.vy *= tableDrag;
        s.vAngle *= spinDrag;
        s.vTilt *= spinDrag;

        s.x += s.vx * stepDt;
        s.y += s.vy * stepDt;
        s.angle += s.vAngle * stepDt;
        s.tilt += s.vTilt * stepDt;

        // Gently flatten 2.5D tilt toward nearest flat resting orientation (0 or PI)
        const nearestFlat = Math.round(s.tilt / Math.PI) * Math.PI;
        s.tilt += (nearestFlat - s.tilt) * Math.min(1, stepDt * 9);

        const speed = Math.hypot(s.vx, s.vy);
        if (speed < 12 && Math.abs(s.vAngle) < 0.28) {
          s.vx = 0;
          s.vy = 0;
          s.vAngle = 0;
          s.vTilt = 0;
          s.tilt = nearestFlat;
          s.settled = true;
          meta.floorY = clamp(s.y, margin, h - margin);
        }
      }

      // Cushioned tray edge rebounds
      if (s.x < margin) {
        s.x = margin;
        s.vx = Math.abs(s.vx) * 0.45;
      } else if (s.x > w - margin) {
        s.x = w - margin;
        s.vx = -Math.abs(s.vx) * 0.45;
      }

      if (s.y < margin) {
        s.y = margin;
        s.vy = Math.abs(s.vy) * 0.4;
      } else if (s.y > h - margin) {
        s.y = h - margin;
        if (s.vy > 0) {
          s.vy = -s.vy * 0.32;
          meta.bounces += 1;
          if (meta.bounces >= 2 || Math.abs(s.vy) < 42) {
            meta.onTable = true;
          }
        }
      }
    }
  }

  // 3. Smoothly fade excess settled shards before hitting the hard 140-shard 60fps cap
  const softFadeThreshold = 128;
  if (shards.length > softFadeThreshold) {
    let toFade = shards.length - softFadeThreshold;
    for (let i = 0; i < shards.length && toFade > 0; i++) {
      if (shards[i].settled) {
        shards[i].alpha -= stepDt * 3.4;
        toFade--;
      }
    }
    for (let i = shards.length - 1; i >= 0; i--) {
      if (shards[i].alpha <= 0.04) {
        shards.splice(i, 1);
      }
    }
    if (shards.length > MAX_TRAY_SHARDS) {
      shards.splice(0, shards.length - MAX_TRAY_SHARDS);
    }
  }

  return clamp(crunchAccum / 2.2, 0, 1);
}

/**
 * Generates organic multi-lobed glossy jam/cream/syrup puddles left on the marble mat.
 */
export function createGooSplats(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  core: CoreSpec,
  count = 6
): GooSplat[] {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const safeRx = Math.max(12, safeFinite(rx, 70));
  const safeRy = Math.max(12, safeFinite(ry, 70));
  const minR = Math.min(safeRx, safeRy);
  const total = clamp(Math.round(safeFinite(count, 6)), 1, 24);

  const splats: GooSplat[] = [];

  for (let i = 0; i < total; i++) {
    const isMain = i === 0;
    const lobeCount = isMain
      ? 8 + Math.floor(Math.random() * 3)
      : 6 + Math.floor(Math.random() * 3);
    const lobes: number[] = [];
    for (let l = 0; l < lobeCount; l++) {
      // Alternating plump and pinched lobes create authentic glossy puddle edges
      const wave = l % 2 === 0 ? 1.08 : 0.86;
      lobes.push(wave + (Math.random() - 0.5) * 0.28);
    }

    let x = safeCx;
    let y = safeCy;
    let radius = minR * (0.58 + Math.random() * 0.16);
    let alpha = 0.88;

    if (!isMain) {
      const sector = (Math.PI * 2) / Math.max(1, total - 1);
      const angle = (i - 1) * sector + (Math.random() - 0.5) * sector * 0.55;
      const distScale = 0.62 + Math.random() * 0.78;
      x = safeCx + Math.cos(angle) * safeRx * distScale;
      y = safeCy + Math.sin(angle) * safeRy * distScale;
      radius = minR * (0.14 + Math.random() * 0.24);
      alpha = 0.78 + Math.random() * 0.14;
    }

    splats.push({
      x,
      y,
      radius,
      color: core.gooColor,
      highlightColor: core.highlightColor,
      lobes,
      rotation: Math.random() * Math.PI * 2,
      alpha,
    });
  }

  return splats;
}

/**
 * Spawns lush contrasting dopamine core bursts tailored to the core texture and twist mechanic.
 */
export function spawnCoreBurstParticles(
  cx: number,
  cy: number,
  core: CoreSpec,
  twist: TwistMechanic
): SparkleParticle[] {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const palette =
    core.particleColors && core.particleColors.length > 0
      ? core.particleColors
      : FALLBACK_PARTICLE_COLORS;

  const particles: SparkleParticle[] = [];

  // 1. Base dopamine burst tailored to CoreTexture
  const baseCount = core.texture === 'confetti' ? 36 : 28;
  for (let i = 0; i < baseCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 110 + Math.random() * 270;
    const color = palette[i % palette.length];

    let shape: SparkleParticle['shape'] = 'circle';
    let size = 4 + Math.random() * 5.5;
    let gravity = 380 + Math.random() * 140;
    let drag = 0.96;
    let maxLife = 0.85 + Math.random() * 0.75;

    switch (core.texture) {
      case 'jam':
        shape = i % 5 === 0 ? 'heart' : i % 3 === 0 ? 'star' : 'circle';
        size = 4.5 + Math.random() * 6;
        gravity = 440 + Math.random() * 120;
        break;
      case 'jelly':
        shape = i % 4 === 0 ? 'bubble' : i % 3 === 0 ? 'star' : 'circle';
        size = 5 + Math.random() * 6;
        gravity = 320 + Math.random() * 100;
        break;
      case 'cream':
        shape = i % 4 === 0 ? 'confetti' : i % 3 === 0 ? 'star' : 'circle';
        size = 5 + Math.random() * 6.5;
        gravity = 220 + Math.random() * 100;
        drag = 0.945;
        break;
      case 'pearls':
        shape = i % 4 === 0 ? 'star' : 'pearl';
        size = shape === 'pearl' ? 6.5 + Math.random() * 4.5 : 4.5 + Math.random() * 3;
        gravity = 520 + Math.random() * 140;
        drag = 0.975;
        maxLife = 1.2 + Math.random() * 0.9;
        break;
      case 'foam':
        shape = i % 3 === 0 ? 'bubble' : i % 2 === 0 ? 'circle' : 'confetti';
        size = 5 + Math.random() * 7;
        gravity = 90 + Math.random() * 90;
        drag = 0.935;
        maxLife = 1.1 + Math.random() * 0.9;
        break;
      case 'confetti':
        shape = i % 4 === 0 ? 'star' : i % 5 === 0 ? 'heart' : 'confetti';
        size = 5.5 + Math.random() * 5;
        gravity = 160 + Math.random() * 95;
        drag = 0.945;
        maxLife = 1.3 + Math.random() * 1.1;
        break;
    }

    particles.push({
      x: safeCx + (Math.random() - 0.5) * 18,
      y: safeCy + (Math.random() - 0.5) * 18,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (65 + Math.random() * 85),
      size,
      color,
      shape,
      rotation: Math.random() * Math.PI * 2,
      vRotation: (Math.random() - 0.5) * 9,
      life: maxLife,
      maxLife,
      gravity,
      drag,
    });
  }

  // 2. Signature TwistMechanic spectacle particles
  if (twist === 'helium_bubbles') {
    const bubbleCount = 12;
    for (let i = 0; i < bubbleCount; i++) {
      const spreadAngle = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const speed = 70 + Math.random() * 120;
      const maxLife = 11 + Math.random() * 5;
      particles.push({
        x: safeCx + (Math.random() - 0.5) * 44,
        y: safeCy + (Math.random() - 0.5) * 28,
        vx: Math.cos(spreadAngle) * speed,
        vy: Math.sin(spreadAngle) * speed - 40,
        size: 15 + Math.random() * 12,
        color: BUBBLE_COLORS[i % BUBBLE_COLORS.length],
        shape: 'bubble',
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 1.2,
        life: maxLife,
        maxLife,
        gravity: -(55 + Math.random() * 45), // Negative gravity: helium floats UP!
        drag: 0.985,
        poppable: true,
      });
    }
  } else if (twist === 'gold_slips') {
    // Spinning 24K gold coins
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 130 + Math.random() * 220;
      const maxLife = 2.0 + Math.random() * 1.2;
      particles.push({
        x: safeCx + (Math.random() - 0.5) * 20,
        y: safeCy + (Math.random() - 0.5) * 20,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 140,
        size: 9 + Math.random() * 4,
        color: GOLD_COIN_COLORS[i % GOLD_COIN_COLORS.length],
        shape: 'coin',
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 6),
        life: maxLife,
        maxLife,
        gravity: 480,
        drag: 0.98,
      });
    }

    // Hilarious boss-pie sugar fortune slips — always include the 4 iconic slips
    const slipCount = 8;
    for (let i = 0; i < slipCount; i++) {
      const angle = -Math.PI * 0.9 + (i / (slipCount - 1)) * Math.PI * 0.8;
      const speed = 110 + Math.random() * 150;
      const maxLife = 3.2 + Math.random() * 1.6;
      const label = BOSS_PIE_SLIPS[i % BOSS_PIE_SLIPS.length];
      particles.push({
        x: safeCx + (Math.random() - 0.5) * 24,
        y: safeCy + (Math.random() - 0.5) * 16,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 110,
        size: 14 + Math.random() * 4,
        color: i % 2 === 0 ? '#FFE066' : '#FFD166',
        shape: 'slip',
        rotation: (Math.random() - 0.5) * 0.45,
        vRotation: (Math.random() - 0.5) * 1.8,
        life: maxLife,
        maxLife,
        gravity: 78 + Math.random() * 36,
        drag: 0.955,
        label,
      });
    }
  } else if (twist === 'sakura_bloom') {
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 80 + Math.random() * 210;
      const maxLife = 3.2 + Math.random() * 2.2;
      particles.push({
        x: safeCx + (Math.random() - 0.5) * 32,
        y: safeCy + (Math.random() - 0.5) * 32,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 95,
        size: 7 + Math.random() * 5.5,
        color: SAKURA_COLORS[i % SAKURA_COLORS.length],
        shape: 'petal',
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 4.5,
        life: maxLife,
        maxLife,
        gravity: 48 + Math.random() * 35,
        drag: 0.955,
      });
    }
  } else if (twist === 'galaxy_nebula' || twist === 'black_hole') {
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 90 + Math.random() * 240;
      const maxLife = 2.4 + Math.random() * 1.6;
      particles.push({
        x: safeCx + (Math.random() - 0.5) * 26,
        y: safeCy + (Math.random() - 0.5) * 26,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        size: 5 + Math.random() * 6,
        color: GALAXY_COLORS[i % GALAXY_COLORS.length],
        shape: i % 3 === 0 ? 'circle' : 'star',
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 6,
        life: maxLife,
        maxLife,
        gravity: -10 + Math.random() * 35,
        drag: 0.965,
      });
    }
  } else if (twist === 'alarm_clock' || twist === 'fake_screen_crack') {
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 150 + Math.random() * 260;
      const maxLife = 1.8 + Math.random() * 1.1;
      particles.push({
        x: safeCx,
        y: safeCy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 120,
        size: 6 + Math.random() * 5,
        color: pickRandom(palette),
        shape: i % 2 === 0 ? 'confetti' : 'star',
        rotation: Math.random() * Math.PI * 2,
        vRotation: (Math.random() - 0.5) * 10,
        life: maxLife,
        maxLife,
        gravity: 220,
        drag: 0.955,
      });
    }
  }

  return particles;
}

/**
 * Spawns adorable custard ducklings bursting out of the custard bun!
 */
export function spawnDucklings(
  cx: number,
  cy: number,
  count = 8
): DucklingEntity[] {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const total = clamp(Math.round(safeFinite(count, 8)), 1, 24);
  const ducks: DucklingEntity[] = [];

  for (let i = 0; i < total; i++) {
    const angle = (i / total) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
    const speed = 105 + Math.random() * 115;
    ducks.push({
      id: i + 1,
      x: safeCx + Math.cos(angle) * 14,
      y: safeCy + Math.sin(angle) * 14,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: 0,
      scale: 0.88 + Math.random() * 0.26,
      hopPhase: Math.random() * Math.PI * 2,
      squeakTimer: 0.3 + Math.random() * 0.25,
      color: DUCKLING_COLORS[i % DUCKLING_COLORS.length],
    });
  }

  return ducks;
}

/**
 * Steps scurrying custard ducklings with lively hopping, gentle flock separation,
 * and bouncy rebounds off the studio tray edges.
 */
export function stepDucklings(
  ducks: DucklingEntity[],
  dt: number,
  boundsW: number,
  boundsH: number,
  minY?: number,
  maxY?: number
): void {
  const stepDt =
    Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
  if (stepDt <= 0 || ducks.length === 0) return;

  const w = Math.max(64, safeFinite(boundsW, 800));
  const h = Math.max(64, safeFinite(boundsH, 600));
  const margin = Math.min(32, Math.min(w, h) * 0.16);
  const topBound =
    minY !== undefined && Number.isFinite(minY)
      ? clamp(minY, 8, h - 8)
      : margin;
  const bottomBound =
    maxY !== undefined && Number.isFinite(maxY)
      ? clamp(maxY, topBound, h - 8)
      : Math.max(topBound, h - margin);

  // Soft flock separation so ducklings don't pile on top of each other
  const minSpace = 34;
  for (let i = 0; i < ducks.length; i++) {
    for (let j = i + 1; j < ducks.length; j++) {
      const a = ducks[i];
      const b = ducks[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > EPSILON && d < minSpace) {
        const push = ((minSpace - d) / minSpace) * 130 * stepDt;
        const ux = dx / d;
        const uy = dy / d;
        a.vx -= ux * push;
        a.vy -= uy * push;
        b.vx += ux * push;
        b.vy += uy * push;
      }
    }
  }

  for (let i = 0; i < ducks.length; i++) {
    const d = ducks[i];
    if (!Number.isFinite(d.x)) d.x = w * 0.5;
    if (!Number.isFinite(d.y)) d.y = (topBound + bottomBound) * 0.5;
    if (!Number.isFinite(d.vx)) d.vx = 60;
    if (!Number.isFinite(d.vy)) d.vy = 40;

    d.squeakTimer = Math.max(0, d.squeakTimer - stepDt);

    // Gentle playful wander so ducklings keep waddling around the studio mat
    let speed = Math.hypot(d.vx, d.vy);
    const cruiseSpeed = 88 * d.scale;
    const wanderAngle = Math.sin(d.hopPhase * 0.37 + d.id * 1.9) * 1.4 * stepDt;
    const cosW = Math.cos(wanderAngle);
    const sinW = Math.sin(wanderAngle);
    const nvx = d.vx * cosW - d.vy * sinW;
    const nvy = d.vx * sinW + d.vy * cosW;
    d.vx = nvx;
    d.vy = nvy;

    // Ease speed back toward lively scurrying cruise range
    speed = Math.hypot(d.vx, d.vy);
    if (speed < EPSILON) {
      const fallbackAng = d.id * 1.7;
      d.vx = Math.cos(fallbackAng) * cruiseSpeed;
      d.vy = Math.sin(fallbackAng) * cruiseSpeed;
      speed = cruiseSpeed;
    } else if (speed > cruiseSpeed * 1.4) {
      const damp = Math.exp(-2.8 * stepDt);
      d.vx *= damp;
      d.vy *= damp;
    } else if (speed < cruiseSpeed * 0.65) {
      const boost = 1 + Math.min(0.4, stepDt * 3.5);
      d.vx *= boost;
      d.vy *= boost;
    }

    d.x += d.vx * stepDt;
    d.y += d.vy * stepDt;

    // Bounce cleanly off tray boundaries (respecting optional safe HUD vertical band)
    if (d.x < margin) {
      d.x = margin;
      d.vx = Math.abs(d.vx) * 0.92;
    } else if (d.x > w - margin) {
      d.x = w - margin;
      d.vx = -Math.abs(d.vx) * 0.92;
    }

    if (d.y < topBound) {
      d.y = topBound;
      d.vy = Math.abs(d.vy) * 0.92;
    } else if (d.y > bottomBound) {
      d.y = bottomBound;
      d.vy = -Math.abs(d.vy) * 0.92;
    }

    // Advance cute hopping phase & waddle tilt
    d.hopPhase += stepDt * (8.5 + Math.min(8, speed * 0.035));
    d.angle = Math.sin(d.hopPhase) * 0.2;
  }
}

/**
 * Checks if a tap/poke hits a duckling; makes the closest hit duckling squeak and jump away!
 */
export function pokeDuckling(
  ducks: DucklingEntity[],
  x: number,
  y: number
): DucklingEntity | null {
  const px = safeFinite(x, -9999);
  const py = safeFinite(y, -9999);

  let hit: DucklingEntity | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < ducks.length; i++) {
    const d = ducks[i];
    const hitRadius = Math.max(28, 36 * d.scale);
    const dist = Math.hypot(d.x - px, d.y - py);
    if (dist <= hitRadius && dist < bestDist) {
      bestDist = dist;
      hit = d;
    }
  }

  if (!hit) return null;

  const dx = hit.x - px;
  const dy = hit.y - py;
  const dist = Math.hypot(dx, dy);
  const jumpSpeed = 200 + Math.random() * 80;

  if (dist > 2) {
    hit.vx = (dx / dist) * jumpSpeed;
    hit.vy = (dy / dist) * jumpSpeed - 45;
  } else {
    const randAng = Math.random() * Math.PI * 2;
    hit.vx = Math.cos(randAng) * jumpSpeed;
    hit.vy = Math.sin(randAng) * jumpSpeed - 55;
  }

  hit.squeakTimer = 0.65;
  hit.hopPhase = Math.PI * 0.5; // Peak hop pose immediately
  return hit;
}

/**
 * Integrates SparkleParticles with gravity, drag, buoyancy, flutter, and ceiling bobbing
 * for poppable helium bubbles. Returns the surviving live particles.
 */
export function stepParticles(
  particles: SparkleParticle[],
  dt: number,
  boundsW: number,
  boundsH: number,
  safeTop = 22
): SparkleParticle[] {
  const stepDt =
    Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0;
  if (particles.length === 0) return [];
  if (stepDt <= 0) return particles.slice();

  const w = Math.max(64, safeFinite(boundsW, 800));
  const h = Math.max(64, safeFinite(boundsH, 600));
  const minSafeTop = clamp(safeFinite(safeTop, 22), 16, h - 24);
  const offscreenMargin = 140;

  const alive: SparkleParticle[] = [];

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    p.life -= stepDt;
    if (p.life <= 0) continue;

    // Frame-rate independent drag from nominal 60fps drag coefficient
    const dragCoeff = clamp(safeFinite(p.drag, 0.96), 0.5, 1);
    const dragFactor = Math.pow(dragCoeff, stepDt * 60);

    p.vy += safeFinite(p.gravity, 0) * stepDt;

    // Shape-specific graceful secondary motion
    if (p.shape === 'bubble') {
      p.vx += Math.sin(p.life * 3.1 + p.rotation) * 24 * stepDt;
    } else if (
      p.shape === 'petal' ||
      p.shape === 'slip' ||
      p.shape === 'confetti'
    ) {
      p.vx += Math.sin(p.life * 5.2 + p.rotation) * 38 * stepDt;
    }

    p.vx *= dragFactor;
    p.vy *= dragFactor;

    p.x += p.vx * stepDt;
    p.y += p.vy * stepDt;
    p.rotation += safeFinite(p.vRotation, 0) * stepDt;

    // Poppable helium bubbles float up and gently bob below safeTop until popped/faded
    if (p.poppable || (p.shape === 'bubble' && p.gravity < 0)) {
      const sidePad = Math.max(12, p.size + 6);
      const ceilingY = Math.min(h - sidePad, Math.max(minSafeTop, p.size + 14));

      if (p.x < sidePad) {
        p.x = sidePad;
        p.vx = Math.abs(p.vx) * 0.65 + 10;
      } else if (p.x > w - sidePad) {
        p.x = w - sidePad;
        p.vx = -Math.abs(p.vx) * 0.65 - 10;
      }

      if (p.y <= ceilingY) {
        p.y = ceilingY;
        // Dreamy bobbing hover along top of the studio frame
        p.vy = Math.abs(p.vy) * 0.3 + 14 + Math.sin(p.life * 4.2 + p.x * 0.05) * 10;
      } else if (p.y > h - sidePad) {
        p.y = h - sidePad;
        p.vy = -Math.abs(p.vy) * 0.4;
      }
    } else if (p.shape === 'pearl' || p.shape === 'coin') {
      // Pearls and gold coins bounce merrily off the desk bottom
      const floorY = h - Math.max(8, p.size);
      if (p.y > floorY && p.vy > 0) {
        p.y = floorY;
        p.vy = -p.vy * 0.45;
        p.vx *= 0.8;
      }
    }

    // Cull expired or far off-screen particles (never cull live poppable bubbles inside bounds)
    if (
      p.x < -offscreenMargin ||
      p.x > w + offscreenMargin ||
      p.y < -offscreenMargin ||
      p.y > h + offscreenMargin
    ) {
      continue;
    }

    alive.push(p);
  }

  return alive;
}

/**
 * Applies the Black Hole Blueberry Mousse vortex mechanic:
 * - 'pull': spirals all shards, particles, and splats into a tight swirling galaxy core.
 * - 'explode': detonates all desk debris radially outward in a rainbow supernova!
 */
export function applyBlackHoleVortex(
  cx: number,
  cy: number,
  shards: ShardPolygon[],
  particles: SparkleParticle[],
  splats: GooSplat[],
  dt: number,
  phase: 'pull' | 'explode'
): void {
  const safeCx = safeFinite(cx, 0);
  const safeCy = safeFinite(cy, 0);
  const stepDt =
    Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.05) : 0.016;

  if (phase === 'pull') {
    const pullFactor = Math.min(1, stepDt * 4.8);

    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      const dx = safeCx - s.x;
      const dy = safeCy - s.y;
      const dist = Math.hypot(dx, dy);
      const ux = dist > EPSILON ? dx / dist : 0;
      const uy = dist > EPSILON ? dy / dist : 0;
      // Tangential swirl vector perpendicular to radial pull
      const tx = -uy;
      const ty = ux;

      const meta = shardMetaMap.get(s);
      if (meta) {
        meta.onTable = true;
      }
      s.settled = false;

      const radialSpeed = 420 + Math.min(360, dist * 1.4);
      const swirlSpeed = 240 + Math.min(220, dist * 0.7);
      s.vx += (ux * radialSpeed + tx * swirlSpeed - s.vx * 3.2) * stepDt * 2.8;
      s.vy += (uy * radialSpeed + ty * swirlSpeed - s.vy * 3.2) * stepDt * 2.8;

      // Direct smooth spiral convergence so even settled heavy shards visibly rush into the vortex
      s.x += (dx * pullFactor * 0.65) + tx * Math.min(dist, 160) * stepDt * 1.6;
      s.y += (dy * pullFactor * 0.65) + ty * Math.min(dist, 160) * stepDt * 1.6;
      s.vAngle += (8 - s.vAngle) * stepDt * 4;
      s.vTilt += (7 - s.vTilt) * stepDt * 3;
      s.angle += s.vAngle * stepDt;
      s.tilt += s.vTilt * stepDt;

      const targetScale = dist < 70 ? 0.52 + (dist / 70) * 0.48 : 1;
      s.scale += (targetScale - s.scale) * Math.min(1, stepDt * 6);
    }

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const dx = safeCx - p.x;
      const dy = safeCy - p.y;
      const dist = Math.hypot(dx, dy);
      const ux = dist > EPSILON ? dx / dist : 0;
      const uy = dist > EPSILON ? dy / dist : 0;
      const tx = -uy;
      const ty = ux;

      p.vx += (ux * 520 + tx * 280 - p.vx * 2.5) * stepDt * 3.0;
      p.vy += (uy * 520 + ty * 280 - p.vy * 2.5) * stepDt * 3.0;
      p.x += dx * pullFactor * 0.55;
      p.y += dy * pullFactor * 0.55;
      // Keep particles alive through the suction phase so they burst dramatically in supernova!
      p.life = Math.max(p.life, Math.min(p.maxLife, 0.55));
    }

    for (let i = 0; i < splats.length; i++) {
      const sp = splats[i];
      const dx = safeCx - sp.x;
      const dy = safeCy - sp.y;
      sp.x += dx * pullFactor * 0.72;
      sp.y += dy * pullFactor * 0.72;
      sp.rotation += stepDt * 4.8;
      sp.radius = Math.max(10, sp.radius * Math.exp(-1.15 * stepDt));
    }
    return;
  }

  // phase === 'explode': Supernova radial blast outward!
  for (let i = 0; i < shards.length; i++) {
    const s = shards[i];
    const dx = s.x - safeCx;
    const dy = s.y - safeCy;
    const dist = Math.hypot(dx, dy);
    const fallbackAngle = (i / Math.max(1, shards.length)) * Math.PI * 2 + 0.37;
    const ux = dist > 2 ? dx / dist : Math.cos(fallbackAngle);
    const uy = dist > 2 ? dy / dist : Math.sin(fallbackAngle);

    const blastSpeed = 380 + Math.random() * 260;
    s.vx = ux * blastSpeed;
    s.vy = uy * blastSpeed - (45 + Math.random() * 45);
    s.vAngle = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 8);
    s.vTilt = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 7);
    s.scale = 1;
    s.settled = false;
    s.alpha = 1;

    // Reset airborne state so supernova shards arc & bounce dramatically across the desk
    shardMetaMap.delete(s);
  }

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const dx = p.x - safeCx;
    const dy = p.y - safeCy;
    const dist = Math.hypot(dx, dy);
    const fallbackAngle = (i / Math.max(1, particles.length)) * Math.PI * 2 + 0.19;
    const ux = dist > 2 ? dx / dist : Math.cos(fallbackAngle);
    const uy = dist > 2 ? dy / dist : Math.sin(fallbackAngle);

    const blastSpeed = 320 + Math.random() * 280;
    p.vx = ux * blastSpeed;
    p.vy = uy * blastSpeed - 50;
    p.life = Math.max(p.life, p.maxLife * 0.78);
  }

  for (let i = 0; i < splats.length; i++) {
    const sp = splats[i];
    const angle = (i / Math.max(1, splats.length)) * Math.PI * 2 + Math.random() * 0.5;
    const scatterDist = i === 0 ? 18 : 55 + Math.random() * 115;
    sp.x = safeCx + Math.cos(angle) * scatterDist;
    sp.y = safeCy + Math.sin(angle) * scatterDist;
    sp.radius = Math.max(sp.radius * 1.55, i === 0 ? 44 : 20);
    sp.alpha = clamp(Math.max(sp.alpha, 0.82), 0.7, 0.95);
  }
}

/**
 * Smoothly pushes and sweeps away all desk mess (shards, splats, particles, ducklings)
 * as the candy silicone squeegee glides left-to-right across the studio mat.
 */
export function applySqueegeeSweep(
  sweepX: number,
  sweepWidth: number,
  shards: ShardPolygon[],
  splats: GooSplat[],
  particles: SparkleParticle[],
  ducks: DucklingEntity[]
): {
  shards: ShardPolygon[];
  splats: GooSplat[];
  particles: SparkleParticle[];
  ducks: DucklingEntity[];
} {
  const xEdge = safeFinite(sweepX, 0);
  const width = Math.max(16, safeFinite(sweepWidth, 80));
  const clearBehindX = xEdge - width * 0.25;
  const bowFrontX = xEdge + width * 0.75;

  const nextShards: ShardPolygon[] = [];
  for (let i = 0; i < shards.length; i++) {
    const s = shards[i];
    if (s.x < clearBehindX) {
      continue;
    }
    if (s.x <= bowFrontX) {
      const updated: ShardPolygon = {
        ...s,
        x: s.x + Math.min(10, width * 0.14),
        vx: Math.max(s.vx, 240),
        vy: s.vy + (Math.random() - 0.5) * 45,
        vAngle: s.vAngle + 2.5,
        settled: false,
        alpha: Math.max(0, s.alpha - 0.22),
      };
      if (updated.alpha > 0.05) {
        nextShards.push(updated);
      }
    } else {
      nextShards.push(s);
    }
  }

  const nextSplats: GooSplat[] = [];
  for (let i = 0; i < splats.length; i++) {
    const sp = splats[i];
    if (sp.x < clearBehindX) {
      continue;
    }
    if (sp.x <= bowFrontX) {
      const nextAlpha = sp.alpha * 0.62;
      if (nextAlpha > 0.06) {
        nextSplats.push({
          ...sp,
          x: sp.x + Math.min(6, width * 0.08),
          radius: Math.max(4, sp.radius * 0.86),
          alpha: nextAlpha,
        });
      }
    } else {
      nextSplats.push(sp);
    }
  }

  const nextParticles: SparkleParticle[] = [];
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (p.x < clearBehindX) {
      continue;
    }
    if (p.x <= bowFrontX) {
      const nextLife = p.life * 0.72;
      if (nextLife > 0.03) {
        nextParticles.push({
          ...p,
          x: p.x + Math.min(12, width * 0.16),
          vx: Math.max(p.vx, 260),
          vy: p.vy - 35,
          life: nextLife,
        });
      }
    } else {
      nextParticles.push(p);
    }
  }

  const nextDucks: DucklingEntity[] = [];
  for (let i = 0; i < ducks.length; i++) {
    const d = ducks[i];
    if (d.x < clearBehindX) {
      continue;
    }
    if (d.x <= bowFrontX) {
      nextDucks.push({
        ...d,
        x: d.x + Math.min(10, width * 0.14),
        vx: Math.max(d.vx, 250),
        squeakTimer: Math.max(d.squeakTimer, 0.4),
      });
    } else {
      nextDucks.push(d);
    }
  }

  return {
    shards: nextShards,
    splats: nextSplats,
    particles: nextParticles,
    ducks: nextDucks,
  };
}
