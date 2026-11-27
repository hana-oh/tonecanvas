/**
 * 4 narrative perspective brush profiles.
 * Each perspective maps to distinct watercolor rendering characteristics.
 */

export type NarrativePerspective =
  | 'first_person_protagonist'
  | 'first_person_observer'
  | 'omniscient_author'
  | 'third_person_observer';

export type BrushTip = 'flat_wash' | 'round' | 'splatter' | 'dry_brush';

export interface BrushTextureProfile {
  brushTip: BrushTip;
  wetness: number;           // 0–1
  edgeIrregularity: number;  // 0–1
  bleedMultiplier: number;   // 0–2
  granulation: number;       // 0–1
  colorSaturation: number;   // 0–1.5
}

export const BRUSH_TYPES: Record<NarrativePerspective, BrushTextureProfile> = {
  first_person_protagonist: {
    brushTip: 'flat_wash',
    wetness: 0.85,           // very wet — thick bleed edges, visible horizontal bands
    edgeIrregularity: 0.5,   // moderate irregularity
    bleedMultiplier: 1.8,
    granulation: 0.15,        // low — smooth wash
    colorSaturation: 1.2,    // rich saturated color
  },
  first_person_observer: {
    brushTip: 'round',
    wetness: 0.6,            // medium — smooth central glow
    edgeIrregularity: 0.2,   // smooth clean edges
    bleedMultiplier: 1.2,
    granulation: 0.1,         // minimal
    colorSaturation: 0.9,
  },
  omniscient_author: {
    brushTip: 'splatter',
    wetness: 0.5,
    edgeIrregularity: 0.3,
    bleedMultiplier: 1.0,
    granulation: 0.6,         // high — drives particle density
    colorSaturation: 1.0,
  },
  third_person_observer: {
    brushTip: 'dry_brush',
    wetness: 0.2,            // very dry — prominent streaks, gaps
    edgeIrregularity: 0.6,   // rough edges
    bleedMultiplier: 0.4,
    granulation: 0.5,         // texture dots between streaks
    colorSaturation: 0.7,    // muted
  },
};

export const PERSPECTIVE_INFO: Record<NarrativePerspective, {
  label: string;
  shortLabel: string;
  labelKr: string;
  description: string;
  shortcut: string;
}> = {
  first_person_protagonist: {
    label: 'Flat Brush',
    shortLabel: 'Flat',
    labelKr: '1P Protagonist',
    description: '1st person protagonist — flat wash brush for broad strokes. High bleed, high saturation',
    shortcut: '1',
  },
  first_person_observer: {
    label: 'Round Brush',
    shortLabel: 'Round',
    labelKr: '1P Observer',
    description: '1st person observer — smooth round brush. Moderate bleed',
    shortcut: '2',
  },
  omniscient_author: {
    label: 'Style Brush',
    shortLabel: 'Style',
    labelKr: 'Omniscient',
    description: 'Omniscient author — clean splatter texture. Neat edges',
    shortcut: '3',
  },
  third_person_observer: {
    label: 'Detail Brush',
    shortLabel: 'Detail',
    labelKr: '3P Observer',
    description: '3rd person observer — dry detail brush. Fine texture, streak effect',
    shortcut: '4',
  },
};

/** Minimal brush profile for UI elements (buttons, dividers) */
export const MINIMAL_BRUSH: BrushTextureProfile = {
  brushTip: 'flat_wash',
  wetness: 0.4,
  edgeIrregularity: 0.2,
  bleedMultiplier: 0,
  granulation: 0,
  colorSaturation: 0.8,
};

// ══════════════════════════════════════════════════════
// 3-Brush Narrative Layer System
// ══════════════════════════════════════════════════════

/** 6 visual layer types for the 3-brush narrative visualization */
export type NarrativeLayerType =
  | 'wash_clean'           // 대사 (" ") — 깨끗한 워시 (Clean Wash)
  | 'wash_bleeding'        // 속마음 (' ') — 번지는 워시 (Bleeding Wash)
  | 'fine_solid'           // 3인칭 전지적 — 세필붓 실선
  | 'fine_dashed'          // 3인칭 관찰자 — 세필붓 점선
  | 'thick_continuous'     // 1인칭 주인공 — 두꺼운 붓 연속 획
  | 'thick_intermittent';  // 1인칭 관찰자 — 두꺼운 붓 단속 획

/** Map NarrativePerspective → NarrativeLayerType for narration blocks */
export const PERSPECTIVE_TO_LAYER: Record<NarrativePerspective, NarrativeLayerType> = {
  omniscient_author: 'fine_solid',
  third_person_observer: 'fine_dashed',
  first_person_protagonist: 'thick_continuous',
  first_person_observer: 'thick_intermittent',
};

export interface NarrativeLayerParams {
  category: 'wash' | 'fine_underline' | 'thick_underline';
  labelKr: string;
  label: string;
  opacity: [number, number];
  /** Wash: edge blur in px */
  edgeBlur?: number;
  /** Wash: edge irregularity variance in px */
  edgeVariance?: number;
  /** Underline: stroke width [min, max] px */
  lineWidth?: [number, number];
  /** Underline: dash pattern [on, off] or null for solid */
  dashPattern?: number[] | null;
  /** Underline: hand tremor amplitude ±px */
  tremor?: number;
  /** Underline: taper at start/end */
  taper?: boolean;
  /** Underline: pressure variation [min, max] multiplier */
  pressureRange?: [number, number];
}

export const NARRATIVE_LAYER_CONFIG: Record<NarrativeLayerType, NarrativeLayerParams> = {
  wash_clean: {
    category: 'wash',
    labelKr: 'Dialogue',
    label: 'Dialogue',
    opacity: [0.25, 0.38],
    edgeBlur: 1.5,
    edgeVariance: 0,
  },
  wash_bleeding: {
    category: 'wash',
    labelKr: 'Inner Thought',
    label: 'Inner Thought',
    opacity: [0.22, 0.35],
    edgeBlur: 8,
    edgeVariance: 6,
  },
  fine_solid: {
    category: 'fine_underline',
    labelKr: '3P Omniscient',
    label: '3P Omniscient',
    opacity: [0.55, 0.70],
    lineWidth: [1.0, 1.5],
    dashPattern: null,
    tremor: 0.3,
    taper: true,
  },
  fine_dashed: {
    category: 'fine_underline',
    labelKr: '3P Observer',
    label: '3P Observer',
    opacity: [0.55, 0.70],
    lineWidth: [1.0, 1.5],
    dashPattern: [4, 2.5],
    tremor: 0.3,
    taper: true,
  },
  thick_continuous: {
    category: 'thick_underline',
    labelKr: '1P Protagonist',
    label: '1P Protagonist',
    opacity: [0.55, 0.72],
    lineWidth: [2.8, 4.0],
    dashPattern: null,
    tremor: 0.5,
    taper: true,
    pressureRange: [0.6, 1.0],
  },
  thick_intermittent: {
    category: 'thick_underline',
    labelKr: '1P Observer',
    label: '1P Observer',
    opacity: [0.55, 0.72],
    lineWidth: [2.8, 4.0],
    dashPattern: [12, 4],
    tremor: 0.5,
    taper: true,
    pressureRange: [0.6, 1.0],
  },
};
