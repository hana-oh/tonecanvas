/**
 * Decoration engine — computes non-overlapping text segments from decorations.
 *
 * Given a block's text and its decorations, produces segments split at every
 * decoration boundary with merged tones and mask states.
 */

import type { TextRangeDecoration, TextSegment } from '../types/textRange';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import { lerpTone } from '../components/watercolor/lib/toneToColor';

/**
 * Split block text into non-overlapping segments at decoration boundaries.
 * Each segment carries the merged tone from all overlapping decorations.
 */
export function computeSegments(
  blockId: string,
  text: string,
  decorations: TextRangeDecoration[],
  baseTone: ToneValues,
): TextSegment[] {
  if (text.length === 0) return [];

  if (decorations.length === 0) {
    return [{
      blockId,
      start: 0,
      end: text.length,
      text,
      decorations: [],
      isMasked: false,
      tone: baseTone,
    }];
  }

  // Collect all boundary points
  const boundaries = new Set<number>();
  boundaries.add(0);
  boundaries.add(text.length);
  for (const d of decorations) {
    boundaries.add(Math.max(0, d.start));
    boundaries.add(Math.min(text.length, d.end));
  }

  const sorted = Array.from(boundaries).sort((a, b) => a - b);
  const segments: TextSegment[] = [];

  for (let i = 0; i < sorted.length - 1; i++) {
    const start = sorted[i];
    const end = sorted[i + 1];
    if (start >= end) continue;

    // Find all decorations overlapping [start, end)
    const overlapping = decorations.filter(d => d.start < end && d.end > start);

    // Merge tones: layer decorations on top of baseTone in order
    let mergedTone = { ...baseTone };
    let isMasked = false;

    for (const d of overlapping) {
      if (d.isMasked) {
        isMasked = true;
      } else {
        mergedTone = lerpTone(mergedTone, d.tone, 0.7);
      }
    }

    segments.push({
      blockId,
      start,
      end,
      text: text.slice(start, end),
      decorations: overlapping,
      isMasked,
      tone: mergedTone,
    });
  }

  return segments;
}

/**
 * Adjust decoration offsets after a text edit.
 *
 * For prototype: simple approach —
 * - Decorations entirely before edit: unchanged
 * - Decorations entirely after edit: shift by delta
 * - Decorations overlapping edit: remove (invalidate)
 * - Pure insertions inside a decoration: expand it
 */
export function adjustDecorationsAfterEdit(
  decorations: TextRangeDecoration[],
  editOffset: number,
  deleteLen: number,
  insertLen: number,
): TextRangeDecoration[] {
  const delta = insertLen - deleteLen;

  return decorations.reduce<TextRangeDecoration[]>((acc, d) => {
    // Decoration is entirely before the edit: unchanged
    if (d.end <= editOffset) {
      acc.push(d);
      return acc;
    }

    // Decoration starts at or after edit end: shift
    if (d.start >= editOffset + deleteLen) {
      acc.push({ ...d, start: d.start + delta, end: d.end + delta });
      return acc;
    }

    // Pure insertion inside the decoration: expand it
    if (deleteLen === 0 && d.start <= editOffset && d.end >= editOffset) {
      acc.push({ ...d, end: d.end + insertLen });
      return acc;
    }

    // Otherwise: decoration overlaps the edit region, invalidate it
    return acc;
  }, []);
}
