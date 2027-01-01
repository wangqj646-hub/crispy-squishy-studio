import type {
  DessertShape,
  FaceMood,
  ShellLayerSpec,
  ShellMaterial,
  SquishyDef,
  ToppingStyle,
} from '../types/game';
import { getSquishySprite } from './spriteCache';

/**
 * Deterministic lightweight PRNG (Mulberry32) so sprinkles, dust, gold flakes,
 * and surface texture flecks never flicker between frames.
 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

/**
 * Parses common hex (#RGB, #RRGGBB) or rgb()/rgba() strings for studio shading.
 */
export function parseColorRgb(color: string): RgbColor {
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const hex = trimmed.slice(1);
    if (hex.length === 3) {
      const r = parseInt(hex[0] + hex[0], 16);
      const g = parseInt(hex[1] + hex[1], 16);
      const b = parseInt(hex[2] + hex[2], 16);
      return {
        r: Number.isNaN(r) ? 240 : r,
        g: Number.isNaN(g) ? 180 : g,
        b: Number.isNaN(b) ? 190 : b,
      };
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return {
        r: Number.isNaN(r) ? 0 : r,
        g: Number.isNaN(g) ? 0 : g,
        b: Number.isNaN(b) ? 0 : b,
      };
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgbMatch) {
    return {
      r: Math.min(255, Math.max(0, Number(rgbMatch[1]))),
      g: Math.min(255, Math.max(0, Number(rgbMatch[2]))),
      b: Math.min(255, Math.max(0, Number(rgbMatch[3]))),
    };
  }
  return { r: 248, g: 185, b: 200 };
}

export function withAlpha(color: string, alpha: number): string {
  const { r, g, b } = parseColorRgb(color);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(3)})`;
}

export function shiftColor(color: string, amount: number): string {
  const { r, g, b } = parseColorRgb(color);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  if (amount >= 0) {
    return `rgb(${clamp(r + (255 - r) * amount)}, ${clamp(g + (255 - g) * amount)}, ${clamp(b + (255 - b) * amount)})`;
  }
  const factor = 1 + amount;
  return `rgb(${clamp(r * factor)}, ${clamp(g * factor)}, ${clamp(b * factor)})`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

/**
 * Traces a bespoke, recognizable 2.5D dessert silhouette centered at (0, 0)
 * for all 24 canonical DessertShape values.
 */
export function traceDessertPath(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
): void {
  ctx.beginPath();
  switch (shape) {
    case 'butter_stick': {
      // Plump beveled butter bar with slight foil-wrapper end shoulder creases
      const w = rx;
      const h = ry * 0.92;
      const bevel = Math.min(w * 0.14, h * 0.34);
      ctx.moveTo(-w + bevel, -h);
      ctx.bezierCurveTo(-w * 0.4, -h * 1.06, w * 0.4, -h * 1.06, w - bevel, -h);
      ctx.quadraticCurveTo(w, -h, w, -h + bevel);
      ctx.quadraticCurveTo(w * 1.04, 0, w, h - bevel);
      ctx.quadraticCurveTo(w, h, w - bevel, h);
      ctx.bezierCurveTo(w * 0.4, h * 1.06, -w * 0.4, h * 1.06, -w + bevel, h);
      ctx.quadraticCurveTo(-w, h, -w, h - bevel);
      ctx.quadraticCurveTo(-w * 1.04, 0, -w, -h + bevel);
      ctx.quadraticCurveTo(-w, -h, -w + bevel, -h);
      ctx.closePath();
      break;
    }

    case 'apple': {
      // Classic dimpled apple with twin top lobes and gently tapered lower dimple
      ctx.moveTo(0, -ry * 0.74);
      ctx.bezierCurveTo(rx * 0.28, -ry * 1.08, rx * 1.06, -ry * 0.92, rx * 1.0, -ry * 0.06);
      ctx.bezierCurveTo(rx * 0.95, ry * 0.72, rx * 0.48, ry * 1.05, rx * 0.12, ry * 0.92);
      ctx.quadraticCurveTo(0, ry * 0.84, -rx * 0.12, ry * 0.92);
      ctx.bezierCurveTo(-rx * 0.48, ry * 1.05, -rx * 0.95, ry * 0.72, -rx * 1.0, -ry * 0.06);
      ctx.bezierCurveTo(-rx * 1.06, -ry * 0.92, -rx * 0.28, -ry * 1.08, 0, -ry * 0.74);
      ctx.closePath();
      break;
    }

    case 'goose_egg': {
      // Smooth tapered oval: delicately narrower crown, fuller plump bottom belly
      ctx.moveTo(0, -ry);
      ctx.bezierCurveTo(rx * 0.66, -ry * 0.98, rx * 1.02, -ry * 0.22, rx * 0.98, ry * 0.24);
      ctx.bezierCurveTo(rx * 0.94, ry * 0.76, rx * 0.54, ry * 1.02, 0, ry * 1.02);
      ctx.bezierCurveTo(-rx * 0.54, ry * 1.02, -rx * 0.94, ry * 0.76, -rx * 0.98, ry * 0.24);
      ctx.bezierCurveTo(-rx * 1.02, -ry * 0.22, -rx * 0.66, -ry * 0.98, 0, -ry);
      ctx.closePath();
      break;
    }

    case 'pineapple_bun': {
      // Plump domed bakery brioche bun with snug rounded base skirt
      ctx.moveTo(0, -ry * 0.98);
      ctx.bezierCurveTo(rx * 0.72, -ry * 0.98, rx * 1.06, -ry * 0.42, rx * 1.02, ry * 0.24);
      ctx.bezierCurveTo(rx * 0.98, ry * 0.74, rx * 0.68, ry * 0.94, 0, ry * 0.94);
      ctx.bezierCurveTo(-rx * 0.68, ry * 0.94, -rx * 0.98, ry * 0.74, -rx * 1.02, ry * 0.24);
      ctx.bezierCurveTo(-rx * 1.06, -ry * 0.42, -rx * 0.72, -ry * 0.98, 0, -ry * 0.98);
      ctx.closePath();
      break;
    }

    case 'macaron': {
      // Double-shell French macaron silhouette with ruffled pied waist indentation
      ctx.moveTo(0, -ry * 0.96);
      // Upper shell right dome
      ctx.bezierCurveTo(rx * 0.68, -ry * 0.96, rx * 1.04, -ry * 0.66, rx * 1.0, -ry * 0.28);
      // Upper pied ruffle & pinched cream waist
      ctx.bezierCurveTo(rx * 1.05, -ry * 0.14, rx * 0.88, -ry * 0.08, rx * 0.88, 0);
      ctx.bezierCurveTo(rx * 0.88, ry * 0.09, rx * 1.04, ry * 0.15, rx * 0.99, ry * 0.30);
      // Lower shell right dome
      ctx.bezierCurveTo(rx * 1.01, ry * 0.68, rx * 0.66, ry * 0.96, 0, ry * 0.96);
      // Lower shell left dome
      ctx.bezierCurveTo(-rx * 0.66, ry * 0.96, -rx * 1.01, ry * 0.68, -rx * 0.99, ry * 0.30);
      // Lower pied & pinched cream waist left
      ctx.bezierCurveTo(-rx * 1.04, ry * 0.15, -rx * 0.88, ry * 0.09, -rx * 0.88, 0);
      ctx.bezierCurveTo(-rx * 0.88, -ry * 0.08, -rx * 1.05, -ry * 0.14, -rx * 1.0, -ry * 0.28);
      // Upper shell left dome
      ctx.bezierCurveTo(-rx * 1.04, -ry * 0.66, -rx * 0.68, -ry * 0.96, 0, -ry * 0.96);
      ctx.closePath();
      break;
    }

    case 'donut': {
      // Plump torus ring with counter-clockwise inner hole (works with nonzero AND evenodd!)
      const rOuterX = rx;
      const rOuterY = ry;
      const holeScale = 0.35;
      ctx.ellipse(0, 0, rOuterX, rOuterY, 0, 0, Math.PI * 2, false);
      ctx.moveTo(rOuterX * holeScale, 0);
      ctx.ellipse(0, 0, rOuterX * holeScale, rOuterY * holeScale, 0, 0, Math.PI * 2, true);
      ctx.closePath();
      break;
    }

    case 'mochi': {
      // Plump chubby daifuku pillow: softly squashed dome with wide squishy cheeks
      ctx.moveTo(0, -ry * 0.92);
      ctx.bezierCurveTo(rx * 0.66, -ry * 0.94, rx * 1.05, -ry * 0.44, rx * 1.03, ry * 0.22);
      ctx.bezierCurveTo(rx * 1.01, ry * 0.78, rx * 0.64, ry * 0.96, 0, ry * 0.95);
      ctx.bezierCurveTo(-rx * 0.64, ry * 0.96, -rx * 1.01, ry * 0.78, -rx * 1.03, ry * 0.22);
      ctx.bezierCurveTo(-rx * 1.05, -ry * 0.44, -rx * 0.66, -ry * 0.94, 0, -ry * 0.92);
      ctx.closePath();
      break;
    }

    case 'peach': {
      // Plump Japanese white peach with heart-tipped top crown and full rosy cheeks
      ctx.moveTo(0, -ry * 1.02);
      ctx.bezierCurveTo(rx * 0.26, -ry * 0.84, rx * 1.04, -ry * 0.44, rx * 1.0, ry * 0.16);
      ctx.bezierCurveTo(rx * 0.96, ry * 0.74, rx * 0.54, ry * 1.02, 0.08 * rx, ry * 0.95);
      ctx.quadraticCurveTo(0, ry * 0.9, -0.08 * rx, ry * 0.95);
      ctx.bezierCurveTo(-rx * 0.54, ry * 1.02, -rx * 0.96, ry * 0.74, -rx * 1.0, ry * 0.16);
      ctx.bezierCurveTo(-rx * 1.04, -ry * 0.44, -rx * 0.26, -ry * 0.84, 0, -ry * 1.02);
      ctx.closePath();
      break;
    }

    case 'boba_ball': {
      // Plump bouncy chewy tapioca sphere with subtle gravity cushion at bottom
      ctx.moveTo(0, -ry * 0.96);
      ctx.bezierCurveTo(rx * 0.62, -ry * 0.96, rx * 1.0, -ry * 0.52, rx * 1.0, ry * 0.06);
      ctx.bezierCurveTo(rx * 1.0, ry * 0.68, rx * 0.62, ry * 0.98, 0, ry * 0.98);
      ctx.bezierCurveTo(-rx * 0.62, ry * 0.98, -rx * 1.0, ry * 0.68, -rx * 1.0, ry * 0.06);
      ctx.bezierCurveTo(-rx * 1.0, -ry * 0.52, -rx * 0.62, -ry * 0.96, 0, -ry * 0.96);
      ctx.closePath();
      break;
    }

    case 'ferrero': {
      // Organic bumpy hazelnut-studded faceted truffle sphere
      const bumps = 14;
      for (let i = 0; i <= bumps; i++) {
        const a0 = (i / bumps) * Math.PI * 2;
        const aMid = ((i + 0.5) / bumps) * Math.PI * 2;
        const a1 = ((i + 1) / bumps) * Math.PI * 2;
        const wobble0 = 0.93 + 0.06 * Math.sin(i * 2.7 + 0.4);
        const wobbleMid = 1.01 + 0.04 * Math.cos(i * 3.1 + 1.1);
        const wobble1 = 0.93 + 0.06 * Math.sin((i + 1) * 2.7 + 0.4);
        const x0 = Math.cos(a0) * rx * wobble0;
        const y0 = Math.sin(a0) * ry * wobble0;
        const xm = Math.cos(aMid) * rx * wobbleMid;
        const ym = Math.sin(aMid) * ry * wobbleMid;
        const x1 = Math.cos(a1) * rx * wobble1;
        const y1 = Math.sin(a1) * ry * wobble1;
        if (i === 0) {
          ctx.moveTo(x0, y0);
        }
        ctx.quadraticCurveTo(xm, ym, x1, y1);
      }
      ctx.closePath();
      break;
    }

    case 'cheesecake': {
      // Cute 2.5D rounded triangular Basque/souffle cheesecake wedge
      ctx.moveTo(-rx * 0.88, -ry * 0.22);
      // Curved top crust sweeping up-right toward back arc
      ctx.bezierCurveTo(-rx * 0.34, -ry * 0.96, rx * 0.48, -ry * 1.02, rx * 0.92, -ry * 0.42);
      // Right rear curved edge dropping down
      ctx.bezierCurveTo(rx * 1.02, -ry * 0.16, rx * 1.0, ry * 0.34, rx * 0.86, ry * 0.68);
      // Bottom graham crust sweeping back left
      ctx.bezierCurveTo(rx * 0.48, ry * 0.94, -rx * 0.44, ry * 0.96, -rx * 0.86, ry * 0.72);
      // Rounded left front tip rising up
      ctx.bezierCurveTo(-rx * 1.02, ry * 0.56, -rx * 1.02, ry * 0.02, -rx * 0.88, -ry * 0.22);
      ctx.closePath();
      break;
    }

    case 'pudding_brick': {
      // Tapered plump flan/purin pudding block with cozy rounded shoulders and wider base
      const topW = rx * 0.78;
      const botW = rx * 0.98;
      const topY = -ry * 0.9;
      const botY = ry * 0.92;
      ctx.moveTo(-topW * 0.78, topY);
      ctx.bezierCurveTo(-topW * 0.25, topY - ry * 0.08, topW * 0.25, topY - ry * 0.08, topW * 0.78, topY);
      ctx.quadraticCurveTo(topW * 1.04, topY + ry * 0.02, topW * 1.06, topY + ry * 0.28);
      ctx.bezierCurveTo(topW * 1.12, 0, botW * 1.04, botY * 0.55, botW, botY - ry * 0.22);
      ctx.quadraticCurveTo(botW, botY, botW * 0.76, botY + ry * 0.03);
      ctx.bezierCurveTo(botW * 0.25, botY + ry * 0.08, -botW * 0.25, botY + ry * 0.08, -botW * 0.76, botY + ry * 0.03);
      ctx.quadraticCurveTo(-botW, botY, -botW, botY - ry * 0.22);
      ctx.bezierCurveTo(-botW * 1.04, botY * 0.55, -topW * 1.12, 0, -topW * 1.06, topY + ry * 0.28);
      ctx.quadraticCurveTo(-topW * 1.04, topY + ry * 0.02, -topW * 0.78, topY);
      ctx.closePath();
      break;
    }

    case 'marshmallow': {
      // Dreamy 6-lobe scalloped pillow cloud silhouette
      const lobes = 6;
      const valley = (i: number) => {
        const angle = ((i + 0.5) / lobes) * Math.PI * 2 - Math.PI / 2;
        return {
          x: Math.cos(angle) * rx * 0.78,
          y: Math.sin(angle) * ry * 0.78,
        };
      };
      const startV = valley(lobes - 1);
      ctx.moveTo(startV.x, startV.y);
      for (let i = 0; i < lobes; i++) {
        const angle = (i / lobes) * Math.PI * 2 - Math.PI / 2;
        const c1a = angle - 0.34;
        const c2a = angle + 0.34;
        const vNext = valley(i);
        ctx.bezierCurveTo(
          Math.cos(c1a) * rx * 1.12,
          Math.sin(c1a) * ry * 1.12,
          Math.cos(c2a) * rx * 1.12,
          Math.sin(c2a) * ry * 1.12,
          vNext.x,
          vNext.y,
        );
      }
      ctx.closePath();
      break;
    }

    case 'ice_brick': {
      // Faceted chamfered crystal ice cube (crisp beveled octagon with soft micro-corners)
      const cx = rx * 0.96;
      const cy = ry * 0.96;
      const chX = rx * 0.28;
      const chY = ry * 0.28;
      const verts: Array<[number, number]> = [
        [-cx + chX, -cy],
        [cx - chX, -cy],
        [cx, -cy + chY],
        [cx, cy - chY],
        [cx - chX, cy],
        [-cx + chX, cy],
        [-cx, cy - chY],
        [-cx, -cy + chY],
      ];
      for (let i = 0; i < verts.length; i++) {
        const prev = verts[(i - 1 + verts.length) % verts.length];
        const curr = verts[i];
        const next = verts[(i + 1) % verts.length];
        const pInX = curr[0] + (prev[0] - curr[0]) * 0.14;
        const pInY = curr[1] + (prev[1] - curr[1]) * 0.14;
        const pOutX = curr[0] + (next[0] - curr[0]) * 0.14;
        const pOutY = curr[1] + (next[1] - curr[1]) * 0.14;
        if (i === 0) {
          ctx.moveTo(pInX, pInY);
        } else {
          ctx.lineTo(pInX, pInY);
        }
        ctx.quadraticCurveTo(curr[0], curr[1], pOutX, pOutY);
      }
      ctx.closePath();
      break;
    }

    case 'galaxy_orb': {
      // Crisp luminous celestial candy crystal sphere
      ctx.ellipse(0, 0, rx * 0.95, ry * 0.95, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }

    case 'sakura_pastry': {
      // Authentic 5-petal scalloped sakura blossom tart with delicate tip notches
      const petals = 5;
      for (let i = 0; i < petals; i++) {
        const baseA = (i / petals) * Math.PI * 2 - Math.PI / 2;
        const halfStep = Math.PI / petals;
        const aLeftValley = baseA - halfStep;
        const aRightValley = baseA + halfStep;
        const aLeftLobe = baseA - halfStep * 0.42;
        const aRightLobe = baseA + halfStep * 0.42;

        const vx0 = Math.cos(aLeftValley) * rx * 0.62;
        const vy0 = Math.sin(aLeftValley) * ry * 0.62;
        const lx = Math.cos(aLeftLobe) * rx * 1.08;
        const ly = Math.sin(aLeftLobe) * ry * 1.08;
        const notchX = Math.cos(baseA) * rx * 0.87;
        const notchY = Math.sin(baseA) * ry * 0.87;
        const rx2 = Math.cos(aRightLobe) * rx * 1.08;
        const ry2 = Math.sin(aRightLobe) * ry * 1.08;
        const vx1 = Math.cos(aRightValley) * rx * 0.62;
        const vy1 = Math.sin(aRightValley) * ry * 0.62;

        if (i === 0) {
          ctx.moveTo(vx0, vy0);
        }
        ctx.bezierCurveTo(
          Math.cos(baseA - halfStep * 0.88) * rx * 0.98,
          Math.sin(baseA - halfStep * 0.88) * ry * 0.98,
          lx,
          ly,
          notchX,
          notchY,
        );
        ctx.bezierCurveTo(
          rx2,
          ry2,
          Math.cos(baseA + halfStep * 0.88) * rx * 0.98,
          Math.sin(baseA + halfStep * 0.88) * ry * 0.98,
          vx1,
          vy1,
        );
      }
      ctx.closePath();
      break;
    }

    case 'custard_bun': {
      // Plump steamed dim-sum bao silhouette with cute pinched top crown
      ctx.moveTo(0, -ry * 1.02);
      ctx.bezierCurveTo(rx * 0.24, -ry * 0.94, rx * 0.44, -ry * 0.78, rx * 0.72, -ry * 0.56);
      ctx.bezierCurveTo(rx * 1.06, -ry * 0.26, rx * 1.06, ry * 0.42, rx * 0.84, ry * 0.78);
      ctx.bezierCurveTo(rx * 0.6, ry * 0.98, -rx * 0.6, ry * 0.98, -rx * 0.84, ry * 0.78);
      ctx.bezierCurveTo(-rx * 1.06, ry * 0.42, -rx * 1.06, -ry * 0.26, -rx * 0.72, -ry * 0.56);
      ctx.bezierCurveTo(-rx * 0.44, -ry * 0.78, -rx * 0.24, -ry * 0.94, 0, -ry * 1.02);
      ctx.closePath();
      break;
    }

    case 'matryoshka': {
      // Iconic Russian nesting doll: round head, gently pinched waist, wide curved skirt base
      ctx.moveTo(0, -ry * 0.98);
      ctx.bezierCurveTo(rx * 0.52, -ry * 0.98, rx * 0.74, -ry * 0.68, rx * 0.68, -ry * 0.34);
      // Soft neck pinch
      ctx.bezierCurveTo(rx * 0.65, -ry * 0.22, rx * 0.74, -ry * 0.14, rx * 0.88, ry * 0.04);
      // Wide lower belly
      ctx.bezierCurveTo(rx * 1.06, ry * 0.32, rx * 0.98, ry * 0.82, rx * 0.64, ry * 0.96);
      // Flat cozy doll base
      ctx.bezierCurveTo(rx * 0.32, ry * 1.02, -rx * 0.32, ry * 1.02, -rx * 0.64, ry * 0.96);
      ctx.bezierCurveTo(-rx * 0.98, ry * 0.82, -rx * 1.06, ry * 0.32, -rx * 0.88, ry * 0.04);
      ctx.bezierCurveTo(-rx * 0.74, -ry * 0.14, -rx * 0.65, -ry * 0.22, -rx * 0.68, -ry * 0.34);
      ctx.bezierCurveTo(-rx * 0.74, -ry * 0.68, -rx * 0.52, -ry * 0.98, 0, -ry * 0.98);
      ctx.closePath();
      break;
    }

    case 'gummy_bear': {
      // Cute round-eared plump gummy bear silhouette with tucked paws and chubby feet
      ctx.moveTo(0, -ry * 0.86);
      // Right ear
      ctx.bezierCurveTo(rx * 0.26, -ry * 0.88, rx * 0.34, -ry * 1.06, rx * 0.58, -ry * 1.0);
      ctx.bezierCurveTo(rx * 0.82, -ry * 0.94, rx * 0.82, -ry * 0.64, rx * 0.64, -ry * 0.52);
      // Right cheek to neck
      ctx.bezierCurveTo(rx * 0.80, -ry * 0.34, rx * 0.74, -ry * 0.08, rx * 0.58, -ry * 0.02);
      // Right stubby paw bump
      ctx.bezierCurveTo(rx * 0.96, ry * 0.04, rx * 1.02, ry * 0.34, rx * 0.78, ry * 0.42);
      // Right belly & foot
      ctx.bezierCurveTo(rx * 0.92, ry * 0.62, rx * 0.88, ry * 0.98, rx * 0.48, ry * 0.98);
      ctx.bezierCurveTo(rx * 0.24, ry * 0.98, rx * 0.14, ry * 0.84, 0, ry * 0.84);
      // Left foot & belly
      ctx.bezierCurveTo(-rx * 0.14, ry * 0.84, -rx * 0.24, ry * 0.98, -rx * 0.48, ry * 0.98);
      ctx.bezierCurveTo(-rx * 0.88, ry * 0.98, -rx * 0.92, ry * 0.62, -rx * 0.78, ry * 0.42);
      // Left stubby paw bump
      ctx.bezierCurveTo(-rx * 1.02, ry * 0.34, -rx * 0.96, ry * 0.04, -rx * 0.58, -ry * 0.02);
      // Left cheek
      ctx.bezierCurveTo(-rx * 0.74, -ry * 0.08, -rx * 0.80, -ry * 0.34, -rx * 0.64, -ry * 0.52);
      // Left ear
      ctx.bezierCurveTo(-rx * 0.82, -ry * 0.64, -rx * 0.82, -ry * 0.94, -rx * 0.58, -ry * 1.0);
      ctx.bezierCurveTo(-rx * 0.34, -ry * 1.06, -rx * 0.26, -ry * 0.88, 0, -ry * 0.86);
      ctx.closePath();
      break;
    }

    case 'bubblegum': {
      // Glossy twin-knot wrapped candy sphere silhouette
      const ballR = rx * 0.72;
      const ballRy = ry * 0.86;
      ctx.moveTo(0, -ballRy);
      ctx.bezierCurveTo(ballR * 0.68, -ballRy, ballR * 1.02, -ballRy * 0.56, ballR * 0.96, -ballRy * 0.18);
      // Right twisted candy wrapper flare
      ctx.bezierCurveTo(rx * 0.86, -ry * 0.18, rx * 0.96, -ry * 0.46, rx * 1.08, -ry * 0.36);
      ctx.bezierCurveTo(rx * 1.12, -ry * 0.1, rx * 1.12, ry * 0.1, rx * 1.08, ry * 0.36);
      ctx.bezierCurveTo(rx * 0.96, ry * 0.46, rx * 0.86, ry * 0.18, ballR * 0.96, ballRy * 0.18);
      // Bottom curve
      ctx.bezierCurveTo(ballR * 1.02, ballRy * 0.56, ballR * 0.68, ballRy, 0, ballRy);
      ctx.bezierCurveTo(-ballR * 0.68, ballRy, -ballR * 1.02, ballRy * 0.56, -ballR * 0.96, ballRy * 0.18);
      // Left twisted candy wrapper flare
      ctx.bezierCurveTo(-rx * 0.86, ry * 0.18, -rx * 0.96, ry * 0.46, -rx * 1.08, ry * 0.36);
      ctx.bezierCurveTo(-rx * 1.12, ry * 0.1, -rx * 1.12, -ry * 0.1, -rx * 1.08, -ry * 0.36);
      ctx.bezierCurveTo(-rx * 0.96, -ry * 0.46, -rx * 0.86, -ry * 0.18, -ballR * 0.96, -ballRy * 0.18);
      ctx.bezierCurveTo(-ballR * 1.02, -ballRy * 0.56, -ballR * 0.68, -ballRy, 0, -ballRy);
      ctx.closePath();
      break;
    }

    case 'blueberry_mousse': {
      // Sleek French patisserie mirror-glaze dome cake on delicate biscuit base
      ctx.moveTo(0, -ry * 0.92);
      ctx.bezierCurveTo(rx * 0.66, -ry * 0.92, rx * 1.02, -ry * 0.38, rx * 0.98, ry * 0.46);
      ctx.quadraticCurveTo(rx * 0.98, ry * 0.88, rx * 0.72, ry * 0.92);
      ctx.bezierCurveTo(rx * 0.3, ry * 0.98, -rx * 0.3, ry * 0.98, -rx * 0.72, ry * 0.92);
      ctx.quadraticCurveTo(-rx * 0.98, ry * 0.88, -rx * 0.98, ry * 0.46);
      ctx.bezierCurveTo(-rx * 1.02, -ry * 0.38, -rx * 0.66, -ry * 0.92, 0, -ry * 0.92);
      ctx.closePath();
      break;
    }

    case 'golden_pie': {
      // Crimped 16-scallop artisanal golden pie crust silhouette
      const scallops = 16;
      for (let i = 0; i < scallops; i++) {
        const a0 = (i / scallops) * Math.PI * 2;
        const aMid = ((i + 0.5) / scallops) * Math.PI * 2;
        const a1 = ((i + 1) / scallops) * Math.PI * 2;
        const x0 = Math.cos(a0) * rx * 0.9;
        const y0 = Math.sin(a0) * ry * 0.9;
        const xm = Math.cos(aMid) * rx * 1.06;
        const ym = Math.sin(aMid) * ry * 1.06;
        const x1 = Math.cos(a1) * rx * 0.9;
        const y1 = Math.sin(a1) * ry * 0.9;
        if (i === 0) {
          ctx.moveTo(x0, y0);
        }
        ctx.quadraticCurveTo(xm, ym, x1, y1);
      }
      ctx.closePath();
      break;
    }

    case 'alarm_clock': {
      // Round pastel retro clock casing (twin bells & feet drawn in exterior accents)
      ctx.ellipse(0, ry * 0.06, rx * 0.9, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.closePath();
      break;
    }

    case 'retro_brick': {
      // Rounded retro candy-bar phone silhouette with cute stubby top-right antenna nub
      const w = rx * 0.84;
      const h = ry * 0.94;
      const corner = Math.min(w * 0.42, h * 0.24);
      const antX = w * 0.34;
      const antW = w * 0.28;
      const antTop = -h - ry * 0.14;
      ctx.moveTo(-w + corner, -h);
      ctx.lineTo(antX, -h);
      // Cute rounded stubby retro antenna
      ctx.lineTo(antX, antTop + antW * 0.42);
      ctx.quadraticCurveTo(antX, antTop, antX + antW * 0.5, antTop);
      ctx.quadraticCurveTo(antX + antW, antTop, antX + antW, antTop + antW * 0.42);
      ctx.lineTo(antX + antW, -h);
      ctx.lineTo(w - corner, -h);
      ctx.quadraticCurveTo(w, -h, w, -h + corner);
      // Slight ergonomic waist taper on sides
      ctx.bezierCurveTo(w * 1.03, -h * 0.15, w * 0.96, h * 0.35, w * 0.94, h - corner);
      ctx.quadraticCurveTo(w * 0.94, h, w * 0.94 - corner, h);
      ctx.lineTo(-w * 0.94 + corner, h);
      ctx.quadraticCurveTo(-w * 0.94, h, -w * 0.94, h - corner);
      ctx.bezierCurveTo(-w * 0.96, h * 0.35, -w * 1.03, -h * 0.15, -w, -h + corner);
      ctx.quadraticCurveTo(-w, -h, -w + corner, -h);
      ctx.closePath();
      break;
    }
  }
}

/**
 * Draws exterior 2.5D accessories that sit BEHIND the main clipped dessert silhouette
 * (such as the galaxy orb's back Saturn ring, Ferrero's pleated gold paper cup back,
 * and the alarm clock's little stubby feet & bell stems).
 */
export function drawShapeExteriorBack(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  elapsedMs: number,
  mood: FaceMood = 'happy',
): void {
  switch (shape) {
    case 'galaxy_orb': {
      // Back half of tilted iridescent Saturn ring
      ctx.save();
      const tilt = -0.34 + Math.sin(elapsedMs * 0.0014) * 0.04;
      ctx.rotate(tilt);
      const ringGrad = ctx.createLinearGradient(-rx * 1.45, 0, rx * 1.45, 0);
      ringGrad.addColorStop(0, 'rgba(255, 224, 165, 0.12)');
      ringGrad.addColorStop(0.3, 'rgba(220, 195, 255, 0.65)');
      ringGrad.addColorStop(0.65, 'rgba(255, 200, 232, 0.68)');
      ringGrad.addColorStop(1, 'rgba(175, 235, 255, 0.14)');
      ctx.strokeStyle = ringGrad;
      ctx.lineWidth = Math.max(3, rx * 0.11);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.34, ry * 0.34, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = Math.max(1.2, rx * 0.03);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.44, ry * 0.38, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'ferrero': {
      // Back rim of pleated golden foil paper liner cup
      ctx.save();
      const cupTopY = ry * 0.28;
      const cupBotY = ry * 1.04;
      const topW = rx * 1.12;
      const botW = rx * 0.86;
      const grad = ctx.createLinearGradient(-topW, cupTopY, topW, cupBotY);
      grad.addColorStop(0, '#9E6B24');
      grad.addColorStop(0.5, '#D49E3D');
      grad.addColorStop(1, '#7D5116');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-topW, cupTopY);
      ctx.lineTo(topW, cupTopY);
      ctx.lineTo(botW, cupBotY);
      ctx.lineTo(-botW, cupBotY);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'alarm_clock': {
      // Cute stubby metallic pastel feet + twin bell stalks behind casing
      ctx.save();
      const vibe =
        mood === 'panic' || mood === 'blush'
          ? Math.sin(elapsedMs * 0.055) * 0.06
          : Math.sin(elapsedMs * 0.004) * 0.015;
      ctx.rotate(vibe);
      const footColor = shiftColor(layer.rimColor, 0.1);
      ctx.strokeStyle = footColor;
      ctx.lineWidth = Math.max(4, rx * 0.13);
      ctx.lineCap = 'round';
      // Left foot
      ctx.beginPath();
      ctx.moveTo(-rx * 0.45, ry * 0.72);
      ctx.lineTo(-rx * 0.64, ry * 0.98);
      ctx.stroke();
      // Right foot
      ctx.beginPath();
      ctx.moveTo(rx * 0.45, ry * 0.72);
      ctx.lineTo(rx * 0.64, ry * 0.98);
      ctx.stroke();
      // Top bell stalks & hammer post
      ctx.lineWidth = Math.max(3, rx * 0.09);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.42, -ry * 0.62);
      ctx.lineTo(-rx * 0.64, -ry * 0.88);
      ctx.moveTo(rx * 0.42, -ry * 0.62);
      ctx.lineTo(rx * 0.64, -ry * 0.88);
      ctx.moveTo(0, -ry * 0.76);
      ctx.lineTo(0, -ry * 1.0);
      ctx.stroke();
      ctx.restore();
      break;
    }

    default:
      break;
  }
}

/**
 * Draws exterior 2.5D accessories that sit IN FRONT of the clipped dessert silhouette
 * (apple leaf & stem, peach leaves, Ferrero gold pleated cup front & top seal,
 * galaxy orb front Saturn ring, blueberry mousse twin berries, alarm clock twin bells).
 */
export function drawShapeExteriorFront(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  elapsedMs: number,
  mood: FaceMood = 'happy',
): void {
  switch (shape) {
    case 'apple': {
      ctx.save();
      // Curved glossy chocolate-wood stem tucked neatly into the top dimple
      ctx.strokeStyle = '#6D432C';
      ctx.lineWidth = Math.max(3, rx * 0.085);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.7);
      ctx.quadraticCurveTo(rx * 0.03, -ry * 0.98, rx * 0.14, -ry * 1.12);
      ctx.stroke();

      // Tiny highlight on stem
      ctx.strokeStyle = 'rgba(255, 232, 208, 0.55)';
      ctx.lineWidth = Math.max(1.2, rx * 0.028);
      ctx.beginPath();
      ctx.moveTo(rx * 0.01, -ry * 0.76);
      ctx.quadraticCurveTo(rx * 0.04, -ry * 0.95, rx * 0.11, -ry * 1.07);
      ctx.stroke();

      // Plump candied emerald leaf
      ctx.translate(rx * 0.07, -ry * 0.94);
      ctx.rotate(-0.42 + Math.sin(elapsedMs * 0.0025) * 0.04);
      const leafGrad = ctx.createLinearGradient(0, -ry * 0.22, rx * 0.45, ry * 0.08);
      leafGrad.addColorStop(0, '#9BF073');
      leafGrad.addColorStop(0.55, '#4EC45F');
      leafGrad.addColorStop(1, '#2D8B46');
      ctx.fillStyle = leafGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(rx * 0.14, -ry * 0.26, rx * 0.42, -ry * 0.2, rx * 0.46, -ry * 0.02);
      ctx.bezierCurveTo(rx * 0.34, ry * 0.14, rx * 0.1, ry * 0.12, 0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = Math.max(1, rx * 0.02);
      ctx.beginPath();
      ctx.moveTo(rx * 0.06, -ry * 0.02);
      ctx.quadraticCurveTo(rx * 0.22, -ry * 0.07, rx * 0.36, -ry * 0.03);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'peach': {
      // Twin delicate blush-mint leaves hugging the lower-right shoulder
      ctx.save();
      const drawLeaf = (x: number, y: number, rot: number, sx: number) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);
        ctx.scale(sx, 1);
        const lg = ctx.createLinearGradient(0, -ry * 0.12, rx * 0.42, ry * 0.12);
        lg.addColorStop(0, '#A5F09D');
        lg.addColorStop(0.6, '#5BC675');
        lg.addColorStop(1, '#399655');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(rx * 0.15, -ry * 0.2, rx * 0.4, -ry * 0.16, rx * 0.46, 0);
        ctx.bezierCurveTo(rx * 0.35, ry * 0.16, rx * 0.12, ry * 0.14, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = Math.max(1, rx * 0.018);
        ctx.beginPath();
        ctx.moveTo(rx * 0.05, 0);
        ctx.lineTo(rx * 0.36, -ry * 0.01);
        ctx.stroke();
        ctx.restore();
      };
      drawLeaf(rx * 0.52, ry * 0.68, -0.35, 1);
      drawLeaf(-rx * 0.52, ry * 0.72, 0.42, -0.82);
      ctx.restore();
      break;
    }

    case 'ferrero': {
      // Pleated metallic gold-foil paper cup cradling the lower third + iconic gold oval label
      ctx.save();
      const cupTopY = ry * 0.44;
      const cupBotY = ry * 1.04;
      const pleats = 9;
      const topW = rx * 1.06;
      const botW = rx * 0.84;

      ctx.beginPath();
      ctx.moveTo(-topW, cupTopY);
      for (let i = 0; i <= pleats; i++) {
        const t = i / pleats;
        const x = -topW + t * topW * 2;
        const yOff = i % 2 === 0 ? -ry * 0.05 : ry * 0.04;
        ctx.lineTo(x, cupTopY + yOff);
      }
      ctx.lineTo(botW, cupBotY);
      ctx.quadraticCurveTo(0, cupBotY + ry * 0.09, -botW, cupBotY);
      ctx.closePath();

      const foilGrad = ctx.createLinearGradient(-topW, cupTopY, topW, cupTopY);
      foilGrad.addColorStop(0, '#B88122');
      foilGrad.addColorStop(0.22, '#F7D774');
      foilGrad.addColorStop(0.45, '#C88F29');
      foilGrad.addColorStop(0.7, '#FFF0A8');
      foilGrad.addColorStop(1, '#9E6817');
      ctx.fillStyle = foilGrad;
      ctx.fill();

      // Subtle vertical metallic pleats
      for (let i = 1; i < pleats; i++) {
        const t = i / pleats;
        const xTop = -topW + t * topW * 2;
        const xBot = -botW + t * botW * 2;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255, 248, 210, 0.55)' : 'rgba(110, 68, 12, 0.42)';
        ctx.lineWidth = Math.max(1.2, rx * 0.025);
        ctx.beginPath();
        ctx.moveTo(xTop, cupTopY);
        ctx.lineTo(xBot, cupBotY);
        ctx.stroke();
      }

      // Cute boutique cream-and-gold oval sticker perched near crown
      ctx.translate(0, -ry * 0.72);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#FFFDF5';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.3, ry * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D9A136';
      ctx.lineWidth = Math.max(1.4, rx * 0.028);
      ctx.stroke();
      ctx.fillStyle = '#8C5920';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.16, ry * 0.04, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'galaxy_orb': {
      // Front half of iridescent Saturn ring + orbiting tiny diamond starlets
      ctx.save();
      const tilt = -0.34 + Math.sin(elapsedMs * 0.0014) * 0.04;
      ctx.rotate(tilt);

      const frontGrad = ctx.createLinearGradient(-rx * 1.4, 0, rx * 1.4, 0);
      frontGrad.addColorStop(0, 'rgba(175, 235, 255, 0.25)');
      frontGrad.addColorStop(0.28, 'rgba(255, 218, 245, 0.92)');
      frontGrad.addColorStop(0.55, 'rgba(255, 245, 195, 0.96)');
      frontGrad.addColorStop(0.82, 'rgba(195, 215, 255, 0.85)');
      frontGrad.addColorStop(1, 'rgba(255, 224, 165, 0.2)');
      ctx.strokeStyle = frontGrad;
      ctx.lineWidth = Math.max(3.5, rx * 0.12);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.34, ry * 0.34, 0, 0, Math.PI);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = Math.max(1.2, rx * 0.032);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 1.24, ry * 0.3, 0, 0.15, Math.PI - 0.15);
      ctx.stroke();

      // Tiny orbiting sparkle star on ring
      const orbA = (elapsedMs * 0.0018) % (Math.PI * 2);
      if (Math.sin(orbA) >= -0.2) {
        const sx = Math.cos(orbA) * rx * 1.34;
        const sy = Math.sin(orbA) * ry * 0.34;
        drawFourPointStar(ctx, sx, sy, Math.max(4, rx * 0.12), '#FFFDF0');
      }
      ctx.restore();
      break;
    }

    case 'blueberry_mousse': {
      // Twin glossy plump blueberries + crisp mint leaf + gold flake on top crown
      ctx.save();
      const drawBerry = (bx: number, by: number, br: number) => {
        const bg = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.1, bx, by, br);
        bg.addColorStop(0, '#8A9CFF');
        bg.addColorStop(0.45, '#4654B8');
        bg.addColorStop(1, '#23286B');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        // Tiny blueberry star crown
        ctx.fillStyle = '#1C1E52';
        ctx.beginPath();
        ctx.arc(bx + br * 0.1, by - br * 0.62, br * 0.24, 0, Math.PI * 2);
        ctx.fill();
        // Wet white specular dot
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.ellipse(bx - br * 0.32, by - br * 0.3, br * 0.24, br * 0.14, -0.5, 0, Math.PI * 2);
        ctx.fill();
      };

      // Mint leaf tucked behind berries
      ctx.save();
      ctx.translate(rx * 0.12, -ry * 0.86);
      ctx.rotate(-0.48);
      ctx.fillStyle = '#5FD182';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(rx * 0.22, -ry * 0.2, rx * 0.38, -ry * 0.04);
      ctx.quadraticCurveTo(rx * 0.22, ry * 0.14, 0, 0);
      ctx.fill();
      ctx.restore();

      const berryR = Math.max(6, Math.min(rx, ry) * 0.21);
      drawBerry(-rx * 0.15, -ry * 0.88, berryR);
      drawBerry(rx * 0.14, -ry * 0.84, berryR * 0.9);
      ctx.restore();
      break;
    }

    case 'alarm_clock': {
      // Twin glossy retro bells + vibrating striker hammer on top!
      ctx.save();
      const ringSpeed = mood === 'panic' ? 0.075 : mood === 'blush' ? 0.055 : 0.008;
      const ringAmp = mood === 'panic' ? 0.11 : mood === 'blush' ? 0.07 : 0.015;
      const bellWobble = Math.sin(elapsedMs * ringSpeed) * ringAmp;

      const drawBell = (side: -1 | 1) => {
        ctx.save();
        ctx.translate(side * rx * 0.62, -ry * 0.72);
        ctx.rotate(side * 0.52 + bellWobble * side);
        const bellGrad = ctx.createRadialGradient(
          -rx * 0.08,
          -ry * 0.14,
          rx * 0.03,
          0,
          0,
          rx * 0.36,
        );
        bellGrad.addColorStop(0, '#FFFFFF');
        bellGrad.addColorStop(0.28, layer.highlightColor);
        bellGrad.addColorStop(0.75, layer.color);
        bellGrad.addColorStop(1, layer.rimColor);
        ctx.fillStyle = bellGrad;
        ctx.beginPath();
        ctx.arc(0, 0, rx * 0.33, Math.PI, 0, false);
        ctx.quadraticCurveTo(rx * 0.35, ry * 0.1, 0, ry * 0.08);
        ctx.quadraticCurveTo(-rx * 0.35, ry * 0.1, -rx * 0.33, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = withAlpha(layer.rimColor, 0.75);
        ctx.lineWidth = Math.max(1.2, rx * 0.025);
        ctx.stroke();

        // Bell sheen dot
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.ellipse(-rx * 0.1, -ry * 0.15, rx * 0.11, ry * 0.055, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };

      drawBell(-1);
      drawBell(1);

      // Cute center striker ball
      ctx.save();
      ctx.translate(0, -ry * 0.98);
      ctx.rotate(bellWobble * 2.2);
      ctx.fillStyle = '#FFE082';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3.5, rx * 0.095), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#D49A2A';
      ctx.lineWidth = Math.max(1, rx * 0.02);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
      break;
    }

    default:
      break;
  }
}

function drawFourPointStar(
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
  const inner = r * 0.28;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const dist = i % 2 === 0 ? r : inner;
    const px = Math.cos(a) * dist;
    const py = Math.sin(a) * dist;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the 3D studio volume base gradient tuned to each ShellMaterial.
 */
function drawMaterialBaseVolume(
  ctx: CanvasRenderingContext2D,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
): void {
  const maxR = Math.max(rx, ry);
  const grad = ctx.createRadialGradient(
    -rx * 0.32,
    -ry * 0.36,
    maxR * 0.06,
    0,
    ry * 0.08,
    maxR * 1.18,
  );

  switch (layer.material) {
    case 'sugar':
      // High-gloss tanghulu/glass-candy luminous center & jewel-saturated rim
      grad.addColorStop(0, shiftColor(layer.highlightColor, 0.45));
      grad.addColorStop(0.28, layer.highlightColor);
      grad.addColorStop(0.68, layer.color);
      grad.addColorStop(1, shiftColor(layer.rimColor, -0.08));
      break;

    case 'ice':
      // Translucent frosty crystal gradient with cool luminous edge
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.22, shiftColor(layer.highlightColor, 0.35));
      grad.addColorStop(0.65, layer.color);
      grad.addColorStop(0.92, layer.rimColor);
      grad.addColorStop(1, shiftColor(layer.highlightColor, 0.2));
      break;

    case 'chocolate':
      // Deep velvety ganache cocoa luster
      grad.addColorStop(0, shiftColor(layer.highlightColor, 0.12));
      grad.addColorStop(0.32, layer.color);
      grad.addColorStop(0.76, shiftColor(layer.color, -0.22));
      grad.addColorStop(1, shiftColor(layer.rimColor, -0.25));
      break;

    case 'pastry':
      // Warm toasted golden bakery crust
      grad.addColorStop(0, shiftColor(layer.highlightColor, 0.25));
      grad.addColorStop(0.42, layer.color);
      grad.addColorStop(0.84, layer.rimColor);
      grad.addColorStop(1, shiftColor(layer.rimColor, -0.14));
      break;

    case 'ceramic':
      // Silky pearlescent porcelain luster
      grad.addColorStop(0, '#FFFFFF');
      grad.addColorStop(0.35, layer.highlightColor);
      grad.addColorStop(0.75, layer.color);
      grad.addColorStop(1, layer.rimColor);
      break;

    case 'wax':
    default:
      // Lush creamy semi-translucent boutique sealing wax
      grad.addColorStop(0, shiftColor(layer.highlightColor, 0.3));
      grad.addColorStop(0.32, layer.highlightColor);
      grad.addColorStop(0.72, layer.color);
      grad.addColorStop(1, layer.rimColor);
      break;
  }

  ctx.fillStyle = grad;
  ctx.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);

  // Soft studio bounced rim light along lower-right curve (classic 2.5D tabletop depth!)
  const bounce = ctx.createRadialGradient(
    rx * 0.44,
    ry * 0.56,
    maxR * 0.05,
    rx * 0.36,
    ry * 0.48,
    maxR * 0.85,
  );
  bounce.addColorStop(0, withAlpha(shiftColor(layer.highlightColor, 0.55), 0.34));
  bounce.addColorStop(0.55, withAlpha(layer.highlightColor, 0.1));
  bounce.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);

  // Subtle top-to-bottom ambient occlusion depth
  const aoGrad = ctx.createLinearGradient(0, -ry, 0, ry);
  aoGrad.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  aoGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0)');
  aoGrad.addColorStop(1, withAlpha(shiftColor(layer.rimColor, -0.35), 0.28));
  ctx.fillStyle = aoGrad;
  ctx.fillRect(-rx * 1.3, -ry * 1.3, rx * 2.6, ry * 2.6);
}

/**
 * Draws shape-specific signature anatomical surface features inside the clipped body.
 */
function drawSignatureShapeFeatures(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  mood: FaceMood,
  elapsedMs: number,
): void {
  switch (shape) {
    case 'butter_stick': {
      // Beveled butter-bar top catch facet + subtle wrapper-fold end creases
      ctx.save();
      const topFacet = ctx.createLinearGradient(0, -ry, 0, -ry * 0.32);
      topFacet.addColorStop(0, 'rgba(255, 255, 245, 0.42)');
      topFacet.addColorStop(1, 'rgba(255, 255, 245, 0)');
      ctx.fillStyle = topFacet;
      ctx.fillRect(-rx * 0.88, -ry * 0.92, rx * 1.76, ry * 0.56);

      // Subtle embossed foil end creases & pat markings
      ctx.strokeStyle = withAlpha(layer.rimColor, 0.35);
      ctx.lineWidth = Math.max(1.4, rx * 0.02);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.78, -ry * 0.75);
        ctx.quadraticCurveTo(side * rx * 0.84, 0, side * rx * 0.78, ry * 0.75);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'apple': {
      // Subtle top dimple shadow where the stem nestles
      ctx.save();
      const dimple = ctx.createRadialGradient(0, -ry * 0.74, rx * 0.02, 0, -ry * 0.72, rx * 0.34);
      dimple.addColorStop(0, withAlpha(shiftColor(layer.rimColor, -0.3), 0.46));
      dimple.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = dimple;
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.72, rx * 0.34, ry * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'goose_egg': {
      // Delicate porcelain eggshell micro-speckles
      ctx.save();
      const rng = createSeededRng(1042);
      for (let i = 0; i < 24; i++) {
        const px = (rng() * 2 - 1) * rx * 0.82;
        const py = (rng() * 2 - 1) * ry * 0.82;
        const r = (0.8 + rng() * 1.6) * (Math.min(rx, ry) / 70);
        ctx.fillStyle = withAlpha(shiftColor(layer.rimColor, -0.15), 0.18 + rng() * 0.16);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.6, r), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'pineapple_bun': {
      // Warm pale toasted bakery base skirt below the golden cookie dome
      ctx.save();
      const skirtGrad = ctx.createLinearGradient(0, ry * 0.42, 0, ry);
      skirtGrad.addColorStop(0, 'rgba(255, 240, 212, 0)');
      skirtGrad.addColorStop(0.45, 'rgba(255, 236, 198, 0.52)');
      skirtGrad.addColorStop(1, 'rgba(235, 196, 138, 0.75)');
      ctx.fillStyle = skirtGrad;
      ctx.fillRect(-rx * 1.1, ry * 0.38, rx * 2.2, ry * 0.7);
      ctx.restore();
      break;
    }

    case 'macaron': {
      // Lush striped creamy filling band + ruffled lacy pied feet along both shells!
      ctx.save();
      const bandH = ry * 0.32;
      const creamColor = layer.glazeColor ?? '#FFF7EB';
      const bandGrad = ctx.createLinearGradient(0, -bandH * 0.5, 0, bandH * 0.5);
      bandGrad.addColorStop(0, shiftColor(creamColor, -0.08));
      bandGrad.addColorStop(0.45, shiftColor(creamColor, 0.25));
      bandGrad.addColorStop(1, shiftColor(creamColor, -0.14));
      ctx.fillStyle = bandGrad;
      ctx.fillRect(-rx * 1.1, -bandH * 0.48, rx * 2.2, bandH * 0.96);

      // Subtle swirled cream stripe inside the filling band
      ctx.strokeStyle = withAlpha(layer.highlightColor, 0.45);
      ctx.lineWidth = Math.max(2, ry * 0.06);
      ctx.beginPath();
      ctx.moveTo(-rx, 0);
      ctx.bezierCurveTo(-rx * 0.4, -ry * 0.06, rx * 0.4, ry * 0.06, rx, 0);
      ctx.stroke();

      // Ruffled macaron "pied" feet bubbles on upper and lower shell borders
      const footCount = 13;
      for (const ySign of [-1, 1]) {
        const yBase = ySign * bandH * 0.54;
        ctx.fillStyle = withAlpha(shiftColor(layer.color, 0.14), 0.92);
        for (let i = 0; i < footCount; i++) {
          const t = (i + 0.5) / footCount;
          const fx = -rx * 0.92 + t * rx * 1.84;
          const fr = Math.max(2.5, rx * (0.065 + (i % 2) * 0.018));
          ctx.beginPath();
          ctx.arc(fx, yBase, fr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      break;
    }

    case 'donut': {
      // Golden fried brioche dough edge peeking along the bottom 22% + scalloped glossy glaze ring!
      ctx.save();
      const doughGrad = ctx.createLinearGradient(0, ry * 0.35, 0, ry);
      doughGrad.addColorStop(0, '#F5CE93');
      doughGrad.addColorStop(1, '#D99B52');
      ctx.fillStyle = doughGrad;
      ctx.fillRect(-rx * 1.1, ry * 0.52, rx * 2.2, ry * 0.6);

      // Wavy thick glaze ring draped cleanly over the upper/main ring
      const glazeCol = layer.glazeColor ?? layer.color;
      const glazeGrad = ctx.createRadialGradient(-rx * 0.28, -ry * 0.32, rx * 0.12, 0, 0, rx * 1.08);
      glazeGrad.addColorStop(0, shiftColor(layer.highlightColor, 0.3));
      glazeGrad.addColorStop(0.5, glazeCol);
      glazeGrad.addColorStop(1, layer.rimColor);
      ctx.fillStyle = glazeGrad;

      ctx.beginPath();
      const waves = 14;
      for (let i = 0; i <= waves; i++) {
        const a = (i / waves) * Math.PI * 2;
        const rMod = 0.88 + 0.09 * Math.sin(i * 2.4 + 0.5) - (Math.sin(a) > 0.35 ? 0.08 * Math.sin(a) : 0);
        const px = Math.cos(a) * rx * rMod;
        const py = Math.sin(a) * ry * rMod;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Inner hole soft shadow lip for plump 3D torus depth
      ctx.strokeStyle = withAlpha(shiftColor(layer.rimColor, -0.25), 0.45);
      ctx.lineWidth = Math.max(2.5, Math.min(rx, ry) * 0.06);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.38, ry * 0.38, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'mochi': {
      // Soft rice-flour powdery satin halo around cheeks
      ctx.save();
      const powder = ctx.createRadialGradient(0, -ry * 0.1, rx * 0.25, 0, 0, rx * 1.05);
      powder.addColorStop(0, 'rgba(255, 255, 255, 0)');
      powder.addColorStop(0.75, 'rgba(255, 253, 248, 0.16)');
      powder.addColorStop(1, 'rgba(255, 253, 248, 0.36)');
      ctx.fillStyle = powder;
      ctx.fillRect(-rx * 1.1, -ry * 1.1, rx * 2.2, ry * 2.2);
      ctx.restore();
      break;
    }

    case 'peach': {
      // Iconic rosy blush crown & soft curved peach cleft
      ctx.save();
      const blush = ctx.createRadialGradient(0, -ry * 0.56, rx * 0.05, 0, -ry * 0.46, rx * 0.95);
      blush.addColorStop(0, 'rgba(255, 118, 152, 0.55)');
      blush.addColorStop(0.55, 'rgba(255, 165, 186, 0.24)');
      blush.addColorStop(1, 'rgba(255, 232, 214, 0)');
      ctx.fillStyle = blush;
      ctx.fillRect(-rx * 1.1, -ry * 1.1, rx * 2.2, ry * 2.2);

      // Delicate curved vertical peach cleft
      ctx.strokeStyle = withAlpha(shiftColor(layer.rimColor, -0.15), 0.38);
      ctx.lineWidth = Math.max(2, rx * 0.035);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -ry * 0.92);
      ctx.bezierCurveTo(rx * 0.24, -ry * 0.3, rx * 0.22, ry * 0.4, 0, ry * 0.88);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.lineWidth = Math.max(1.2, rx * 0.02);
      ctx.beginPath();
      ctx.moveTo(rx * 0.04, -ry * 0.86);
      ctx.bezierCurveTo(rx * 0.28, -ry * 0.28, rx * 0.26, ry * 0.38, rx * 0.04, ry * 0.82);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'boba_ball': {
      // Tiger-stripe brown-sugar caramelized marbling ribbons inside the glossy sphere!
      ctx.save();
      const syrupCol = layer.glazeColor ?? '#5E2C12';
      ctx.strokeStyle = withAlpha(syrupCol, 0.42);
      ctx.lineCap = 'round';
      const ribbons = [
        [-0.75, -0.35, -0.1, -0.1, 0.6, -0.45],
        [-0.85, 0.15, -0.05, 0.42, 0.78, 0.05],
        [-0.55, 0.62, 0.1, 0.72, 0.68, 0.48],
      ];
      for (const [x1, y1, cx1, cy1, x2, y2] of ribbons) {
        ctx.lineWidth = Math.max(4, rx * 0.13);
        ctx.beginPath();
        ctx.moveTo(x1 * rx, y1 * ry);
        ctx.quadraticCurveTo(cx1 * rx, cy1 * ry, x2 * rx, y2 * ry);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'ferrero': {
      // Crunchy 3D hazelnut nib bumps across the rich chocolate surface
      ctx.save();
      const rng = createSeededRng(3301);
      for (let i = 0; i < 32; i++) {
        const a = rng() * Math.PI * 2;
        const dist = Math.sqrt(rng()) * 0.82;
        const bx = Math.cos(a) * rx * dist;
        const by = Math.sin(a) * ry * dist;
        const br = Math.max(2.6, Math.min(rx, ry) * (0.06 + rng() * 0.05));

        ctx.fillStyle = withAlpha(shiftColor(layer.color, -0.34), 0.72);
        ctx.beginPath();
        ctx.arc(bx + br * 0.22, by + br * 0.25, br, 0, Math.PI * 2);
        ctx.fill();

        const nutGrad = ctx.createRadialGradient(bx - br * 0.3, by - br * 0.3, br * 0.1, bx, by, br);
        nutGrad.addColorStop(0, shiftColor(layer.highlightColor, 0.16));
        nutGrad.addColorStop(0.6, layer.color);
        nutGrad.addColorStop(1, shiftColor(layer.color, -0.2));
        ctx.fillStyle = nutGrad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      break;
    }

    case 'cheesecake': {
      // Distinct 2.5D wedge planes: caramelized top crust + creamy slice face + graham base!
      ctx.save();
      // Caramelized golden-amber top crust plane
      const topGrad = ctx.createLinearGradient(-rx * 0.8, -ry * 0.8, rx * 0.8, -ry * 0.1);
      topGrad.addColorStop(0, '#E89B42');
      topGrad.addColorStop(0.5, '#CC7324');
      topGrad.addColorStop(1, '#9E4B16');
      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.94, -ry * 0.18);
      ctx.bezierCurveTo(-rx * 0.3, -ry * 1.04, rx * 0.52, -ry * 1.06, rx * 0.96, -ry * 0.38);
      ctx.bezierCurveTo(rx * 0.5, -ry * 0.06, -rx * 0.26, ry * 0.02, -rx * 0.94, -ry * 0.18);
      ctx.closePath();
      ctx.fill();

      // Sunlit velvety front cheese face highlight
      ctx.fillStyle = withAlpha(shiftColor(layer.highlightColor, 0.35), 0.35);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.92, -ry * 0.12);
      ctx.bezierCurveTo(-rx * 0.2, ry * 0.02, rx * 0.48, -ry * 0.04, rx * 0.92, -ry * 0.28);
      ctx.lineTo(rx * 0.92, ry * 0.62);
      ctx.lineTo(-rx * 0.92, ry * 0.64);
      ctx.closePath();
      ctx.fill();

      // Graham cracker biscuit base stripe along bottom
      ctx.fillStyle = '#C98A4B';
      ctx.fillRect(-rx * 1.1, ry * 0.62, rx * 2.2, ry * 0.44);
      ctx.strokeStyle = 'rgba(255, 224, 178, 0.55)';
      ctx.lineWidth = Math.max(1.5, ry * 0.03);
      ctx.beginPath();
      ctx.moveTo(-rx, ry * 0.62);
      ctx.lineTo(rx, ry * 0.62);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'pudding_brick': {
      // Iconic glossy dark-amber caramel cap with scalloped oozing caramel drips!
      ctx.save();
      const capColor = layer.glazeColor ?? '#8C3B0C';
      const capGrad = ctx.createLinearGradient(0, -ry, 0, -ry * 0.12);
      capGrad.addColorStop(0, shiftColor(capColor, 0.24));
      capGrad.addColorStop(0.55, capColor);
      capGrad.addColorStop(1, shiftColor(capColor, -0.25));
      ctx.fillStyle = capGrad;

      ctx.beginPath();
      ctx.moveTo(-rx * 1.1, -ry * 1.1);
      ctx.lineTo(rx * 1.1, -ry * 1.1);
      ctx.lineTo(rx * 1.1, -ry * 0.34);
      // Organic caramel drips hanging down
      const drips: Array<[number, number, number]> = [
        [0.82, -0.26, 0.14],
        [0.52, -0.02, 0.16],
        [0.18, -0.28, 0.14],
        [-0.14, 0.06, 0.15],
        [-0.48, -0.24, 0.15],
        [-0.82, -0.08, 0.14],
      ];
      let prevX = rx * 1.1;
      for (const [dx, dy, halfW] of drips) {
        const cx = dx * rx;
        const dropY = dy * ry;
        const hw = halfW * rx;
        ctx.quadraticCurveTo((prevX + cx + hw) * 0.5, -ry * 0.42, cx + hw, -ry * 0.34);
        ctx.bezierCurveTo(cx + hw * 0.9, dropY, cx - hw * 0.9, dropY, cx - hw, -ry * 0.34);
        prevX = cx - hw;
      }
      ctx.lineTo(-rx * 1.1, -ry * 0.34);
      ctx.closePath();
      ctx.fill();

      // Glossy specular shine pills on the caramel cap
      ctx.fillStyle = 'rgba(255, 240, 214, 0.62)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.32, -ry * 0.68, rx * 0.24, ry * 0.08, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-rx * 0.14, -ry * 0.06, Math.max(2, rx * 0.045), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'marshmallow': {
      // Soft cotton-candy pastel rainbow swirl ribs following the cloud scallops
      ctx.save();
      const pastelRibs = ['rgba(255, 192, 224, 0.34)', 'rgba(196, 232, 255, 0.32)', 'rgba(255, 242, 184, 0.32)'];
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2 - Math.PI / 2;
        ctx.fillStyle = pastelRibs[i % pastelRibs.length];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, Math.max(rx, ry) * 1.05, angle - 0.5, angle + 0.5);
        ctx.closePath();
        ctx.fill();
      }
      // Cozy pillowy center glow
      const centerGlow = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(rx, ry) * 0.55);
      centerGlow.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
      centerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.restore();
      break;
    }

    case 'ice_brick': {
      // Crystal chamfered inner bevel frame + diagonal frozen prism reflection bands
      ctx.save();
      const ix = rx * 0.72;
      const iy = ry * 0.72;
      const ichX = rx * 0.2;
      const ichY = ry * 0.2;

      // Diagonal prism sheen strips
      ctx.fillStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.beginPath();
      ctx.moveTo(-rx * 1.1, -ry * 0.2);
      ctx.lineTo(-rx * 0.15, -ry * 1.1);
      ctx.lineTo(rx * 0.25, -ry * 1.1);
      ctx.lineTo(-rx * 1.1, ry * 0.24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.3, ry * 1.1);
      ctx.lineTo(rx * 1.1, -ry * 0.32);
      ctx.lineTo(rx * 1.1, -ry * 0.05);
      ctx.lineTo(rx * 0.0, ry * 1.1);
      ctx.closePath();
      ctx.fill();

      // Inner crystal bevel lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
      ctx.lineWidth = Math.max(1.5, rx * 0.025);
      ctx.beginPath();
      ctx.moveTo(-ix + ichX, -iy);
      ctx.lineTo(ix - ichX, -iy);
      ctx.lineTo(ix, -iy + ichY);
      ctx.lineTo(ix, iy - ichY);
      ctx.lineTo(ix - ichX, iy);
      ctx.lineTo(-ix + ichX, iy);
      ctx.lineTo(-ix, iy - ichY);
      ctx.lineTo(-ix, -iy + ichY);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'galaxy_orb': {
      // Swirling cosmic aurora ribbon & deep starlight nebula inside the crystal orb
      ctx.save();
      const phase = elapsedMs * 0.0012;
      const neb1 = ctx.createRadialGradient(
        Math.cos(phase) * rx * 0.28,
        Math.sin(phase) * ry * 0.22,
        rx * 0.05,
        0,
        0,
        rx * 0.9,
      );
      neb1.addColorStop(0, 'rgba(255, 148, 224, 0.56)');
      neb1.addColorStop(0.45, 'rgba(130, 108, 255, 0.34)');
      neb1.addColorStop(1, 'rgba(30, 22, 92, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

      // Luminous aurora S-curve ribbon
      ctx.strokeStyle = 'rgba(162, 245, 255, 0.48)';
      ctx.lineWidth = Math.max(5, rx * 0.16);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-rx * 0.78, ry * 0.26);
      ctx.bezierCurveTo(
        -rx * 0.2,
        -ry * 0.42 + Math.sin(phase) * ry * 0.08,
        rx * 0.22,
        ry * 0.45,
        rx * 0.78,
        -ry * 0.24,
      );
      ctx.stroke();

      // Twinkling interior stars
      const rng = createSeededRng(7771);
      for (let i = 0; i < 16; i++) {
        const sx = (rng() * 2 - 1) * rx * 0.72;
        const sy = (rng() * 2 - 1) * ry * 0.72;
        const tw = 0.55 + 0.45 * Math.sin(elapsedMs * 0.004 + i * 1.9);
        const sr = Math.max(1.5, rx * (0.028 + rng() * 0.045) * tw);
        if (i % 3 === 0) {
          drawFourPointStar(ctx, sx, sy, sr * 1.8, `rgba(255, 252, 232, ${0.9 * tw})`);
        } else {
          ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * tw})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sr, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
      break;
    }

    case 'sakura_pastry': {
      // Delicate radial pastry flute creases on all 5 petals + plump golden stamen pearls
      ctx.save();
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.strokeStyle = withAlpha(shiftColor(layer.rimColor, -0.1), 0.34);
        ctx.lineWidth = Math.max(1.4, rx * 0.024);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rx * 0.18, Math.sin(a) * ry * 0.18);
        ctx.lineTo(Math.cos(a) * rx * 0.78, Math.sin(a) * ry * 0.78);
        ctx.stroke();

        // Rosy blush at petal heart
        const px = Math.cos(a) * rx * 0.45;
        const py = Math.sin(a) * ry * 0.45;
        const pg = ctx.createRadialGradient(px, py, 0, px, py, rx * 0.32);
        pg.addColorStop(0, 'rgba(255, 134, 174, 0.36)');
        pg.addColorStop(1, 'rgba(255, 134, 174, 0)');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.arc(px, py, rx * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }

      // Golden sugar pearl stamen center
      const stamenCount = 6;
      for (let i = 0; i < stamenCount; i++) {
        const a = (i / stamenCount) * Math.PI * 2;
        const sx = Math.cos(a) * rx * 0.13;
        const sy = Math.sin(a) * ry * 0.13;
        ctx.fillStyle = '#FFD666';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(2.2, rx * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FFF3B0';
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(3, rx * 0.07), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'custard_bun': {
      // Soft radial steamed baozi pleats radiating gracefully from pinched crown
      ctx.save();
      const crownY = -ry * 0.88;
      ctx.strokeStyle = withAlpha(shiftColor(layer.rimColor, -0.1), 0.38);
      ctx.lineWidth = Math.max(1.5, rx * 0.028);
      ctx.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * rx * 0.05, crownY + ry * 0.05);
        ctx.quadraticCurveTo(i * rx * 0.28, -ry * 0.56, i * rx * 0.36, -ry * 0.22);
        ctx.stroke();
      }
      // Subtle warm golden custard glow inside bun belly
      const glow = ctx.createRadialGradient(0, ry * 0.15, rx * 0.05, 0, ry * 0.15, rx * 0.65);
      glow.addColorStop(0, 'rgba(255, 212, 92, 0.28)');
      glow.addColorStop(1, 'rgba(255, 212, 92, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);
      ctx.restore();
      break;
    }

    case 'matryoshka': {
      // Painted folk-pastel babushka headscarf + round rosy face window + painted floral apron!
      ctx.save();
      // Face oval framed by kerchief
      const faceY = -ry * 0.48;
      const faceRx = rx * 0.42;
      const faceRy = ry * 0.28;
      ctx.fillStyle = '#FFEBD6';
      ctx.beginPath();
      ctx.ellipse(0, faceY, faceRx, faceRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.lineWidth = Math.max(2, rx * 0.045);
      ctx.stroke();

      // Cute parted bangs on forehead
      ctx.fillStyle = '#73442C';
      ctx.beginPath();
      ctx.arc(-faceRx * 0.36, faceY - faceRy * 0.78, faceRx * 0.48, 0.15, Math.PI * 0.85);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(faceRx * 0.36, faceY - faceRy * 0.78, faceRx * 0.48, Math.PI * 0.15, Math.PI * 0.85);
      ctx.fill();

      // Folk pastel apron medallion on belly
      const apronY = ry * 0.38;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.82)';
      ctx.beginPath();
      ctx.ellipse(0, apronY, rx * 0.54, ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = withAlpha(layer.highlightColor, 0.85);
      ctx.lineWidth = Math.max(1.8, rx * 0.035);
      ctx.stroke();

      // Cute painted 5-petal folk flower in center of apron
      const flR = rx * 0.12;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 - Math.PI / 2;
        ctx.fillStyle = i % 2 === 0 ? '#FF6B9D' : '#FFB84D';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * flR * 1.15, apronY + Math.sin(a) * flR * 1.15, flR * 0.75, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#FFE066';
      ctx.beginPath();
      ctx.arc(0, apronY, flR * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'gummy_bear': {
      // Translucent backlit gummy subsurface glow + cute rounded snout & ear inner pads
      ctx.save();
      const innerGlow = ctx.createRadialGradient(0, ry * 0.15, rx * 0.06, 0, ry * 0.1, rx * 0.72);
      innerGlow.addColorStop(0, withAlpha(shiftColor(layer.highlightColor, 0.52), 0.58));
      innerGlow.addColorStop(0.65, withAlpha(layer.highlightColor, 0.18));
      innerGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = innerGlow;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

      // Cute inner ear cups
      ctx.fillStyle = withAlpha(shiftColor(layer.highlightColor, 0.4), 0.52);
      ctx.beginPath();
      ctx.arc(-rx * 0.54, -ry * 0.78, rx * 0.14, 0, Math.PI * 2);
      ctx.arc(rx * 0.54, -ry * 0.78, rx * 0.14, 0, Math.PI * 2);
      ctx.fill();

      // Plump jelly snout oval
      ctx.fillStyle = withAlpha(shiftColor(layer.highlightColor, 0.48), 0.64);
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.3, rx * 0.23, ry * 0.15, 0, 0, Math.PI * 2);
      ctx.fill();

      // Tiny glossy gummy nose
      ctx.fillStyle = shiftColor(layer.rimColor, -0.35);
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.34, rx * 0.075, ry * 0.05, 0, 0, Math.PI * 2);
      ctx.fill();

      // Cute tummy heart / jelly sheen
      ctx.fillStyle = withAlpha(shiftColor(layer.highlightColor, 0.55), 0.36);
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.34, rx * 0.34, ry * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'bubblegum': {
      // Iridescent soap-bubble rainbow edge sheen + pinched candy-knot crease lines
      ctx.save();
      const irid = ctx.createRadialGradient(-rx * 0.15, -ry * 0.2, rx * 0.42, 0, 0, rx * 0.85);
      irid.addColorStop(0, 'rgba(255, 255, 255, 0)');
      irid.addColorStop(0.65, 'rgba(130, 238, 255, 0.22)');
      irid.addColorStop(0.85, 'rgba(255, 168, 240, 0.32)');
      irid.addColorStop(1, 'rgba(255, 242, 168, 0.36)');
      ctx.fillStyle = irid;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.74, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pinched wrapper knot shadows on left & right
      ctx.strokeStyle = withAlpha(shiftColor(layer.rimColor, -0.2), 0.5);
      ctx.lineWidth = Math.max(1.6, rx * 0.032);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.7, -ry * 0.16);
        ctx.lineTo(side * rx * 0.7, ry * 0.16);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.74, 0);
        ctx.lineTo(side * rx * 1.04, -ry * 0.12);
        ctx.moveTo(side * rx * 0.74, 0);
        ctx.lineTo(side * rx * 1.04, ry * 0.12);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }

    case 'blueberry_mousse': {
      // Velvet starry mirror-glaze sheen + crisp golden sable cookie base
      ctx.save();
      const mirrorRibbon = ctx.createLinearGradient(-rx * 0.8, -ry * 0.6, rx * 0.6, ry * 0.2);
      mirrorRibbon.addColorStop(0, 'rgba(220, 230, 255, 0.45)');
      mirrorRibbon.addColorStop(0.35, 'rgba(180, 165, 255, 0.18)');
      mirrorRibbon.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = mirrorRibbon;
      ctx.beginPath();
      ctx.ellipse(-rx * 0.22, -ry * 0.34, rx * 0.56, ry * 0.26, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Subtle starry mirror micro-specks
      const rng = createSeededRng(8842);
      for (let i = 0; i < 16; i++) {
        const sx = (rng() * 2 - 1) * rx * 0.78;
        const sy = -ry * 0.68 + rng() * ry * 1.15;
        ctx.fillStyle = `rgba(255, 248, 255, ${0.35 + rng() * 0.45})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1, rx * 0.018), 0, Math.PI * 2);
        ctx.fill();
      }

      // Golden sable cookie base strip
      ctx.fillStyle = '#E5B472';
      ctx.fillRect(-rx * 1.1, ry * 0.68, rx * 2.2, ry * 0.36);
      ctx.strokeStyle = 'rgba(255, 244, 214, 0.6)';
      ctx.lineWidth = Math.max(1.5, ry * 0.028);
      ctx.beginPath();
      ctx.moveTo(-rx, ry * 0.68);
      ctx.lineTo(rx, ry * 0.68);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'golden_pie': {
      // Shimmering 24K golden lattice weave + animated metallic light sweep!
      ctx.save();
      const innerR = Math.min(rx, ry) * 0.78;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.clip();

      // Woven lattice strips
      const stripW = Math.max(6, innerR * 0.22);
      const step = innerR * 0.46;
      for (let i = -2; i <= 2; i++) {
        const offset = i * step;
        ctx.fillStyle = 'rgba(255, 242, 178, 0.34)';
        ctx.fillRect(-rx, offset - stripW * 0.5, rx * 2, stripW);
        ctx.strokeStyle = 'rgba(186, 122, 22, 0.38)';
        ctx.lineWidth = Math.max(1.2, rx * 0.02);
        ctx.strokeRect(-rx, offset - stripW * 0.5, rx * 2, stripW);
      }
      for (let i = -2; i <= 2; i++) {
        const offset = i * step;
        ctx.fillStyle = 'rgba(255, 228, 128, 0.32)';
        ctx.fillRect(offset - stripW * 0.5, -ry, stripW, ry * 2);
        ctx.strokeStyle = 'rgba(186, 122, 22, 0.36)';
        ctx.lineWidth = Math.max(1.2, rx * 0.02);
        ctx.strokeRect(offset - stripW * 0.5, -ry, stripW, ry * 2);
      }
      ctx.restore();

      // Animated 24K gold shimmer bar sweeping smoothly across
      const sweep = (((elapsedMs * 0.00045) % 2.4) - 1.2) * rx * 1.6;
      const shimmerGrad = ctx.createLinearGradient(sweep - rx * 0.35, -ry, sweep + rx * 0.35, ry);
      shimmerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      shimmerGrad.addColorStop(0.5, 'rgba(255, 253, 224, 0.42)');
      shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = shimmerGrad;
      ctx.fillRect(-rx * 1.1, -ry * 1.1, rx * 2.2, ry * 2.2);

      // Crimped crust inner ring shadow
      ctx.strokeStyle = 'rgba(176, 114, 18, 0.42)';
      ctx.lineWidth = Math.max(2, rx * 0.036);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'alarm_clock': {
      // Crisp cream circular clock face + hour ticks + animated ticking hands!
      ctx.save();
      const dialCy = ry * 0.06;
      const dialRx = rx * 0.72;
      const dialRy = ry * 0.68;

      // Glossy enamel bezel ring
      const dialGrad = ctx.createRadialGradient(-dialRx * 0.2, dialCy - dialRy * 0.2, dialRx * 0.1, 0, dialCy, dialRx);
      dialGrad.addColorStop(0, '#FFFFFF');
      dialGrad.addColorStop(0.82, '#FFF9F0');
      dialGrad.addColorStop(1, '#F2E4D8');
      ctx.fillStyle = dialGrad;
      ctx.beginPath();
      ctx.ellipse(0, dialCy, dialRx, dialRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = withAlpha(layer.rimColor, 0.55);
      ctx.lineWidth = Math.max(2, rx * 0.038);
      ctx.stroke();

      // 12 cute pastel hour ticks
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const isMajor = i % 3 === 0;
        const rDot = isMajor ? Math.max(2.6, rx * 0.048) : Math.max(1.5, rx * 0.025);
        ctx.fillStyle = isMajor ? '#FF7A9A' : '#B9A3AE';
        ctx.beginPath();
        ctx.arc(
          Math.cos(a) * dialRx * 0.8,
          dialCy + Math.sin(a) * dialRy * 0.8,
          rDot,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Animated ticking hands (centered near 8:00 Monday morning vibe!)
      const secAngle = ((elapsedMs * 0.003) % (Math.PI * 2)) - Math.PI / 2;
      const minAngle = -Math.PI / 2 + Math.sin(elapsedMs * 0.0008) * 0.12;
      const hourAngle = (8 / 12) * Math.PI * 2 - Math.PI / 2;

      // Hour hand
      ctx.strokeStyle = '#52404B';
      ctx.lineWidth = Math.max(3, rx * 0.062);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, dialCy);
      ctx.lineTo(Math.cos(hourAngle) * dialRx * 0.44, dialCy + Math.sin(hourAngle) * dialRy * 0.44);
      ctx.stroke();

      // Minute hand
      ctx.lineWidth = Math.max(2.2, rx * 0.044);
      ctx.beginPath();
      ctx.moveTo(0, dialCy);
      ctx.lineTo(Math.cos(minAngle) * dialRx * 0.64, dialCy + Math.sin(minAngle) * dialRy * 0.64);
      ctx.stroke();

      // Coral second hand
      ctx.strokeStyle = '#FF6B8B';
      ctx.lineWidth = Math.max(1.4, rx * 0.024);
      ctx.beginPath();
      ctx.moveTo(0, dialCy);
      ctx.lineTo(Math.cos(secAngle) * dialRx * 0.68, dialCy + Math.sin(secAngle) * dialRy * 0.68);
      ctx.stroke();

      // Center brass pin
      ctx.fillStyle = '#FFD166';
      ctx.beginPath();
      ctx.arc(0, dialCy, Math.max(3, rx * 0.065), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'retro_brick': {
      // Classic pastel retro candy phone: speaker slot, pastel LCD pixel smiley screen & 3x4 jelly keypad!
      ctx.save();
      const sw = rx * 1.18;
      const sh = ry * 0.56;
      const sx = -sw * 0.5;
      const sy = -ry * 0.66;

      // Tiny pill earpiece speaker
      ctx.fillStyle = withAlpha(shiftColor(layer.rimColor, -0.25), 0.55);
      ctx.beginPath();
      drawRoundedRectPath(ctx, -rx * 0.24, -ry * 0.81, rx * 0.48, ry * 0.075, ry * 0.04);
      ctx.fill();

      // Metallic-cream screen bezel
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.beginPath();
      drawRoundedRectPath(ctx, sx - rx * 0.08, sy - ry * 0.06, sw + rx * 0.16, sh + ry * 0.12, rx * 0.16);
      ctx.fill();

      // Pastel mint retro LCD screen
      const lcdGrad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      lcdGrad.addColorStop(0, '#D4F5DE');
      lcdGrad.addColorStop(1, '#AEDFC0');
      ctx.fillStyle = lcdGrad;
      ctx.beginPath();
      drawRoundedRectPath(ctx, sx, sy, sw, sh, rx * 0.1);
      ctx.fill();
      ctx.strokeStyle = 'rgba(65, 110, 82, 0.35)';
      ctx.lineWidth = Math.max(1.2, rx * 0.02);
      ctx.stroke();

      // Tiny LCD signal bars & battery
      ctx.fillStyle = '#38614A';
      for (let i = 0; i < 4; i++) {
        const bh = ry * (0.035 + i * 0.015);
        ctx.fillRect(sx + sw * 0.08 + i * sw * 0.055, sy + sh * 0.22 - bh, sw * 0.035, bh);
      }
      ctx.strokeStyle = '#38614A';
      ctx.lineWidth = Math.max(1, rx * 0.016);
      ctx.strokeRect(sx + sw * 0.76, sy + sh * 0.1, sw * 0.15, sh * 0.12);
      ctx.fillRect(sx + sw * 0.78, sy + sh * 0.12, sw * 0.1, sh * 0.08);

      // Cute pixel smiley on LCD reacting to FaceMood!
      const pxUnit = Math.max(2, sw * 0.052);
      const cxLcd = 0;
      const cyLcd = sy + sh * 0.6;
      ctx.fillStyle = '#2B4E3B';
      const drawPx = (gx: number, gy: number) => {
        ctx.fillRect(cxLcd + gx * pxUnit - pxUnit * 0.5, cyLcd + gy * pxUnit - pxUnit * 0.5, pxUnit * 0.92, pxUnit * 0.92);
      };
      if (mood === 'panic') {
        // O _ O pixel panic
        for (const side of [-2.5, 2.5]) {
          drawPx(side, -1);
          drawPx(side - 1, 0);
          drawPx(side + 1, 0);
          drawPx(side, 1);
        }
        drawPx(0, 1.5);
        drawPx(0, 2.5);
      } else if (mood === 'nervous') {
        // > _ < pixel nervous
        drawPx(-3, -1);
        drawPx(-2, 0);
        drawPx(-3, 1);
        drawPx(3, -1);
        drawPx(2, 0);
        drawPx(3, 1);
        drawPx(-1, 1.5);
        drawPx(0, 1.5);
        drawPx(1, 1.5);
      } else if (mood === 'bliss') {
        // ★ _ ★ pixel starry eyes
        for (const side of [-2.5, 2.5]) {
          drawPx(side, -1);
          drawPx(side - 1, 0);
          drawPx(side, 0);
          drawPx(side + 1, 0);
          drawPx(side, 1);
        }
        drawPx(-1, 2);
        drawPx(0, 2.5);
        drawPx(1, 2);
      } else {
        // ^ _ ^ cute happy pixel face
        drawPx(-3, 0);
        drawPx(-2, -1);
        drawPx(-1, 0);
        drawPx(1, 0);
        drawPx(2, -1);
        drawPx(3, 0);
        drawPx(-1, 1.5);
        drawPx(0, 2);
        drawPx(1, 1.5);
      }

      // Glossy center candy navigation pill button
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      drawRoundedRectPath(ctx, -rx * 0.28, ry * 0.02, rx * 0.56, ry * 0.14, ry * 0.07);
      ctx.fill();
      ctx.strokeStyle = withAlpha(layer.rimColor, 0.5);
      ctx.lineWidth = Math.max(1.2, rx * 0.02);
      ctx.stroke();

      // 3x4 pastel jelly keypad grid
      const cols = 3;
      const rows = 4;
      const keyW = rx * 0.34;
      const keyH = ry * 0.115;
      const gapX = rx * 0.09;
      const gapY = ry * 0.055;
      const gridW = cols * keyW + (cols - 1) * gapX;
      const startX = -gridW * 0.5;
      const startY = ry * 0.24;
      const keyTints = ['#FFFFFF', '#FFF4FA', '#F2FAFF'];

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const kx = startX + c * (keyW + gapX);
          const ky = startY + r * (keyH + gapY);
          ctx.fillStyle = keyTints[(r + c) % keyTints.length];
          ctx.beginPath();
          drawRoundedRectPath(ctx, kx, ky, keyW, keyH, keyH * 0.45);
          ctx.fill();
          ctx.strokeStyle = withAlpha(layer.rimColor, 0.45);
          ctx.lineWidth = Math.max(1, rx * 0.016);
          ctx.stroke();
        }
      }
      ctx.restore();
      break;
    }

    default:
      break;
  }
}

/**
 * Draws bespoke topping overlays for all 12 canonical ToppingStyle values.
 */
function drawToppingOverlay(
  ctx: CanvasRenderingContext2D,
  topping: ToppingStyle,
  shape: DessertShape,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  elapsedMs: number,
): void {
  if (topping === 'none') return;

  const scale = Math.min(rx, ry) / 72;
  const rng = createSeededRng(hashString(`${shape}:${topping}:${layer.color}`));

  ctx.save();
  switch (topping) {
    case 'checkered_crust': {
      // Iconic golden Hong Kong pineapple bun (菠萝包) diamond lattice cookie crust!
      const clipTop = ry * 0.44;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, -ry * 0.16, rx * 0.96, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.clip();

      const spacing = Math.max(14, Math.min(rx, ry) * 0.34);
      const yTop = -ry * 1.1;
      const yBot = clipTop + ry * 0.28;
      const halfSpan = (yBot - yTop) * 0.5;
      // Warm caramelized golden cookie crevices (true symmetric 45-deg diamond lattice)
      for (const dir of [-1, 1]) {
        for (let offset = -rx * 2.4; offset <= rx * 2.4; offset += spacing) {
          const xStart = offset - dir * halfSpan;
          const xEnd = offset + dir * halfSpan;

          // Dark toasted crack groove
          ctx.strokeStyle = 'rgba(168, 92, 22, 0.52)';
          ctx.lineWidth = Math.max(2.4, 3.2 * scale);
          ctx.beginPath();
          ctx.moveTo(xStart, yTop);
          ctx.lineTo(xEnd, yBot);
          ctx.stroke();

          // Bright golden sugar highlight lip beside each groove
          ctx.strokeStyle = 'rgba(255, 244, 198, 0.65)';
          ctx.lineWidth = Math.max(1.2, 1.6 * scale);
          ctx.beginPath();
          ctx.moveTo(xStart + 2.2 * scale, yTop);
          ctx.lineTo(xEnd + 2.2 * scale, yBot);
          ctx.stroke();
        }
      }
      ctx.restore();
      break;
    }

    case 'glaze_drip': {
      // Pudding brick already renders its bespoke tapered caramel cap in drawSignatureShapeFeatures
      if (shape === 'pudding_brick') {
        break;
      }
      // Thick melted pastel/berry frosting cap with plump scalloped drips
      const glazeCol = layer.glazeColor ?? shiftColor(layer.highlightColor, 0.1);
      const grad = ctx.createLinearGradient(0, -ry, 0, ry * 0.15);
      grad.addColorStop(0, shiftColor(glazeCol, 0.28));
      grad.addColorStop(0.55, glazeCol);
      grad.addColorStop(1, shiftColor(glazeCol, -0.14));
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(-rx * 1.15, -ry * 1.15);
      ctx.lineTo(rx * 1.15, -ry * 1.15);
      ctx.lineTo(rx * 1.15, -ry * 0.18);

      const dripCount = 6;
      const stepX = (rx * 2.1) / dripCount;
      const dripTips: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < dripCount; i++) {
        const rightX = rx * 1.05 - i * stepX;
        const leftX = rightX - stepX;
        const midX = (rightX + leftX) * 0.5;
        const dropDepth = ry * (-0.12 + (i % 2 === 0 ? 0.34 : 0.16) + rng() * 0.14);
        ctx.bezierCurveTo(rightX - stepX * 0.15, dropDepth, leftX + stepX * 0.15, dropDepth, leftX, -ry * 0.2);
        dripTips.push({ x: midX, y: dropDepth * 0.76 - ry * 0.08 });
      }
      ctx.lineTo(-rx * 1.15, -ry * 0.18);
      ctx.closePath();
      ctx.fill();

      // Plump glossy specular dots on each dripping tongue
      ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
      for (const tip of dripTips) {
        ctx.beginPath();
        ctx.ellipse(tip.x - rx * 0.02, tip.y, Math.max(1.8, rx * 0.036), Math.max(2.4, ry * 0.048), -0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bonus sea-salt & pastel sprinkles on glazed donut for extra mouth-watering contrast
      if (shape === 'donut') {
        const donutCols = ['#FFFFFF', '#FFE066', '#8CF0C8', '#FFD1EC'];
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + 0.2;
          const dr = 0.52 + (i % 3) * 0.12;
          const sx = Math.cos(a) * rx * dr;
          const sy = Math.sin(a) * ry * dr;
          if (sy > ry * 0.18) continue;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(a + 0.7);
          ctx.strokeStyle = donutCols[i % donutCols.length];
          ctx.lineWidth = Math.max(2, 2.8 * scale);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(-4 * scale, 0);
          ctx.lineTo(4 * scale, 0);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Glossy rim highlight along top glaze dome
      ctx.fillStyle = 'rgba(255, 255, 255, 0.48)';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.28, -ry * 0.56, rx * 0.32, ry * 0.11, -0.25, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sprinkles': {
      // Cheerful 3D pastel-pop jimmies scattered across upper 72%
      const colors = ['#FF5E94', '#FFD94A', '#4CE0B3', '#66B2FF', '#C47AFF', '#FFFFFF', '#FF944D'];
      const count = 24;
      for (let i = 0; i < count; i++) {
        const angle = rng() * Math.PI * 2;
        const maxDist = shape === 'bubblegum' ? 0.58 : 0.78;
        const dist = shape === 'donut' ? 0.46 + rng() * 0.4 : Math.sqrt(rng()) * maxDist;
        const sx = Math.cos(angle) * rx * dist;
        const sy = Math.sin(angle) * ry * dist * (shape === 'donut' ? 1 : 0.85) - (shape === 'donut' ? 0 : ry * 0.08);
        const rot = rng() * Math.PI;
        const len = Math.max(4.5, (7.5 + rng() * 4.5) * scale);
        const thick = Math.max(2.2, 3.2 * scale);

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        // Tiny contact shadow
        ctx.strokeStyle = 'rgba(70, 35, 50, 0.22)';
        ctx.lineWidth = thick;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 1.2 * scale);
        ctx.lineTo(len * 0.5, 1.2 * scale);
        ctx.stroke();

        // Colorful sprinkle pill
        ctx.strokeStyle = colors[i % colors.length];
        ctx.beginPath();
        ctx.moveTo(-len * 0.5, 0);
        ctx.lineTo(len * 0.5, 0);
        ctx.stroke();

        // Micro specular sheen on sprinkle
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.lineWidth = Math.max(0.8, thick * 0.3);
        ctx.beginPath();
        ctx.moveTo(-len * 0.32, -thick * 0.22);
        ctx.lineTo(len * 0.24, -thick * 0.22);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'gold_leaf': {
      // Shimmering irregular metallic 24K gold foil flakes
      const count = 11;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * 0.68;
        const fx = Math.cos(a) * rx * d;
        const fy = Math.sin(a) * ry * d - ry * 0.08;
        const size = Math.max(4, (7 + rng() * 8) * scale);
        const shimmer = 0.5 + 0.5 * Math.sin(elapsedMs * 0.004 + i * 2.1);

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(rng() * Math.PI * 2);
        const gGrad = ctx.createLinearGradient(-size, -size, size, size);
        gGrad.addColorStop(0, shimmer > 0.6 ? '#FFFBD6' : '#FBE27E');
        gGrad.addColorStop(0.5, '#F2BE38');
        gGrad.addColorStop(1, '#B87A14');
        ctx.fillStyle = gGrad;
        ctx.beginPath();
        ctx.moveTo(-size * 0.8, -size * 0.25);
        ctx.lineTo(-size * 0.1, -size * 0.72);
        ctx.lineTo(size * 0.85, -size * 0.32);
        ctx.lineTo(size * 0.55, size * 0.52);
        ctx.lineTo(-size * 0.45, size * 0.64);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'sugar_crystals': {
      // Sparkling faceted diamond sugar granules
      const count = 30;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * 0.82;
        const cx = Math.cos(a) * rx * d;
        const cy = Math.sin(a) * ry * d - ry * 0.05;
        const r = Math.max(1.8, (2.4 + rng() * 2.8) * scale);
        const twinkle = 0.5 + 0.5 * Math.sin(elapsedMs * 0.0055 + i * 1.7);

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rng() * Math.PI);
        ctx.fillStyle = `rgba(255, 255, 255, ${0.42 + 0.5 * twinkle})`;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.78, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.78, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'cocoa_dust':
    case 'matcha_dust': {
      // Velvety matte cocoa or ceremonial Uji-matcha powder speckles clustered organically
      const isMatcha = topping === 'matcha_dust';
      const baseRgb = isMatcha ? '84, 146, 56' : '78, 42, 24';
      const hiRgb = isMatcha ? '146, 198, 92' : '122, 74, 48';

      // Soft feathered powder aura near crown
      const aura = ctx.createRadialGradient(0, -ry * 0.25, rx * 0.08, 0, -ry * 0.12, rx * 0.82);
      aura.addColorStop(0, `rgba(${baseRgb}, 0.28)`);
      aura.addColorStop(0.7, `rgba(${baseRgb}, 0.12)`);
      aura.addColorStop(1, `rgba(${baseRgb}, 0)`);
      ctx.fillStyle = aura;
      ctx.fillRect(-rx, -ry, rx * 2, ry * 2);

      for (let i = 0; i < 65; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.pow(rng(), 0.72) * 0.82;
        const px = Math.cos(a) * rx * d;
        const py = Math.sin(a) * ry * d - ry * 0.08;
        const pr = Math.max(0.9, (1.1 + rng() * 2.2) * scale);
        ctx.fillStyle = i % 3 === 0 ? `rgba(${hiRgb}, 0.58)` : `rgba(${baseRgb}, ${0.35 + rng() * 0.42})`;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'sesame': {
      // Toasted cream-gold & black teardrop sesame seeds
      const count = 20;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * 0.74;
        const sx = Math.cos(a) * rx * d;
        const sy = Math.sin(a) * ry * d - ry * 0.1;
        const rot = rng() * Math.PI * 2;
        const sr = Math.max(2.2, 3.6 * scale);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(rot);
        ctx.fillStyle = i % 4 === 0 ? '#3E2D28' : '#FFF1C9';
        ctx.beginPath();
        ctx.ellipse(0, 0, sr, sr * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-sr * 0.25, -sr * 0.15, sr * 0.35, sr * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'pearls': {
      // Glossy dark amber-black tapioca boba pearls nestled around the dessert
      const count = 11;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + rng() * 0.4;
        const d = 0.28 + rng() * 0.46;
        const px = Math.cos(a) * rx * d;
        const py = Math.sin(a) * ry * d + ry * 0.08;
        const pr = Math.max(4.5, (6.5 + rng() * 2.5) * scale);

        const bg = ctx.createRadialGradient(px - pr * 0.3, py - pr * 0.3, pr * 0.1, px, py, pr);
        bg.addColorStop(0, '#8E5A38');
        bg.addColorStop(0.45, '#3E1F14');
        bg.addColorStop(1, '#1A0B07');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.arc(px, py, pr, 0, Math.PI * 2);
        ctx.fill();

        // Crisp glossy wet pearl highlight
        ctx.fillStyle = 'rgba(255, 245, 232, 0.9)';
        ctx.beginPath();
        ctx.ellipse(px - pr * 0.32, py - pr * 0.3, pr * 0.28, pr * 0.16, -0.5, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'sakura_petals': {
      // Delicate pink notched cherry-blossom petals resting on surface
      const count = 7;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.3;
        const d = 0.32 + rng() * 0.42;
        const px = Math.cos(a) * rx * d;
        const py = Math.sin(a) * ry * d;
        const pr = Math.max(5.5, (8.5 + rng() * 3) * scale);

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rng() * Math.PI * 2);
        const pg = ctx.createLinearGradient(0, -pr, 0, pr);
        pg.addColorStop(0, '#FFE4EF');
        pg.addColorStop(1, '#FF9EBF');
        ctx.fillStyle = pg;
        ctx.beginPath();
        ctx.moveTo(0, pr * 0.75);
        ctx.bezierCurveTo(-pr * 0.85, pr * 0.2, -pr * 0.75, -pr * 0.85, -pr * 0.15, -pr * 0.9);
        ctx.lineTo(0, -pr * 0.56);
        ctx.lineTo(pr * 0.15, -pr * 0.9);
        ctx.bezierCurveTo(pr * 0.75, -pr * 0.85, pr * 0.85, pr * 0.2, 0, pr * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'star_glitter': {
      // Twinkling holographic pastel-gold/rose/aqua 4-point star flecks
      const starColors = ['#FFF8C4', '#FFD1EC', '#C8F4FF', '#FFFFFF', '#FFE074'];
      const count = 14;
      for (let i = 0; i < count; i++) {
        const a = rng() * Math.PI * 2;
        const d = Math.sqrt(rng()) * 0.78;
        const sx = Math.cos(a) * rx * d;
        const sy = Math.sin(a) * ry * d;
        const pulse = 0.65 + 0.35 * Math.sin(elapsedMs * 0.005 + i * 1.8);
        const sr = Math.max(3, (5 + rng() * 5.5) * scale * pulse);
        drawFourPointStar(ctx, sx, sy, sr, starColors[i % starColors.length]);
      }
      break;
    }
  }
  ctx.restore();
}

/**
 * Draws the signature boutique studio ring-light specular gloss highlights
 * tuned per material (candy pill sheen + secondary dot + curved rim sheen).
 */
function drawGlossySpecularHighlights(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
  material: ShellMaterial,
): void {
  ctx.save();
  const isMatte = material === 'pastry';
  const isUltraGloss = material === 'sugar' || material === 'ice' || material === 'wax';
  const mainAlpha = isMatte ? 0.28 : isUltraGloss ? 0.78 : 0.56;
  const dotAlpha = isMatte ? 0.22 : isUltraGloss ? 0.88 : 0.62;

  if (shape === 'donut') {
    // Curved specular arc hugging the upper-left torus ridge
    ctx.strokeStyle = `rgba(255, 255, 255, ${mainAlpha})`;
    ctx.lineWidth = Math.max(4, Math.min(rx, ry) * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.68, ry * 0.68, 0, Math.PI * 1.08, Math.PI * 1.48);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${dotAlpha})`;
    ctx.beginPath();
    ctx.arc(-rx * 0.64, ry * 0.2, Math.max(3, rx * 0.05), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Main upper-left studio softbox specular pill
  const hx = shape === 'butter_stick' ? -rx * 0.36 : -rx * 0.34;
  const hy = shape === 'macaron' ? -ry * 0.62 : shape === 'butter_stick' ? -ry * 0.44 : -ry * 0.42;
  const hrX = shape === 'butter_stick' ? rx * 0.32 : rx * 0.24;
  const hrY = shape === 'butter_stick' ? ry * 0.14 : ry * 0.11;
  const rot = shape === 'butter_stick' ? -0.06 : -0.46;

  const pillGrad = ctx.createLinearGradient(hx - hrX, hy - hrY, hx + hrX, hy + hrY);
  pillGrad.addColorStop(0, `rgba(255, 255, 255, ${mainAlpha})`);
  pillGrad.addColorStop(1, `rgba(255, 255, 255, ${mainAlpha * 0.28})`);
  ctx.fillStyle = pillGrad;
  ctx.beginPath();
  ctx.ellipse(hx, hy, hrX, hrY, rot, 0, Math.PI * 2);
  ctx.fill();

  // Crisp secondary specular catch-dot beside the main pill
  ctx.fillStyle = `rgba(255, 255, 255, ${dotAlpha})`;
  ctx.beginPath();
  ctx.ellipse(
    hx - hrX * 0.72,
    hy + hrY * 1.95,
    Math.max(2.2, hrX * 0.26),
    Math.max(1.8, hrY * 0.46),
    rot,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // For macaron, add a cozy secondary highlight pill on the lower shell too!
  if (shape === 'macaron') {
    ctx.fillStyle = `rgba(255, 255, 255, ${mainAlpha * 0.65})`;
    ctx.beginPath();
    ctx.ellipse(-rx * 0.32, ry * 0.56, rx * 0.2, ry * 0.08, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft curved lower-right bounced rim highlight arc
  ctx.strokeStyle = `rgba(255, 255, 255, ${isMatte ? 0.16 : 0.38})`;
  ctx.lineWidth = Math.max(2, Math.min(rx, ry) * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.84, ry * 0.82, 0, Math.PI * 0.14, Math.PI * 0.42);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws the expressive kawaii blush face reacting to all 5 FaceMood states.
 * Exported so CanvasRenderer can also render a melting 'bliss' face on the softbody core!
 */
export function drawKawaiiFace(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  mood: FaceMood,
  elapsedMs: number,
): void {
  ctx.save();
  // Subtle micro-tremor during panic mood!
  const jitterX = mood === 'panic' ? Math.sin(elapsedMs * 0.09) * 1.8 * scale : 0;
  const jitterY = mood === 'panic' ? Math.cos(elapsedMs * 0.11) * 1.4 * scale : 0;
  ctx.translate(cx + jitterX, cy + jitterY);

  const eyeOffsetX = 18 * scale;
  const eyeY = -2 * scale;
  const cheekX = 27 * scale;
  const cheekY = 6 * scale;
  const ink = '#4A2B36';

  // Soft rosy oval blush cheeks
  const blushAlpha = mood === 'blush' || mood === 'bliss' ? 0.62 : mood === 'panic' ? 0.52 : 0.42;
  ctx.fillStyle = `rgba(255, 118, 152, ${blushAlpha})`;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(side * cheekX, cheekY, 9.5 * scale, 5.5 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cute tiny diagonal blush hatch lines on 'blush'
  if (mood === 'blush') {
    ctx.strokeStyle = 'rgba(255, 92, 134, 0.55)';
    ctx.lineWidth = Math.max(1, 1.4 * scale);
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      for (const dx of [-3, 1.5]) {
        ctx.beginPath();
        ctx.moveTo(side * cheekX + dx * scale, cheekY - 2 * scale);
        ctx.lineTo(side * cheekX + (dx - 2) * scale, cheekY + 2.5 * scale);
        ctx.stroke();
      }
    }
  }

  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (mood) {
    case 'happy': {
      // Big glossy dark-cocoa eyes with twin white catchlights
      for (const side of [-1, 1]) {
        const ex = side * eyeOffsetX;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 5.4 * scale, 6.2 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex - 1.8 * scale, eyeY - 2.2 * scale, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 1.8 * scale, eyeY + 1.8 * scale, 1.0 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
      // Cute tiny cat-smile 'w'
      ctx.lineWidth = Math.max(1.8, 2.4 * scale);
      ctx.beginPath();
      ctx.arc(-3.5 * scale, 5.5 * scale, 3.6 * scale, 0.12 * Math.PI, 0.9 * Math.PI);
      ctx.arc(3.5 * scale, 5.5 * scale, 3.6 * scale, 0.1 * Math.PI, 0.88 * Math.PI);
      ctx.stroke();
      break;
    }

    case 'blush': {
      // Happy squinted '^ ^' curved eyes
      ctx.lineWidth = Math.max(2.2, 3.0 * scale);
      for (const side of [-1, 1]) {
        const ex = side * eyeOffsetX;
        ctx.beginPath();
        ctx.arc(ex, eyeY + 2 * scale, 6.2 * scale, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      // Joyful open smile
      ctx.fillStyle = '#FF7096';
      ctx.beginPath();
      ctx.arc(0, 5.5 * scale, 5.5 * scale, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(1.6, 2.1 * scale);
      ctx.stroke();
      break;
    }

    case 'nervous': {
      // Squeezed '> <' eyes + wobbly '~' mouth + glossy blue sweat drop!
      ctx.lineWidth = Math.max(2.2, 2.9 * scale);
      // Left '>'
      ctx.beginPath();
      ctx.moveTo(-eyeOffsetX - 5 * scale, eyeY - 4.5 * scale);
      ctx.lineTo(-eyeOffsetX + 4 * scale, eyeY);
      ctx.lineTo(-eyeOffsetX - 5 * scale, eyeY + 4.5 * scale);
      ctx.stroke();
      // Right '<'
      ctx.beginPath();
      ctx.moveTo(eyeOffsetX + 5 * scale, eyeY - 4.5 * scale);
      ctx.lineTo(eyeOffsetX - 4 * scale, eyeY);
      ctx.lineTo(eyeOffsetX + 5 * scale, eyeY + 4.5 * scale);
      ctx.stroke();

      // Wobbly tiny '~' mouth
      ctx.lineWidth = Math.max(1.8, 2.3 * scale);
      ctx.beginPath();
      ctx.moveTo(-6 * scale, 8 * scale);
      ctx.quadraticCurveTo(-2.5 * scale, 5 * scale, 0, 8 * scale);
      ctx.quadraticCurveTo(2.5 * scale, 11 * scale, 6 * scale, 8 * scale);
      ctx.stroke();

      // Cute anime sweat drop
      drawSweatDrop(ctx, 29 * scale, -15 * scale, 5.5 * scale);
      break;
    }

    case 'panic': {
      // Wide shaken 'O o' panic eyes with jittery tiny pupils + 'o' mouth + twin sweat drops!
      for (const side of [-1, 1]) {
        const ex = side * eyeOffsetX;
        const r = (side === -1 ? 7.4 : 6.0) * scale;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(ex, eyeY, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = Math.max(1.8, 2.4 * scale);
        ctx.strokeStyle = ink;
        ctx.stroke();

        // Tiny trembling pupil
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.arc(
          ex + Math.cos(elapsedMs * 0.08 + side) * 1.4 * scale,
          eyeY + Math.sin(elapsedMs * 0.1 + side) * 1.2 * scale,
          2.2 * scale,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }

      // Open surprised 'o' mouth
      ctx.fillStyle = '#FF6E92';
      ctx.beginPath();
      ctx.ellipse(0, 9.5 * scale, 4.8 * scale, 6.2 * scale, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, 2.2 * scale);
      ctx.stroke();

      drawSweatDrop(ctx, 31 * scale, -16 * scale, 5.8 * scale);
      drawSweatDrop(ctx, -31 * scale, -12 * scale, 4.6 * scale);
      break;
    }

    case 'bliss': {
      // Starry-eyed dreamy melting smile!
      for (const side of [-1, 1]) {
        const ex = side * eyeOffsetX;
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 6 * scale, 6.5 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        drawFourPointStar(ctx, ex, eyeY - 0.5 * scale, 4.8 * scale, '#FFF5B8');
      }
      // Sweet melting happy smile
      ctx.fillStyle = '#FF80A4';
      ctx.beginPath();
      ctx.arc(0, 6 * scale, 6 * scale, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, 2.2 * scale);
      ctx.stroke();

      // Tiny happy sparkle beside cheek
      const sp = 0.8 + 0.25 * Math.sin(elapsedMs * 0.008);
      drawFourPointStar(ctx, 33 * scale, -11 * scale, 5.2 * scale * sp, '#FFE066');
      break;
    }
  }
  ctx.restore();
}

function drawSweatDrop(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#D4F5FF');
  g.addColorStop(1, '#58C4F6');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.25);
  ctx.bezierCurveTo(r * 0.9, 0, r * 0.85, r, 0, r);
  ctx.bezierCurveTo(-r * 0.85, r, -r * 0.9, 0, 0, -r * 1.25);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
  ctx.beginPath();
  ctx.arc(-r * 0.24, r * 0.2, r * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Computes optimal local position & scale for the kawaii face per DessertShape.
 */
function getFaceAnchor(
  shape: DessertShape,
  rx: number,
  ry: number,
): { x: number; y: number; scale: number; skip?: boolean } {
  const baseScale = Math.min(rx, ry) / 68;
  switch (shape) {
    case 'retro_brick':
      // Retro brick renders its reactive face right inside the LCD pixel screen!
      return { x: 0, y: 0, scale: baseScale, skip: true };
    case 'matryoshka':
      return { x: 0, y: -ry * 0.46, scale: baseScale * 0.62 };
    case 'gummy_bear':
      return { x: 0, y: -ry * 0.36, scale: baseScale * 0.72 };
    case 'donut':
      return { x: 0, y: -ry * 0.67, scale: baseScale * 0.52 };
    case 'macaron':
      return { x: 0, y: -ry * 0.44, scale: baseScale * 0.68 };
    case 'pudding_brick':
      return { x: 0, y: ry * 0.22, scale: baseScale * 0.85 };
    case 'cheesecake':
      return { x: rx * 0.04, y: ry * 0.22, scale: baseScale * 0.76 };
    case 'alarm_clock':
      return { x: 0, y: ry * 0.28, scale: baseScale * 0.52 };
    case 'butter_stick':
      return { x: 0, y: ry * 0.04, scale: baseScale * 0.92 };
    case 'peach':
    case 'custard_bun':
    case 'mochi':
      return { x: 0, y: ry * 0.1, scale: baseScale * 0.92 };
    default:
      return { x: 0, y: ry * 0.06, scale: baseScale * 0.88 };
  }
}

/**
 * Draws the complete multi-stop 2.5D surface details INSIDE an active clipped
 * dessert silhouette (volume shading, signature shape details, toppings,
 * studio glossy specular highlights, and optional expressive kawaii face).
 */
export function drawShapeDetails(
  ctx: CanvasRenderingContext2D,
  shape: DessertShape,
  rx: number,
  ry: number,
  layer: ShellLayerSpec,
  mood: FaceMood,
  elapsedMs: number,
  kawaiiFace = false,
): void {
  // 1. Multi-stop 3D studio volume & material base shading
  drawMaterialBaseVolume(ctx, rx, ry, layer);

  // 2. Shape-specific structural details (macaron band, caramel cap, clock dial, etc.)
  drawSignatureShapeFeatures(ctx, shape, rx, ry, layer, mood, elapsedMs);

  // 3. Topping overlay (checkered crust, glaze drip, sprinkles, gold leaf, pearls, etc.)
  drawToppingOverlay(ctx, layer.topping, shape, rx, ry, layer, elapsedMs);

  // 4. Crisp boutique glossy studio ring-light highlights
  drawGlossySpecularHighlights(ctx, shape, rx, ry, layer.material);

  // 5. Optional expressive kawaii blush face
  if (kawaiiFace) {
    const anchor = getFaceAnchor(shape, rx, ry);
    if (!anchor.skip) {
      drawKawaiiFace(ctx, anchor.x, anchor.y, anchor.scale, mood, elapsedMs);
    }
  }
}

/**
 * Renders a crisp, boutique 2.5D miniature thumbnail of any SquishyDef onto the
 * provided HTMLCanvasElement (used in Blind-box tray, Collection drawer, and DIY preview).
 */
export function drawMiniPreview(canvas: HTMLCanvasElement, def: SquishyDef): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (canvas.width <= 0 || canvas.height <= 0) {
    canvas.width = 128;
    canvas.height = 128;
  }

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // If this catalog item has a photorealistic studio macro sprite, render it directly!
  if (def.spriteUrl && !def.isCustom) {
    const sprite = getSquishySprite(def.spriteUrl, () => {
      // Only re-render if canvas still represents this same squishy (prevents race on slot change)
      if (!canvas.dataset.previewId || canvas.dataset.previewId === def.id) {
        drawMiniPreview(canvas, def);
      }
    });
    canvas.dataset.previewId = def.id;

    if (sprite) {
      const pad = Math.min(w, h) * 0.06;
      const boxW = w - pad * 2;
      const boxH = h - pad * 2;

      ctx.save();
      // Subtle grounded studio shadow beneath the photorealistic squishy
      ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
      ctx.beginPath();
      ctx.ellipse(w * 0.5, h * 0.84, boxW * 0.36, boxH * 0.085, 0, 0, Math.PI * 2);
      ctx.fill();

      // Subtle warm metallic glow for SSR / Secret collectibles
      if (def.rarity === 'ssr' || def.rarity === 'secret') {
        const aura = ctx.createRadialGradient(w * 0.5, h * 0.5, boxW * 0.1, w * 0.5, h * 0.5, boxW * 0.52);
        aura.addColorStop(0, def.rarity === 'secret' ? 'rgba(218, 175, 92, 0.26)' : 'rgba(202, 160, 232, 0.22)');
        aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, boxW * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(sprite, pad, pad * 0.85, boxW, boxH);
      ctx.restore();
      return;
    }
  } else {
    canvas.dataset.previewId = def.id;
  }

  const cx = w * 0.5;
  const cy = h * 0.52;
  const aspect = Math.max(0.62, Math.min(1.62, def.aspectRatio || 1));

  // Generous studio framing margin so exterior accessories (leaf, bells, Saturn ring) never clip
  const maxBox = Math.min(w, h) * 0.34;
  let rx = maxBox;
  let ry = maxBox;
  if (aspect >= 1) {
    rx = maxBox * Math.min(1.16, Math.sqrt(aspect));
    ry = rx / aspect;
  } else {
    ry = maxBox * Math.min(1.14, 1 / Math.sqrt(aspect));
    rx = ry * aspect;
  }

  const outerLayer: ShellLayerSpec = def.layers[0] ?? {
    color: def.core.color,
    highlightColor: def.core.highlightColor,
    rimColor: def.core.secondaryColor,
    material: 'wax',
    thickness: 1,
    crackThreshold: 1,
    topping: 'none',
  };

  const extraLayerCount = Math.max(0, Math.min(4, def.layers.length - 1));
  const layerStep = Math.min(5.5, ry * 0.125);
  const stackLift = extraLayerCount * layerStep * 0.35;

  ctx.save();
  ctx.translate(cx, cy - stackLift);

  // Subtle metallic rarity halo for SSR & Secret collectibles
  if (def.rarity === 'ssr' || def.rarity === 'secret') {
    const auraColor = def.rarity === 'secret' ? 'rgba(218, 175, 92, 0.28)' : 'rgba(202, 160, 232, 0.24)';
    const aura = ctx.createRadialGradient(0, 0, Math.min(rx, ry) * 0.25, 0, 0, Math.max(rx, ry) * 1.4);
    aura.addColorStop(0, auraColor);
    aura.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(rx, ry) * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft studio contact shadow underneath miniature (adjusted for stacked inner layers)
  ctx.save();
  ctx.translate(0, ry * 0.92 + extraLayerCount * layerStep);
  ctx.fillStyle = 'rgba(30, 24, 28, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.78, Math.max(4, ry * 0.2), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 1. Exterior back accents
  drawShapeExteriorBack(ctx, def.shape, rx, ry, outerLayer, 0, 'happy');

  // 1b. Stacked lower-rim glimpses for nested inner shell layers (def.layers[1..])
  for (let idx = extraLayerCount; idx >= 1; idx--) {
    const innerLayer = def.layers[idx];
    if (!innerLayer) continue;
    const sc = 1 - idx * 0.015;
    ctx.save();
    ctx.translate(0, idx * layerStep);
    ctx.scale(sc, sc);
    traceDessertPath(ctx, def.shape, rx, ry);
    ctx.fillStyle = innerLayer.color;
    ctx.fill();
    ctx.strokeStyle = withAlpha(innerLayer.rimColor, 0.68);
    ctx.lineWidth = Math.max(1.0, Math.min(w, h) * 0.014);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Clipped high-gloss dessert body (outermost active shell layer)
  ctx.save();
  traceDessertPath(ctx, def.shape, rx, ry);
  ctx.clip();
  drawShapeDetails(ctx, def.shape, rx, ry, outerLayer, 'happy', 0, false);
  ctx.restore();

  // 3. Subtle studio edge rim
  ctx.save();
  traceDessertPath(ctx, def.shape, rx, ry);
  ctx.strokeStyle = withAlpha(outerLayer.rimColor, 0.56);
  ctx.lineWidth = Math.max(1.1, Math.min(w, h) * 0.015);
  ctx.stroke();
  ctx.restore();

  // 4. Exterior front accents
  drawShapeExteriorFront(ctx, def.shape, rx, ry, outerLayer, 0, 'happy');

  ctx.restore();
}
