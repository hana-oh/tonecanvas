/**
 * Emotion-based texture configurations for watercolor rendering.
 *
 * Each emotion type defines visual parameters that modify
 * how watercolor effects are rendered on dialogue blocks.
 */

export type EmotionType =
  | 'neutral'
  | 'anger'
  | 'sadness'
  | 'joy'
  | 'fear'
  | 'surprise'
  | 'pensive'
  | 'frustration'
  | 'affection'
  | 'sarcasm';

export interface TextureConfig {
  strokeVariance: number;   // 0-10, how irregular the brush stroke edges are
  grainDensity: number;     // 0-1, density of grain dots
  edgeSharpness: number;    // 0-1, how sharp (1) vs blurred (0) edges are
  speed: string;            // visual style hint
  bleedMultiplier?: number; // multiplier for bleed between blocks
  splashEffect?: boolean;   // burst/splash dots
  warmShift?: boolean;      // shift color warmer
  layers?: number;          // number of overlapping strokes
}

export const EMOTION_TEXTURES: Record<EmotionType, TextureConfig> = {
  neutral:     { strokeVariance: 2, grainDensity: 0.0, edgeSharpness: 0.5, speed: 'medium' },
  anger:       { strokeVariance: 8, grainDensity: 0.7, edgeSharpness: 0.2, speed: 'fast' },
  sadness:     { strokeVariance: 2, grainDensity: 0.1, edgeSharpness: 0.8, speed: 'slow', bleedMultiplier: 2.0 },
  joy:         { strokeVariance: 3, grainDensity: 0.0, edgeSharpness: 0.1, speed: 'medium' },
  fear:        { strokeVariance: 10, grainDensity: 0.5, edgeSharpness: 0.3, speed: 'jitter' },
  surprise:    { strokeVariance: 6, grainDensity: 0.3, edgeSharpness: 0.1, speed: 'burst', splashEffect: true },
  pensive:     { strokeVariance: 1, grainDensity: 0.0, edgeSharpness: 0.9, speed: 'smooth' },
  frustration: { strokeVariance: 7, grainDensity: 0.6, edgeSharpness: 0.15, speed: 'layered', layers: 3 },
  affection:   { strokeVariance: 2, grainDensity: 0.0, edgeSharpness: 0.7, speed: 'gentle', warmShift: true },
  sarcasm:     { strokeVariance: 4, grainDensity: 0.2, edgeSharpness: 0.4, speed: 'zigzag' },
};

export const EMOTION_LABELS: Record<EmotionType, { emoji: string; label: string; labelKr: string }> = {
  neutral:     { emoji: '😐', label: 'Neutral', labelKr: '중립' },
  anger:       { emoji: '😠', label: 'Anger', labelKr: '분노' },
  sadness:     { emoji: '😢', label: 'Sadness', labelKr: '슬픔' },
  joy:         { emoji: '😊', label: 'Joy', labelKr: '기쁨' },
  fear:        { emoji: '😨', label: 'Fear', labelKr: '공포' },
  surprise:    { emoji: '😮', label: 'Surprise', labelKr: '놀람' },
  pensive:     { emoji: '🤔', label: 'Pensive', labelKr: '사색' },
  frustration: { emoji: '😤', label: 'Frustration', labelKr: '좌절' },
  affection:   { emoji: '🥰', label: 'Affection', labelKr: '애정' },
  sarcasm:     { emoji: '😏', label: 'Sarcasm', labelKr: '풍자' },
};
