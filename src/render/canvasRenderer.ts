import type {
  CoreSpec,
  CrackSegment,
  DucklingEntity,
  FakeCrackOverlay,
  FeverCandy,
  FloatingCallout,
  GooSplat,
  KnockRipple,
  Point2D,
  RenderSceneSnapshot,
  RunawayBearState,
  ShardPolygon,
  ShellLayerSpec,
  ShellPlate,
  SoftbodyState,
  SparkleParticle,
  SqueegeeState,
  SquishyDef,
  StampImprint,
  StudioTheme,
} from '../types/game';
import {
  drawKawaiiFace,
  drawShapeDetails,
  drawShapeExteriorBack,
  drawShapeExteriorFront,
  shiftColor,
  traceDessertPath,
  withAlpha,
} from './dessertShapes';
import { getSquishySpriteBundle, type SpriteBundle } from './spriteCache';

const SPRITE_DRAW_SCALE = 1.06;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function safeNum(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
}

function createStudioRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, Math.abs(w) * 0.5, Math.abs(h) * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function tracePolygonPoints(ctx: CanvasRenderingContext2D, points: Point2D[]): void {
  if (points.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.closePath();
}

function drawStar4(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.3;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 === 0 ? r : inner;
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawStar5(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = color;
  ctx.beginPath();
  const inner = r * 0.45;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 === 0 ? r : inner;
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawHeart(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, r * 0.82);
  ctx.bezierCurveTo(-r * 1.15, r * 0.2, -r * 1.12, -r * 0.72, -r * 0.48, -r * 0.76);
  ctx.bezierCurveTo(-r * 0.14, -r * 0.78, 0, -r * 0.44, 0, -r * 0.34);
  ctx.bezierCurveTo(0, -r * 0.44, r * 0.14, -r * 0.78, r * 0.48, -r * 0.76);
  ctx.bezierCurveTo(r * 1.12, -r * 0.72, r * 1.15, r * 0.2, 0, r * 0.82);
  ctx.closePath();
}

/**
 * Photorealistic Artisanal ASMR Studio Canvas Renderer for 《爽捏之！多巴胺脆皮盲盒》.
 * Supports matte dark architectural slate & warm boutique cream stone tabletops,
 * piece-by-piece Voronoi mosaic shell peeling with real fractured wax cross-sections,
 * textured 2.5D tumbling shards, and live kneading dough marbling.
 */
export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private width = 800;
  private height = 600;
  private dpr = 1;
  private bgCache: HTMLCanvasElement | null = null;
  private bgCacheKey = '';
  private coreMaskCanvas: HTMLCanvasElement | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    if (canvas.width > 0 && canvas.height > 0) {
      this.width = canvas.width;
      this.height = canvas.height;
    }
  }

  /**
   * Resizes the backing canvas for crisp Retina/HiDPI rendering and refreshes
   * the cached studio tabletop background.
   */
  public resize(width: number, height: number, dpr: number): void {
    const safeW = Math.max(1, Math.round(safeNum(width, 800)));
    const safeH = Math.max(1, Math.round(safeNum(height, 600)));
    const safeDpr = clamp(safeNum(dpr, 1), 1, 3);

    this.width = safeW;
    this.height = safeH;
    this.dpr = safeDpr;

    const targetW = Math.round(safeW * safeDpr);
    const targetH = Math.round(safeH * safeDpr);
    if (this.canvas.width !== targetW) {
      this.canvas.width = targetW;
    }
    if (this.canvas.height !== targetH) {
      this.canvas.height = targetH;
    }
    this.bgCacheKey = '';
  }

  /**
   * Renders one complete 60fps frame of the studio tabletop, progressive Voronoi
   * fractured shell, marbled softbody core, textured 2.5D shards, twists, and squeegee.
   */
  public render(scene: RenderSceneSnapshot): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    const theme: StudioTheme = scene.studioTheme ?? 'slate';

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // Solid studio edge bleed before camera shake so strong shatters never flash a border seam
    ctx.fillStyle = theme === 'cream' ? '#E7E0D5' : '#141519';
    ctx.fillRect(0, 0, w, h);

    // Apply micro camera shake on juicy crunches & shatters
    const sx = safeNum(scene.shakeX, 0);
    const sy = safeNum(scene.shakeY, 0);
    if (sx !== 0 || sy !== 0) {
      ctx.translate(sx, sy);
    }

    // 1. Matte architectural slate or warm travertine boutique ASMR tabletop
    this.drawStudioBackground(ctx, scene, theme);

    // 2. Persistent desk mess layer: glossy multi-lobed goo splats + settled textured shards
    this.drawGooSplats(ctx, scene.gooSplats, theme);
    this.drawShards(ctx, scene.shards, true, scene.elapsedMs, theme);

    // Compute live squishy anchor (incorporating elastic wobble & runaway bear scurry)
    const bearActive = scene.runawayBear.active;
    const bearOx = bearActive ? safeNum(scene.runawayBear.offsetX, 0) : 0;
    const bearOy = bearActive ? safeNum(scene.runawayBear.offsetY, 0) : 0;
    const baseCx = safeNum(scene.softbody.cx, w * 0.5);
    const baseCy = safeNum(scene.softbody.cy, h * 0.5);
    const shellCx = baseCx + safeNum(scene.wobbleX, 0) + bearOx;
    const shellCy = baseCy + safeNum(scene.wobbleY, 0) + bearOy;
    const rx = Math.max(18, safeNum(scene.softbody.radiusX, 90));
    const ry = Math.max(18, safeNum(scene.softbody.radiusY, 90));

    // 3. Twist ambient auras behind the dessert (black hole, galaxy nebula, sakura, knock prime)
    this.drawTwistAmbientAuras(ctx, scene, shellCx, shellCy, rx, ry);

    // 4. Runaway bear animated stubby legs & scurrying dust puffs underneath bear
    if (bearActive && scene.phase !== 'shattered' && scene.phase !== 'kneading') {
      this.drawRunawayBearLegs(ctx, scene.runawayBear, shellCx, shellCy, rx, ry, scene.squishyDef);
    }

    // 5. Exposed jiggly marbled softbody core when shell has fully shattered / kneading
    if (scene.phase === 'shattered' || scene.phase === 'kneading') {
      this.drawSoftbodyCore(ctx, scene, false, theme);
    }

    // 6. Photorealistic shell with progressive Voronoi mosaic peeling & exposed filling underneath
    if (scene.phase !== 'shattered' && scene.phase !== 'kneading') {
      this.drawMultiLayerShell(ctx, scene, shellCx, shellCy, rx, ry, theme);
    }

    // 7. Delicate frosted studio pressure ring when squeezing
    if (
      scene.pointerDown &&
      scene.pressPressure > 0.03 &&
      scene.phase !== 'shattered' &&
      scene.phase !== 'kneading'
    ) {
      this.drawPressureRing(ctx, scene, shellCx, shellCy, rx, ry, theme);
    }

    // 8. Scurrying squeaking custard ducklings
    if (scene.ducklings.length > 0) {
      this.drawDucklings(ctx, scene.ducklings, scene.elapsedMs);
    }

    // 9. Flying 2.5D tumbling textured wax/sugar/ice shards with thickness bevel & height shadow
    this.drawShards(ctx, scene.shards, false, scene.elapsedMs, theme);

    // 10. Sparkles, iridescent helium bubbles, spinning coins, sakura petals & fortune slips
    if (scene.particles.length > 0) {
      this.drawParticles(ctx, scene.particles, scene.elapsedMs);
    }

    // 11. Fever mode glossy swipe-to-shatter candy cascade
    if (scene.feverActive || scene.feverCandies.length > 0) {
      this.drawFeverCandies(ctx, scene.feverCandies, scene.elapsedMs);
    }

    // 12. Knock acoustic harmonic ripples
    if (scene.knockRipples.length > 0) {
      this.drawKnockRipples(ctx, scene.knockRipples);
    }

    // 13. Tactile artisanal rubber rating seal on the studio corner
    if (scene.stamp) {
      this.drawStampImprint(ctx, scene.stamp, theme);
    }

    // 14. Clean floating studio callouts
    if (scene.callouts.length > 0) {
      this.drawFloatingCallouts(ctx, scene.callouts, theme);
    }

    // 15. Subtle hitstop warm studio flash on dramatic shatter frame
    if (scene.hitstopActive) {
      const flash = ctx.createRadialGradient(shellCx, shellCy, 10, shellCx, shellCy, Math.max(w, h) * 0.65);
      flash.addColorStop(0, theme === 'slate' ? 'rgba(255, 248, 232, 0.16)' : 'rgba(255, 252, 244, 0.24)');
      flash.addColorStop(0.55, 'rgba(255, 240, 230, 0.05)');
      flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = flash;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }

    // 16. Retro ceramic phone twist: hyper-convincing fake tempered-glass screen crack!
    if (scene.fakeCrack.active && scene.fakeCrack.alpha > 0.01) {
      this.drawFakeScreenCrack(ctx, scene.fakeCrack);
    }

    // 17. Frosted silicone studio squeegee desk-cleaning wipe wave
    if (scene.squeegee.active) {
      this.drawCandySqueegee(ctx, scene.squeegee, scene.elapsedMs, theme);
    }

    ctx.restore();
  }

  /**
   * Builds and caches the static studio tabletop on an offscreen canvas so per-frame
   * background rendering costs a single GPU blit:
   * - 'slate': Deep architectural matte charcoal stone with warm overhead softbox (Video 1 look)
   * - 'cream': Warm boutique ivory micro-cement / travertine patisserie table (Video 2 look)
   */
  private rebuildBackgroundCache(theme: StudioTheme): void {
    const key = `${this.width}x${this.height}@${this.dpr}:${theme}`;
    if (this.bgCache && this.bgCacheKey === key) return;
    if (typeof document === 'undefined') return;

    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(this.width * this.dpr));
    off.height = Math.max(1, Math.round(this.height * this.dpr));
    const bctx = off.getContext('2d');
    if (!bctx) return;

    const w = this.width;
    const h = this.height;
    bctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const rng = createStudioRng(theme === 'slate' ? 0x51a7e001 : 0xc2ea0002);

    if (theme === 'slate') {
      // Deep architectural charcoal slate stone with warm-neutral overhead studio softbox
      const baseGrad = bctx.createRadialGradient(
        w * 0.5,
        h * 0.44,
        Math.min(w, h) * 0.04,
        w * 0.5,
        h * 0.48,
        Math.max(w, h) * 0.78,
      );
      baseGrad.addColorStop(0, '#32353D');
      baseGrad.addColorStop(0.36, '#24262C');
      baseGrad.addColorStop(0.72, '#1A1C21');
      baseGrad.addColorStop(1, '#121317');
      bctx.fillStyle = baseGrad;
      bctx.fillRect(0, 0, w, h);

      // Soft organic matte slate mineral clouds (low contrast architectural stone texture)
      for (let i = 0; i < 24; i++) {
        const cx = rng() * w;
        const cy = rng() * h;
        const r = Math.max(w, h) * (0.09 + rng() * 0.18);
        const bright = i % 2 === 0;
        const cloud = bctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
        cloud.addColorStop(0, bright ? 'rgba(255, 252, 246, 0.028)' : 'rgba(6, 7, 10, 0.09)');
        cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
        bctx.fillStyle = cloud;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      }

      // Subtle architectural mineral quartz hairline veins
      bctx.save();
      bctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        bctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 250, 244, 0.032)' : 'rgba(180, 194, 220, 0.024)';
        bctx.lineWidth = 0.9 + rng() * 1.1;
        bctx.beginPath();
        let vx = rng() * w * 0.3;
        let vy = rng() * h;
        bctx.moveTo(vx, vy);
        for (let s = 0; s < 5; s++) {
          vx += w * (0.16 + rng() * 0.12);
          vy += (rng() - 0.5) * h * 0.24;
          bctx.lineTo(vx, vy);
        }
        bctx.stroke();
      }
      bctx.restore();

      // Fine matte ceramic/stone micro-grain specks
      for (let i = 0; i < 420; i++) {
        const gx = rng() * w;
        const gy = rng() * h;
        const gs = 0.7 + rng() * 1.25;
        bctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.035)' : 'rgba(0, 0, 0, 0.11)';
        bctx.fillRect(gx, gy, gs, gs);
      }

      // Warm overhead studio softbox keylight pool centered on hero stage
      const keyLight = bctx.createRadialGradient(
        w * 0.5,
        h * 0.43,
        10,
        w * 0.5,
        h * 0.45,
        Math.min(w, h) * 0.54,
      );
      keyLight.addColorStop(0, 'rgba(255, 248, 236, 0.075)');
      keyLight.addColorStop(0.55, 'rgba(232, 236, 250, 0.025)');
      keyLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bctx.fillStyle = keyLight;
      bctx.fillRect(0, 0, w, h);

      // Subtle architectural hairline vignette frame + discrete studio watermark
      bctx.fillStyle = 'rgba(255, 250, 244, 0.14)';
      bctx.font = '600 10px "Inter", "PingFang SC", system-ui, sans-serif';
      bctx.textAlign = 'right';
      bctx.textBaseline = 'bottom';
      bctx.fillText('CRISPY ATELIER · ASMR STUDIO', w - 20, h - 18);
    } else {
      // Warm boutique travertine / ivory micro-cement patisserie table (Video 2 aesthetic)
      const deskGrad = bctx.createRadialGradient(
        w * 0.48,
        h * 0.4,
        Math.min(w, h) * 0.05,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.82,
      );
      deskGrad.addColorStop(0, '#FAF7F2');
      deskGrad.addColorStop(0.52, '#F1ECE3');
      deskGrad.addColorStop(1, '#E2DBD0');
      bctx.fillStyle = deskGrad;
      bctx.fillRect(0, 0, w, h);

      // Soft warm plaster / micro-cement tonal clouds
      for (let i = 0; i < 22; i++) {
        const cx = rng() * w;
        const cy = rng() * h;
        const r = Math.max(w, h) * (0.08 + rng() * 0.17);
        const warm = i % 2 === 0;
        const cloud = bctx.createRadialGradient(cx, cy, r * 0.05, cx, cy, r);
        cloud.addColorStop(0, warm ? 'rgba(255, 255, 252, 0.24)' : 'rgba(176, 158, 138, 0.065)');
        cloud.addColorStop(1, 'rgba(255, 255, 255, 0)');
        bctx.fillStyle = cloud;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.fill();
      }

      // Whisper-subtle travertine stone mineral flecks
      for (let i = 0; i < 360; i++) {
        const gx = rng() * w;
        const gy = rng() * h;
        const gs = 0.7 + rng() * 1.2;
        bctx.fillStyle = i % 2 === 0 ? 'rgba(148, 132, 114, 0.065)' : 'rgba(255, 255, 255, 0.22)';
        bctx.fillRect(gx, gy, gs, gs);
      }

      // Warm morning window softbox reflection
      const sunPool = bctx.createRadialGradient(
        w * 0.48,
        h * 0.42,
        12,
        w * 0.5,
        h * 0.46,
        Math.min(w, h) * 0.58,
      );
      sunPool.addColorStop(0, 'rgba(255, 254, 248, 0.48)');
      sunPool.addColorStop(0.6, 'rgba(255, 250, 242, 0.12)');
      sunPool.addColorStop(1, 'rgba(255, 255, 255, 0)');
      bctx.fillStyle = sunPool;
      bctx.fillRect(0, 0, w, h);

      bctx.fillStyle = 'rgba(104, 92, 82, 0.22)';
      bctx.font = '600 10px "Inter", "PingFang SC", system-ui, sans-serif';
      bctx.textAlign = 'right';
      bctx.textBaseline = 'bottom';
      bctx.fillText('CRISPY ATELIER · ASMR STUDIO', w - 20, h - 18);
    }

    this.bgCache = off;
    this.bgCacheKey = key;
  }

  private drawStudioBackground(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    theme: StudioTheme,
  ): void {
    const expectedKey = `${this.width}x${this.height}@${this.dpr}:${theme}`;
    if (!this.bgCache || this.bgCacheKey !== expectedKey) {
      this.rebuildBackgroundCache(theme);
    }
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, this.width, this.height);
    } else {
      ctx.fillStyle = theme === 'cream' ? '#F3EEE6' : '#1E2025';
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Fever mode refined ambient color spotlights!
    if (scene.feverActive) {
      const t = scene.elapsedMs * 0.0022;
      const w = this.width;
      const h = this.height;
      const alphaScale = theme === 'slate' ? 0.2 : 0.24;
      const spots: Array<{ x: number; y: number; color: string; r: number }> = [
        {
          x: w * (0.25 + 0.14 * Math.cos(t)),
          y: h * (0.28 + 0.12 * Math.sin(t * 1.1)),
          color: `rgba(232, 114, 160, ${alphaScale})`,
          r: Math.max(w, h) * 0.44,
        },
        {
          x: w * (0.75 + 0.14 * Math.sin(t * 0.9)),
          y: h * (0.3 + 0.12 * Math.cos(t * 1.2)),
          color: `rgba(236, 188, 94, ${alphaScale})`,
          r: Math.max(w, h) * 0.44,
        },
        {
          x: w * (0.5 + 0.18 * Math.cos(t * 1.3 + 2)),
          y: h * (0.72 + 0.1 * Math.sin(t * 0.8)),
          color: `rgba(116, 206, 188, ${alphaScale})`,
          r: Math.max(w, h) * 0.46,
        },
      ];
      ctx.save();
      for (const s of spots) {
        const g = ctx.createRadialGradient(s.x, s.y, 10, s.x, s.y, s.r);
        g.addColorStop(0, s.color);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(-24, -24, w + 48, h + 48);
      }
      ctx.restore();
    }
  }

  /**
   * Renders persistent multi-lobed glossy jam/syrup/cream goo splats on the studio mat
   * with soft contact shadows and wet white highlight arcs.
   */
  private drawGooSplats(
    ctx: CanvasRenderingContext2D,
    splats: GooSplat[],
    theme: StudioTheme,
  ): void {
    if (splats.length === 0) return;

    for (let i = 0; i < splats.length; i++) {
      const s = splats[i];
      if (s.alpha <= 0.01 || s.radius <= 1) continue;

      const lobes = s.lobes && s.lobes.length >= 3 ? s.lobes : [1.05, 0.85, 1.1, 0.88, 1.06, 0.86, 1.02];
      const n = lobes.length;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rotation);
      ctx.globalAlpha = clamp(s.alpha, 0, 1);

      const traceSplat = () => {
        const pts: Point2D[] = [];
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          const r = s.radius * lobes[k];
          pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
        }
        ctx.beginPath();
        const last = pts[n - 1];
        const first = pts[0];
        ctx.moveTo((last.x + first.x) * 0.5, (last.y + first.y) * 0.5);
        for (let k = 0; k < n; k++) {
          const curr = pts[k];
          const next = pts[(k + 1) % n];
          ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) * 0.5, (curr.y + next.y) * 0.5);
        }
        ctx.closePath();
      };

      // Subtle glossy puddle contact shadow
      ctx.save();
      ctx.translate(1.5, 3.2);
      traceSplat();
      ctx.fillStyle = theme === 'slate' ? 'rgba(0, 0, 0, 0.36)' : withAlpha(shiftColor(s.color, -0.35), 0.18);
      ctx.fill();
      ctx.restore();

      // Rich juicy translucent puddle body
      traceSplat();
      const grad = ctx.createRadialGradient(
        -s.radius * 0.25,
        -s.radius * 0.25,
        s.radius * 0.08,
        0,
        0,
        s.radius * 1.15,
      );
      grad.addColorStop(0, shiftColor(s.highlightColor, 0.22));
      grad.addColorStop(0.45, s.color);
      grad.addColorStop(1, shiftColor(s.color, -0.15));
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp glossy rim around syrup puddle
      ctx.strokeStyle = withAlpha(s.highlightColor, 0.42);
      ctx.lineWidth = Math.max(1, s.radius * 0.045);
      ctx.stroke();

      // Wet studio softbox specular highlight arc + tiny gloss dot
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.lineWidth = Math.max(1.8, s.radius * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.56, Math.PI * 1.05, Math.PI * 1.5);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.beginPath();
      ctx.arc(-s.radius * 0.42, s.radius * 0.16, Math.max(1.5, s.radius * 0.08), 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Renders twist ambient halos behind the squishy:
   * - Black hole dreamy indigo-magenta-gold swirling gravity distortion
   * - Galaxy nebula additive stardust glow
   * - Sakura bloom drifting blossom halo
   * - Knock-prime golden acoustic harmonic rings
   */
  private drawTwistAmbientAuras(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
  ): void {
    const maxR = Math.max(rx, ry);
    const t = scene.elapsedMs * 0.001;

    // 1. Black hole swirling gravity ring distortion before supernova!
    if (scene.blackHolePulse > 0.01) {
      const p = clamp(scene.blackHolePulse, 0, 1.5);
      ctx.save();
      ctx.translate(cx, cy);

      const outerR = maxR * (1.55 + p * 0.75);
      const vortexGrad = ctx.createRadialGradient(0, 0, maxR * 0.18, 0, 0, outerR);
      vortexGrad.addColorStop(0, `rgba(45, 22, 112, ${clamp(0.55 * p, 0, 0.72)})`);
      vortexGrad.addColorStop(0.42, `rgba(176, 48, 224, ${clamp(0.38 * p, 0, 0.5)})`);
      vortexGrad.addColorStop(0.72, `rgba(255, 102, 178, ${clamp(0.24 * p, 0, 0.34)})`);
      vortexGrad.addColorStop(0.9, `rgba(255, 216, 102, ${clamp(0.18 * p, 0, 0.28)})`);
      vortexGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = vortexGrad;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fill();

      // Rotating luminous gravity lensing spiral arms
      const arms = 4;
      for (let i = 0; i < arms; i++) {
        ctx.save();
        ctx.rotate(t * (2.6 + p * 2.4) + (i / arms) * Math.PI * 2);
        const armGrad = ctx.createLinearGradient(0, 0, outerR * 0.9, 0);
        armGrad.addColorStop(0, 'rgba(255, 232, 148, 0.85)');
        armGrad.addColorStop(0.5, 'rgba(232, 116, 255, 0.52)');
        armGrad.addColorStop(1, 'rgba(104, 86, 255, 0)');
        ctx.strokeStyle = armGrad;
        ctx.lineWidth = Math.max(2.5, maxR * 0.065 * Math.min(1.2, p));
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, maxR * (0.88 + i * 0.14), 0, Math.PI * 0.85);
        ctx.stroke();
        ctx.restore();
      }

      // Orbiting stardust flecks sucked inward
      for (let i = 0; i < 12; i++) {
        const a = t * 3.2 + i * 0.55;
        const dist = maxR * (0.75 + ((1 - ((t * 0.7 + i * 0.17) % 1)) * 0.95));
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 240, 172, 0.85)' : 'rgba(255, 168, 236, 0.8)';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * dist, Math.sin(a) * dist, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 2. Galaxy nebula soft additive stardust halo
    if (scene.squishyDef.twist === 'galaxy_nebula') {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.88 + 0.12 * Math.sin(t * 2.2);
      const neb = ctx.createRadialGradient(0, 0, maxR * 0.3, 0, 0, maxR * 1.65 * pulse);
      neb.addColorStop(0, 'rgba(155, 130, 255, 0.24)');
      neb.addColorStop(0.5, 'rgba(255, 152, 224, 0.16)');
      neb.addColorStop(1, 'rgba(140, 230, 255, 0)');
      ctx.fillStyle = neb;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 1.65 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Sakura bloom dreamy rosy blossom halo
    if (scene.squishyDef.twist === 'sakura_bloom') {
      ctx.save();
      ctx.translate(cx, cy);
      const pulse = 0.92 + 0.08 * Math.sin(t * 2.0);
      const halo = ctx.createRadialGradient(0, 0, maxR * 0.35, 0, 0, maxR * 1.55 * pulse);
      halo.addColorStop(0, 'rgba(255, 174, 206, 0.28)');
      halo.addColorStop(0.6, 'rgba(255, 214, 230, 0.14)');
      halo.addColorStop(1, 'rgba(255, 240, 246, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 1.55 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Golden acoustic-prime aura when the player knocks to prime crispness!
    if (scene.knockPrimeCount > 0 && scene.phase !== 'shattered' && scene.phase !== 'kneading') {
      const primeLevel = Math.min(4, scene.knockPrimeCount);
      ctx.save();
      ctx.translate(cx, cy);
      const shimmer = 0.5 + 0.5 * Math.sin(t * 5.2);
      const auraR = maxR * (1.28 + primeLevel * 0.08);
      const goldGlow = ctx.createRadialGradient(0, 0, maxR * 0.65, 0, 0, auraR);
      goldGlow.addColorStop(0, `rgba(255, 220, 112, ${0.14 + primeLevel * 0.06})`);
      goldGlow.addColorStop(0.65, `rgba(255, 196, 86, ${0.08 + primeLevel * 0.04 * shimmer})`);
      goldGlow.addColorStop(1, 'rgba(255, 225, 130, 0)');
      ctx.fillStyle = goldGlow;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();

      // Delicate harmonic golden acoustic rings
      for (let i = 0; i < Math.min(3, primeLevel); i++) {
        const ringExpand = ((t * 0.9 + i * 0.33) % 1);
        const rX = rx * (1.04 + ringExpand * 0.32);
        const rY = ry * (1.04 + ringExpand * 0.32);
        ctx.strokeStyle = `rgba(255, 200, 74, ${(1 - ringExpand) * 0.52})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(0, 0, rX, rY, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Renders adorable pumping stubby bear legs & scurrying dust puffs underneath
   * the runaway gummy bear while it tries to escape across the desk!
   */
  private drawRunawayBearLegs(
    ctx: CanvasRenderingContext2D,
    bear: RunawayBearState,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    def: RenderSceneSnapshot['squishyDef'],
  ): void {
    const layer = def.layers[0];
    const legColor = layer ? layer.color : '#FFB347';
    const legRim = layer ? layer.rimColor : '#D47B1B';
    const phase = bear.legsPhase;

    // Trailing creamy cartoon dust puffs opposite movement direction
    const speed = Math.hypot(bear.vx, bear.vy);
    if (speed > 8) {
      const dirX = -bear.vx / speed;
      const dirY = -bear.vy / speed;
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const step = ((phase * 0.25 + i * 0.33) % 1);
        const px = cx + dirX * (rx * 0.45 + step * rx * 0.72) + Math.sin(phase + i * 2) * 6;
        const py = cy + ry * 0.84 + dirY * step * 18;
        const pr = (8 + i * 2.5) * (1 - step * 0.65);
        ctx.fillStyle = `rgba(255, 248, 240, ${(1 - step) * 0.78})`;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2, pr), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Two pumping stubby cartoon legs underneath the bear
    ctx.save();
    ctx.translate(cx, cy + ry * 0.78);
    const drawLeg = (side: -1 | 1, swing: number) => {
      ctx.save();
      ctx.translate(side * rx * 0.34, Math.max(0, -swing * 6));
      ctx.rotate(swing * 0.55);

      const legW = Math.max(10, rx * 0.22);
      const legH = Math.max(16, ry * 0.32);
      ctx.fillStyle = legColor;
      ctx.strokeStyle = legRim;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, legH * 0.45, legW * 0.55, legH * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cute tiny cream paw pad
      ctx.fillStyle = 'rgba(255, 245, 232, 0.85)';
      ctx.beginPath();
      ctx.ellipse(0, legH * 0.62, legW * 0.28, legH * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawLeg(-1, Math.sin(phase));
    drawLeg(1, Math.sin(phase + Math.PI));
    ctx.restore();
  }

  /**
   * Draws the lush, jiggly spring-mass Softbody Core with smooth quadratic splines,
   * CoreTexture internals, organic broken-shell dough marbling (`scene.marbleMix`),
   * and studio softbox highlights.
   */
  private drawSoftbodyCore(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    maskedForCracking = false,
    theme: StudioTheme = 'slate',
  ): void {
    const body: SoftbodyState = scene.softbody;
    const core: CoreSpec = scene.squishyDef.core;
    const nodes = body.nodes;
    if (!nodes || nodes.length < 3) return;

    // Compute dynamic centroid & bounding span of deformed nodes
    let sumX = 0;
    let sumY = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < nodes.length; i++) {
      const nd = nodes[i];
      sumX += nd.x;
      sumY += nd.y;
      if (nd.x < minX) minX = nd.x;
      if (nd.x > maxX) maxX = nd.x;
      if (nd.y < minY) minY = nd.y;
      if (nd.y > maxY) maxY = nd.y;
    }
    const cx = sumX / nodes.length;
    const cy = sumY / nodes.length;
    const spanRx = Math.max(20, (maxX - minX) * 0.5);
    const spanRy = Math.max(20, (maxY - minY) * 0.5);
    const maxR = Math.max(spanRx, spanRy);

    const traceSmoothSoftbody = (offsetX = 0, offsetY = 0) => {
      const n = nodes.length;
      const last = nodes[n - 1];
      const first = nodes[0];
      ctx.beginPath();
      ctx.moveTo((last.x + first.x) * 0.5 + offsetX, (last.y + first.y) * 0.5 + offsetY);
      for (let i = 0; i < n; i++) {
        const curr = nodes[i];
        const next = nodes[(i + 1) % n];
        ctx.quadraticCurveTo(
          curr.x + offsetX,
          curr.y + offsetY,
          (curr.x + next.x) * 0.5 + offsetX,
          (curr.y + next.y) * 0.5 + offsetY,
        );
      }
      ctx.closePath();
    };

    // 1. Soft studio contact shadow underneath the exposed core (skipped when masked inside shell)
    if (!maskedForCracking) {
      ctx.save();
      traceSmoothSoftbody(2, 11);
      ctx.fillStyle = theme === 'slate' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(64, 52, 44, 0.18)';
      ctx.fill();
      ctx.restore();
    }

    // 2. Clipped multi-layer edible cream/fruit-flesh/butter core
    ctx.save();
    traceSmoothSoftbody(0, 0);
    ctx.clip();

    // Base luscious volumetric gradient
    const baseGrad = ctx.createRadialGradient(
      cx - spanRx * 0.28,
      cy - spanRy * 0.3,
      maxR * 0.08,
      cx,
      cy + spanRy * 0.08,
      maxR * 1.15,
    );
    baseGrad.addColorStop(0, shiftColor(core.highlightColor, 0.28));
    baseGrad.addColorStop(0.32, core.highlightColor);
    baseGrad.addColorStop(0.72, core.color);
    baseGrad.addColorStop(1, core.secondaryColor);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(minX - 24, minY - 24, maxX - minX + 48, maxY - minY + 48);

    // Subtle organic subsurface warmth
    const subGlow = ctx.createRadialGradient(cx, cy, maxR * 0.05, cx, cy, maxR * 0.85);
    subGlow.addColorStop(0, withAlpha(shiftColor(core.highlightColor, 0.42), 0.34));
    subGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = subGlow;
    ctx.fillRect(minX - 24, minY - 24, maxX - minX + 48, maxY - minY + 48);

    // CoreTexture inner suspension details (jam/jelly/cream/pearls/foam/confetti)
    this.drawCoreTextureInternals(ctx, core, cx, cy, spanRx, spanRy, body.kneadProgress, scene.elapsedMs);

    // Organic shell-pigment marbling ribbons & embedded crushed crust flecks as you knead (Video 2 look!)
    const outerLayer = scene.squishyDef.layers[0];
    if (outerLayer && scene.marbleMix > 0.03) {
      this.drawDoughMarbling(
        ctx,
        outerLayer,
        cx,
        cy,
        spanRx,
        spanRy,
        clamp(scene.marbleMix, 0, 1),
        body.kneadProgress,
        scene.elapsedMs,
      );
    }

    // Tactile thumb press indentation shadow when actively kneading!
    if (scene.pointerDown && scene.pointerPos) {
      const px = scene.pointerPos.x;
      const py = scene.pointerPos.y;
      const indentR = Math.max(26, maxR * 0.44);
      const indent = ctx.createRadialGradient(px, py, 2, px, py, indentR);
      indent.addColorStop(0, withAlpha(shiftColor(core.secondaryColor, -0.4), 0.38));
      indent.addColorStop(0.55, withAlpha(core.secondaryColor, 0.14));
      indent.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = indent;
      ctx.beginPath();
      ctx.arc(px, py, indentR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glossy ridge around pressed finger dimple
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(px, py, indentR * 0.56, Math.PI * 0.85, Math.PI * 1.65);
      ctx.stroke();
    }

    // Diffused studio softbox specular reflection + subtle wet sheen
    ctx.fillStyle = 'rgba(255, 255, 255, 0.44)';
    ctx.beginPath();
    ctx.ellipse(
      cx - spanRx * 0.34,
      cy - spanRy * 0.34,
      spanRx * 0.24,
      spanRy * 0.095,
      -0.46,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.arc(cx - spanRx * 0.5, cy - spanRy * 0.14, Math.max(2.6, maxR * 0.045), 0, Math.PI * 2);
    ctx.fill();

    // Soft bottom-right studio bounce rim light
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = Math.max(2.5, maxR * 0.05);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, cy, spanRx * 0.78, spanRy * 0.76, 0, Math.PI * 0.12, Math.PI * 0.44);
    ctx.stroke();

    // Optional kawaii face (disabled for photorealistic catalog & DIY items)
    if (scene.squishyDef.kawaiiFace && !maskedForCracking) {
      const faceScale = clamp(Math.min(spanRx, spanRy) / 78, 0.55, 1.35);
      drawKawaiiFace(ctx, cx, cy + spanRy * 0.05, faceScale, scene.faceMood, scene.elapsedMs);
    }

    ctx.restore();

    // 3. Soft translucent wet edge rim stroke around unconstrained softbody contour
    if (!maskedForCracking) {
      ctx.save();
      traceSmoothSoftbody(0, 0);
      ctx.strokeStyle = withAlpha(shiftColor(core.highlightColor, 0.35), 0.54);
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.restore();
    }
  }

  /**
   * Blends organic painterly outer-shell pigment washes, fine folded marble veins,
   * and crushed crust flecks into the soft core as the player kneads (Video 2 look).
   */
  private drawDoughMarbling(
    ctx: CanvasRenderingContext2D,
    outerLayer: ShellLayerSpec,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    mix: number,
    kneadProgress: number,
    elapsedMs: number,
  ): void {
    const minR = Math.min(rx, ry);
    const phase = kneadProgress * 3.1 + elapsedMs * 0.00018;

    ctx.save();
    ctx.translate(cx, cy);

    // 1. Soft diffused marbled pigment clouds folded into the cream/pulp
    const cloudCount = 5;
    for (let c = 0; c < cloudCount; c++) {
      const a = c * 1.28 + phase * (c % 2 === 0 ? 0.35 : -0.28);
      const dist = minR * (0.16 + (c % 3) * 0.21);
      const ox = Math.cos(a) * dist * (rx / minR);
      const oy = Math.sin(a) * dist * (ry / minR);
      const cr = minR * (0.28 + (c % 3) * 0.08 + mix * 0.08);
      const col = c % 2 === 0 ? outerLayer.color : outerLayer.rimColor;
      const g = ctx.createRadialGradient(ox, oy, cr * 0.08, ox, oy, cr);
      g.addColorStop(0, withAlpha(col, clamp(mix * 0.28, 0, 0.32)));
      g.addColorStop(0.55, withAlpha(col, clamp(mix * 0.14, 0, 0.16)));
      g.addColorStop(1, withAlpha(col, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(ox, oy, cr * 1.22, cr * 0.72, a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Delicate organic folded marble veins (thin, soft, uneven — never a uniform pinwheel)
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const veinCount = 5;
    for (let r = 0; r < veinCount; r++) {
      const seedA = r * 1.37 + phase * (r % 2 === 0 ? 0.22 : -0.18);
      const startR = minR * (0.1 + (r % 3) * 0.12);
      const endR = minR * (0.52 + (r % 2) * 0.22);
      const sx = Math.cos(seedA) * startR * (rx / minR);
      const sy = Math.sin(seedA) * startR * (ry / minR);
      const c1x = Math.cos(seedA + 0.62) * (startR + endR) * 0.42 * (rx / minR);
      const c1y = Math.sin(seedA + 0.62) * (startR + endR) * 0.42 * (ry / minR);
      const c2x = Math.cos(seedA + 1.25) * endR * 0.78 * (rx / minR);
      const c2y = Math.sin(seedA + 1.25) * endR * 0.78 * (ry / minR);
      const ex = Math.cos(seedA + 1.65) * endR * (rx / minR);
      const ey = Math.sin(seedA + 1.65) * endR * (ry / minR);

      ctx.strokeStyle = withAlpha(
        r % 2 === 0 ? outerLayer.color : outerLayer.rimColor,
        clamp(mix * (0.18 + (r % 3) * 0.04), 0, 0.28),
      );
      ctx.lineWidth = Math.max(1.8, minR * (0.024 + (r % 3) * 0.011) * (0.7 + mix * 0.45));
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, ex, ey);
      ctx.stroke();
    }

    // 3. Crushed irregular crust / wax crumb nuggets clinging in the soft flesh
    const fleckCount = Math.min(20, Math.floor(5 + mix * 16));
    for (let i = 0; i < fleckCount; i++) {
      const a = i * 2.39996 + kneadProgress * 1.85;
      const dist = Math.sqrt((i + 0.6) / (fleckCount + 1)) * 0.78;
      const fx = Math.cos(a) * rx * dist;
      const fy = Math.sin(a) * ry * dist;
      const fw = 2.8 + (i % 4) * 1.9;
      const fh = 1.9 + (i % 3) * 1.3;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(a + i * 0.9);
      // Soft recessed micro-shadow beneath embedded crumb
      ctx.fillStyle = `rgba(18, 16, 20, ${clamp(mix * 0.26, 0, 0.26)})`;
      ctx.beginPath();
      ctx.ellipse(0.9, 1.3, fw * 0.55, fh * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle pale fractured wax cross-section lip
      ctx.fillStyle = `rgba(244, 240, 232, ${clamp(mix * 0.68, 0, 0.68)})`;
      ctx.beginPath();
      ctx.moveTo(-fw * 0.42 + 0.6, -fh * 0.28 + 0.7);
      ctx.lineTo(fw * 0.26 + 0.6, -fh * 0.48 + 0.7);
      ctx.lineTo(fw * 0.48 + 0.6, fh * 0.26 + 0.7);
      ctx.lineTo(-fw * 0.18 + 0.6, fh * 0.44 + 0.7);
      ctx.closePath();
      ctx.fill();
      // Outer shell pigment crust bit
      ctx.fillStyle = withAlpha(
        i % 3 === 0 ? outerLayer.rimColor : outerLayer.color,
        clamp(0.32 + mix * 0.58, 0, 0.88),
      );
      ctx.beginPath();
      ctx.moveTo(-fw * 0.52, -fh * 0.28);
      ctx.lineTo(fw * 0.18, -fh * 0.52);
      ctx.lineTo(fw * 0.52, fh * 0.22);
      ctx.lineTo(-fw * 0.22, fh * 0.48);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  private drawCoreTextureInternals(
    ctx: CanvasRenderingContext2D,
    core: CoreSpec,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    kneadProgress: number,
    elapsedMs: number,
  ): void {
    const t = elapsedMs * 0.001 + kneadProgress * 3.5;
    const minR = Math.min(rx, ry);
    ctx.save();
    ctx.translate(cx, cy);

    switch (core.texture) {
      case 'jam': {
        // Soft juicy fruit-pulp radial translucency & realistic suspended micro-seeds (Video 1 blueberry look!)
        for (let w = 0; w < 3; w++) {
          const wa = w * 2.09 + t * 0.18;
          const wr = minR * 0.34;
          const wx = Math.cos(wa) * wr * 0.52;
          const wy = Math.sin(wa) * wr * 0.52;
          const pulp = ctx.createRadialGradient(wx, wy, 2, wx, wy, minR * 0.54);
          pulp.addColorStop(0, withAlpha(core.gooColor, 0.22));
          pulp.addColorStop(1, withAlpha(core.gooColor, 0));
          ctx.fillStyle = pulp;
          ctx.beginPath();
          ctx.ellipse(wx, wy, minR * 0.56, minR * 0.36, wa, 0, Math.PI * 2);
          ctx.fill();
        }

        // Organic translucent fruit pulp seeds with tiny moist specular highlights
        const seedCol = withAlpha(shiftColor(core.secondaryColor, -0.52), 0.62);
        for (let i = 0; i < 22; i++) {
          const a = i * 2.39996 + kneadProgress * 1.4;
          const d = Math.sqrt((i + 1) / 23) * 0.74;
          const sx = Math.cos(a) * rx * d;
          const sy = Math.sin(a) * ry * d;
          ctx.fillStyle = seedCol;
          ctx.beginPath();
          ctx.ellipse(sx, sy, 2.4, 1.35, a, 0, Math.PI * 2);
          ctx.fill();
          if (i % 3 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
            ctx.beginPath();
            ctx.arc(sx - 0.8, sy - 0.7, 0.85, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        break;
      }

      case 'jelly': {
        // Crystal translucent air bubbles suspended inside bouncing jelly!
        for (let i = 0; i < 14; i++) {
          const a = i * 2.39996 + Math.sin(t + i) * 0.12;
          const d = 0.18 + ((i * 0.27) % 0.6);
          const bx = Math.cos(a) * rx * d;
          const by = Math.sin(a) * ry * d;
          const br = Math.max(2.5, minR * (0.04 + (i % 4) * 0.02));
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
          ctx.beginPath();
          ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.26, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'cream': {
        // Velvety whipped chantilly cream / molten butter spiral ribbons
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
        ctx.lineWidth = Math.max(6, minR * 0.15);
        ctx.lineCap = 'round';
        for (let ring = 0; ring < 2; ring++) {
          ctx.beginPath();
          const baseR = minR * (0.28 + ring * 0.28);
          ctx.arc(0, 0, baseR, t * 0.2 + ring * 1.4, t * 0.2 + ring * 1.4 + Math.PI * 1.2);
          ctx.stroke();
        }
        break;
      }

      case 'pearls': {
        // Plump chewy dark boba pearls floating in creamy jelly
        for (let i = 0; i < 12; i++) {
          const a = i * 2.39996 + kneadProgress * 1.6;
          const d = 0.2 + Math.sqrt((i + 1) / 13) * 0.55;
          const px = Math.cos(a) * rx * d;
          const py = Math.sin(a) * ry * d;
          const pr = Math.max(5.5, minR * 0.115);

          const bg = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr);
          bg.addColorStop(0, '#96613C');
          bg.addColorStop(0.5, '#3E2014');
          bg.addColorStop(1, '#1A0A06');
          ctx.fillStyle = bg;
          ctx.beginPath();
          ctx.arc(px, py, pr, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = 'rgba(255, 245, 234, 0.85)';
          ctx.beginPath();
          ctx.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'foam': {
        // Airy fluffy cloud bubbles
        const cols = core.particleColors.length > 0 ? core.particleColors : ['#FFD6E8', '#D6F5FF', '#FFF3C4'];
        for (let i = 0; i < 16; i++) {
          const a = i * 2.39996 + Math.cos(t * 0.6 + i) * 0.1;
          const d = Math.sqrt((i + 1) / 17) * 0.7;
          const fx = Math.cos(a) * rx * d;
          const fy = Math.sin(a) * ry * d;
          const fr = Math.max(6, minR * (0.1 + (i % 3) * 0.045));
          ctx.fillStyle = withAlpha(cols[i % cols.length], 0.34);
          ctx.beginPath();
          ctx.arc(fx, fy, fr, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'confetti': {
        // Metallic confetti & twinkling micro-stars suspended in glaze!
        const cols = core.particleColors.length > 0 ? core.particleColors : ['#FF6B9D', '#FFD166', '#4CE0B3', '#A78BFA'];
        for (let i = 0; i < 18; i++) {
          const a = i * 2.39996 + kneadProgress * 1.8;
          const d = Math.sqrt((i + 0.8) / 19) * 0.74;
          const sx = Math.cos(a) * rx * d;
          const sy = Math.sin(a) * ry * d;
          const col = cols[i % cols.length];
          if (i % 3 === 0) {
            drawStar4(ctx, sx, sy, Math.max(4, minR * 0.075), col);
          } else {
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(a + t * 0.4);
            ctx.fillStyle = col;
            ctx.fillRect(-4.5, -2.4, 9, 4.8);
            ctx.restore();
          }
        }
        break;
      }
    }
    ctx.restore();
  }

  /**
   * Renders the exposed wobbling Softbody Core (or nested inner shell layer) cleanly masked
   * inside the outer photorealistic sprite silhouette while the shell is partially cracked,
   * so fruit flesh / cream / nested layers never bleed outside the real fruit contour!
   */
  private drawExposedCoreUnderShell(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    rx: number,
    ry: number,
    spriteBundle: SpriteBundle | null,
    theme: StudioTheme,
    nextLayer: ShellLayerSpec | null = null,
  ): void {
    if (typeof document === 'undefined') return;

    const maxR = Math.max(rx, ry);
    const boxPad = Math.ceil(maxR * 1.38);
    const boxSize = boxPad * 2;
    const pixelSize = Math.max(32, Math.round(boxSize * this.dpr));

    if (!this.coreMaskCanvas) {
      this.coreMaskCanvas = document.createElement('canvas');
    }
    if (this.coreMaskCanvas.width !== pixelSize || this.coreMaskCanvas.height !== pixelSize) {
      this.coreMaskCanvas.width = pixelSize;
      this.coreMaskCanvas.height = pixelSize;
    }

    const mctx = this.coreMaskCanvas.getContext('2d');
    if (!mctx) return;

    mctx.save();
    mctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    mctx.clearRect(0, 0, boxSize, boxSize);

    // 1. Draw either the nested next shell layer OR the live jiggly softbody core centered at (boxPad, boxPad)
    mctx.save();
    if (nextLayer) {
      mctx.translate(boxPad, boxPad);
      // Fill full oversized ellipse first so any non-matching silhouette (e.g. pear guava) is completely covered
      const g = mctx.createRadialGradient(-rx * 0.25, -ry * 0.28, Math.min(rx, ry) * 0.08, 0, 0, maxR * 1.2);
      g.addColorStop(0, shiftColor(nextLayer.highlightColor, 0.22));
      g.addColorStop(0.55, nextLayer.color);
      g.addColorStop(1, nextLayer.rimColor);
      mctx.fillStyle = g;
      mctx.fillRect(-boxPad, -boxPad, boxSize, boxSize);

      // Subtle glossy highlight & interior detail
      drawShapeDetails(
        mctx,
        scene.squishyDef.shape,
        rx * 0.96,
        ry * 0.96,
        nextLayer,
        scene.faceMood,
        scene.elapsedMs,
        false,
      );
    } else {
      mctx.translate(boxPad - scene.softbody.cx, boxPad - scene.softbody.cy);
      this.drawSoftbodyCore(mctx, scene, true, theme);
    }
    mctx.restore();

    // 2. Mask cleanly to 96.8% of the photorealistic sprite silhouette (or dessert path)
    mctx.globalCompositeOperation = 'destination-in';
    mctx.save();
    mctx.translate(boxPad, boxPad);
    if (spriteBundle) {
      const maskScale = SPRITE_DRAW_SCALE * 0.968;
      mctx.drawImage(
        spriteBundle.image,
        -rx * maskScale,
        -ry * maskScale,
        rx * 2 * maskScale,
        ry * 2 * maskScale,
      );
    } else {
      traceDessertPath(mctx, scene.squishyDef.shape, rx * 0.97, ry * 0.97);
      mctx.fillStyle = '#000000';
      mctx.fill();
    }
    mctx.restore();
    mctx.globalCompositeOperation = 'source-over';
    mctx.restore();

    ctx.drawImage(this.coreMaskCanvas, -boxPad, -boxPad, boxSize, boxSize);
  }

  /**
   * Draws a single unbroken Voronoi ShellPlate at its shifted mosaic transform:
   * 1. Recessed overhang shadow cast strictly onto exposed interior flesh/cream along cracked edges
   * 2. Thick pale creamy fractured wax cross-section wall strictly along interior Voronoi seams
   *    (sprite stays unshifted relative to clip offset so ZERO white fringe pokes outside outer contour!)
   * 3. Photorealistic macro crust slice (or procedural shell layer for DIY / inner layers)
   */
  private drawShellPlate(
    ctx: CanvasRenderingContext2D,
    plate: ShellPlate,
    scene: RenderSceneSnapshot,
    rx: number,
    ry: number,
    activeLayer: ShellLayerSpec,
    layerIdx: number,
    peekColor: string,
    spriteBundle: SpriteBundle | null,
    localPx: number | null,
    localPy: number | null,
  ): void {
    const def = scene.squishyDef;
    const drawW = rx * 2 * SPRITE_DRAW_SCALE;
    const drawH = ry * 2 * SPRITE_DRAW_SCALE;
    const drawX = -rx * SPRITE_DRAW_SCALE;
    const drawY = -ry * SPRITE_DRAW_SCALE;

    ctx.save();
    ctx.translate(plate.centroid.x + plate.shiftX, plate.centroid.y + plate.shiftY);
    if (plate.shiftAngle !== 0) {
      ctx.rotate(plate.shiftAngle);
    }
    ctx.translate(-plate.centroid.x, -plate.centroid.y);

    if (spriteBundle) {
      const showFractureRim = plate.cracked || scene.brokenShellRatio > 0.001;

      // A. Recessed overhang drop shadow cast onto exposed interior filling
      // (clip polygon shifts by (+2.6, +5.0) while sprite shadow stays at (0,0) -> zero outside bleed!)
      if (spriteBundle.shadow && showFractureRim) {
        ctx.save();
        ctx.translate(2.6, 5.0);
        tracePolygonPoints(ctx, plate.points);
        ctx.clip();
        ctx.translate(-2.6, -5.0);
        ctx.globalAlpha = 0.5;
        ctx.drawImage(spriteBundle.shadow, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // B. Thick creamy-ivory fractured wax cross-section wall exclusively along interior crack edges!
      // (clip polygon shifts while waxBevel stays unshifted -> razor-clean outer fruit silhouette!)
      if (spriteBundle.waxBevel && showFractureRim) {
        ctx.save();
        ctx.translate(1.9, 2.7);
        tracePolygonPoints(ctx, plate.points);
        ctx.clip();
        ctx.translate(-1.9, -2.7);
        ctx.globalAlpha = 0.88;
        ctx.drawImage(spriteBundle.waxBevel, drawX, drawY, drawW, drawH);
        ctx.restore();

        // Subtle opposite-lip fractured wax rim catchlight
        ctx.save();
        ctx.translate(-0.9, -0.9);
        tracePolygonPoints(ctx, plate.points);
        ctx.clip();
        ctx.translate(0.9, 0.9);
        ctx.globalAlpha = 0.54;
        ctx.drawImage(spriteBundle.waxBevel, drawX, drawY, drawW, drawH);
        ctx.restore();
      }

      // C. Clipped photorealistic macro studio crust surface
      ctx.save();
      tracePolygonPoints(ctx, plate.points);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(spriteBundle.image, drawX, drawY, drawW, drawH);

      // Subtle thumb indentation shadow on plates under active finger press
      if (localPx !== null && localPy !== null && scene.pressPressure > 0.02) {
        const p = clamp(scene.pressPressure, 0, 1);
        const indentR = Math.max(24, Math.min(rx, ry) * (0.34 + p * 0.24));
        const dimple = ctx.createRadialGradient(localPx, localPy, 2, localPx, localPy, indentR);
        dimple.addColorStop(0, `rgba(0, 0, 0, ${0.28 * p})`);
        dimple.addColorStop(0.6, `rgba(0, 0, 0, ${0.09 * p})`);
        dimple.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = dimple;
        ctx.beginPath();
        ctx.arc(localPx, localPy, indentR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Etched hairline cracks within cracked plates
      if (scene.cracks.length > 0 && plate.cracked) {
        this.drawShellCracks(ctx, scene.cracks, layerIdx, peekColor, scene.pressPressure);
      }

      ctx.restore();
    } else {
      // Procedural DIY / nested inner-layer Voronoi plate rendering
      ctx.save();
      traceDessertPath(ctx, def.shape, rx, ry);
      ctx.clip();

      if (plate.cracked || scene.brokenShellRatio > 0.001) {
        // Overhang drop shadow
        ctx.save();
        ctx.translate(2.4, 4.8);
        tracePolygonPoints(ctx, plate.points);
        ctx.fillStyle = 'rgba(18, 12, 16, 0.34)';
        ctx.fill();
        ctx.restore();

        // Pale fractured wax thickness bevel
        ctx.save();
        ctx.translate(1.6, 2.5);
        tracePolygonPoints(ctx, plate.points);
        ctx.fillStyle = shiftColor(activeLayer.highlightColor, 0.56);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      tracePolygonPoints(ctx, plate.points);
      ctx.clip();
      drawShapeDetails(
        ctx,
        def.shape,
        rx,
        ry,
        activeLayer,
        scene.faceMood,
        scene.elapsedMs,
        false,
      );
      if (scene.cracks.length > 0 && plate.cracked) {
        this.drawShellCracks(ctx, scene.cracks, layerIdx, peekColor, scene.pressPressure);
      }
      ctx.restore();

      if (plate.cracked) {
        tracePolygonPoints(ctx, plate.points);
        ctx.strokeStyle = 'rgba(255, 252, 245, 0.65)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }

      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Renders an ultra-delicate artisanal cellophane / frosted patisserie sachet sheen
   * and minimal bakery label badge (Video 2 look for guava, butter toast & pistachio tart).
   */
  private drawBoutiquePouchOverlay(
    ctx: CanvasRenderingContext2D,
    def: SquishyDef,
    rx: number,
    ry: number,
    alpha: number,
    elapsedMs: number,
  ): void {
    if (alpha <= 0.02 || !def.pouchStyle || def.pouchStyle === 'none') return;

    const isFrosted = def.pouchStyle === 'frosted';
    const w = rx * 2.28;
    const h = ry * 2.26;
    const x = -w * 0.5;
    const y = -h * 0.5;
    const rad = Math.min(28, Math.min(w, h) * 0.14);
    const shimmer = 0.5 + 0.5 * Math.sin(elapsedMs * 0.0014);

    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    // Subtle translucent sachet envelope outline & surface sheen
    traceRoundedRect(ctx, x, y, w, h, rad);
    if (isFrosted) {
      const frost = ctx.createLinearGradient(x, y, x + w, y + h);
      frost.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
      frost.addColorStop(0.5, 'rgba(255, 252, 248, 0.05)');
      frost.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
      ctx.fillStyle = frost;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    // Crisp diagonal cellophane crinkle specular reflections
    ctx.save();
    traceRoundedRect(ctx, x, y, w, h, rad);
    ctx.clip();

    const sheenGrad = ctx.createLinearGradient(x, y, x + w * 0.85, y + h * 0.65);
    sheenGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    sheenGrad.addColorStop(0.36, `rgba(255, 255, 255, ${(isFrosted ? 0.16 : 0.22) * (0.85 + shimmer * 0.15)})`);
    sheenGrad.addColorStop(0.42, 'rgba(255, 255, 255, 0.03)');
    sheenGrad.addColorStop(0.68, 'rgba(255, 255, 255, 0.11)');
    sheenGrad.addColorStop(0.73, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(x, y, w, h);

    // Fine cellophane corner crease lines
    ctx.strokeStyle = isFrosted ? 'rgba(255, 255, 255, 0.26)' : 'rgba(255, 255, 255, 0.38)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, y + h * 0.18);
    ctx.lineTo(x + w * 0.28, y + h * 0.06);
    ctx.moveTo(x + w * 0.74, y + h * 0.93);
    ctx.lineTo(x + w * 0.92, y + h * 0.78);
    ctx.stroke();

    ctx.restore();

    // Minimalist Japanese-bakery cream sticker badge in lower-right corner
    if (def.badgeText) {
      ctx.save();
      ctx.font = '600 11px "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
      const labelW = ctx.measureText(def.badgeText).width + 20;
      const labelH = 24;
      const bx = x + w - labelW - 14;
      const by = y + h - labelH - 14;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      traceRoundedRect(ctx, bx, by, labelW, labelH, 6);
      ctx.fillStyle = 'rgba(252, 249, 242, 0.92)';
      ctx.fill();
      ctx.shadowColor = 'transparent';

      ctx.strokeStyle = 'rgba(46, 42, 38, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = '#2B2623';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(def.badgeText, bx + labelW * 0.5, by + labelH * 0.5 + 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * Renders the active photorealistic (or DIY procedural) crispy shell with:
   * - Seamless studio macro photography when intact
   * - Real piece-by-piece Voronoi mosaic plate cracking & peeling exposing the live
   *   contrasting soft core (or next nested shell layer) underneath with thick pale wax edges!
   */
  private drawMultiLayerShell(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    theme: StudioTheme,
  ): void {
    const def = scene.squishyDef;
    const layers = def.layers;
    if (!layers || layers.length === 0) return;

    const layerIdx = clamp(Math.floor(scene.activeLayerIndex), 0, layers.length - 1);
    const activeLayer: ShellLayerSpec = layers[layerIdx];
    const nextLayer: ShellLayerSpec | null = layerIdx + 1 < layers.length ? layers[layerIdx + 1] : null;
    const peekColor = nextLayer ? nextLayer.color : def.core.gooColor || def.core.color;

    const scaleX = safeNum(scene.wobbleScaleX, 1) || 1;
    const scaleY = safeNum(scene.wobbleScaleY, 1) || 1;
    const spriteBundle = layerIdx === 0 && !def.isCustom ? getSquishySpriteBundle(def.spriteUrl) : null;

    const hasCrackedPlates =
      scene.shellPlates.length > 0 &&
      (scene.brokenShellRatio > 0.001 || scene.shellPlates.some((p) => p.cracked || p.broken));

    const localPx =
      scene.pointerDown && scene.pointerPos ? (scene.pointerPos.x - cx) / scaleX : null;
    const localPy =
      scene.pointerDown && scene.pointerPos ? (scene.pointerPos.y - cy) / scaleY : null;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleY);

    // 1. Grounded studio macro photography contact shadow on the slate/cream tabletop
    ctx.save();
    if (spriteBundle?.shadow) {
      // Soft ambient outer shadow
      ctx.save();
      ctx.translate(0, ry * 0.12);
      ctx.scale(1.04, 0.94);
      ctx.globalAlpha = theme === 'slate' ? 0.44 : 0.2;
      ctx.drawImage(
        spriteBundle.shadow,
        -rx * SPRITE_DRAW_SCALE,
        -ry * SPRITE_DRAW_SCALE,
        rx * 2 * SPRITE_DRAW_SCALE,
        ry * 2 * SPRITE_DRAW_SCALE,
      );
      ctx.restore();

      // Tight contact occlusion shadow directly beneath object base
      ctx.save();
      ctx.translate(0, ry * 0.055);
      ctx.scale(1.01, 0.98);
      ctx.globalAlpha = theme === 'slate' ? 0.34 : 0.14;
      ctx.drawImage(
        spriteBundle.shadow,
        -rx * SPRITE_DRAW_SCALE,
        -ry * SPRITE_DRAW_SCALE,
        rx * 2 * SPRITE_DRAW_SCALE,
        ry * 2 * SPRITE_DRAW_SCALE,
      );
      ctx.restore();
    } else {
      ctx.translate(0, ry * 0.12);
      ctx.scale(1.03, 0.94);
      traceDessertPath(ctx, def.shape, rx, ry);
      ctx.fillStyle = theme === 'slate' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(66, 54, 46, 0.17)';
      ctx.fill();
    }
    ctx.restore();

    if (hasCrackedPlates) {
      // 2A. PROGRESSIVE VORONOI FRACTURE MODE:
      // Expose either the next nested shell layer OR the live wobbling soft filling cleanly masked inside the real silhouette!
      this.drawExposedCoreUnderShell(ctx, scene, rx, ry, spriteBundle, theme, nextLayer);

      // Draw every unbroken Voronoi shell plate at its shifted, cracking mosaic transform!
      for (let i = 0; i < scene.shellPlates.length; i++) {
        const plate = scene.shellPlates[i];
        if (plate.broken) continue;
        this.drawShellPlate(
          ctx,
          plate,
          scene,
          rx,
          ry,
          activeLayer,
          layerIdx,
          peekColor,
          spriteBundle,
          localPx,
          localPy,
        );
      }

      // Gently peel/fade artisanal wrap sheen as plates crack away
      if (layerIdx === 0 && def.pouchStyle && def.pouchStyle !== 'none') {
        const pouchAlpha = clamp(1 - scene.brokenShellRatio * 1.5, 0, 1);
        this.drawBoutiquePouchOverlay(ctx, def, rx, ry, pouchAlpha, scene.elapsedMs);
      }
    } else if (spriteBundle) {
      // 2B. INTACT PHOTOREALISTIC STUDIO HERO (100% seamless single drawImage!)
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        spriteBundle.image,
        -rx * SPRITE_DRAW_SCALE,
        -ry * SPRITE_DRAW_SCALE,
        rx * 2 * SPRITE_DRAW_SCALE,
        ry * 2 * SPRITE_DRAW_SCALE,
      );

      // Subtle thumb compression dimple when building initial press pressure
      if (localPx !== null && localPy !== null && scene.pressPressure > 0.01) {
        const p = clamp(scene.pressPressure, 0, 1);
        const indentR = Math.max(24, Math.min(rx, ry) * (0.34 + p * 0.22));
        const dimple = ctx.createRadialGradient(localPx, localPy, 2, localPx, localPy, indentR);
        dimple.addColorStop(0, `rgba(0, 0, 0, ${0.26 * p})`);
        dimple.addColorStop(0.6, `rgba(0, 0, 0, ${0.08 * p})`);
        dimple.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = dimple;
        ctx.beginPath();
        ctx.arc(localPx, localPy, indentR, 0, Math.PI * 2);
        ctx.fill();
      }

      // Initial hairline stress fractures before first plate detaches
      if (scene.cracks.length > 0) {
        this.drawShellCracks(ctx, scene.cracks, layerIdx, peekColor, scene.pressPressure);
      }
      ctx.restore();

      // Artisanal cellophane / frosted sachet wrap overlay (Video 2 boutique items)
      if (layerIdx === 0 && def.pouchStyle && def.pouchStyle !== 'none') {
        this.drawBoutiquePouchOverlay(ctx, def, rx, ry, 1, scene.elapsedMs);
      }
    } else {
      // 2C. PROCEDURAL STUDIO FALLBACK (DIY custom recipes & nested inner layers)
      if (nextLayer) {
        ctx.save();
        ctx.translate(0, Math.min(7, ry * 0.06));
        ctx.scale(0.985, 0.985);
        traceDessertPath(ctx, def.shape, rx, ry);
        ctx.fillStyle = nextLayer.color;
        ctx.fill();
        ctx.strokeStyle = withAlpha(nextLayer.rimColor, 0.65);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.restore();
      }

      drawShapeExteriorBack(ctx, def.shape, rx, ry, activeLayer, scene.elapsedMs, scene.faceMood);

      ctx.save();
      traceDessertPath(ctx, def.shape, rx, ry);
      ctx.clip();

      drawShapeDetails(
        ctx,
        def.shape,
        rx,
        ry,
        activeLayer,
        scene.faceMood,
        scene.elapsedMs,
        false,
      );

      if (localPx !== null && localPy !== null && scene.pressPressure > 0.01) {
        const p = clamp(scene.pressPressure, 0, 1);
        const indentR = Math.max(24, Math.min(rx, ry) * (0.34 + p * 0.24));
        const dimple = ctx.createRadialGradient(localPx, localPy, 2, localPx, localPy, indentR);
        dimple.addColorStop(0, withAlpha(shiftColor(activeLayer.rimColor, -0.4), 0.36 * p));
        dimple.addColorStop(0.55, withAlpha(shiftColor(activeLayer.rimColor, -0.2), 0.14 * p));
        dimple.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = dimple;
        ctx.beginPath();
        ctx.arc(localPx, localPy, indentR, 0, Math.PI * 2);
        ctx.fill();
      }

      if (scene.cracks.length > 0) {
        this.drawShellCracks(ctx, scene.cracks, layerIdx, peekColor, scene.pressPressure);
      }
      ctx.restore();

      ctx.save();
      traceDessertPath(ctx, def.shape, rx, ry);
      ctx.strokeStyle = withAlpha(activeLayer.rimColor, 0.62);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      drawShapeExteriorFront(ctx, def.shape, rx, ry, activeLayer, scene.elapsedMs, scene.faceMood);
    }

    ctx.restore();
  }

  /**
   * Renders tactile hairline cracks inside the shell:
   * - Subtle contrasting inner core peek widening under finger pressure
   * - Crisp pale wax/sugar fractured bevel highlight
   * - Sharp dark fissure core
   */
  private drawShellCracks(
    ctx: CanvasRenderingContext2D,
    cracks: CrackSegment[],
    activeLayerIndex: number,
    peekColor: string,
    pressPressure: number,
  ): void {
    const p = clamp(pressPressure, 0, 1);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < cracks.length; i++) {
      const c = cracks[i];
      if (c.layerIndex !== activeLayerIndex) continue;
      const alpha = clamp(c.alpha, 0.1, 1);
      const w = Math.max(0.8, c.width);

      // A. Next-layer / core flesh peek widening under thumb pressure
      if (p > 0.2 || w > 1.5) {
        ctx.strokeStyle = withAlpha(peekColor, alpha * (0.48 + p * 0.45));
        ctx.lineWidth = w + 1.5 + p * 1.8;
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.lineTo(c.x2, c.y2);
        ctx.stroke();
      }

      // B. Pale matte-white fractured wax bevel edge offset by (+1.1, +1.1)
      ctx.strokeStyle = `rgba(250, 246, 238, ${0.88 * alpha})`;
      ctx.lineWidth = Math.max(1.0, w * 0.8);
      ctx.beginPath();
      ctx.moveTo(c.x1 + 1.15, c.y1 + 1.15);
      ctx.lineTo(c.x2 + 1.15, c.y2 + 1.15);
      ctx.stroke();

      // C. Crisp dark fissure core
      ctx.strokeStyle = `rgba(26, 20, 24, ${0.84 * alpha})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draws a refined minimalist frosted circular pressure gauge around the finger
   * while squeezing (adapts seamlessly to dark slate & light cream studio themes).
   */
  private drawPressureRing(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    fallbackCx: number,
    fallbackCy: number,
    rx: number,
    ry: number,
    theme: StudioTheme,
  ): void {
    const p = clamp(scene.pressPressure, 0, 1);
    const px = scene.pointerPos ? scene.pointerPos.x : fallbackCx;
    const py = scene.pointerPos ? scene.pointerPos.y : fallbackCy;
    const radius = scene.pointerPos ? 32 + p * 5 : Math.max(rx, ry) * 1.08;

    ctx.save();
    ctx.translate(px, py);

    // Subtle frosted track
    ctx.strokeStyle = theme === 'slate' ? 'rgba(255, 255, 255, 0.22)' : 'rgba(42, 36, 32, 0.16)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Champagne-gold to berry-rose studio tension arc
    const startA = -Math.PI * 0.5;
    const endA = startA + Math.PI * 2 * p;
    const arcGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
    if (p < 0.72) {
      arcGrad.addColorStop(0, '#E8C589');
      arcGrad.addColorStop(1, '#E2849F');
    } else {
      arcGrad.addColorStop(0, '#F5D89B');
      arcGrad.addColorStop(0.55, '#EB6E92');
      arcGrad.addColorStop(1, '#FFF9EC');
    }
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA, endA);
    ctx.stroke();

    // Crisp luminous dot at arc tip
    const tipX = Math.cos(endA) * radius;
    const tipY = Math.sin(endA) * radius;
    ctx.fillStyle = '#FFFDF8';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 2.8 + p * 1.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Renders plump scurrying custard ducklings with orange beaks, rosy cheeks,
   * tiny flapping wings, hopping contact shadows, and comic "嘎!" bubbles!
   */
  private drawDucklings(
    ctx: CanvasRenderingContext2D,
    ducklings: DucklingEntity[],
    elapsedMs: number,
  ): void {
    for (let i = 0; i < ducklings.length; i++) {
      const d = ducklings[i];
      const sc = Math.max(0.35, safeNum(d.scale, 1));
      const hop = Math.abs(Math.sin(d.hopPhase)) * 9 * sc;
      const facing = d.vx < -2 ? -1 : 1;
      const r = 17 * sc;

      ctx.save();
      ctx.translate(d.x, d.y);

      // Soft contact shadow shrinking slightly as duck hops
      const shadowScale = 1 - hop / (36 * sc);
      ctx.fillStyle = 'rgba(176, 128, 120, 0.22)';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.72, r * 0.9 * shadowScale, r * 0.34 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      // Hopping duck body
      ctx.save();
      ctx.translate(0, -hop);
      ctx.rotate(clamp(d.angle, -0.35, 0.35) * 0.45);
      ctx.scale(facing, 1);

      // Cute tiny orange feet peeking below
      ctx.fillStyle = '#FF8C32';
      const footSwing = Math.sin(d.hopPhase * 2) * 3 * sc;
      ctx.beginPath();
      ctx.ellipse(-r * 0.24 + footSwing, r * 0.62, r * 0.22, r * 0.11, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.22 - footSwing, r * 0.62, r * 0.22, r * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      // Plump custard-yellow duck body
      const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 1.15);
      bodyGrad.addColorStop(0, '#FFF8C4');
      bodyGrad.addColorStop(0.45, d.color || '#FFE066');
      bodyGrad.addColorStop(1, '#F2B729');
      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, r * 0.18, r * 0.95, r * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute upturned tail tuft
      ctx.beginPath();
      ctx.moveTo(-r * 0.85, r * 0.14);
      ctx.quadraticCurveTo(-r * 1.24, -r * 0.18, -r * 0.92, -r * 0.24);
      ctx.quadraticCurveTo(-r * 0.68, -r * 0.05, -r * 0.72, r * 0.26);
      ctx.closePath();
      ctx.fill();

      // Round chubby duck head
      ctx.beginPath();
      ctx.arc(r * 0.32, -r * 0.36, r * 0.66, 0, Math.PI * 2);
      ctx.fill();

      // Cute tiny top feather tuft
      ctx.strokeStyle = '#F2B729';
      ctx.lineWidth = Math.max(2, 2.4 * sc);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(r * 0.22, -r * 0.98);
      ctx.quadraticCurveTo(r * 0.12, -r * 1.26, r * 0.34, -r * 1.16);
      ctx.stroke();

      // Tiny flapping wing (flaps faster when squeaking!)
      const wingFlap =
        d.squeakTimer > 0
          ? Math.sin(elapsedMs * 0.045 + d.id) * 0.55
          : Math.sin(d.hopPhase * 1.5) * 0.24;
      ctx.save();
      ctx.translate(-r * 0.12, r * 0.1);
      ctx.rotate(-0.2 + wingFlap);
      ctx.fillStyle = '#FFD147';
      ctx.strokeStyle = '#E5A21A';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(-r * 0.1, r * 0.1, r * 0.44, r * 0.25, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Plump tangerine beak
      ctx.fillStyle = '#FF7E26';
      ctx.beginPath();
      ctx.ellipse(r * 0.94, -r * 0.28, r * 0.34, r * 0.18, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 224, 180, 0.6)';
      ctx.beginPath();
      ctx.ellipse(r * 0.9, -r * 0.34, r * 0.14, r * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy button eye + catchlight
      ctx.fillStyle = '#3B232B';
      ctx.beginPath();
      ctx.arc(r * 0.56, -r * 0.46, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(r * 0.6, -r * 0.5, r * 0.055, 0, Math.PI * 2);
      ctx.fill();

      // Rosy kawaii cheek blush
      ctx.fillStyle = 'rgba(255, 118, 152, 0.52)';
      ctx.beginPath();
      ctx.ellipse(r * 0.44, -r * 0.24, r * 0.18, r * 0.1, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy studio highlight pill on head
      ctx.fillStyle = 'rgba(255, 255, 255, 0.68)';
      ctx.beginPath();
      ctx.ellipse(r * 0.16, -r * 0.68, r * 0.2, r * 0.09, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Cute comic "嘎!" speech bubble when poked/squeaking!
      if (d.squeakTimer > 0) {
        const pop = Math.min(1, d.squeakTimer * 4);
        ctx.save();
        ctx.translate(facing * r * 0.6, -hop - r * 1.48);
        ctx.scale(pop, pop);

        const bw = 34;
        const bh = 22;
        traceRoundedRect(ctx, -bw * 0.5, -bh * 0.5, bw, bh, 10);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#FF7E5F';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Tiny speech pointer tail
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.moveTo(-4, bh * 0.46);
        ctx.lineTo(0, bh * 0.78);
        ctx.lineTo(5, bh * 0.46);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#FF5E7E';
        ctx.font = '800 12px "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('嘎!', 0, 0.5);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  /**
   * Renders 2.5D shell shards (either settled flat on the studio table or flying & tumbling
   * in mid-air with simulated 3D tilt squash, visible pale fractured wax thickness bevel,
   * photorealistic sprite UV texture mapping, and dynamic height drop shadow).
   */
  private drawShards(
    ctx: CanvasRenderingContext2D,
    shards: ShardPolygon[],
    settledOnly: boolean,
    elapsedMs: number,
    theme: StudioTheme,
  ): void {
    if (shards.length === 0) return;

    for (let i = 0; i < shards.length; i++) {
      const s = shards[i];
      if (s.settled !== settledOnly) continue;
      if (s.alpha <= 0.02 || !s.points || s.points.length < 3) continue;

      const sc = Math.max(0.2, safeNum(s.scale, 1));
      const tiltCos = settledOnly ? 1 : Math.cos(s.tilt);
      const tiltSin = settledOnly ? 0 : Math.sin(s.tilt);
      // Keep minimum squash thickness so shard never vanishes edge-on
      const squashY = settledOnly ? 1 : (tiltCos >= 0 ? 1 : -1) * Math.max(0.18, Math.abs(tiltCos));
      const isUnderside = !settledOnly && tiltCos < 0;

      // Simulated height above studio table for dynamic drop shadow
      const speed = Math.hypot(s.vx, s.vy);
      const lift = settledOnly ? 2.5 : clamp(5 + Math.abs(tiltSin) * 14 + speed * 0.028, 4, 28);

      const bundle =
        s.spriteUrl && s.sourceCentroid && s.sourceRx && s.sourceRy
          ? getSquishySpriteBundle(s.spriteUrl)
          : null;

      const tracePoly = () => {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let k = 1; k < s.points.length; k++) {
          ctx.lineTo(s.points[k].x, s.points[k].y);
        }
        ctx.closePath();
      };

      const bevelDepth = settledOnly ? 2.6 : 2.8 + Math.abs(tiltSin) * 3.8;
      const bevelDir = tiltSin >= 0 ? 1 : -1;

      ctx.save();
      ctx.globalAlpha = clamp(s.alpha, 0, 1);

      if (bundle && s.sourceCentroid && s.sourceRx && s.sourceRy) {
        const spX = -s.sourceCentroid.x - s.sourceRx * SPRITE_DRAW_SCALE;
        const spY = -s.sourceCentroid.y - s.sourceRy * SPRITE_DRAW_SCALE;
        const spW = s.sourceRx * 2 * SPRITE_DRAW_SCALE;
        const spH = s.sourceRy * 2 * SPRITE_DRAW_SCALE;

        // 1. Pixel-exact drop shadow on studio tabletop (zero empty square corners!)
        if (bundle.shadow) {
          ctx.save();
          ctx.translate(s.x + lift * 0.36, s.y + lift * 0.72);
          ctx.rotate(s.angle);
          ctx.scale(sc, sc * Math.max(0.28, Math.abs(squashY)));
          tracePoly();
          ctx.clip();
          ctx.globalAlpha *= theme === 'slate' ? (settledOnly ? 0.44 : 0.3) : (settledOnly ? 0.2 : 0.14);
          ctx.drawImage(bundle.shadow, spX, spY, spW, spH);
          ctx.restore();
        }

        // 2. Main textured 2.5D shard body
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.scale(sc, sc * squashY);

        // Thick creamy fractured wax/candy 3D edge bevel (gently shaded so it never looks like flat white paper)
        if (bundle.waxBevel) {
          ctx.save();
          ctx.translate(0, bevelDir * bevelDepth);
          tracePoly();
          ctx.clip();
          ctx.globalAlpha *= 0.86;
          ctx.drawImage(bundle.waxBevel, spX, spY, spW, spH);
          if (bundle.shadow && bevelDir > 0) {
            ctx.globalAlpha *= 0.24;
            ctx.drawImage(bundle.shadow, spX, spY, spW, spH);
          }
          ctx.restore();
        }

        // Textured top crust face (or translucent creamy-tinted 3D-shaded wax underside when flipped mid-air!)
        ctx.save();
        tracePoly();
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(bundle.image, spX, spY, spW, spH);

        if (isUnderside && bundle.waxBevel) {
          // Translucent pale-ivory dipped wax inner surface allowing subtle outer pigment bleed-through
          ctx.save();
          ctx.globalAlpha *= 0.56;
          ctx.drawImage(bundle.waxBevel, spX, spY, spW, spH);
          ctx.restore();

          if (bundle.shadow) {
            ctx.save();
            ctx.globalAlpha *= clamp(0.14 + Math.abs(tiltSin) * 0.18, 0.14, 0.34);
            ctx.drawImage(bundle.shadow, spX, spY, spW, spH);
            ctx.restore();
          }
        } else if (!settledOnly && bundle.waxBevel) {
          // Alpha-exact studio catchlight shimmer locked strictly inside the real fruit silhouette
          const glossBoost = s.material === 'ice' || s.material === 'sugar' ? 0.24 : 0.12;
          const glint = clamp(Math.abs(Math.sin(s.tilt * 2 + elapsedMs * 0.002)) * glossBoost, 0, 0.24);
          if (glint > 0.02) {
            ctx.save();
            ctx.globalAlpha *= glint;
            ctx.drawImage(bundle.waxBevel, spX, spY, spW, spH);
            ctx.restore();
          }
        }
        ctx.restore();

        ctx.restore();
        ctx.restore();
        continue;
      }

      // Procedural fallback for DIY / nested inner-layer / fever mini-candy shards
      // 1. Drop shadow offset by simulated height above table
      ctx.save();
      ctx.translate(s.x + lift * 0.36, s.y + lift * 0.72);
      ctx.rotate(s.angle);
      ctx.scale(sc, sc * Math.max(0.28, Math.abs(squashY)));
      tracePoly();
      ctx.fillStyle =
        theme === 'slate'
          ? settledOnly
            ? 'rgba(0, 0, 0, 0.42)'
            : 'rgba(0, 0, 0, 0.28)'
          : settledOnly
            ? 'rgba(66, 54, 46, 0.18)'
            : 'rgba(66, 54, 46, 0.12)';
      ctx.fill();
      ctx.restore();

      // 2. Main 2.5D shard body
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.scale(sc, sc * squashY);

      // Visible pale creamy fractured wax 3D thickness edge bevel!
      ctx.save();
      ctx.translate(0, bevelDir * bevelDepth);
      tracePoly();
      ctx.fillStyle = shiftColor(s.highlightColor, 0.52);
      ctx.fill();
      ctx.restore();

      // Shard face (warmer creamy underside when flipped upside-down in mid-air!)
      tracePoly();
      const faceBase = isUnderside ? shiftColor(s.highlightColor, 0.38) : s.color;
      const faceHi = isUnderside ? '#FAF6EE' : s.highlightColor;
      const fg = ctx.createLinearGradient(-16, -16, 16, 16);
      fg.addColorStop(0, faceHi);
      fg.addColorStop(0.55, faceBase);
      fg.addColorStop(1, s.rimColor);
      ctx.fillStyle = fg;
      ctx.fill();

      // Crisp broken wax/sugar facet rim stroke
      ctx.strokeStyle = isUnderside
        ? 'rgba(255, 255, 255, 0.72)'
        : 'rgba(250, 246, 238, 0.52)';
      ctx.lineWidth = 1.1;
      ctx.stroke();

      // Studio light glint flashing across tumbling glossy candy/ice/sugar shards
      const glossBoost = s.material === 'ice' || s.material === 'sugar' ? 0.55 : 0.3;
      const glint = settledOnly
        ? 0.18
        : clamp(Math.abs(Math.sin(s.tilt * 2 + elapsedMs * 0.002)) * glossBoost, 0.1, 0.6);
      ctx.fillStyle = `rgba(255, 255, 255, ${glint})`;
      ctx.beginPath();
      ctx.moveTo(s.points[0].x * 0.75, s.points[0].y * 0.75);
      ctx.lineTo(s.points[1].x * 0.75, s.points[1].y * 0.75);
      ctx.lineTo((s.points[0].x + s.points[2].x) * 0.2, (s.points[0].y + s.points[2].y) * 0.2);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
      ctx.restore();
    }
  }

  /**
   * Renders all 9 SparkleParticle shapes including iridescent helium bubbles,
   * spinning gold candy coins, sakura petals, and readable pastel-gold fortune slips!
   */
  private drawParticles(
    ctx: CanvasRenderingContext2D,
    particles: SparkleParticle[],
    elapsedMs: number,
  ): void {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      if (p.life <= 0 || p.maxLife <= 0) continue;
      const life01 = clamp(p.life / p.maxLife, 0, 1);
      const fade = life01 < 0.2 ? life01 / 0.2 : 1;
      const size = Math.max(1.5, safeNum(p.size, 6));

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.globalAlpha = clamp(fade, 0, 1);

      switch (p.shape) {
        case 'bubble': {
          // Iridescent soap / helium bubble with rainbow fresnel rim & crisp window specular dot!
          const pulse = p.poppable ? 1 + 0.05 * Math.sin(elapsedMs * 0.006 + i) : 1;
          const br = size * pulse;

          const bGrad = ctx.createRadialGradient(-br * 0.3, -br * 0.3, br * 0.1, 0, 0, br);
          bGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
          bGrad.addColorStop(0.62, withAlpha(p.color || '#FF99C8', 0.12));
          bGrad.addColorStop(0.84, 'rgba(136, 238, 255, 0.36)');
          bGrad.addColorStop(0.95, 'rgba(255, 162, 232, 0.56)');
          bGrad.addColorStop(1, 'rgba(255, 240, 170, 0.68)');
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(0, 0, br, 0, Math.PI * 2);
          ctx.fill();

          // Iridescent outer rim stroke
          const rimGrad = ctx.createLinearGradient(-br, -br, br, br);
          rimGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
          rimGrad.addColorStop(0.35, 'rgba(255, 170, 232, 0.85)');
          rimGrad.addColorStop(0.7, 'rgba(132, 236, 255, 0.88)');
          rimGrad.addColorStop(1, 'rgba(255, 234, 152, 0.88)');
          ctx.strokeStyle = rimGrad;
          ctx.lineWidth = Math.max(1.4, br * 0.1);
          ctx.stroke();

          // Crisp curved top-left window highlight + tiny dot
          ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
          ctx.beginPath();
          ctx.ellipse(-br * 0.34, -br * 0.34, br * 0.26, br * 0.13, -0.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(br * 0.3, br * 0.34, Math.max(1.4, br * 0.09), 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'slip': {
          // Cute pastel-gold fortune ribbon tag with bold crisp Chinese label!
          const gentleTilt = Math.sin(p.rotation) * 0.16;
          ctx.rotate(gentleTilt);

          const text = p.label ?? '暴富+1';
          const fontSize = Math.max(11, Math.min(15, size * 0.95));
          ctx.font = `800 ${fontSize}px "PingFang SC", "Noto Sans SC", system-ui, sans-serif`;
          const textW = ctx.measureText(text).width;
          const tagW = Math.max(58, textW + 22);
          const tagH = Math.max(24, fontSize + 11);

          // Soft ribbon drop shadow
          ctx.save();
          ctx.translate(1.5, 3);
          traceRoundedRect(ctx, -tagW * 0.5, -tagH * 0.5, tagW, tagH, 8);
          ctx.fillStyle = 'rgba(168, 118, 42, 0.22)';
          ctx.fill();
          ctx.restore();

          // Pastel-gold fortune ribbon gradient body
          traceRoundedRect(ctx, -tagW * 0.5, -tagH * 0.5, tagW, tagH, 8);
          const tagGrad = ctx.createLinearGradient(-tagW * 0.5, -tagH * 0.5, tagW * 0.5, tagH * 0.5);
          tagGrad.addColorStop(0, '#FFFDF0');
          tagGrad.addColorStop(0.45, '#FFEBA0');
          tagGrad.addColorStop(1, '#FFD25A');
          ctx.fillStyle = tagGrad;
          ctx.fill();

          ctx.strokeStyle = '#D9941A';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          // Tiny decorative gold rivet dots on ribbon ends
          ctx.fillStyle = '#D9941A';
          ctx.beginPath();
          ctx.arc(-tagW * 0.5 + 6, 0, 2, 0, Math.PI * 2);
          ctx.arc(tagW * 0.5 - 6, 0, 2, 0, Math.PI * 2);
          ctx.fill();

          // Bold warm-crimson fortune slip typography
          ctx.fillStyle = '#9E3118';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, 0, 0.5);
          break;
        }

        case 'coin': {
          // Spinning 24K gold candy coin with 3D edge thickness & shine
          const spinCos = Math.cos(p.rotation * 2.2);
          const sx = Math.max(0.18, Math.abs(spinCos));
          const r = size * 1.05;

          // Extruded 3D gold rim thickness
          ctx.fillStyle = '#C98912';
          ctx.beginPath();
          ctx.ellipse(spinCos >= 0 ? -2.2 : 2.2, 0, r * sx, r, 0, 0, Math.PI * 2);
          ctx.fill();

          // Coin face
          const cg = ctx.createLinearGradient(-r * sx, -r, r * sx, r);
          cg.addColorStop(0, '#FFF9CC');
          cg.addColorStop(0.45, p.color || '#FFD54F');
          cg.addColorStop(1, '#E09F18');
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.ellipse(0, 0, r * sx, r, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#B8780C';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Inner embossed ring & tiny star/yen gleam
          if (sx > 0.35) {
            ctx.strokeStyle = 'rgba(255, 252, 224, 0.72)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.ellipse(0, 0, r * sx * 0.68, r * 0.68, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          break;
        }

        case 'petal': {
          // Soft notched pink cherry-blossom sakura petal fluttering gently
          ctx.rotate(p.rotation);
          const flutter = 0.65 + 0.35 * Math.cos(p.rotation * 1.8);
          ctx.scale(1, flutter);
          const pr = size * 1.25;
          const pg = ctx.createLinearGradient(0, -pr, 0, pr);
          pg.addColorStop(0, '#FFF0F6');
          pg.addColorStop(0.55, p.color || '#FFB7D5');
          pg.addColorStop(1, '#FF80AB');
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.moveTo(0, pr * 0.8);
          ctx.bezierCurveTo(-pr * 0.85, pr * 0.2, -pr * 0.75, -pr * 0.85, -pr * 0.16, -pr * 0.9);
          ctx.lineTo(0, -pr * 0.55);
          ctx.lineTo(pr * 0.16, -pr * 0.9);
          ctx.bezierCurveTo(pr * 0.75, -pr * 0.85, pr * 0.85, pr * 0.2, 0, pr * 0.8);
          ctx.closePath();
          ctx.fill();
          break;
        }

        case 'pearl': {
          // Glossy boba/sugar pearl with caramel depth & crisp specular glint
          const pr = size * 1.05;
          const pg = ctx.createRadialGradient(-pr * 0.3, -pr * 0.3, pr * 0.1, 0, 0, pr);
          pg.addColorStop(0, shiftColor(p.color || '#6B3A24', 0.48));
          pg.addColorStop(0.5, p.color || '#3D1E12');
          pg.addColorStop(1, shiftColor(p.color || '#3D1E12', -0.35));
          ctx.fillStyle = pg;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
          ctx.beginPath();
          ctx.arc(-pr * 0.3, -pr * 0.3, pr * 0.26, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'heart': {
          ctx.rotate(p.rotation);
          drawHeart(ctx, size * 1.15);
          ctx.fillStyle = p.color;
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
          ctx.beginPath();
          ctx.arc(-size * 0.36, -size * 0.28, size * 0.2, 0, Math.PI * 2);
          ctx.fill();
          break;
        }

        case 'star': {
          ctx.rotate(p.rotation);
          drawStar4(ctx, 0, 0, size * 1.35, p.color);
          drawStar4(ctx, 0, 0, size * 0.65, '#FFFFFF');
          break;
        }

        case 'confetti': {
          ctx.rotate(p.rotation);
          const tumble = 0.28 + 0.72 * Math.abs(Math.cos(p.rotation * 2.1));
          ctx.fillStyle = p.color;
          ctx.fillRect(-size * 0.85, -size * 0.42 * tumble, size * 1.7, size * 0.84 * tumble);
          break;
        }

        case 'circle':
        default: {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, size, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(-size * 0.3, -size * 0.3, size * 0.3, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
  }

  /**
   * Renders glossy bouncing Fever Mode mini-candies ready for rapid swipe-shatter!
   */
  private drawFeverCandies(
    ctx: CanvasRenderingContext2D,
    candies: FeverCandy[],
    elapsedMs: number,
  ): void {
    for (let i = 0; i < candies.length; i++) {
      const c = candies[i];
      const r = Math.max(10, safeNum(c.radius, 22));

      if (c.popped) {
        if (c.popAnim <= 0.01) continue;
        const p = clamp(c.popAnim, 0, 1);
        const expand = 1 + (1 - p) * 1.35;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.globalAlpha = p;
        ctx.strokeStyle = c.highlightColor || '#FFFFFF';
        ctx.lineWidth = 3.5 * p;
        ctx.beginPath();
        ctx.arc(0, 0, r * expand, 0, Math.PI * 2);
        ctx.stroke();

        // Crisp pop burst ticks
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + c.rotation;
          ctx.strokeStyle = k % 2 === 0 ? c.coreColor : '#FFF9C4';
          ctx.lineWidth = 2.6 * p;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * r * (0.7 + (1 - p) * 0.8), Math.sin(a) * r * (0.7 + (1 - p) * 0.8));
          ctx.lineTo(Math.cos(a) * r * (1.1 + (1 - p) * 1.2), Math.sin(a) * r * (1.1 + (1 - p) * 1.2));
          ctx.stroke();
        }
        ctx.restore();
        continue;
      }

      ctx.save();
      ctx.translate(c.x, c.y);

      // Soft contact shadow
      ctx.fillStyle = 'rgba(176, 118, 140, 0.2)';
      ctx.beginPath();
      ctx.ellipse(2, r * 0.85, r * 0.82, r * 0.28, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(c.rotation + Math.sin(elapsedMs * 0.005 + c.id) * 0.06);

      const traceCandy = () => {
        ctx.beginPath();
        if (c.shape === 'pill') {
          traceRoundedRect(ctx, -r * 1.25, -r * 0.72, r * 2.5, r * 1.44, r * 0.72);
        } else if (c.shape === 'gem') {
          ctx.moveTo(0, -r * 1.12);
          ctx.lineTo(r * 0.92, -r * 0.22);
          ctx.lineTo(r * 0.68, r * 0.95);
          ctx.lineTo(-r * 0.68, r * 0.95);
          ctx.lineTo(-r * 0.92, -r * 0.22);
          ctx.closePath();
        } else if (c.shape === 'star') {
          const inner = r * 0.56;
          for (let k = 0; k < 10; k++) {
            const a = (k * Math.PI) / 5 - Math.PI / 2;
            const d = k % 2 === 0 ? r * 1.15 : inner;
            const px = Math.cos(a) * d;
            const py = Math.sin(a) * d;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else {
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.closePath();
        }
      };

      traceCandy();
      const cg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.2);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.28, c.highlightColor || shiftColor(c.color, 0.35));
      cg.addColorStop(0.72, c.color);
      cg.addColorStop(1, shiftColor(c.color, -0.18));
      ctx.fillStyle = cg;
      ctx.fill();

      // Glowing contrasting core preview dot inside translucent candy!
      ctx.fillStyle = withAlpha(c.coreColor, 0.42);
      ctx.beginPath();
      ctx.arc(0, r * 0.08, r * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Crisp glossy rim & specular pill
      traceCandy();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.34, r * 0.32, r * 0.14, -0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  /**
   * Renders crisp expanding acoustic knock ripples.
   */
  private drawKnockRipples(ctx: CanvasRenderingContext2D, ripples: KnockRipple[]): void {
    for (let i = 0; i < ripples.length; i++) {
      const rp = ripples[i];
      if (rp.alpha <= 0.01 || rp.radius <= 0) continue;

      ctx.save();
      ctx.strokeStyle = withAlpha(rp.color || '#FFAFCC', rp.alpha * 0.85);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
      ctx.stroke();

      // Delicate inner harmonic echo ring
      if (rp.radius > 14) {
        ctx.strokeStyle = withAlpha('#FFFFFF', rp.alpha * 0.72);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, rp.radius * 0.74, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /**
   * Renders an authentic tilted Japanese artisanal ink-seal rating stamp
   * on the studio corner (`夯爆了!`, `顶级!`, `人上人`, `NPC`).
   */
  private drawStampImprint(
    ctx: CanvasRenderingContext2D,
    stamp: StampImprint,
    theme: StudioTheme,
  ): void {
    const sc = Math.max(0.2, safeNum(stamp.scale, 1));
    ctx.save();
    ctx.translate(stamp.x, stamp.y);
    ctx.rotate(stamp.rotation);
    ctx.scale(sc, sc);

    const ink = stamp.color || '#E85A7C';
    const w = 122;
    const h = 54;

    // Translucent parchment / charcoal wax seal backing so ink reads sharply on any theme
    traceRoundedRect(ctx, -w * 0.5, -h * 0.5, w, h, 10);
    ctx.fillStyle = theme === 'slate' ? 'rgba(22, 24, 30, 0.86)' : 'rgba(255, 252, 246, 0.9)';
    ctx.fill();

    // Outer crisp artisanal rubber seal border
    ctx.strokeStyle = withAlpha(ink, 0.9);
    ctx.lineWidth = 3.0;
    ctx.stroke();

    // Inner hairline seal frame
    traceRoundedRect(ctx, -w * 0.5 + 5, -h * 0.5 + 5, w - 10, h - 10, 7);
    ctx.strokeStyle = withAlpha(ink, 0.5);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // Subtle diamond/star corner accents
    drawStar5(ctx, -w * 0.5 + 15, 0, 4.5, withAlpha(ink, 0.8));
    drawStar5(ctx, w * 0.5 - 15, 0, 4.5, withAlpha(ink, 0.8));

    // Crisp editorial seal typography
    ctx.fillStyle = theme === 'slate' ? shiftColor(ink, 0.25) : withAlpha(ink, 0.95);
    ctx.font = '800 19px "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stamp.label, 0, 1);

    ctx.restore();
  }

  /**
   * Renders refined, high-contrast studio floating callouts ("咔嚓!", "啪嚓!", etc.)
   * adapted cleanly to dark slate and light cream tabletops.
   */
  private drawFloatingCallouts(
    ctx: CanvasRenderingContext2D,
    callouts: FloatingCallout[],
    theme: StudioTheme,
  ): void {
    for (let i = 0; i < callouts.length; i++) {
      const c = callouts[i];
      if (c.alpha <= 0.01 || !c.text) continue;

      const sc = Math.max(0.25, safeNum(c.scale, 1));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(sc, sc);
      ctx.globalAlpha = clamp(c.alpha, 0, 1);

      ctx.font = '700 18px "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      if (theme === 'slate') {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 2;
        ctx.strokeStyle = 'rgba(16, 18, 22, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(c.text, 0, 0);
        ctx.restore();

        // Brighten saturated/dark callout hues so they glow crisply against dark slate
        ctx.fillStyle = shiftColor(c.color || '#F2C98A', 0.34);
        ctx.fillText(c.text, 0, 0);
      } else {
        ctx.save();
        ctx.shadowColor = 'rgba(42, 34, 28, 0.16)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetY = 2;
        ctx.strokeStyle = 'rgba(255, 253, 248, 0.95)';
        ctx.lineWidth = 4.5;
        ctx.strokeText(c.text, 0, 0);
        ctx.restore();

        ctx.fillStyle = shiftColor(c.color || '#C85A74', -0.15);
        ctx.fillText(c.text, 0, 0);
      }

      ctx.restore();
    }
  }

  /**
   * Renders the hilarious hyper-convincing tempered-glass fake screen crack
   * across the canvas with prism chromatic edge refraction & impact bullseye!
   */
  private drawFakeScreenCrack(ctx: CanvasRenderingContext2D, fakeCrack: FakeCrackOverlay): void {
    const alpha = clamp(fakeCrack.alpha, 0, 1);
    const ox = safeNum(fakeCrack.originX, this.width * 0.5);
    const oy = safeNum(fakeCrack.originY, this.height * 0.5);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle frosted glass glare reflection across screen (padded for camera shake bleed)
    const glare = ctx.createLinearGradient(-24, -24, this.width + 24, this.height + 24);
    glare.addColorStop(0, `rgba(255, 255, 255, ${0.08 * alpha})`);
    glare.addColorStop(0.45, `rgba(220, 244, 255, ${0.04 * alpha})`);
    glare.addColorStop(0.55, `rgba(255, 255, 255, ${0.14 * alpha})`);
    glare.addColorStop(1, `rgba(255, 255, 255, ${0.02 * alpha})`);
    ctx.fillStyle = glare;
    ctx.fillRect(-24, -24, this.width + 48, this.height + 48);

    // Every spiderweb crack segment drawn with prism refraction + dark glass core + white edge!
    for (let i = 0; i < fakeCrack.segments.length; i++) {
      const seg = fakeCrack.segments[i];
      const segA = alpha * clamp(seg.alpha, 0.15, 1);
      const w = Math.max(0.8, seg.width);

      // Prism cyan edge refraction
      ctx.strokeStyle = `rgba(92, 235, 255, ${0.38 * segA})`;
      ctx.lineWidth = w + 0.8;
      ctx.beginPath();
      ctx.moveTo(seg.x1 + 1.4, seg.y1 + 0.8);
      ctx.lineTo(seg.x2 + 1.4, seg.y2 + 0.8);
      ctx.stroke();

      // Prism rose-gold edge refraction
      ctx.strokeStyle = `rgba(255, 130, 200, ${0.32 * segA})`;
      ctx.lineWidth = w + 0.6;
      ctx.beginPath();
      ctx.moveTo(seg.x1 - 1.2, seg.y1 - 0.8);
      ctx.lineTo(seg.x2 - 1.2, seg.y2 - 0.8);
      ctx.stroke();

      // Translucent dark glass fissure core
      ctx.strokeStyle = `rgba(34, 42, 58, ${0.62 * segA})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();

      // Brilliant specular glass highlight
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.9 * segA})`;
      ctx.lineWidth = Math.max(0.7, w * 0.58);
      ctx.beginPath();
      ctx.moveTo(seg.x1 + 0.7, seg.y1 - 0.7);
      ctx.lineTo(seg.x2 + 0.7, seg.y2 - 0.7);
      ctx.stroke();
    }

    // Crushed white glass impact bullseye rings at origin
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.92 * alpha})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(52, 64, 84, ${0.52 * alpha})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ox, oy, 16, 0.2, Math.PI * 1.75);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${0.78 * alpha})`;
    ctx.beginPath();
    ctx.arc(ox, oy, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Renders a sleek matte architectural studio silicone scraper sweeping cleanly
   * left-to-right across the tabletop to clear crumbs and goo.
   */
  private drawCandySqueegee(
    ctx: CanvasRenderingContext2D,
    squeegee: SqueegeeState,
    elapsedMs: number,
    theme: StudioTheme,
  ): void {
    const progress = clamp(squeegee.progress, 0, 1);
    const w = this.width;
    const h = this.height;
    const sweepX = -56 + progress * (w + 112);

    ctx.save();

    // 1. Freshly wiped clean specular trail immediately behind the blade
    const trailW = Math.min(130, w * 0.26);
    const cleanTrail = ctx.createLinearGradient(sweepX - trailW, 0, sweepX, 0);
    cleanTrail.addColorStop(0, 'rgba(255, 255, 255, 0)');
    cleanTrail.addColorStop(0.7, theme === 'slate' ? 'rgba(255, 252, 244, 0.08)' : 'rgba(255, 255, 255, 0.28)');
    cleanTrail.addColorStop(1, theme === 'slate' ? 'rgba(255, 252, 244, 0.2)' : 'rgba(255, 255, 255, 0.52)');
    ctx.fillStyle = cleanTrail;
    ctx.fillRect(sweepX - trailW, 0, trailW, h);

    // 2. Subtle frosted shimmer micro-specks along wiper edge
    const speckCount = 12;
    for (let i = 0; i < speckCount; i++) {
      const frac = (i + 0.5) / speckCount;
      const by = frac * h + Math.sin(elapsedMs * 0.012 + i * 1.9) * 8;
      const bx = sweepX + 10 + Math.cos(i * 2.7 + elapsedMs * 0.01) * 7;
      const br = 2.5 + (i % 3) * 1.4;

      ctx.fillStyle = theme === 'slate' ? 'rgba(232, 214, 184, 0.45)' : 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Soft shadow cast by silicone scraper on the studio stone
    const topY = Math.max(10, h * 0.035);
    const botY = Math.min(h - 10, h * 0.965);
    const bladeH = Math.max(60, botY - topY);

    ctx.fillStyle = theme === 'slate' ? 'rgba(0, 0, 0, 0.42)' : 'rgba(42, 36, 32, 0.16)';
    traceRoundedRect(ctx, sweepX - 10, topY + 6, 34, bladeH, 14);
    ctx.fill();

    // 4. Translucent frosted silicone wiper lip leading right
    const lipGrad = ctx.createLinearGradient(sweepX, 0, sweepX + 16, 0);
    lipGrad.addColorStop(0, 'rgba(238, 234, 226, 0.9)');
    lipGrad.addColorStop(0.65, 'rgba(255, 253, 248, 0.96)');
    lipGrad.addColorStop(1, 'rgba(220, 214, 204, 0.85)');
    ctx.fillStyle = lipGrad;
    traceRoundedRect(ctx, sweepX - 2, topY + 6, 18, bladeH - 12, 7);
    ctx.fill();

    // 5. Brushed anodized aluminum & champagne-trim studio scraper handle
    const bodyW = 24;
    const bodyGrad = ctx.createLinearGradient(sweepX - bodyW + 4, 0, sweepX + 6, 0);
    if (theme === 'slate') {
      bodyGrad.addColorStop(0, '#3C3F48');
      bodyGrad.addColorStop(0.4, '#565A66');
      bodyGrad.addColorStop(0.8, '#383B44');
      bodyGrad.addColorStop(1, '#2B2E36');
    } else {
      bodyGrad.addColorStop(0, '#D8CFC2');
      bodyGrad.addColorStop(0.4, '#F0EAE0');
      bodyGrad.addColorStop(0.8, '#CFC5B7');
      bodyGrad.addColorStop(1, '#B8ADA0');
    }
    ctx.fillStyle = bodyGrad;
    traceRoundedRect(ctx, sweepX - bodyW + 4, topY, bodyW, bladeH, 12);
    ctx.fill();
    ctx.strokeStyle = theme === 'slate' ? 'rgba(255, 255, 255, 0.24)' : 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle champagne metallic accent bead at vertical midpoint
    const midY = (topY + botY) * 0.5;
    ctx.fillStyle = '#D6AE68';
    ctx.beginPath();
    ctx.arc(sweepX - bodyW * 0.5 + 4, midY, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
