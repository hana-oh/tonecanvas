/**
 * Canvas toolbar — 4 tools + brush settings + undo/redo.
 * Dark theme.
 */

import React, { useState, useCallback } from 'react';
import { useWatercolorStore, type ToolId } from './lib/watercolorStore';
import {
  Paintbrush, Pipette, Droplets, Droplet,
  Undo2, Redo2, Download,
} from 'lucide-react';

const StampIcon: React.FC<{ size?: number }> = ({ size = 15 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="6.5" r="4.2" />
    <line x1="9.8" y1="10.2" x2="10" y2="14" />
    <line x1="14.2" y1="10.2" x2="14" y2="14" />
    <rect x="10" y="14" width="4" height="3" rx="1" />
    <rect x="3" y="17" width="18" height="5.5" rx="2" />
    <line x1="3.5" y1="20.5" x2="20.5" y2="20.5" />
  </svg>
);

const TOOLS: { id: ToolId; icon: React.FC<any>; label: string; key: string }[] = [
  { id: 'brush',   icon: Paintbrush, label: 'Brush',   key: 'B' },
  { id: 'spoid',   icon: Pipette,    label: 'Spoid',   key: 'I' },
  { id: 'sponge',  icon: Droplets,   label: 'Sponge',  key: 'S' },
  { id: 'stencil', icon: StampIcon,   label: 'Stamp',   key: 'T' },
  { id: 'mask',    icon: Droplet,    label: 'Mask',    key: 'M' },
];

export const CanvasToolbar: React.FC = () => {
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);

  const handleExport = useCallback(async () => {
    const { exportWatercolorPNGs } = await import('../../lib/exportWatercolorPNGs');
    setExportProgress({ done: 0, total: 20 });
    await exportWatercolorPNGs((done, total) => setExportProgress({ done, total }));
    setExportProgress(null);
  }, []);

  const activeTool = useWatercolorStore(s => s.activeTool);
  const setActiveTool = useWatercolorStore(s => s.setActiveTool);
  const brushSize = useWatercolorStore(s => s.brushSize);
  const setBrushSize = useWatercolorStore(s => s.setBrushSize);
  const brushOpacity = useWatercolorStore(s => s.brushOpacity);
  const setBrushOpacity = useWatercolorStore(s => s.setBrushOpacity);
  const undoStack = useWatercolorStore(s => s.undoStack);
  const redoStack = useWatercolorStore(s => s.redoStack);
  const undo = useWatercolorStore(s => s.undo);
  const redo = useWatercolorStore(s => s.redo);

  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6,
      padding: '6px 12px', borderBottom: '1px solid rgba(148,163,184,0.15)',
      background: '#0f172a', flexShrink: 0, minHeight: 44,
    }}>
      {/* Tool buttons */}
      <div style={{
        display: 'flex', gap: 1,
        background: 'rgba(30,41,59,0.8)', borderRadius: 6, padding: 2,
      }}>
        {TOOLS.map(t => {
          const Icon = t.icon;
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(t.id)}
              title={`${t.label} (${t.key})`}
              style={{
                width: 32, height: 30,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 4, border: 'none', cursor: 'pointer',
                background: active ? 'rgba(56,189,248,0.15)' : 'transparent',
                color: active ? '#38bdf8' : '#94a3b8',
                transition: 'all 0.1s',
              }}
            >
              <Icon size={15} />
            </button>
          );
        })}
      </div>

      {/* Separator */}
      <div style={{ width: 1, height: 20, background: 'rgba(148,163,184,0.15)' }} />

      {/* Size slider */}
      {(activeTool === 'brush' || activeTool === 'sponge') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: 10, color: '#64748b', width: 26 }}>Size</span>
          <input
            type="range" min="10" max="100" value={brushSize}
            onChange={e => setBrushSize(+e.target.value)}
            style={{ width: 60, accentColor: '#38bdf8' }}
          />
          <span style={{ fontSize: 10, color: '#64748b', width: 22, textAlign: 'right' }}>
            {brushSize}
          </span>
        </div>
      )}

      {/* Opacity slider */}
      {(activeTool === 'brush' || activeTool === 'sponge') && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <span style={{ fontSize: 10, color: '#64748b', width: 26 }}>Opa</span>
          <input
            type="range" min="10" max="100" value={Math.round(brushOpacity * 100)}
            onChange={e => setBrushOpacity(+e.target.value / 100)}
            style={{ width: 60, accentColor: '#38bdf8' }}
          />
          <span style={{ fontSize: 10, color: '#64748b', width: 28, textAlign: 'right' }}>
            {(brushOpacity * 100).toFixed(0)}%
          </span>
        </div>
      )}

      {/* Spacer */}
      <div style={{ flex: 1 }} />

      {/* Export overlays as PNG */}
      <button
        onClick={handleExport}
        disabled={!!exportProgress}
        title="Export watercolor overlays as PNG"
        style={{
          height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5,
          padding: '0 8px',
          border: '1px solid rgba(148,163,184,0.2)', borderRadius: 4, cursor: exportProgress ? 'default' : 'pointer',
          background: exportProgress ? 'rgba(56,189,248,0.08)' : 'none',
          color: exportProgress ? '#38bdf8' : '#94a3b8',
          fontSize: 10,
          transition: 'all 0.15s',
        }}
      >
        <Download size={13} />
        <span>{exportProgress ? `${exportProgress.done}/${exportProgress.total}` : 'Export PNG'}</span>
      </button>

      {/* Separator */}
      <div style={{ width: 1, height: 20, background: 'rgba(148,163,184,0.15)' }} />

      {/* Undo / Redo */}
      <button
        onClick={undo}
        disabled={undoStack.length === 0}
        title="Undo (Ctrl+Z)"
        style={{
          width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', borderRadius: 4, cursor: undoStack.length > 0 ? 'pointer' : 'default',
          background: 'none', color: undoStack.length > 0 ? '#94a3b8' : '#334155',
        }}
      >
        <Undo2 size={14} />
      </button>
      <button
        onClick={redo}
        disabled={redoStack.length === 0}
        title="Redo (Ctrl+Shift+Z)"
        style={{
          width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
          border: 'none', borderRadius: 4, cursor: redoStack.length > 0 ? 'pointer' : 'default',
          background: 'none', color: redoStack.length > 0 ? '#94a3b8' : '#334155',
        }}
      >
        <Redo2 size={14} />
      </button>
    </div>
  );
};
