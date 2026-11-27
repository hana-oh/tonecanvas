/**
 * DOM text overlay — rendered over the watercolor canvas.
 * Provides clickable, hoverable, selectable text with drag multi-select.
 * Light theme: dark text on watercolor highlights.
 * Shows tooltip on hover with tone info.
 * Syncs selection to main store for Panel A highlight.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useStore } from '../../store';
import { useWatercolorStore } from './lib/watercolorStore';
import type { LayoutBlock } from './lib/layoutEngine';
import { getCharacterEmoji } from './lib/characterEmoji';

interface Props {
  visibleBlocks: LayoutBlock[];
  viewportY: number;
  viewportHeight: number;
  canvasWidth: number;
}

export const TextOverlay: React.FC<Props> = ({
  visibleBlocks, viewportY, viewportHeight, canvasWidth,
}) => {
  const selectedIds = useWatercolorStore(s => s.selectedBlockIds);
  const selectBlock = useWatercolorStore(s => s.selectBlock);
  const setHoveredBlock = useWatercolorStore(s => s.setHoveredBlock);
  const activeTool = useWatercolorStore(s => s.activeTool);
  const pickToneFromBlock = useWatercolorStore(s => s.pickToneFromBlock);
  const setActiveTool = useWatercolorStore(s => s.setActiveTool);

  // Main store for selection sync
  const selectDialogue = useStore(s => s.selectDialogue);
  const toggleDialogueSelection = useStore(s => s.toggleDialogueSelection);
  const characters = useStore(s => s.novel.characters);

  const containerRef = useRef<HTMLDivElement>(null);

  const [tooltipBlock, setTooltipBlock] = useState<LayoutBlock | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  // ── Sync watercolor selection → main store (Panel A highlight) ──
  const prevSelectedRef = useRef<string[]>([]);
  useEffect(() => {
    const prev = prevSelectedRef.current;
    if (
      selectedIds.length === prev.length &&
      selectedIds.every((id, i) => id === prev[i])
    ) return;
    prevSelectedRef.current = [...selectedIds];

    if (selectedIds.length === 0) {
      selectDialogue(null);
    } else {
      selectDialogue(selectedIds[0]);
      for (let i = 1; i < selectedIds.length; i++) {
        toggleDialogueSelection(selectedIds[i], true);
      }
    }
  }, [selectedIds, selectDialogue, toggleDialogueSelection]);

  // ── Drag selection state ──
  const [isDragging, setIsDragging] = useState(false);
  const [dragEnd, setDragEnd] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStartRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const visibleBlocksRef = useRef(visibleBlocks);
  visibleBlocksRef.current = visibleBlocks;
  const viewportYRef = useRef(viewportY);
  viewportYRef.current = viewportY;

  const buffer = 80;

  // ── Start drag on mousedown (select tool, background only) ──
  const handleContainerMouseDown = useCallback((e: React.MouseEvent) => {
    if (activeTool !== 'brush') return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-block-id]')) return;

    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;

    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    dragStartRef.current = { x, y };
    setDragEnd({ x, y });
    setIsDragging(true);
  }, [activeTool]);

  // ── Drag move + end via window listeners ──
  useEffect(() => {
    if (!isDragging) return;

    const handleMove = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return;
      setDragEnd({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const handleUp = (e: MouseEvent) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) { setIsDragging(false); return; }

      const endX = e.clientX - rect.left;
      const endY = e.clientY - rect.top;
      const start = dragStartRef.current;
      const dist = Math.sqrt((endX - start.x) ** 2 + (endY - start.y) ** 2);

      if (dist > 5) {
        const selLeft = Math.min(start.x, endX);
        const selTop = Math.min(start.y, endY);
        const selRight = Math.max(start.x, endX);
        const selBottom = Math.max(start.y, endY);

        const hitIds: string[] = [];
        for (const block of visibleBlocksRef.current) {
          const screenY = block.layout.y - viewportYRef.current;
          if (
            block.layout.x < selRight &&
            block.layout.x + block.layout.width > selLeft &&
            screenY < selBottom &&
            screenY + block.layout.height > selTop
          ) {
            hitIds.push(block.id);
          }
        }

        if (hitIds.length > 0) {
          useWatercolorStore.getState().selectBlocks(hitIds);
        } else if (!e.shiftKey) {
          useWatercolorStore.getState().clearSelection();
        }
      } else if (!e.shiftKey) {
        useWatercolorStore.getState().clearSelection();
      }

      setIsDragging(false);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleUp);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleUp);
    };
  }, [isDragging]);

  // ── Selection rectangle for rendering ──
  const selRect = isDragging ? {
    left: Math.min(dragStartRef.current.x, dragEnd.x),
    top: Math.min(dragStartRef.current.y, dragEnd.y),
    width: Math.abs(dragEnd.x - dragStartRef.current.x),
    height: Math.abs(dragEnd.y - dragStartRef.current.y),
  } : null;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleContainerMouseDown}
      style={{
        position: 'absolute', inset: 0,
        overflow: 'hidden', pointerEvents: 'all',
        zIndex: 100,
      }}
    >
      {visibleBlocks.map(block => {
        const screenY = block.layout.y - viewportY;
        if (screenY + block.layout.height < -buffer) return null;
        if (screenY > viewportHeight + buffer) return null;

        const isDialogue = block.type === 'dialogue';
        const isSelected = selectedIds.includes(block.id);
        const isModified = block.originalTone !== null;
        const emoji = getCharacterEmoji(block.speakerId, characters);

        return (
          <div
            key={block.id}
            data-block-id={block.id}
            style={{
              position: 'absolute',
              left: block.layout.x,
              top: screenY,
              width: block.layout.width,
              height: block.layout.height,
              pointerEvents: 'all',
              cursor: 'default', // ToolCursor shows tool indicator
              transition: 'opacity 0.2s',
              borderRadius: 4,
              outline: isSelected ? '2px solid #3b82f6' : 'none',
              outlineOffset: -1,
            }}
            onClick={(e) => {
              if (activeTool === 'spoid') {
                pickToneFromBlock(block.id);
                setActiveTool('brush');
              } else {
                selectBlock(block.id, e.shiftKey || e.metaKey);
              }
            }}
            onMouseEnter={(e) => {
              setHoveredBlock(block.id);
              setTooltipBlock(block);
              const rect = e.currentTarget.getBoundingClientRect();
              setTooltipPos({ x: rect.right + 8, y: rect.top });
            }}
            onMouseLeave={() => {
              setHoveredBlock(null);
              setTooltipBlock(null);
            }}
          >
            {/* Text body with emoji prefix */}
            <p style={{
              padding: '6px 8px',
              margin: 0,
              lineHeight: 1.5,
              color: isDialogue ? '#1e293b' : '#64748b',
              fontSize: 12,
              fontStyle: block.type === 'heading' ? 'italic' : 'normal',
              overflow: 'hidden',
              wordBreak: 'break-word',
              whiteSpace: 'pre-wrap',
            }}>
              {emoji && <span style={{ marginRight: 3, fontSize: 11 }}>{emoji}</span>}
              {block.text}
            </p>

            {/* Modified indicator */}
            {isModified && (
              <div style={{
                position: 'absolute', top: 4, right: 4,
                width: 5, height: 5, borderRadius: '50%',
                background: '#f59e0b', opacity: 0.7,
              }} />
            )}
          </div>
        );
      })}

      {/* Drag selection rectangle */}
      {selRect && selRect.width + selRect.height > 10 && (
        <div style={{
          position: 'absolute',
          left: selRect.left,
          top: selRect.top,
          width: selRect.width,
          height: selRect.height,
          border: '1.5px solid #3b82f6',
          background: 'rgba(59, 130, 246, 0.08)',
          borderRadius: 2,
          pointerEvents: 'none',
          zIndex: 50,
        }} />
      )}

      {/* Tooltip */}
      {tooltipBlock && !isDragging && (
        <div
          style={{
            position: 'fixed',
            left: Math.min(tooltipPos.x, window.innerWidth - 200),
            top: tooltipPos.y,
            background: '#fff',
            border: '1px solid #e2e8f0',
            borderRadius: 8,
            padding: '8px 12px',
            boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
            pointerEvents: 'none',
            zIndex: 100,
            minWidth: 140,
            maxWidth: 200,
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 600, color: '#1e293b', marginBottom: 4 }}>
            {tooltipBlock.charName}
          </div>
          <div style={{ fontSize: 10, color: '#64748b', lineHeight: 1.5 }}>
            {(['directness', 'warmth', 'humor', 'politeness', 'formality', 'certainty', 'complexity', 'intensity'] as const).map(axis => (
              <div key={axis} style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>{axis}</span>
                <span>{((tooltipBlock.tone as any)[axis] * 100).toFixed(0)}%</span>
              </div>
            ))}
          </div>
          <div style={{
            marginTop: 6, height: 4, borderRadius: 2,
            background: tooltipBlock.color,
          }} />
        </div>
      )}
    </div>
  );
};
