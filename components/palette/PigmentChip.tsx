/**
 * PigmentChip — Beautiful watercolor paint well on a ceramic palette.
 * Realistic wet paint puddle with soft gradients, blooming edges,
 * and subtle color variations.
 */

import React, { useRef, useEffect } from 'react';
import { withAlpha } from '../../engine/watercolorEngine';
import { seededRandom, hashString } from '../watercolor/lib/colorUtils';

const W = 52;
const H = 32;

export const PigmentChip: React.FC<{ hex: string; size?: number; seed?: string }> = ({
  hex,
  size: _size,
  seed = hex,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    const rng = seededRandom(hashString(seed));
    const r = 4;

    // ── Ceramic palette well (concave look) ──
    // Outer shadow for depth
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = 3;
    ctx.shadowOffsetY = 1;
    roundRect(ctx, 1, 1, W - 2, H - 2, r);
    ctx.fillStyle = '#faf8f5';
    ctx.fill();
    ctx.restore();

    // Inner gradient for concave effect (brighter)
    const wellGrad = ctx.createLinearGradient(0, 0, 0, H);
    wellGrad.addColorStop(0, '#f2efea');
    wellGrad.addColorStop(0.3, '#fdfcfa');
    wellGrad.addColorStop(0.7, '#ffffff');
    wellGrad.addColorStop(1, '#f8f5f0');
    ctx.fillStyle = wellGrad;
    roundRect(ctx, 1.5, 1.5, W - 3, H - 3, r - 0.5);
    ctx.fill();

    // Subtle rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 0.5;
    roundRect(ctx, 2, 1.5, W - 4, H - 4, r - 1);
    ctx.stroke();

    // ── Watercolor paint puddle ──
    ctx.save();
    roundRect(ctx, 2, 2, W - 4, H - 4, r - 1);
    ctx.clip();

    const cx = W * 0.38;
    const cy = H * 0.52;

    // Parse hex to RGB for color manipulation
    const rgb = hexToRgb(hex);
    const darkerHex = rgbToHex(
      Math.max(0, rgb[0] - 30),
      Math.max(0, rgb[1] - 30),
      Math.max(0, rgb[2] - 30)
    );
    const lighterHex = rgbToHex(
      Math.min(255, rgb[0] + 20),
      Math.min(255, rgb[1] + 20),
      Math.min(255, rgb[2] + 20)
    );

    // Outer bloom (very soft)
    const bloomGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, W * 0.5);
    bloomGrad.addColorStop(0, withAlpha(hex, 0.15));
    bloomGrad.addColorStop(0.5, withAlpha(hex, 0.06));
    bloomGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = bloomGrad;
    ctx.fillRect(0, 0, W, H);

    // Main paint body - organic shape
    const mainGrad = ctx.createRadialGradient(cx - 2, cy - 2, 0, cx, cy, W * 0.35);
    mainGrad.addColorStop(0, withAlpha(lighterHex, 0.5));
    mainGrad.addColorStop(0.4, withAlpha(hex, 0.6));
    mainGrad.addColorStop(0.8, withAlpha(hex, 0.45));
    mainGrad.addColorStop(1, withAlpha(darkerHex, 0.3));

    ctx.beginPath();
    // Organic blob shape
    ctx.moveTo(cx - W * 0.25, cy);
    ctx.bezierCurveTo(
      cx - W * 0.25, cy - H * 0.35,
      cx + W * 0.15, cy - H * 0.4 + rng() * 3,
      cx + W * 0.22 + rng() * 4, cy - rng() * 5
    );
    ctx.bezierCurveTo(
      cx + W * 0.28 + rng() * 3, cy + H * 0.3,
      cx + W * 0.1, cy + H * 0.38 + rng() * 2,
      cx - W * 0.1, cy + H * 0.35
    );
    ctx.bezierCurveTo(
      cx - W * 0.25, cy + H * 0.3,
      cx - W * 0.28, cy + H * 0.1,
      cx - W * 0.25, cy
    );
    ctx.fillStyle = mainGrad;
    ctx.fill();

    // Wet edge - darker rim
    ctx.strokeStyle = withAlpha(darkerHex, 0.4);
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Inner glow
    const innerGlow = ctx.createRadialGradient(cx - 3, cy - 3, 0, cx, cy, W * 0.2);
    innerGlow.addColorStop(0, withAlpha(lighterHex, 0.25));
    innerGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = innerGlow;
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, W * 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Small highlight dot
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(cx - W * 0.08, cy - H * 0.15, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }, [hex, seed]);

  return (
    <canvas
      ref={ref}
      style={{
        width: W,
        height: H,
        display: 'block',
        flexShrink: 0,
        borderRadius: 4,
      }}
    />
  );
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, w: number, h: number, r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
}
