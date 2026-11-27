/**
 * Bleed effect renderer.
 * Colors bleed between adjacent watercolor blocks,
 * simulating wet paint spreading on paper.
 */

import { withAlpha } from './watercolorEngine';

export interface BleedBlock {
  rect: { x: number; y: number; width: number; height: number };
  color: string;  // hex
  alpha: number;
}

export function paintBleed(
  ctx: CanvasRenderingContext2D,
  blockA: BleedBlock,
  blockB: BleedBlock,
  bleedMultiplier: number,
): void {
  const gapTop = blockA.rect.y + blockA.rect.height;
  const gapBottom = blockB.rect.y;
  const gapHeight = gapBottom - gapTop;

  if (gapHeight > 40 || gapHeight < -5) return;

  const bleedExtent = (8 + Math.max(0, gapHeight) * 0.5) * bleedMultiplier;

  const left = Math.min(blockA.rect.x, blockB.rect.x);
  const right = Math.max(
    blockA.rect.x + blockA.rect.width,
    blockB.rect.x + blockB.rect.width,
  );
  const w = right - left;

  // A's color bleeds downward
  const gradA = ctx.createLinearGradient(0, gapTop - 2, 0, gapTop + bleedExtent);
  gradA.addColorStop(0, withAlpha(blockA.color, blockA.alpha * 0.3));
  gradA.addColorStop(1, 'transparent');

  ctx.save();
  ctx.fillStyle = gradA;
  ctx.fillRect(left, gapTop - 2, w, bleedExtent + 2);
  ctx.restore();

  // B's color bleeds upward
  const gradB = ctx.createLinearGradient(0, gapBottom + 2, 0, gapBottom - bleedExtent);
  gradB.addColorStop(0, withAlpha(blockB.color, blockB.alpha * 0.3));
  gradB.addColorStop(1, 'transparent');

  ctx.save();
  ctx.fillStyle = gradB;
  ctx.fillRect(left, gapBottom - bleedExtent, w, bleedExtent + 2);
  ctx.restore();
}
