/**
 * BrushTypeGrid — 4 brush type cells showing watercolor stroke previews.
 *
 * Each cell shows a canvas preview of the brush texture using the current mixed color.
 * Selected cell has a highlighted border. Labels use Korean brush names.
 */

import React, { useRef, useEffect, useCallback } from 'react';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { toneToHex } from '../watercolor/lib/toneToColor';
import { BRUSH_TYPES, PERSPECTIVE_INFO } from '../../constants/narrativeBrushes';
import type { NarrativePerspective } from '../../constants/narrativeBrushes';
import { paintWatercolorStroke } from '../../engine/watercolorEngine';
import { drawWatercolorRulerPreview } from '../shared/drawNarrativeBrushPreview';

const PERSPECTIVES: NarrativePerspective[] = [
  'first_person_protagonist',
  'first_person_observer',
  'omniscient_author',
  'third_person_observer',
];


const BrushCell: React.FC<{
  perspective: NarrativePerspective;
  isActive: boolean;
  color: string;
  waterAmount: number;
  onClick: () => void;
}> = ({ perspective, isActive, color, waterAmount, onClick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const info = PERSPECTIVE_INFO[perspective];
  const profile = BRUSH_TYPES[perspective];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = 80 * dpr;
    canvas.height = 44 * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, 80, 44);

    if (perspective === 'omniscient_author') {
      drawWatercolorRulerPreview(ctx, 80, 44, color);
      return;
    }

    paintWatercolorStroke(
      ctx,
      { x: 5, y: 6, w: 70, h: 32 },
      color,
      { waterAmount, brushProfile: profile, seed: perspective.length },
    );
  }, [color, profile, perspective, waterAmount]);

  return (
    <div
      onClick={onClick}
      style={{
        width: 88,
        height: 62,
        borderRadius: 6,
        border: isActive
          ? '2px solid #b45309'
          : '1px solid rgba(139,115,85,0.12)',
        background: isActive ? 'rgba(180,83,9,0.06)' : 'transparent',
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        transition: 'border-color 0.15s, background 0.15s',
      }}
      title={info.description}
    >
      <canvas
        ref={canvasRef}
        style={{ width: 80, height: 44, display: 'block' }}
      />
      <span style={{
        fontSize: 9,
        color: isActive ? '#b45309' : '#78716c',
        fontWeight: isActive ? 600 : 500,
        textAlign: 'center',
        lineHeight: 1.1,
      }}>
        {info.shortLabel}
      </span>
    </div>
  );
};

export const BrushTypeGrid: React.FC = () => {
  const activeBrushType = useWatercolorStore(s => s.activeBrushType);
  const setActiveBrushType = useWatercolorStore(s => s.setActiveBrushType);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const waterAmount = useWatercolorStore(s => s.waterAmount);

  const color = toneToHex(brushTone, waterAmount);

  const handleSelect = useCallback((p: NarrativePerspective) => {
    setActiveBrushType(p);
  }, [setActiveBrushType]);

  return (
    <div>
      <div style={{
        fontSize: 9,
        fontWeight: 600,
        color: '#64748b',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        marginBottom: 6,
      }}>
        Brush Type
      </div>
      <div style={{
        display: 'flex',
        gap: 4,
        flexWrap: 'wrap',
      }}>
        {PERSPECTIVES.map(p => (
          <BrushCell
            key={p}
            perspective={p}
            isActive={activeBrushType === p}
            color={color}
            waterAmount={waterAmount}
            onClick={() => handleSelect(p)}
          />
        ))}
      </div>
    </div>
  );
};
