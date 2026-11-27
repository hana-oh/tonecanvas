/**
 * Classifies a ContentBlock into one of 6 NarrativeLayerType values
 * using existing extraction data (no additional LLM calls needed).
 *
 * Mapping:
 *   dialogue → wash_clean
 *   thought (subtext === text) → wash_bleeding
 *   narration + perspective → fine/thick underline variants
 */

import type { ContentBlock } from '../types';
import { PERSPECTIVE_TO_LAYER, type NarrativeLayerType, type NarrativePerspective } from '../constants/narrativeBrushes';

export function classifyNarrativeLayer(block: ContentBlock): NarrativeLayerType | undefined {
  // Dialogue → clean wash
  if (block.type === 'dialogue') return 'wash_clean';

  // Inner thought (extracted as 'thought', stored as narration with subtext === text)
  if (
    block.type === 'narration' &&
    block.attributes.subtext &&
    block.attributes.subtext === block.text
  ) {
    return 'wash_bleeding';
  }

  // Narration → use extractedPerspective from LLM extraction
  const perspective = block.attributes.extractedPerspective as NarrativePerspective | undefined;
  if (perspective && perspective in PERSPECTIVE_TO_LAYER) {
    return PERSPECTIVE_TO_LAYER[perspective];
  }

  // No explicit perspective → no underline; narration falls through to wash rendering
  return undefined;
}
