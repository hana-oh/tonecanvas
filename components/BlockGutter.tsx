/**
 * BlockGutter — Notion-style left gutter for each text block.
 *
 * Shows:
 *   1. + Add block button (appears on hover)
 *   2. :: drag handle (6-dot icon) — click opens BlockPalette popup
 *   3. ⋮ three-dot menu for block actions
 *   4. Tiny brush-type preview canvas (read-only indicator)
 *
 * The brush preview shows which narrative perspective brush was used.
 */

import React, { useRef, useEffect, memo, useState, useCallback } from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { toneToHex } from './watercolor/lib/toneToColor';
import { BRUSH_TYPES, NARRATIVE_LAYER_CONFIG, PERSPECTIVE_TO_LAYER } from '../constants/narrativeBrushes';
import type { NarrativePerspective, NarrativeLayerType } from '../constants/narrativeBrushes';
import { paintWatercolorStroke } from '../engine/watercolorEngine';
import { useStore } from '../store';
import { drawNarrativeLinePreview, drawWatercolorRulerPreview } from './shared/drawNarrativeBrushPreview';

interface BlockGutterProps {
  blockId: string;
  onGutterClick: (blockId: string, anchorEl: HTMLElement) => void;
  onAddClick?: (blockId: string, position: 'before' | 'after') => void;
}

/** Tiny brush stroke preview — shows layer-type-aware mini icon */
const BrushMiniPreview: React.FC<{
  perspective: NarrativePerspective;
  color: string;
  waterAmount: number;
  layerType?: NarrativeLayerType;
}> = memo(({ perspective, color, waterAmount, layerType }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const profile = BRUSH_TYPES[perspective];
  const config = layerType ? NARRATIVE_LAYER_CONFIG[layerType] : null;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = 20 * dpr;
    canvas.height = 10 * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, 20, 10);

    if (perspective === 'omniscient_author') {
      drawWatercolorRulerPreview(ctx, 20, 10, color);
      return;
    }

    if (config && config.category !== 'wash') {
      drawNarrativeLinePreview(ctx, 20, 10, color, config);
    } else {
      // Wash preview — use existing watercolor stroke
      paintWatercolorStroke(ctx, { x: 1, y: 1, w: 18, h: 8 }, color, {
        waterAmount,
        brushProfile: profile,
        seed: perspective.length,
      });
    }
  }, [color, profile, perspective, waterAmount, config, layerType]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: 20,
        height: 10,
        borderRadius: 2,
        pointerEvents: 'none',
        opacity: 0.85,
      }}
    />
  );
});

/** Plus icon for adding blocks */
const PlusIcon: React.FC<{ size?: number }> = ({ size = 14 }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor">
    <path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

/** Drag handle icon (6-dot grip) */
const DragHandleIcon: React.FC = () => (
  <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor">
    <circle cx="3" cy="4" r="1.2" />
    <circle cx="7" cy="4" r="1.2" />
    <circle cx="3" cy="8" r="1.2" />
    <circle cx="7" cy="8" r="1.2" />
    <circle cx="3" cy="12" r="1.2" />
    <circle cx="7" cy="12" r="1.2" />
  </svg>
);

export const BlockGutter: React.FC<BlockGutterProps> = memo(({
  blockId,
  onGutterClick,
  onAddClick
}) => {
  const blockTone = useWatercolorStore(s => s.blockTones[blockId]);
  const blockEffect = useWatercolorStore(s => s.blockEffects[blockId]);
  // Quantize to 0.1 steps — reduces re-renders from ~100 to ~10 during slider drag
  const waterAmount = useWatercolorStore(s => Math.round(s.waterAmount * 10) / 10);
  const block = useStore(s => s.novel.scenes[s.activeSceneIndex]?.blocks?.find(b => b.id === blockId));
  const handleRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);

  const toneColor = blockTone ? toneToHex(blockTone, waterAmount) : '#c4b5a0';
  const perspective = blockEffect?.narrativePerspective ?? 'first_person_protagonist';

  // Determine narrative layer type for preview
  let layerType: NarrativeLayerType | undefined;
  if (block) {
    if (block.type === 'dialogue') {
      layerType = 'wash_clean';
    } else if (block.type === 'narration' && block.attributes.subtext && block.attributes.subtext === block.text) {
      layerType = 'wash_bleeding';
    } else {
      layerType = PERSPECTIVE_TO_LAYER[perspective];
    }
  }

  const handleDragClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (handleRef.current) {
      onGutterClick(blockId, handleRef.current);
    }
  }, [blockId, onGutterClick]);

  const handleAddClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (onAddClick) {
      onAddClick(blockId, 'after');
    }
  }, [blockId, onAddClick]);

  return (
    <div
      ref={handleRef}
      className="block-gutter"
      contentEditable={false}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 2,
        paddingRight: 4,
        flexShrink: 0,
        userSelect: 'none',
        height: 24,
        marginTop: 2,
        borderRadius: 4,
        transition: 'background 0.15s, opacity 0.15s',
        position: 'relative',
      }}
    >
      {/* :: Drag handle (6-dot grip) — clickable, opens palette, only visible on hover */}
      <div
        ref={menuRef}
        className="drag-handle"
        onClick={handleDragClick}
        style={{
          padding: 2,
          borderRadius: 3,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: isHovered ? '#78716c' : 'transparent',
          cursor: 'grab',
          transition: 'color 0.15s, background 0.15s',
          opacity: isHovered ? 1 : 0,
        }}
        title="Drag to reorder, click for options"
      >
        <DragHandleIcon />
      </div>
    </div>
  );
});
