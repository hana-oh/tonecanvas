/**
 * Export the "directness 2→4" mixing sequence as 5 PNGs.
 *
 * Starting state  : warm=2, playful=1, direct=2, polite=2, formal=2, assertive=4
 * Change          : direct  2 → 4   (scale 0–4, normalised ÷ 4 = 0.0–1.0)
 *
 * 5 frames
 *   01_before.png          – idle blob before the change
 *   02_mix_drop.png        – green drop just landed, brush entering
 *   03_mix_stir.png        – brush actively stirring, drop spreading
 *   04_mix_blend.png       – colors 50 % blended, brush finishing
 *   05_after.png           – idle blob after the change
 *
 * All @ 2× DPR, transparent background on the canvas (dish fills it anyway).
 */

import { lerpHexColor } from '../components/palette/paintMixing';
import { withAlpha } from '../engine/watercolorEngine';
import { seededRandom, hashString } from '../components/watercolor/lib/colorUtils';
import { toneToAllGradientColors } from '../engine/pigmentMixer';
import { toneToHex } from '../components/watercolor/lib/toneToColor';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import JSZip from 'jszip';

// ─── Tone definitions (scale ÷ 4) ────────────────────────────────────────
//   warm=2, playful=1, direct=2→4, polite=2, formal=2, assertive=4

const BEFORE: ToneValues = {
  warmth:     2 / 4,   // 0.50  → Red
  humor:      1 / 4,   // 0.25  → Orange
  directness: 2 / 4,   // 0.50  → Green
  politeness: 2 / 4,   // 0.50  → Blue
  formality:  2 / 4,   // 0.50  → Indigo
  certainty:  4 / 4,   // 1.00  → Purple  (assertive)
  complexity: 0,
  intensity:  0,
};

const AFTER: ToneValues = {
  ...BEFORE,
  directness: 4 / 4,   // 1.00  → Green (was 0.50)
};

const WATER = 0.50;

// Directness high-pole pigment = Sap Green
const DROP_COLOR = '#5aaa6e';

// ─── Helpers ─────────────────────────────────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) || 128,
    parseInt(hex.slice(3, 5), 16) || 128,
    parseInt(hex.slice(5, 7), 16) || 128,
  ];
}
function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
}
function canvasToBlob(c: HTMLCanvasElement): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('toBlob')), 'image/png'));
}

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
function easeOutCubic(t: number) { return 1 - Math.pow(1 - t, 3); }

function drawSmoothBlob(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  cx: number, cy: number, scale: number,
) {
  if (pts.length < 3) return;
  const sc = pts.map(p => ({ x: cx + (p.x - cx) * scale, y: cy + (p.y - cy) * scale }));
  ctx.moveTo((sc[0].x + sc[1].x) / 2, (sc[0].y + sc[1].y) / 2);
  for (let i = 1; i <= sc.length; i++) {
    const cur = sc[i % sc.length];
    const nxt = sc[(i + 1) % sc.length];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) / 2, (cur.y + nxt.y) / 2);
  }
  ctx.closePath();
}

// ─── Ceramic dish ─────────────────────────────────────────────────────────

function renderDish(ctx: CanvasRenderingContext2D, cw: number, ch: number) {
  const r = 7, mx = 3, mt = 2, mb = 1;
  const ww = cw - mx * 2, wh = ch - mt - mb;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.12)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.roundRect(mx, mt, ww, wh, r);
  ctx.fillStyle = '#f5f3f0'; ctx.fill();
  ctx.restore();

  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, '#e8e5e0'); g.addColorStop(0.3, '#f8f6f3');
  g.addColorStop(0.7, '#faf9f7'); g.addColorStop(1, '#f0ede8');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(mx + 1, mt + 1, ww - 2, wh - 2, r - 0.5); ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(mx + 2, mt + 1.5, ww - 4, wh - 4, r - 1); ctx.stroke();
}

// ─── Paint body (idle OR lerped) ──────────────────────────────────────────

function renderBlobBody(
  ctx: CanvasRenderingContext2D,
  tone: ToneValues,
  puddleColor: string,   // hex, already computed / lerped
  water: number,
  cx: number, cy: number, pR: number,
  rng: () => number,
) {
  const rgb  = hexToRgb(puddleColor);
  const dark = rgbToHex(Math.max(0,rgb[0]-30), Math.max(0,rgb[1]-30), Math.max(0,rgb[2]-30));
  const lite = rgbToHex(Math.min(255,rgb[0]+20), Math.min(255,rgb[1]+20), Math.min(255,rgb[2]+20));

  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const n = water > 0.5 ? 0.97 + rng() * 0.06 : 0.92 + rng() * 0.16;
    pts.push({ x: cx + Math.cos(a) * pR * 0.85 * n, y: cy + Math.sin(a) * pR * 0.85 * n });
  }

  const colors = toneToAllGradientColors(tone);
  const dil  = water > 0.5 ? 0.7 + (1 - water) * 0.6 : 1.0;
  const conc = water < 0.5 ? 1.0 + (0.5 - water) * 0.4 : 1.0;
  const bloomA = water > 0.5 ? 0.15 + (water - 0.5) * 0.2 : 0.15;

  // Bloom
  const bG = ctx.createRadialGradient(cx, cy, pR * 0.2, cx, cy, pR * 1.1);
  bG.addColorStop(0,   withAlpha(puddleColor, bloomA));
  bG.addColorStop(0.5, withAlpha(puddleColor, bloomA * 0.4));
  bG.addColorStop(1,   'transparent');
  ctx.fillStyle = bG;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.15); ctx.fill();

  // Body
  ctx.save();
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.clip();
  ctx.fillStyle = 'rgba(248,246,242,0.3)';
  ctx.fillRect(cx - pR, cy - pR, pR * 2, pR * 2);

  if (colors.length === 0) {
    const fG = ctx.createRadialGradient(cx - pR * 0.15, cy - pR * 0.15, 0, cx, cy, pR * 0.9);
    fG.addColorStop(0, withAlpha(lite, 0.6 * dil * conc));
    fG.addColorStop(0.3, withAlpha(puddleColor, 0.7 * dil * conc));
    fG.addColorStop(0.7, withAlpha(puddleColor, 0.6 * dil * conc));
    fG.addColorStop(1,   withAlpha(dark, 0.45 * dil * conc));
    ctx.fillStyle = fG; ctx.fillRect(cx - pR, cy - pR, pR * 2, pR * 2);
  } else if (colors.length === 1) {
    const c = colors[0], ca = 0.65 * dil * conc;
    const dG = ctx.createRadialGradient(cx, cy, 0, cx, cy, pR * 0.75);
    dG.addColorStop(0,   withAlpha(c.hex, ca));
    dG.addColorStop(0.3, withAlpha(c.hex, ca * 0.7));
    dG.addColorStop(0.6, withAlpha(c.hex, ca * 0.35));
    dG.addColorStop(1,   'transparent');
    ctx.fillStyle = dG; ctx.fillRect(cx - pR, cy - pR, pR * 2, pR * 2);
  } else {
    for (let i = colors.length - 1; i >= 0; i--) {
      const c   = colors[i];
      const ang = ((colors.length - 1 - i) / colors.length) * Math.PI * 2 + rng() * 0.2;
      const dx  = cx + Math.cos(ang) * pR * (0.35 - c.weight * 0.2);
      const dy  = cy + Math.sin(ang) * pR * (0.35 - c.weight * 0.2);
      const sr  = pR * (0.5 + c.weight * 0.4);
      const ca  = (0.25 + c.weight * c.weight * 0.55) * dil * conc;
      const dG  = ctx.createRadialGradient(dx, dy, 0, dx, dy, sr);
      dG.addColorStop(0,   withAlpha(c.hex, ca));
      dG.addColorStop(0.3, withAlpha(c.hex, ca * 0.75));
      dG.addColorStop(0.6, withAlpha(c.hex, ca * 0.35));
      dG.addColorStop(1,   'transparent');
      ctx.fillStyle = dG; ctx.fillRect(cx - pR, cy - pR, pR * 2, pR * 2);
    }
  }

  // Fine texture
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 80; i++) {
    const gx = cx - pR * 0.5 + rng() * pR, gy = cy - pR * 0.5 + rng() * pR;
    ctx.fillStyle = rng() > 0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.arc(gx, gy, 0.3 + rng() * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(cx - pR * 0.35 + rng() * pR * 0.7, cy - pR * 0.35 + rng() * pR * 0.7,
      0.8 + rng() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Wet edge
  const es = water < 0.5 ? Math.min(0.38, 0.25 + (0.5 - water) * 0.26) : 0.25;
  ctx.strokeStyle = withAlpha(dark, es);
  ctx.lineWidth = water < 0.5 ? Math.min(2.2, 1.8 + (0.5 - water) * 0.8) : 1.8;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.stroke();
  ctx.strokeStyle = withAlpha(dark, 0.08 * Math.min(1, water * 2)); ctx.lineWidth = 3.5;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.03); ctx.stroke();

  // Highlight
  const wet = Math.max(0, Math.min(1, water * 1.5));
  if (wet > 0.1) {
    ctx.fillStyle = `rgba(255,255,255,${wet * 0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx - pR * 0.18, cy - pR * 0.18, pR * 0.15, pR * 0.08, -Math.PI / 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${wet * 0.5})`;
    ctx.beginPath(); ctx.arc(cx - pR * 0.2, cy - pR * 0.2, pR * 0.03, 0, Math.PI * 2); ctx.fill();
  }
}

// ─── Drop spot overlay ─────────────────────────────────────────────────

function renderDropSpot(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, pR: number,
  dropColor: string,
  /** 0→1: how far the drop has spread */
  spreadFraction: number,
  /** 0→1: how concentrated (opaque) the drop is */
  concentration: number,
) {
  const r  = pR * spreadFraction;
  const dG = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  dG.addColorStop(0,   withAlpha(dropColor, concentration));
  dG.addColorStop(0.3, withAlpha(dropColor, concentration * 0.7));
  dG.addColorStop(0.6, withAlpha(dropColor, concentration * 0.3));
  dG.addColorStop(1,   'transparent');
  ctx.fillStyle = dG;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
}

// ─── Brush (exact replica of BlendResultBlob drawBrush) ──────────────────

function renderBrush(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, angle: number,
  paintColor: string, hasPaint: boolean,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.rotate(angle);

  const tipLength = 38, tipWidth = 16;

  // Bristle shape
  ctx.beginPath();
  ctx.moveTo(0, -tipWidth / 2);
  ctx.quadraticCurveTo(tipLength * 0.7, -tipWidth / 2.3, tipLength, 0);
  ctx.quadraticCurveTo(tipLength * 0.7,  tipWidth / 2.3, 0,  tipWidth / 2);
  ctx.closePath();
  const bG = ctx.createLinearGradient(0, 0, tipLength, 0);
  bG.addColorStop(0, '#B89B6A'); bG.addColorStop(0.25, '#D4B896');
  bG.addColorStop(0.6, '#E8D4B8'); bG.addColorStop(1, '#F2E8DC');
  ctx.fillStyle = bG; ctx.fill();

  // Strands
  ctx.strokeStyle = 'rgba(120,95,60,0.2)'; ctx.lineWidth = 0.5;
  for (let i = 0; i < 12; i++) {
    const yOff = (i / 11 - 0.5) * tipWidth * 0.8;
    const wave = Math.sin(i * 0.8) * 0.3;
    ctx.beginPath();
    ctx.moveTo(2, yOff);
    ctx.quadraticCurveTo(tipLength * 0.5 + wave, yOff * 0.55, tipLength - 1, yOff * 0.15);
    ctx.stroke();
  }

  // Paint on tip
  if (hasPaint) {
    ctx.globalAlpha = alpha * 0.7;
    ctx.beginPath();
    ctx.moveTo(tipLength * 0.4, -tipWidth / 3);
    ctx.quadraticCurveTo(tipLength * 0.75, -tipWidth / 4.5, tipLength, 0);
    ctx.quadraticCurveTo(tipLength * 0.75,  tipWidth / 4.5, tipLength * 0.4, tipWidth / 3);
    ctx.closePath();
    ctx.fillStyle = paintColor; ctx.fill();
    ctx.globalAlpha = alpha;
  }

  // Ferrule
  ctx.fillStyle = '#A8A8A8';
  ctx.beginPath(); ctx.rect(-16, -tipWidth / 2 - 2, 18, tipWidth + 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(-14, -tipWidth / 2, 4, tipWidth);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, -tipWidth / 2 - 2, 3, tipWidth + 4);

  // Handle
  const hG = ctx.createLinearGradient(-16, 0, -50, 0);
  hG.addColorStop(0, '#5D4E37'); hG.addColorStop(0.4, '#8B7355'); hG.addColorStop(1, '#6B5B45');
  ctx.fillStyle = hG;
  ctx.beginPath(); ctx.roundRect(-50, -tipWidth / 2 + 2, 36, tipWidth - 4, 4); ctx.fill();

  ctx.restore();
}

// ─── Canvas factory ───────────────────────────────────────────────────────

function makeCanvas(size: number, dpr: number) {
  const cw = size * 2.2, ch = size * 2.45;
  const canvas = document.createElement('canvas');
  canvas.width = cw * dpr; canvas.height = ch * dpr;
  return canvas;
}

// ─── Five frames ─────────────────────────────────────────────────────────

function renderFrame(
  type: 'before' | 'mix1' | 'mix2' | 'mix3' | 'after',
  size: number,
  dpr: number,
): HTMLCanvasElement {
  const canvas = makeCanvas(size, dpr);
  const cw = size * 2.2, ch = size * 2.45;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cw, ch);

  // Geometry (mirrors BlendResultBlob exactly)
  const cx   = cw / 2;
  const cy   = cw / 2 - size * 0.05;
  const pR   = size * 0.85 * (0.8 + WATER * 0.15);

  // From BlendResultBlob:
  const brushStartX = cw + 15;
  const brushStartY = -15;
  const brushMixX   = cx;
  const brushMixY   = cy;

  const oldColor = toneToHex(BEFORE, WATER);
  const newColor = toneToHex(AFTER,  WATER);

  const rng = seededRandom(hashString(`blob-${oldColor}`));

  if (type === 'before') {
    renderBlobBody(ctx, BEFORE, oldColor, WATER, cx, cy, pR, rng);
    return canvas;
  }

  if (type === 'after') {
    // re-seed for after color
    const rngAfter = seededRandom(hashString(`blob-${newColor}`));
    renderBlobBody(ctx, AFTER, newColor, WATER, cx, cy, pR, rngAfter);
    return canvas;
  }

  // ── mix1: drop has just landed, brush beginning to enter ────────────
  if (type === 'mix1') {
    // puddle = old color
    renderBlobBody(ctx, BEFORE, oldColor, WATER, cx, cy, pR, rng);
    // concentrated green drop at center
    renderDropSpot(ctx, cx, cy, pR, DROP_COLOR, 0.22, 0.62);
    // brush 80 % into brushEnter travel
    const p = easeOutCubic(0.8);
    const bx = brushStartX + (brushMixX - brushStartX) * p;
    const by = brushStartY + (brushMixY - brushStartY) * p;
    const ba = -Math.PI / 4 + (Math.PI / 6) * easeOutCubic(0.8);
    renderBrush(ctx, bx, by, ba, DROP_COLOR, true);
    return canvas;
  }

  // ── mix2: brush actively stirring, p ≈ 0.40 ────────────────────────
  if (type === 'mix2') {
    // puddle still old (transitions only after p 0.7)
    renderBlobBody(ctx, BEFORE, oldColor, WATER, cx, cy, pR, rng);
    // drop spreading medium
    renderDropSpot(ctx, cx, cy, pR, DROP_COLOR, 0.58, 0.38);
    // circular brush position
    const p   = 0.40;
    const t   = p * Math.PI * 2;
    const bx  = cx + Math.sin(t) * pR * 0.25;
    const by  = cy + Math.sin(t * 2) * pR * 0.2;
    const ba  = -Math.PI / 8 + Math.sin(t * 1.5) * 0.12;
    const col = lerpHexColor(DROP_COLOR, oldColor, 0.3);
    renderBrush(ctx, bx, by, ba, col, true);
    return canvas;
  }

  // ── mix3: almost done, puddle 50 % transitioned, p ≈ 0.85 ─────────
  if (type === 'mix3') {
    // puddle lerping toward new color
    const toTarget = easeInOutCubic((0.85 - 0.7) / 0.3);
    const midColor = lerpHexColor(oldColor, newColor, toTarget);
    renderBlobBody(ctx, AFTER, midColor, WATER, cx, cy, pR, rng);
    // drop nearly gone (large spread, very faint)
    renderDropSpot(ctx, cx, cy, pR, DROP_COLOR, 0.88, 0.12);
    // brush completing circle, p=0.85
    const p   = 0.85;
    const t   = p * Math.PI * 2;
    const bx  = cx + Math.sin(t) * pR * 0.25;
    const by  = cy + Math.sin(t * 2) * pR * 0.2;
    const ba  = -Math.PI / 8 + Math.sin(t * 1.5) * 0.12;
    renderBrush(ctx, bx, by, ba, newColor, true, 0.75);
    return canvas;
  }

  return canvas;
}

// ─── Main export ─────────────────────────────────────────────────────────

export async function exportMixingSequence(): Promise<void> {
  const DPR = 2, SIZE = 100;

  const frames: { file: string; type: 'before' | 'mix1' | 'mix2' | 'mix3' | 'after' }[] = [
    { file: '01_before.png',    type: 'before' },
    { file: '02_mix_drop.png',  type: 'mix1'   },
    { file: '03_mix_stir.png',  type: 'mix2'   },
    { file: '04_mix_blend.png', type: 'mix3'   },
    { file: '05_after.png',     type: 'after'  },
  ];

  const zip = new JSZip();
  for (const f of frames) {
    const canvas = renderFrame(f.type, SIZE, DPR);
    zip.file(f.file, await canvasToBlob(canvas));
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a   = document.createElement('a');
  a.href = url; a.download = 'direct_mix_sequence.zip';
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
