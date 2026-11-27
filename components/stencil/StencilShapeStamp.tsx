/**
 * StencilShapeStamp — tiny SVG shape rendered on reviewed words.
 *
 * Uses generateStencilPath() at 8×8px scale with a scale-in animation.
 * Each term gets a deterministic shape based on its name hash.
 */

import React, { useMemo } from 'react';
import { generateStencilPath } from '../../renderers/stencilShapes';
import type { StencilShape } from '../../renderers/stencilShapes';

interface Props {
  x: number;       // center x (absolute within scroll container)
  y: number;       // center y (above the word)
  shape: StencilShape;
  color: string;
  size?: number;
  animate?: boolean;
}

function seededRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return (s >>> 16) / 32768;
  };
}

export const StencilShapeStamp: React.FC<Props> = ({
  x,
  y,
  shape,
  color,
  size = 8,
  animate = true,
}) => {
  const rng = useMemo(() => seededRng(Math.round(x * 100 + y * 7)), [x, y]);

  const pathD = useMemo(() => {
    return generateStencilPath(shape, size / 2, size / 2, size, size, rng);
  }, [shape, size, rng]);

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{
        position: 'absolute',
        left: x - size / 2,
        top: y - size / 2,
        pointerEvents: 'none',
        overflow: 'visible',
        animation: animate ? 'stencil-stamp-appear 0.3s ease-out forwards' : undefined,
        opacity: animate ? 0 : 0.65,
      }}
    >
      <path
        d={pathD}
        fill={`${color}50`}
        stroke={`${color}80`}
        strokeWidth={0.5}
      />
    </svg>
  );
};
