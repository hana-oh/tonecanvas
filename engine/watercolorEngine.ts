/**
 * Core watercolor rendering engine.
 * All watercolor effects are built on these primitives.
 *
 * 6-phase rendering per stroke:
 *  1. Irregular outline
 *  2. Base wash (multi-layer radial gradients)
 *  3. Wet edge (pigment accumulation at borders)
 *  4. Pigment pooling (dark patches)
 *  5. Granulation (dot particles)
 *  6. Dry brush streaks (conditional)
 */

import { seededRandom, hashString } from '../components/watercolor/lib/colorUtils';
import type { BrushTextureProfile } from '../constants/narrativeBrushes';

// ── Types ──

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface StrokeOptions {
  waterAmount: number;         // 0–1
  brushProfile: BrushTextureProfile;
  seed?: number;
}

// ── Color helpers ──

export function withAlpha(color: string, alpha: number): string {
  const [r, g, b] = parseColorToRgb(color);
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

/** Parse #hex or rgba(...) to [r, g, b] */
function parseColorToRgb(color: string): [number, number, number] {
  if (color.startsWith('#')) {
    return [
      parseInt(color.slice(1, 3), 16) || 0,
      parseInt(color.slice(3, 5), 16) || 0,
      parseInt(color.slice(5, 7), 16) || 0,
    ];
  }
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return [+m[1], +m[2], +m[3]];
  return [128, 128, 128]; // fallback grey
}

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

// ── Irregular outline generation ──

export function generateIrregularOutline(
  rect: Rect,
  opts: {
    noiseAmplitude: number;
    noiseFrequency: number;
    cornerRadius: number;
    rng: () => number;
  },
): Point[] {
  const { x, y, w, h } = rect;
  const { noiseAmplitude, cornerRadius, rng } = opts;
  const pts: Point[] = [];
  const segSize = 12;

  // Top edge
  const segsH = Math.max(3, Math.floor(w / segSize));
  for (let i = 0; i <= segsH; i++) {
    const t = i / segsH;
    // Reduce noise near corners
    const cornerFade = Math.min(t, 1 - t) * 4;
    const fade = Math.min(1, cornerFade);
    pts.push({
      x: x + w * t + (rng() - 0.5) * noiseAmplitude * fade,
      y: y + (rng() - 0.5) * noiseAmplitude * fade,
    });
  }

  // Right edge
  const segsV = Math.max(2, Math.floor(h / segSize));
  for (let i = 1; i <= segsV; i++) {
    const t = i / segsV;
    const cornerFade = Math.min(t, 1 - t) * 4;
    const fade = Math.min(1, cornerFade);
    pts.push({
      x: x + w + (rng() - 0.5) * noiseAmplitude * fade,
      y: y + h * t + (rng() - 0.5) * noiseAmplitude * fade,
    });
  }

  // Bottom edge (reverse)
  for (let i = segsH; i >= 0; i--) {
    const t = i / segsH;
    const cornerFade = Math.min(t, 1 - t) * 4;
    const fade = Math.min(1, cornerFade);
    pts.push({
      x: x + w * t + (rng() - 0.5) * noiseAmplitude * fade,
      y: y + h + (rng() - 0.5) * noiseAmplitude * fade,
    });
  }

  // Left edge (reverse)
  for (let i = segsV - 1; i >= 1; i--) {
    const t = i / segsV;
    const cornerFade = Math.min(t, 1 - t) * 4;
    const fade = Math.min(1, cornerFade);
    pts.push({
      x: x + (rng() - 0.5) * noiseAmplitude * fade,
      y: y + h * t + (rng() - 0.5) * noiseAmplitude * fade,
    });
  }

  return pts;
}

/** Draw a smooth closed path through points using quadratic bezier curves */
export function drawSmoothPath(ctx: CanvasRenderingContext2D, pts: Point[]): void {
  if (pts.length < 3) return;

  ctx.moveTo(
    (pts[0].x + pts[1].x) / 2,
    (pts[0].y + pts[1].y) / 2,
  );

  for (let i = 1; i < pts.length; i++) {
    const next = pts[(i + 1) % pts.length];
    const mx = (pts[i].x + next.x) / 2;
    const my = (pts[i].y + next.y) / 2;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
  }

  ctx.closePath();
}

// ── Main stroke renderer ──

export function paintWatercolorStroke(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  color: string,
  options: StrokeOptions,
): void {
  if (rect.w <= 0 || rect.h <= 0) return;

  const rng = seededRandom(options.seed ?? Math.random() * 10000);
  const { waterAmount, brushProfile } = options;

  switch (brushProfile.brushTip) {
    case 'flat_wash':
      paintFlatWash(ctx, rect, color, waterAmount, brushProfile, rng);
      break;
    case 'round':
      paintRound(ctx, rect, color, waterAmount, brushProfile, rng);
      break;
    case 'splatter':
      paintSplatter(ctx, rect, color, waterAmount, brushProfile, rng);
      break;
    case 'dry_brush':
      paintDryBrush(ctx, rect, color, waterAmount, brushProfile, rng);
      break;
    default:
      paintFlatWash(ctx, rect, color, waterAmount, brushProfile, rng);
  }
}

/**
 * Flat Wash — wide, even horizontal layers with soft bleed edges.
 * Looks like painting with a wide flat brush: uniform coverage,
 * visible horizontal stroke bands, thick wet edges, bottom pooling.
 */
function paintFlatWash(
  ctx: CanvasRenderingContext2D, rect: Rect, color: string,
  waterAmount: number, bp: BrushTextureProfile, rng: () => number,
): void {
  const outline = generateIrregularOutline(rect, {
    noiseAmplitude: 2 + bp.edgeIrregularity * 5,
    noiseFrequency: 0.1,
    cornerRadius: 1 + rng() * 2,
    rng,
  });

  const baseAlpha = (0.20 + (1 - waterAmount) * 0.50) * bp.colorSaturation;
  const layerCount = 4 + Math.floor(bp.wetness * 3);

  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();

  // Horizontal wash bands — signature of flat brush
  for (let i = 0; i < layerCount; i++) {
    const layerAlpha = baseAlpha * (0.25 + rng() * 0.3);
    const bandY = rect.y + (rect.h / layerCount) * i - 2;
    const bandH = rect.h / layerCount + rng() * 6;

    const grad = ctx.createLinearGradient(rect.x, bandY, rect.x, bandY + bandH);
    grad.addColorStop(0, withAlpha(color, layerAlpha * 0.6));
    grad.addColorStop(0.25, withAlpha(color, layerAlpha));
    grad.addColorStop(0.75, withAlpha(color, layerAlpha));
    grad.addColorStop(1, withAlpha(color, layerAlpha * 0.4));
    ctx.fillStyle = grad;
    ctx.fillRect(rect.x - 3, bandY, rect.w + 6, bandH + 2);
  }

  // Even overall wash
  ctx.fillStyle = withAlpha(color, baseAlpha * 0.25);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  // Bottom pooling — gravity effect
  const poolGrad = ctx.createLinearGradient(
    rect.x, rect.y + rect.h * 0.55, rect.x, rect.y + rect.h,
  );
  poolGrad.addColorStop(0, 'transparent');
  poolGrad.addColorStop(1, withAlpha(color, baseAlpha * 0.45));
  ctx.fillStyle = poolGrad;
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);

  ctx.restore();

  // Soft wet edge — subtle border so text stays readable
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.strokeStyle = withAlpha(color, Math.min(baseAlpha * (0.4 + bp.wetness * 0.3), 0.30));
  ctx.lineWidth = 1.0 + bp.wetness * 1.5;
  ctx.stroke();
  ctx.restore();
}

/**
 * Round Brush — smooth, tapered, concentrated center wash.
 * Centralized radial gradient, clean smooth edges, controlled shape.
 * Starts and ends with thinner coverage, thickest at center.
 */
function paintRound(
  ctx: CanvasRenderingContext2D, rect: Rect, color: string,
  waterAmount: number, bp: BrushTextureProfile, rng: () => number,
): void {
  const outline = generateIrregularOutline(rect, {
    noiseAmplitude: 1 + bp.edgeIrregularity * 3,
    noiseFrequency: 0.08,
    cornerRadius: 5 + rng() * 4,
    rng,
  });

  const baseAlpha = (0.22 + (1 - waterAmount) * 0.48) * bp.colorSaturation;

  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();

  // Primary radial wash — concentrated center
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  const r = Math.max(rect.w, rect.h) * 0.65;

  const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  grad.addColorStop(0, withAlpha(color, baseAlpha * 0.95));
  grad.addColorStop(0.3, withAlpha(color, baseAlpha * 0.75));
  grad.addColorStop(0.6, withAlpha(color, baseAlpha * 0.4));
  grad.addColorStop(1, withAlpha(color, baseAlpha * 0.05));
  ctx.fillStyle = grad;
  ctx.fillRect(rect.x - 8, rect.y - 8, rect.w + 16, rect.h + 16);

  // Secondary offset layer — adds depth
  const cx2 = cx + (rng() - 0.5) * rect.w * 0.15;
  const cy2 = cy + (rng() - 0.5) * rect.h * 0.15;
  const grad2 = ctx.createRadialGradient(cx2, cy2, 0, cx2, cy2, r * 0.7);
  grad2.addColorStop(0, withAlpha(color, baseAlpha * 0.45));
  grad2.addColorStop(0.5, withAlpha(color, baseAlpha * 0.2));
  grad2.addColorStop(1, 'transparent');
  ctx.fillStyle = grad2;
  ctx.fillRect(rect.x - 8, rect.y - 8, rect.w + 16, rect.h + 16);

  // Tapered edges — fade at left and right sides
  const fadeL = ctx.createLinearGradient(rect.x, 0, rect.x + rect.w * 0.2, 0);
  fadeL.addColorStop(0, withAlpha(color, 0));
  fadeL.addColorStop(1, 'transparent');
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = fadeL;
  ctx.fillRect(rect.x - 2, rect.y - 2, rect.w * 0.2 + 2, rect.h + 4);

  const fadeR = ctx.createLinearGradient(rect.x + rect.w * 0.8, 0, rect.x + rect.w, 0);
  fadeR.addColorStop(0, 'transparent');
  fadeR.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = fadeR;
  ctx.fillRect(rect.x + rect.w * 0.8, rect.y - 2, rect.w * 0.2 + 2, rect.h + 4);
  ctx.globalCompositeOperation = 'source-over';

  ctx.restore();

  // Thin clean edge
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.strokeStyle = withAlpha(color, baseAlpha * 0.5);
  ctx.lineWidth = 0.6 + bp.wetness * 0.8;
  ctx.stroke();
  ctx.restore();
}

/**
 * Splatter — scattered dots, splashes, and drip trails.
 * No solid coverage. Spray/speckle appearance with variable-sized particles.
 * Occasional larger splashes and small drip trails.
 */
function paintSplatter(
  ctx: CanvasRenderingContext2D, rect: Rect, color: string,
  waterAmount: number, bp: BrushTextureProfile, rng: () => number,
): void {
  const baseAlpha = (0.25 + (1 - waterAmount) * 0.45) * bp.colorSaturation;

  // Very faint background mist
  const outline = generateIrregularOutline(rect, {
    noiseAmplitude: 2 + bp.edgeIrregularity * 4,
    noiseFrequency: 0.15,
    cornerRadius: 2 + rng() * 2,
    rng,
  });

  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();
  ctx.fillStyle = withAlpha(color, baseAlpha * 0.08);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  // Main feature: scattered particles of 3 size tiers
  const area = rect.w * rect.h;
  const dotCount = Math.max(15, Math.floor(area * 0.035));

  for (let i = 0; i < Math.min(dotCount, 400); i++) {
    const dx = rect.x + (rng() - 0.1) * rect.w * 1.2;
    const dy = rect.y + (rng() - 0.1) * rect.h * 1.2;
    const roll = rng();

    let size: number;
    if (roll < 0.06) {
      // Large splashes (6%)
      size = 3.5 + rng() * 5;
    } else if (roll < 0.30) {
      // Medium dots (24%)
      size = 1.5 + rng() * 2.5;
    } else {
      // Tiny specks (70%)
      size = 0.4 + rng() * 1.2;
    }

    const alpha = baseAlpha * (0.3 + rng() * 0.7);

    ctx.beginPath();
    ctx.arc(dx, dy, size, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(color, alpha);
    ctx.fill();
  }

  // Drip trails — 2–4 downward streaks
  const dripCount = 2 + Math.floor(rng() * 3);
  for (let i = 0; i < dripCount; i++) {
    const sx = rect.x + rect.w * (0.15 + rng() * 0.7);
    const sy = rect.y + rng() * rect.h * 0.35;
    const dripLen = 6 + rng() * Math.min(18, rect.h * 0.5);

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(
      sx + (rng() - 0.5) * 5, sy + dripLen * 0.6,
      sx + (rng() - 0.5) * 3, sy + dripLen,
    );
    ctx.strokeStyle = withAlpha(color, baseAlpha * 0.5);
    ctx.lineWidth = 0.6 + rng() * 1.2;
    ctx.stroke();

    // Drip end blob
    ctx.beginPath();
    ctx.arc(sx + (rng() - 0.5) * 3, sy + dripLen, 1.2 + rng() * 2, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(color, baseAlpha * 0.6);
    ctx.fill();
  }

  // Central splash cluster — a few overlapping larger splots
  const clusterX = rect.x + rect.w * (0.35 + rng() * 0.3);
  const clusterY = rect.y + rect.h * (0.35 + rng() * 0.3);
  for (let i = 0; i < 3; i++) {
    const cr = 2.5 + rng() * 4;
    const cx = clusterX + (rng() - 0.5) * 8;
    const cy = clusterY + (rng() - 0.5) * 6;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr);
    g.addColorStop(0, withAlpha(color, baseAlpha * 0.7));
    g.addColorStop(0.6, withAlpha(color, baseAlpha * 0.3));
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    ctx.fillRect(cx - cr, cy - cr, cr * 2, cr * 2);
  }
}

/**
 * Dry Brush — broken parallel streaks with visible gaps.
 * Scratchy, textured appearance. Low coverage showing "paper" underneath.
 * Prominent horizontal line patterns with irregular breaks.
 */
function paintDryBrush(
  ctx: CanvasRenderingContext2D, rect: Rect, color: string,
  waterAmount: number, bp: BrushTextureProfile, rng: () => number,
): void {
  const outline = generateIrregularOutline(rect, {
    noiseAmplitude: 4 + bp.edgeIrregularity * 12,
    noiseFrequency: 0.2,
    cornerRadius: 1 + rng() * 1.5,
    rng,
  });

  const baseAlpha = (0.18 + (1 - waterAmount) * 0.55) * bp.colorSaturation;

  // Very faint base — barely visible
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();
  ctx.fillStyle = withAlpha(color, baseAlpha * 0.08);
  ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
  ctx.restore();

  // Main feature: prominent broken horizontal streaks
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();

  const streakCount = 6 + Math.floor(rng() * 6);
  const streakSpacing = rect.h / streakCount;

  for (let i = 0; i < streakCount; i++) {
    const sy = rect.y + streakSpacing * (i + 0.2) + (rng() - 0.5) * streakSpacing * 0.4;
    const thickness = 1.0 + rng() * 3.5;
    const alpha = baseAlpha * (0.35 + rng() * 0.65);

    ctx.beginPath();
    let x = rect.x + rng() * 6;
    while (x < rect.x + rect.w) {
      const segLen = 3 + rng() * 14;
      const gap = 1.5 + rng() * 10;
      const yJitter = (rng() - 0.5) * 3;

      ctx.moveTo(x, sy + yJitter);
      ctx.lineTo(
        Math.min(x + segLen, rect.x + rect.w),
        sy + yJitter + (rng() - 0.5) * 2.5,
      );
      x += segLen + gap;
    }

    ctx.strokeStyle = withAlpha(color, alpha);
    ctx.lineWidth = thickness;
    ctx.lineCap = 'butt';
    ctx.stroke();
  }

  // Texture dots scattered between streaks
  const dotCount = Math.floor(rect.w * rect.h * bp.granulation * 0.015);
  for (let i = 0; i < Math.min(dotCount, 120); i++) {
    const dx = rect.x + rng() * rect.w;
    const dy = rect.y + rng() * rect.h;
    ctx.beginPath();
    ctx.arc(dx, dy, 0.3 + rng() * 1.0, 0, Math.PI * 2);
    ctx.fillStyle = withAlpha(color, baseAlpha * (0.2 + rng() * 0.35));
    ctx.fill();
  }

  ctx.restore();
}

/** Draw an irregular circle (for pigment wells, nodes) */
export function drawIrregularCircle(
  ctx: CanvasRenderingContext2D,
  center: Point,
  radius: number,
  rng?: () => number,
): void {
  const rand = rng ?? Math.random;
  const segments = 24;
  const pts: Point[] = [];

  for (let i = 0; i < segments; i++) {
    const angle = (Math.PI * 2 * i) / segments;
    const r = radius * (0.92 + rand() * 0.16);
    pts.push({
      x: center.x + Math.cos(angle) * r,
      y: center.y + Math.sin(angle) * r,
    });
  }

  drawSmoothPath(ctx, pts);
}

/** Hash a rect to get a stable seed */
export function hashRect(rect: Rect): number {
  return hashString(`${rect.x.toFixed(0)},${rect.y.toFixed(0)},${rect.w.toFixed(0)},${rect.h.toFixed(0)}`);
}

/** Convert DOMRect to Rect */
export function domRectToRect(r: DOMRect): Rect {
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}
