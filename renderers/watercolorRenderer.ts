/**
 * Watercolor rendering engine — renders effects on a canvas overlay
 * positioned over text blocks.
 *
 * 6 watercolor brush textures:
 *   flat_wash    — smooth, even coverage (default)
 *   wet_on_wet   — soft bleeding edges, diffused
 *   dry_brush    — rough texture with paper showing through
 *   splatter     — scattered droplets around text
 *   glazing      — multiple thin transparent layers
 *   granulation  — pigment particle texture
 *
 * Emotion-driven texture variation
 * Bleed effect between adjacent blocks
 */

import { seededRandom, hashString, parseRGBA } from '../components/watercolor/lib/colorUtils';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import type { EmotionType, TextureConfig } from './emotionTextures';
import { EMOTION_TEXTURES } from './emotionTextures';
import { paintWatercolorStroke, generateIrregularOutline, drawSmoothPath, withAlpha } from '../engine/watercolorEngine';
import { getBrushProfile } from '../engine/brushProfiles';
import type { NarrativePerspective, NarrativeLayerType } from '../constants/narrativeBrushes';
import { NARRATIVE_LAYER_CONFIG } from '../constants/narrativeBrushes';
import { toneToGradientColors } from '../engine/pigmentMixer';

export type BrushStyleType = 'flat_wash' | 'wet_on_wet' | 'dry_brush' | 'splatter' | 'glazing' | 'granulation';

export interface WatercolorEffect {
  blockId: string;
  brushStyle: BrushStyleType;
  emotionType: EmotionType;
  tone: ToneValues;
  color: string;
  /** New: narrative perspective brush (overrides brushStyle when set) */
  narrativePerspective?: NarrativePerspective;
  /** New: water amount for opacity/wetness control */
  waterAmount?: number;
}

export interface OverlaySegmentRect {
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  tone: ToneValues;
  isMasked: boolean;
}

export interface OverlayBlockRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  tone: ToneValues;
  isSelected: boolean;
  isHovered: boolean;
  isMasked: boolean;
  effect?: WatercolorEffect;
  segments?: OverlaySegmentRect[];
  /** 3-brush narrative layer type (when set, uses narrative layer rendering) */
  narrativeLayerType?: NarrativeLayerType;
  /** Original content block type — used to skip rendering for narration */
  blockType?: 'dialogue' | 'narration' | 'thought';
}

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Create a horizontal gradient showing the proportion of the top 2 tone colors.
 * Returns a gradient if multiple colors exist, otherwise returns the single color.
 */
function createToneGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  tone: ToneValues,
  fallbackColor: string,
): string | CanvasGradient {
  const gradientColors = toneToGradientColors(tone);

  // If no gradient colors or only one, use fallback
  if (gradientColors.length === 0) return fallbackColor;
  if (gradientColors.length === 1) return gradientColors[0].hex;

  // Create horizontal gradient with proportional color stops
  const gradient = ctx.createLinearGradient(x, y, x + w, y);

  const totalWeight = gradientColors.reduce((sum, c) => sum + c.weight, 0);
  const firstRatio = gradientColors[0].weight / totalWeight;

  // Show first color from 0 to its proportion
  gradient.addColorStop(0, gradientColors[0].hex);
  gradient.addColorStop(Math.max(0.3, firstRatio), gradientColors[0].hex);

  // Transition to second color
  gradient.addColorStop(1, gradientColors[1].hex);

  return gradient;
}

/**
 * Main entry: render all watercolor effects on the overlay canvas.
 */
export function renderWatercolorOverlay(
  ctx: CanvasRenderingContext2D,
  blocks: OverlayBlockRect[],
  canvasWidth: number,
  canvasHeight: number,
) {
  const dpr = window.devicePixelRatio || 1;
  const bufW = Math.round(canvasWidth * dpr);
  const bufH = Math.round(canvasHeight * dpr);

  if (ctx.canvas.width !== bufW || ctx.canvas.height !== bufH) {
    ctx.canvas.width = bufW;
    ctx.canvas.height = bufH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  // Render each block
  for (const block of blocks) {
    if (block.isMasked) {
      renderMaskOverlay(ctx, block);
      continue;
    }
    renderBlock(ctx, block);
  }
}

/**
 * Render a single block's watercolor effect.
 * If per-segment data is available, render each segment individually.
 */
function renderBlock(ctx: CanvasRenderingContext2D, block: OverlayBlockRect) {
  const { x, y, width: w, height: h, color, tone, effect } = block;
  if (w <= 0 || h <= 0) return;

  // Narration blocks render nothing (no wash, no underline).
  if (block.blockType === 'narration') return;

  // Legacy brush style path
  const brushStyle = effect?.brushStyle ?? 'flat_wash';
  const emotionType = effect?.emotionType ?? 'neutral';
  const tex = EMOTION_TEXTURES[emotionType];
  const rng = seededRandom(hashString(block.id));

  ctx.save();

  const renderStyle = (ctx2: CanvasRenderingContext2D, sx: number, sy: number, sw: number, sh: number, sc: string, st: ToneValues, stex: TextureConfig, srng: () => number) => {
    switch (brushStyle) {
      case 'flat_wash':
        renderFlatWash(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      case 'wet_on_wet':
        renderWetOnWet(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      case 'dry_brush':
        renderDryBrush(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      case 'splatter':
        renderSplatterBrush(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      case 'glazing':
        renderGlazing(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      case 'granulation':
        renderGranulationBrush(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
      default:
        renderFlatWash(ctx2, sx, sy, sw, sh, sc, st, stex, srng);
        break;
    }
  };

  // If per-segment data exists, render each segment individually
  if (block.segments && block.segments.length > 0) {
    for (let si = 0; si < block.segments.length; si++) {
      const seg = block.segments[si];
      if (seg.width <= 0 || seg.height <= 0 || seg.isMasked) continue;
      const segRng = seededRandom(hashString(block.id + '-seg-' + si));
      renderStyle(ctx, seg.x, seg.y, seg.width, seg.height, seg.color, seg.tone, tex, segRng);
    }
  } else {
    renderStyle(ctx, x, y, w, h, color, tone, tex, rng);
  }

  // Grain texture
  const grainDensity = Math.max(tex.grainDensity, tone.complexity > 0.3 ? 0.3 : 0);
  if (grainDensity > 0) {
    renderGrain(ctx, x, y, w, h, color, grainDensity, rng);
  }

  // Splash effect (surprise)
  if (tex.splashEffect) {
    renderSplash(ctx, x, y, w, h, color, rng);
  }

  ctx.restore();
}

// ══════════════════════════════════════════════════════
// Watercolor Brush Textures
// ══════════════════════════════════════════════════════

// ── Flat Wash: smooth, even coverage (default) ──

function renderFlatWash(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const padX = 5 + tex.strokeVariance;
  const padY = 4 + tex.strokeVariance * 0.5;
  const noiseAmp = 3 + tex.strokeVariance * 2;
  const rx = x - padX;
  const ry = y - padY;
  const rw = w + padX * 2;
  const rh = h + padY * 2;

  // Irregular outline — organic watercolor shape
  const outline = generateIrregularOutline(
    { x: rx, y: ry, w: rw, h: rh },
    { noiseAmplitude: noiseAmp, noiseFrequency: 0.12, cornerRadius: 3 + rng() * 3, rng },
  );

  const baseAlpha = 0.25 + tone.intensity * 0.2;
  const layerCount = 4 + Math.floor((1 - tex.edgeSharpness) * 3);

  // Create tone gradient (horizontal flow of colors)
  const toneGradient = createToneGradient(ctx, rx, ry, rw, tone, color);

  // Clip to irregular outline
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.clip();

  // Horizontal wash bands — flat brush stroke texture with gradient
  for (let i = 0; i < layerCount; i++) {
    const layerAlpha = baseAlpha * (0.2 + rng() * 0.3);
    const bandY = ry + (rh / layerCount) * i - 2 + (rng() - 0.5) * 3;
    const bandH = rh / layerCount + rng() * 6;

    // Use tone gradient for the band
    ctx.save();
    ctx.globalAlpha = layerAlpha;
    ctx.fillStyle = toneGradient;
    ctx.fillRect(rx - 3, bandY, rw + 6, bandH + 2);
    ctx.restore();
  }

  // Even base wash with gradient
  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.2;
  ctx.fillStyle = toneGradient;
  ctx.fillRect(rx, ry, rw, rh);
  ctx.restore();

  // Bottom pigment pooling with vertical gradient overlay
  const poolGrad = ctx.createLinearGradient(rx, ry + rh * 0.5, rx, ry + rh);
  poolGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  poolGrad.addColorStop(1, 'rgba(0, 0, 0, ' + (baseAlpha * 0.15) + ')');
  ctx.fillStyle = poolGrad;
  ctx.fillRect(rx, ry, rw, rh);

  // Random pigment concentration spots (use gradient color)
  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.2;
  for (let i = 0; i < 2; i++) {
    const spotX = rx + rw * (0.2 + rng() * 0.6);
    const spotY = ry + rh * (0.3 + rng() * 0.5);
    const spotR = Math.min(rw, rh) * (0.15 + rng() * 0.2);
    const spotGrad = ctx.createRadialGradient(spotX, spotY, 0, spotX, spotY, spotR);
    spotGrad.addColorStop(0, 'rgba(0, 0, 0, 0.3)');
    spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = spotGrad;
    ctx.fillRect(spotX - spotR, spotY - spotR, spotR * 2, spotR * 2);
  }
  ctx.restore();

  ctx.restore();

  // Wet edge stroke — organic border using gradient
  ctx.save();
  ctx.beginPath();
  drawSmoothPath(ctx, outline);
  ctx.globalAlpha = Math.min(baseAlpha * 0.5, 0.25);
  ctx.strokeStyle = toneGradient;
  ctx.lineWidth = 1.0 + (1 - tex.edgeSharpness) * 1.5;
  ctx.stroke();
  ctx.restore();

  // Outer bleed halo with gradient
  const bleed = 4 + (tone.warmth * 0.7 + tone.directness * 0.3) * 12;
  const bleedOutline = generateIrregularOutline(
    { x: rx - bleed * 0.4, y: ry - bleed * 0.4, w: rw + bleed * 0.8, h: rh + bleed * 0.8 },
    { noiseAmplitude: noiseAmp * 1.3, noiseFrequency: 0.08, cornerRadius: 8, rng },
  );
  ctx.save();
  ctx.filter = `blur(${bleed.toFixed(1)}px)`;
  ctx.globalAlpha = 0.06;
  ctx.beginPath();
  drawSmoothPath(ctx, bleedOutline);
  ctx.fillStyle = toneGradient;
  ctx.fill();
  ctx.restore();
}

// ── Wet-on-Wet: soft bleeding edges, diffused (번지기) ──

function renderWetOnWet(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const softness = 3 + (1 - tex.edgeSharpness) * 6;
  const padX = 8 + tex.strokeVariance * 1.5;
  const padY = 6 + tex.strokeVariance;
  const rx = x - padX;
  const rw = w + padX * 2;

  // Create tone gradient
  const toneGradient = createToneGradient(ctx, rx, y, rw, tone, color);

  // Very soft, heavily blurred layers with organic edges
  for (let i = 0; i < 4; i++) {
    const jx = (rng() - 0.5) * tex.strokeVariance * 2;
    const jy = (rng() - 0.5) * tex.strokeVariance * 1.2;
    ctx.save();
    ctx.filter = `blur(${(softness + i * 2.5).toFixed(1)}px)`;
    ctx.globalAlpha = 0.22 - i * 0.04;
    ctx.beginPath();
    ctx.roundRect(rx + jx, y - padY + jy, rw, h + padY * 2, 10 + i * 3);
    ctx.fillStyle = toneGradient;
    ctx.fill();
    ctx.restore();
  }

  // Blooming bleed outward (water spreading) with gradient
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.filter = `blur(${(softness + 8 + i * 4).toFixed(1)}px)`;
    ctx.globalAlpha = 0.06 + tone.warmth * 0.04;
    const bx = x + (rng() - 0.5) * w * 0.4;
    const by = y + (rng() - 0.5) * h * 0.3;
    ctx.beginPath();
    ctx.ellipse(bx + w / 2, by + h / 2, w * 0.6 + i * 8, h * 0.5 + i * 6, rng() * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = toneGradient;
    ctx.fill();
    ctx.restore();
  }

  renderWetEdge(ctx, rx, y - padY, rw, h + padY * 2, toneGradient, rng);
}

// ── Dry Brush: rough texture with paper showing through ──

function renderDryBrush(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const strokeH = Math.min(h, 18 + rng() * 14);
  const strokeY = y + (h - strokeH) / 2;
  const softness = 0.4 + (1 - tex.edgeSharpness) * 1.2;
  const layerCount = Math.max(tex.layers ?? 2, 3);
  const c = parseRGBA(color);

  // Multiple rough strokes with gaps (dry brush character)
  for (let layer = 0; layer < layerCount; layer++) {
    ctx.save();
    ctx.filter = `blur(${(softness + layer * 0.3).toFixed(1)}px)`;
    ctx.globalAlpha = (0.30 - layer * 0.05) + tone.directness * 0.12;

    // Draw thin horizontal streaks (like bristle marks)
    const streakCount = 4 + Math.floor(rng() * 4);
    for (let s = 0; s < streakCount; s++) {
      ctx.beginPath();
      const sy = strokeY + (strokeH * s) / streakCount + (rng() - 0.5) * 3;
      const sh = 1.5 + rng() * 2.5;
      const sx = x - 2 + (rng() - 0.5) * tex.strokeVariance;
      const sw = w + 4 + (rng() - 0.5) * tex.strokeVariance;
      // Gaps in the streak (paper showing through)
      const gapStart = sx + rng() * sw * 0.3;
      const gapWidth = rng() * sw * 0.15;
      ctx.roundRect(sx, sy, gapStart - sx, sh, 1);
      ctx.roundRect(gapStart + gapWidth, sy, sx + sw - gapStart - gapWidth, sh, 1);
      ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.4 + rng() * 0.3})`;
      ctx.fill();
    }
    ctx.restore();
  }

  renderWetEdge(ctx, x - 3, strokeY, w + 6, strokeH, color, rng);
}

// ── Splatter: scattered droplets around text ──

function renderSplatterBrush(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const c = parseRGBA(color);

  // Light base wash
  ctx.save();
  ctx.filter = 'blur(2px)';
  ctx.globalAlpha = 0.12;
  ctx.beginPath();
  ctx.roundRect(x - 3, y - 2, w + 6, h + 4, 4);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();

  // Scattered droplets
  const dropCount = 12 + Math.floor(rng() * 16) + Math.floor((tone.directness * 0.5 + (1 - tone.certainty) * 0.5) * 10);
  for (let i = 0; i < dropCount; i++) {
    const dx = x + rng() * w * 1.3 - w * 0.15;
    const dy = y + rng() * h * 1.6 - h * 0.3;
    const dr = 0.8 + rng() * 3.5;
    const alpha = 0.08 + rng() * 0.2;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    // Slightly elongated drops
    ctx.ellipse(dx, dy, dr, dr * (0.7 + rng() * 0.6), rng() * Math.PI, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c.r + Math.round((rng() - 0.5) * 30)}, ${c.g + Math.round((rng() - 0.5) * 30)}, ${c.b + Math.round((rng() - 0.5) * 30)}, 1)`;
    ctx.fill();
    ctx.restore();
  }

  // A few larger splat marks
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.filter = `blur(${1 + rng() * 2}px)`;
    ctx.globalAlpha = 0.1 + rng() * 0.08;
    ctx.beginPath();
    const sx = x + rng() * w;
    const sy = y + rng() * h;
    ctx.arc(sx, sy, 3 + rng() * 5, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
}

// ── Glazing: multiple thin transparent layers ──

function renderGlazing(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const c = parseRGBA(color);
  const layerCount = 4 + Math.floor(tone.complexity * 3);
  const softness = 1 + (1 - tex.edgeSharpness) * 2;

  // Each glazing layer is very thin and slightly offset
  for (let i = 0; i < layerCount; i++) {
    ctx.save();
    ctx.filter = `blur(${(softness + i * 0.5).toFixed(1)}px)`;
    ctx.globalAlpha = 0.06 + 0.02 * i;

    const jx = (rng() - 0.5) * 4;
    const jy = (rng() - 0.5) * 3;
    const padX = 2 + i * 1.5;
    const padY = 1 + i;

    ctx.beginPath();
    ctx.roundRect(x - padX + jx, y - padY + jy, w + padX * 2, h + padY * 2, 3 + i);
    // Slight color variation per layer
    const shift = Math.round((rng() - 0.5) * 15);
    ctx.fillStyle = `rgba(${clamp255(c.r + shift)}, ${clamp255(c.g + shift)}, ${clamp255(c.b + shift)}, 1)`;
    ctx.fill();
    ctx.restore();
  }

  // Subtle inner glow from layer buildup
  ctx.save();
  ctx.filter = `blur(${(softness + 1).toFixed(1)}px)`;
  ctx.globalAlpha = 0.04 * layerCount;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 3);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

// ── Granulation: pigment particle texture ──

function renderGranulationBrush(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, tone: ToneValues, tex: TextureConfig, rng: () => number,
) {
  const c = parseRGBA(color);
  const softness = 1 + (1 - tex.edgeSharpness) * 3;

  // Base light wash
  ctx.save();
  ctx.filter = `blur(${softness.toFixed(1)}px)`;
  ctx.globalAlpha = 0.15;
  ctx.beginPath();
  ctx.roundRect(x - 3, y - 2, w + 6, h + 4, 4);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();

  // Dense pigment particles — granulation effect
  const particleCount = Math.min(150, Math.floor(w * h * 0.008 * (0.5 + tone.complexity)));
  for (let i = 0; i < particleCount; i++) {
    const px = x + rng() * w;
    const py = y + rng() * h;
    const pr = 0.4 + rng() * 2;
    const jitter = Math.round((rng() - 0.5) * 40);

    ctx.save();
    ctx.globalAlpha = 0.04 + rng() * 0.12;
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${clamp255(c.r + jitter)}, ${clamp255(c.g + jitter)}, ${clamp255(c.b + jitter)}, 0.6)`;
    ctx.fill();
    ctx.restore();
  }

  // Pigment settling in valleys (darker patches)
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.filter = `blur(${2 + rng() * 3}px)`;
    ctx.globalAlpha = 0.05 + rng() * 0.04;
    ctx.beginPath();
    const px = x + rng() * w * 0.8;
    const pw = w * (0.1 + rng() * 0.2);
    ctx.roundRect(px, y + rng() * h * 0.5, pw, h * (0.3 + rng() * 0.4), 3);
    ctx.fillStyle = `rgba(${Math.max(0, c.r - 20)}, ${Math.max(0, c.g - 20)}, ${Math.max(0, c.b - 20)}, 1)`;
    ctx.fill();
    ctx.restore();
  }

  renderWetEdge(ctx, x - 3, y - 2, w + 6, h + 4, color, rng);
}

// ── Wet Edge: darker line at stroke edges ──

function renderWetEdge(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string | CanvasGradient, rng: () => number,
) {
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x + (rng() - 0.5) * 3, y + (rng() - 0.5) * 3, w, h, 5);
  ctx.stroke();
  ctx.restore();

  // Pigment accumulation at edges (darker inner line)
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.6;
  ctx.beginPath();
  ctx.roundRect(x + 1 + (rng() - 0.5) * 1.5, y + 1 + (rng() - 0.5) * 1.5, w - 2, h - 2, 4);
  ctx.stroke();
  ctx.restore();
}

// ── Grain Texture ──

function renderGrain(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, density: number, rng: () => number,
) {
  ctx.save();
  ctx.globalAlpha = 0.06;
  const c = parseRGBA(color);
  const count = Math.min(80, Math.floor(w * h * 0.003 * density));
  for (let i = 0; i < count; i++) {
    const gx = x + rng() * w;
    const gy = y + rng() * h;
    ctx.beginPath();
    ctx.arc(gx, gy, 0.5 + rng() * 2, 0, Math.PI * 2);
    const jitter = Math.round((rng() - 0.5) * 50);
    ctx.fillStyle = `rgba(${clamp255(c.r + jitter)}, ${clamp255(c.g + jitter)}, ${clamp255(c.b + jitter)}, 0.35)`;
    ctx.fill();
  }
  ctx.restore();
}

// ── Splash Effect (surprise emotion) ──

function renderSplash(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string, rng: () => number,
) {
  ctx.save();
  ctx.globalAlpha = 0.12;
  const c = parseRGBA(color);
  const count = 5 + Math.floor(rng() * 8);
  for (let i = 0; i < count; i++) {
    const sx = x + w / 2 + (rng() - 0.5) * w * 1.5;
    const sy = y + h / 2 + (rng() - 0.5) * h * 1.5;
    const r = 1 + rng() * 4;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${0.15 + rng() * 0.2})`;
    ctx.fill();
  }
  ctx.restore();
}

// ── Bleed between adjacent blocks ──

function renderBleed(
  ctx: CanvasRenderingContext2D,
  curr: OverlayBlockRect,
  next: OverlayBlockRect,
) {
  const gap = next.y - (curr.y + curr.height);
  if (gap > 50 || gap < -5) return; // too far apart or overlapping too much

  const blendY = curr.y + curr.height;
  const blendH = Math.max(14, gap + 18);
  const midX = Math.min(curr.x, next.x);
  const maxX = Math.max(curr.x + curr.width, next.x + next.width);
  const blendW = maxX - midX;

  const currEmoTex = curr.effect?.emotionType
    ? EMOTION_TEXTURES[curr.effect.emotionType]
    : EMOTION_TEXTURES.neutral;
  const bleedMul = currEmoTex.bleedMultiplier ?? 1.0;

  // Primary bleed gradient
  ctx.save();
  ctx.globalAlpha = 0.18 * bleedMul;

  const gradient = ctx.createLinearGradient(midX, blendY - 6, midX, blendY + blendH);
  gradient.addColorStop(0, curr.color);
  gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(0.65, 'rgba(255, 255, 255, 0)');
  gradient.addColorStop(1, next.color);

  ctx.filter = 'blur(6px)';
  ctx.fillStyle = gradient;
  ctx.fillRect(midX, blendY - 6, blendW, blendH);
  ctx.restore();

  // Secondary wider blur for Gaussian bleed effect
  ctx.save();
  ctx.globalAlpha = 0.06 * bleedMul;
  ctx.filter = 'blur(14px)';
  const wideGradient = ctx.createLinearGradient(midX, blendY - 12, midX, blendY + blendH + 8);
  wideGradient.addColorStop(0, curr.color);
  wideGradient.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  wideGradient.addColorStop(1, next.color);
  ctx.fillStyle = wideGradient;
  ctx.fillRect(midX - 4, blendY - 12, blendW + 8, blendH + 20);
  ctx.restore();
}

// ── Mask overlay — subtle border only (bold pen text is the main visual) ──

function renderMaskOverlay(
  ctx: CanvasRenderingContext2D,
  block: OverlayBlockRect,
) {
  const { x, y, width: w, height: h } = block;
  ctx.save();

  // Subtle dashed border to hint at mask boundary
  ctx.globalAlpha = 0.12;
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = '#78716c';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, w, h);
  ctx.setLineDash([]);

  ctx.restore();
}

// ══════════════════════════════════════════════════════
// Paint Trail — real-time brush stroke during drag
// ══════════════════════════════════════════════════════

export interface PaintTrailPoint {
  x: number;
  y: number;
  timestamp: number;
}

/**
 * Render a watercolor brush stroke along the paint trail.
 * Creates smooth bezier curves with wet-edge bleeding effects.
 */
export function renderPaintTrail(
  ctx: CanvasRenderingContext2D,
  trail: PaintTrailPoint[],
  color: string,
  brushSize: number,
  brushOpacity: number,
) {
  if (trail.length < 2) return;

  const c = parseRGBA(color);
  const now = Date.now();

  ctx.save();

  // Layer 1: Soft outer bleed (wet paint spreading)
  ctx.globalCompositeOperation = 'source-over';
  for (let pass = 0; pass < 3; pass++) {
    ctx.beginPath();
    ctx.moveTo(trail[0].x, trail[0].y);

    for (let i = 1; i < trail.length; i++) {
      const prev = trail[i - 1];
      const curr = trail[i];
      const mx = (prev.x + curr.x) / 2;
      const my = (prev.y + curr.y) / 2;
      ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
    }

    const last = trail[trail.length - 1];
    ctx.lineTo(last.x, last.y);

    const age = now - trail[0].timestamp;
    const ageFade = Math.max(0.3, 1.0 - age / 3000);
    const bleedSize = brushSize * (1.2 + pass * 0.6);
    const bleedAlpha = brushOpacity * 0.06 * ageFade * (1.0 - pass * 0.25);

    ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${bleedAlpha})`;
    ctx.lineWidth = bleedSize;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.filter = `blur(${3 + pass * 4}px)`;
    ctx.stroke();
  }

  // Layer 2: Main pigment stroke
  ctx.filter = 'blur(1.5px)';
  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);

  for (let i = 1; i < trail.length; i++) {
    const prev = trail[i - 1];
    const curr = trail[i];
    // Smooth bezier through midpoints
    const mx = (prev.x + curr.x) / 2;
    const my = (prev.y + curr.y) / 2;
    ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
  }

  const last = trail[trail.length - 1];
  ctx.lineTo(last.x, last.y);

  ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, ${brushOpacity * 0.35})`;
  ctx.lineWidth = brushSize * 0.7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Layer 3: Concentrated wet center (darker pigment core)
  ctx.filter = 'blur(0.5px)';
  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);

  for (let i = 1; i < trail.length; i++) {
    const prev = trail[i - 1];
    const curr = trail[i];
    const mx = (prev.x + curr.x) / 2;
    const my = (prev.y + curr.y) / 2;
    ctx.quadraticCurveTo(prev.x, prev.y, mx, my);
  }
  ctx.lineTo(last.x, last.y);

  const darkerR = Math.max(0, c.r - 30);
  const darkerG = Math.max(0, c.g - 30);
  const darkerB = Math.max(0, c.b - 30);
  ctx.strokeStyle = `rgba(${darkerR}, ${darkerG}, ${darkerB}, ${brushOpacity * 0.18})`;
  ctx.lineWidth = brushSize * 0.25;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Layer 4: Granulation dots along the path (watercolor pigment particles)
  ctx.filter = 'none';
  const granulationStep = Math.max(4, brushSize * 0.4);
  for (let i = 1; i < trail.length; i += 2) {
    const p = trail[i];
    const age = now - p.timestamp;
    const ageFade = Math.max(0.2, 1.0 - age / 4000);
    const count = 2 + Math.floor(Math.random() * 3);

    for (let j = 0; j < count; j++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * brushSize * 0.5;
      const gx = p.x + Math.cos(angle) * dist;
      const gy = p.y + Math.sin(angle) * dist;
      const gr = 0.5 + Math.random() * 1.5;

      ctx.globalAlpha = ageFade * brushOpacity * (0.05 + Math.random() * 0.1);
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fillStyle = `rgb(${c.r}, ${c.g}, ${c.b})`;
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.restore();
}

// ══════════════════════════════════════════════════════
// Spoid Effect — color extraction particles
// ══════════════════════════════════════════════════════

export interface SpoidAnimationState {
  sourceRect: { x: number; y: number; width: number; height: number };
  targetPos: { x: number; y: number };
  color: string;
  startTime: number;
}

/**
 * Render color extraction particles flying from text toward the cursor.
 * Returns true if animation is still active.
 */
export function renderSpoidEffect(
  ctx: CanvasRenderingContext2D,
  anim: SpoidAnimationState,
  now: number,
): boolean {
  const elapsed = now - anim.startTime;
  const duration = 600; // ms
  if (elapsed > duration) return false;

  const progress = elapsed / duration;
  const c = parseRGBA(anim.color);

  ctx.save();
  ctx.filter = 'none';

  // 10 particles with staggered start
  const particleCount = 10;
  for (let i = 0; i < particleCount; i++) {
    const particleDelay = (i / particleCount) * 0.35;
    const particleProgress = Math.max(0, (progress - particleDelay) / (1 - particleDelay));
    if (particleProgress <= 0 || particleProgress > 1) continue;

    // Ease-in-out
    const t = particleProgress < 0.5
      ? 2 * particleProgress * particleProgress
      : 1 - Math.pow(-2 * particleProgress + 2, 2) / 2;

    // Source position — random within source rect
    const seed = i * 7919;
    const sx = anim.sourceRect.x + (((seed * 13) % 100) / 100) * anim.sourceRect.width;
    const sy = anim.sourceRect.y + (((seed * 29) % 100) / 100) * anim.sourceRect.height;

    // Curved path toward target (bezier control point)
    const cpx = (sx + anim.targetPos.x) / 2 + ((i % 2 === 0 ? 1 : -1) * 30);
    const cpy = Math.min(sy, anim.targetPos.y) - 20 - i * 5;

    // Quadratic bezier interpolation
    const px = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * cpx + t * t * anim.targetPos.x;
    const py = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * cpy + t * t * anim.targetPos.y;

    // Size: starts medium, shrinks as it approaches target
    const size = (3.5 - particleProgress * 2) * (1 + (i % 3) * 0.3);
    const alpha = (1 - particleProgress * 0.7) * 0.7;

    // Draw with soft glow
    ctx.globalAlpha = alpha * 0.3;
    ctx.beginPath();
    ctx.arc(px, py, size * 2, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, 0.3)`;
    ctx.fill();

    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(px, py, size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${c.r}, ${c.g}, ${c.b}, 0.8)`;
    ctx.fill();
  }

  // Suction vortex at target
  const vortexAlpha = Math.min(1, progress * 2) * (1 - progress) * 0.4;
  ctx.globalAlpha = vortexAlpha;
  ctx.beginPath();
  ctx.arc(anim.targetPos.x, anim.targetPos.y, 8 + progress * 4, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${c.r}, ${c.g}, ${c.b}, 0.5)`;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.globalAlpha = 1;
  ctx.restore();
  return true;
}

// ══════════════════════════════════════════════════════
// Sponge Blend Effect — two tones merging
// ══════════════════════════════════════════════════════

export interface SpongeAnimationState {
  rect: { x: number; y: number; width: number; height: number };
  leftColor: string;
  rightColor: string;
  startTime: number;
}

/**
 * Render two colored blobs merging together (sponge blend).
 * Returns true if animation is still active.
 */
export function renderSpongeBlend(
  ctx: CanvasRenderingContext2D,
  anim: SpongeAnimationState,
  now: number,
): boolean {
  const elapsed = now - anim.startTime;
  const duration = 700;
  if (elapsed > duration) return false;

  const progress = elapsed / duration;
  const { rect } = anim;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;

  const cL = parseRGBA(anim.leftColor);
  const cR = parseRGBA(anim.rightColor);

  ctx.save();

  // Two blobs moving toward center
  const separation = rect.width * 0.3 * (1 - progress);
  const blobRadius = rect.height * 0.4 + progress * rect.height * 0.3;
  const blur = 4 + progress * 12;

  ctx.filter = `blur(${blur}px)`;

  // Left blob
  const leftAlpha = 0.25 * (1 - progress * 0.4);
  ctx.globalAlpha = leftAlpha;
  ctx.beginPath();
  ctx.ellipse(cx - separation, cy, blobRadius * 0.8, blobRadius * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${cL.r}, ${cL.g}, ${cL.b}, 1)`;
  ctx.fill();

  // Right blob
  ctx.globalAlpha = leftAlpha;
  ctx.beginPath();
  ctx.ellipse(cx + separation, cy, blobRadius * 0.8, blobRadius * 0.6, 0, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(${cR.r}, ${cR.g}, ${cR.b}, 1)`;
  ctx.fill();

  // Center merge glow (grows as blobs merge)
  if (progress > 0.2) {
    const mergeProgress = (progress - 0.2) / 0.8;
    const mergeR = Math.round((cL.r + cR.r) / 2);
    const mergeG = Math.round((cL.g + cR.g) / 2);
    const mergeB = Math.round((cL.b + cR.b) / 2);
    const mergeAlpha = mergeProgress * 0.2;

    ctx.globalAlpha = mergeAlpha;
    ctx.beginPath();
    ctx.ellipse(cx, cy, blobRadius * mergeProgress, blobRadius * 0.5 * mergeProgress, 0, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${mergeR}, ${mergeG}, ${mergeB}, 1)`;
    ctx.fill();
  }

  // Fade-out pulse at end
  if (progress > 0.7) {
    const fadeProgress = (progress - 0.7) / 0.3;
    ctx.filter = `blur(${20 + fadeProgress * 15}px)`;
    ctx.globalAlpha = 0.15 * (1 - fadeProgress);
    ctx.beginPath();
    ctx.ellipse(cx, cy, blobRadius * 1.2, blobRadius * 0.8, 0, 0, Math.PI * 2);
    const avgR = Math.round((cL.r + cR.r) / 2);
    const avgG = Math.round((cL.g + cR.g) / 2);
    const avgB = Math.round((cL.b + cR.b) / 2);
    ctx.fillStyle = `rgba(${avgR}, ${avgG}, ${avgB}, 1)`;
    ctx.fill();
  }

  ctx.filter = 'none';
  ctx.globalAlpha = 1;
  ctx.restore();
  return true;
}

// ══════════════════════════════════════════════════════
// 3-Brush Narrative Layer Renderers
// ══════════════════════════════════════════════════════

/**
 * Dispatch to the correct narrative layer renderer based on category.
 */
function renderNarrativeLayer(ctx: CanvasRenderingContext2D, block: OverlayBlockRect) {
  const layerType = block.narrativeLayerType!;
  const config = NARRATIVE_LAYER_CONFIG[layerType];
  const rng = seededRandom(hashString(block.id + '-nar'));
  const { x, y, width: w, height: h, color, tone } = block;

  ctx.save();
  switch (config.category) {
    case 'wash':
      if (layerType === 'wash_bleeding') {
        renderBleedingWash(ctx, x, y, w, h, color, config, rng, tone);
      } else {
        renderCleanWash(ctx, x, y, w, h, color, config, rng, tone);
      }
      break;
    case 'fine_underline':
      renderFineUnderline(ctx, x, y, w, h, color, config, rng, layerType === 'fine_dashed');
      break;
    case 'thick_underline':
      renderThickUnderline(ctx, x, y, w, h, color, config, rng, layerType === 'thick_intermittent');
      break;
  }
  ctx.restore();
}

/**
 * Clean wash — dialogue blocks.
 * Modeled after renderFlatWash: multiple blurred layers, pigment pooling, edge bleed, wet edge.
 * Distinguishing feature: relatively sharp, clean edges (low strokeVariance).
 */
function renderCleanWash(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string,
  config: import('../constants/narrativeBrushes').NarrativeLayerParams,
  rng: () => number,
  tone?: ToneValues,
) {
  const [opMin, opMax] = config.opacity;
  const baseOp = opMin + rng() * (opMax - opMin);
  const softness = config.edgeBlur ?? 1.5;
  const padX = 5;
  const padY = 4;
  const rx = x - padX;
  const rw = w + padX * 2;

  // Create tone gradient if tone is provided, otherwise use solid color
  const fillStyle = tone
    ? createToneGradient(ctx, rx, y, rw, tone, color)
    : color;

  // Multiple blurred layers with slight jitter (like renderFlatWash)
  for (let i = 0; i < 3; i++) {
    const jx = (rng() - 0.5) * 2;
    const jy = (rng() - 0.5) * 1;
    ctx.save();
    ctx.filter = `blur(${(softness + i * 1.2).toFixed(1)}px)`;
    ctx.globalAlpha = baseOp * (1 - i * 0.2);
    ctx.beginPath();
    ctx.roundRect(rx + jx, y - padY + jy, rw, h + padY * 2, 5);
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
  }

  // Uneven pigment pooling — subtle darker overlay
  ctx.save();
  ctx.filter = `blur(${(softness + 2).toFixed(1)}px)`;
  ctx.globalAlpha = baseOp * 0.2;
  const poolX = x + rng() * w * 0.3;
  const poolW = w * (0.3 + rng() * 0.3);
  ctx.beginPath();
  ctx.roundRect(poolX, y, poolW, h, 3);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  ctx.fill();
  ctx.restore();

  // Edge bleed — soft outer glow
  const bleed = 6;
  ctx.save();
  ctx.filter = `blur(${bleed.toFixed(1)}px)`;
  ctx.globalAlpha = baseOp * 0.2;
  ctx.beginPath();
  ctx.roundRect(rx - bleed / 2, y - bleed / 2, rw + bleed, h + bleed, 7);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();

  // Grain texture — use dark dots for overlay effect
  ctx.save();
  ctx.globalAlpha = 0.04;
  const grainCount = Math.min(40, Math.floor(w * h * 0.002));
  for (let i = 0; i < grainCount; i++) {
    const gx = rx + rng() * rw;
    const gy = y - padY + rng() * (h + padY * 2);
    ctx.beginPath();
    ctx.arc(gx, gy, 0.4 + rng() * 1.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fill();
  }
  ctx.restore();

  // Wet edge — darker line at stroke edges
  renderWetEdge(ctx, rx, y - padY, rw, h + padY * 2, fillStyle, rng);
}

/**
 * Bleeding wash — inner thought blocks.
 * Modeled after renderWetOnWet: heavily blurred organic layers, blooming bleed, irregular edges.
 * Distinguishing feature: soft fuzzy edges that bleed outward irregularly.
 */
function renderBleedingWash(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string,
  config: import('../constants/narrativeBrushes').NarrativeLayerParams,
  rng: () => number,
  tone?: ToneValues,
) {
  const [opMin, opMax] = config.opacity;
  const baseOp = opMin + rng() * (opMax - opMin);
  const softness = config.edgeBlur ?? 8;
  const variance = config.edgeVariance ?? 6;
  const padX = 7;
  const padY = 5;
  const rx = x - padX;
  const rw = w + padX * 2;

  // Create tone gradient if tone is provided
  const fillStyle = tone
    ? createToneGradient(ctx, rx, y, rw, tone, color)
    : color;

  // Very soft, heavily blurred organic layers (like renderWetOnWet)
  for (let i = 0; i < 4; i++) {
    const jx = (rng() - 0.5) * variance * 1.5;
    const jy = (rng() - 0.5) * variance;
    ctx.save();
    ctx.filter = `blur(${(softness + i * 2).toFixed(1)}px)`;
    ctx.globalAlpha = baseOp * (1 - i * 0.15);
    ctx.beginPath();
    ctx.roundRect(rx + jx, y - padY + jy, rw, h + padY * 2, 8 + i * 3);
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
  }

  // Blooming bleed outward — irregular edge using generateIrregularRect
  ctx.save();
  ctx.filter = `blur(${(softness + 5).toFixed(1)}px)`;
  ctx.globalAlpha = baseOp * 0.4;
  const pts = generateIrregularRect(rx - 4, y - padY - 3, rw + 8, h + padY * 2 + 6, variance * 1.5, rng);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    ctx.quadraticCurveTo(
      (prev.x + curr.x) / 2 + (rng() - 0.5) * variance,
      (prev.y + curr.y) / 2 + (rng() - 0.5) * variance,
      curr.x, curr.y,
    );
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.restore();

  // Pigment blooming — semi-transparent spots at edges
  for (let i = 0; i < 3; i++) {
    ctx.save();
    ctx.filter = `blur(${(softness + 6 + i * 3).toFixed(1)}px)`;
    ctx.globalAlpha = baseOp * 0.1;
    const bx = x + (rng() - 0.3) * w;
    const by = y + (rng() - 0.3) * h;
    const bw = w * (0.3 + rng() * 0.4);
    const bh = h * (0.4 + rng() * 0.4);
    ctx.beginPath();
    ctx.ellipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2, rng() * 0.3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
    ctx.fill();
    ctx.restore();
  }

  // Grain — scattered dark particles for texture
  ctx.save();
  ctx.globalAlpha = 0.04;
  const grainCount = Math.min(50, Math.floor(w * h * 0.002));
  for (let i = 0; i < grainCount; i++) {
    const gx = rx - 3 + rng() * (rw + 6);
    const gy = y - padY - 3 + rng() * (h + padY * 2 + 6);
    ctx.beginPath();
    ctx.arc(gx, gy, 0.4 + rng() * 2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.fill();
  }
  ctx.restore();

  // Wet edge
  renderWetEdge(ctx, rx + 1, y - padY + 1, rw - 2, h + padY * 2 - 2, fillStyle, rng);
}

/**
 * Generate a hand-drawn tremor path along a horizontal line.
 * Returns an array of {x, y} points with seeded random y-offsets.
 */
function generateTremorPath(
  startX: number, endX: number, baseY: number,
  tremor: number, rng: () => number,
): { x: number; y: number }[] {
  const step = 12; // anchor spacing
  const pts: { x: number; y: number }[] = [];
  for (let px = startX; px <= endX; px += step) {
    pts.push({ x: px, y: baseY + (rng() - 0.5) * 2 * tremor });
  }
  // Ensure last point reaches endX
  if (pts.length === 0 || pts[pts.length - 1].x < endX) {
    pts.push({ x: endX, y: baseY + (rng() - 0.5) * 2 * tremor });
  }
  return pts;
}

/**
 * Fine underline — 3rd person narration (omniscient = solid, observer = dashed).
 * Watercolor thin-brush feel: soft bleed halo + main pigment stroke + pigment pooling.
 */
function renderFineUnderline(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string,
  config: import('../constants/narrativeBrushes').NarrativeLayerParams,
  rng: () => number,
  isDashed: boolean,
) {
  const [lwMin, lwMax] = config.lineWidth ?? [1.0, 1.5];
  const lineW = lwMin + rng() * (lwMax - lwMin);
  const [opMin, opMax] = config.opacity;
  const opacity = opMin + rng() * (opMax - opMin);
  const tremor = config.tremor ?? 0.3;
  const baseY = y + h + 1;
  const c = parseRGBA(color);

  const pts = generateTremorPath(x, x + w, baseY, tremor, rng);

  // Helper to stroke the tremor path
  const strokePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) / 2, (prev.y + curr.y) / 2);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
  };

  // Layer 1: Soft watercolor bleed halo (wider, blurred, faint)
  ctx.save();
  ctx.filter = `blur(${(1.5 + rng() * 0.5).toFixed(1)}px)`;
  ctx.strokeStyle = color;
  ctx.globalAlpha = opacity * 0.35;
  ctx.lineWidth = lineW * 3.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isDashed && config.dashPattern) ctx.setLineDash(config.dashPattern);
  strokePath();
  ctx.restore();

  // Layer 2: Main pigment stroke
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = opacity;
  ctx.lineWidth = lineW;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isDashed && config.dashPattern) ctx.setLineDash(config.dashPattern);
  strokePath();
  ctx.restore();

  // Layer 3: Pigment pooling — darker spots along the line (watercolor accumulation)
  ctx.save();
  ctx.setLineDash([]);
  const poolCount = Math.max(2, Math.floor(w / 40));
  for (let i = 0; i < poolCount; i++) {
    const t = rng();
    const px = x + t * w;
    const py = baseY + (rng() - 0.5) * tremor;
    const poolR = lineW * (0.8 + rng() * 1.2);
    ctx.globalAlpha = opacity * (0.2 + rng() * 0.15);
    ctx.filter = `blur(${(0.5 + rng() * 0.5).toFixed(1)}px)`;
    ctx.beginPath();
    ctx.arc(px, py, poolR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${Math.max(0, c.r - 15)}, ${Math.max(0, c.g - 15)}, ${Math.max(0, c.b - 15)}, 1)`;
    ctx.fill();
  }
  ctx.restore();

  // Layer 4: Taper fade at start/end
  if (config.taper && pts.length > 2) {
    // Fade-in at start
    ctx.save();
    ctx.filter = `blur(0.5px)`;
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity * 0.5;
    ctx.lineWidth = lineW * 0.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pts[0].x - 2, pts[0].y);
    ctx.lineTo(pts[0].x, pts[0].y);
    ctx.stroke();
    ctx.restore();

    // Fade-out at end
    ctx.save();
    ctx.filter = `blur(0.5px)`;
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity * 0.5;
    ctx.lineWidth = lineW * 0.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    const last = pts[pts.length - 1];
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x + 2, last.y);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * Thick underline — 1st person narration (protagonist = continuous, observer = intermittent).
 * Watercolor thick-brush feel: bleed halo + pressure-varying main stroke + pigment pooling + wet edge.
 */
function renderThickUnderline(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number,
  color: string,
  config: import('../constants/narrativeBrushes').NarrativeLayerParams,
  rng: () => number,
  isIntermittent: boolean,
) {
  const [lwMin, lwMax] = config.lineWidth ?? [2.8, 4.0];
  const baseLineW = lwMin + rng() * (lwMax - lwMin);
  const [opMin, opMax] = config.opacity;
  const opacity = opMin + rng() * (opMax - opMin);
  const tremor = config.tremor ?? 0.5;
  const [pressMin, pressMax] = config.pressureRange ?? [0.6, 1.0];
  const baseY = y + h + 2;
  const c = parseRGBA(color);

  const pts = generateTremorPath(x, x + w, baseY, tremor, rng);

  // Helper to stroke full path
  const strokeFullPath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      ctx.quadraticCurveTo(prev.x, prev.y, (prev.x + curr.x) / 2, (prev.y + curr.y) / 2);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
  };

  // Layer 1: Soft watercolor bleed halo (wide, blurred)
  ctx.save();
  ctx.filter = `blur(${(2.5 + rng() * 1.0).toFixed(1)}px)`;
  ctx.strokeStyle = color;
  ctx.globalAlpha = opacity * 0.3;
  ctx.lineWidth = baseLineW * 3;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isIntermittent && config.dashPattern) ctx.setLineDash(config.dashPattern);
  strokeFullPath();
  ctx.restore();

  // Layer 2: Secondary bleed (tighter, slightly less blurred)
  ctx.save();
  ctx.filter = `blur(${(1.0 + rng() * 0.5).toFixed(1)}px)`;
  ctx.strokeStyle = color;
  ctx.globalAlpha = opacity * 0.4;
  ctx.lineWidth = baseLineW * 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isIntermittent && config.dashPattern) ctx.setLineDash(config.dashPattern);
  strokeFullPath();
  ctx.restore();

  // Layer 3: Main pigment stroke with pressure variation
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isIntermittent && config.dashPattern) ctx.setLineDash(config.dashPattern);

  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const t = i / (pts.length - 1);

    // Sin-based pressure
    const pressure = pressMin + (pressMax - pressMin) * (0.5 + 0.5 * Math.sin(t * Math.PI * 3 + rng() * 0.5));

    // Taper at start/end
    let taperMul = 1;
    if (config.taper) {
      if (t < 0.08) taperMul = t / 0.08;
      else if (t > 0.92) taperMul = (1 - t) / 0.08;
    }

    ctx.globalAlpha = opacity * (0.85 + pressure * 0.15);
    ctx.lineWidth = baseLineW * pressure * taperMul;

    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    const cpx = (prev.x + curr.x) / 2;
    const cpy = (prev.y + curr.y) / 2;
    ctx.quadraticCurveTo(prev.x, prev.y, cpx, cpy);
    ctx.lineTo(curr.x, curr.y);
    ctx.stroke();
  }
  ctx.restore();

  // Layer 4: Pigment pooling — darker blobs where watercolor pigment accumulates
  ctx.save();
  ctx.setLineDash([]);
  const poolCount = Math.max(3, Math.floor(w / 30));
  for (let i = 0; i < poolCount; i++) {
    const t = rng();
    const px = x + t * w;
    const py = baseY + (rng() - 0.5) * tremor * 1.5;
    const poolR = baseLineW * (0.4 + rng() * 0.6);
    ctx.globalAlpha = opacity * (0.15 + rng() * 0.12);
    ctx.filter = `blur(${(0.8 + rng() * 0.8).toFixed(1)}px)`;
    ctx.beginPath();
    ctx.arc(px, py, poolR, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${Math.max(0, c.r - 20)}, ${Math.max(0, c.g - 20)}, ${Math.max(0, c.b - 20)}, 1)`;
    ctx.fill();
  }
  ctx.restore();

  // Layer 5: Wet edge — thin darker border along the stroke
  ctx.save();
  ctx.strokeStyle = `rgba(${Math.max(0, c.r - 30)}, ${Math.max(0, c.g - 30)}, ${Math.max(0, c.b - 30)}, 1)`;
  ctx.globalAlpha = opacity * 0.25;
  ctx.lineWidth = 0.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (isIntermittent && config.dashPattern) ctx.setLineDash(config.dashPattern);
  strokeFullPath();
  ctx.restore();
}

// ── Helper: generate irregular rectangle points ──

function generateIrregularRect(
  x: number, y: number, w: number, h: number,
  variance: number, rng: () => number,
): { x: number; y: number }[] {
  const segsH = Math.max(3, Math.floor(w / 20));
  const segsV = Math.max(2, Math.floor(h / 20));
  const pts: { x: number; y: number }[] = [];

  // Top edge
  for (let i = 0; i <= segsH; i++) {
    pts.push({ x: x + (w * i) / segsH + (rng() - 0.5) * variance, y: y + (rng() - 0.5) * variance });
  }
  // Right edge
  for (let i = 1; i <= segsV; i++) {
    pts.push({ x: x + w + (rng() - 0.5) * variance, y: y + (h * i) / segsV + (rng() - 0.5) * variance });
  }
  // Bottom edge (reverse)
  for (let i = segsH; i >= 0; i--) {
    pts.push({ x: x + (w * i) / segsH + (rng() - 0.5) * variance, y: y + h + (rng() - 0.5) * variance });
  }
  // Left edge (reverse)
  for (let i = segsV - 1; i >= 1; i--) {
    pts.push({ x: x + (rng() - 0.5) * variance, y: y + (h * i) / segsV + (rng() - 0.5) * variance });
  }

  return pts;
}
