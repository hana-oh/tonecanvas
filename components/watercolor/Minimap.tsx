/**
 * Minimap — compressed chapter overview at the bottom.
 * Shows ALL blocks as color strips (grayed out for hidden layers).
 * Click to navigate, viewport indicator, inconsistency markers.
 */

import React, { useRef, useEffect, useCallback, useMemo } from 'react';
import { useWatercolorStore } from './lib/watercolorStore';
import { renderMinimap } from './lib/watercolorEffects';
import type { LayoutBlock } from './lib/layoutEngine';

interface Props {
  allBlocks: LayoutBlock[];
  totalHeight: number;
  width: number;
  inconsistentIds: Set<string>;
  sourceWidth?: number;
  onNavigate?: (scrollY: number) => void;
}

const MINIMAP_HEIGHT = 96;

export const Minimap: React.FC<Props> = ({ allBlocks, totalHeight, width, inconsistentIds, sourceWidth, onNavigate }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportY = useWatercolorStore(s => s.viewportY);
  const viewportHeight = useWatercolorStore(s => s.viewportHeight);
  const setViewportY = useWatercolorStore(s => s.setViewportY);
  const wCharacters = useWatercolorStore(s => s.wCharacters);

  const visibleCharIds = useMemo(
    () => new Set(wCharacters.filter(c => c.visible).map(c => c.id)),
    [wCharacters],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || width <= 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderMinimap(
      ctx, allBlocks, visibleCharIds, totalHeight,
      viewportY, viewportHeight, inconsistentIds,
      width, MINIMAP_HEIGHT, sourceWidth,
    );
  }, [allBlocks, visibleCharIds, totalHeight, viewportY, viewportHeight, inconsistentIds, width, sourceWidth]);

  const handleClick = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickRatio = (e.clientY - rect.top) / MINIMAP_HEIGHT;
    const targetY = clickRatio * totalHeight - viewportHeight / 2;
    const clampedY = Math.max(0, targetY);

    if (onNavigate) {
      onNavigate(clampedY);
    } else {
      setViewportY(clampedY);
    }
  }, [totalHeight, viewportHeight, setViewportY, onNavigate]);

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{
        width, height: MINIMAP_HEIGHT,
        cursor: 'pointer', flexShrink: 0,
        borderTop: '1px solid rgba(139, 115, 85, 0.1)',
        display: 'block',
      }}
    />
  );
};
