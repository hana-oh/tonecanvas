/**
 * StencilConnectionLine — watercolor-style horizontal connector
 * between the highlighted word and the popup.
 */

import React, { useMemo } from 'react';
import { generateDashArray } from '../../renderers/stencilShapes';

interface Props {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  color: string;
  seed?: number;
}

function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s >>> 16) / 32768;
  };
}

export const StencilConnectionLine: React.FC<Props> = ({
  startX,
  startY,
  endX,
  endY,
  color,
  seed = 42,
}) => {
  const pathD = useMemo(() => {
    const rng = seededRng(seed);
    const dx = endX - startX;
    const midX1 = startX + dx * 0.33;
    const midX2 = startX + dx * 0.66;

    // Subtle y-tremor (±1.5px) for watercolor feel
    const wobbleY1 = startY + (rng() - 0.5) * 3;
    const wobbleY2 = endY + (rng() - 0.5) * 3;
    const ctrlY1 = (startY + endY) / 2 + (rng() - 0.5) * 2.5;
    const ctrlY2 = (startY + endY) / 2 + (rng() - 0.5) * 2.5;

    return `M ${startX} ${wobbleY1} C ${midX1} ${ctrlY1}, ${midX2} ${ctrlY2}, ${endX} ${wobbleY2}`;
  }, [startX, startY, endX, endY, seed]);

  const dashArray = useMemo(() => {
    const rng = seededRng(seed + 100);
    return generateDashArray(rng);
  }, [seed]);

  // SVG bounds
  const minX = Math.min(startX, endX) - 4;
  const minY = Math.min(startY, endY) - 6;
  const w = Math.abs(endX - startX) + 8;
  const h = Math.abs(endY - startY) + 12;

  return (
    <svg
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 9,
        overflow: 'visible',
      }}
    >
      <defs>
        <filter id="stencil-line-blur">
          <feGaussianBlur stdDeviation="0.5" />
        </filter>
      </defs>
      {/* Main line */}
      <path
        d={pathD}
        stroke={color}
        strokeWidth={1.5}
        fill="none"
        strokeDasharray={dashArray}
        opacity={0.5}
        filter="url(#stencil-line-blur)"
      />
      {/* Faint halo line for watercolor bleed */}
      <path
        d={pathD}
        stroke={color}
        strokeWidth={4}
        fill="none"
        opacity={0.08}
        filter="url(#stencil-line-blur)"
      />
    </svg>
  );
};
