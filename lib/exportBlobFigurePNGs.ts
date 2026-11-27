/**
 * Export figure assets for paper:
 *   blobs/   – paint blobs, 7-step accumulation sequences × 3 themes
 *   dishes/  – empty ceramic wells (3 sizes)
 *   labels/  – tone name pill badges
 *   buckets/ – water bucket at 30 / 50 / 70 % fill
 *
 * All assets @ 2× DPR → crisp on HiDPI / presentation slides.
 * One ZIP download.
 */

import JSZip from 'jszip';
import { withAlpha } from '../engine/watercolorEngine';
import { seededRandom, hashString } from '../components/watercolor/lib/colorUtils';
import { toneToAllGradientColors } from '../engine/pigmentMixer';
import { toneToHex } from '../components/watercolor/lib/toneToColor';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';

// ─── Tiny utilities ────────────────────────────────────────────────────────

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

// ─── Smooth blob path helper ───────────────────────────────────────────────

function drawSmoothBlob(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  cx: number, cy: number, scale: number,
) {
  if (points.length < 3) return;
  const sc = points.map(p => ({ x: cx + (p.x - cx) * scale, y: cy + (p.y - cy) * scale }));
  ctx.moveTo((sc[0].x + sc[1].x) / 2, (sc[0].y + sc[1].y) / 2);
  for (let i = 1; i <= sc.length; i++) {
    const cur = sc[i % sc.length];
    const nxt = sc[(i + 1) % sc.length];
    ctx.quadraticCurveTo(cur.x, cur.y, (cur.x + nxt.x) / 2, (cur.y + nxt.y) / 2);
  }
  ctx.closePath();
}

// ─── Ceramic dish renderer ─────────────────────────────────────────────────

function renderDish(ctx: CanvasRenderingContext2D, cw: number, ch: number) {
  const r = 7, mx = 3, mt = 2, mb = 1;
  const ww = cw - mx * 2, wh = ch - mt - mb;

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.12)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.beginPath(); ctx.roundRect(mx, mt, ww, wh, r);
  ctx.fillStyle = '#f5f3f0'; ctx.fill();
  ctx.restore();

  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0,   '#e8e5e0');
  g.addColorStop(0.3, '#f8f6f3');
  g.addColorStop(0.7, '#faf9f7');
  g.addColorStop(1,   '#f0ede8');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.roundRect(mx + 1, mt + 1, ww - 2, wh - 2, r - 0.5); ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(mx + 2, mt + 1.5, ww - 4, wh - 4, r - 1); ctx.stroke();
}

// ─── Paint blob renderer (idle / static) ─────────────────────────────────

function renderBlob(
  ctx: CanvasRenderingContext2D,
  tone: ToneValues, waterAmount: number,
  cw: number, ch: number, size: number,
) {
  const cx   = cw / 2;
  const cy   = cw / 2 - size * 0.05;
  const pR   = size * 0.85 * (0.8 + waterAmount * 0.15);

  const hex   = toneToHex(tone, waterAmount);
  const rng   = seededRandom(hashString(`blob-${hex}`));
  const rgb   = hexToRgb(hex);
  const dark  = rgbToHex(Math.max(0, rgb[0]-30), Math.max(0, rgb[1]-30), Math.max(0, rgb[2]-30));
  const light = rgbToHex(Math.min(255,rgb[0]+20), Math.min(255,rgb[1]+20), Math.min(255,rgb[2]+20));

  // blob outline points
  const pts: {x:number;y:number}[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const n = waterAmount > 0.5 ? 0.97 + rng() * 0.06 : 0.92 + rng() * 0.16;
    pts.push({ x: cx + Math.cos(a) * pR * 0.85 * n, y: cy + Math.sin(a) * pR * 0.85 * n });
  }

  const colors   = toneToAllGradientColors(tone);
  const dil      = waterAmount > 0.5 ? 0.7 + (1 - waterAmount) * 0.6 : 1.0;
  const conc     = waterAmount < 0.5 ? 1.0 + (0.5 - waterAmount) * 0.4 : 1.0;
  const bloomA   = waterAmount > 0.5 ? 0.15 + (waterAmount - 0.5) * 0.2 : 0.15;

  // 1. Bloom
  const bG = ctx.createRadialGradient(cx, cy, pR*0.2, cx, cy, pR*1.1);
  bG.addColorStop(0,   withAlpha(hex, bloomA));
  bG.addColorStop(0.5, withAlpha(hex, bloomA*0.4));
  bG.addColorStop(1,   'transparent');
  ctx.fillStyle = bG;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.15); ctx.fill();

  // 2. Paint body
  ctx.save();
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.clip();
  ctx.fillStyle = 'rgba(248,246,242,0.3)';
  ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);

  if (colors.length === 0) {
    const fG = ctx.createRadialGradient(cx-pR*0.15, cy-pR*0.15, 0, cx, cy, pR*0.9);
    fG.addColorStop(0,   withAlpha(light, 0.6*dil*conc));
    fG.addColorStop(0.3, withAlpha(hex,   0.7*dil*conc));
    fG.addColorStop(0.7, withAlpha(hex,   0.6*dil*conc));
    fG.addColorStop(1,   withAlpha(dark,  0.45*dil*conc));
    ctx.fillStyle = fG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
  } else if (colors.length === 1) {
    const c   = colors[0];
    const dG  = ctx.createRadialGradient(cx, cy, 0, cx, cy, pR*0.75);
    const ca  = 0.65 * dil * conc;
    dG.addColorStop(0,   withAlpha(c.hex, ca));
    dG.addColorStop(0.3, withAlpha(c.hex, ca*0.7));
    dG.addColorStop(0.6, withAlpha(c.hex, ca*0.35));
    dG.addColorStop(1,   'transparent');
    ctx.fillStyle = dG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
  } else {
    for (let i = colors.length - 1; i >= 0; i--) {
      const c   = colors[i];
      const pos = colors.length - 1 - i;
      const ang = (pos / colors.length) * Math.PI * 2 + rng() * 0.2;
      const dx  = cx + Math.cos(ang) * pR * (0.35 - c.weight * 0.2);
      const dy  = cy + Math.sin(ang) * pR * (0.35 - c.weight * 0.2);
      const sr  = pR * (0.5 + c.weight * 0.4);
      const dG  = ctx.createRadialGradient(dx, dy, 0, dx, dy, sr);
      const ca  = (0.25 + c.weight * c.weight * 0.55) * dil * conc;
      dG.addColorStop(0,   withAlpha(c.hex, ca));
      dG.addColorStop(0.3, withAlpha(c.hex, ca*0.75));
      dG.addColorStop(0.6, withAlpha(c.hex, ca*0.35));
      dG.addColorStop(1,   'transparent');
      ctx.fillStyle = dG; ctx.fillRect(cx-pR, cy-pR, pR*2, pR*2);
    }
  }

  // Texture
  ctx.globalAlpha = 0.03;
  for (let i = 0; i < 80; i++) {
    const gx = cx - pR*0.5 + rng()*pR, gy = cy - pR*0.5 + rng()*pR;
    ctx.fillStyle = rng() > 0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.arc(gx, gy, 0.3 + rng()*0.8, 0, Math.PI*2); ctx.fill();
  }
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.arc(cx - pR*0.35 + rng()*pR*0.7, cy - pR*0.35 + rng()*pR*0.7, 0.8 + rng()*1.5, 0, Math.PI*2);
    ctx.fill();
  }
  ctx.restore();

  // Edge
  const es = waterAmount < 0.5 ? Math.min(0.38, 0.25 + (0.5-waterAmount)*0.26) : 0.25;
  const ew = waterAmount < 0.5 ? Math.min(2.2, 1.8 + (0.5-waterAmount)*0.8) : 1.8;
  ctx.strokeStyle = withAlpha(dark, es); ctx.lineWidth = ew;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.0); ctx.stroke();
  ctx.strokeStyle = withAlpha(dark, 0.08 * Math.min(1, waterAmount*2)); ctx.lineWidth = 3.5;
  ctx.beginPath(); drawSmoothBlob(ctx, pts, cx, cy, 1.03); ctx.stroke();

  // Highlight
  const wet = Math.max(0, Math.min(1, waterAmount * 1.5));
  if (wet > 0.1) {
    ctx.fillStyle = `rgba(255,255,255,${wet*0.3})`;
    ctx.beginPath();
    ctx.ellipse(cx - pR*0.18, cy - pR*0.18, pR*0.15, pR*0.08, -Math.PI/5, 0, Math.PI*2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,255,255,${wet*0.5})`;
    ctx.beginPath(); ctx.arc(cx - pR*0.2, cy - pR*0.2, pR*0.03, 0, Math.PI*2); ctx.fill();
  }
}

// ─── Canvas factories ─────────────────────────────────────────────────────

function makeBlobCanvas(tone: ToneValues, waterAmount: number, size: number, dpr: number) {
  const cw = size * 2.2, ch = size * 2.45;
  const canvas = document.createElement('canvas');
  canvas.width = cw * dpr; canvas.height = ch * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cw, ch);
  renderDish(ctx, cw, ch);
  renderBlob(ctx, tone, waterAmount, cw, ch, size);
  return canvas;
}

function makeDishCanvas(size: number, dpr: number) {
  const cw = size * 2.2, ch = size * 2.45;
  const canvas = document.createElement('canvas');
  canvas.width = cw * dpr; canvas.height = ch * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr); ctx.clearRect(0, 0, cw, ch);
  renderDish(ctx, cw, ch);
  return canvas;
}

function makeLabelCanvas(text: string, dpr: number) {
  const PAD_H = 10, PAD_V = 5, FS = 13;
  const tmp = document.createElement('canvas').getContext('2d')!;
  tmp.font = `500 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  const W = tmp.measureText(text).width + PAD_H * 2;
  const H = FS + PAD_V * 2 + 2;

  const canvas = document.createElement('canvas');
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const r = H / 2;
  ctx.beginPath(); ctx.roundRect(0, 0, W, H, r);
  ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fill();
  ctx.strokeStyle = 'rgba(148,163,184,0.35)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(0.5, 0.5, W-1, H-1, r-0.5); ctx.stroke();

  ctx.font = `500 ${FS}px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
  ctx.fillStyle = '#5b5147'; ctx.textBaseline = 'middle';
  ctx.fillText(text, PAD_H, H/2);
  return canvas;
}

// ─── Water bucket via SVG → canvas ────────────────────────────────────────

function makeWaterBucketCanvas(waterAmount: number, dpr: number): Promise<HTMLCanvasElement> {
  const BW = 50, BH = 70;
  const wColor = `rgba(100,180,220,${(0.4 + waterAmount * 0.4).toFixed(2)})`;
  const wHigh  = `rgba(150,210,240,${(0.3 + waterAmount * 0.3).toFixed(2)})`;
  const wy     = 18 + (1 - waterAmount) * 46;
  const wh     = waterAmount * 46 + 4;
  const pct    = Math.round(waterAmount * 100);
  const uid    = `wc${pct}`;

  const ripples = waterAmount > 0.1 ? `
    <ellipse cx="20" cy="${(22 + (1-waterAmount)*46).toFixed(1)}" rx="8" ry="1.5" fill="rgba(255,255,255,0.15)"/>
    <ellipse cx="30" cy="${(26 + (1-waterAmount)*46).toFixed(1)}" rx="6" ry="1" fill="rgba(255,255,255,0.10)"/>
  ` : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${BW}" height="${BH}" viewBox="0 0 50 70" fill="none">
    <path d="M 12 12 C 12 4, 38 4, 38 12" stroke="#9ca3af" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M 6 18 L 10 62 C 10 66, 40 66, 40 62 L 44 18 Z" fill="#e8e4dc" stroke="#c4beb4" stroke-width="1.5"/>
    <ellipse cx="25" cy="18" rx="19" ry="5" fill="#dcd6cc" stroke="#c4beb4" stroke-width="1.5"/>
    <defs>
      <clipPath id="${uid}">
        <path d="M 7 18 L 10.5 61 C 10.5 64, 39.5 64, 39.5 61 L 43 18 Z"/>
      </clipPath>
    </defs>
    <g clip-path="url(#${uid})">
      <rect x="6" y="${wy.toFixed(1)}" width="38" height="${wh.toFixed(1)}" fill="${wColor}"/>
      <ellipse cx="25" cy="${wy.toFixed(1)}" rx="16" ry="3" fill="${wHigh}"/>
      ${ripples}
    </g>
    <ellipse cx="25" cy="17" rx="15" ry="2.5" fill="rgba(255,255,255,0.25)"/>
    <path d="M 10 22 L 12 58" stroke="rgba(255,255,255,0.2)" stroke-width="3" stroke-linecap="round"/>
  </svg>`;

  return new Promise(resolve => {
    // Render label below bucket — we'll do that on canvas after SVG is loaded
    const LABEL_H = 18;
    const CW = BW, CH = BH + LABEL_H;

    const canvas = document.createElement('canvas');
    canvas.width = CW * dpr; canvas.height = CH * dpr;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, CW, CH);

    const img = new Image();
    img.onload = () => {
      ctx.drawImage(img, 0, 0, BW, BH);

      // percentage label below
      ctx.font = `600 10px -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#64748b';
      ctx.fillText(`${pct}%`, CW / 2, BH + LABEL_H / 2);

      resolve(canvas);
    };
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}

// ─── Tone variant definitions ─────────────────────────────────────────────

const Z: ToneValues = {
  directness: 0, warmth: 0, humor: 0, politeness: 0,
  formality: 0, certainty: 0, complexity: 0, intensity: 0,
};

interface BlobVariant {
  filename: string;
  tone: ToneValues;
  waterAmount: number;
  label: string;
}

// Each theme has 7 steps — one axis added per step
const BLOB_VARIANTS: BlobVariant[] = [

  // ══════════════════════════════════════════
  // 🟥  WARM  — builds up from warmth outward
  // ══════════════════════════════════════════
  {
    filename: 'warm_01',
    tone: { ...Z, warmth: 0.85 },
    waterAmount: 0.50,
    label: 'Warm',
  },
  {
    filename: 'warm_02',
    tone: { ...Z, warmth: 0.85, humor: 0.72 },
    waterAmount: 0.48,
    label: 'Warm · Playful',
  },
  {
    filename: 'warm_03',
    tone: { ...Z, warmth: 0.85, humor: 0.72, directness: 0.62 },
    waterAmount: 0.46,
    label: 'Warm · Playful · Direct',
  },
  {
    filename: 'warm_04',
    tone: { ...Z, warmth: 0.85, humor: 0.72, directness: 0.62, certainty: 0.58 },
    waterAmount: 0.44,
    label: 'Warm · Playful · Direct · Assertive',
  },
  {
    filename: 'warm_05',
    tone: { ...Z, warmth: 0.85, humor: 0.72, directness: 0.62, certainty: 0.58, politeness: 0.50 },
    waterAmount: 0.42,
    label: 'Warm · Playful · Direct · Assertive · Polite',
  },
  {
    filename: 'warm_06',
    tone: { ...Z, warmth: 0.85, humor: 0.72, directness: 0.62, certainty: 0.58, politeness: 0.50, intensity: 0.68 },
    waterAmount: 0.38,
    label: 'Warm · Playful · Direct · Assertive · Polite · Intense',
  },
  {
    filename: 'warm_07',
    tone: { ...Z, warmth: 0.85, humor: 0.72, directness: 0.62, certainty: 0.58, politeness: 0.50, intensity: 0.68, formality: 0.42 },
    waterAmount: 0.35,
    label: 'Warm · Playful · Direct · Assertive · Polite · Intense · Formal',
  },

  // ══════════════════════════════════════════
  // 🟦  FORMAL — builds up from formality
  // ══════════════════════════════════════════
  {
    filename: 'formal_01',
    tone: { ...Z, formality: 0.85 },
    waterAmount: 0.55,
    label: 'Formal',
  },
  {
    filename: 'formal_02',
    tone: { ...Z, formality: 0.85, politeness: 0.75 },
    waterAmount: 0.53,
    label: 'Formal · Polite',
  },
  {
    filename: 'formal_03',
    tone: { ...Z, formality: 0.85, politeness: 0.75, certainty: 0.65 },
    waterAmount: 0.50,
    label: 'Formal · Polite · Assertive',
  },
  {
    filename: 'formal_04',
    tone: { ...Z, formality: 0.85, politeness: 0.75, certainty: 0.65, directness: 0.58 },
    waterAmount: 0.48,
    label: 'Formal · Polite · Assertive · Direct',
  },
  {
    filename: 'formal_05',
    tone: { ...Z, formality: 0.85, politeness: 0.75, certainty: 0.65, directness: 0.58, warmth: 0.48 },
    waterAmount: 0.46,
    label: 'Formal · Polite · Assertive · Direct · Warm',
  },
  {
    filename: 'formal_06',
    tone: { ...Z, formality: 0.85, politeness: 0.75, certainty: 0.65, directness: 0.58, warmth: 0.48, humor: 0.40 },
    waterAmount: 0.44,
    label: 'Formal · Polite · Assertive · Direct · Warm · Playful',
  },
  {
    filename: 'formal_07',
    tone: { ...Z, formality: 0.85, politeness: 0.75, certainty: 0.65, directness: 0.58, warmth: 0.48, humor: 0.40, intensity: 0.55 },
    waterAmount: 0.40,
    label: 'Formal · Polite · Assertive · Direct · Warm · Playful · Intense',
  },

  // ══════════════════════════════════════════
  // 🟢  DIRECT — builds up from directness
  // ══════════════════════════════════════════
  {
    filename: 'direct_01',
    tone: { ...Z, directness: 0.85 },
    waterAmount: 0.50,
    label: 'Direct',
  },
  {
    filename: 'direct_02',
    tone: { ...Z, directness: 0.85, certainty: 0.75 },
    waterAmount: 0.47,
    label: 'Direct · Assertive',
  },
  {
    filename: 'direct_03',
    tone: { ...Z, directness: 0.85, certainty: 0.75, intensity: 0.65 },
    waterAmount: 0.43,
    label: 'Direct · Assertive · Intense',
  },
  {
    filename: 'direct_04',
    tone: { ...Z, directness: 0.85, certainty: 0.75, intensity: 0.65, warmth: 0.55 },
    waterAmount: 0.42,
    label: 'Direct · Assertive · Intense · Warm',
  },
  {
    filename: 'direct_05',
    tone: { ...Z, directness: 0.85, certainty: 0.75, intensity: 0.65, warmth: 0.55, humor: 0.50 },
    waterAmount: 0.40,
    label: 'Direct · Assertive · Intense · Warm · Playful',
  },
  {
    filename: 'direct_06',
    tone: { ...Z, directness: 0.85, certainty: 0.75, intensity: 0.65, warmth: 0.55, humor: 0.50, politeness: 0.45 },
    waterAmount: 0.38,
    label: 'Direct · Assertive · Intense · Warm · Playful · Polite',
  },
  {
    filename: 'direct_07',
    tone: { ...Z, directness: 0.85, certainty: 0.75, intensity: 0.65, warmth: 0.55, humor: 0.50, politeness: 0.45, formality: 0.38 },
    waterAmount: 0.36,
    label: 'Direct · Assertive · Intense · Warm · Playful · Polite · Formal',
  },

  // ══════════════════════════════════════════════
  // bonus: single-axis clean swatches for legend
  // ══════════════════════════════════════════════
  { filename: 'single_warm',      tone: { ...Z, warmth: 0.85 },     waterAmount: 0.50, label: 'Warm' },
  { filename: 'single_playful',   tone: { ...Z, humor: 0.88 },      waterAmount: 0.50, label: 'Playful' },
  { filename: 'single_direct',    tone: { ...Z, directness: 0.85 }, waterAmount: 0.48, label: 'Direct' },
  { filename: 'single_polite',    tone: { ...Z, politeness: 0.85 }, waterAmount: 0.55, label: 'Polite' },
  { filename: 'single_formal',    tone: { ...Z, formality: 0.85 },  waterAmount: 0.55, label: 'Formal' },
  { filename: 'single_assertive', tone: { ...Z, certainty: 0.85 },  waterAmount: 0.45, label: 'Assertive' },
  { filename: 'single_intense',   tone: { ...Z, intensity: 0.85 },  waterAmount: 0.35, label: 'Intense' },
];

const LABEL_TEXTS = [
  'Warm',
  'Playful',
  'Direct',
  'Polite',
  'Formal',
  'Assertive',
  'Intense',
  'Warm & Playful',
  'Formal & Polite',
  'Direct & Assertive',
  'Add Tone Name',
];

// ─── Main export ─────────────────────────────────────────────────────────

export async function exportBlobFigurePNGs(
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const DPR = 2, SIZE = 100;
  const zip = new JSZip();

  const blobFolder   = zip.folder('blobs')!;
  const dishFolder   = zip.folder('dishes')!;
  const labelFolder  = zip.folder('labels')!;
  const bucketFolder = zip.folder('buckets')!;

  const BUCKET_LEVELS = [0.30, 0.50, 0.70];
  const DISH_SIZES: [string, number][] = [['sm', 70], ['md', 100], ['lg', 140]];

  const total = BLOB_VARIANTS.length + DISH_SIZES.length + LABEL_TEXTS.length + BUCKET_LEVELS.length;
  let done = 0;
  const tick = () => { done++; onProgress?.(done, total); };

  // 1. Blobs
  for (const v of BLOB_VARIANTS) {
    const canvas = makeBlobCanvas(v.tone, v.waterAmount, SIZE, DPR);
    blobFolder.file(`${v.filename}.png`, await canvasToBlob(canvas));
    tick();
  }

  // 2. Empty dishes
  for (const [label, size] of DISH_SIZES) {
    dishFolder.file(`dish_${label}.png`, await canvasToBlob(makeDishCanvas(size, DPR)));
    tick();
  }

  // 3. Labels
  for (const text of LABEL_TEXTS) {
    const safe = text.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    labelFolder.file(`label_${safe}.png`, await canvasToBlob(makeLabelCanvas(text, DPR)));
    tick();
  }

  // 4. Water buckets at 30 / 50 / 70 %
  for (const level of BUCKET_LEVELS) {
    const canvas = await makeWaterBucketCanvas(level, DPR);
    const pct = Math.round(level * 100);
    bucketFolder.file(`bucket_${pct}.png`, await canvasToBlob(canvas));
    tick();
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url; a.download = 'blob_figure_assets.zip';
  document.body.appendChild(a); a.click();
  document.body.removeChild(a); URL.revokeObjectURL(url);
}
