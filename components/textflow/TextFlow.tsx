import React, { useCallback, useMemo, useRef, useState, useEffect } from 'react';
import { useStore } from '../../store';
import { ContentBlock, Character, ActiveTool } from '../../types';
import { hexToHSL } from '../../utils/ribbonColors';
import { TextFlowHeader } from './TextFlowHeader';
import { RibbonWeaveOverlay } from './RibbonWeaveOverlay';
import { ConnectorLines } from '../shared/ConnectorLines';
import { useScrollSync, useZoomSync, emitZoomSync } from '../../hooks/useScrollSync';
import { MousePointer2, Paintbrush, Pipette, Eraser, Wand2, MoveHorizontal } from 'lucide-react';

// ── Types ──

interface ColumnDef {
  id: string;
  name: string;
  color: string;
  hue: number;
}

// ── Zoom helper ──

function remap(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
  const t = (value - inMin) / (inMax - inMin);
  return outMin + Math.max(0, Math.min(1, t)) * (outMax - outMin);
}

function getZoomCssVars(zoom: number): Record<string, string> {
  return {
    '--narration-opacity': String(Math.max(0, Math.min(1, remap(zoom, 0.3, 0.6, 1, 0)))),
    '--narration-max-height': zoom > 0.7 ? '0px' : 'none',
    '--font-size': `${remap(zoom, 0, 1, 14, 4)}px`,
    '--line-height': String(remap(zoom, 0, 1, 1.8, 0.3)),
    '--highlight-alpha-boost': String(remap(zoom, 0, 0.4, 1, 2.5)),
    '--highlight-border-radius': `${remap(zoom, 0, 0.5, 3, 12)}px`,
    '--dialogue-min-height': `${remap(zoom, 0, 0.3, 0, 6)}px`,
    '--lane-width': `${remap(zoom, 0, 1, 2, 20)}px`,
    '--lane-opacity': String(remap(zoom, 0, 0.5, 0.15, 0.5)),
    '--textflow-zoom': String(zoom),
  };
}

// ── Hue blend ──

function blendHue(hueA: number, hueB: number, ratio: number): number {
  let diff = hueB - hueA;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return (hueA + diff * ratio + 360) % 360;
}

// ── Highlight style for dialogue ──

function getDialogueHighlight(
  speaker: ColumnDef,
  listener: ColumnDef | null,
  block: ContentBlock,
  alphaBoost: number,
): React.CSSProperties {
  const intensity = (block.attributes.intensity ?? 5) / 10;
  const consistency = (block.attributes.consistencyScore ?? 80) / 100;
  const saturation = 30 + intensity * 40;
  const baseAlpha = (0.12 + consistency * 0.18) * alphaBoost;

  if (listener) {
    const speakerColor = `hsla(${speaker.hue}, ${saturation}%, 65%, ${baseAlpha})`;
    const blended = blendHue(speaker.hue, listener.hue, 0.25);
    const blendedColor = `hsla(${blended}, ${saturation}%, 65%, ${baseAlpha * 0.7})`;
    return { background: `linear-gradient(90deg, ${speakerColor} 0%, ${speakerColor} 60%, ${blendedColor} 100%)` };
  }

  return {
    background: `hsla(${speaker.hue}, ${25 + intensity * 30}%, 70%, ${0.15 * alphaBoost})`,
  };
}

// ── Stable empty array ──
const EMPTY_BLOCKS: never[] = [];

const TOOLS: { id: ActiveTool; icon: any; tip: string }[] = [
  { id: 'cursor', icon: MousePointer2, tip: 'Select' },
  { id: 'brush', icon: Paintbrush, tip: 'Brush' },
  { id: 'eyedropper', icon: Pipette, tip: 'Eyedropper' },
  { id: 'smudge', icon: Eraser, tip: 'Smudge' },
  { id: 'wand', icon: Wand2, tip: 'Wand' },
  { id: 'resize', icon: MoveHorizontal, tip: 'Resize' },
];

// ══════════════════════════════════════════
// ── Main Component ──
// ══════════════════════════════════════════

export function TextFlow() {
  // ── Store state ──
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const blocks = scene?.blocks ?? EMPTY_BLOCKS;
  const characters = useStore(s => s.novel.characters);
  const zoom = useStore(s => s.textFlowZoom);
  const setZoom = useStore(s => s.setTextFlowZoom);
  const activeTool = useStore(s => s.activeTool);
  const selectedIds = useStore(s => s.selectedDialogueIds);
  const selectDialogue = useStore(s => s.selectDialogue);
  const toggleDialogueSelection = useStore(s => s.toggleDialogueSelection);
  const updateBlockText = useStore(s => s.updateBlockText);
  const tonePickerVisible = useStore(s => s.tonePickerVisible);
  const tonePickerThumbRect = useStore(s => s.tonePickerThumbRect);
  const activeToneParams = useStore(s => s.activeToneParams);
  const applyActiveToneToDialogue = useStore(s => s.applyActiveToneToDialogue);
  const smudgeDialogues = useStore(s => s.smudgeDialogues);
  const autoSelectInconsistent = useStore(s => s.autoSelectInconsistent);
  const processingBlockIds = useStore(s => s.processingBlockIds);
  const novel = useStore(s => s.novel);
  const setActiveTool = useStore(s => s.setActiveTool);
  const setTonePickerVisible = useStore(s => s.setTonePickerVisible);

  // ── Refs & tool state ──
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const scrollCallbackRef = useCallback((el: HTMLDivElement | null) => { setScrollEl(el); }, []);
  const containerRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => { containerRef.current = scrollEl; }, [scrollEl]);
  // Bidirectional scroll + zoom sync with EditorPanel (Panel A)
  useScrollSync(scrollEl, 'textflow');
  useZoomSync('textflow');
  const [isPainting, setIsPainting] = useState(false);
  const paintedIdsRef = useRef<Set<string>>(new Set());
  const [brushPos, setBrushPos] = useState<{ x: number; y: number } | null>(null);
  const [smudgeFrom, setSmudgeFrom] = useState<string | null>(null);

  // ── Marquee drag-select state ──
  const [marquee, setMarquee] = useState<{ startX: number; startY: number; curX: number; curY: number } | null>(null);
  const marqueeRef = useRef(false); // true while dragging marquee

  // ══════════════════════════════════════
  // ── Column computation ──
  // ══════════════════════════════════════

  const columns = useMemo((): ColumnDef[] => {
    const speakerIds = new Set<string>();
    for (const b of blocks) {
      if (b.type === 'dialogue' && b.speakerId) speakerIds.add(b.speakerId);
    }
    const cols: ColumnDef[] = [
      { id: '_narrator', name: 'Narrator', color: '#94a3b8', hue: 210 },
    ];
    for (const c of characters) {
      if (speakerIds.has(c.id)) {
        const [hue] = hexToHSL(c.color);
        cols.push({ id: c.id, name: c.name, color: c.color, hue });
      }
    }
    return cols;
  }, [blocks, characters]);

  // Map block → column index
  const getColIndex = useCallback(
    (block: ContentBlock) => {
      if (block.type !== 'dialogue' || !block.speakerId) return 0;
      const idx = columns.findIndex(c => c.id === block.speakerId);
      return idx >= 0 ? idx : 0;
    },
    [columns],
  );

  // Find listener for a dialogue block
  const getListener = useCallback(
    (blockId: string): ColumnDef | null => {
      const idx = blocks.findIndex(b => b.id === blockId);
      if (idx < 0) return null;
      const speakerId = blocks[idx].speakerId;
      for (const offset of [-1, 1, -2, 2]) {
        const neighbor = blocks[idx + offset];
        if (neighbor?.type === 'dialogue' && neighbor.speakerId && neighbor.speakerId !== speakerId) {
          const col = columns.find(c => c.id === neighbor.speakerId);
          if (col) return col;
        }
      }
      return null;
    },
    [blocks, columns],
  );

  // ══════════════════════════════════════
  // ── Tool handlers ──
  // ══════════════════════════════════════

  const handleBlockClick = useCallback(
    (e: React.MouseEvent, blockId: string) => {
      e.stopPropagation();
      switch (activeTool) {
        case 'cursor':
          if (e.shiftKey) toggleDialogueSelection(blockId, true);
          else selectDialogue(blockId);
          break;
        case 'eyedropper':
          selectDialogue(blockId);
          break;
        case 'smudge':
          if (!smudgeFrom) { setSmudgeFrom(blockId); selectDialogue(blockId); }
          else { smudgeDialogues(smudgeFrom, blockId); setSmudgeFrom(null); }
          break;
        case 'wand': {
          const block = blocks.find(b => b.id === blockId);
          if (block?.speakerId) autoSelectInconsistent(block.speakerId);
          break;
        }
        case 'brush':
          applyActiveToneToDialogue(blockId);
          break;
      }
    },
    [activeTool, smudgeFrom, blocks, selectDialogue, toggleDialogueSelection, applyActiveToneToDialogue, smudgeDialogues, autoSelectInconsistent],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (activeTool === 'brush') {
        setIsPainting(true);
        paintedIdsRef.current.clear();
        return;
      }
      // Marquee drag-select for cursor tool (only on background, not on dialogue blocks)
      if (activeTool === 'cursor') {
        const target = e.target as HTMLElement;
        const isDialogue = target.closest('[data-block-type="dialogue"]');
        if (!isDialogue) {
          marqueeRef.current = true;
          setMarquee({ startX: e.clientX, startY: e.clientY, curX: e.clientX, curY: e.clientY });
        }
      }
    },
    [activeTool],
  );

  // Marquee hit-test helper
  const computeMarqueeSelection = useCallback(
    (rect: { x: number; y: number; w: number; h: number }) => {
      const container = containerRef.current;
      if (!container) return;
      const els = container.querySelectorAll('[data-block-type="dialogue"]');
      const ids: string[] = [];
      els.forEach(el => {
        const elRect = el.getBoundingClientRect();
        // Check intersection
        if (
          elRect.left < rect.x + rect.w &&
          elRect.right > rect.x &&
          elRect.top < rect.y + rect.h &&
          elRect.bottom > rect.y
        ) {
          const id = el.getAttribute('data-block-id');
          if (id) ids.push(id);
        }
      });
      // Update store selection
      if (ids.length > 0) {
        // Set first as selected, all as multi-selected
        const store = useStore.getState();
        useStore.setState({
          selectedDialogueId: ids[0],
          selectedDialogueIds: ids,
        });
      }
    },
    [],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (activeTool === 'brush') setBrushPos({ x: e.clientX, y: e.clientY });
      if (isPainting && activeTool === 'brush') {
        const target = e.target as HTMLElement;
        const el = target.closest('[data-block-type="dialogue"]');
        const blockId = el?.getAttribute('data-block-id');
        if (blockId && !paintedIdsRef.current.has(blockId)) {
          paintedIdsRef.current.add(blockId);
          applyActiveToneToDialogue(blockId);
        }
        return;
      }
      // Marquee drag
      if (marqueeRef.current && marquee) {
        setMarquee(prev => prev ? { ...prev, curX: e.clientX, curY: e.clientY } : null);
        const x = Math.min(marquee.startX, e.clientX);
        const y = Math.min(marquee.startY, e.clientY);
        const w = Math.abs(e.clientX - marquee.startX);
        const h = Math.abs(e.clientY - marquee.startY);
        if (w > 5 || h > 5) computeMarqueeSelection({ x, y, w, h });
      }
    },
    [isPainting, activeTool, applyActiveToneToDialogue, marquee, computeMarqueeSelection],
  );

  const handleMouseUp = useCallback(() => {
    setIsPainting(false);
    paintedIdsRef.current.clear();
    marqueeRef.current = false;
    setMarquee(null);
  }, []);

  const handleMouseLeave = useCallback(() => {
    setBrushPos(null);
    setIsPainting(false);
    marqueeRef.current = false;
    setMarquee(null);
  }, []);

  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const delta = e.deltaY > 0 ? 0.05 : -0.05;
        setZoom(Math.max(0, Math.min(1, zoom + delta)));
        emitZoomSync(delta, 'textflow');
      }
    },
    [zoom, setZoom],
  );

  // ── Inline edit ──
  const handleBlur = useCallback(
    (blockId: string, e: React.FocusEvent<HTMLSpanElement>) => {
      const newText = e.currentTarget.textContent || '';
      const block = blocks.find(b => b.id === blockId);
      if (block && block.text !== newText) updateBlockText(blockId, newText);
    },
    [blocks, updateBlockText],
  );

  // ── Connector targets ──
  const [connectorTargets, setConnectorTargets] = useState<DOMRect[]>([]);
  useEffect(() => {
    if (!tonePickerVisible || selectedIds.length === 0) { setConnectorTargets([]); return; }
    const rects: DOMRect[] = [];
    for (const id of selectedIds.slice(0, 5)) {
      const el = document.querySelector(`[data-block-id="${id}"][data-block-type="dialogue"]`);
      if (el) rects.push(el.getBoundingClientRect());
    }
    setConnectorTargets(rects);
  }, [tonePickerVisible, selectedIds, blocks]);

  // ── Cursor ──
  const cursorStyle = useMemo(() => {
    switch (activeTool) {
      case 'brush': return 'crosshair';
      case 'eyedropper': return 'copy';
      case 'smudge': return 'grab';
      case 'wand': return 'cell';
      case 'resize': return 'ns-resize';
      default: return 'default';
    }
  }, [activeTool]);

  const cssVars = getZoomCssVars(zoom);
  const hasContent = novel.scenes.length > 0 && blocks.length > 0;

  // ══════════════════════════════════════
  // ── Render ──
  // ══════════════════════════════════════

  if (!hasContent) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400" style={{ fontSize: 14 }}>
        <div className="text-center">
          <p>Load a sample or upload a file to begin.</p>
          <p style={{ fontSize: 12, marginTop: 4 }}>Use the left panel to load content.</p>
        </div>
      </div>
    );
  }

  const colCount = columns.length;
  const alphaBoost = parseFloat(cssVars['--highlight-alpha-boost']);

  return (
    <div className="h-full flex flex-col overflow-hidden" style={{ position: 'relative' }}>
        <TextFlowHeader />

        {/* Floating tool strip */}
        <div style={{
          position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', zIndex: 20,
          display: 'flex', flexDirection: 'column', gap: 1,
          background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 8,
          padding: 3, boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
        }}>
          {TOOLS.map(t => {
            const Icon = t.icon;
            const isActive = activeTool === t.id;
            return (
              <button
                key={t.id}
                onClick={() => { setActiveTool(t.id); setTonePickerVisible(t.id === 'brush'); }}
                title={t.tip}
                style={{
                  width: 28, height: 28,
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 5, border: 'none', cursor: 'pointer',
                  background: isActive ? '#eff6ff' : 'transparent',
                  color: isActive ? '#2563eb' : '#64748b',
                  transition: 'all 0.1s',
                }}
              >
                <Icon size={15} />
              </button>
            );
          })}
        </div>

        <div
          ref={scrollCallbackRef}
          className="flex-1 overflow-auto textflow-scroll-container"
          style={{
            ...cssVars,
            position: 'relative',
            cursor: cursorStyle,
            background: '#ffffff',
          } as React.CSSProperties}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
        >
          {/* ── Grid ── */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${colCount}, minmax(100px, 1fr))`,
              gap: 0,
              minHeight: '100%',
              padding: '0 8px 24px',
            }}
          >
            {/* ── Column Headers (sticky) ── */}
            {columns.map((col, ci) => (
              <div
                key={`hdr-${col.id}`}
                style={{
                  gridRow: 1,
                  gridColumn: ci + 1,
                  position: 'sticky',
                  top: 0,
                  zIndex: 10,
                  background: '#ffffff',
                  borderBottom: `2px solid ${col.color}`,
                  padding: '8px 8px 6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 12,
                  fontWeight: 600,
                  color: '#374151',
                }}
              >
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: col.color, flexShrink: 0 }} />
                {col.name}
              </div>
            ))}

            {/* ── Block Rows ── */}
            {blocks.map((block, bi) => {
              const activeCol = getColIndex(block);
              const isHeading = block.type === 'heading';
              const gridRow = bi + 2; // row 1 = headers

              // Heading spans all columns
              if (isHeading) {
                return (
                  <div
                    key={block.id}
                    style={{
                      gridRow,
                      gridColumn: `1 / ${colCount + 1}`,
                      borderBottom: '1px solid #e5e7eb',
                      padding: '10px 8px 4px',
                      fontSize: 'calc(var(--font-size, 14px) * 1.1)',
                      fontWeight: 600,
                      color: '#1f2937',
                      transition: 'font-size 0.3s ease',
                    }}
                  >
                    {block.text}
                  </div>
                );
              }

              const isDialogue = block.type === 'dialogue';
              const speakerCol = isDialogue ? columns[activeCol] : null;
              const listener = isDialogue ? getListener(block.id) : null;
              const isSelected = selectedIds.includes(block.id);
              const isProcessing = processingBlockIds.includes(block.id);
              const selectedIndex = isSelected ? selectedIds.indexOf(block.id) : -1;

              return (
                <React.Fragment key={block.id}>
                  {columns.map((col, ci) => {
                    // ── Active cell: contains text ──
                    if (ci === activeCol) {
                      const highlightStyle = isDialogue && speakerCol
                        ? getDialogueHighlight(speakerCol, listener, block, alphaBoost)
                        : {};

                      const waveVars = isDialogue && speakerCol ? {
                        '--speaker-color-alpha': `hsla(${speakerCol.hue}, 55%, 65%, 0.25)`,
                        '--speaker-color-alpha-light': `hsla(${speakerCol.hue}, 55%, 75%, 0.15)`,
                        '--speaker-color-border': `hsla(${speakerCol.hue}, 60%, 55%, 0.5)`,
                        '--wave-delay': isSelected ? `${selectedIndex * 0.15}s` : '0s',
                      } : {};

                      return (
                        <div
                          key={`${block.id}-${col.id}`}
                          data-block-id={block.id}
                          data-block-type={block.type}
                          data-speaker-id={block.speakerId || ''}
                          className={[
                            isDialogue ? 'dialogue-block' : '',
                            isSelected ? 'dialogue-selected' : '',
                            isProcessing ? 'dialogue-processing' : '',
                          ].filter(Boolean).join(' ')}
                          style={{
                            gridRow,
                            gridColumn: ci + 1,
                            ...highlightStyle,
                            ...waveVars,
                            padding: isDialogue ? '8px 8px' : '3px 8px',
                            marginTop: isDialogue ? 4 : 0,
                            marginBottom: isDialogue ? 4 : 0,
                            fontSize: 'var(--font-size, 14px)',
                            lineHeight: 'var(--line-height, 1.8)',
                            opacity: isDialogue ? 1 : 'var(--narration-opacity, 1)',
                            maxHeight: isDialogue ? 'none' : 'var(--narration-max-height, none)',
                            overflow: 'hidden',
                            color: isDialogue ? '#1f2937' : '#6b7280',
                            borderRadius: 'var(--highlight-border-radius, 3px)',
                            minHeight: isDialogue ? 'var(--dialogue-min-height, 0px)' : undefined,
                            transition: 'all 0.3s ease',
                            position: 'relative',
                            cursor: isDialogue ? cursorStyle : 'text',
                          } as React.CSSProperties}
                          onClick={isDialogue ? (e) => handleBlockClick(e, block.id) : undefined}
                        >
                          <span
                            contentEditable={activeTool === 'cursor' && !isProcessing}
                            suppressContentEditableWarning
                            onBlur={(e) => handleBlur(block.id, e)}
                            style={{ outline: 'none', display: 'inline', whiteSpace: 'pre-wrap' }}
                          >
                            {block.text}
                          </span>
                        </div>
                      );
                    }

                    // ── Lane cell: thin vertical line ──
                    return (
                      <div
                        key={`${block.id}-${col.id}`}
                        style={{
                          gridRow,
                          gridColumn: ci + 1,
                          display: 'flex',
                          justifyContent: 'center',
                          alignItems: 'stretch',
                          padding: '0',
                          minHeight: isDialogue ? 'var(--dialogue-min-height, 0px)' : undefined,
                          opacity: isDialogue ? 1 : 'var(--narration-opacity, 1)',
                          maxHeight: isDialogue ? 'none' : 'var(--narration-max-height, none)',
                          overflow: 'hidden',
                          transition: 'all 0.3s ease',
                        } as React.CSSProperties}
                      >
                        <div
                          style={{
                            width: 'var(--lane-width, 2px)',
                            background: col.color,
                            opacity: 'var(--lane-opacity, 0.15)',
                            borderRadius: 1,
                            transition: 'width 0.3s ease, opacity 0.3s ease',
                          } as React.CSSProperties}
                        />
                      </div>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>

          {/* SVG ribbon weave overlay */}
          <RibbonWeaveOverlay />

          {/* Brush cursor */}
          {activeTool === 'brush' && brushPos && (
            <div
              style={{
                position: 'fixed',
                left: brushPos.x - 16,
                top: brushPos.y - 16,
                width: 32, height: 32,
                borderRadius: '50%',
                border: `2px solid ${activeToneParams.color}`,
                background: `${activeToneParams.color}22`,
                pointerEvents: 'none',
                zIndex: 100,
                boxShadow: `0 0 12px ${activeToneParams.color}44`,
              }}
            />
          )}

          {/* Smudge indicator */}
          {activeTool === 'smudge' && smudgeFrom && (
            <div style={{
              position: 'fixed', top: 8, right: 8,
              background: '#f3e8ff', color: '#7c3aed',
              fontSize: 11, padding: '4px 10px', borderRadius: 8,
              border: '1px solid #c4b5fd', zIndex: 100,
            }}>
              Click second dialogue to smudge
            </div>
          )}

          {/* Marquee selection rectangle */}
          {marquee && (Math.abs(marquee.curX - marquee.startX) > 5 || Math.abs(marquee.curY - marquee.startY) > 5) && (
            <div
              style={{
                position: 'fixed',
                left: Math.min(marquee.startX, marquee.curX),
                top: Math.min(marquee.startY, marquee.curY),
                width: Math.abs(marquee.curX - marquee.startX),
                height: Math.abs(marquee.curY - marquee.startY),
                border: '1.5px dashed #6366f1',
                background: 'rgba(99, 102, 241, 0.08)',
                borderRadius: 3,
                pointerEvents: 'none',
                zIndex: 200,
              }}
            />
          )}
        </div>

      {/* Connector lines */}
      {tonePickerVisible && tonePickerThumbRect && connectorTargets.length > 0 && (
        <ConnectorLines fromRect={tonePickerThumbRect} toRects={connectorTargets} color={activeToneParams.color} show={true} />
      )}

      {/* Global CSS */}
      <style>{`
        .dialogue-selected { position: relative; z-index: 1; }
        .dialogue-selected::before {
          content: ''; position: absolute;
          top: -2px; left: -4px; right: -4px; bottom: -2px;
          border-radius: 4px;
          background: linear-gradient(90deg,
            var(--speaker-color-alpha) 0%, var(--speaker-color-alpha-light) 25%,
            var(--speaker-color-alpha) 50%, var(--speaker-color-alpha-light) 75%,
            var(--speaker-color-alpha) 100%);
          background-size: 200% 100%;
          animation: wave-shimmer 3s ease-in-out infinite;
          animation-delay: var(--wave-delay, 0s);
          z-index: -1; pointer-events: none;
        }
        .dialogue-selected::after {
          content: ''; position: absolute;
          top: -2px; left: -4px; right: -4px; bottom: -2px;
          border-radius: 4px;
          border: 1.5px solid var(--speaker-color-border);
          opacity: 0.6;
          animation: wave-border 3s ease-in-out infinite;
          animation-delay: var(--wave-delay, 0s);
          pointer-events: none;
        }
        @keyframes wave-shimmer {
          0%   { background-position: 0% 50%; }
          50%  { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes wave-border {
          0%   { transform: translateY(0px); }
          25%  { transform: translateY(-0.5px); }
          50%  { transform: translateY(0.5px); }
          75%  { transform: translateY(-0.3px); }
          100% { transform: translateY(0px); }
        }
        .dialogue-processing {
          animation: processing-shimmer 1.5s ease-in-out infinite;
        }
        @keyframes processing-shimmer {
          0% { opacity: 1; } 50% { opacity: 0.5; } 100% { opacity: 1; }
        }
        @keyframes shrinkOut {
          from { transform: scaleX(1); opacity: 0.6; }
          to   { transform: scaleX(0); opacity: 0; }
        }
        @keyframes growIn {
          from { transform: scaleX(0); opacity: 0; }
          to   { transform: scaleX(1); opacity: 1; }
        }
      `}</style>
    </div>
  );
}
