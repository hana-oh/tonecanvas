/**
 * Bridge between narrative perspectives and brush rendering profiles.
 */

import { BRUSH_TYPES, MINIMAL_BRUSH, type NarrativePerspective, type BrushTextureProfile } from '../constants/narrativeBrushes';

export function getBrushProfile(perspective: NarrativePerspective): BrushTextureProfile {
  return BRUSH_TYPES[perspective];
}

export function getMinimalBrush(): BrushTextureProfile {
  return MINIMAL_BRUSH;
}

export { type BrushTextureProfile, type NarrativePerspective };
