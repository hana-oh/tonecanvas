import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useStore } from '../../store';
import { hexToHSL } from '../../utils/ribbonColors';

interface DialogueRect {
  blockId: string;
  speakerId: string;
  top: number;
  bottom: number;
  left: number;
  width: number;
  height: number;
  centerX: number;
  hue: number;
}

/**
 * SVG overlay that draws ribbon weaving connections between character columns.
 * When character A speaks then character B speaks, a bezier curve connects
 * from A's column to B's column, creating the weaving ribbon effect.
 */
const EMPTY_BLOCKS: never[] = [];

export function RibbonWeaveOverlay() {
  const zoom = useStore(s => s.textFlowZoom);
  const characters = useStore(s => s.novel.characters);
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const blocks = scene?.blocks ?? EMPTY_BLOCKS;

  const [rects, setRects] = useState<DialogueRect[]>([]);
  const rafRef = useRef<number>(0);

  const recalculate = useCallback(() => {
    const container = document.querySelector('.textflow-scroll-container') as HTMLElement;
    if (!container) return;

    const containerRect = container.getBoundingClientRect();
    const scrollTop = container.scrollTop;
    const scrollLeft = container.scrollLeft;

    const dialogueEls = container.querySelectorAll('[data-block-type="dialogue"]');
    const newRects: DialogueRect[] = [];

    dialogueEls.forEach(el => {
      const blockId = el.getAttribute('data-block-id');
      const speakerId = el.getAttribute('data-speaker-id');
      if (!blockId || !speakerId) return;

      const rect = el.getBoundingClientRect();
      const char = characters.find(c => c.id === speakerId);
      const [hue] = char ? hexToHSL(char.color) : [0];

      newRects.push({
        blockId,
        speakerId,
        top: rect.top - containerRect.top + scrollTop,
        bottom: rect.bottom - containerRect.top + scrollTop,
        left: rect.left - containerRect.left + scrollLeft,
        width: rect.width,
        height: rect.height,
        centerX: rect.left - containerRect.left + scrollLeft + rect.width / 2,
        hue,
      });
    });

    setRects(newRects);
  }, [characters]);

  useEffect(() => {
    if (zoom < 0.15) { setRects([]); return; }

    // Initial calculation + delayed re-calc for layout settling
    recalculate();
    const timer = setTimeout(recalculate, 150);

    const container = document.querySelector('.textflow-scroll-container');
    container?.addEventListener('scroll', recalculate, { passive: true });

    return () => {
      clearTimeout(timer);
      cancelAnimationFrame(rafRef.current);
      container?.removeEventListener('scroll', recalculate);
    };
  }, [zoom, blocks, recalculate]);

  if (zoom < 0.15 || rects.length < 2) return null;

  // Build connections between consecutive dialogues of different speakers
  const connections: Array<{
    from: DialogueRect;
    to: DialogueRect;
    fromHue: number;
    toHue: number;
  }> = [];

  for (let i = 0; i < rects.length - 1; i++) {
    const from = rects[i];
    const to = rects[i + 1];
    if (from.speakerId !== to.speakerId) {
      connections.push({ from, to, fromHue: from.hue, toHue: to.hue });
    }
  }

  if (connections.length === 0) return null;

  // Opacity: fade in between zoom 0.15-0.4
  const opacity = Math.min(1, Math.max(0, (zoom - 0.15) / 0.25));

  return (
    <svg
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        opacity,
        transition: 'opacity 0.3s ease',
        zIndex: 2,
      }}
    >
      <defs>
        <filter id="ribbon-glow">
          <feGaussianBlur stdDeviation="2" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {connections.map((conn, i) => {
        const { from, to } = conn;
        const startX = from.centerX;
        const startY = from.bottom;
        const endX = to.centerX;
        const endY = to.top;
        const midY = (startY + endY) / 2;

        // Stroke width scales with zoom
        const strokeWidth = 2 + zoom * 6;

        // Gradient ID for this connection
        const gradId = `ribbon-grad-${i}`;

        return (
          <g key={`conn-${i}`}>
            {/* Gradient from speaker to listener */}
            <defs>
              <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={`hsl(${conn.fromHue}, 55%, 60%)`} stopOpacity={0.5} />
                <stop offset="100%" stopColor={`hsl(${conn.toHue}, 55%, 60%)`} stopOpacity={0.5} />
              </linearGradient>
            </defs>

            {/* Glow background */}
            <path
              d={`M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`}
              fill="none"
              stroke={`hsl(${conn.fromHue}, 40%, 70%)`}
              strokeWidth={strokeWidth + 4}
              strokeLinecap="round"
              opacity={0.15}
            />

            {/* Main ribbon path */}
            <path
              d={`M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
            />

            {/* Start dot */}
            <circle cx={startX} cy={startY} r={Math.max(2, strokeWidth / 2)} fill={`hsl(${conn.fromHue}, 55%, 60%)`} opacity={0.6} />

            {/* End dot */}
            <circle cx={endX} cy={endY} r={Math.max(2, strokeWidth / 2)} fill={`hsl(${conn.toHue}, 55%, 60%)`} opacity={0.6} />
          </g>
        );
      })}
    </svg>
  );
}
