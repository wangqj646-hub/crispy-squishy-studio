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
  SoftbodyState,
  SparkleParticle,
  SqueegeeState,
  StampImprint,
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

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function safeNum(v: number, fallback = 0): number {
  return Number.isFinite(v) ? v : fallback;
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
 * High-gloss 2.5D Boutique ASMR Studio Canvas Renderer for 《爽捏之！多巴胺脆皮盲盒》.
 */
export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private width = 800;
  private height = 600;
  private dpr = 1;
  private bgCache: HTMLCanvasElement | null = null;
  private bgCacheKey = '';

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
   * the cached boutique marble studio mat background.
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
    this.rebuildBackgroundCache();
  }

  /**
   * Renders one complete 60fps frame of the studio tabletop, dessert shell,
   * softbody core, physics shards, twists, fever candies, and candy squeegee.
   */
  public render(scene: RenderSceneSnapshot): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    // Solid studio edge bleed before camera shake so strong shatters never flash a border seam
    ctx.fillStyle = '#F7DFE8';
    ctx.fillRect(0, 0, w, h);

    // Apply micro camera shake on juicy crunches & shatters
    const sx = safeNum(scene.shakeX, 0);
    const sy = safeNum(scene.shakeY, 0);
    if (sx !== 0 || sy !== 0) {
      ctx.translate(sx, sy);
    }

    // 1. Warm creamy-blush marble boutique ASMR desk mat
    this.drawStudioBackground(ctx, scene);

    // 2. Persistent desk mess layer: glossy multi-lobed goo splats + settled shards
    this.drawGooSplats(ctx, scene.gooSplats);
    this.drawShards(ctx, scene.shards, true, scene.elapsedMs);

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

    // 5. Softbody jelly core layer (star of kneading/shattered phases; subtle inner cushion otherwise)
    if (scene.phase === 'shattered' || scene.phase === 'kneading') {
      this.drawSoftbodyCore(ctx, scene);
    }

    // 6. Multi-layer glossy shell with elastic deformation, press indent, and hairline cracks
    if (scene.phase !== 'shattered' && scene.phase !== 'kneading') {
      this.drawMultiLayerShell(ctx, scene, shellCx, shellCy, rx, ry);
    }

    // 7. Delicate frosted candy pressure ring when squeezing
    if (
      scene.pointerDown &&
      scene.pressPressure > 0.03 &&
      scene.phase !== 'shattered' &&
      scene.phase !== 'kneading'
    ) {
      this.drawPressureRing(ctx, scene, shellCx, shellCy, rx, ry);
    }

    // 8. Scurrying squeaking custard ducklings
    if (scene.ducklings.length > 0) {
      this.drawDucklings(ctx, scene.ducklings, scene.elapsedMs);
    }

    // 9. Flying 2.5D tumbling wax/sugar/ice shards with thickness bevel & dynamic height shadow
    this.drawShards(ctx, scene.shards, false, scene.elapsedMs);

    // 10. Dopamine sparkles, iridescent helium bubbles, spinning coins, sakura petals & fortune slips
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

    // 13. Tactile Japanese-bakery rubber rating stamp on the mat corner
    if (scene.stamp) {
      this.drawStampImprint(ctx, scene.stamp);
    }

    // 14. Juicy pop-in floating callouts
    if (scene.callouts.length > 0) {
      this.drawFloatingCallouts(ctx, scene.callouts);
    }

    // 15. Subtle hitstop warm studio flash on dramatic shatter frame
    if (scene.hitstopActive) {
      const flash = ctx.createRadialGradient(shellCx, shellCy, 10, shellCx, shellCy, Math.max(w, h) * 0.65);
      flash.addColorStop(0, 'rgba(255, 252, 240, 0.24)');
      flash.addColorStop(0.5, 'rgba(255, 232, 244, 0.08)');
      flash.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = flash;
      ctx.fillRect(-20, -20, w + 40, h + 40);
    }

    // 16. Retro candy brick twist: hyper-convincing fake tempered-glass screen crack!
    if (scene.fakeCrack.active && scene.fakeCrack.alpha > 0.01) {
      this.drawFakeScreenCrack(ctx, scene.fakeCrack);
    }

    // 17. Candy silicone squeegee desk-cleaning wipe wave
    if (scene.squeegee.active) {
      this.drawCandySqueegee(ctx, scene.squeegee, scene.elapsedMs);
    }

    ctx.restore();
  }

  /**
   * Builds and caches the static warm creamy-blush marble boutique ASMR desk mat
   * on an offscreen canvas so per-frame rendering costs a single drawImage.
   */
  private rebuildBackgroundCache(): void {
    const key = `${this.width}x${this.height}@${this.dpr}`;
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

    // Outer warm studio tabletop surface (#FFF8F3 -> #FDECF2)
    const deskGrad = bctx.createRadialGradient(
      w * 0.42,
      h * 0.34,
      Math.min(w, h) * 0.08,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.85,
    );
    deskGrad.addColorStop(0, '#FFF9F5');
    deskGrad.addColorStop(0.58, '#FDEFF2');
    deskGrad.addColorStop(1, '#F7DFE8');
    bctx.fillStyle = deskGrad;
    bctx.fillRect(0, 0, w, h);

    // Boutique pastel silicone marble studio mat
    const padX = Math.max(10, Math.min(26, w * 0.032));
    const padY = Math.max(10, Math.min(24, h * 0.032));
    const matW = Math.max(40, w - padX * 2);
    const matH = Math.max(40, h - padY * 2);
    const matRad = Math.min(30, Math.min(matW, matH) * 0.075);

    // Soft mat drop shadow
    bctx.save();
    bctx.shadowColor = 'rgba(186, 134, 152, 0.16)';
    bctx.shadowBlur = 22;
    bctx.shadowOffsetY = 6;
    traceRoundedRect(bctx, padX, padY, matW, matH, matRad);
    const matGrad = bctx.createRadialGradient(
      w * 0.46,
      h * 0.38,
      Math.min(matW, matH) * 0.06,
      w * 0.5,
      h * 0.52,
      Math.max(matW, matH) * 0.72,
    );
    matGrad.addColorStop(0, '#FFFDFB');
    matGrad.addColorStop(0.55, '#FFF8F4');
    matGrad.addColorStop(1, '#FCECF2');
    bctx.fillStyle = matGrad;
    bctx.fill();
    bctx.restore();

    // Clip inside silicone mat for delicate cream-rose marble veins & studio sheen
    bctx.save();
    traceRoundedRect(bctx, padX, padY, matW, matH, matRad);
    bctx.clip();

    // Ultra-delicate organic cream & blush-pearl marble veins
    const veins: Array<{ pts: Array<[number, number]>; color: string; width: number }> = [
      {
        pts: [
          [-0.04, 0.24],
          [0.24, 0.18],
          [0.52, 0.31],
          [0.82, 0.2],
          [1.06, 0.28],
        ],
        color: 'rgba(232, 206, 198, 0.28)',
        width: 2.2,
      },
      {
        pts: [
          [0.12, -0.04],
          [0.28, 0.26],
          [0.44, 0.48],
          [0.64, 0.78],
          [0.78, 1.05],
        ],
        color: 'rgba(240, 206, 218, 0.26)',
        width: 1.8,
      },
      {
        pts: [
          [-0.05, 0.74],
          [0.26, 0.66],
          [0.58, 0.8],
          [0.86, 0.68],
          [1.05, 0.76],
        ],
        color: 'rgba(236, 212, 196, 0.24)',
        width: 2.0,
      },
      {
        pts: [
          [0.76, -0.04],
          [0.64, 0.32],
          [0.72, 0.62],
          [0.56, 1.04],
        ],
        color: 'rgba(244, 214, 224, 0.22)',
        width: 1.4,
      },
    ];

    for (const v of veins) {
      bctx.strokeStyle = v.color;
      bctx.lineWidth = v.width;
      bctx.lineCap = 'round';
      bctx.beginPath();
      const p0 = v.pts[0];
      bctx.moveTo(padX + p0[0] * matW, padY + p0[1] * matH);
      for (let i = 1; i < v.pts.length - 1; i++) {
        const curr = v.pts[i];
        const next = v.pts[i + 1];
        const mx = padX + ((curr[0] + next[0]) * 0.5) * matW;
        const my = padY + ((curr[1] + next[1]) * 0.5) * matH;
        bctx.quadraticCurveTo(padX + curr[0] * matW, padY + curr[1] * matH, mx, my);
      }
      const last = v.pts[v.pts.length - 1];
      bctx.lineTo(padX + last[0] * matW, padY + last[1] * matH);
      bctx.stroke();

      // Whisper-thin champagne-gold mineral shimmer companion vein
      bctx.strokeStyle = 'rgba(250, 232, 206, 0.35)';
      bctx.lineWidth = 0.9;
      bctx.save();
      bctx.translate(2, 2.5);
      bctx.stroke();
      bctx.restore();
    }

    // Warm overhead studio softbox ring-light bounce reflection
    const ringLight = bctx.createRadialGradient(
      w * 0.45,
      h * 0.34,
      Math.min(w, h) * 0.04,
      w * 0.48,
      h * 0.44,
      Math.max(w, h) * 0.52,
    );
    ringLight.addColorStop(0, 'rgba(255, 255, 252, 0.52)');
    ringLight.addColorStop(0.55, 'rgba(255, 248, 242, 0.14)');
    ringLight.addColorStop(1, 'rgba(255, 245, 248, 0)');
    bctx.fillStyle = ringLight;
    bctx.fillRect(padX, padY, matW, matH);

    // Subtle embossed studio mat rim highlight
    traceRoundedRect(bctx, padX + 1.5, padY + 1.5, matW - 3, matH - 3, Math.max(4, matRad - 1.5));
    bctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    bctx.lineWidth = 2;
    bctx.stroke();

    // Delicate stitched silicone mat border emboss (inset 10px)
    const stitchInset = Math.min(12, Math.min(matW, matH) * 0.035);
    traceRoundedRect(
      bctx,
      padX + stitchInset,
      padY + stitchInset,
      matW - stitchInset * 2,
      matH - stitchInset * 2,
      Math.max(6, matRad - stitchInset * 0.7),
    );
    bctx.setLineDash([7, 6]);
    bctx.strokeStyle = 'rgba(232, 184, 200, 0.44)';
    bctx.lineWidth = 1.4;
    bctx.stroke();
    bctx.setLineDash([]);

    // Ultra-subtle boutique studio emboss stamp in bottom-right corner
    bctx.fillStyle = 'rgba(202, 158, 172, 0.24)';
    bctx.font = '600 11px "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
    bctx.textAlign = 'right';
    bctx.textBaseline = 'bottom';
    bctx.fillText('CRISPY STUDIO · 脆皮盲盒屋', padX + matW - stitchInset - 10, padY + matH - stitchInset - 8);

    bctx.restore();

    // Outer silicone edge bevel stroke
    traceRoundedRect(bctx, padX, padY, matW, matH, matRad);
    bctx.strokeStyle = 'rgba(236, 198, 210, 0.55)';
    bctx.lineWidth = 1.5;
    bctx.stroke();

    this.bgCache = off;
    this.bgCacheKey = key;
  }

  private drawStudioBackground(ctx: CanvasRenderingContext2D, scene: RenderSceneSnapshot): void {
    if (!this.bgCache) {
      this.rebuildBackgroundCache();
    }
    if (this.bgCache) {
      ctx.drawImage(this.bgCache, 0, 0, this.width, this.height);
    } else {
      ctx.fillStyle = '#FFF8F3';
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Fever mode joyful pastel rainbow studio spotlight ambience!
    if (scene.feverActive) {
      const t = scene.elapsedMs * 0.0022;
      const w = this.width;
      const h = this.height;
      const spots: Array<{ x: number; y: number; color: string; r: number }> = [
        {
          x: w * (0.25 + 0.14 * Math.cos(t)),
          y: h * (0.28 + 0.12 * Math.sin(t * 1.1)),
          color: 'rgba(255, 166, 208, 0.24)',
          r: Math.max(w, h) * 0.44,
        },
        {
          x: w * (0.75 + 0.14 * Math.sin(t * 0.9)),
          y: h * (0.3 + 0.12 * Math.cos(t * 1.2)),
          color: 'rgba(255, 224, 130, 0.24)',
          r: Math.max(w, h) * 0.44,
        },
        {
          x: w * (0.5 + 0.18 * Math.cos(t * 1.3 + 2)),
          y: h * (0.72 + 0.1 * Math.sin(t * 0.8)),
          color: 'rgba(156, 238, 220, 0.24)',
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
  private drawGooSplats(ctx: CanvasRenderingContext2D, splats: GooSplat[]): void {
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
      ctx.translate(1.5, 3);
      traceSplat();
      ctx.fillStyle = withAlpha(shiftColor(s.color, -0.35), 0.22);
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

      // Wet white specular highlight arc + tiny gloss dot
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = Math.max(1.8, s.radius * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, s.radius * 0.56, Math.PI * 1.05, Math.PI * 1.5);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.84)';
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
   * Draws the translucent, jiggly spring-mass Softbody Jelly Core with smooth
   * quadratic midpoint splines, CoreTexture internals, thumb press indent, and
   * optional melting 'bliss' kawaii face.
   */
  private drawSoftbodyCore(ctx: CanvasRenderingContext2D, scene: RenderSceneSnapshot): void {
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

    // 1. Soft tinted studio contact shadow underneath the jelly core
    ctx.save();
    traceSmoothSoftbody(2, 10);
    ctx.fillStyle = withAlpha(shiftColor(core.secondaryColor, -0.35), 0.24);
    ctx.fill();
    ctx.restore();

    // 2. Clipped multi-layer translucent jelly core
    ctx.save();
    traceSmoothSoftbody(0, 0);
    ctx.clip();

    // Base luscious jelly radial volume gradient
    const baseGrad = ctx.createRadialGradient(
      cx - spanRx * 0.3,
      cy - spanRy * 0.32,
      maxR * 0.08,
      cx,
      cy + spanRy * 0.08,
      maxR * 1.15,
    );
    baseGrad.addColorStop(0, shiftColor(core.highlightColor, 0.35));
    baseGrad.addColorStop(0.32, core.highlightColor);
    baseGrad.addColorStop(0.7, core.color);
    baseGrad.addColorStop(1, core.secondaryColor);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(minX - 24, minY - 24, maxX - minX + 48, maxY - minY + 48);

    // Subsurface backlit jelly glow
    const subGlow = ctx.createRadialGradient(cx, cy, maxR * 0.05, cx, cy, maxR * 0.85);
    subGlow.addColorStop(0, withAlpha(shiftColor(core.highlightColor, 0.5), 0.4));
    subGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = subGlow;
    ctx.fillRect(minX - 24, minY - 24, maxX - minX + 48, maxY - minY + 48);

    // CoreTexture inner suspension details (jam/jelly/cream/pearls/foam/confetti)
    this.drawCoreTextureInternals(ctx, core, cx, cy, spanRx, spanRy, body.kneadProgress, scene.elapsedMs);

    // Tactile thumb press indentation shadow when actively kneading!
    if (scene.pointerDown && scene.pointerPos) {
      const px = scene.pointerPos.x;
      const py = scene.pointerPos.y;
      const indentR = Math.max(26, maxR * 0.42);
      const indent = ctx.createRadialGradient(px, py, 2, px, py, indentR);
      indent.addColorStop(0, withAlpha(shiftColor(core.secondaryColor, -0.35), 0.36));
      indent.addColorStop(0.55, withAlpha(core.secondaryColor, 0.14));
      indent.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = indent;
      ctx.beginPath();
      ctx.arc(px, py, indentR, 0, Math.PI * 2);
      ctx.fill();

      // Tiny glossy rim ridge around pressed finger dimple
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(px, py, indentR * 0.58, Math.PI * 0.85, Math.PI * 1.65);
      ctx.stroke();
    }

    // Wet glossy specular jelly highlight arcs
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(
      cx - spanRx * 0.34,
      cy - spanRy * 0.36,
      spanRx * 0.25,
      spanRy * 0.11,
      -0.48,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.beginPath();
    ctx.arc(cx - spanRx * 0.52, cy - spanRy * 0.14, Math.max(3, maxR * 0.055), 0, Math.PI * 2);
    ctx.fill();

    // Soft bottom-right bounced jelly rim glow
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = Math.max(3, maxR * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(cx, cy, spanRx * 0.78, spanRy * 0.76, 0, Math.PI * 0.12, Math.PI * 0.44);
    ctx.stroke();

    // Melting starry-eyed bliss kawaii face on the squishy jelly core!
    if (scene.squishyDef.kawaiiFace) {
      const faceScale = clamp(Math.min(spanRx, spanRy) / 78, 0.55, 1.35);
      drawKawaiiFace(ctx, cx, cy + spanRy * 0.05, faceScale, scene.faceMood, scene.elapsedMs);
    }

    ctx.restore();

    // 3. Translucent glossy wet edge rim stroke around the softbody contour
    ctx.save();
    traceSmoothSoftbody(0, 0);
    ctx.strokeStyle = withAlpha(shiftColor(core.highlightColor, 0.45), 0.72);
    ctx.lineWidth = 2.4;
    ctx.stroke();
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
        // Glossy berry compote swirls + tiny juicy seeds
        ctx.strokeStyle = withAlpha(core.gooColor, 0.45);
        ctx.lineWidth = Math.max(5, minR * 0.14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let a = 0; a < Math.PI * 3.2; a += 0.25) {
          const r = (a / (Math.PI * 3.2)) * minR * 0.72;
          const x = Math.cos(a + t * 0.4) * r;
          const y = Math.sin(a + t * 0.4) * r;
          if (a === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Tiny glossy berry seeds
        ctx.fillStyle = withAlpha(shiftColor(core.secondaryColor, -0.45), 0.6);
        for (let i = 0; i < 16; i++) {
          const a = i * 2.39996 + kneadProgress * 1.4;
          const d = Math.sqrt((i + 1) / 17) * 0.72;
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * rx * d, Math.sin(a) * ry * d, 2.5, 1.5, a, 0, Math.PI * 2);
          ctx.fill();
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
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
          ctx.beginPath();
          ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.26, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'cream': {
        // Velvety whipped chantilly cream spiral ribbons
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
        ctx.lineWidth = Math.max(6, minR * 0.15);
        ctx.lineCap = 'round';
        for (let ring = 0; ring < 2; ring++) {
          ctx.beginPath();
          const baseR = minR * (0.3 + ring * 0.28);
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

          ctx.fillStyle = 'rgba(255, 245, 234, 0.88)';
          ctx.beginPath();
          ctx.arc(px - pr * 0.3, py - pr * 0.3, pr * 0.24, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case 'foam': {
        // Airy fluffy pastel cloud bubbles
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
        // Joyful pastel metallic confetti & twinkling micro-stars suspended in glaze!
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
   * Renders the active nested glossy shell layer with 2.5D studio contact shadow,
   * multi-layer rim peek, elastic deformation, press indentation shading, and
   * razor-sharp glowing hairline cracks.
   */
  private drawMultiLayerShell(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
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

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scaleX, scaleY);

    // 1. Soft plush 2.5D studio contact shadow + penumbra on the marble mat
    ctx.save();
    ctx.translate(0, ry * 0.14);
    ctx.scale(1.03, 0.94);
    traceDessertPath(ctx, def.shape, rx, ry);
    ctx.fillStyle = 'rgba(164, 108, 126, 0.18)';
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(0, ry * 0.08);
    ctx.scale(1.01, 0.97);
    traceDessertPath(ctx, def.shape, rx, ry);
    ctx.fillStyle = withAlpha(shiftColor(activeLayer.rimColor, -0.35), 0.16);
    ctx.fill();
    ctx.restore();

    // 2. Subtle nested multi-layer thickness glimpse peeking along the bottom edge
    if (nextLayer) {
      ctx.save();
      ctx.translate(0, Math.min(8, ry * 0.065));
      ctx.scale(0.985, 0.985);
      traceDessertPath(ctx, def.shape, rx, ry);
      ctx.fillStyle = nextLayer.color;
      ctx.fill();
      ctx.strokeStyle = withAlpha(nextLayer.rimColor, 0.7);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    // 3. Exterior back 2.5D flourishes (galaxy back ring, ferrero gold cup back, clock feet)
    drawShapeExteriorBack(ctx, def.shape, rx, ry, activeLayer, scene.elapsedMs, scene.faceMood);

    // 4. Main clipped glossy shell body + live press indentation + hairline cracks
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
      def.kawaiiFace,
    );

    // Live tactile thumb press indentation shading under pointerPos
    if (scene.pointerDown && scene.pointerPos && scene.pressPressure > 0.01) {
      const localPx = (scene.pointerPos.x - cx) / scaleX;
      const localPy = (scene.pointerPos.y - cy) / scaleY;
      const p = clamp(scene.pressPressure, 0, 1);
      const indentR = Math.max(24, Math.min(rx, ry) * (0.34 + p * 0.24));

      const dimple = ctx.createRadialGradient(localPx, localPy, 2, localPx, localPy, indentR);
      dimple.addColorStop(0, withAlpha(shiftColor(activeLayer.rimColor, -0.4), 0.38 * p));
      dimple.addColorStop(0.55, withAlpha(shiftColor(activeLayer.rimColor, -0.2), 0.16 * p));
      dimple.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = dimple;
      ctx.beginPath();
      ctx.arc(localPx, localPy, indentR, 0, Math.PI * 2);
      ctx.fill();

      // Subtle glossy stress rim right around thumb indentation
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.46 * p})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(localPx, localPy, indentR * 0.52, Math.PI * 0.9, Math.PI * 1.75);
      ctx.stroke();
    }

    // Real-time glowing hairline cracks with dark fissure core, peek-through color, & glossy highlight edge!
    if (scene.cracks.length > 0) {
      this.drawShellCracks(ctx, scene.cracks, layerIdx, peekColor, scene.pressPressure);
    }

    ctx.restore();

    // 5. Crisp boutique glossy outer contour rim stroke
    ctx.save();
    traceDessertPath(ctx, def.shape, rx, ry);
    ctx.strokeStyle = withAlpha(activeLayer.rimColor, 0.8);
    ctx.lineWidth = 2.1;
    ctx.stroke();
    ctx.restore();

    // 6. Exterior front 2.5D flourishes (apple leaf+stem, peach leaves, ferrero cup, galaxy front ring, berries, bells)
    drawShapeExteriorFront(ctx, def.shape, rx, ry, activeLayer, scene.elapsedMs, scene.faceMood);

    ctx.restore();
  }

  /**
   * Renders tactile hairline cracks inside the clipped shell:
   * - Glowing inner next-layer / core jam peek through deep cracks
   * - Razor-sharp dark fissure core
   * - Crisp white refraction highlight edge along every fracture segment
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
      const w = Math.max(0.75, c.width);

      // A. Next-layer / jam core peek glow widening under thumb pressure!
      if (p > 0.22 || w > 1.55) {
        ctx.strokeStyle = withAlpha(peekColor, alpha * (0.45 + p * 0.5));
        ctx.lineWidth = w + 1.6 + p * 1.8;
        ctx.beginPath();
        ctx.moveTo(c.x1, c.y1);
        ctx.lineTo(c.x2, c.y2);
        ctx.stroke();
      }

      // B. Bright glossy candy/wax fractured bevel highlight offset by (+1.1, +1.1)
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.86 * alpha})`;
      ctx.lineWidth = Math.max(0.9, w * 0.72);
      ctx.beginPath();
      ctx.moveTo(c.x1 + 1.15, c.y1 + 1.15);
      ctx.lineTo(c.x2 + 1.15, c.y2 + 1.15);
      ctx.stroke();

      // C. Crisp dark fissure core
      ctx.strokeStyle = `rgba(54, 28, 38, ${0.82 * alpha})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(c.x1, c.y1);
      ctx.lineTo(c.x2, c.y2);
      ctx.stroke();

      // D. Tiny stress spark dot at crack root when nearing burst threshold
      if (p > 0.65 && i % 4 === 0) {
        ctx.fillStyle = `rgba(255, 252, 224, ${(p - 0.65) * 2.4 * alpha})`;
        ctx.beginPath();
        ctx.arc(c.x1, c.y1, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /**
   * Draws a delicate frosted-candy circular progress arc near the pointer when
   * squeezing, blooming into sparkling white-gold ticks right before shattering!
   */
  private drawPressureRing(
    ctx: CanvasRenderingContext2D,
    scene: RenderSceneSnapshot,
    fallbackCx: number,
    fallbackCy: number,
    rx: number,
    ry: number,
  ): void {
    const p = clamp(scene.pressPressure, 0, 1);
    const px = scene.pointerPos ? scene.pointerPos.x : fallbackCx;
    const py = scene.pointerPos ? scene.pointerPos.y : fallbackCy;
    const radius = scene.pointerPos ? 34 + p * 6 : Math.max(rx, ry) * 1.12;

    ctx.save();
    ctx.translate(px, py);

    // Subtle frosted cream track
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.56)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // Candy dopamine progress arc
    const startA = -Math.PI * 0.5;
    const endA = startA + Math.PI * 2 * p;
    const arcGrad = ctx.createLinearGradient(-radius, -radius, radius, radius);
    if (p < 0.72) {
      arcGrad.addColorStop(0, '#FF8AB5');
      arcGrad.addColorStop(0.5, '#FFB86C');
      arcGrad.addColorStop(1, '#FFE066');
    } else {
      arcGrad.addColorStop(0, '#FF4D8D');
      arcGrad.addColorStop(0.5, '#FFD644');
      arcGrad.addColorStop(1, '#FFFDF0');
    }
    ctx.strokeStyle = arcGrad;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius, startA, endA);
    ctx.stroke();

    // White-gold sparkling bloom at arc tip & bursting micro-sparks near break (>0.72)
    const tipX = Math.cos(endA) * radius;
    const tipY = Math.sin(endA) * radius;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tipX, tipY, 3.6 + p * 2.2, 0, Math.PI * 2);
    ctx.fill();

    if (p > 0.72) {
      const intensity = (p - 0.72) / 0.28;
      const sparkCount = 6;
      for (let i = 0; i < sparkCount; i++) {
        const a = endA + (i / sparkCount) * Math.PI * 2 + scene.elapsedMs * 0.012;
        const dist = radius + 6 + intensity * 12 * ((i % 2) * 0.5 + 0.5);
        drawStar4(
          ctx,
          Math.cos(a) * dist,
          Math.sin(a) * dist,
          3.5 + intensity * 4.5,
          i % 2 === 0 ? '#FFF9C4' : '#FFD1E8',
        );
      }
    }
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
   * Renders 2.5D shell shards (either settled flat on the mat or flying & tumbling
   * in mid-air with simulated 3D tilt squash, visible wax/candy edge thickness bevel,
   * glossy light-catching sheen, and dynamic height drop shadow).
   */
  private drawShards(
    ctx: CanvasRenderingContext2D,
    shards: ShardPolygon[],
    settledOnly: boolean,
    elapsedMs: number,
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

      // Simulated height above studio mat for dynamic drop shadow
      const speed = Math.hypot(s.vx, s.vy);
      const lift = settledOnly ? 2.5 : clamp(5 + Math.abs(tiltSin) * 14 + speed * 0.028, 4, 28);

      const tracePoly = () => {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x, s.points[0].y);
        for (let k = 1; k < s.points.length; k++) {
          ctx.lineTo(s.points[k].x, s.points[k].y);
        }
        ctx.closePath();
      };

      ctx.save();
      ctx.globalAlpha = clamp(s.alpha, 0, 1);

      // 1. Drop shadow offset by simulated height above mat
      ctx.save();
      ctx.translate(s.x + lift * 0.36, s.y + lift * 0.72);
      ctx.rotate(s.angle);
      ctx.scale(sc, sc * Math.max(0.28, Math.abs(squashY)));
      tracePoly();
      ctx.fillStyle = settledOnly ? 'rgba(148, 98, 114, 0.2)' : 'rgba(148, 98, 114, 0.14)';
      ctx.fill();
      ctx.restore();

      // 2. Main 2.5D shard body
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.scale(sc, sc * squashY);

      // Visible wax/candy/chocolate 3D thickness edge bevel!
      const bevelDepth = settledOnly ? 2.4 : 2.6 + Math.abs(tiltSin) * 3.8;
      const bevelDir = tiltSin >= 0 ? 1 : -1;
      ctx.save();
      ctx.translate(0, bevelDir * bevelDepth);
      tracePoly();
      ctx.fillStyle = shiftColor(s.rimColor, -0.14);
      ctx.fill();
      ctx.restore();

      // Shard face (slightly warmer/creamy underside when flipped upside-down in mid-air!)
      tracePoly();
      const faceBase = isUnderside ? shiftColor(s.highlightColor, 0.32) : s.color;
      const faceHi = isUnderside ? '#FFFDF8' : s.highlightColor;
      const fg = ctx.createLinearGradient(-16, -16, 16, 16);
      fg.addColorStop(0, faceHi);
      fg.addColorStop(0.55, faceBase);
      fg.addColorStop(1, s.rimColor);
      ctx.fillStyle = fg;
      ctx.fill();

      // Crisp broken wax/sugar facet rim stroke
      ctx.strokeStyle = isUnderside
        ? 'rgba(255, 255, 255, 0.78)'
        : withAlpha(shiftColor(s.rimColor, -0.12), 0.72);
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Studio light glint flashing across tumbling glossy candy/ice/sugar shards!
      const glossBoost = s.material === 'ice' || s.material === 'sugar' ? 0.65 : 0.38;
      const glint = settledOnly
        ? 0.24
        : clamp(Math.abs(Math.sin(s.tilt * 2 + elapsedMs * 0.002)) * glossBoost, 0.12, 0.72);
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
   * Renders an authentic tilted boutique Japanese-bakery rubber stamp imprint
   * on the studio mat corner (`夯爆了!`, `顶级!`, `人上人`, `NPC`).
   */
  private drawStampImprint(ctx: CanvasRenderingContext2D, stamp: StampImprint): void {
    const sc = Math.max(0.2, safeNum(stamp.scale, 1));
    ctx.save();
    ctx.translate(stamp.x, stamp.y);
    ctx.rotate(stamp.rotation);
    ctx.scale(sc, sc);

    const ink = stamp.color || '#E8385E';
    const w = 124;
    const h = 58;

    // Subtle soft cream ink-paper backing so the stamp reads crisply on any mess
    traceRoundedRect(ctx, -w * 0.5, -h * 0.5, w, h, 14);
    ctx.fillStyle = 'rgba(255, 250, 246, 0.82)';
    ctx.fill();

    // Outer thick hand-stamped seal border
    ctx.strokeStyle = withAlpha(ink, 0.88);
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // Inner dashed boutique bakery seal frame
    traceRoundedRect(ctx, -w * 0.5 + 5.5, -h * 0.5 + 5.5, w - 11, h - 11, 10);
    ctx.setLineDash([5, 3]);
    ctx.strokeStyle = withAlpha(ink, 0.65);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);

    // Cute side stars on the seal
    drawStar5(ctx, -w * 0.5 + 16, 0, 5.5, withAlpha(ink, 0.82));
    drawStar5(ctx, w * 0.5 - 16, 0, 5.5, withAlpha(ink, 0.82));

    // Bold punchy Japanese/Chinese stamp label
    ctx.fillStyle = withAlpha(ink, 0.92);
    ctx.font = '900 21px "PingFang SC", "Noto Sans SC", "Hiragino Sans GB", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(stamp.label, 0, 1);

    // Tiny subtle rubber-stamp ink speckles for tactile authenticity
    ctx.fillStyle = 'rgba(255, 248, 244, 0.42)';
    for (let i = 0; i < 8; i++) {
      const gx = -w * 0.4 + ((i * 29) % Math.round(w * 0.8));
      const gy = -h * 0.32 + ((i * 19) % Math.round(h * 0.64));
      ctx.fillRect(gx, gy, 2.2, 1.4);
    }

    ctx.restore();
  }

  /**
   * Renders crisp sticker-outlined dopamine floating callouts ("嘎嘣!", "连脆 x3!", etc.).
   */
  private drawFloatingCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    for (let i = 0; i < callouts.length; i++) {
      const c = callouts[i];
      if (c.alpha <= 0.01 || !c.text) continue;

      const sc = Math.max(0.25, safeNum(c.scale, 1));
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.scale(sc, sc);
      ctx.globalAlpha = clamp(c.alpha, 0, 1);

      ctx.font = '900 22px "PingFang SC", "Noto Sans SC", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      // Thick creamy-white die-cut sticker outline + soft drop shadow
      ctx.save();
      ctx.shadowColor = 'rgba(138, 78, 102, 0.25)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 6;
      ctx.strokeText(c.text, 0, 0);
      ctx.restore();

      ctx.fillStyle = c.color || '#FF5588';
      ctx.fillText(c.text, 0, 0);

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
   * Renders the glossy pastel-mint & cream silicone candy squeegee sweeping smoothly
   * left-to-right across the studio desk with a foamy sparkle trail!
   */
  private drawCandySqueegee(
    ctx: CanvasRenderingContext2D,
    squeegee: SqueegeeState,
    elapsedMs: number,
  ): void {
    const progress = clamp(squeegee.progress, 0, 1);
    const w = this.width;
    const h = this.height;
    const sweepX = -56 + progress * (w + 112);

    ctx.save();

    // 1. Freshly wiped clean sparkling sheen trail immediately behind the blade
    const trailW = Math.min(130, w * 0.26);
    const cleanTrail = ctx.createLinearGradient(sweepX - trailW, 0, sweepX, 0);
    cleanTrail.addColorStop(0, 'rgba(255, 255, 255, 0)');
    cleanTrail.addColorStop(0.7, 'rgba(232, 255, 248, 0.34)');
    cleanTrail.addColorStop(1, 'rgba(255, 255, 255, 0.65)');
    ctx.fillStyle = cleanTrail;
    ctx.fillRect(sweepX - trailW, 0, trailW, h);

    // 2. Foamy pastel-cream & mint bubble-sparkle trail ahead & behind blade edge
    const bubbleCount = 16;
    for (let i = 0; i < bubbleCount; i++) {
      const frac = (i + 0.5) / bubbleCount;
      const by = frac * h + Math.sin(elapsedMs * 0.012 + i * 1.9) * 8;
      const bx = sweepX + 12 + Math.cos(i * 2.7 + elapsedMs * 0.01) * 10;
      const br = 4.5 + (i % 4) * 2.5;

      ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.85)' : 'rgba(182, 245, 228, 0.78)';
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();

      if (i % 3 === 0) {
        drawStar4(
          ctx,
          sweepX - 18 - (i % 4) * 16,
          by + Math.sin(elapsedMs * 0.01 + i) * 6,
          5.5,
          '#FFFCE0',
        );
      }
    }

    // 3. Soft shadow cast by silicone scraper on the marble mat
    const topY = Math.max(10, h * 0.035);
    const botY = Math.min(h - 10, h * 0.965);
    const bladeH = Math.max(60, botY - topY);

    ctx.fillStyle = 'rgba(116, 152, 146, 0.22)';
    traceRoundedRect(ctx, sweepX - 10, topY + 6, 36, bladeH, 16);
    ctx.fill();

    // 4. Flexible white-cream beveled silicone wiper lip leading right
    const lipGrad = ctx.createLinearGradient(sweepX, 0, sweepX + 18, 0);
    lipGrad.addColorStop(0, '#E3FAF2');
    lipGrad.addColorStop(0.65, '#FFFFFF');
    lipGrad.addColorStop(1, '#CCF2E6');
    ctx.fillStyle = lipGrad;
    traceRoundedRect(ctx, sweepX - 2, topY + 6, 20, bladeH - 12, 8);
    ctx.fill();

    // 5. Glossy pastel-mint & cream ergonomic scraper body
    const bodyW = 26;
    const bodyGrad = ctx.createLinearGradient(sweepX - bodyW + 4, 0, sweepX + 6, 0);
    bodyGrad.addColorStop(0, '#72D9BD');
    bodyGrad.addColorStop(0.35, '#A6F0DA');
    bodyGrad.addColorStop(0.75, '#7DE0C6');
    bodyGrad.addColorStop(1, '#58C4A8');
    ctx.fillStyle = bodyGrad;
    traceRoundedRect(ctx, sweepX - bodyW + 4, topY, bodyW, bladeH, 13);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Glossy specular strip running vertically down the silicone mint grip
    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    traceRoundedRect(ctx, sweepX - bodyW + 10, topY + 14, 5.5, bladeH - 28, 3);
    ctx.fill();

    // Cute cream-pink handle emblem at vertical midpoint
    const midY = (topY + botY) * 0.5;
    ctx.fillStyle = '#FFF7F2';
    ctx.beginPath();
    ctx.arc(sweepX - bodyW * 0.5 + 4, midY, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FF9EBA';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    drawStar4(ctx, sweepX - bodyW * 0.5 + 4, midY, 5.2, '#FF7DA5');

    ctx.restore();
  }
}
