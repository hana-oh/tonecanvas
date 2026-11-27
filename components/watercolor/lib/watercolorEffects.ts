/**
 * Canvas 2D watercolor rendering — light theme, column layout.
 *
 * 3-stage per block: wash → bleed → grain
 * Column dividers rendered between character swimlanes.
 */

import { parseRGBA, seededRandom, hashString } from './colorUtils';
import type { LayoutBlock, ColumnInfo } from './layoutEngine';

function clamp255(v: number): number {
  return Math.max(0, Math.min(255, Math.round(v)));
}

/**
 * Render all visible blocks on a canvas context.
 * Light background (#ffffff). Renders column dividers if columns provided.
 */
export function renderCanvas(
  ctx: CanvasRenderingContext2D,
  visibleBlocks: LayoutBlock[],
  canvasWidth: number,
  viewportY: number,
  viewportHeight: number,
  selectedIds: string[],
  hoveredId: string | null,
  columns?: ColumnInfo[],
  pendingBlockIds?: Set<string>,
) {
  const dpr = window.devicePixelRatio || 1;
  const bufW = Math.round(canvasWidth * dpr);
  const bufH = Math.round(viewportHeight * dpr);

  // Size buffer
  if (ctx.canvas.width !== bufW || ctx.canvas.height !== bufH) {
    ctx.canvas.width = bufW;
    ctx.canvas.height = bufH;
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, viewportHeight);

  // Light background
  ctx.fillStyle = '#fafbfc';
  ctx.fillRect(0, 0, canvasWidth, viewportHeight);

  // Column dividers
  if (columns && columns.length > 1) {
    renderColumnDividers(ctx, columns, viewportHeight);
  }

  // Render each visible block
  const buffer = 80;
  for (const block of visibleBlocks) {
    const screenY = block.layout.y - viewportY;
    if (screenY + block.layout.height + 20 < -buffer) continue;
    if (screenY - 20 > viewportHeight + buffer) break;

    renderBlock(
      ctx, block, canvasWidth, viewportY,
      selectedIds.includes(block.id),
      hoveredId === block.id,
      pendingBlockIds?.has(block.id) ?? false,
    );
  }
}

/**
 * Render subtle column dividers between swimlanes.
 */
function renderColumnDividers(
  ctx: CanvasRenderingContext2D,
  columns: ColumnInfo[],
  viewportHeight: number,
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.5)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);

  for (let i = 1; i < columns.length; i++) {
    const x = columns[i].x - 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, viewportHeight);
    ctx.stroke();
  }

  ctx.setLineDash([]);
  ctx.restore();
}

/**
 * Render a single watercolor block.
 * 3 stages: wash → edge bleed → grain texture
 * Pending blocks get a lighter, simpler background for better diff readability
 */
function renderBlock(
  ctx: CanvasRenderingContext2D,
  block: LayoutBlock,
  canvasWidth: number,
  offsetY: number,
  isSelected: boolean,
  isHovered: boolean,
  isPending: boolean = false,
) {
  const { color, tone } = block;
  const { x, y: blockY, width: w, height: h } = block.layout;
  const y = blockY - offsetY;

  ctx.save();

  // Pending blocks get a very light, simple background
  if (isPending) {
    ctx.save();
    ctx.filter = 'blur(4px)';
    ctx.globalAlpha = 0.08; // Extremely light for maximum readability
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 6);
    // Use a fixed light neutral color instead of tone color for consistency
    ctx.fillStyle = '#b8b5ad';
    ctx.fill();
    ctx.restore();
  } else {
    // Normal watercolor rendering
    const bleed = 3 + (tone.warmth * 0.7 + tone.directness * 0.3) * 14;
    const softness = 2 + (1 - tone.formality) * 10;
    const rng = seededRandom(hashString(block.id));

    // ── 1. Base Wash: multiple soft ellipses for watercolor effect ──
    for (let i = 0; i < 3; i++) {
      const jx = (rng() - 0.5) * 4;
      const jy = (rng() - 0.5) * 3;
      ctx.save();
      ctx.filter = `blur(${Math.round(softness + i * 2.5)}px)`;
      // Watercolor layers: first layer more opaque, subsequent layers lighter
      ctx.globalAlpha = i === 0 ? 0.38 : (i === 1 ? 0.20 : 0.12);
      ctx.beginPath();
      ctx.roundRect(x + jx, y + jy, w, h, 6);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.restore();
    }

    // ── 2. Edge Bleed for soft watercolor edges ──
    ctx.save();
    ctx.filter = `blur(${Math.round(bleed)}px)`;
    ctx.globalAlpha = 0.10; // Soft edge bleed for watercolor character
    ctx.beginPath();
    ctx.roundRect(x - bleed / 2, y - bleed / 2, w + bleed, h + bleed, 8);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();

    // ── 3. Grain Texture for paper feel (complexity > 0.4) ──
    if (tone.complexity > 0.4) {
      ctx.save();
      ctx.globalAlpha = 0.06; // Paper grain texture for watercolor authenticity
      const c = parseRGBA(color);
      const count = Math.min(50, Math.floor(w * h * 0.003 * tone.complexity));
      for (let i = 0; i < count; i++) {
        const gx = x + rng() * w;
        const gy = y + rng() * h;
        ctx.beginPath();
        ctx.arc(gx, gy, 0.5 + rng(), 0, Math.PI * 2);
        const jitter = Math.round((rng() - 0.5) * 40);
        ctx.fillStyle = `rgba(${clamp255(c.r + jitter)}, ${clamp255(c.g + jitter)}, ${clamp255(c.b + jitter)}, 0.22)`;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ── 4. Selection indicator ──
  if (isSelected) {
    ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)'; // blue-500
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 3]);
    ctx.beginPath();
    ctx.roundRect(x - 2, y - 2, w + 4, h + 4, 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ── 5. Hover indicator ──
  if (isHovered && !isSelected) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)'; // slate-400
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x - 1, y - 1, w + 2, h + 2, 7);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Render minimap — blocks as color strips in column positions.
 * sourceWidth = the canvas width used to compute allBlocks layout positions.
 */
export function renderMinimap(
  ctx: CanvasRenderingContext2D,
  allBlocks: LayoutBlock[],
  visibleCharIds: Set<string>,
  totalHeight: number,
  viewportY: number,
  viewportHeight: number,
  inconsistentIds: Set<string>,
  width: number,
  minimapHeight: number,
  sourceWidth?: number,
) {
  const dpr = window.devicePixelRatio || 1;
  ctx.canvas.width = Math.round(width * dpr);
  ctx.canvas.height = Math.round(minimapHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const yScale = minimapHeight / Math.max(totalHeight, 1);
  const sw = sourceWidth || width;
  const xScale = width / Math.max(sw, 1);

  // Background (paper-toned)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, minimapHeight);

  // Block strips — positioned in their columns
  for (const b of allBlocks) {
    const y = b.layout.y * yScale;
    const h = Math.max(1, b.layout.height * yScale);
    const x = b.layout.x * xScale;
    const w = Math.max(2, b.layout.width * xScale);
    const isVis = visibleCharIds.has(b.speakerId);

    ctx.fillStyle = isVis ? b.color : 'rgba(203, 213, 225, 0.25)';
    ctx.fillRect(x, y, w, h);
  }

  // Inconsistency markers (right edge red dots)
  for (const b of allBlocks) {
    if (!inconsistentIds.has(b.id)) continue;
    const y = b.layout.y * yScale;
    const x = (b.layout.x + b.layout.width) * xScale;
    ctx.fillStyle = 'hsla(0, 70%, 55%, 0.6)';
    ctx.beginPath();
    ctx.arc(Math.min(x, width - 2), y, 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Viewport indicator
  const vpY = viewportY * yScale;
  const vpH = Math.max(3, viewportHeight * yScale);
  ctx.fillStyle = 'rgba(59, 130, 246, 0.08)';
  ctx.fillRect(0, vpY, width, vpH);
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, vpY, width - 1, vpH);
}
