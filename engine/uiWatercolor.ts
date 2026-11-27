/**
 * Watercolor rendering for UI elements: buttons, dividers, etc.
 */

import { paintWatercolorStroke, hashRect, type Rect } from './watercolorEngine';
import { MINIMAL_BRUSH } from '../constants/narrativeBrushes';

/**
 * Render a button background as a watercolor wash.
 * @param intensity 0=idle, 0.5=hover, 1=active/click
 */
export function paintButtonWash(
  ctx: CanvasRenderingContext2D,
  rect: Rect,
  color: string,
  intensity: number,
): void {
  paintWatercolorStroke(ctx, rect, color, {
    waterAmount: 1 - intensity * 0.5,
    brushProfile: {
      ...MINIMAL_BRUSH,
      colorSaturation: 0.6 + intensity * 0.4,
    },
    seed: hashRect(rect),
  });
}

/**
 * Render a wavy horizontal divider line (water stain style).
 */
export function paintDivider(
  ctx: CanvasRenderingContext2D,
  y: number,
  x1: number,
  x2: number,
  color: string,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x1, y);
  for (let x = x1; x <= x2; x += 8) {
    ctx.lineTo(x, y + (Math.random() - 0.5) * 1.5);
  }

  // Base line
  ctx.strokeStyle = hexToRGBA(color, 0.15);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Wet edge (thinner, darker)
  ctx.strokeStyle = hexToRGBA(color, 0.25);
  ctx.lineWidth = 0.4;
  ctx.stroke();

  ctx.restore();
}

function hexToRGBA(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
