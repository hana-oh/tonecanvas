/**
 * Paint Mixing Utilities — Realistic subtractive color mixing
 * Based on RYB (Red-Yellow-Blue) color model used in traditional painting.
 *
 * RGB is additive (light): R + G + B = White
 * RYB is subtractive (paint): R + Y + B = Brown/Black
 *
 * Algorithm based on Gossett & Chen's "Paint Inspired Color Mixing and Compositing"
 */

// RYB to RGB conversion cube corners (trilinear interpolation)
// Maps RYB cube corners to their RGB equivalents
const RYB_TO_RGB: [number, number, number][] = [
  [1, 1, 1],       // white (0,0,0 in RYB)
  [1, 0, 0],       // red (1,0,0 in RYB)
  [1, 1, 0],       // yellow (0,1,0 in RYB)
  [1, 0.5, 0],     // orange (1,1,0 in RYB) - red + yellow
  [0.163, 0.373, 0.6], // blue (0,0,1 in RYB)
  [0.5, 0, 0.5],   // purple (1,0,1 in RYB) - red + blue
  [0, 0.66, 0.2],  // green (0,1,1 in RYB) - yellow + blue
  [0.2, 0.094, 0], // dark brown/black (1,1,1 in RYB) - all mixed
];

/**
 * Attempt to convert RGB to RYB space (approximate inverse)
 */
function rgbToRyb(r: number, g: number, b: number): [number, number, number] {
  // Remove whiteness
  const w = Math.min(r, g, b);
  r -= w;
  g -= w;
  b -= w;

  const maxG = Math.max(r, g, b);

  // Get yellow from green + red
  let y = Math.min(r, g);
  r -= y;
  g -= y;

  // If blue-green, cut green and blue in half
  if (b > 0 && g > 0) {
    b /= 2;
    g /= 2;
  }

  // Redistribute green to yellow and blue
  y += g;
  b += g;

  // Normalize
  const maxY = Math.max(r, y, b);
  if (maxY > 0) {
    const n = maxG / maxY;
    r *= n;
    y *= n;
    b *= n;
  }

  // Add whiteness back
  r += w;
  y += w;
  b += w;

  return [
    Math.max(0, Math.min(1, r)),
    Math.max(0, Math.min(1, y)),
    Math.max(0, Math.min(1, b)),
  ];
}

/**
 * Convert RYB to RGB using trilinear interpolation
 */
function rybToRgb(r: number, y: number, b: number): [number, number, number] {
  // Clamp inputs
  r = Math.max(0, Math.min(1, r));
  y = Math.max(0, Math.min(1, y));
  b = Math.max(0, Math.min(1, b));

  // Trilinear interpolation through the RYB cube
  const interpolate = (values: number[], t: number) =>
    values[0] + (values[1] - values[0]) * t;

  const result: [number, number, number] = [0, 0, 0];

  for (let i = 0; i < 3; i++) {
    // Interpolate along each axis
    const c00 = interpolate([RYB_TO_RGB[0][i], RYB_TO_RGB[1][i]], r);
    const c01 = interpolate([RYB_TO_RGB[2][i], RYB_TO_RGB[3][i]], r);
    const c10 = interpolate([RYB_TO_RGB[4][i], RYB_TO_RGB[5][i]], r);
    const c11 = interpolate([RYB_TO_RGB[6][i], RYB_TO_RGB[7][i]], r);

    const c0 = interpolate([c00, c01], y);
    const c1 = interpolate([c10, c11], b);

    result[i] = interpolate([c0, c1], b);
  }

  return [
    Math.max(0, Math.min(1, result[0])),
    Math.max(0, Math.min(1, result[1])),
    Math.max(0, Math.min(1, result[2])),
  ];
}

/**
 * Mix two colors in RYB space (subtractive, like real paint)
 * @param color1 - First color as hex string
 * @param color2 - Second color as hex string
 * @param ratio - Mix ratio (0 = all color1, 1 = all color2)
 * @returns Mixed color as hex string
 */
export function mixPaintColors(color1: string, color2: string, ratio: number): string {
  // Parse hex to RGB (0-1 range)
  const rgb1 = hexToRgbNormalized(color1);
  const rgb2 = hexToRgbNormalized(color2);

  // Convert to RYB
  const ryb1 = rgbToRyb(...rgb1);
  const ryb2 = rgbToRyb(...rgb2);

  // Mix in RYB space (weighted average)
  const mixedRyb: [number, number, number] = [
    ryb1[0] * (1 - ratio) + ryb2[0] * ratio,
    ryb1[1] * (1 - ratio) + ryb2[1] * ratio,
    ryb1[2] * (1 - ratio) + ryb2[2] * ratio,
  ];

  // Convert back to RGB
  const mixedRgb = rybToRgb(...mixedRyb);

  // Convert to hex
  return rgbToHex(
    Math.round(mixedRgb[0] * 255),
    Math.round(mixedRgb[1] * 255),
    Math.round(mixedRgb[2] * 255)
  );
}

/**
 * Mix multiple paint colors with weights
 * @param colors - Array of {color: hex, weight: number}
 * @returns Mixed color as hex string
 */
export function mixMultiplePaints(colors: { color: string; weight: number }[]): string {
  if (colors.length === 0) return '#808080';
  if (colors.length === 1) return colors[0].color;

  // Normalize weights
  const totalWeight = colors.reduce((sum, c) => sum + c.weight, 0);
  if (totalWeight === 0) return colors[0].color;

  // Convert all to RYB and mix
  let mixedR = 0, mixedY = 0, mixedB = 0;

  for (const { color, weight } of colors) {
    const rgb = hexToRgbNormalized(color);
    const ryb = rgbToRyb(...rgb);
    const w = weight / totalWeight;
    mixedR += ryb[0] * w;
    mixedY += ryb[1] * w;
    mixedB += ryb[2] * w;
  }

  // Convert back to RGB
  const mixedRgb = rybToRgb(mixedR, mixedY, mixedB);

  return rgbToHex(
    Math.round(mixedRgb[0] * 255),
    Math.round(mixedRgb[1] * 255),
    Math.round(mixedRgb[2] * 255)
  );
}

/**
 * Watercolor-specific mixing (adds water dilution effect)
 * More water = lighter, more transparent
 */
export function mixWatercolor(
  color1: string,
  color2: string,
  ratio: number,
  waterAmount: number = 0.5
): string {
  // First mix the pigments
  const mixed = mixPaintColors(color1, color2, ratio);

  // Apply water dilution (blend toward paper white)
  const paperWhite = '#FAF9F7';
  const dilution = waterAmount * 0.3; // Water makes it lighter

  return mixPaintColors(mixed, paperWhite, dilution);
}

// ── Helper functions ──

function hexToRgbNormalized(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) / 255 || 0.5;
  const g = parseInt(hex.slice(3, 5), 16) / 255 || 0.5;
  const b = parseInt(hex.slice(5, 7), 16) / 255 || 0.5;
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

// ── Export simple lerp for non-paint uses ──

export function lerpHexColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgbNormalized(a);
  const [br, bg, bb] = hexToRgbNormalized(b);
  return rgbToHex(
    Math.round((ar + (br - ar) * t) * 255),
    Math.round((ag + (bg - ag) * t) * 255),
    Math.round((ab + (bb - ab) * t) * 255)
  );
}
