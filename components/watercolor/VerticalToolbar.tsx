/**
 * VerticalToolbar — Photoshop-style vertical tool panel (Light Mode).
 *
 * Positioned at top-right of the editor panel.
 * Light theme matching reference design.
 * Brush has a small triangle for flyout sub-panel.
 * Undo/Redo at the bottom, separated by divider.
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useWatercolorStore, type ToolId } from './lib/watercolorStore';
import {
  Paintbrush, Pipette,
  MousePointer2,
  Undo2, Redo2,
  GripVertical,
} from 'lucide-react';
import { PERSPECTIVE_INFO, NARRATIVE_LAYER_CONFIG, PERSPECTIVE_TO_LAYER } from '../../constants/narrativeBrushes';
import type { NarrativePerspective } from '../../constants/narrativeBrushes';
import { toneToHex } from './lib/toneToColor';
import { drawNarrativeLinePreview, drawWatercolorRulerPreview } from '../shared/drawNarrativeBrushPreview';

/** Custom sponge icon — rounded porous block with water drops */
const SpongeIcon: React.FC<{ size?: number; strokeWidth?: number }> = ({ size = 17, strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="5" width="18" height="12" rx="3" />
    <circle cx="7.5" cy="9.5" r="1.2" />
    <circle cx="12" cy="8.5" r="1" />
    <circle cx="16.5" cy="9.5" r="1.1" />
    <circle cx="9" cy="13" r="1.3" />
    <circle cx="14" cy="13.5" r="1" />
    <circle cx="18" cy="13" r="0.8" />
    <line x1="8" y1="19" x2="8" y2="21" />
    <line x1="12" y1="18" x2="12" y2="21" />
    <line x1="16" y1="19" x2="16" y2="21" />
  </svg>
);

/** Custom stamp icon for stamp tool */
const StampIcon: React.FC<{ size?: number; strokeWidth?: number }> = ({ size = 17, strokeWidth = 1.8 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
    {/* Bulb handle */}
    <circle cx="12" cy="6.5" r="4.2" />
    {/* Neck lines */}
    <line x1="9.8" y1="10.2" x2="10" y2="14" />
    <line x1="14.2" y1="10.2" x2="14" y2="14" />
    {/* Neck block */}
    <rect x="10" y="14" width="4" height="3" rx="1" />
    {/* Stamp body */}
    <rect x="3" y="17" width="18" height="5.5" rx="2" />
    {/* Ink pad line */}
    <line x1="3.5" y1="20.5" x2="20.5" y2="20.5" />
  </svg>
);

/**
 * Tool definitions — mapped to match the reference image layout.
 * hasSub: shows a small v-triangle indicating a flyout sub-panel.
 */
const TOOLS: {
  id: ToolId;
  icon: React.FC<any>;
  label: string;
  key: string;
  hasSub?: boolean;
}[] = [
  { id: 'cursor',  icon: MousePointer2, label: 'Select',  key: 'V' },
  { id: 'brush',   icon: Paintbrush,    label: 'Brush',   key: 'B', hasSub: true },
  { id: 'spoid',   icon: Pipette,       label: 'Spoid',   key: 'I' },
  { id: 'sponge',  icon: SpongeIcon,    label: 'Sponge',  key: 'S' },
  { id: 'stencil', icon: StampIcon,     label: 'Stamp',   key: 'T', hasSub: true },
];

const PERSPECTIVES: NarrativePerspective[] = [
  'first_person_protagonist',
  'first_person_observer',
];

// Brush preview cell for flyout — stroke line + label, clearly shows thick/fine + solid/dashed
const BrushPreviewCell: React.FC<{
  perspective: NarrativePerspective;
  isActive: boolean;
  color: string;
  onClick: () => void;
}> = ({ perspective, isActive, color, onClick }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const info = PERSPECTIVE_INFO[perspective];
  const layerType = PERSPECTIVE_TO_LAYER[perspective];
  const config = NARRATIVE_LAYER_CONFIG[layerType];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const W = 48, H = 14;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    if (perspective === 'omniscient_author') {
      drawWatercolorRulerPreview(ctx, W, H, color);
      return;
    }

    drawNarrativeLinePreview(ctx, W, H, color, config);
  }, [color, config, layerType]);

  // Detailed tooltip
  const tooltipMap: Record<NarrativePerspective, string> = {
    first_person_protagonist: '1P Protagonist — thick continuous stroke (I/me + direct experience)',
    first_person_observer: '1P Observer — thick intermittent stroke (I + observing others)',
    omniscient_author: 'Omniscient Author — fine solid line (all characters\' inner thoughts)',
    third_person_observer: '3P Observer — fine dashed line (external observation only)',
  };

  return (
    <button
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '5px 8px',
        borderRadius: 5,
        border: isActive ? '1.5px solid #0284c7' : '1px solid transparent',
        background: isActive ? '#e0f2fe' : 'transparent',
        cursor: 'pointer',
        width: '100%',
        transition: 'all 0.1s',
      }}
      title={tooltipMap[perspective]}
      onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = '#f1f5f9'; }}
      onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
    >
      <canvas ref={canvasRef} style={{ width: 48, height: 14, borderRadius: 3, flexShrink: 0 }} />
      <span style={{
        fontSize: 10,
        color: isActive ? '#0284c7' : '#57534e',
        fontWeight: isActive ? 600 : 400,
        whiteSpace: 'nowrap',
      }}>
        {info.labelKr}
      </span>
    </button>
  );
};

const STORAGE_KEY = 'verticalToolbarPosition';

export const VerticalToolbar: React.FC<{
  onUndo?: () => void;
  onRedo?: () => void;
  isStatic?: boolean;
}> = ({ onUndo, onRedo, isStatic = false }) => {
  const activeTool = useWatercolorStore(s => s.activeTool);
  const setActiveTool = useWatercolorStore(s => s.setActiveTool);
  const activeBrushType = useWatercolorStore(s => s.activeBrushType);
  const setActiveBrushType = useWatercolorStore(s => s.setActiveBrushType);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const waterAmount = useWatercolorStore(s => s.waterAmount);
  const undoStack = useWatercolorStore(s => s.undoStack);
  const redoStack = useWatercolorStore(s => s.redoStack);
  const toneUndo = useWatercolorStore(s => s.undo);
  const toneRedo = useWatercolorStore(s => s.redo);
  const textUndoStack = useWatercolorStore(s => s.textUndoStack);
  const textRedoStack = useWatercolorStore(s => s.textRedoStack);

  const canUndo = textUndoStack.length > 0 || undoStack.length > 0;
  const canRedo = textRedoStack.length > 0 || redoStack.length > 0;
  const handleUndo = useCallback(() => {
    if (onUndo) { onUndo(); return; }
    if (textUndoStack.length > 0) useWatercolorStore.getState().textUndo();
    else toneUndo();
  }, [textUndoStack.length, toneUndo, onUndo]);
  const handleRedo = useCallback(() => {
    if (onRedo) { onRedo(); return; }
    if (textRedoStack.length > 0) useWatercolorStore.getState().textRedo();
    else toneRedo();
  }, [textRedoStack.length, toneRedo, onRedo]);

  const [flyoutToolId, setFlyoutToolId] = useState<string | null>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Drag position state (localStorage persisted)
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 20, y: 200 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOffset = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Load saved position on mount — clamp to current viewport
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          const clampedX = Math.max(0, Math.min(window.innerWidth - 70, parsed.x));
          const clampedY = Math.max(0, Math.min(window.innerHeight - 100, parsed.y));
          setPosition({ x: clampedX, y: clampedY });
        }
      }
    } catch {}
  }, []);

  // Save position to localStorage
  const savePosition = useCallback((pos: { x: number; y: number }) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(pos));
    } catch {}
  }, []);

  // Drag handlers
  const handleDragStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
    dragOffset.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  }, [position]);

  useEffect(() => {
    if (!isDragging) return;

    let latestPosition = position;

    const handleMouseMove = (e: MouseEvent) => {
      const newX = e.clientX - dragOffset.current.x;
      const newY = e.clientY - dragOffset.current.y;
      // Clamp within viewport
      const clampedX = Math.max(0, Math.min(window.innerWidth - 70, newX));
      const clampedY = Math.max(0, Math.min(window.innerHeight - 100, newY));
      latestPosition = { x: clampedX, y: clampedY };
      setPosition(latestPosition);
    };

    const handleMouseUp = () => {
      setIsDragging(false);
      savePosition(latestPosition);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, position, savePosition]);

  const brushColor = toneToHex(brushTone, waterAmount);

  // Close flyout on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (
        flyoutToolId &&
        flyoutRef.current &&
        !flyoutRef.current.contains(e.target as Node) &&
        toolbarRef.current &&
        !toolbarRef.current.contains(e.target as Node)
      ) {
        setFlyoutToolId(null);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [flyoutToolId]);

  const handleToolClick = useCallback((id: ToolId) => {
    setActiveTool(id);
    setFlyoutToolId(null);
  }, [setActiveTool]);

  const handleSubTriangleClick = useCallback((e: React.MouseEvent, toolId: string) => {
    e.stopPropagation();
    setFlyoutToolId(prev => prev === toolId ? null : toolId);
  }, []);

  return (
    <div
      ref={toolbarRef}
      data-tour="toolbar"
      style={{
        position: isStatic ? 'relative' : 'fixed',
        left: isStatic ? 0 : position.x,
        top: isStatic ? 0 : position.y,
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        padding: 6,
        borderRadius: 14,
        background: '#ffffff',
        border: '1px solid #e5e5e5',
        boxShadow: isDragging ? '0 4px 20px rgba(0,0,0,0.15)' : '0 1px 8px rgba(0,0,0,0.08)',
        zIndex: isStatic ? 1 : 9990,
        userSelect: 'none',
        transition: isDragging ? 'none' : 'box-shadow 0.2s',
        alignSelf: isStatic ? 'flex-start' : undefined,
        height: isStatic ? 'fit-content' : undefined,
      }}
    >
      {/* Drag handle - only show when not static */}
      {!isStatic && (
        <div
          onMouseDown={handleDragStart}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: isDragging ? 'grabbing' : 'grab',
            padding: '4px 0',
            marginBottom: 2,
            borderRadius: 8,
            color: '#a8a29e',
            transition: 'background 0.15s, color 0.15s',
          }}
          onMouseEnter={e => { e.currentTarget.style.background = '#f5f5f4'; e.currentTarget.style.color = '#78716c'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#a8a29e'; }}
          title="Drag to move"
        >
          <GripVertical size={16} strokeWidth={1.8} />
        </div>
      )}
      {/* Tool buttons */}
      {TOOLS.map((t, idx) => {
        const Icon = t.icon;
        const isActive = activeTool === t.id;

        return (
          <div key={t.id} style={{ position: 'relative' }}>
            <button
              onClick={() => handleToolClick(t.id)}
              title={`${t.label} (${t.key})`}
              style={{
                width: 52,
                height: 52,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 9,
                border: 'none',
                cursor: 'pointer',
                background: isActive ? '#e0f2fe' : 'transparent',
                color: isActive ? '#0284c7' : '#78716c',
                transition: 'all 0.12s',
                position: 'relative',
              }}
              onMouseEnter={e => { if (!isActive) e.currentTarget.style.background = '#f5f5f4'; }}
              onMouseLeave={e => { if (!isActive) e.currentTarget.style.background = 'transparent'; }}
            >
              <Icon size={24} strokeWidth={1.6} />
              {/* Sub-panel triangle indicator */}
              {t.hasSub && (
                <span
                  onClick={(e) => handleSubTriangleClick(e, t.id)}
                  style={{
                    position: 'absolute',
                    bottom: 4,
                    left: 4,
                    fontSize: 9,
                    lineHeight: 1,
                    color: isActive ? '#0284c7' : '#a8a29e',
                    cursor: 'pointer',
                  }}
                >
                  &#9662;
                </span>
              )}
            </button>
            {/* Shortcut number label */}
            <span style={{
              position: 'absolute',
              bottom: 3,
              right: 4,
              fontSize: 10,
              color: '#c4c0bc',
              lineHeight: 1,
              pointerEvents: 'none',
            }}>
              {idx + 1}
            </span>
          </div>
        );
      })}

      {/* Separator */}
      <div style={{ height: 1, background: '#e5e5e5', margin: '4px 8px' }} />

      {/* Undo */}
      <button
        onClick={handleUndo}
        disabled={!canUndo}
        title="Undo (Ctrl+Z)"
        style={{
          width: 52, height: 46,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', borderRadius: 9,
          cursor: canUndo ? 'pointer' : 'default',
          background: 'none',
          color: canUndo ? '#78716c' : '#d6d3d1',
          transition: 'color 0.1s',
        }}
        onMouseEnter={e => { if (canUndo) e.currentTarget.style.background = '#f5f5f4'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
      >
        <Undo2 size={21} strokeWidth={1.6} />
      </button>

      {/* Redo */}
      <button
        onClick={handleRedo}
        disabled={!canRedo}
        title="Redo (Ctrl+Shift+Z)"
        style={{
          width: 52, height: 46,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', borderRadius: 9,
          cursor: canRedo ? 'pointer' : 'default',
          background: 'none',
          color: canRedo ? '#78716c' : '#d6d3d1',
          transition: 'color 0.1s',
        }}
        onMouseEnter={e => { if (canRedo) e.currentTarget.style.background = '#f5f5f4'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
      >
        <Redo2 size={21} strokeWidth={1.6} />
      </button>

      {/* Brush flyout sub-panel */}
      {flyoutToolId === 'brush' && (
        <div
          ref={flyoutRef}
          style={{
            position: 'absolute',
            top: 0,
            left: '100%',
            marginLeft: 8,
            padding: 10,
            borderRadius: 12,
            background: '#ffffff',
            border: '1px solid #e5e5e5',
            boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
            minWidth: 160,
            zIndex: 9991,
          }}
        >
          <div style={{
            fontSize: 9,
            fontWeight: 700,
            color: '#a8a29e',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: 6,
            paddingLeft: 4,
          }}>
            Brush Presets
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {PERSPECTIVES.map(p => (
              <BrushPreviewCell
                key={p}
                perspective={p}
                isActive={activeBrushType === p}
                color={brushColor}
                onClick={() => {
                  setActiveBrushType(p);
                  setFlyoutToolId(null);
                }}
              />
            ))}
          </div>
        </div>
      )}

      {/* Stencil flyout (placeholder) */}
      {flyoutToolId === 'stencil' && (
        <div
          ref={flyoutRef}
          style={{
            position: 'absolute',
            top: 52 * 4,
            left: '100%',
            marginLeft: 8,
            padding: 12,
            borderRadius: 12,
            background: '#ffffff',
            border: '1px solid #e5e5e5',
            boxShadow: '0 4px 16px rgba(0,0,0,0.1)',
            minWidth: 120,
            zIndex: 9991,
          }}
        >
          <div style={{
            fontSize: 9,
            fontWeight: 700,
            color: '#a8a29e',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: 4,
          }}>
            Stencil Options
          </div>
          <div style={{ fontSize: 11, color: '#78716c' }}>
            Select text to create stencil patterns
          </div>
        </div>
      )}
    </div>
  );
};
