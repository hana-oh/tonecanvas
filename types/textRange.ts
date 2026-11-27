/**
 * Text range types — sub-block text selection and decoration model.
 */

import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import type { BrushStyleType } from '../renderers/watercolorRenderer';
import type { EmotionType } from '../renderers/emotionTextures';

/** A character-offset range within a specific block */
export interface TextRange {
  blockId: string;
  startOffset: number;
  endOffset: number;
}

/** A single decoration applied to a text range */
export interface TextRangeDecoration {
  id: string;
  blockId: string;
  start: number;
  end: number;
  tone: ToneValues;
  brushStyle: BrushStyleType;
  emotionType: EmotionType;
  isMasked: boolean;
  waterAmount: number;
}

/** The currently active text selection (from mouse drag) */
export interface TextSelection {
  ranges: TextRange[];
  text: string;
}

/** A computed segment for rendering: result of splitting block text at decoration boundaries */
export interface TextSegment {
  blockId: string;
  start: number;
  end: number;
  text: string;
  decorations: TextRangeDecoration[];
  isMasked: boolean;
  tone: ToneValues;
}
