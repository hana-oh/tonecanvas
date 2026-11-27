/**
 * Stencil shape SVG path generators.
 *
 * Each shape creates an SVG path string that can be rendered
 * as an overlay on stenciled words.
 */

export type StencilShape = 'bracket' | 'star' | 'diamond' | 'circle' | 'triangle' | 'hexagon' | 'cross' | 'heart' | 'square';

export const STENCIL_SHAPES: StencilShape[] = [
  'bracket', 'star', 'diamond', 'circle', 'triangle', 'hexagon', 'cross', 'heart', 'square',
];

export const STENCIL_LABELS: Record<StencilShape, string> = {
  bracket: '「」',
  star: '★',
  diamond: '◆',
  circle: '●',
  triangle: '▲',
  hexagon: '⬡',
  cross: '✚',
  heart: '♥',
  square: '■',
};

/**
 * Generate SVG path for a stencil shape centered at (cx, cy) with given size.
 * Returns an SVG path `d` attribute string.
 */
export function generateStencilPath(
  shape: StencilShape,
  cx: number,
  cy: number,
  width: number,
  height: number,
  rng: () => number,
): string {
  const hw = width / 2;
  const hh = height / 2;

  // Add slight wobble for watercolor feel
  const wobble = (v: number) => v + (rng() - 0.5) * 2;

  switch (shape) {
    case 'bracket': {
      // Japanese-style corner brackets 「 」
      const thickness = width * 0.15;
      const cornerLen = height * 0.4;
      // Left bracket 「
      const leftPath = `M ${wobble(cx - hw + thickness)},${wobble(cy - hh)}
        L ${wobble(cx - hw)},${wobble(cy - hh)}
        L ${wobble(cx - hw)},${wobble(cy - hh + cornerLen)}
        M ${wobble(cx - hw)},${wobble(cy + hh - cornerLen)}
        L ${wobble(cx - hw)},${wobble(cy + hh)}
        L ${wobble(cx - hw + thickness)},${wobble(cy + hh)}`;
      // Right bracket 」
      const rightPath = `M ${wobble(cx + hw - thickness)},${wobble(cy - hh)}
        L ${wobble(cx + hw)},${wobble(cy - hh)}
        L ${wobble(cx + hw)},${wobble(cy - hh + cornerLen)}
        M ${wobble(cx + hw)},${wobble(cy + hh - cornerLen)}
        L ${wobble(cx + hw)},${wobble(cy + hh)}
        L ${wobble(cx + hw - thickness)},${wobble(cy + hh)}`;
      return `${leftPath} ${rightPath}`;
    }
    case 'star': {
      const points: string[] = [];
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI * 2 * i) / 10 - Math.PI / 2;
        const r = i % 2 === 0 ? Math.min(hw, hh) : Math.min(hw, hh) * 0.45;
        points.push(`${wobble(cx + Math.cos(angle) * r)},${wobble(cy + Math.sin(angle) * r)}`);
      }
      return `M ${points.join(' L ')} Z`;
    }
    case 'diamond': {
      return `M ${wobble(cx)},${wobble(cy - hh)} L ${wobble(cx + hw)},${wobble(cy)} L ${wobble(cx)},${wobble(cy + hh)} L ${wobble(cx - hw)},${wobble(cy)} Z`;
    }
    case 'circle': {
      // Approximate circle with polygon for wobble effect
      const segs = 16;
      const points: string[] = [];
      for (let i = 0; i < segs; i++) {
        const angle = (Math.PI * 2 * i) / segs;
        points.push(`${wobble(cx + Math.cos(angle) * hw)},${wobble(cy + Math.sin(angle) * hh)}`);
      }
      return `M ${points.join(' L ')} Z`;
    }
    case 'triangle': {
      return `M ${wobble(cx)},${wobble(cy - hh)} L ${wobble(cx + hw)},${wobble(cy + hh)} L ${wobble(cx - hw)},${wobble(cy + hh)} Z`;
    }
    case 'hexagon': {
      const points: string[] = [];
      for (let i = 0; i < 6; i++) {
        const angle = (Math.PI * 2 * i) / 6 - Math.PI / 6;
        points.push(`${wobble(cx + Math.cos(angle) * hw)},${wobble(cy + Math.sin(angle) * hh)}`);
      }
      return `M ${points.join(' L ')} Z`;
    }
    case 'cross': {
      const arm = 0.3;
      return `M ${wobble(cx - hw * arm)},${wobble(cy - hh)}
        L ${wobble(cx + hw * arm)},${wobble(cy - hh)}
        L ${wobble(cx + hw * arm)},${wobble(cy - hh * arm)}
        L ${wobble(cx + hw)},${wobble(cy - hh * arm)}
        L ${wobble(cx + hw)},${wobble(cy + hh * arm)}
        L ${wobble(cx + hw * arm)},${wobble(cy + hh * arm)}
        L ${wobble(cx + hw * arm)},${wobble(cy + hh)}
        L ${wobble(cx - hw * arm)},${wobble(cy + hh)}
        L ${wobble(cx - hw * arm)},${wobble(cy + hh * arm)}
        L ${wobble(cx - hw)},${wobble(cy + hh * arm)}
        L ${wobble(cx - hw)},${wobble(cy - hh * arm)}
        L ${wobble(cx - hw * arm)},${wobble(cy - hh * arm)}
        Z`;
    }
    case 'heart': {
      const top = cy - hh * 0.3;
      return `M ${wobble(cx)},${wobble(cy + hh)}
        C ${wobble(cx - hw * 1.3)},${wobble(cy)} ${wobble(cx - hw * 0.8)},${wobble(top - hh * 0.5)} ${wobble(cx)},${wobble(top)}
        C ${wobble(cx + hw * 0.8)},${wobble(top - hh * 0.5)} ${wobble(cx + hw * 1.3)},${wobble(cy)} ${wobble(cx)},${wobble(cy + hh)}
        Z`;
    }
    case 'square': {
      return `M ${wobble(cx - hw)},${wobble(cy - hh)} L ${wobble(cx + hw)},${wobble(cy - hh)} L ${wobble(cx + hw)},${wobble(cy + hh)} L ${wobble(cx - hw)},${wobble(cy + hh)} Z`;
    }
  }
}

/**
 * Generate irregular stroke-dasharray for a watercolor feel.
 */
export function generateDashArray(rng: () => number): string {
  const segs: number[] = [];
  for (let i = 0; i < 8; i++) {
    segs.push(3 + rng() * 8);
  }
  return segs.map(s => s.toFixed(1)).join(' ');
}
