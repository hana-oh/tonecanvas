/**
 * WatercolorPanel — Panel B (center).
 *
 * Column-based character swimlane layout:
 * - Header bar with character column headers + eye toggle per layer
 * - WatercolorCanvas fills remaining space
 * - Minimap overlay in the bottom-right corner (2x taller)
 */

import React, { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { WatercolorCanvas } from './WatercolorCanvas';
import { Minimap } from './Minimap';
import { useStore } from '../../store';
import { useWatercolorStore } from './lib/watercolorStore';
import { computeColumns, type ColumnInfo } from './lib/layoutEngine';
import type { LayoutBlock } from './lib/layoutEngine';
import { getCharacterEmoji } from './lib/characterEmoji';
import { Eye, EyeOff } from 'lucide-react';

const MINIMAP_W = 140;

export const WatercolorPanel: React.FC = () => {
  const [allBlocks, setAllBlocks] = useState<LayoutBlock[]>([]);
  const [totalHeight, setTotalHeight] = useState(400);
  const [inconsistentIds, setInconsistentIds] = useState<Set<string>>(new Set());
  const [panelWidth, setPanelWidth] = useState(600);
  const panelRef = useRef<HTMLDivElement>(null);

  // Main store — characters for emoji lookup
  const characters = useStore(s => s.novel.characters);

  // Watercolor store — characters + visibility
  const wCharacters = useWatercolorStore(s => s.wCharacters);
  const toggleCharacterVisibility = useWatercolorStore(s => s.toggleCharacterVisibility);

  // Measure panel width for column header alignment
  useEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const obs = new ResizeObserver(entries => {
      for (const e of entries) {
        setPanelWidth(Math.round(e.contentRect.width));
      }
    });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Compute columns for header alignment
  const columns = useMemo(
    () => computeColumns(wCharacters, panelWidth),
    [wCharacters, panelWidth],
  );

  const handleAllBlocksChange = useCallback(
    (blocks: LayoutBlock[], h: number, ids: Set<string>) => {
      setAllBlocks(prev => prev === blocks ? prev : blocks);
      setTotalHeight(prev => prev === h ? prev : h);
      setInconsistentIds(prev => prev === ids ? prev : ids);
    },
    [],
  );

  return (
    <div
      ref={panelRef}
      style={{
        position: 'relative',
        width: '100%', height: '100%',
        background: '#fafbfc',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* ── Column header bar with layer toggles ── */}
      {wCharacters.length > 0 && (
        <div style={{
          display: 'flex',
          flexShrink: 0,
          borderBottom: '1px solid #e2e8f0',
          background: '#fff',
          height: 32,
          alignItems: 'stretch',
          zIndex: 10,
        }}>
          {wCharacters.map(c => {
            // Find matching column (only visible characters have columns)
            const col = columns.find(col => col.charId === c.id);

            if (!c.visible) {
              // Hidden character: render as compact chip
              return (
                <div
                  key={c.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                    padding: '0 6px',
                    opacity: 0.4,
                    cursor: 'pointer',
                    flexShrink: 0,
                    borderRight: '1px solid #f1f5f9',
                    transition: 'opacity 0.15s',
                  }}
                  onClick={() => toggleCharacterVisibility(c.id)}
                  title={`Show ${c.name}`}
                >
                  <EyeOff size={11} color="#94a3b8" />
                  <span style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                    {getCharacterEmoji(c.id, characters)}
                  </span>
                  <span style={{ fontSize: 10, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                    {c.name}
                  </span>
                </div>
              );
            }

            // Visible character: render as column header
            return (
              <div
                key={c.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 5,
                  flex: col ? undefined : 1,
                  width: col ? col.width : undefined,
                  minWidth: 40,
                  borderRight: '1px solid #f1f5f9',
                  cursor: 'default',
                  transition: 'width 0.2s',
                }}
              >
                <button
                  onClick={() => toggleCharacterVisibility(c.id)}
                  title={`Hide ${c.name}`}
                  style={{
                    width: 18, height: 18,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                    color: '#64748b', flexShrink: 0,
                  }}
                >
                  <Eye size={12} />
                </button>
                <span style={{ fontSize: 12, flexShrink: 0 }}>
                  {getCharacterEmoji(c.id, characters)}
                </span>
                <span style={{
                  fontSize: 11, fontWeight: 500, color: '#475569',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {c.name}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Canvas area — fills remaining space ── */}
      <div style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        <WatercolorCanvas onAllBlocksChange={handleAllBlocksChange} />

        {/* Minimap overlay — bottom right */}
        <div style={{
          position: 'absolute',
          bottom: 12, right: 12,
          width: MINIMAP_W,
          borderRadius: 8,
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(0,0,0,0.08)',
          border: '1px solid #e2e8f0',
          background: '#f8fafc',
          zIndex: 20,
        }}>
          <Minimap
            allBlocks={allBlocks}
            totalHeight={totalHeight}
            width={MINIMAP_W}
            inconsistentIds={inconsistentIds}
            sourceWidth={panelWidth}
          />
        </div>
      </div>
    </div>
  );
};
