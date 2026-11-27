import type { NarrativeLayerParams } from '../../constants/narrativeBrushes';

export function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map(ch => ch + ch).join('')
    : normalized;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function drawNarrativeLinePreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  config: NarrativeLayerParams,
): void {
  const midY = height / 2;
  const lw = config.lineWidth
    ? (config.lineWidth[0] + config.lineWidth[1]) / 2
    : 1.2;

  ctx.save();
  ctx.filter = `blur(${config.category === 'thick_underline' ? '2.5px' : '1.5px'})`;
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = lw * 3;
  ctx.lineCap = 'round';
  if (config.dashPattern) ctx.setLineDash(config.dashPattern.map(v => v * 1.2));
  ctx.beginPath();
  ctx.moveTo(3, midY);
  ctx.lineTo(width - 3, midY);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  if (config.dashPattern) ctx.setLineDash(config.dashPattern);
  ctx.beginPath();
  ctx.moveTo(3, midY);
  ctx.lineTo(width - 3, midY);
  ctx.stroke();
  ctx.restore();
}

export function drawWatercolorRulerPreview(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
): void {
  const left = 3;
  const right = width - 3;
  const top = Math.max(2, height * 0.28);
  const bottom = height - Math.max(2, height * 0.2);
  const bodyHeight = bottom - top;
  const tickBaseY = bottom - 1.1;
  const notchCount = Math.max(4, Math.floor((right - left) / 7));
  const bodyPath = new Path2D();

  bodyPath.moveTo(left + 0.8, top + 0.4);
  bodyPath.quadraticCurveTo(left + 4, top - 0.8, left + 7, top + 0.1);
  bodyPath.lineTo(right - 4, top + 0.5);
  bodyPath.quadraticCurveTo(right - 1.5, top + 0.9, right - 1.2, top + 2.2);
  bodyPath.lineTo(right - 0.6, bottom - 2.1);
  bodyPath.quadraticCurveTo(right - 0.8, bottom - 0.3, right - 3.2, bottom - 0.1);
  bodyPath.lineTo(left + 4.4, bottom - 0.2);
  bodyPath.quadraticCurveTo(left + 1.1, bottom - 0.1, left + 0.5, bottom - 1.8);
  bodyPath.lineTo(left, top + 2.1);
  bodyPath.quadraticCurveTo(left + 0.1, top + 0.9, left + 0.8, top + 0.4);
  bodyPath.closePath();

  ctx.save();
  ctx.filter = 'blur(2px)';
  ctx.fillStyle = hexToRgba(color, 0.16);
  ctx.translate(0, 0.4);
  ctx.fill(bodyPath);
  ctx.restore();

  const fill = ctx.createLinearGradient(left, top, right, bottom);
  fill.addColorStop(0, hexToRgba(color, 0.14));
  fill.addColorStop(0.5, hexToRgba(color, 0.1));
  fill.addColorStop(1, hexToRgba(color, 0.16));
  ctx.fillStyle = fill;
  ctx.fill(bodyPath);

  ctx.strokeStyle = hexToRgba(color, 0.28);
  ctx.lineWidth = 0.9;
  ctx.stroke(bodyPath);

  ctx.save();
  ctx.strokeStyle = hexToRgba(color, 0.34);
  ctx.lineCap = 'round';
  for (let i = 0; i < notchCount; i++) {
    const x = left + 3 + (i * (right - left - 6)) / Math.max(1, notchCount - 1);
    const tickHeight = i % 2 === 0 ? bodyHeight * 0.48 : bodyHeight * 0.34;
    ctx.lineWidth = i % 3 === 0 ? 0.95 : 0.75;
    ctx.beginPath();
    ctx.moveTo(x, tickBaseY);
    ctx.lineTo(x, tickBaseY - tickHeight);
    ctx.stroke();
  }
  ctx.restore();

  const sheen = ctx.createLinearGradient(left + 1, top, left + 1, bottom);
  sheen.addColorStop(0, 'rgba(255,255,255,0.42)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.strokeStyle = sheen;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(left + 2, top + 1.2);
  ctx.lineTo(right - 5, top + 1.2);
  ctx.stroke();
}
