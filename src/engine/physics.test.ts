import { describe, expect, it } from 'vitest';
import type {
  CoreSpec,
  CoreTexture,
  Point2D,
  ShellLayerSpec,
  ShellMaterial,
} from '../types/game';
import {
  detachPlateAsShard,
  findPlatesNearPoint,
  generateCrackBranch,
  generateFakeScreenCracks,
  generateShatterShards,
  generateShellPlates,
  subdividePlate,
} from './voronoi';
import {
  applyImpulsePop,
  applyKneadDrag,
  applyPressForce,
  createSoftbody,
  stepSoftbody,
} from './softbody';
import {
  applyBlackHoleVortex,
  applySqueegeeSweep,
  createGooSplats,
  pokeDuckling,
  spawnCoreBurstParticles,
  spawnDucklings,
  stepDucklings,
  stepParticles,
  stepShards,
} from './particles';

function makeLayer(material: ShellMaterial = 'wax'): ShellLayerSpec {
  return {
    color: '#FFE066',
    highlightColor: '#FFF9DB',
    rimColor: '#F59F00',
    material,
    thickness: 8,
    crackThreshold: 1,
    topping: 'sprinkles',
  };
}

function makeCore(texture: CoreTexture = 'jam'): CoreSpec {
  return {
    color: '#FF4D8D',
    secondaryColor: '#FF85B3',
    highlightColor: '#FFE3EE',
    texture,
    gooColor: '#FF3377',
    bounciness: 0.72,
    viscosity: 0.35,
    particleColors: ['#FF4D8D', '#FFD166', '#6CE5E8', '#C77DFF'],
  };
}

function polygonArea(pts: Point2D[]): number {
  let area2 = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    area2 += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area2) * 0.5;
}

describe('voronoi.ts — radial hairline cracks, Voronoi shell shatter & fake screen cracks', () => {
  it('generateCrackBranch generates jagged hairline segments clipped inside elliptical bounds', () => {
    const rx = 120;
    const ry = 85;
    const origins: Point2D[] = [
      { x: 0, y: 0 },
      { x: 95, y: 20 },
      { x: -160, y: 120 }, // outside ellipse, should clamp cleanly inside
    ];

    origins.forEach((origin, idx) => {
      const segs = generateCrackBranch(origin, rx, ry, idx, 1);
      expect(segs.length).toBeGreaterThanOrEqual(2);
      for (const seg of segs) {
        expect(Number.isFinite(seg.x1)).toBe(true);
        expect(Number.isFinite(seg.y1)).toBe(true);
        expect(Number.isFinite(seg.x2)).toBe(true);
        expect(Number.isFinite(seg.y2)).toBe(true);
        expect(seg.width).toBeGreaterThan(0);
        expect(seg.alpha).toBeGreaterThan(0);
        expect(seg.alpha).toBeLessThanOrEqual(1);
        expect(seg.layerIndex).toBe(1);

        const norm1 = Math.hypot(seg.x1 / rx, seg.y1 / ry);
        const norm2 = Math.hypot(seg.x2 / rx, seg.y2 / ry);
        expect(norm1).toBeLessThanOrEqual(1.001);
        expect(norm2).toBeLessThanOrEqual(1.001);
      }
    });
  });

  it('generateShatterShards creates 16-24 crisp irregular Voronoi polygons covering the shell', () => {
    const cx = 400;
    const cy = 300;
    const rx = 110;
    const ry = 85;
    const impact = { x: cx + 25, y: cy - 10 };
    const layer = makeLayer('sugar');

    const shards = generateShatterShards(impact, cx, cy, rx, ry, layer, 20, 50);
    expect(shards.length).toBe(20);
    expect(shards[0].id).toBe(50);
    expect(shards[19].id).toBe(69);

    let totalArea = 0;
    const vertexCounts = new Set<number>();
    let outwardDotPositive = 0;

    for (const s of shards) {
      expect(s.points.length).toBeGreaterThanOrEqual(3);
      vertexCounts.add(s.points.length);
      expect(s.color).toBe(layer.color);
      expect(s.highlightColor).toBe(layer.highlightColor);
      expect(s.rimColor).toBe(layer.rimColor);
      expect(s.material).toBe('sugar');
      expect(s.settled).toBe(false);
      expect(s.alpha).toBe(1);
      expect(Math.abs(s.vAngle)).toBeGreaterThan(0);
      expect(Math.abs(s.vTilt)).toBeGreaterThan(0);

      const area = polygonArea(s.points);
      expect(area).toBeGreaterThan(5);
      totalArea += area;

      // Local vertices must be centered near (0, 0)
      const avgX = s.points.reduce((acc, p) => acc + p.x, 0) / s.points.length;
      const avgY = s.points.reduce((acc, p) => acc + p.y, 0) / s.points.length;
      expect(Math.hypot(avgX, avgY)).toBeLessThan(Math.max(rx, ry) * 0.35);

      // Outward radial velocity should point generally away from impact point (before upward pop)
      const dx = s.x - impact.x;
      const dy = s.y - impact.y;
      const dot = dx * s.vx + dy * (s.vy + 115);
      if (dot > 0) outwardDotPositive++;
    }

    // Irregular Voronoi tessellation produces varied polygon shapes (not generic uniform squares)
    expect(vertexCounts.size).toBeGreaterThanOrEqual(2);
    // Outward explosion bias holds for the vast majority of shards
    expect(outwardDotPositive).toBeGreaterThanOrEqual(16);

    // Combined inset Voronoi shard area closely covers the elliptical silhouette
    const ellipseArea = Math.PI * rx * ry;
    expect(totalArea).toBeGreaterThan(ellipseArea * 0.78);
    expect(totalArea).toBeLessThan(ellipseArea * 1.08);
  });

  it('generateShatterShards works across all 6 shell materials with default count in 16..24', () => {
    const materials: ShellMaterial[] = [
      'wax',
      'sugar',
      'pastry',
      'ice',
      'chocolate',
      'ceramic',
    ];
    for (const mat of materials) {
      const shards = generateShatterShards(
        { x: 200, y: 200 },
        200,
        200,
        90,
        90,
        makeLayer(mat)
      );
      expect(shards.length).toBeGreaterThanOrEqual(16);
      expect(shards.length).toBeLessThanOrEqual(24);
      expect(shards.every((s) => s.material === mat)).toBe(true);
    }
  });

  it('generateFakeScreenCracks produces spiderweb cracks bounded within screen viewport', () => {
    const width = 900;
    const height = 640;
    const segs = generateFakeScreenCracks(450, 320, width, height);

    expect(segs.length).toBeGreaterThan(45);
    for (const s of segs) {
      expect(s.x1).toBeGreaterThanOrEqual(0);
      expect(s.x1).toBeLessThanOrEqual(width);
      expect(s.y1).toBeGreaterThanOrEqual(0);
      expect(s.y1).toBeLessThanOrEqual(height);
      expect(s.x2).toBeGreaterThanOrEqual(0);
      expect(s.x2).toBeLessThanOrEqual(width);
      expect(s.y2).toBeGreaterThanOrEqual(0);
      expect(s.y2).toBeLessThanOrEqual(height);
      expect(s.width).toBeGreaterThan(0);
      expect(s.alpha).toBeGreaterThan(0);
    }
  });

  it('generateShellPlates, findPlatesNearPoint, subdividePlate, and detachPlateAsShard support progressive flaking', () => {
    const plates = generateShellPlates(120, 115, 'wax', 18);
    expect(plates.length).toBeGreaterThanOrEqual(14);
    expect(plates.every((p) => !p.broken && !p.cracked && p.points.length >= 3)).toBe(true);

    const near = findPlatesNearPoint(plates, 10, -8, 52, 2);
    expect(near.length).toBe(2);

    // Subdividing a large plate creates 2 smaller sub-crumbled fragments
    const largest = [...plates].sort((a, b) => b.area - a.area)[0];
    const split = subdividePlate(largest, 500);
    expect(split.length).toBe(2);
    expect(split.every((p) => p.cracked && p.subLevel === 1 && p.points.length >= 3)).toBe(true);

    // Detaching a plate as a 2.5D shard preserves sprite UV origin and outward velocity
    const shard = detachPlateAsShard(
      near[0],
      { x: 400, y: 300 },
      400,
      300,
      1,
      1,
      makeLayer('wax'),
      77,
      './assets/squishies/blueberry_mousse.webp',
      120,
      115
    );
    expect(shard.id).toBe(77);
    expect(shard.spriteUrl).toBe('./assets/squishies/blueberry_mousse.webp');
    expect(shard.sourceCentroid).toEqual(near[0].centroid);
    expect(shard.sourceRx).toBe(120);
    expect(shard.sourceRy).toBe(115);
    expect(Math.hypot(shard.vx, shard.vy)).toBeGreaterThan(50);
  });
});

describe('softbody.ts — spring-mass jelly core deformation & stability', () => {
  it('createSoftbody builds 24 perimeter nodes on the specified ellipse by default', () => {
    const body = createSoftbody(300, 250, 100, 75);
    expect(body.nodes.length).toBe(24);
    expect(body.cx).toBe(300);
    expect(body.cy).toBe(250);
    expect(body.squishEnergy).toBe(0);
    expect(body.kneadProgress).toBe(0);

    for (const n of body.nodes) {
      const ellip = Math.hypot((n.restX - 300) / 100, (n.restY - 250) / 75);
      expect(ellip).toBeCloseTo(1, 5);
      expect(n.x).toBe(n.restX);
      expect(n.y).toBe(n.restY);
      expect(n.vx).toBe(0);
      expect(n.vy).toBe(0);
    }
  });

  it('applyPressForce indents nodes near pointer and bulges perpendicular flanks outward', () => {
    const body = createSoftbody(300, 250, 100, 100, 24);
    // Press on the right rim (angle 0 -> node[0] at (400, 250))
    for (let i = 0; i < 6; i++) {
      applyPressForce(body, 390, 250, 0.9, 0.016);
      stepSoftbody(body, 0.016, 0.65, 0.35);
    }

    const rightNode = body.nodes[0]; // rest (400, 250)
    const bottomNode = body.nodes[6]; // rest (300, 350)
    const topNode = body.nodes[18]; // rest (300, 150)

    // Right node indented inward toward center
    expect(rightNode.x).toBeLessThan(rightNode.restX - 2);
    // Top & bottom perpendicular flanks bulged outward (volume-preserving jelly)
    expect(bottomNode.y).toBeGreaterThan(bottomNode.restY + 1);
    expect(topNode.y).toBeLessThan(topNode.restY - 1);
    expect(body.squishEnergy).toBeGreaterThan(0);
  });

  it('applyKneadDrag swirls nearby nodes and returns bounded kneadIntensity (0..1)', () => {
    const body = createSoftbody(300, 250, 90, 90, 24);
    const zeroIntensity = applyKneadDrag(body, 300, 250, 0, 0, 80);
    expect(zeroIntensity).toBe(0);

    const intensity = applyKneadDrag(body, 360, 250, 18, -14, 95);
    expect(intensity).toBeGreaterThan(0);
    expect(intensity).toBeLessThanOrEqual(1);
    expect(body.kneadProgress).toBeGreaterThan(0);

    const movedNodes = body.nodes.filter(
      (n) => Math.hypot(n.vx, n.vy) > 1 || Math.hypot(n.x - n.restX, n.y - n.restY) > 0.1
    );
    expect(movedNodes.length).toBeGreaterThan(0);
  });

  it('applyImpulsePop fires lively radial jiggle and stepSoftbody settles cleanly back to rest', () => {
    const body = createSoftbody(300, 250, 80, 80, 24);
    applyImpulsePop(body, 1.2);
    expect(body.squishEnergy).toBeGreaterThan(0.5);

    // Every node should receive outward radial velocity
    for (const n of body.nodes) {
      const radialDot =
        (n.restX - body.cx) * n.vx + (n.restY - body.cy) * n.vy;
      expect(radialDot).toBeGreaterThan(0);
    }

    // Step 1 frame: expands outward
    stepSoftbody(body, 0.016, 0.75, 0.35);
    const peakDisp = Math.max(
      ...body.nodes.map((n) => Math.hypot(n.x - n.restX, n.y - n.restY))
    );
    expect(peakDisp).toBeGreaterThan(1.5);

    // Step 180 frames (~3s): damps cleanly back near rest
    for (let i = 0; i < 180; i++) {
      stepSoftbody(body, 0.016, 0.75, 0.45);
    }
    const settledDisp = Math.max(
      ...body.nodes.map((n) => Math.hypot(n.x - n.restX, n.y - n.restY))
    );
    expect(settledDisp).toBeLessThan(2.0);
  });

  it('stepSoftbody never explodes or produces NaN even on huge dt spikes or corrupted state', () => {
    const body = createSoftbody(200, 200, 85, 70, 24);
    applyImpulsePop(body, 50); // huge impulse

    // Inject corrupted NaN on one node
    body.nodes[3].x = Number.NaN;
    body.nodes[3].vy = Number.POSITIVE_INFINITY;

    const wildDts = [10, 1000, Number.NaN, -5, 0, 0.5, 0.016];
    for (const dt of wildDts) {
      stepSoftbody(body, dt, 1.5, 0.01);
    }

    for (const n of body.nodes) {
      expect(Number.isFinite(n.x)).toBe(true);
      expect(Number.isFinite(n.y)).toBe(true);
      expect(Number.isFinite(n.vx)).toBe(true);
      expect(Number.isFinite(n.vy)).toBe(true);
      expect(Math.hypot(n.x - n.restX, n.y - n.restY)).toBeLessThanOrEqual(
        85 * 0.56
      );
    }
    expect(Number.isFinite(body.squishEnergy)).toBe(true);
  });
});

describe('particles.ts — shards, goo splats, core bursts, ducklings, black hole & squeegee', () => {
  it('stepShards simulates gravity, table bounce, settling, finger kneading crunch, and tray cap (<=140)', () => {
    const layer = makeLayer('wax');
    const shards = generateShatterShards(
      { x: 400, y: 260 },
      400,
      260,
      90,
      80,
      layer,
      20
    );

    // Simulate 3 seconds so flying shards bounce and settle onto the studio tray
    for (let i = 0; i < 180; i++) {
      stepShards(shards, 0.016, 800, 600);
    }

    const settledCount = shards.filter((s) => s.settled).length;
    expect(settledCount).toBe(shards.length);
    for (const s of shards) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(800);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(600);
      // Settled shards lie flat (|cos(tilt)| near 1)
      expect(Math.abs(Math.cos(s.tilt))).toBeGreaterThan(0.95);
    }

    // Kneading over a settled shard pushes it and returns positive crunchEnergy
    const target = shards[0];
    const crunchEnergy = stepShards(shards, 0.016, 800, 600, {
      x: target.x + 5,
      y: target.y + 5,
      vx: 220,
      vy: -80,
      down: true,
    });
    expect(crunchEnergy).toBeGreaterThan(0);
    expect(crunchEnergy).toBeLessThanOrEqual(1);
    expect(target.settled).toBe(false);

    // Tray shard count caps smoothly at max 140
    const manyShards = [];
    for (let b = 0; b < 10; b++) {
      manyShards.push(
        ...generateShatterShards(
          { x: 400, y: 300 },
          400,
          300,
          80,
          80,
          layer,
          20,
          b * 20 + 1
        )
      );
    }
    expect(manyShards.length).toBe(200);
    stepShards(manyShards, 0.016, 800, 600);
    expect(manyShards.length).toBeLessThanOrEqual(140);
  });

  it('createGooSplats produces organic multi-lobed glossy puddles matching CoreSpec', () => {
    const core = makeCore('jam');
    const splats = createGooSplats(400, 300, 95, 80, core, 7);

    expect(splats.length).toBe(7);
    expect(splats[0].x).toBe(400);
    expect(splats[0].y).toBe(300);

    for (const sp of splats) {
      expect(sp.color).toBe(core.gooColor);
      expect(sp.highlightColor).toBe(core.highlightColor);
      expect(sp.lobes.length).toBeGreaterThanOrEqual(6);
      expect(sp.radius).toBeGreaterThan(0);
      expect(sp.alpha).toBeGreaterThan(0.5);
      expect(sp.alpha).toBeLessThanOrEqual(1);
    }
  });

  it('spawnCoreBurstParticles spawns helium bubbles (negative gravity + poppable) and boss-pie sugar slips', () => {
    const heliumCore = makeCore('foam');
    const heliumParticles = spawnCoreBurstParticles(
      400,
      300,
      heliumCore,
      'helium_bubbles'
    );
    const poppableBubbles = heliumParticles.filter(
      (p) => p.shape === 'bubble' && p.poppable && p.gravity < 0
    );
    expect(poppableBubbles.length).toBeGreaterThanOrEqual(8);

    const goldCore = makeCore('confetti');
    const goldParticles = spawnCoreBurstParticles(
      400,
      300,
      goldCore,
      'gold_slips'
    );
    const coins = goldParticles.filter((p) => p.shape === 'coin');
    const slips = goldParticles.filter((p) => p.shape === 'slip' && p.label);
    const labels = new Set(slips.map((s) => s.label));

    expect(coins.length).toBeGreaterThanOrEqual(6);
    expect(slips.length).toBeGreaterThanOrEqual(4);
    expect(labels.has('画大饼+1')).toBe(true);
    expect(labels.has('明年涨薪')).toBe(true);
    expect(labels.has('格局打开')).toBe(true);
    expect(labels.has('早点下班')).toBe(true);

    const sakuraParticles = spawnCoreBurstParticles(
      400,
      300,
      makeCore('cream'),
      'sakura_bloom'
    );
    expect(
      sakuraParticles.filter((p) => p.shape === 'petal').length
    ).toBeGreaterThanOrEqual(15);
  });

  it('stepParticles keeps poppable helium bubbles floating up and gently bobbing near the top', () => {
    let particles = spawnCoreBurstParticles(
      400,
      300,
      makeCore('foam'),
      'helium_bubbles'
    ).filter((p) => p.poppable);

    const initialAvgY =
      particles.reduce((acc, p) => acc + p.y, 0) / particles.length;

    // Step 4 seconds: bubbles should float upward and hover near top instead of vanishing off-screen
    for (let i = 0; i < 240; i++) {
      particles = stepParticles(particles, 0.016, 800, 600);
    }

    expect(particles.length).toBeGreaterThan(0);
    const finalAvgY =
      particles.reduce((acc, p) => acc + p.y, 0) / particles.length;
    expect(finalAvgY).toBeLessThan(initialAvgY);
    for (const b of particles) {
      expect(b.y).toBeGreaterThanOrEqual(18);
      expect(b.y).toBeLessThan(260);
    }
  });

  it('ducklings spawn, scurry within tray bounds, and squeak/jump when poked', () => {
    const ducks = spawnDucklings(400, 300, 8);
    expect(ducks.length).toBe(8);

    const initialHop = ducks[0].hopPhase;
    for (let i = 0; i < 90; i++) {
      stepDucklings(ducks, 0.016, 800, 600);
    }

    expect(ducks[0].hopPhase).toBeGreaterThan(initialHop);
    for (const d of ducks) {
      expect(d.x).toBeGreaterThanOrEqual(20);
      expect(d.x).toBeLessThanOrEqual(780);
      expect(d.y).toBeGreaterThanOrEqual(20);
      expect(d.y).toBeLessThanOrEqual(580);
      expect(d.squeakTimer).toBe(0);
    }

    // Poke directly on duck 0
    const poked = pokeDuckling(ducks, ducks[0].x + 3, ducks[0].y - 3);
    expect(poked).toBe(ducks[0]);
    expect(ducks[0].squeakTimer).toBeGreaterThan(0.5);
    expect(Math.hypot(ducks[0].vx, ducks[0].vy)).toBeGreaterThan(150);

    // Poking far empty space returns null
    expect(pokeDuckling(ducks, -500, -500)).toBeNull();
  });

  it('applyBlackHoleVortex pulls desk debris inward then detonates outward on explode', () => {
    const cx = 400;
    const cy = 300;
    const shards = generateShatterShards(
      { x: cx, y: cy },
      cx,
      cy,
      100,
      90,
      makeLayer('ice'),
      16
    );
    // Scatter shards outward first
    for (let i = 0; i < 40; i++) {
      stepShards(shards, 0.016, 800, 600);
    }
    const particles = spawnCoreBurstParticles(cx, cy, makeCore('jelly'), 'black_hole');
    for (const p of particles) {
      p.x = cx + 200;
      p.y = cy + 120;
    }
    const splats = createGooSplats(cx, cy, 100, 90, makeCore('jelly'), 5);

    const avgShardDistBefore =
      shards.reduce((acc, s) => acc + Math.hypot(s.x - cx, s.y - cy), 0) /
      shards.length;

    // Pull phase for 0.6s
    for (let i = 0; i < 36; i++) {
      applyBlackHoleVortex(cx, cy, shards, particles, splats, 0.016, 'pull');
    }

    const avgShardDistAfterPull =
      shards.reduce((acc, s) => acc + Math.hypot(s.x - cx, s.y - cy), 0) /
      shards.length;
    expect(avgShardDistAfterPull).toBeLessThan(avgShardDistBefore * 0.5);

    // Explode phase detonates shards & particles outward at high speed
    applyBlackHoleVortex(cx, cy, shards, particles, splats, 0.016, 'explode');
    for (const s of shards) {
      expect(Math.hypot(s.vx, s.vy)).toBeGreaterThan(200);
      expect(s.scale).toBe(1);
      expect(s.settled).toBe(false);
    }
    for (const p of particles) {
      expect(Math.hypot(p.vx, p.vy)).toBeGreaterThan(180);
    }
  });

  it('applySqueegeeSweep removes swept mess behind blade and clears entire desk across full sweep', () => {
    let shards = generateShatterShards(
      { x: 400, y: 300 },
      400,
      300,
      100,
      80,
      makeLayer('pastry'),
      18
    );
    let splats = createGooSplats(400, 300, 100, 80, makeCore('cream'), 6);
    let particles = spawnCoreBurstParticles(400, 300, makeCore('cream'), 'none');
    let ducks = spawnDucklings(400, 300, 6);

    // Mid-sweep removes items strictly left of blade while preserving items far right
    shards[0].x = 50;
    shards[1].x = 750;
    const mid = applySqueegeeSweep(400, 80, shards, splats, particles, ducks);
    expect(mid.shards.some((s) => s.id === shards[0].id)).toBe(false);
    expect(mid.shards.some((s) => s.id === shards[1].id)).toBe(true);

    // Complete left-to-right sweep clears 100% of desk mess
    for (let sx = 0; sx <= 920; sx += 24) {
      const res = applySqueegeeSweep(sx, 80, shards, splats, particles, ducks);
      shards = res.shards;
      splats = res.splats;
      particles = res.particles;
      ducks = res.ducks;
    }

    expect(shards.length).toBe(0);
    expect(splats.length).toBe(0);
    expect(particles.length).toBe(0);
    expect(ducks.length).toBe(0);
  });

  it('stress-tests extreme dessert aspect ratios and all CoreTextures/TwistMechanics without NaN', () => {
    const shapes: Array<{ rx: number; ry: number; count: number }> = [
      { rx: 145, ry: 46, count: 22 }, // butter_stick wide aspect
      { rx: 60, ry: 122, count: 24 }, // matryoshka tall aspect
      { rx: 95, ry: 95, count: 16 }, // boba_ball circular
    ];

    for (const s of shapes) {
      for (let run = 0; run < 10; run++) {
        const shards = generateShatterShards(
          { x: 400 + (run - 5) * 18, y: 300 + (run - 5) * 8 },
          400,
          300,
          s.rx,
          s.ry,
          makeLayer('ice'),
          s.count
        );
        expect(shards.length).toBe(s.count);
        for (const sh of shards) {
          expect(sh.points.length).toBeGreaterThanOrEqual(3);
          expect(Number.isFinite(sh.x) && Number.isFinite(sh.y)).toBe(true);
          expect(Number.isFinite(sh.vx) && Number.isFinite(sh.vy)).toBe(true);
        }
      }
    }

    const textures: CoreTexture[] = [
      'jam',
      'jelly',
      'cream',
      'pearls',
      'foam',
      'confetti',
    ];
    for (const tex of textures) {
      const burst = spawnCoreBurstParticles(320, 240, makeCore(tex), 'none');
      expect(burst.length).toBeGreaterThan(20);
      const stepped = stepParticles(burst, 0.016, 800, 600);
      expect(stepped.length).toBeGreaterThan(0);
      for (const p of stepped) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      }
    }
  });

  it('stepParticles respects optional safeTop and stepDucklings respects optional minY/maxY HUD bands', () => {
    const safeTop = 108;
    let bubbles = spawnCoreBurstParticles(
      400,
      300,
      makeCore('foam'),
      'helium_bubbles'
    ).filter((p) => p.poppable);

    for (let i = 0; i < 240; i++) {
      bubbles = stepParticles(bubbles, 0.016, 800, 600, safeTop);
    }

    expect(bubbles.length).toBeGreaterThan(0);
    for (const b of bubbles) {
      expect(b.y).toBeGreaterThanOrEqual(safeTop);
    }

    const minY = 112;
    const maxY = 460;
    const ducks = spawnDucklings(400, 300, 8);
    // Force extreme vertical velocities to verify both top and bottom HUD clamping
    ducks[0].vy = -400;
    ducks[1].vy = 400;
    for (let i = 0; i < 120; i++) {
      stepDucklings(ducks, 0.016, 800, 600, minY, maxY);
    }
    for (const d of ducks) {
      expect(d.y).toBeGreaterThanOrEqual(minY);
      expect(d.y).toBeLessThanOrEqual(maxY);
    }
  });
});
