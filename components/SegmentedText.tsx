/**
 * SegmentedText — renders block text split at decoration boundaries.
 *
 * Each segment is a <span> with data-seg attributes for canvas overlay mapping.
 * Masked segments: bold pen styling (font-weight 650, dark color, text-shadow).
 * Unmasked segments (when block has masks): light pencil styling (weight 300, gray).
 * Default (no masks): normal styling (weight 400, dark gray).
 */

import React, { useMemo } from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { computeSegments } from '../lib/decorationEngine';
import type { ToneValues } from './watercolor/lib/toneToColor';
import { toneToColor } from './watercolor/lib/toneToColor';

interface SegmentedTextProps {
  blockId: string;
  text: string;
  baseTone: ToneValues;
  speakerId?: string;
  charColor?: string;
}

export const SegmentedText: React.FC<SegmentedTextProps> = React.memo(({
  blockId,
  text,
  baseTone,
  speakerId,
  charColor,
}) => {
  const decorations = useWatercolorStore(s => s.blockDecorations[blockId]) || [];
  const rewritingRanges = useWatercolorStore(s => s.rewritingRanges);

  const segments = useMemo(
    () => computeSegments(blockId, text, decorations, baseTone),
    [blockId, text, decorations, baseTone],
  );

  // Check if any segment in this block is masked
  const hasMasks = useMemo(
    () => segments.some(seg => seg.isMasked),
    [segments],
  );

  // Ranges currently being rewritten in this block
  const activeRanges = useMemo(
    () => rewritingRanges.filter(r => r.blockId === blockId),
    [rewritingRanges, blockId],
  );

  // Check if a character offset falls within a rewriting range
  const isInRewritingRange = (start: number, end: number) => {
    return activeRanges.some(r => start < r.end && end > r.start);
  };

  // No decorations and no rewriting ranges — render plain text
  if (decorations.length === 0 && activeRanges.length === 0) {
    return <>{text}</>;
  }

  // If we have rewriting ranges but no decorations, render with range-based blinking
  if (decorations.length === 0 && activeRanges.length > 0) {
    // Split text at range boundaries
    const parts: { text: string; isRewriting: boolean }[] = [];
    let pos = 0;
    for (const r of activeRanges.sort((a, b) => a.start - b.start)) {
      if (r.start > pos) parts.push({ text: text.slice(pos, r.start), isRewriting: false });
      parts.push({ text: text.slice(r.start, r.end), isRewriting: true });
      pos = r.end;
    }
    if (pos < text.length) parts.push({ text: text.slice(pos), isRewriting: false });

    return (
      <>
        {parts.map((p, i) => p.isRewriting ? (
          <span key={i} className="range-rewriting" style={{
            backgroundColor: toneToColor(speakerId || 'narrator', charColor || '#888', baseTone).replace(/[\d.]+\)$/, '0.12)'),
            borderRadius: 3,
            overflow: 'hidden',
          }}>
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ))}
      </>
    );
  }

  return (
    <>
      {segments.map((seg, i) => {
        // Determine styling based on mask state
        let fontWeight: number;
        let color: string;
        let textShadow: string | undefined;

        if (seg.isMasked) {
          // Bold pen look
          fontWeight = 650;
          color = '#111';
          textShadow = '0 0.3px 0 rgba(0,0,0,0.15)';
        } else if (hasMasks) {
          // Light pencil look (when block has masks)
          fontWeight = 300;
          color = '#999';
        } else {
          // Normal decorated text
          fontWeight = 400;
          color = '#2a2a2a';
        }

        const isRewriting = isInRewritingRange(seg.start, seg.end);

        return (
          <span
            key={`${seg.start}-${seg.end}`}
            data-seg={i}
            data-seg-start={seg.start}
            data-seg-end={seg.end}
            className={isRewriting ? 'range-rewriting' : undefined}
            style={{
              fontWeight,
              color,
              textShadow,
              transition: 'color 0.15s, font-weight 0.15s',
            }}
          >
            {seg.text}
          </span>
        );
      })}
    </>
  );
});
