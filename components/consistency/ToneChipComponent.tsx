/**
 * ToneChipComponent — Individual tone chip display.
 *
 * Click to load tone into brush. Hover for tooltip. Gear icon for prompt editing.
 */

import React, { useCallback, useRef, useEffect, useState } from 'react';
import {
  useConsistencyLayerStore,
  type ToneChip,
} from '../../store/consistencyLayerStore';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { toneToHex, toneToColor } from '../watercolor/lib/toneToColor';
import { drawIrregularCircle, withAlpha } from '../../engine/watercolorEngine';
import { seededRandom, hashString } from '../watercolor/lib/colorUtils';
import { InlinePromptEditor } from './PromptEditor';

const CHIP_TOOLTIP_BG = 'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(248,243,235,0.96) 100%)';
const CHIP_TOOLTIP_BORDER = '1px solid rgba(155,141,118,0.16)';
const CHIP_TOOLTIP_SHADOW = '0 6px 14px rgba(120,98,70,0.12), inset 0 1px 0 rgba(255,255,255,0.68)';

interface Props {
  chip: ToneChip;
  layerId: string;
  locked: boolean;
}

// ── Watercolor swatch (small canvas) ──

const WatercolorSwatch: React.FC<{ tone: ToneChip['toneValues']; size?: number; seed: string }> = ({ tone, size = 16, seed }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const toneHex = toneToHex(tone);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);
    const cx = size / 2, cy = size / 2, r = size * 0.4;
    const rng = seededRandom(hashString(seed));
    ctx.fillStyle = withAlpha(toneHex, 0.72);
    ctx.beginPath();
    drawIrregularCircle(ctx, { x: cx, y: cy }, r, rng);
    ctx.fill();
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, withAlpha(toneHex, 0.25));
    grad.addColorStop(1, withAlpha(toneHex, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }, [size, seed, toneHex]);

  return <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block', flexShrink: 0 }} />;
};

// ── ToneChipComponent ──

export const ToneChipComponent: React.FC<Props> = React.memo(({ chip, layerId, locked }) => {
  const setBrushTone = useWatercolorStore(s => s.setBrushTone);
  const updatePrompt = useConsistencyLayerStore(s => s.updatePrompt);
  const removeToneChip = useConsistencyLayerStore(s => s.removeToneChip);
  const [hovered, setHovered] = useState(false);
  const [promptExpanded, setPromptExpanded] = useState(false);

  const bg = toneToColor('', '', chip.toneValues);
  const hasPrompt = !!chip.brushPrompt.systemInstruction;

  const handleClick = useCallback(() => {
    if (!promptExpanded) setBrushTone({ ...chip.toneValues });
  }, [chip.toneValues, setBrushTone, promptExpanded]);

  const handleDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setPromptExpanded(prev => !prev);
  }, []);

  const handleTogglePrompt = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    setPromptExpanded(prev => !prev);
  }, []);

  const handleSavePrompt = useCallback((prompt: typeof chip.brushPrompt) => {
    updatePrompt({ level: 'chip', layerId, chipId: chip.id }, prompt);
  }, [layerId, chip.id, updatePrompt]);

  const handleDelete = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!locked) removeToneChip(layerId, chip.id);
  }, [layerId, chip.id, locked, removeToneChip]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0, flexBasis: promptExpanded ? '100%' : undefined }}>
      <div
        onClick={handleClick}
        onDoubleClick={handleDoubleClick}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'relative',
          display: 'inline-flex', alignItems: 'center', gap: 3,
          padding: '2px 7px 2px 3px', borderRadius: 10,
          fontSize: 12, color: '#544a41', fontWeight: 500,
          background: promptExpanded ? bg : (hovered ? bg : 'rgba(255,252,246,0.9)'),
          border: `1px solid ${(hovered || promptExpanded) ? 'rgba(133,109,83,0.2)' : 'rgba(155,141,118,0.12)'}`,
          cursor: 'pointer',
          transition: 'all 0.15s',
          boxShadow: hovered ? '0 2px 6px rgba(123, 102, 74, 0.08)' : '0 1px 1px rgba(123, 102, 74, 0.03)',
        }}
      >
        <WatercolorSwatch tone={chip.toneValues} size={14} seed={chip.id} />
        <span>{chip.name}</span>

        {/* Prompt toggle */}
        <span
          onClick={handleTogglePrompt}
          title={hasPrompt ? 'Edit brush prompt' : 'Add brush prompt'}
          style={{
            fontSize: 9,
            color: hasPrompt ? '#a07b4f' : '#a79a89',
            cursor: 'pointer',
            opacity: hovered || hasPrompt ? 1 : 0,
            transition: 'opacity 0.15s',
          }}
        >
          ✎
        </span>


        {/* Delete button */}
        {hovered && !locked && (
          <span
            onClick={handleDelete}
            style={{
              marginLeft: 1, fontSize: 10, color: '#b97b73',
              cursor: 'pointer', lineHeight: 1, fontWeight: 700,
            }}
          >
            ×
          </span>
        )}
      </div>

      {/* Inline prompt editor — full width when expanded */}
      {promptExpanded && (
        <div style={{ marginTop: 4, width: '100%', minWidth: 280, maxWidth: 460 }}>
          <InlinePromptEditor
            prompt={chip.brushPrompt}
            onSave={handleSavePrompt}
            label="Brush Prompt"
            compact={false}
            locked={locked}
          />
        </div>
      )}
    </div>
  );
});
