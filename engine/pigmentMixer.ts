/**
 * Pigment mixing engine.
 * Maps tone values to watercolor pigment colors using subtractive mixing.
 *
 * The 20 pigments are organized by 4 axes × 2 poles.
 * A tone value near 0 activates low-pole pigments, near 1 activates high-pole pigments.
 * Multiple pigments are mixed subtractively (HSL-based, darkening bias).
 */

import { PIGMENTS, getPigmentsByAxisPole, type Pigment, type ToneAxisId } from '../constants/pigments';

// ── Hex ↔ HSL conversion ──

export interface HSL {
  h: number;  // 0–360
  s: number;  // 0–100
  l: number;  // 0–100
}

export function hexToHSL(hex: string): HSL {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;

  if (max === min) return { h: 0, s: 0, l: l * 100 };

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

  let h = 0;
  switch (max) {
    case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
    case g: h = ((b - r) / d + 2) / 6; break;
    case b: h = ((r - g) / d + 4) / 6; break;
  }

  return { h: h * 360, s: s * 100, l: l * 100 };
}

export function hslToHex(hsl: HSL): string {
  const h = hsl.h / 360;
  const s = hsl.s / 100;
  const l = hsl.l / 100;

  if (s === 0) {
    const v = Math.round(l * 255);
    return `#${v.toString(16).padStart(2, '0').repeat(3)}`;
  }

  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };

  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;

  const r = Math.round(hue2rgb(p, q, h + 1 / 3) * 255);
  const g = Math.round(hue2rgb(p, q, h) * 255);
  const b = Math.round(hue2rgb(p, q, h - 1 / 3) * 255);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

// ── Gamma correction helpers ──

function sRGBToLinear(c: number): number {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSRGB(c: number): number {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

// ── Subtractive RGB mixing (physically accurate) ──

function blendRGBSubtractive(colors: { hex: string; weight: number }[]): string {
  if (colors.length === 0) return '#f5f0e6';
  if (colors.length === 1) return colors[0].hex;

  let totalWeight = 0;
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;

  // Convert to linear RGB, mix in linear space
  for (const { hex, weight } of colors) {
    const r = parseInt(hex.slice(1, 3), 16) / 255;
    const g = parseInt(hex.slice(3, 5), 16) / 255;
    const b = parseInt(hex.slice(5, 7), 16) / 255;

    // Convert to linear space (remove gamma correction)
    const rLin = sRGBToLinear(r);
    const gLin = sRGBToLinear(g);
    const bLin = sRGBToLinear(b);

    // Subtractive mixing: multiply (paint absorbs light)
    // Weight closer to 1 = more of this pigment
    const pigmentStrength = weight;
    rSum += rLin * pigmentStrength;
    gSum += gLin * pigmentStrength;
    bSum += bLin * pigmentStrength;
    totalWeight += weight;
  }

  if (totalWeight === 0) return '#f5f0e6';

  // Average in linear space
  let rMixed = rSum / totalWeight;
  let gMixed = gSum / totalWeight;
  let bMixed = bSum / totalWeight;

  // Subtle darkening for watercolor realism, but keep it bright and clear
  // Reduced from 0.85 to 0.95 for lighter, more vibrant colors
  const darkeningFactor = Math.pow(0.95, colors.length - 1);
  rMixed *= darkeningFactor;
  gMixed *= darkeningFactor;
  bMixed *= darkeningFactor;

  // Boost overall brightness for clear watercolor feel
  const brightnessBoost = 1.15;
  rMixed = Math.min(1, rMixed * brightnessBoost);
  gMixed = Math.min(1, gMixed * brightnessBoost);
  bMixed = Math.min(1, bMixed * brightnessBoost);

  // Convert back to sRGB (apply gamma correction)
  const rFinal = Math.round(linearToSRGB(Math.max(0, Math.min(1, rMixed))) * 255);
  const gFinal = Math.round(linearToSRGB(Math.max(0, Math.min(1, gMixed))) * 255);
  const bFinal = Math.round(linearToSRGB(Math.max(0, Math.min(1, bMixed))) * 255);

  return `#${rFinal.toString(16).padStart(2, '0')}${gFinal.toString(16).padStart(2, '0')}${bFinal.toString(16).padStart(2, '0')}`;
}

// ── Legacy HSL mixing (for backwards compatibility where needed) ──

function blendHSLSubtractive(colors: { hsl: HSL; weight: number }[]): HSL {
  if (colors.length === 0) return { h: 0, s: 0, l: 85 };
  if (colors.length === 1) return { ...colors[0].hsl };

  // Convert to RGB and use RGB mixing
  const hexColors = colors.map(c => ({ hex: hslToHex(c.hsl), weight: c.weight }));
  const mixed = blendRGBSubtractive(hexColors);
  return hexToHSL(mixed);
}

// ── Tone → pigment color mapping ──

export interface ToneAxes {
  directness: number;
  warmth: number;
  humor: number;
  politeness: number;
  formality: number;
  certainty: number;
  complexity: number;
  intensity: number;
}

const MIXING_AXES: ToneAxisId[] = ['directness', 'warmth', 'humor', 'politeness', 'formality', 'intensity'];

/**
 * Map 8-axis tone values to a mixed watercolor pigment color.
 *
 * Each axis slider works as none→strong (0=no color, 1=full color).
 * Only the high-pole pigment is used per axis; the slider value is the weight.
 * waterAmount controls dilution: more water = lighter & more transparent.
 *
 * Strategy: Use ONLY the top 2 highest-valued tones, regardless of threshold.
 */
export function toneToMixedColor(
  tone: ToneAxes,
  waterAmount: number,
): string {
  // Collect ALL tone values with their axes (no threshold filtering)
  const toneEntries = MIXING_AXES.map(axis => ({
    axis,
    value: tone[axis],
  })).filter(t => t.value > 0.01); // Very low threshold just to exclude zeros

  if (toneEntries.length === 0) {
    // All sliders at zero → neutral paper color
    return '#f5f0e6';
  }

  // Sort by value (strongest first) and take ONLY top 2
  toneEntries.sort((a, b) => b.value - a.value);
  const topTones = toneEntries.slice(0, 2); // Always use only top 2 highest

  const contributions: { hex: string; weight: number }[] = [];

  for (const { axis, value } of topTones) {
    const highPigments = getPigmentsByAxisPole(axis, 'high');
    const avgHex = averagePigmentColor(highPigments);
    // Use actual value without amplification for accurate mixing
    contributions.push({ hex: avgHex, weight: value });
  }

  // Mix the top 2 pigments using RGB subtractive mixing
  let mixed = blendRGBSubtractive(contributions);

  // Water dilution: more water → lighter (add white/paper color)
  if (waterAmount > 0) {
    const paperColor = '#f5f0e6';
    const diluted = blendRGBSubtractive([
      { hex: mixed, weight: 1 - waterAmount * 0.5 },
      { hex: paperColor, weight: waterAmount * 0.5 }
    ]);
    mixed = diluted;
  }

  return mixed;
}

/**
 * Get the opacity/alpha for a given water amount.
 * More water → more transparent (diluted); less water → more opaque (concentrated).
 */
export function waterAmountToAlpha(waterAmount: number): number {
  return 0.08 + (1 - waterAmount) * 0.62;
}

/**
 * Convert a mixed hex color + waterAmount to an rgba string.
 */
export function mixedColorToRGBA(hex: string, waterAmount: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const a = waterAmountToAlpha(waterAmount);
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

function averagePigmentColor(pigments: Pigment[]): string {
  if (pigments.length === 0) return '#f5f0e6';
  if (pigments.length === 1) return pigments[0].hex;
  return blendRGBSubtractive(pigments.map(p => ({ hex: p.hex, weight: 1 })));
}

function averagePigmentHSL(pigments: Pigment[]): HSL {
  if (pigments.length === 0) return { h: 0, s: 0, l: 50 };
  const avgHex = averagePigmentColor(pigments);
  return hexToHSL(avgHex);
}

// ── Tone → gradient colors (for proportional display) ──

export interface GradientColor {
  hex: string;
  weight: number;
  axis: ToneAxisId;
}

/**
 * Extract top 2 tone colors with their weights for gradient display.
 * Returns the colors in order (strongest first) with normalized weights.
 */
export function toneToGradientColors(tone: ToneAxes): GradientColor[] {
  const toneEntries = MIXING_AXES.map(axis => ({
    axis,
    value: tone[axis],
  })).filter(t => t.value > 0.01);

  if (toneEntries.length === 0) {
    return [];
  }

  // Sort by value (strongest first) and take top 2
  toneEntries.sort((a, b) => b.value - a.value);
  const topTones = toneEntries.slice(0, 2);

  return topTones.map(({ axis, value }) => {
    const highPigments = getPigmentsByAxisPole(axis, 'high');
    const hex = averagePigmentColor(highPigments);
    return { hex, weight: value, axis };
  });
}

/**
 * Extract ALL active tone colors with their weights (not just top 2).
 * Returns all significantly active tones (> 15%) sorted by value.
 * For displaying full composition as paint drops in water.
 */
export function toneToAllGradientColors(tone: ToneAxes): GradientColor[] {
  const toneEntries = MIXING_AXES.map(axis => ({
    axis,
    value: tone[axis],
  })).filter(t => t.value > 0.15); // Only show tones above 15% threshold

  if (toneEntries.length === 0) {
    return [];
  }

  // Sort by value (strongest first)
  toneEntries.sort((a, b) => b.value - a.value);

  return toneEntries.map(({ axis, value }) => {
    const highPigments = getPigmentsByAxisPole(axis, 'high');
    const hex = averagePigmentColor(highPigments);
    return { hex, weight: value, axis };
  });
}

// ── Interactive mixing (for MixingArea) ──

export interface PigmentDrop {
  id: string;
  pigmentId: string;
  x: number;
  y: number;
  amount: number;   // 0–1
  color: string;     // hex
}

/**
 * Mix an array of pigment drops into a single color.
 * Returns the resulting hex color and derived tone values.
 */
export function mixPigmentDrops(
  drops: PigmentDrop[],
  waterAmount: number,
): { color: string; tone: ToneAxes } {
  if (drops.length === 0) {
    return {
      color: '#f5f0e6',
      tone: { directness: 0.5, warmth: 0.5, humor: 0.5, politeness: 0.5, formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.5 },
    };
  }

  const contributions = drops.map(drop => ({
    hex: drop.color,
    weight: drop.amount,
  }));

  let mixed = blendRGBSubtractive(contributions);

  // Apply water amount (dilution with paper color)
  if (waterAmount > 0) {
    const paperColor = '#f5f0e6';
    mixed = blendRGBSubtractive([
      { hex: mixed, weight: 1 - waterAmount * 0.4 },
      { hex: paperColor, weight: waterAmount * 0.4 }
    ]);
  }

  // Derive tone from the pigment composition
  const tone = deriveToneFromDrops(drops);

  return { color: mixed, tone };
}

/**
 * Derive tone axis values from which pigments were used in a mix.
 */
function deriveToneFromDrops(drops: PigmentDrop[]): ToneAxes {
  const axisAccum: Record<string, { low: number; high: number }> = {};
  for (const a of MIXING_AXES) axisAccum[a] = { low: 0, high: 0 };

  for (const drop of drops) {
    const pigment = PIGMENTS.find(p => p.id === drop.pigmentId);
    if (!pigment) continue;
    if (axisAccum[pigment.axis]) axisAccum[pigment.axis][pigment.pole] += drop.amount;
  }

  function axisValue(axis: string): number {
    const acc = axisAccum[axis];
    if (!acc) return 0.5;
    const total = acc.low + acc.high;
    if (total === 0) return 0.5;
    return acc.high / total;
  }

  return {
    directness: axisValue('directness'), warmth: axisValue('warmth'),
    humor: axisValue('humor'), politeness: axisValue('politeness'),
    formality: axisValue('formality'), certainty: axisValue('certainty'),
    complexity: axisValue('complexity'), intensity: axisValue('intensity'),
  };
}

/**
 * Reverse-map an RGBA color to approximate tone values.
 * Used by the eyedropper tool.
 */
export function colorToApproxTone(r: number, g: number, b: number): ToneAxes {
  // Find the closest pigments by color distance
  const inputHSL = hexToHSL(
    `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`,
  );

  const distances = PIGMENTS.map(p => {
    const pHSL = hexToHSL(p.hex);
    const hDiff = Math.min(Math.abs(pHSL.h - inputHSL.h), 360 - Math.abs(pHSL.h - inputHSL.h));
    const sDiff = Math.abs(pHSL.s - inputHSL.s);
    const lDiff = Math.abs(pHSL.l - inputHSL.l);
    return {
      pigment: p,
      dist: Math.sqrt(hDiff * hDiff + sDiff * sDiff + lDiff * lDiff),
    };
  });

  distances.sort((a, b) => a.dist - b.dist);

  // Use top 3 closest pigments to infer tone
  const top = distances.slice(0, 3);
  const totalInvDist = top.reduce((s, d) => s + 1 / (d.dist + 1), 0);

  const axisAccum: Record<string, { low: number; high: number }> = {};
  for (const a of MIXING_AXES) axisAccum[a] = { low: 0, high: 0 };

  for (const { pigment, dist } of top) {
    const weight = (1 / (dist + 1)) / totalInvDist;
    if (axisAccum[pigment.axis]) axisAccum[pigment.axis][pigment.pole] += weight;
  }

  function axisValue(axis: string): number {
    const acc = axisAccum[axis];
    if (!acc) return 0.5;
    const total = acc.low + acc.high;
    if (total === 0) return 0.5;
    return acc.high / total;
  }

  return {
    directness: axisValue('directness'), warmth: axisValue('warmth'),
    humor: axisValue('humor'), politeness: axisValue('politeness'),
    formality: axisValue('formality'), certainty: axisValue('certainty'),
    complexity: axisValue('complexity'), intensity: axisValue('intensity'),
  };
}
