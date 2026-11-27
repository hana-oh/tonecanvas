/**
 * Brush cursor — watercolor-style circular overlay following the mouse.
 * Shows tone color for brush, hollow for spoid, textured for sponge.
 */

import React from 'react';
import { useWatercolorStore } from './lib/watercolorStore';
import { toneToColor } from './lib/toneToColor';

interface Props {
  pos: { x: number; y: number } | null;
  active: boolean;
}

export const BrushCursor: React.FC<Props> = ({ pos, active }) => {
  const brushSize = useWatercolorStore(s => s.brushSize);
  const brushOpacity = useWatercolorStore(s => s.brushOpacity);
  const activeTool = useWatercolorStore(s => s.activeTool);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const isPainting = useWatercolorStore(s => s.isPainting);

  if (!pos || !active) return null;
  if (activeTool === 'stencil' || activeTool === 'mask') return null;

  // Brush tool uses the CSS cursor (paintbrush icon with color tip) — no overlay needed
  if (activeTool === 'brush') return null;

  // Compute tone color
  const toneColor = toneToColor('narrator', '#888', brushTone);
  // Parse RGB from the toneColor string
  const rgbMatch = toneColor.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  const r = rgbMatch ? parseInt(rgbMatch[1]) : 100;
  const g = rgbMatch ? parseInt(rgbMatch[2]) : 150;
  const b = rgbMatch ? parseInt(rgbMatch[3]) : 200;

  // Shrink slightly when actively painting (tactile feedback)
  const sizeMul = isPainting ? 0.85 : 1.0;
  const size = brushSize * sizeMul;

  let style: React.CSSProperties;

  if (activeTool === 'spoid') {
    // Hollow extraction circle — empty center with thin border
    style = {
      position: 'fixed',
      left: pos.x - size / 2,
      top: pos.y - size / 2,
      width: size,
      height: size,
      borderRadius: '50%',
      background: 'transparent',
      border: `1.5px solid rgba(${r},${g},${b},${brushOpacity * 0.5})`,
      boxShadow: `inset 0 0 ${size * 0.3}px rgba(${r},${g},${b},0.06)`,
      pointerEvents: 'none' as const,
      zIndex: 9999,
      transition: 'width 0.12s, height 0.12s, left 0.02s, top 0.02s',
    };
  } else {
    // Sponge — dotted circle with subtle texture
    style = {
      position: 'fixed',
      left: pos.x - size / 2,
      top: pos.y - size / 2,
      width: size,
      height: size,
      borderRadius: '50%',
      background: `radial-gradient(circle, rgba(${r},${g},${b},0.04) 0%, transparent 70%)`,
      border: `1.5px dashed rgba(${r},${g},${b},${brushOpacity * 0.35})`,
      pointerEvents: 'none' as const,
      zIndex: 9999,
      transition: 'width 0.12s, height 0.12s, left 0.02s, top 0.02s',
    };
  }

  return <div style={style} />;
};
