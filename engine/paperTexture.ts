/**
 * Canvas-based paper texture for watercolor rendering.
 * Creates a cold-pressed watercolor paper effect with:
 * - Micro noise (paper fibers)
 * - Diagonal grain lines
 */

export function applyPaperTexture(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  // 1. Micro noise (paper fibers)
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const noise = (Math.random() - 0.5) * 8;
    data[i]     = Math.min(255, Math.max(0, data[i] + noise));
    data[i + 1] = Math.min(255, Math.max(0, data[i + 1] + noise));
    data[i + 2] = Math.min(255, Math.max(0, data[i + 2] + noise));
  }
  ctx.putImageData(imageData, 0, 0);

  // 2. Diagonal grain (cold-pressed paper)
  ctx.save();
  ctx.globalAlpha = 0.03;
  ctx.strokeStyle = '#8b7d6b';
  ctx.lineWidth = 0.5;
  for (let i = -h; i < w + h; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.3, h);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Create an offscreen paper texture buffer that can be composited.
 * Returns a canvas element with the paper texture pre-rendered.
 */
export function createPaperTextureBuffer(
  w: number,
  h: number,
  bgColor: string = '#f5f0e6',
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base color
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, w, h);

  // Subtle warm spots
  ctx.save();
  ctx.globalAlpha = 0.04;
  const grad1 = ctx.createRadialGradient(w * 0.2, h * 0.5, 0, w * 0.2, h * 0.5, w * 0.4);
  grad1.addColorStop(0, '#d2c3aa');
  grad1.addColorStop(1, 'transparent');
  ctx.fillStyle = grad1;
  ctx.fillRect(0, 0, w, h);

  const grad2 = ctx.createRadialGradient(w * 0.8, h * 0.3, 0, w * 0.8, h * 0.3, w * 0.3);
  grad2.addColorStop(0, '#c8b996');
  grad2.addColorStop(1, 'transparent');
  ctx.fillStyle = grad2;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();

  applyPaperTexture(ctx, w, h);

  return canvas;
}
