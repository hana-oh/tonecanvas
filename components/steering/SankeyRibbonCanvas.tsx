/**
 * Sankey Ribbon Canvas - Textoshop-inspired Dialogue Flow Visualization
 *
 * 핵심 원칙: 색상이 곧 정보 (Color IS the information)
 * - Hue = Character + Listener shift
 * - Saturation = Tone intensity
 * - Opacity = Consistency score
 */

import React, { useState, useRef, useMemo, useCallback, useLayoutEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useStore } from '../../store';
import { Character, ContentBlock, RibbonZoomLevel } from '../../types';
import { ZoomIn, ZoomOut, Layers } from 'lucide-react';
import { getRibbonColor, getRibbonShadowFilter } from '../../utils/ribbonColors';
import { TextDiff } from '../shared/TextDiff';
import { SelectionBoundingBox } from '../shared/SelectionBoundingBox';
import { FlyingDot } from '../shared/FlyingDot';
import { ConnectorLines } from '../shared/ConnectorLines';

// ────────────────────────────────────────────────────────────────────────────
// 레이아웃 상수
// ────────────────────────────────────────────────────────────────────────────

const BLOCK_HEIGHT: Record<RibbonZoomLevel, number> = { 1: 28, 2: 72, 3: 140 };
const RIBBON_ACTIVE_WIDTH: Record<RibbonZoomLevel, number> = { 1: 20, 2: 36, 3: 52 };
const RIBBON_IDLE_WIDTH: Record<RibbonZoomLevel, number> = { 1: 6, 2: 10, 3: 12 };
const TOP_PADDING = 60;

// ────────────────────────────────────────────────────────────────────────────
// SVG Path 빌더
// ────────────────────────────────────────────────────────────────────────────

interface RibbonPoint {
  y: number;
  leftEdge: number;
  rightEdge: number;
  color: string;
  blockId: string;
}

/**
 * Build smooth SVG path for ribbon segment
 * Uses cubic bezier curves for natural flow
 */
function buildRibbonPath(points: RibbonPoint[]): { path: string; color: string; blockId: string }[] {
  if (points.length < 2) return [];

  const segments: { path: string; color: string; blockId: string }[] = [];

  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];

    const vertDist = p2.y - p1.y;
    const ctrlDist = vertDist * 0.65; // Smooth control points

    // Left edge: top to bottom
    const leftPath = `M ${p1.leftEdge},${p1.y} C ${p1.leftEdge},${p1.y + ctrlDist} ${p2.leftEdge},${p2.y - ctrlDist} ${p2.leftEdge},${p2.y}`;

    // Right edge: bottom to top
    const rightPath = `L ${p2.rightEdge},${p2.y} C ${p2.rightEdge},${p2.y - ctrlDist} ${p1.rightEdge},${p1.y + ctrlDist} ${p1.rightEdge},${p1.y}`;

    segments.push({
      path: `${leftPath} ${rightPath} Z`,
      color: p2.color,
      blockId: p2.blockId,
    });
  }

  return segments;
}

// ────────────────────────────────────────────────────────────────────────────
// Main Component
// ────────────────────────────────────────────────────────────────────────────

export const SankeyRibbonCanvas: React.FC = () => {
  const {
    novel,
    activeSceneIndex,
    selectedDialogueId,
    selectDialogue,
    processingBlockIds,
    activeTool,
    ribbonZoomLevel,
    setRibbonZoomLevel,
    setFocusedBlock,
    updateBlockText,
    applyActiveToneToDialogue,
    setActiveToneParams,
    activeToneParams,
    smudgeDialogues,
    autoSelectInconsistent,
    tonePickerVisible,
    tonePickerThumbRect,
    selectedDialogueIds,
  } = useStore();

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(800);

  // ── Tool States ─────────────────────────────────────────────────────────
  const [isPainting, setIsPainting] = useState(false);
  const [paintedIds, setPaintedIds] = useState<Set<string>>(new Set());
  const [brushCursorPos, setBrushCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [hoverBlockId, setHoverBlockId] = useState<string | null>(null);
  const [smudgeFrom, setSmudgeFrom] = useState<string | null>(null);
  const [smudgeTo, setSmudgeTo] = useState<string | null>(null);
  const [selectedNodeElements, setSelectedNodeElements] = useState<HTMLElement[]>([]);
  const [flyingDot, setFlyingDot] = useState<{
    show: boolean;
    color: string;
    fromRect: DOMRect | null;
    toRect: DOMRect | null;
  }>({ show: false, color: '#000', fromRect: null, toRect: null });

  const scene = novel.scenes[activeSceneIndex];
  const allBlocks = useMemo(() => scene?.blocks || [], [scene]);
  const characters = useMemo(() => novel.characters, [novel.characters]);

  // ── Canvas width measurement ────────────────────────────────────────────
  useLayoutEffect(() => {
    if (!containerRef.current) return;
    const obs = new ResizeObserver(entries => {
      for (const e of entries) {
        setCanvasWidth(e.contentRect.width);
      }
    });
    obs.observe(containerRef.current);
    setCanvasWidth(containerRef.current.offsetWidth);
    return () => obs.disconnect();
  }, []);

  // ── Lane X positions ────────────────────────────────────────────────────
  const getLaneX = useCallback((charIndex: number): number => {
    const n = characters.length;
    if (n === 0) return canvasWidth / 2;
    return ((charIndex + 1) * canvasWidth) / (n + 1);
  }, [characters.length, canvasWidth]);

  // ── Character index map ─────────────────────────────────────────────────
  const charIndexMap = useMemo(() => {
    const map: Record<string, number> = {};
    characters.forEach((c, i) => { map[c.id] = i; });
    return map;
  }, [characters]);

  // ── Find listener for dialogue ──────────────────────────────────────────
  const getListener = useCallback((blockIndex: number): Character | null => {
    const currentBlock = allBlocks[blockIndex];
    if (!currentBlock || currentBlock.type !== 'dialogue') return null;

    // Look for adjacent dialogue from different character
    for (let offset of [-1, 1, -2, 2]) {
      const idx = blockIndex + offset;
      if (idx >= 0 && idx < allBlocks.length) {
        const otherBlock = allBlocks[idx];
        if (otherBlock.type === 'dialogue' && otherBlock.speakerId !== currentBlock.speakerId) {
          return characters.find(c => c.id === otherBlock.speakerId) || null;
        }
      }
    }
    return null;
  }, [allBlocks, characters]);

  // ── Ribbon data calculation ─────────────────────────────────────────────
  const blockHeight = BLOCK_HEIGHT[ribbonZoomLevel];
  const ribbonData = useMemo(() => {
    const activeW = RIBBON_ACTIVE_WIDTH[ribbonZoomLevel];
    const idleW = RIBBON_IDLE_WIDTH[ribbonZoomLevel];

    return characters.map((char, charIndex) => {
      const x = getLaneX(charIndex);
      const points: RibbonPoint[] = [];

      allBlocks.forEach((block, blockIndex) => {
        const y = TOP_PADDING + blockIndex * blockHeight + blockHeight / 2;
        const isSpeaker = block.speakerId === char.id;
        const width = isSpeaker ? activeW : idleW;

        // Get color using new encoding system
        const listener = isSpeaker ? getListener(blockIndex) : null;
        const consistencyScore = block.attributes?.consistencyScore || 100;
        const color = getRibbonColor(char, block, listener, consistencyScore);

        points.push({
          y,
          leftEdge: x - width / 2,
          rightEdge: x + width / 2,
          color,
          blockId: block.id,
        });
      });

      return {
        character: char,
        charIndex,
        x,
        segments: buildRibbonPath(points),
      };
    });
  }, [characters, allBlocks, ribbonZoomLevel, blockHeight, getLaneX, getListener]);

  const totalHeight = TOP_PADDING + allBlocks.length * blockHeight + 100;

  // ── Interaction Arcs (Weaving visualization) ────────────────────────────
  const weavingArcs = useMemo(() => {
    const arcs: Array<{
      path: string;
      fromCharId: string;
      toCharId: string;
      y: number;
      color1: string;
      color2: string;
    }> = [];

    for (let i = 0; i < allBlocks.length - 1; i++) {
      const curr = allBlocks[i];
      const next = allBlocks[i + 1];

      if (
        curr.type === 'dialogue' &&
        next.type === 'dialogue' &&
        curr.speakerId &&
        next.speakerId &&
        curr.speakerId !== next.speakerId
      ) {
        const ci1 = charIndexMap[curr.speakerId];
        const ci2 = charIndexMap[next.speakerId];

        if (ci1 !== undefined && ci2 !== undefined) {
          const x1 = getLaneX(ci1);
          const x2 = getLaneX(ci2);
          const y1 = TOP_PADDING + i * blockHeight + blockHeight / 2;
          const y2 = TOP_PADDING + (i + 1) * blockHeight + blockHeight / 2;
          const midY = (y1 + y2) / 2;

          const path = `M ${x1},${y1} C ${x1},${midY} ${x2},${midY} ${x2},${y2}`;

          arcs.push({
            path,
            fromCharId: curr.speakerId,
            toCharId: next.speakerId,
            y: y1,
            color1: characters[ci1].color,
            color2: characters[ci2].color,
          });
        }
      }
    }

    return arcs;
  }, [allBlocks, charIndexMap, getLaneX, blockHeight, characters]);

  // ── Tool Handlers ───────────────────────────────────────────────────────

  const handleNodeClick = useCallback((blockId: string) => {
    if (activeTool === 'cursor') {
      selectDialogue(blockId);
      setFocusedBlock(blockId);
    } else if (activeTool === 'brush' && !isPainting) {
      // Single click apply
      applyActiveToneToDialogue(blockId);
      setPaintedIds(prev => new Set(prev).add(blockId));
    } else if (activeTool === 'eyedropper') {
      // Extract tone from this dialogue
      const block = allBlocks.find(b => b.id === blockId);
      const nodeElement = document.querySelector(`[data-block-id="${blockId}"]`) as HTMLElement;
      const tonePickerElement = document.querySelector('.tone-picker-2d canvas') as HTMLElement;

      if (block && nodeElement && tonePickerElement) {
        // Animate analyzing effect
        nodeElement.classList.add('analyzing');

        // Generate tone parameters (simple estimation for now)
        const intensity = Math.min(10, (block.text?.length || 0) / 10);
        const newTone = {
          axis1: Math.random() * 100,
          axis2: Math.random() * 100,
          axis3: intensity * 10,
          color: `rgb(${Math.round(Math.random() * 255)}, ${Math.round(Math.random() * 255)}, ${Math.round(Math.random() * 255)})`
        };

        // Trigger flying dot animation
        setFlyingDot({
          show: true,
          color: newTone.color,
          fromRect: nodeElement.getBoundingClientRect(),
          toRect: tonePickerElement.getBoundingClientRect(),
        });

        // Update tone after animation delay
        setTimeout(() => {
          setActiveToneParams(newTone);
          nodeElement.classList.remove('analyzing');
        }, 600);
      }
    } else if (activeTool === 'smudge') {
      // Smudge tool: click two adjacent blocks to blend
      if (!smudgeFrom) {
        setSmudgeFrom(blockId);
      } else {
        setSmudgeTo(blockId);
        // Apply smudge
        smudgeDialogues(smudgeFrom, blockId);
        // Reset
        setTimeout(() => {
          setSmudgeFrom(null);
          setSmudgeTo(null);
        }, 500);
      }
    } else if (activeTool === 'wand') {
      // Magic Wand: select all inconsistent dialogues for this character
      const block = allBlocks.find(b => b.id === blockId);
      if (block && block.speakerId) {
        autoSelectInconsistent(block.speakerId);
      }
    }
  }, [activeTool, selectDialogue, setFocusedBlock, applyActiveToneToDialogue, allBlocks, setActiveToneParams, isPainting, smudgeFrom, smudgeDialogues, autoSelectInconsistent]);

  const handleMouseDown = useCallback((e: React.MouseEvent, blockId: string) => {
    if (activeTool === 'brush') {
      setIsPainting(true);
      setPaintedIds(new Set([blockId]));
      applyActiveToneToDialogue(blockId);
    }
  }, [activeTool, applyActiveToneToDialogue]);

  const handleMouseEnter = useCallback((blockId: string) => {
    setHoverBlockId(blockId);
    if (isPainting && activeTool === 'brush' && !paintedIds.has(blockId)) {
      applyActiveToneToDialogue(blockId);
      setPaintedIds(prev => new Set(prev).add(blockId));
    }
  }, [isPainting, activeTool, paintedIds, applyActiveToneToDialogue]);

  const handleMouseUp = useCallback(() => {
    if (isPainting) {
      setIsPainting(false);
      // Clear painted set after short delay
      setTimeout(() => setPaintedIds(new Set()), 1000);
    }
  }, [isPainting]);

  const handleContainerMouseMove = useCallback((e: React.MouseEvent) => {
    if (activeTool === 'brush' && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setBrushCursorPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    }
  }, [activeTool]);

  const handleContainerMouseLeave = useCallback(() => {
    setBrushCursorPos(null);
  }, []);

  // ── Render ──────────────────────────────────────────────────────────────

  if (!scene) {
    return (
      <div className="h-full flex items-center justify-center text-slate-400">
        No scene loaded
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col bg-slate-50 overflow-hidden" onMouseUp={handleMouseUp}>
      {/* Header */}
      <div className="h-14 border-b border-slate-200 flex items-center px-6 justify-between bg-white shadow-sm shrink-0">
        <div className="flex items-center gap-4">
          <h2 className="font-semibold text-slate-800">Dialogue Ribbons</h2>
          {/* Character Legend */}
          <div className="flex gap-2">
            {characters.map(char => (
              <div key={char.id} className="flex items-center gap-1.5 text-xs">
                <div
                  className="w-3 h-3 rounded-full shadow-sm"
                  style={{ backgroundColor: char.color }}
                />
                <span className="text-slate-600">{char.name}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="flex items-center gap-1 bg-slate-100 rounded-lg p-1">
          <button
            onClick={() => setRibbonZoomLevel(1)}
            className={`p-1.5 rounded-md transition-colors ${
              ribbonZoomLevel === 1 ? 'bg-white shadow-sm' : 'text-slate-400 hover:text-slate-600'
            }`}
            title="Bird's Eye"
          >
            <Layers size={14} />
          </button>
          <button
            onClick={() => setRibbonZoomLevel(Math.max(1, ribbonZoomLevel - 1) as RibbonZoomLevel)}
            className="p-1.5 text-slate-400 hover:text-slate-600"
          >
            <ZoomOut size={14} />
          </button>
          <span className="text-xs font-mono w-4 text-center">{ribbonZoomLevel}</span>
          <button
            onClick={() => setRibbonZoomLevel(Math.min(3, ribbonZoomLevel + 1) as RibbonZoomLevel)}
            className="p-1.5 text-slate-400 hover:text-slate-600"
          >
            <ZoomIn size={14} />
          </button>
        </div>
      </div>

      {/* Ribbon Canvas */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto relative"
        onMouseMove={handleContainerMouseMove}
        onMouseLeave={handleContainerMouseLeave}
        style={{
          cursor:
            activeTool === 'brush' ? 'none' : // Hide default cursor for custom brush
            activeTool === 'eyedropper' ? 'cell' :
            activeTool === 'smudge' ? 'pointer' :
            activeTool === 'wand' ? 'pointer' :
            activeTool === 'resize' ? 'col-resize' :
            'default'
        }}
      >
        <div className="relative" style={{ height: totalHeight }}>
          {/* SVG Ribbons Layer */}
          <svg
            ref={svgRef}
            className="absolute inset-0 pointer-events-none"
            style={{ width: '100%', height: totalHeight }}
          >
            <defs>
              {/* Shadow filter for ribbon depth */}
              <filter id="ribbon-shadow">
                <feGaussianBlur in="SourceAlpha" stdDeviation="2" />
                <feOffset dx="0" dy="1" result="offsetblur" />
                <feComponentTransfer>
                  <feFuncA type="linear" slope="0.3" />
                </feComponentTransfer>
                <feMerge>
                  <feMergeNode />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Render ribbons (background to foreground order for weaving) */}
            {ribbonData.map((ribbon, idx) => (
              <g key={ribbon.character.id} style={{ zIndex: idx }}>
                {ribbon.segments.map((seg, segIdx) => (
                  <path
                    key={`${ribbon.character.id}-seg-${segIdx}`}
                    d={seg.path}
                    fill={seg.color}
                    filter="url(#ribbon-shadow)"
                    className="transition-all duration-300"
                  />
                ))}
              </g>
            ))}

            {/* Weaving arcs (interaction visualization) */}
            {weavingArcs.map((arc, idx) => (
              <path
                key={`arc-${idx}`}
                d={arc.path}
                stroke={arc.color1}
                strokeWidth="1"
                fill="none"
                opacity="0.15"
                strokeDasharray="2,2"
              />
            ))}
          </svg>

          {/* Interactive Nodes Overlay */}
          <div className="absolute inset-0">
            {allBlocks.map((block, blockIndex) => {
              if (block.type !== 'dialogue') return null;

              const charIndex = charIndexMap[block.speakerId || ''];
              if (charIndex === undefined) return null;

              const x = getLaneX(charIndex);
              const y = TOP_PADDING + blockIndex * blockHeight;
              const isSelected = selectedDialogueId === block.id;
              const isProcessing = processingBlockIds.includes(block.id);
              const isPainted = paintedIds.has(block.id);
              const isHovered = hoverBlockId === block.id;
              const isSmudgeFrom = smudgeFrom === block.id;
              const isSmudgeTo = smudgeTo === block.id;

              const nodeWidth = ribbonZoomLevel === 1 ? 0 : (ribbonZoomLevel === 2 ? 160 : 240);

              if (ribbonZoomLevel === 1) return null; // Bird's eye: no nodes

              return (
                <motion.div
                  key={block.id}
                  data-block-id={block.id}
                  ref={(el) => {
                    // Track selected node elements for bounding box
                    if (isSelected && el && !selectedNodeElements.includes(el)) {
                      setSelectedNodeElements(prev => [...prev.filter(e => e.getAttribute('data-block-id') !== block.id), el]);
                    } else if (!isSelected && el) {
                      setSelectedNodeElements(prev => prev.filter(e => e !== el));
                    }
                  }}
                  className={`
                    absolute rounded-lg transition-all duration-200 bg-white
                    ${isSelected ? 'z-20' : ''}
                    ${isHovered && activeTool === 'brush' ? 'ring-2 ring-blue-400 shadow-xl scale-105' : ''}
                    ${isPainted ? 'animate-pulse-blue' : ''}
                    ${isSmudgeFrom ? 'ring-2 ring-purple-500 bg-purple-50' : ''}
                    ${isSmudgeTo ? 'ring-2 ring-purple-300 bg-purple-50' : ''}
                  `}
                  style={{
                    left: x - nodeWidth / 2,
                    top: y,
                    width: nodeWidth,
                    height: blockHeight - 4,
                    pointerEvents: 'auto',
                  }}
                  onClick={() => handleNodeClick(block.id)}
                  onMouseDown={(e) => handleMouseDown(e, block.id)}
                  onMouseEnter={() => handleMouseEnter(block.id)}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                >
                  <div className="p-2 h-full overflow-hidden">
                    {isProcessing ? (
                      <div className="flex items-center justify-center h-full">
                        <div className="animate-spin w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full" />
                      </div>
                    ) : (
                      <div className="text-xs text-slate-700 truncate">
                        {ribbonZoomLevel === 2 && (
                          <span className="truncate">{block.text}</span>
                        )}
                        {ribbonZoomLevel === 3 && (
                          <div className="space-y-1">
                            <p className="leading-relaxed">{block.text}</p>
                            {block.attributes?.subtext && (
                              <p className="text-[10px] text-slate-500 italic">
                                {block.attributes.subtext}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </motion.div>
              );
            })}

            {/* Selection Bounding Box */}
            <AnimatePresence>
              {selectedNodeElements.length > 0 && activeTool === 'cursor' && (
                <SelectionBoundingBox
                  nodeElements={selectedNodeElements}
                  onResizeStart={() => {}}
                  onResizeMove={() => {}}
                  onResizeEnd={() => {}}
                />
              )}
            </AnimatePresence>

            {/* Custom Brush Cursor */}
            {activeTool === 'brush' && brushCursorPos && (
              <motion.div
                className="fixed pointer-events-none z-[9999]"
                style={{
                  left: brushCursorPos.x,
                  top: brushCursorPos.y,
                  transform: 'translate(-50%, -50%)',
                }}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 400, damping: 25 }}
              >
                {/* Outer glow */}
                <div
                  className="absolute inset-0 rounded-full blur-xl opacity-40 animate-pulse"
                  style={{
                    width: '48px',
                    height: '48px',
                    backgroundColor: activeToneParams.color,
                    transform: 'translate(-50%, -50%) scale(1.5)',
                    left: '50%',
                    top: '50%',
                  }}
                />
                {/* Brush circle */}
                <div
                  className="relative w-12 h-12 rounded-full border-2 border-white shadow-2xl"
                  style={{
                    backgroundColor: activeToneParams.color,
                    boxShadow: `0 0 20px ${activeToneParams.color}80, inset 0 2px 4px rgba(255,255,255,0.3)`,
                  }}
                >
                  {/* Inner ring */}
                  <div className="absolute inset-2 rounded-full border border-white/40" />
                  {/* Center crosshair */}
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="w-px h-3 bg-white/80" />
                    <div className="absolute w-3 h-px bg-white/80" />
                  </div>
                  {/* Painting indicator */}
                  {isPainting && (
                    <motion.div
                      className="absolute inset-0 rounded-full border-2 border-white"
                      initial={{ scale: 1, opacity: 1 }}
                      animate={{ scale: 2, opacity: 0 }}
                      transition={{ duration: 0.6, repeat: Infinity }}
                    />
                  )}
                </div>
                {/* Brush size label */}
                <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[10px] font-bold text-white bg-slate-900/80 px-2 py-0.5 rounded-full whitespace-nowrap shadow-lg">
                  Tone Brush
                </div>
              </motion.div>
            )}

            {/* Flying Dot Animation (Eyedropper) */}
            <FlyingDot
              show={flyingDot.show}
              color={flyingDot.color}
              fromRect={flyingDot.fromRect}
              toRect={flyingDot.toRect}
              onComplete={() => {
                setFlyingDot({ show: false, color: '#000', fromRect: null, toRect: null });
              }}
            />

            {/* Connector Lines (Tone Picker → Selected Nodes) */}
            <ConnectorLines
              fromRect={tonePickerThumbRect}
              toRects={selectedNodeElements.map(el => el.getBoundingClientRect())}
              color={activeToneParams.color}
              show={tonePickerVisible && (activeTool === 'brush' || selectedDialogueIds.length > 0)}
            />
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes pulse-blue {
          0% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.7), 0 0 20px rgba(59, 130, 246, 0.5);
            transform: scale(1);
          }
          50% {
            box-shadow: 0 0 0 12px rgba(59, 130, 246, 0), 0 0 30px rgba(59, 130, 246, 0.3);
            transform: scale(1.02);
          }
          100% {
            box-shadow: 0 0 0 0 rgba(59, 130, 246, 0), 0 0 0 rgba(59, 130, 246, 0);
            transform: scale(1);
          }
        }
        .animate-pulse-blue {
          animation: pulse-blue 0.6s ease-out;
        }

        @keyframes analyze-pulse {
          0%, 100% {
            outline-color: rgba(139, 92, 246, 0.3);
            outline-width: 2px;
          }
          50% {
            outline-color: rgba(139, 92, 246, 0.8);
            outline-width: 3px;
          }
        }
        .analyzing {
          outline: 2px solid #8b5cf6;
          outline-offset: 2px;
          animation: analyze-pulse 0.6s ease-in-out;
        }
      `}</style>
    </div>
  );
};
