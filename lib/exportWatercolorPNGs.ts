/**
 * Export watercolor overlay variants as a ZIP of PNGs.
 *
 * 10 tone combinations × 2 widths = 20 PNGs
 */

import JSZip from 'jszip';
import { renderWatercolorOverlay } from '../renderers/watercolorRenderer';
import type { OverlayBlockRect } from '../renderers/watercolorRenderer';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';

const BLOCK_HEIGHT = 36;
const PAD = 24; // padding around block on each side
const SHORT_WIDTH = 260;
const LONG_WIDTH = 540;

interface ToneVariant {
  label: string;
  color: string; // character/accent color (fallback)
  tone: ToneValues;
}

const BASE_TONE: ToneValues = {
  directness: 0.3, warmth: 0.3, humor: 0.3, politeness: 0.5,
  formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.3,
};

const VARIANTS: ToneVariant[] = [
  {
    label: 'warm-red',
    color: '#c1292e',
    tone: { ...BASE_TONE, warmth: 0.9, intensity: 0.65, humor: 0.2 },
  },
  {
    label: 'playful-orange',
    color: '#e07b39',
    tone: { ...BASE_TONE, humor: 0.88, warmth: 0.55, intensity: 0.5 },
  },
  {
    label: 'intense-yellow',
    color: '#d4b843',
    tone: { ...BASE_TONE, intensity: 0.9, warmth: 0.4, certainty: 0.7 },
  },
  {
    label: 'direct-green',
    color: '#5aaa6e',
    tone: { ...BASE_TONE, directness: 0.9, certainty: 0.75, intensity: 0.55 },
  },
  {
    label: 'polite-blue',
    color: '#3a7abf',
    tone: { ...BASE_TONE, politeness: 0.9, formality: 0.6, warmth: 0.35 },
  },
  {
    label: 'formal-purple',
    color: '#8b5fc7',
    tone: { ...BASE_TONE, formality: 0.9, politeness: 0.75, complexity: 0.6 },
  },
  {
    label: 'warm-playful-mix',
    color: '#c1292e',
    tone: { ...BASE_TONE, warmth: 0.82, humor: 0.78, intensity: 0.55 },
  },
  {
    label: 'cold-formal-mix',
    color: '#3a7abf',
    tone: { ...BASE_TONE, warmth: 0.08, formality: 0.85, politeness: 0.7, humor: 0.1 },
  },
  {
    label: 'direct-intense-mix',
    color: '#5aaa6e',
    tone: { ...BASE_TONE, directness: 0.85, intensity: 0.82, certainty: 0.8 },
  },
  {
    label: 'neutral-balanced',
    color: '#9f9385',
    tone: { ...BASE_TONE, warmth: 0.5, humor: 0.5, directness: 0.5, politeness: 0.5, formality: 0.5, certainty: 0.5, intensity: 0.45 },
  },
];

function renderToCanvas(blockWidth: number, variant: ToneVariant, index: number): HTMLCanvasElement {
  const canvasWidth = blockWidth + PAD * 2;
  const canvasHeight = BLOCK_HEIGHT + PAD * 2;

  const canvas = document.createElement('canvas');
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const ctx = canvas.getContext('2d')!;

  // Transparent background (pure PNG overlay)
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);

  const block: OverlayBlockRect = {
    id: `export-${variant.label}-${index}`,
    x: PAD,
    y: PAD,
    width: blockWidth,
    height: BLOCK_HEIGHT,
    color: variant.color,
    tone: variant.tone,
    isSelected: false,
    isHovered: false,
    isMasked: false,
    effect: {
      blockId: `export-${variant.label}-${index}`,
      brushStyle: 'flat_wash',
      emotionType: 'neutral',
      tone: variant.tone,
      color: variant.color,
    },
  };

  renderWatercolorOverlay(ctx, [block], canvasWidth, canvasHeight);
  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('toBlob failed'));
    }, 'image/png');
  });
}

export async function exportWatercolorPNGs(
  onProgress?: (done: number, total: number) => void,
): Promise<void> {
  const widths = [
    { label: 'short', value: SHORT_WIDTH },
    { label: 'long',  value: LONG_WIDTH  },
  ];

  const total = VARIANTS.length * widths.length;
  let done = 0;

  const zip = new JSZip();

  for (const variant of VARIANTS) {
    for (const w of widths) {
      const canvas = renderToCanvas(w.value, variant, done);
      const blob = await canvasToBlob(canvas);
      zip.file(`watercolor_${variant.label}_${w.label}.png`, blob);
      done++;
      onProgress?.(done, total);
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(zipBlob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'watercolor_overlays.zip';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
