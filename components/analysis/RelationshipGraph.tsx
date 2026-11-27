/**
 * RelationshipGraph — watercolor-styled character relationship visualization.
 *
 * - Soft watercolor wash nodes with emoji + character name.
 * - Curved Bézier edges colored by pairwise dialogue tones.
 * - Relationship labels along curves.
 * - Click to select/deselect characters; drag to rearrange.
 */

import React, { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { useStore } from '../../store';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { computePairwiseDialogueTones } from '../watercolor/lib/inconsistencyDetector';
import { toneToHex, type ToneValues } from '../watercolor/lib/toneToColor';
import { getCharacterEmoji } from '../watercolor/lib/characterEmoji';

const SVG_W = 320;
const SVG_H = 260;
const NODE_R = 22;
const NODE_R_ACTIVE = 28;

function hexToRgba(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}


interface NodePos {
  x: number;
  y: number;
}

interface Edge {
  sourceId: string;
  targetId: string;
  toneHex: string | null;
  thickness: number;
  count: number;
  label: string | null;
  tension: number | null;
}

/** Compute a cubic Bézier control point offset perpendicular to the edge */
function curveControlPoint(
  sx: number, sy: number, tx: number, ty: number,
  curvature: number, index: number,
): { cx1: number; cy1: number; cx2: number; cy2: number } {
  const mx = (sx + tx) / 2;
  const my = (sy + ty) / 2;
  const dx = tx - sx;
  const dy = ty - sy;
  const len = Math.sqrt(dx * dx + dy * dy) || 1;
  // Perpendicular direction
  const nx = -dy / len;
  const ny = dx / len;
  // Alternate curve direction for overlapping edges
  const sign = index % 2 === 0 ? 1 : -1;
  const offset = curvature * sign;
  return {
    cx1: mx + nx * offset * 0.6 + dx * 0.1,
    cy1: my + ny * offset * 0.6 + dy * 0.1,
    cx2: mx + nx * offset * 0.6 - dx * 0.1,
    cy2: my + ny * offset * 0.6 - dy * 0.1,
  };
}

/** Compute initial radial layout */
function computeInitialLayout(
  charIds: string[],
  centerId: string | null,
): Record<string, NodePos> {
  const positions: Record<string, NodePos> = {};
  const n = charIds.length;
  if (n === 0) return positions;

  const cx = SVG_W / 2;
  const cy = SVG_H / 2;

  if (n === 1) {
    positions[charIds[0]] = { x: cx, y: cy };
    return positions;
  }

  if (n === 2) {
    positions[charIds[0]] = { x: cx - 60, y: cy };
    positions[charIds[1]] = { x: cx + 60, y: cy };
    return positions;
  }

  const cId = centerId && charIds.includes(centerId) ? centerId : charIds[0];
  positions[cId] = { x: cx, y: cy };

  const others = charIds.filter(id => id !== cId);
  const radius = Math.min(SVG_W, SVG_H) * 0.34;

  others.forEach((id, i) => {
    const angle = (i / others.length) * 2 * Math.PI - Math.PI / 2;
    positions[id] = {
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    };
  });

  return positions;
}

export const RelationshipGraph: React.FC = () => {
  const novel = useStore(s => s.novel);
  const activeSceneIndex = useStore(s => s.activeSceneIndex);
  const activeCharacterId = useStore(s => s.activeCharacterId);
  const selectCharacter = useStore(s => s.selectCharacter);
  const relationships = useStore(s => s.relationships);
  const blockTones = useWatercolorStore(s => s.blockTones);

  const scene = novel.scenes[activeSceneIndex];
  const characters = novel.characters;

  const charsInScene = useMemo(() => {
    if (!scene) return characters.filter(c => c.id !== 'narrator');
    const involved = new Set(scene.charactersInvolved);
    return characters.filter(c => c.id !== 'narrator' && involved.has(c.id));
  }, [characters, scene]);

  const charIds = useMemo(() => charsInScene.map(c => c.id), [charsInScene]);

  // Node positions (draggable state)
  const [nodePositions, setNodePositions] = useState<Record<string, NodePos>>({});
  const prevCharIdsRef = useRef<string[]>([]);

  useEffect(() => {
    const prev = prevCharIdsRef.current;
    const same = prev.length === charIds.length && prev.every((id, i) => id === charIds[i]);
    if (!same) {
      prevCharIdsRef.current = charIds;
      setNodePositions(computeInitialLayout(charIds, activeCharacterId));
    }
  }, [charIds, activeCharacterId]);

  // Compute pairwise dialogue tones for the active chapter only
  const pairTones = useMemo(() => {
    const sceneBlocks = scene?.blocks ?? [];
    const mapped = sceneBlocks.map(b => ({ id: b.id, speakerId: b.speakerId, type: b.type }));
    if (mapped.length === 0) return [];
    return computePairwiseDialogueTones(mapped, blockTones);
  }, [scene, blockTones]);

  // Build relationship label + tension map
  const relMap = useMemo(() => {
    const map = new Map<string, { label: string; tension: number | null }>();
    if (relationships) {
      for (const rel of relationships) {
        const key = [rel.source, rel.target].sort().join('::');
        map.set(key, { label: rel.label, tension: rel.tension ?? null });
      }
    }
    return map;
  }, [relationships]);

  // Build edges
  const edges: Edge[] = useMemo(() => {
    const result: Edge[] = [];
    for (let i = 0; i < charIds.length; i++) {
      for (let j = i + 1; j < charIds.length; j++) {
        const aId = charIds[i];
        const bId = charIds[j];

        const pair = pairTones.find(
          p => (p.sourceId === aId && p.targetId === bId) ||
               (p.sourceId === bId && p.targetId === aId),
        );

        const toneHex = pair ? toneToHex(pair.tone, 0.4) : null;
        const thickness = pair ? Math.min(4, Math.max(1.2, pair.count * 0.5)) : 0.5;

        const relKey = [aId, bId].sort().join('::');
        const relInfo = relMap.get(relKey);
        const label = relInfo?.label ?? null;
        const tension = relInfo?.tension ?? null;

        result.push({ sourceId: aId, targetId: bId, toneHex, thickness, count: pair?.count || 0, label, tension });
      }
    }
    return result;
  }, [charIds, pairTones, relMap]);

  // ── Drag handling ──
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffset = useRef<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const svgRef = useRef<SVGSVGElement>(null);
  const didDragRef = useRef(false);

  const handlePointerDown = useCallback((e: React.PointerEvent, nodeId: string) => {
    e.stopPropagation();
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);

    const svg = svgRef.current;
    if (!svg) return;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgPt = pt.matrixTransform(svg.getScreenCTM()?.inverse());

    const pos = nodePositions[nodeId] || { x: SVG_W / 2, y: SVG_H / 2 };
    dragOffset.current = { dx: pos.x - svgPt.x, dy: pos.y - svgPt.y };
    setDraggingId(nodeId);
    didDragRef.current = false;
  }, [nodePositions]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!draggingId) return;
    const svg = svgRef.current;
    if (!svg) return;

    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const svgPt = pt.matrixTransform(svg.getScreenCTM()?.inverse());

    const pad = NODE_R_ACTIVE + 4;
    const newX = Math.max(pad, Math.min(SVG_W - pad, svgPt.x + dragOffset.current.dx));
    const newY = Math.max(pad, Math.min(SVG_H - pad, svgPt.y + dragOffset.current.dy));

    setNodePositions(prev => ({ ...prev, [draggingId]: { x: newX, y: newY } }));
    didDragRef.current = true;
  }, [draggingId]);

  const handlePointerUp = useCallback(() => {
    setDraggingId(null);
  }, []);

  // ── Hover state ──
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  if (charsInScene.length === 0) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: 80, color: '#a8a29e', fontSize: 11, fontStyle: 'italic',
      }}>
        No characters found.
      </div>
    );
  }

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 0 }}>
      {/* SVG Graph */}
      <div style={{
        position: 'relative', borderRadius: 10,
        background: 'linear-gradient(135deg, rgba(253,251,247,0.8) 0%, rgba(245,240,232,0.5) 100%)',
        border: '1px solid rgba(139,115,85,0.1)',
        overflow: 'hidden',
      }}>
        {/* Paper texture overlay */}
        <div style={{
          position: 'absolute', inset: 0,
          backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='100' height='100'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix type='saturate' values='0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.04'/%3E%3C/svg%3E\")",
          pointerEvents: 'none', zIndex: 0,
        }} />

        <svg
          ref={svgRef}
          width="100%"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          style={{ display: 'block', cursor: draggingId ? 'grabbing' : 'default', position: 'relative', zIndex: 1 }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <defs>
            {/* Neutral watercolor wash for all nodes */}
            <radialGradient id="wash-neutral" cx="45%" cy="40%">
              <stop offset="0%" stopColor="#f0ece6" stopOpacity={0.7} />
              <stop offset="50%" stopColor="#f5f2ed" stopOpacity={0.4} />
              <stop offset="85%" stopColor="#f8f6f2" stopOpacity={0.12} />
              <stop offset="100%" stopColor="#faf9f7" stopOpacity={0} />
            </radialGradient>
            <radialGradient id="pool-neutral" cx="50%" cy="55%">
              <stop offset="0%" stopColor="#e8e2d8" stopOpacity={0.4} />
              <stop offset="40%" stopColor="#f0ece6" stopOpacity={0.2} />
              <stop offset="100%" stopColor="#f8f6f2" stopOpacity={0.05} />
            </radialGradient>
            <filter id="blur-neutral" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="1.5" />
            </filter>
            {/* Shared edge blur */}
            <filter id="edge-soft" x="-10%" y="-10%" width="120%" height="120%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="1" />
            </filter>
          </defs>

          {/* ── Edges (curved Bézier) ── */}
          {edges.map((edge, i) => {
            const sPos = nodePositions[edge.sourceId];
            const tPos = nodePositions[edge.targetId];
            if (!sPos || !tPos) return null;

            const dx = tPos.x - sPos.x;
            const dy = tPos.y - sPos.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;

            // Curvature proportional to distance
            const curvature = Math.max(20, dist * 0.25);
            const { cx1, cy1, cx2, cy2 } = curveControlPoint(sPos.x, sPos.y, tPos.x, tPos.y, curvature, i);
            const pathD = `M ${sPos.x} ${sPos.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${tPos.x} ${tPos.y}`;

            // Midpoint on the curve (at t=0.5 for cubic Bézier)
            const mt = 0.5;
            const midX = (1 - mt) ** 3 * sPos.x + 3 * (1 - mt) ** 2 * mt * cx1 + 3 * (1 - mt) * mt ** 2 * cx2 + mt ** 3 * tPos.x;
            const midY = (1 - mt) ** 3 * sPos.y + 3 * (1 - mt) ** 2 * mt * cy1 + 3 * (1 - mt) * mt ** 2 * cy2 + mt ** 3 * tPos.y;

            // Tangent angle at midpoint for label rotation
            const tangentX = 3 * (1 - mt) ** 2 * (cx1 - sPos.x) + 6 * (1 - mt) * mt * (cx2 - cx1) + 3 * mt ** 2 * (tPos.x - cx2);
            const tangentY = 3 * (1 - mt) ** 2 * (cy1 - sPos.y) + 6 * (1 - mt) * mt * (cy2 - cy1) + 3 * mt ** 2 * (tPos.y - cy2);
            let angle = Math.atan2(tangentY, tangentX) * (180 / Math.PI);
            if (angle > 90 || angle < -90) angle += 180;

            if (!edge.toneHex) {
              // Faint dashed curve for no-data edges
              return (
                <g key={`edge-${i}`}>
                  <path
                    d={pathD}
                    fill="none"
                    stroke="rgba(168,162,158,0.2)"
                    strokeWidth={0.8}
                    strokeDasharray="4 4"
                  />
                  {edge.label && (
                    <text
                      x={midX} y={midY}
                      textAnchor="middle" dominantBaseline="central"
                      fill="#b8b0a8" fontSize={7.5}
                      transform={`rotate(${angle}, ${midX}, ${midY})`}
                      style={{ pointerEvents: 'none', userSelect: 'none' }}
                    >
                      <tspan dy="-6">{edge.label}</tspan>
                    </text>
                  )}
                </g>
              );
            }

            return (
              <g key={`edge-${i}`}>
                {/* Watercolor bleed layer — soft, wide */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={hexToRgba(edge.toneHex, 0.08)}
                  strokeWidth={edge.thickness * 4}
                  strokeLinecap="round"
                  filter="url(#edge-soft)"
                />
                {/* Main watercolor stroke */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={hexToRgba(edge.toneHex, 0.4)}
                  strokeWidth={edge.thickness}
                  strokeLinecap="round"
                />
                {/* Relationship label on curve */}
                {edge.label && (
                  <text
                    x={midX} y={midY}
                    textAnchor="middle" dominantBaseline="central"
                    fontSize={8} fontWeight={500}
                    fill="#6b6560"
                    transform={`rotate(${angle}, ${midX}, ${midY})`}
                    style={{ pointerEvents: 'none', userSelect: 'none' }}
                  >
                    <tspan dy="-7">{edge.label}</tspan>
                  </text>
                )}
              </g>
            );
          })}

          {/* ── Nodes ── */}
          {charsInScene.map(char => {
            const pos = nodePositions[char.id];
            if (!pos) return null;

            const isActive = char.id === activeCharacterId;
            const isHovered = char.id === hoveredId;
            const r = isActive ? NODE_R_ACTIVE : NODE_R;
            const emoji = getCharacterEmoji(char.id, characters);
            const hoverScale = isHovered && !isActive ? 1.08 : 1;

            return (
              <g
                key={char.id}
                style={{ cursor: draggingId === char.id ? 'grabbing' : 'grab' }}
                onPointerDown={(e) => handlePointerDown(e, char.id)}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!didDragRef.current) {
                    selectCharacter(isActive ? null : char.id);
                  }
                }}
                onPointerEnter={() => setHoveredId(char.id)}
                onPointerLeave={() => setHoveredId(null)}
              >
                {/* Outer watercolor wash — large soft bleed (neutral) */}
                <circle
                  cx={pos.x} cy={pos.y}
                  r={r * 1.8 * hoverScale}
                  fill="url(#wash-neutral)"
                  style={{ transition: 'r 0.2s ease' }}
                />

                {/* Pigment pooling ring — wet edge effect (neutral) */}
                <circle
                  cx={pos.x} cy={pos.y}
                  r={r * 1.15 * hoverScale}
                  fill="none"
                  stroke="rgba(200,190,175,0.2)"
                  strokeWidth={2}
                  filter="url(#blur-neutral)"
                  style={{ transition: 'r 0.2s ease' }}
                />

                {/* Core watercolor circle (neutral) */}
                <circle
                  cx={pos.x} cy={pos.y}
                  r={r * hoverScale}
                  fill="url(#pool-neutral)"
                  stroke={isActive
                    ? 'rgba(120,113,108,0.5)'
                    : 'rgba(220,215,208,0.6)'}
                  strokeWidth={isActive ? 2 : 1.5}
                  style={{ transition: 'r 0.2s ease' }}
                />

                {/* Emoji — large, centered */}
                <text
                  x={pos.x} y={pos.y - 1}
                  textAnchor="middle" dominantBaseline="central"
                  fontSize={isActive ? 18 : 15}
                  style={{ pointerEvents: 'none', userSelect: 'none', transition: 'font-size 0.2s ease' }}
                >
                  {emoji}
                </text>

                {/* Character name — below node */}
                <text
                  x={pos.x} y={pos.y + r * hoverScale + 13}
                  textAnchor="middle"
                  fill={isActive ? '#3d3832' : '#78716c'}
                  fontSize={isActive ? 10.5 : 9}
                  fontWeight={isActive ? 600 : 500}
                  fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
                  style={{ pointerEvents: 'none', userSelect: 'none', letterSpacing: '0.01em' }}
                >
                  {char.name}
                </text>

                {/* Active selection — neutral dashed ring */}
                {isActive && (
                  <circle
                    cx={pos.x} cy={pos.y}
                    r={r * hoverScale + 6}
                    fill="none"
                    stroke="rgba(120,113,108,0.3)"
                    strokeWidth={1.5}
                    strokeDasharray="6 4"
                    style={{ transition: 'r 0.2s ease' }}
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend — compact relationship chips */}
      {edges.filter(e => e.label || e.count > 0).length > 0 && (
        <div style={{
          display: 'flex', gap: 6, flexWrap: 'wrap',
          padding: '6px 4px 2px',
        }}>
          {edges.filter(e => e.label || e.count > 0).slice(0, 5).map((e, i) => {
            const sChar = charsInScene.find(c => c.id === e.sourceId);
            const tChar = charsInScene.find(c => c.id === e.targetId);
            if (!sChar || !tChar) return null;
            const sEmoji = getCharacterEmoji(sChar.id, characters);
            const tEmoji = getCharacterEmoji(tChar.id, characters);
            return (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 3,
                fontSize: 9, color: '#78716c',
                background: 'rgba(253,251,247,0.8)',
                borderRadius: 10, padding: '2px 7px 2px 5px',
                border: '1px solid rgba(139,115,85,0.08)',
              }}>
                <span style={{ fontSize: 10 }}>{sEmoji}</span>
                {e.label ? (
                  <span style={{ color: '#8b7e74', fontWeight: 500 }}>{e.label}</span>
                ) : (
                  <span style={{ color: '#a8a29e' }}>×{e.count}</span>
                )}
                <span style={{ fontSize: 10 }}>{tEmoji}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
