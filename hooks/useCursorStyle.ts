/**
 * useCursorStyle — generates dynamic cursors for each tool.
 *
 * Cursor behavior:
 *   cursor  → default text cursor
 *   brush   → Paintbrush icon with bristle tip filled in brush color
 *   spoid   → Pipette icon (tip as cursor point)
 *   sponge  → Sponge icon (center bottom as cursor point)
 *   stencil → Stamp icon (ink pad bottom as cursor point)
 *
 * Brush uses a special paintbrush cursor with tone color.
 * Other tools use the icon itself as the cursor.
 */

import React, { useEffect, useMemo } from 'react';
import { useWatercolorStore, type ToolId } from '../components/watercolor/lib/watercolorStore';
import { toneToHex } from '../components/watercolor/lib/toneToColor';

// SVG path data for tool icons (24×24 viewBox, stroke-based)
const CURSOR_PATHS: Record<string, string> = {
  // Pipette (lucide)
  spoid: [
    '<path d="m2 22 1-1h3l9-9"/>',
    '<path d="M3 21v-3l9-9"/>',
    '<path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/>',
  ].join(''),

  // Sponge (custom porous block with water drops)
  sponge: [
    '<rect x="3" y="5" width="18" height="12" rx="3"/>',
    '<circle cx="7.5" cy="9.5" r="1.2"/>',
    '<circle cx="12" cy="8.5" r="1"/>',
    '<circle cx="16.5" cy="9.5" r="1.1"/>',
    '<circle cx="9" cy="13" r="1.3"/>',
    '<circle cx="14" cy="13.5" r="1"/>',
    '<circle cx="18" cy="13" r="0.8"/>',
    '<line x1="8" y1="19" x2="8" y2="21"/>',
    '<line x1="12" y1="18" x2="12" y2="21"/>',
    '<line x1="16" y1="19" x2="16" y2="21"/>',
  ].join(''),

  // Stamp icon — hotspot at ink pad (bottom center)
  stencil: [
    '<circle cx="12" cy="6.5" r="4.2"/>',
    '<line x1="9.8" y1="10.2" x2="10" y2="14"/>',
    '<line x1="14.2" y1="10.2" x2="14" y2="14"/>',
    '<rect x="10" y="14" width="4" height="3" rx="1"/>',
    '<rect x="3" y="17" width="18" height="5.5" rx="2"/>',
    '<line x1="3.5" y1="20.5" x2="20.5" y2="20.5"/>',
  ].join(''),
};

// Cursor hotspot positions (x, y) — pointing to the functional tip of each tool icon
const HOTSPOTS: Record<string, [number, number]> = {
  brush:   [4, 29],
  spoid:   [2, 28],   // pipette tip (bottom-left)
  sponge:  [12, 5],   // sponge top center
  stencil: [16, 27],  // stamp ink pad bottom center
};

/**
 * Generate brush cursor SVG — paintbrush with bristle tip filled in brush color.
 */
function generateBrushCursorSVG(hexColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24">
  <defs>
    <radialGradient id="tb" cx="0.3" cy="0.85" r="0.5">
      <stop offset="0%" stop-color="${hexColor}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${hexColor}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <ellipse cx="6" cy="18" rx="5" ry="4.5" fill="url(#tb)"/>
  <g fill="none" stroke="#555" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    <path d="M18.376 2.622a1 1 0 1 1 3.002 3.002L17.36 9.643a.5.5 0 0 0 0 .707l.944.944a2.41 2.41 0 0 1 0 3.408l-.944.944a.5.5 0 0 1-.707 0L8.354 7.348a.5.5 0 0 1 0-.707l.944-.944a2.41 2.41 0 0 1 3.408 0l.944.944a.5.5 0 0 0 .707 0z" fill="#f5f0eb"/>
    <path d="M9 8c-1.804 2.71-3.97 3.46-6.583 3.948a.507.507 0 0 0-.302.819l7.32 8.883a1 1 0 0 0 1.185.204C12.735 20.405 16 16.792 16 15" fill="${hexColor}" fill-opacity="0.75" stroke="#555" stroke-width="1.5"/>
    <path d="m14.622 17.897-10.68-2.913" stroke="${hexColor}" stroke-opacity="0.6" stroke-width="1.2"/>
  </g>
</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Generate tool cursor SVG — icon itself as cursor (no dot).
 */
function generateToolCursorSVG(tool: ToolId): string {
  const paths = CURSOR_PATHS[tool];
  if (!paths) return '';

  // No pointer dot - icon itself is the cursor
  // Each tool has its own transform to position the functional tip at the hotspot
  const transforms: Record<string, string> = {
    spoid:   'translate(0,4) scale(1.0)',    // pipette tip at bottom-left
    sponge:  'translate(2,3) scale(1.0)',    // sponge centered, water drops at bottom
    stencil: 'translate(4,2) scale(1.0)',    // stamp — ink pad at cursor bottom
  };

  const transform = transforms[tool] || 'translate(4,4) scale(1.0)';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
  <g transform="${transform}" fill="none" stroke="#555" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
    ${paths}
  </g>
</svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Hook to apply a custom cursor to a target element based on the active tool.
 */
export function useCursorStyle(targetRef: React.RefObject<HTMLElement | null>) {
  const activeTool = useWatercolorStore(s => s.activeTool);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const waterAmount = useWatercolorStore(s => s.waterAmount);

  const hexColor = useMemo(
    () => toneToHex(brushTone, waterAmount),
    [brushTone, waterAmount],
  );

  const cursorUrl = useMemo(() => {
    if (activeTool === 'cursor') return '';
    if (activeTool === 'brush') return generateBrushCursorSVG(hexColor);
    return generateToolCursorSVG(activeTool);
  }, [activeTool, hexColor]);

  const hotspot = HOTSPOTS[activeTool] || HOTSPOTS.spoid;
  const hotspotX = hotspot[0];
  const hotspotY = hotspot[1];

  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    // cursor tool → text cursor
    if (activeTool === 'cursor') {
      el.style.cursor = 'text';
      el.setAttribute('data-active-tool', 'cursor');
      document.body.setAttribute('data-active-tool', 'cursor');
      const styleEl = document.createElement('style');
      styleEl.id = 'custom-cursor-style';
      styleEl.textContent = `
        body[data-active-tool="cursor"],
        body[data-active-tool="cursor"] *,
        [data-active-tool="cursor"],
        [data-active-tool="cursor"] * {
          cursor: text !important;
        }
      `;
      document.head.appendChild(styleEl);
      return () => {
        el.style.cursor = '';
        el.removeAttribute('data-active-tool');
        document.body.removeAttribute('data-active-tool');
        styleEl.remove();
      };
    }

    // other tools → custom cursor
    if (!cursorUrl) return;

    const cursorValue = `url("${cursorUrl}") ${hotspotX} ${hotspotY}, crosshair`;
    el.style.cursor = cursorValue;
    el.setAttribute('data-active-tool', activeTool);
    document.body.setAttribute('data-active-tool', activeTool);
    document.body.style.cursor = cursorValue;

    const styleEl = document.createElement('style');
    styleEl.id = 'custom-cursor-style';
    styleEl.textContent = `
      body[data-active-tool="${activeTool}"],
      body[data-active-tool="${activeTool}"] *,
      [data-active-tool="${activeTool}"],
      [data-active-tool="${activeTool}"] *,
      .watercolor-scrollbar,
      .watercolor-scrollbar *,
      .unified-text-editor,
      .unified-text-editor * {
        cursor: ${cursorValue} !important;
      }
      body .default-cursor-zone,
      body .default-cursor-zone * {
        cursor: default !important;
      }
    `;
    document.head.appendChild(styleEl);
    return () => {
      el.style.cursor = '';
      document.body.style.cursor = '';
      el.removeAttribute('data-active-tool');
      document.body.removeAttribute('data-active-tool');
      styleEl.remove();
    };
  }, [activeTool, cursorUrl, hotspotX, hotspotY, targetRef]);
}
