/**
 * Export the watercolor mixing brush as a transparent-background PNG.
 * Replicates the exact drawBrush() logic from BlendResultBlob.tsx.
 * Exported at 4× DPR for maximum sharpness in paper figures.
 */

function drawBrush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const tipLength = 38;
  const tipWidth  = 16;

  // ── Bristle body ─────────────────────────────────────────────────────
  ctx.beginPath();
  ctx.moveTo(0, -tipWidth / 2);
  ctx.quadraticCurveTo(tipLength * 0.7, -tipWidth / 2.3, tipLength, 0);
  ctx.quadraticCurveTo(tipLength * 0.7,  tipWidth / 2.3, 0,  tipWidth / 2);
  ctx.closePath();

  const bristleGrad = ctx.createLinearGradient(0, 0, tipLength, 0);
  bristleGrad.addColorStop(0,    '#B89B6A');
  bristleGrad.addColorStop(0.25, '#D4B896');
  bristleGrad.addColorStop(0.6,  '#E8D4B8');
  bristleGrad.addColorStop(1,    '#F2E8DC');
  ctx.fillStyle = bristleGrad;
  ctx.fill();

  // ── Bristle strands ───────────────────────────────────────────────────
  ctx.strokeStyle = 'rgba(120,95,60,0.2)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 12; i++) {
    const yOff = (i / 11 - 0.5) * tipWidth * 0.8;
    const wave = Math.sin(i * 0.8) * 0.3;
    ctx.beginPath();
    ctx.moveTo(2, yOff);
    ctx.quadraticCurveTo(tipLength * 0.5 + wave, yOff * 0.55, tipLength - 1, yOff * 0.15);
    ctx.stroke();
  }

  // ── Ferrule ───────────────────────────────────────────────────────────
  ctx.fillStyle = '#A8A8A8';
  ctx.beginPath();
  ctx.rect(-16, -tipWidth / 2 - 2, 18, tipWidth + 4);
  ctx.fill();

  // Ferrule highlight + shadow
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(-14, -tipWidth / 2, 4, tipWidth);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, -tipWidth / 2 - 2, 3, tipWidth + 4);

  // ── Handle ────────────────────────────────────────────────────────────
  const handleGrad = ctx.createLinearGradient(-16, 0, -50, 0);
  handleGrad.addColorStop(0,   '#5D4E37');
  handleGrad.addColorStop(0.4, '#8B7355');
  handleGrad.addColorStop(1,   '#6B5B45');
  ctx.fillStyle = handleGrad;
  ctx.beginPath();
  ctx.roundRect(-50, -tipWidth / 2 + 2, 36, tipWidth - 4, 4);
  ctx.fill();

  ctx.restore();
}

export async function exportBrushPNG(): Promise<void> {
  const DPR = 4;

  // Brush local extents (angle=0):
  //   x: -50 … 38  (handle end … bristle tip)
  //   y: -(tipWidth/2+2) … (tipWidth/2+2) = -10 … 10
  //
  // Drawn at -25° for a natural "in-use" pose.
  const ANGLE_DEG = -25;
  const ANGLE = (ANGLE_DEG * Math.PI) / 180;

  // Compute axis-aligned bounding box after rotation so the canvas fits exactly.
  const cosA = Math.abs(Math.cos(ANGLE));
  const sinA = Math.abs(Math.sin(ANGLE));
  const bw = 88; // 50 + 38
  const bh = 20; // tipWidth + 4 guard
  const rotW = bw * cosA + bh * sinA;
  const rotH = bw * sinA + bh * cosA;

  const PAD = 12;
  const CW = Math.ceil(rotW) + PAD * 2;
  const CH = Math.ceil(rotH) + PAD * 2;

  const canvas = document.createElement('canvas');
  canvas.width  = CW * DPR;
  canvas.height = CH * DPR;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(DPR, DPR);
  // Transparent background — no fillRect
  ctx.clearRect(0, 0, CW, CH);

  // Centre the pivot of the brush on the canvas.
  // The pivot is at x=0 in the brush's local frame, which sits at
  // the handle/ferrule junction.  To balance visually we want the
  // midpoint of the full length (x = -6 locally) centred.
  const pivotLocalX = -6; // midpoint of -50 … 38  ≈ -6
  const cx = CW / 2 - pivotLocalX * Math.cos(ANGLE);
  const cy = CH / 2 - pivotLocalX * Math.sin(ANGLE);

  drawBrush(ctx, cx, cy, ANGLE);

  // Download
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'brush.png';
    document.body.appendChild(a); a.click();
    document.body.removeChild(a); URL.revokeObjectURL(url);
  }, 'image/png');
}
