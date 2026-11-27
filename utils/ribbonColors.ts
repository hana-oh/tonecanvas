/**
 * Ribbon Color Encoding System
 *
 * 색상이 곧 정보: Color IS the information
 *
 * Hue       = Character base color + listener shift
 * Saturation = Tone intensity (높을수록 진함)
 * Opacity   = Consistency score (높을수록 불투명)
 */

import { Character, ContentBlock } from '../types';

/**
 * Convert hex color to HSL
 */
export function hexToHSL(hex: string): [number, number, number] {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!result) return [0, 0, 50];

  let r = parseInt(result[1], 16) / 255;
  let g = parseInt(result[2], 16) / 255;
  let b = parseInt(result[3], 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }

  return [h * 360, s * 100, l * 100];
}

/**
 * Map value from one range to another
 */
function mapRange(value: number, inMin: number, inMax: number, outMin: number, outMax: number): number {
  return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
}

/**
 * Get ribbon color for a dialogue block
 *
 * @param character - The speaker character
 * @param block - The dialogue block
 * @param listener - The listener character (if in dialogue)
 * @param consistencyScore - Tone consistency score (0-100)
 * @returns HSL color string
 */
export function getRibbonColor(
  character: Character,
  block: ContentBlock,
  listener: Character | null,
  consistencyScore: number
): string {
  // Get base hue from character color
  const [baseHue] = hexToHSL(character.color);

  // Hue shift based on listener (8% influence)
  let hueShift = 0;
  if (listener) {
    const [listenerHue] = hexToHSL(listener.color);
    hueShift = (listenerHue - baseHue) * 0.08;
  }

  // Tone intensity → Saturation
  // If block has intensity attribute, use it; otherwise estimate from text
  const intensity = block.attributes?.intensity || estimateIntensity(block.text);
  const saturation = mapRange(intensity, 0, 10, 35, 85);

  // Consistency → Opacity
  const opacity = mapRange(consistencyScore, 0, 100, 0.4, 1.0);

  // Calculate final hue
  const hue = (baseHue + hueShift + 360) % 360;

  return `hsla(${Math.round(hue)}, ${Math.round(saturation)}%, 50%, ${opacity.toFixed(2)})`;
}

/**
 * Estimate intensity from text features
 */
function estimateIntensity(text: string): number {
  let score = 5; // Default neutral

  // Exclamation marks
  const exclamations = (text.match(/!/g) || []).length;
  score += Math.min(exclamations * 2, 4);

  // Question marks (mild intensity)
  if (text.includes('?')) score += 1;

  // Ellipsis (lower intensity)
  if (text.includes('…') || text.includes('...')) score -= 2;

  // Length (longer = more intensity)
  if (text.length > 100) score += 1;
  if (text.length < 20) score -= 1;

  return Math.max(0, Math.min(10, score));
}

/**
 * Get gradient for ribbon texture (subtle sheen)
 */
export function getRibbonGradient(baseColor: string): string {
  return `linear-gradient(90deg,
    ${baseColor} 0%,
    rgba(255,255,255,0.12) 40%,
    ${baseColor} 50%,
    rgba(0,0,0,0.08) 100%
  )`;
}

/**
 * Generate SVG filter for ribbon shadow/depth
 */
export function getRibbonShadowFilter(): string {
  return `drop-shadow(0 1px 2px rgba(0,0,0,0.15))`;
}
