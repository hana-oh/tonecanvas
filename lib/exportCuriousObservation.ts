/**
 * Export the "Curious Observation" tone-chip build-up sequence.
 *
 * Story: Start with the single most defining quality, then add one axis
 * at a time until the full "Curious Observation" tone is assembled.
 *
 * Each PNG = blob + ceramic dish + step label composited below.
 * Exports:
 *   steps/      – 6-step build-up  (blob + label)
 *   steps_clean/– same blobs, no label  (for flexible layout)
 *   label.png   – "Curious Observation" name pill
 *
 * All @ 2× DPR.
 */

import JSZip from 'jszip';
import { withAlpha } from '../engine/watercolorEngine';
import { seededRandom, hashString } from '../components/watercolor/lib/colorUtils';
import { toneToAllGradientColors } from '../engine/pigmentMixer';
import { toneToHex } from '../components/watercolor/lib/toneToColor';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';

// ─── Low-level helpers (self-contained) ──────────────────────────────────

function hexToRgb(hex: string): [number, number, number] {
  return [
    parseInt(hex.slice(1, 3), 16) || 128,
    parseInt(hex.slice(3, 5), 16) || 128,
    parseInt(hex.slice(5, 7), 16) || 128,
  ];
}
function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
}
function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
  });
}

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

// ─── Paint blob (idle / static) ──────────────────────────────────────────

function renderBlob(
  ctx: CanvasRenderingContext2D,
  tone: ToneValues, water: number,
  cw: number, ch: number, size: number,
) {
  const cx  = cw / 2;
  const cy  = cw / 2 - size * 0.05;
  const pR  = size * 0.85 * (0.8 + water * 0.15);
  const hex = toneToHex(tone, water);
  const rng = seededRandom(hashString(`blob-${hex}`));
  const rgb = hexToRgb(hex);
  const drk = rgbToHex(Math.max(0,rgb[0]-30), Math.max(0,rgb[1]-30), Math.max(0,rgb[2]-30));
  const lgt = rgbToHex(Math.min(255,rgb[0]+20), Math.min(255,rgb[1]+20), Math.min(255,rgb[2]+20));

  const pts: {x:number;y:number}[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i/48) * Math.PI * 2;
    const n = water > 0.5 ? 0.97 + rng()*0.06 : 0.92 + rng()*0.16;
    pts.push({ x: cx + Math.cos(a)*pR*0.85*n, y: cy + Math.sin(a)*pR*0.85*n });
  }

  const colors = toneToAllGradientColors(tone);
  const dil  = water > 0.5 ? 0.7 + (1-water)*0.6 : 1.0;
  const conc = water < 0.5 ? 1.0 + (0.5-water)*0.4 : 1.0;
  const bloomA = water > 0.5 ? 0.15 + (water-0.5)*0.2 : 0.15;

  // Bloom
  const bG = ctx.createRadialGradient(cx, cy, pR*0.2, cx, cy, pR*1.1);
  bG.addColorStop(0, withAlpha(hex, bloomA));
  bG.addColorStop(0.5, withAlpha(hex, bloomA*0.4));
  bG.addColorStop(1, 'transparent');
  ctx.fillStyle = bG;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.15); ctx.fill();

  // Body
  ctx.save();
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.clip();
  ctx.fillStyle = 'rgba(248,246,242,0.3)';
  ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);

  if (colors.length === 0) {
    const fG = ctx.createRadialGradient(cx-pR*0.15, cy-pR*0.15, 0, cx, cy, pR*0.9);
    fG.addColorStop(0, withAlpha(lgt, 0.6*dil*conc));
    fG.addColorStop(0.3, withAlpha(hex, 0.7*dil*conc));
    fG.addColorStop(0.7, withAlpha(hex, 0.6*dil*conc));
    fG.addColorStop(1, withAlpha(drk, 0.45*dil*conc));
    ctx.fillStyle = fG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
  } else if (colors.length === 1) {
    const c = colors[0], ca = 0.65*dil*conc;
    const dG = ctx.createRadialGradient(cx, cy, 0, cx, cy, pR*0.75);
    dG.addColorStop(0, withAlpha(c.hex, ca));
    dG.addColorStop(0.3, withAlpha(c.hex, ca*0.7));
    dG.addColorStop(0.6, withAlpha(c.hex, ca*0.35));
    dG.addColorStop(1, 'transparent');
    ctx.fillStyle = dG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
  } else {
    for (let i = colors.length-1; i >= 0; i--) {
      const c = colors[i];
      const ang = ((colors.length-1-i)/colors.length)*Math.PI*2 + rng()*0.2;
      const dx = cx + Math.cos(ang)*pR*(0.35-c.weight*0.2);
      const dy = cy + Math.sin(ang)*pR*(0.35-c.weight*0.2);
      const sr = pR*(0.5+c.weight*0.4);
      const ca = (0.25 + c.weight*c.weight*0.55)*dil*conc;
      const dG = ctx.createRadialGradient(dx, dy, 0, dx, dy, sr);
      dG.addColorStop(0, withAlpha(c.hex, ca));
      dG.addColorStop(0.3, withAlpha(c.hex, ca*0.75));
      dG.addColorStop(0.6, withAlpha(c.hex, ca*0.35));
      dG.addColorStop(1, 'transparent');
      ctx.fillStyle = dG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
    }
  }

  // Texture
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 80; i++) {
    const gx = cx-pR*0.5+rng()*pR, gy = cy-pR*0.5+rng()*pR;
    ctx.fillStyle = rng()>0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.arc(gx, gy, 0.3+rng()*0.8, 0, Math.PI*2); ctx.fill();
  }
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = drk;
    ctx.beginPath();
    ctx.arc(cx-pR*0.35+rng()*pR*0.7, cy-pR*0.35+rng()*pR*0.7, 0.8+rng()*1.5, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.restore();

  // Edge
  const es = water < 0.5 ? Math.min(0.38, 0.25+(0.5-water)*0.26) : 0.25;
  ctx.strokeStyle = withAlpha(drk, es); ctx.lineWidth = water < 0.5 ? Math.min(2.2,1.8+(0.5-water)*0.8) : 1.8;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.stroke();
  ctx.strokeStyle = withAlpha(drk, 0.08*Math.min(1,water*2)); ctx.lineWidth = 3.5;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.03); ctx.stroke();

  // Highlight
  const wet = Math.max(0, Math.min(1, water*1.5));
  if (wet > 0.1) {
    ctx.fillStyle = `rgba(255,255,255,${wet*0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx-pR*0.18, cy-pR*0.18, pR*0.15, pR*0.08, -Math.PI/5, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${wet*0.5})`;
    ctx.beginPath(); ctx.arc(cx-pR*0.2, cy-pR*0.2, pR*0.03, 0, Math.PI*2); ctx.fill();
  }
}

// ─── Step label: pill badge drawn below the blob area ────────────────────

function drawStepLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  cw: number,
  blobH: number,   // top of label area
  labelAreaH: number,
) {
  const FS = 11.5;
  ctx.font = `500 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  const tw = ctx.measureText(text).width;
  const pH = 20, pW = tw + 18;
  const px = (cw - pW) / 2;
  const py = blobH + (labelAreaH - pH) / 2;

  ctx.beginPath();
  ctx.roundRect(px, py, pW, pH, pH / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.fillStyle = '#5b5147';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, cw / 2, py + pH / 2);
}

// ─── "Added" indicator: small pill in top-right corner of blob area ───────
//     Shows what axis was just dropped in this step (e.g. "+ Warm")

function drawAddedBadge(
  ctx: CanvasRenderingContext2D,
  text: string,
  blobW: number,
  axisColor: string, // pigment color for dot
) {
  const FS = 10;
  ctx.font = `600 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  const tw = ctx.measureText(text).width;
  const pH = 18, pW = tw + 22; // extra for color dot
  const px = blobW - pW - 4;
  const py = 6;

  ctx.beginPath();
  ctx.roundRect(px, py, pW, pH, pH / 2);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.3)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // Pigment color dot
  const dotX = px + 9;
  const dotY = py + pH / 2;
  ctx.beginPath();
  ctx.arc(dotX, dotY, 4, 0, Math.PI * 2);
  ctx.fillStyle = axisColor;
  ctx.globalAlpha = 0.8;
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#334155';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + 17, py + pH / 2);
}

// ─── Composite canvas: blob + dish + step label + added badge ────────────

function makeStepCanvas(
  tone: ToneValues,
  water: number,
  size: number,
  stepLabel: string,   // cumulative label below  e.g. "Playful · Warm · Direct"
  addedText: string,   // top-right badge  e.g. "+ Warm"
  addedColor: string,  // pigment color for badge dot
  dpr: number,
): HTMLCanvasElement {
  const blobW  = size * 2.2;
  const blobH  = size * 2.45;
  const LBLH   = 30;
  const cw     = blobW;
  const ch     = blobH + LBLH;

  const canvas = document.createElement('canvas');
  canvas.width  = cw * dpr;
  canvas.height = ch * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cw, ch);

  renderDish(ctx, blobW, blobH);
  renderBlob(ctx, tone, water, blobW, blobH, size);

  // Top-right badge (what was added this step)
  if (addedText) drawAddedBadge(ctx, addedText, blobW, addedColor);

  // Bottom label (cumulative state)
  drawStepLabel(ctx, stepLabel, cw, blobH, LBLH);

  return canvas;
}

// "Clean" version – same blob+dish, no overlay text
function makeCleanCanvas(tone: ToneValues, water: number, size: number, dpr: number) {
  const blobW = size * 2.2, blobH = size * 2.45;
  const canvas = document.createElement('canvas');
  canvas.width  = blobW * dpr;
  canvas.height = blobH * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr); ctx.clearRect(0, 0, blobW, blobH);
  renderDish(ctx, blobW, blobH);
  renderBlob(ctx, tone, water, blobW, blobH, size);
  return canvas;
}

// Name-pill canvas
function makeNamePill(text: string, dpr: number) {
  const PAD_H = 12, PAD_V = 6, FS = 13;
  const tmp = document.createElement('canvas').getContext('2d')!;
  tmp.font = `600 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  const W = tmp.measureText(text).width + PAD_H * 2;
  const H = FS + PAD_V * 2 + 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const r = H / 2;
  ctx.beginPath(); ctx.roundRect(0, 0, W, H, r);
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
  ctx.strokeStyle = 'rgba(100,130,180,0.3)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(0.5, 0.5, W-1, H-1, r-0.5); ctx.stroke();

  ctx.font = `600 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  ctx.fillStyle = '#3b4f72'; ctx.textBaseline = 'middle';
  ctx.fillText(text, PAD_H, H/2);
  return canvas;
}

// ─── The "Curious Observation" build-up steps ────────────────────────────
//
//  Axis mapping (pigment colors):
//    humor      → #e07b39  (Burnt Orange)
//    warmth     → #c1292e  (Cadmium Red)
//    directness → #5aaa6e  (Sap Green)
//    intensity  → #d4b843  (Yellow Ochre)
//    certainty  → #8b5fc7  (Dioxazine Purple)
//    formality  → #4861c4  (Indigo)
//
//  "Curious Observation" final tone:
//    humor: 0.72  warmth: 0.65  directness: 0.55
//    intensity: 0.50  certainty: 0.42  formality: 0.35

const Z: ToneValues = {
  directness: 0, warmth: 0, humor: 0, politeness: 0,
  formality: 0, certainty: 0, complexity: 0, intensity: 0,
};

interface Step {
  filename: string;
  tone: ToneValues;
  water: number;
  /** cumulative label shown at the bottom */
  stepLabel: string;
  /** badge in top-right: what axis was just added */
  addedText: string;
  addedColor: string;
}

const STEPS: Step[] = [
  {
    filename: 'step_01_playful',
    tone: { ...Z, humor: 0.72 },
    water: 0.58,
    stepLabel: 'Playful',
    addedText: '+ Playful',
    addedColor: '#e07b39',
  },
  {
    filename: 'step_02_warm',
    tone: { ...Z, humor: 0.72, warmth: 0.65 },
    water: 0.54,
    stepLabel: 'Playful · Warm',
    addedText: '+ Warm',
    addedColor: '#c1292e',
  },
  {
    filename: 'step_03_direct',
    tone: { ...Z, humor: 0.72, warmth: 0.65, directness: 0.55 },
    water: 0.50,
    stepLabel: 'Playful · Warm · Direct',
    addedText: '+ Direct',
    addedColor: '#5aaa6e',
  },
  {
    filename: 'step_04_intense',
    tone: { ...Z, humor: 0.72, warmth: 0.65, directness: 0.55, intensity: 0.50 },
    water: 0.47,
    stepLabel: 'Playful · Warm · Direct · Intense',
    addedText: '+ Intense',
    addedColor: '#d4b843',
  },
  {
    filename: 'step_05_assertive',
    tone: { ...Z, humor: 0.72, warmth: 0.65, directness: 0.55, intensity: 0.50, certainty: 0.42 },
    water: 0.44,
    stepLabel: 'Playful · Warm · Direct · Intense · Assertive',
    addedText: '+ Assertive',
    addedColor: '#8b5fc7',
  },
  {
    filename: 'step_06_curious-observation',
    tone: { ...Z, humor: 0.72, warmth: 0.65, directness: 0.55, intensity: 0.50, certainty: 0.42, formality: 0.35 },
    water: 0.42,
    stepLabel: 'Curious Observation',
    addedText: '+ Formal',
    addedColor: '#4861c4',
  },
];

// ─── Main export ─────────────────────────────────────────────────────────

export async function exportCuriousObservation(
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const DPR = 2, SIZE = 100;
  const zip = new JSZip();

  const stepsFolder = zip.folder('steps')!;
  const cleanFolder = zip.folder('steps_clean')!;

  // steps × 2 versions + name pill
  const total = STEPS.length * 2 + 1;
  let done = 0;
  const tick = () => { done++; onProgress?.(done, total); };

  for (const s of STEPS) {
    // labeled version (badge + bottom label)
    const labeled = makeStepCanvas(s.tone, s.water, SIZE, s.stepLabel, s.addedText, s.addedColor, DPR);
    stepsFolder.file(`${s.filename}.png`, await canvasToBlob(labeled));
    tick();

    // clean version (no text overlays)
    const clean = makeCleanCanvas(s.tone, s.water, SIZE, DPR);
    cleanFolder.file(`${s.filename}.png`, await canvasToBlob(clean));
    tick();
  }

  // name pill
  zip.file('label_curious-observation.png', await canvasToBlob(makeNamePill('Curious Observation', DPR)));
  tick();

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url; a.download = 'curious_observation.zip';
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
