/**
 * Main watercolor canvas — Canvas 2D + DOM text overlay.
 * Light theme. Handles scroll, keyboard shortcuts.
 * Emits/receives scroll sync events with Panel A (editor).
 *
 * Uses ResizeObserver for both width and height tracking.
 * Column layout: blocks placed in character swimlanes.
 */

import React, { useRef, useEffect, useLayoutEffect, useCallback, useMemo, useState, memo } from 'react';
import { useStore } from '../../store';
import { useWatercolorStore } from './lib/watercolorStore';
import { useDiffReviewStore } from '../../store/diffReviewStore';
import { computeLayout, computeAllLayout, type LayoutBlock } from './lib/layoutEngine';
import { renderCanvas } from './lib/watercolorEffects';
import { detectInconsistencies, computeCharacterBaseTones } from './lib/inconsistencyDetector';
import { TextOverlay } from './TextOverlay';
import { BrushCursor } from './BrushCursor';
import { useCursorStyle } from '../../hooks/useCursorStyle';

const EMPTY_BLOCKS: never[] = [];

interface Props {
  onAllBlocksChange: (blocks: LayoutBlock[], totalH: number, inconsistentIds: Set<string>) => void;
}

export const WatercolorCanvas: React.FC<Props> = memo(({ onAllBlocksChange }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const isSyncingRef = useRef(false);

  // Track container dimensions via state (ResizeObserver-driven)
  const [containerWidth, setContainerWidth] = useState(600);
  const [containerHeight, setContainerHeight] = useState(600);

  // Main store
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const characters = useStore(s => s.novel.characters);
  const blocks = scene?.blocks ?? EMPTY_BLOCKS;

  // Watercolor store
  const wCharacters = useWatercolorStore(s => s.wCharacters);
  const blockTones = useWatercolorStore(s => s.blockTones);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);
  const hoveredBlockId = useWatercolorStore(s => s.hoveredBlockId);
  const viewportY = useWatercolorStore(s => s.viewportY);
  const viewportHeight = useWatercolorStore(s => s.viewportHeight);
  const setViewportY = useWatercolorStore(s => s.setViewportY);
  const setViewportHeight = useWatercolorStore(s => s.setViewportHeight);
  const initFromBlocks = useWatercolorStore(s => s.initFromBlocks);
  const activeTool = useWatercolorStore(s => s.activeTool);

  // Diff review store - for layout adjustment when pending changes exist
  const pendingChanges = useDiffReviewStore(s => s.pendingChanges);
  const pendingBlockIds = useMemo(
    () => new Set(Object.keys(pendingChanges)),
    [pendingChanges]
  );

  // Init block tones + characters on scene load
  useEffect(() => {
    if (blocks.length > 0) {
      initFromBlocks(blocks, characters);
    }
  }, [blocks, characters, initFromBlocks]);

  // Measure container (both width & height)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new ResizeObserver(entries => {
      for (const e of entries) {
        const { width, height } = e.contentRect;
        setContainerWidth(Math.round(width));
        setContainerHeight(Math.round(height));
        setViewportHeight(Math.round(height));
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, [setViewportHeight]);

  // Layout: visible blocks with column positions
  const { visibleBlocks, totalHeight, columns } = useMemo(
    () => computeLayout(blocks, wCharacters, blockTones, containerWidth, pendingBlockIds),
    [blocks, wCharacters, blockTones, containerWidth, pendingBlockIds],
  );

  // All blocks layout for minimap
  const allBlocks = useMemo(
    () => computeAllLayout(blocks, wCharacters, blockTones, containerWidth),
    [blocks, wCharacters, blockTones, containerWidth],
  );

  // Inconsistency detection
  const inconsistentIds = useMemo(() => {
    const blocksWithTone = allBlocks.map(b => ({
      id: b.id, speakerId: b.speakerId, type: b.type, tone: b.tone,
    }));
    const baseTones = computeCharacterBaseTones(blocksWithTone);
    const issues = detectInconsistencies(blocksWithTone, baseTones);
    return new Set(issues.map(i => i.blockId));
  }, [allBlocks]);

  // Propagate to parent for minimap
  const allTotalH = useMemo(() =>
    allBlocks.length > 0
      ? allBlocks[allBlocks.length - 1].layout.y + allBlocks[allBlocks.length - 1].layout.height + 40
      : 400,
    [allBlocks],
  );

  const lastPropagated = useRef<{ b: LayoutBlock[]; h: number; ids: Set<string> } | null>(null);
  useEffect(() => {
    const last = lastPropagated.current;
    if (last && last.b === allBlocks && last.h === allTotalH && last.ids === inconsistentIds) return;
    lastPropagated.current = { b: allBlocks, h: allTotalH, ids: inconsistentIds };
    onAllBlocksChange(allBlocks, allTotalH, inconsistentIds);
  }, [allBlocks, allTotalH, inconsistentIds, onAllBlocksChange]);

  // Canvas rendering — use useLayoutEffect for synchronous DOM/Canvas sync
  // This ensures canvas renders in the same frame as DOM text overlay
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    renderCanvas(ctx, visibleBlocks, containerWidth, viewportY, containerHeight,
      selectedBlockIds, hoveredBlockId, columns, pendingBlockIds);
  }, [visibleBlocks, containerWidth, containerHeight, viewportY, selectedBlockIds, hoveredBlockId, columns, blockTones, pendingBlockIds]);

  // Force sync after mount and when blocks/tones/pending change
  // This ensures canvas/text overlay are always aligned
  const prevBlocksRef = useRef<string>('');
  const prevTonesRef = useRef<string>('');
  const prevPendingRef = useRef<string>('');

  useEffect(() => {
    // Create a signature of current state
    const blocksSignature = blocks.map(b => `${b.id}:${b.text.length}`).join('|');
    const tonesSignature = Object.keys(blockTones).length.toString();
    const pendingSignature = Array.from(pendingBlockIds).sort().join(',');

    // Skip if nothing changed
    if (blocksSignature === prevBlocksRef.current &&
        tonesSignature === prevTonesRef.current &&
        pendingSignature === prevPendingRef.current) {
      return;
    }

    prevBlocksRef.current = blocksSignature;
    prevTonesRef.current = tonesSignature;
    prevPendingRef.current = pendingSignature;

    // Force canvas re-render by triggering a layout recalculation
    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: false });
      if (!ctx) return;

      // Re-render canvas to sync with updated layout
      renderCanvas(ctx, visibleBlocks, containerWidth, viewportY, containerHeight,
        selectedBlockIds, hoveredBlockId, columns, pendingBlockIds);
    });
  }, [blocks, blockTones, pendingBlockIds, visibleBlocks, containerWidth, viewportY, containerHeight, selectedBlockIds, hoveredBlockId, columns]);

  // Initial mount sync — small delay to let DOM settle
  useEffect(() => {
    const timer = setTimeout(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: false });
      if (!ctx) return;
      renderCanvas(ctx, visibleBlocks, containerWidth, viewportY, containerHeight,
        selectedBlockIds, hoveredBlockId, columns, pendingBlockIds);
    }, 50);
    return () => clearTimeout(timer);
  }, []); // Only on mount

  // Listen for force-canvas-sync event (triggered when accepting/rejecting changes)
  useEffect(() => {
    const handleForceSync = () => {
      // Small delay to ensure state has updated
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const ctx = canvas.getContext('2d', { willReadFrequently: false });
          if (!ctx) return;
          // Re-compute layout with latest data and re-render
          const latestBlocks = useStore.getState().novel.scenes[useStore.getState().activeSceneIndex]?.blocks ?? [];
          const latestTones = useWatercolorStore.getState().blockTones;
          const latestChars = useWatercolorStore.getState().wCharacters;
          const latestPendingIds = new Set(Object.keys(useDiffReviewStore.getState().pendingChanges));
          const { visibleBlocks: newVisibleBlocks, columns: newColumns } = computeLayout(
            latestBlocks, latestChars, latestTones, containerWidth, latestPendingIds
          );
          renderCanvas(ctx, newVisibleBlocks, containerWidth, viewportY, containerHeight,
            selectedBlockIds, hoveredBlockId, newColumns, latestPendingIds);
        });
      });
    };

    window.addEventListener('force-canvas-sync', handleForceSync);
    return () => window.removeEventListener('force-canvas-sync', handleForceSync);
  }, [containerWidth, viewportY, containerHeight, selectedBlockIds, hoveredBlockId]);

  // ── Scroll sync: emit to Panel A ──
  const emitScrollSync = useCallback((newY: number) => {
    const maxScroll = Math.max(1, totalHeight - containerHeight);
    const ratio = Math.max(0, Math.min(1, newY / maxScroll));
    window.dispatchEvent(new CustomEvent('panel-scroll-sync', {
      detail: { ratio, source: 'watercolor' },
    }));
  }, [totalHeight, containerHeight]);

  // ── Scroll sync: receive from Panel A ──
  useEffect(() => {
    const handleSyncEvent = (e: Event) => {
      const { ratio, source } = (e as CustomEvent).detail;
      if (source === 'watercolor') return;
      const maxScroll = Math.max(0, totalHeight - containerHeight);
      const targetY = ratio * maxScroll;
      if (Math.abs(viewportY - targetY) < 2) return;
      isSyncingRef.current = true;
      setViewportY(targetY);
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { isSyncingRef.current = false; });
      });
    };
    window.addEventListener('panel-scroll-sync', handleSyncEvent);
    return () => window.removeEventListener('panel-scroll-sync', handleSyncEvent);
  }, [totalHeight, containerHeight, viewportY, setViewportY]);

  // Scroll (wheel)
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.stopPropagation();
    if (isSyncingRef.current) return;
    const maxScroll = Math.max(0, totalHeight - containerHeight);
    const newY = Math.max(0, Math.min(maxScroll, viewportY + e.deltaY));
    setViewportY(newY);
    emitScrollSync(newY);
  }, [viewportY, totalHeight, containerHeight, setViewportY, emitScrollSync]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable) return;

      if (e.key === 'b' || e.key === 'B') useWatercolorStore.getState().setActiveTool('brush');
      if (e.key === 'i' || e.key === 'I') useWatercolorStore.getState().setActiveTool('spoid');
      if (e.key === 's' || e.key === 'S') useWatercolorStore.getState().setActiveTool('sponge');
      if (e.key === 't' || e.key === 'T') useWatercolorStore.getState().setActiveTool('stencil');
      if (e.key === 'm' || e.key === 'M') useWatercolorStore.getState().setActiveTool('mask');
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        e.preventDefault();
        const ws = useWatercolorStore.getState();
        if (e.shiftKey) {
          if (ws.textRedoStack.length > 0) ws.textRedo();
          else ws.redo();
        } else {
          if (ws.textUndoStack.length > 0) ws.textUndo();
          else ws.undo();
        }
      }
      if (e.key === 'Escape') useWatercolorStore.getState().clearSelection();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Apply custom cursor based on active tool
  useCursorStyle(containerRef);

  return (
    <div
      ref={containerRef}
      style={{
        position: 'absolute', inset: 0,
        background: '#fafbfc',
        overflow: 'hidden',
      }}
      onWheel={handleWheel}
    >
      {/* Canvas layer */}
      <canvas
        ref={canvasRef}
        style={{
          position: 'absolute', top: 0, left: 0,
          width: containerWidth, height: containerHeight,
          display: 'block', pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {/* Text overlay */}
      <TextOverlay
        visibleBlocks={visibleBlocks}
        viewportY={viewportY}
        viewportHeight={containerHeight}
        canvasWidth={containerWidth}
      />

      {/* Brush cursor (for spoid/sponge effects) */}
      {(activeTool === 'spoid' || activeTool === 'sponge') && (
        <BrushCursorTracker />
      )}
    </div>
  );
});

/** Tracks mouse position for brush cursor */
function BrushCursorTracker() {
  const [pos, setPos] = React.useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      setPos({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('mousemove', handleMove);
    return () => window.removeEventListener('mousemove', handleMove);
  }, []);

  return <BrushCursor pos={pos} active={true} />;
}
