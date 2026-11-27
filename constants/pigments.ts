/**
 * 16 watercolor pigments mapped to 8 tone axes (1 per pole per axis).
 * Each axis has a low-pole and high-pole pigment color.
 */

export type ToneAxisId = 'directness' | 'warmth' | 'humor' | 'politeness' | 'formality' | 'certainty' | 'complexity' | 'intensity';

export interface Pigment {
  id: string;
  name: string;
  hex: string;
  axis: ToneAxisId;
  pole: 'low' | 'high';
}

export const PIGMENTS: Pigment[] = [
  // ─── Warmth (cold ↔ warm) — RED ───
  { id: 'cold-steel',       name: 'Blush Pink',       hex: '#f2d5d5', axis: 'warmth',     pole: 'low'  },
  { id: 'warm-green',       name: 'Cadmium Red',      hex: '#c1292e', axis: 'warmth',     pole: 'high' },

  // ─── Humor (serious ↔ playful) — ORANGE ───
  { id: 'serious-umber',    name: 'Alizarin Crimson', hex: '#a4133c', axis: 'humor',      pole: 'low'  },
  { id: 'playful-blue',     name: 'Burnt Orange',     hex: '#e07b39', axis: 'humor',      pole: 'high' },

  // ─── Intensity (calm ↔ intense) — YELLOW ───
  { id: 'calm-buff',        name: 'Raw Sienna',       hex: '#c68642', axis: 'intensity',  pole: 'low'  },
  { id: 'intense-indigo',   name: 'Yellow Ochre',     hex: '#d4b843', axis: 'intensity',  pole: 'high' },

  // ─── Directness (indirect ↔ direct) — GREEN ───
  { id: 'indirect-blush',   name: 'Steel Blue',       hex: '#8bb8d8', axis: 'directness', pole: 'low'  },
  { id: 'direct-red',       name: 'Sap Green',        hex: '#5aaa6e', axis: 'directness', pole: 'high' },

  // ─── Politeness (blunt ↔ polite) — BLUE ───
  { id: 'blunt-crimson',    name: 'Burnt Umber',      hex: '#6b4423', axis: 'politeness', pole: 'low'  },
  { id: 'polite-orange',    name: 'Cerulean Blue',    hex: '#3a7abf', axis: 'politeness', pole: 'high' },

  // ─── Formality (casual ↔ formal) — INDIGO ───
  { id: 'casual-sienna',    name: 'Buff Titanium',    hex: '#f2e6c9', axis: 'formality',  pole: 'low'  },
  { id: 'formal-indigo',    name: 'Indigo',           hex: '#4861c4', axis: 'formality',  pole: 'high' },

  // ─── Certainty (hesitant ↔ assertive) — PURPLE ───
  { id: 'hesitant-coral',   name: 'Coral',            hex: '#e8816d', axis: 'certainty',  pole: 'low'  },
  { id: 'assertive-purple', name: 'Dioxazine Purple', hex: '#8b5fc7', axis: 'certainty',  pole: 'high' },

  // ─── Complexity (simple ↔ complex) — (not in main 7 axes) ───
  { id: 'simple-naples',    name: 'Naples Yellow',    hex: '#f0d68a', axis: 'complexity', pole: 'low'  },
  { id: 'complex-violet',   name: 'Violet',           hex: '#9966cc', axis: 'complexity', pole: 'high' },
];

export const PIGMENT_MAP: Record<string, Pigment> = Object.fromEntries(
  PIGMENTS.map(p => [p.id, p])
);

/** Get pigments for an axis at a specific pole */
export function getPigmentsByAxisPole(
  axis: ToneAxisId,
  pole: Pigment['pole'],
): Pigment[] {
  return PIGMENTS.filter(p => p.axis === axis && p.pole === pole);
}

// ── TONE_AXES constant for UI (slider layout) ──

export interface ToneAxisConfig {
  id: ToneAxisId;
  label: string;
  lowLabel: string;
  highLabel: string;
  pigmentColor: string;
  sliderTrackGradient: [string, string];
}

export const TONE_AXES: ToneAxisConfig[] = [
  // === Expression ===
  { id: 'warmth',      label: 'Warmth',      lowLabel: 'Cold',       highLabel: 'Warm',      pigmentColor: '#c1292e', sliderTrackGradient: ['#f5f0e6', '#c1292e'] }, // Red
  { id: 'humor',       label: 'Humor',       lowLabel: 'Serious',    highLabel: 'Playful',   pigmentColor: '#e07b39', sliderTrackGradient: ['#f5f0e6', '#e07b39'] }, // Orange
  { id: 'intensity',   label: 'Intensity',   lowLabel: 'Calm',       highLabel: 'Intense',   pigmentColor: '#d4b843', sliderTrackGradient: ['#f5f0e6', '#d4b843'] }, // Yellow

  // === Pragmatics ===
  { id: 'directness',  label: 'Directness',  lowLabel: 'Indirect',   highLabel: 'Direct',    pigmentColor: '#5aaa6e', sliderTrackGradient: ['#f5f0e6', '#5aaa6e'] }, // Green
  { id: 'politeness',  label: 'Politeness',  lowLabel: 'Blunt',      highLabel: 'Polite',    pigmentColor: '#3a7abf', sliderTrackGradient: ['#f5f0e6', '#3a7abf'] }, // Blue
  { id: 'formality',   label: 'Formality',   lowLabel: 'Casual',     highLabel: 'Formal',    pigmentColor: '#4861c4', sliderTrackGradient: ['#f5f0e6', '#4861c4'] }, // Indigo
  { id: 'certainty',   label: 'Certainty',   lowLabel: 'Hesitant',   highLabel: 'Assertive', pigmentColor: '#8b5fc7', sliderTrackGradient: ['#f5f0e6', '#8b5fc7'] }, // Purple
];
