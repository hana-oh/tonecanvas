/**
 * Watercolor canvas store — Zustand + Immer.
 *
 * Manages block tones, character layer visibility, selection,
 * tool state, brush settings (emotion, style), sponge, stencil, mask,
 * per-block effects, and undo/redo.
 */

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { ToneValues } from './toneToColor';
import { lerpTone, extractTone, DEFAULT_TONE } from './toneToColor';
import type { ContentBlock } from '../../../types';
import { useStore } from '../../../store';
import type { EmotionType } from '../../../renderers/emotionTextures';
import type { BrushStyleType, WatercolorEffect } from '../../../renderers/watercolorRenderer';
import type { NarrativePerspective } from '../../../constants/narrativeBrushes';
import { colorToApproxTone } from '../../../engine/pigmentMixer';
import type { StencilShape } from '../../../renderers/stencilShapes';
import { STENCIL_SHAPES } from '../../../renderers/stencilShapes';
import type { TextSelection, TextRangeDecoration } from '../../../types/textRange';
import { adjustDecorationsAfterEdit } from '../../../lib/decorationEngine';
import type { MorphWord } from '../../../lib/text-morph';
import type { StencilTermAnalysis, StencilOccurrence } from '../../../lib/stencil-analysis-cache';
import { useConsistencyLayerStore } from '../../../store/consistencyLayerStore';

// ── Stencil Popup ──

export interface ReviewedStamp {
  blockId: string;
  startOffset: number;
  endOffset: number;
  shape: StencilShape;
  color: string;
}

export interface StencilPopupState {
  active: boolean;
  phase: 'summary' | 'navigator' | 'endSummary';
  track: 'fast' | 'discovery';
  existingTermId?: string;
  existingLayerId?: string;
  // Term info
  primaryTerm: string;
  variants: string[];
  termColor: string;
  termShape: StencilShape;
  // Position anchor (relative to scroll content)
  anchorRect: { x: number; y: number; w: number; h: number } | null;
  anchorBlockId: string;
  // Phase 1 - Summary
  summaryData: StencilTermAnalysis | null;
  summaryLoading: boolean;
  // Phase 2 - Navigator
  occurrences: StencilOccurrence[];
  currentIndex: number;
  reviewResults: Record<number, 'accept' | 'change' | 'skip'>;
  changedTexts: Record<number, string>;
  changeExpanded: boolean;
  changeSuggestions: { text: string; reason: string }[] | null;
  changeSuggestionsLoading: boolean;
  // Reviewed stamps
  reviewedStamps: ReviewedStamp[];
}

// ── Character with visibility (= layer) ──

export interface WCharacter {
  id: string;
  name: string;
  baseHue: number;
  color: string;
  visible: boolean;
  colorVisible: boolean;
}

// ── Undo entry ──

export interface UndoAction {
  blockId: string;
  before: ToneValues;
  after: ToneValues;
}

/** Undo entry for text rewrites (LLM-based modifications) */
export interface TextUndoAction {
  changes: { blockId: string; oldText: string; newText: string }[];
  /** Tone snapshots for restoring color overlay on undo/redo */
  tonesBefore?: Record<string, ToneValues>;
  tonesAfter?: Record<string, ToneValues>;
  effectsBefore?: Record<string, import('../../../renderers/watercolorRenderer').WatercolorEffect>;
  effectsAfter?: Record<string, import('../../../renderers/watercolorRenderer').WatercolorEffect>;
}

// ── Tool ──

export type ToolId = 'cursor' | 'brush' | 'spoid' | 'sponge' | 'stencil';

// ── Stencil ──

export interface StencilGroup {
  id: string;
  primaryTerm: string;
  synonyms: string[];
  characterId: string;
  shape: StencilShape;
}

// ── Store ──

interface WatercolorState {
  // Per-block tones
  blockTones: Record<string, ToneValues>;
  originalTones: Record<string, ToneValues>;

  // Characters (layers)
  wCharacters: WCharacter[];

  // Selection
  selectedBlockIds: string[];
  hoveredBlockId: string | null;

  // Tool
  activeTool: ToolId;

  // Brush settings
  brushTone: ToneValues;
  brushSize: number;
  brushOpacity: number;
  brushEmotion: EmotionType;
  brushStyle: BrushStyleType;

  // Water & narrative perspective
  waterAmount: number;
  activeBrushType: NarrativePerspective;

  // Sponge settings
  spongeStrength: number;

  // Stencil
  stencilGroups: StencilGroup[];
  characterShapes: Record<string, StencilShape>;
  stencilSearching: boolean;
  stencilPopup: StencilPopupState | null;
  stencilHighlightBlockId: string | null;

  // Mask (block-level, kept for backward compat)
  maskedBlockIds: string[];

  // Text-range selection & decorations
  textSelection: TextSelection | null;
  blockDecorations: Record<string, TextRangeDecoration[]>;

  // Per-block watercolor effects
  blockEffects: Record<string, WatercolorEffect>;

  // Paint trail (brush drag — ephemeral)
  paintTrail: { x: number; y: number; timestamp: number }[];
  isPainting: boolean;

  // Tool animations (ephemeral)
  spoidAnimation: {
    sourceRect: { x: number; y: number; width: number; height: number };
    targetPos: { x: number; y: number };
    color: string;
    startTime: number;
  } | null;
  spongeAnimation: {
    rect: { x: number; y: number; width: number; height: number };
    leftColor: string;
    rightColor: string;
    startTime: number;
  } | null;

  // Viewport
  viewportY: number;
  viewportHeight: number;

  // Undo (tone)
  undoStack: UndoAction[];
  redoStack: UndoAction[];

  // Undo (text rewrites)
  textUndoStack: TextUndoAction[];
  textRedoStack: TextUndoAction[];

  // Rewrite preview (right-click → right panel preview)
  rewritePreview: {
    active: boolean;
    targetTone: ToneValues;
    originalTones: Record<string, ToneValues>;
    isRewriting: boolean;
  } | null;
  morphWords: Record<string, MorphWord[]>;
  rewritingBlockIds: string[];
  /** Text ranges currently being rewritten by LLM (brush drag) */
  rewritingRanges: { blockId: string; start: number; end: number }[];

  // ── Actions ──

  initFromBlocks: (blocks: ContentBlock[], characters: { id: string; name: string; color: string }[]) => void;

  toggleCharacterVisibility: (id: string) => void;
  toggleCharacterColorVisibility: (id: string) => void;
  setOnlyVisible: (ids: string[]) => void;

  selectBlock: (id: string, multi: boolean) => void;
  selectBlocks: (ids: string[]) => void;
  selectBySpeaker: (speaker: string, blocks: ContentBlock[]) => void;
  clearSelection: () => void;
  setHoveredBlock: (id: string | null) => void;

  setActiveTool: (tool: ToolId) => void;
  setBrushTone: (tone: ToneValues) => void;
  setBrushSize: (s: number) => void;
  setBrushOpacity: (o: number) => void;
  setBrushEmotion: (emotion: EmotionType) => void;
  setBrushStyle: (style: BrushStyleType) => void;
  setBlockBrushType: (blockId: string, perspective: NarrativePerspective) => void;

  setWaterAmount: (amount: number) => void;
  setActiveBrushType: (type: NarrativePerspective) => void;

  setSpongeStrength: (strength: number) => void;

  // Stencil actions
  addStencilGroup: (term: string, characterId: string) => void;
  addStencilGroupSimple: (term: string) => void;
  addTermToGroup: (groupId: string, term: string) => void;
  removeTermFromGroup: (groupId: string, term: string) => void;
  removeStencilGroup: (groupId: string) => void;
  setCharacterShape: (characterId: string, shape: StencilShape) => void;
  setStencilSearching: (v: boolean) => void;
  setPrimaryTerm: (groupId: string, term: string) => void;

  // Stencil popup actions
  openStencilPopup: (params: Omit<StencilPopupState, 'phase' | 'occurrences' | 'currentIndex' | 'reviewResults' | 'changedTexts' | 'changeExpanded' | 'changeSuggestions' | 'changeSuggestionsLoading' | 'reviewedStamps'>) => void;
  closeStencilPopup: () => void;
  setStencilSummaryData: (data: StencilTermAnalysis) => void;
  setStencilSummaryLoading: (v: boolean) => void;
  startBlockNavigation: (occurrences: StencilOccurrence[]) => void;
  navigateToOccurrence: (index: number) => void;
  navigateNext: () => void;
  navigatePrev: () => void;
  reviewAccept: () => void;
  reviewChange: (newText: string) => void;
  reviewSkip: () => void;
  expandChangePanel: () => void;
  collapseChangePanel: () => void;
  setChangeSuggestions: (suggestions: { text: string; reason: string }[] | null) => void;
  setChangeSuggestionsLoading: (v: boolean) => void;
  finishNavigation: () => void;
  addReviewedStamp: (stamp: ReviewedStamp) => void;
  updateStencilPopupAnchor: (rect: { x: number; y: number; w: number; h: number }, blockId: string) => void;

  // Mask actions (block-level)
  toggleMask: (blockId: string) => void;
  maskSelected: () => void;
  unmaskSelected: () => void;
  unmaskAll: () => void;
  isMasked: (blockId: string) => boolean;

  // Text-range selection actions
  setTextSelection: (sel: TextSelection | null) => void;
  clearTextSelection: () => void;
  applyBrushToSelection: () => void;
  maskSelection: () => void;
  unmaskSelection: () => void;
  pickToneFromSelection: () => void;
  applySpongeToSelection: () => void;
  clearBlockDecorations: (blockId: string) => void;
  onBlockTextChanged: (blockId: string, editOffset: number, deleteLen: number, insertLen: number) => void;

  // Real-time painting (drag = paint immediately)
  paintBlock: (blockId: string) => void;
  spongeBlock: (blockId: string) => void;
  pickToneFromCanvas: (r: number, g: number, b: number) => void;

  // Brush / Sponge apply (block-level, kept for backward compat)
  applyBrushToSelected: () => void;
  applySpongeToSelected: (orderedIds: string[]) => void;
  applySmudgeToSelected: (orderedIds: string[]) => void;
  pickToneFromBlock: (blockId: string) => void;

  // Paint trail actions
  startPainting: () => void;
  addPaintPoint: (x: number, y: number) => void;
  endPainting: () => void;
  clearPaintTrail: () => void;

  // Animation actions
  setSpoidAnimation: (anim: WatercolorState['spoidAnimation']) => void;
  setSpongeAnimation: (anim: WatercolorState['spongeAnimation']) => void;

  setViewportY: (y: number) => void;
  setViewportHeight: (h: number) => void;

  undo: () => void;
  redo: () => void;

  // Text rewrite undo/redo
  pushTextUndo: (changes: { blockId: string; oldText: string; newText: string }[], toneSnapshot?: Partial<Pick<TextUndoAction, 'tonesBefore' | 'tonesAfter' | 'effectsBefore' | 'effectsAfter'>>) => void;
  textUndo: () => void;
  textRedo: () => void;

  // Sampled tone (from spoid)
  sampledTone: ToneValues | null;
  sampledBlockId: string | null;
  setSampledTone: (tone: ToneValues) => void;
  clearSampledTone: () => void;

  // Rewrite preview actions
  activateRewritePreview: () => void;
  deactivateRewritePreview: (commit?: boolean) => void;
  setRewriteTargetToneAxis: (axis: keyof ToneValues, value: number) => void;
  setRewritingStatus: (v: boolean) => void;
  setMorphWords: (blockId: string, words: MorphWord[]) => void;
  clearAllMorphWords: () => void;
  setRewritingBlockIds: (ids: string[]) => void;
  clearRewritingBlockIds: () => void;
  setRewritingRanges: (ranges: { blockId: string; start: number; end: number }[]) => void;
  clearRewritingRanges: () => void;

  /** Copy block tone + effects from one block to another (used for Enter-split) */
  copyBlockState: (fromId: string, toId: string) => void;

  /** Clear all block-specific state so initFromBlocks re-initializes from scratch */
  resetForReExtraction: () => void;

  // Global visibility toggles
  globalColorsVisible: boolean;
  globalStencilsVisible: boolean;
  toggleGlobalColorsVisible: () => void;
  toggleGlobalStencilsVisible: () => void;
}

function hexToHue(hex: string): number {
  const r = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!r) return 0;
  const rr = parseInt(r[1], 16) / 255;
  const gg = parseInt(r[2], 16) / 255;
  const bb = parseInt(r[3], 16) / 255;
  const max = Math.max(rr, gg, bb), min = Math.min(rr, gg, bb);
  if (max === min) return 0;
  const d = max - min;
  let h = 0;
  switch (max) {
    case rr: h = ((gg - bb) / d + (gg < bb ? 6 : 0)) / 6; break;
    case gg: h = ((bb - rr) / d + 2) / 6; break;
    case bb: h = ((rr - gg) / d + 4) / 6; break;
  }
  return Math.round(h * 360);
}

export const useWatercolorStore = create<WatercolorState>()(
  immer((set, get) => ({
    blockTones: {},
    originalTones: {},
    wCharacters: [],
    selectedBlockIds: [] as string[],
    hoveredBlockId: null,

    activeTool: 'cursor' as ToolId,

    brushTone: { ...DEFAULT_TONE, certainty: 0.5 }, // certainty linked to waterAmount
    brushSize: 30,
    brushOpacity: 1.0,
    brushEmotion: 'neutral' as EmotionType,
    brushStyle: 'flat_wash' as BrushStyleType,

    waterAmount: 0.5,
    activeBrushType: 'omniscient_author' as NarrativePerspective,

    spongeStrength: 0.5,

    stencilGroups: [],
    characterShapes: {},
    stencilSearching: false,
    stencilPopup: null as StencilPopupState | null,
    stencilHighlightBlockId: null as string | null,

    maskedBlockIds: [] as string[],
    textSelection: null as TextSelection | null,
    blockDecorations: {} as Record<string, TextRangeDecoration[]>,
    blockEffects: {},

    paintTrail: [] as { x: number; y: number; timestamp: number }[],
    isPainting: false,
    spoidAnimation: null as WatercolorState['spoidAnimation'],
    spongeAnimation: null as WatercolorState['spongeAnimation'],

    viewportY: 0,
    viewportHeight: 600,
    undoStack: [],
    redoStack: [],
    textUndoStack: [] as TextUndoAction[],
    textRedoStack: [] as TextUndoAction[],

    rewritePreview: null,
    morphWords: {} as Record<string, MorphWord[]>,
    rewritingBlockIds: [] as string[],
    rewritingRanges: [] as { blockId: string; start: number; end: number }[],
    sampledTone: null as ToneValues | null,
    sampledBlockId: null as string | null,

    // Global visibility
    globalColorsVisible: true,
    globalStencilsVisible: true,

    // ── Init ──
    initFromBlocks: (blocks, characters) => {
      set(state => {
        // Build tones
        const tones: Record<string, ToneValues> = {};
        for (const b of blocks) {
          tones[b.id] = state.blockTones[b.id] || extractTone(b);
        }
        state.blockTones = tones;
        if (Object.keys(state.originalTones).length === 0) {
          state.originalTones = JSON.parse(JSON.stringify(tones));
        }

        // Build characters with visibility
        if (state.wCharacters.length === 0) {
          const wc: WCharacter[] = [
            { id: 'narrator', name: '서술자', baseHue: 220, color: '#64748b', visible: true, colorVisible: true },
          ];
          for (const c of characters) {
            if (c.id === 'narrator') continue;
            wc.push({
              id: c.id,
              name: c.name,
              baseHue: hexToHue(c.color),
              color: c.color,
              visible: true,
              colorVisible: true,
            });
          }
          state.wCharacters = wc;
        }

        // Auto-assign stencil shapes to characters if not set
        if (Object.keys(state.characterShapes).length === 0) {
          const shapes: Record<string, StencilShape> = {};
          characters.forEach((c, i) => {
            shapes[c.id] = STENCIL_SHAPES[i % STENCIL_SHAPES.length];
          });
          state.characterShapes = shapes;
        }

        // Auto-assign narrative perspective brushes for initial appearance
        // Rule: dialogue → always flat_wash (대사에는 시점 없음)
        //        narration/thought → extracted perspective or fallback
        if (Object.keys(state.blockEffects).length === 0) {
          const perspectives: NarrativePerspective[] = [
            'first_person_protagonist', 'first_person_observer',
            'omniscient_author', 'third_person_observer',
          ];
          for (const b of blocks) {
            if (b.type === 'heading') continue;

            if (b.type === 'dialogue') {
              // Dialogue: flat_wash only, NO narrativePerspective
              state.blockEffects[b.id] = {
                blockId: b.id,
                brushStyle: 'flat_wash',
                emotionType: 'neutral',
                tone: tones[b.id] || { ...DEFAULT_TONE },
                color: '',
                waterAmount: 0.5,
              };
            } else {
              // Narration/thought: use extracted perspective
              const extracted = (b.attributes as any)?.extractedPerspective;
              const perspective: NarrativePerspective =
                (extracted && perspectives.includes(extracted)) ? extracted : 'omniscient_author';
              state.blockEffects[b.id] = {
                blockId: b.id,
                brushStyle: 'flat_wash',
                emotionType: 'neutral',
                tone: tones[b.id] || { ...DEFAULT_TONE },
                color: '',
                narrativePerspective: perspective,
                waterAmount: 0.5,
              };
            }
          }
        }
      });
    },

    // ── Layer visibility ──
    toggleCharacterVisibility: (id) => {
      set(state => {
        const c = state.wCharacters.find(c => c.id === id);
        if (c) c.visible = !c.visible;
      });
    },
    toggleCharacterColorVisibility: (id) => {
      set(state => {
        const c = state.wCharacters.find(c => c.id === id);
        if (c) c.colorVisible = !c.colorVisible;
      });
    },
    setOnlyVisible: (ids) => {
      set(state => {
        for (const c of state.wCharacters) c.visible = ids.includes(c.id);
      });
    },

    // ── Selection ──
    selectBlock: (id, multi) => {
      set(state => {
        if (!multi) {
          state.selectedBlockIds = [id];
        } else {
          const idx = state.selectedBlockIds.indexOf(id);
          if (idx >= 0) {
            state.selectedBlockIds.splice(idx, 1);
          } else {
            state.selectedBlockIds.push(id);
          }
        }
      });
    },
    selectBlocks: (ids) => set(state => { state.selectedBlockIds = [...ids]; }),
    selectBySpeaker: (speaker, blocks) => {
      set(state => {
        state.selectedBlockIds = blocks
          .filter(b => (b.speakerId || 'narrator') === speaker)
          .map(b => b.id);
      });
    },
    clearSelection: () => set(state => { state.selectedBlockIds = []; }),
    setHoveredBlock: (id) => set(state => { state.hoveredBlockId = id; }),

    // ── Tool ──
    setActiveTool: (tool) => set(state => { state.activeTool = tool; state.selectedBlockIds = []; }),
    setBrushTone: (tone) => set(state => {
      // Snap all axes to 5 discrete stops {0, 0.25, 0.5, 0.75, 1.0}
      const s = (v: number | undefined) => v !== undefined ? Math.round(v * 4) / 4 : v;
      state.brushTone = {
        directness: s(tone.directness)!, warmth: s(tone.warmth)!, humor: s(tone.humor)!,
        politeness: s(tone.politeness)!, formality: s(tone.formality)!, certainty: s(tone.certainty)!,
        complexity: s(tone.complexity)!, intensity: s(tone.intensity)!,
      };
    }),
    setBrushSize: (s) => set(state => { state.brushSize = Math.max(10, Math.min(100, s)); }),
    setBrushOpacity: (o) => set(state => { state.brushOpacity = Math.max(0.1, Math.min(1, o)); }),
    setBrushEmotion: (emotion) => set(state => { state.brushEmotion = emotion; }),
    setBrushStyle: (style) => set(state => { state.brushStyle = style; }),
    setBlockBrushType: (blockId, perspective) => {
      set(state => {
        const existing = state.blockEffects[blockId];
        if (existing) {
          existing.narrativePerspective = perspective;
        } else {
          state.blockEffects[blockId] = {
            blockId,
            brushStyle: 'flat_wash',
            emotionType: 'neutral',
            tone: state.blockTones[blockId] || { ...DEFAULT_TONE },
            color: '',
            narrativePerspective: perspective,
            waterAmount: state.waterAmount,
          };
        }
      });
    },

    setWaterAmount: (amount) => set(state => {
      state.waterAmount = Math.max(0, Math.min(1, amount));
    }),
    setActiveBrushType: (type) => set(state => { state.activeBrushType = type; }),

    // ── Sponge ──
    setSpongeStrength: (strength) => set(state => { state.spongeStrength = Math.max(0, Math.min(1, strength)); }),

    // ── Stencil ──
    addStencilGroup: (term, characterId) => {
      set(state => {
        const shape = state.characterShapes[characterId] || 'star';
        state.stencilGroups.push({
          id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          primaryTerm: term,
          synonyms: [],
          characterId,
          shape,
        });
      });
    },
    addTermToGroup: (groupId, term) => {
      set(state => {
        const g = state.stencilGroups.find(g => g.id === groupId);
        if (g && !g.synonyms.includes(term) && g.primaryTerm !== term) {
          g.synonyms.push(term);
        }
      });
    },
    removeTermFromGroup: (groupId, term) => {
      set(state => {
        const g = state.stencilGroups.find(g => g.id === groupId);
        if (g) {
          g.synonyms = g.synonyms.filter(s => s !== term);
        }
      });
    },
    removeStencilGroup: (groupId) => {
      set(state => {
        state.stencilGroups = state.stencilGroups.filter(g => g.id !== groupId);
      });
    },
    setCharacterShape: (characterId, shape) => {
      set(state => {
        state.characterShapes[characterId] = shape;
        // Update any stencil groups for this character
        for (const g of state.stencilGroups) {
          if (g.characterId === characterId) g.shape = shape;
        }
      });
    },
    addStencilGroupSimple: (term) => {
      set(state => {
        state.stencilGroups.push({
          id: `sg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          primaryTerm: term,
          synonyms: [],
          characterId: '',
          shape: 'star',
        });
      });
    },
    setStencilSearching: (v) => set(state => { state.stencilSearching = v; }),
    setPrimaryTerm: (groupId, term) => {
      set(state => {
        const g = state.stencilGroups.find(g => g.id === groupId);
        if (g) g.primaryTerm = term;
      });
    },

    // ── Stencil Popup ──
    openStencilPopup: (params) => {
      set(state => {
        state.stencilPopup = {
          ...params,
          phase: 'summary',
          occurrences: [],
          currentIndex: 0,
          reviewResults: {},
          changedTexts: {},
          changeExpanded: false,
          changeSuggestions: null,
          changeSuggestionsLoading: false,
          reviewedStamps: [],
        };
      });
    },
    closeStencilPopup: () => {
      set(state => {
        state.stencilPopup = null;
        state.stencilHighlightBlockId = null;
      });
    },
    setStencilSummaryData: (data) => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.summaryData = data as any;
          state.stencilPopup.summaryLoading = false;
        }
      });
    },
    setStencilSummaryLoading: (v) => {
      set(state => {
        if (state.stencilPopup) state.stencilPopup.summaryLoading = v;
      });
    },
    startBlockNavigation: (occurrences) => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.phase = 'navigator';
          state.stencilPopup.occurrences = occurrences as any;
          state.stencilPopup.reviewResults = {};
          state.stencilPopup.changedTexts = {};
          // Start at the occurrence matching the anchor block (where user dragged)
          const anchorId = state.stencilPopup.anchorBlockId;
          let startIdx = 0;
          if (anchorId) {
            const found = occurrences.findIndex(o => o.blockId === anchorId);
            if (found >= 0) startIdx = found;
          }
          state.stencilPopup.currentIndex = startIdx;
          if (occurrences.length > 0) {
            state.stencilHighlightBlockId = occurrences[startIdx]?.blockId ?? occurrences[0].blockId;
          }
        }
      });
    },
    navigateToOccurrence: (index) => {
      set(state => {
        if (state.stencilPopup && index >= 0 && index < state.stencilPopup.occurrences.length) {
          state.stencilPopup.currentIndex = index;
          state.stencilPopup.changeExpanded = false;
          state.stencilPopup.changeSuggestions = null;
          state.stencilHighlightBlockId = state.stencilPopup.occurrences[index].blockId;
        }
      });
    },
    navigateNext: () => {
      const popup = get().stencilPopup;
      if (!popup) return;
      const currentIndex = popup.currentIndex;
      const currentResult = popup.reviewResults[currentIndex];
      const occ = popup.occurrences[currentIndex];

      if (popup.phase === 'navigator' && !currentResult && occ) {
        set(state => {
          if (!state.stencilPopup) return;
          const activePopup = state.stencilPopup;
          const activeOcc = activePopup.occurrences[activePopup.currentIndex];
          if (!activeOcc || activePopup.reviewResults[activePopup.currentIndex]) return;

          activePopup.reviewResults[activePopup.currentIndex] = 'skip';
          if (!activePopup.reviewedStamps.some(stamp =>
            stamp.blockId === activeOcc.blockId
            && stamp.startOffset === activeOcc.startOffset
            && stamp.endOffset === activeOcc.endOffset
          )) {
            activePopup.reviewedStamps.push({
              blockId: activeOcc.blockId,
              startOffset: activeOcc.startOffset,
              endOffset: activeOcc.endOffset,
              shape: activePopup.termShape,
              color: activePopup.termColor,
            });
          }
        });

        useConsistencyLayerStore.getState().addPersistentStamp({
          blockId: occ.blockId,
          shape: popup.termShape,
          color: popup.termColor,
          termKey: popup.primaryTerm.toLowerCase(),
        });
      }

      const next = popup.currentIndex + 1;
      if (next < popup.occurrences.length) {
        get().navigateToOccurrence(next);
      } else {
        get().finishNavigation();
      }
    },
    navigatePrev: () => {
      const popup = get().stencilPopup;
      if (!popup) return;
      const prev = popup.currentIndex - 1;
      if (prev >= 0) get().navigateToOccurrence(prev);
    },
    reviewAccept: () => {
      const popup = get().stencilPopup;
      set(state => {
        if (!state.stencilPopup) return;
        const idx = state.stencilPopup.currentIndex;
        state.stencilPopup.reviewResults[idx] = 'accept';
        const occ = state.stencilPopup.occurrences[idx];
        if (occ) {
          state.stencilPopup.reviewedStamps.push({
            blockId: occ.blockId,
            startOffset: occ.startOffset,
            endOffset: occ.endOffset,
            shape: state.stencilPopup.termShape,
            color: state.stencilPopup.termColor,
          });
        }
      });
      // Persist stamp to consistency layer store (block-level, survives edits)
      if (popup) {
        const occ = popup.occurrences[popup.currentIndex];
        if (occ) {
          useConsistencyLayerStore.getState().addPersistentStamp({
            blockId: occ.blockId,
            shape: popup.termShape,
            color: popup.termColor,
            termKey: popup.primaryTerm.toLowerCase(),
          });
        }
      }
      get().navigateNext();
    },
    reviewChange: (newText) => {
      const popup = get().stencilPopup;
      if (!popup) return;
      const idx = popup.currentIndex;
      const occ = popup.occurrences[idx];

      set(state => {
        if (!state.stencilPopup) return;
        state.stencilPopup.reviewResults[idx] = 'change';
        state.stencilPopup.changedTexts[idx] = newText;
        state.stencilPopup.changeExpanded = false;
        if (occ) {
          state.stencilPopup.reviewedStamps.push({
            blockId: occ.blockId,
            startOffset: occ.startOffset,
            endOffset: occ.startOffset + newText.length,
            shape: state.stencilPopup.termShape,
            color: state.stencilPopup.termColor,
          });
        }
      });

      // Apply text replacement to block immediately
      if (occ) {
        const mainStore = useStore.getState();
        let blockText = '';
        for (const scene of mainStore.novel.scenes) {
          const block = scene.blocks.find(b => b.id === occ.blockId);
          if (block) { blockText = block.text; break; }
        }
        if (blockText) {
          const updatedText = blockText.slice(0, occ.startOffset) + newText + blockText.slice(occ.endOffset);
          // Track undo before applying
          get().pushTextUndo([{ blockId: occ.blockId, oldText: blockText, newText: updatedText }]);
          mainStore.updateBlockText(occ.blockId, updatedText);

          // Adjust offsets in subsequent occurrences of same block
          const lenDiff = newText.length - (occ.endOffset - occ.startOffset);
          if (lenDiff !== 0) {
            set(state => {
              if (!state.stencilPopup) return;
              for (let i = idx + 1; i < state.stencilPopup.occurrences.length; i++) {
                const later = state.stencilPopup.occurrences[i];
                if (later.blockId === occ.blockId && later.startOffset >= occ.endOffset) {
                  later.startOffset += lenDiff;
                  later.endOffset += lenDiff;
                }
              }
            });
          }
        }

        // Auto-add to term variants if not already registered
        const variants = popup.variants;
        if (!variants.some(v => v.toLowerCase() === newText.toLowerCase())) {
          // Update popup state
          set(state => {
            if (state.stencilPopup) {
              state.stencilPopup.variants.push(newText);
            }
          });
          // Persist to consistency layer if term exists
          if (popup.track === 'fast' && popup.existingLayerId && popup.existingTermId) {
            useConsistencyLayerStore.getState().addVariant(
              popup.existingLayerId, popup.existingTermId,
              { text: newText, language: 'auto', isPreferred: false },
            );
          }
        }

        // Persist stamp
        useConsistencyLayerStore.getState().addPersistentStamp({
          blockId: occ.blockId,
          shape: popup.termShape,
          color: popup.termColor,
          termKey: popup.primaryTerm.toLowerCase(),
        });
      }
      get().navigateNext();
    },
    reviewSkip: () => {
      const popup = get().stencilPopup;
      set(state => {
        if (!state.stencilPopup) return;
        const idx = state.stencilPopup.currentIndex;
        state.stencilPopup.reviewResults[idx] = 'skip';
        const occ = state.stencilPopup.occurrences[idx];
        if (occ && !state.stencilPopup.reviewedStamps.some(stamp =>
          stamp.blockId === occ.blockId
          && stamp.startOffset === occ.startOffset
          && stamp.endOffset === occ.endOffset
        )) {
          state.stencilPopup.reviewedStamps.push({
            blockId: occ.blockId,
            startOffset: occ.startOffset,
            endOffset: occ.endOffset,
            shape: state.stencilPopup.termShape,
            color: state.stencilPopup.termColor,
          });
        }
      });
      if (popup) {
        const occ = popup.occurrences[popup.currentIndex];
        if (occ) {
          useConsistencyLayerStore.getState().addPersistentStamp({
            blockId: occ.blockId,
            shape: popup.termShape,
            color: popup.termColor,
            termKey: popup.primaryTerm.toLowerCase(),
          });
        }
      }
      get().navigateNext();
    },
    expandChangePanel: () => {
      set(state => {
        if (state.stencilPopup) state.stencilPopup.changeExpanded = true;
      });
    },
    collapseChangePanel: () => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.changeExpanded = false;
          state.stencilPopup.changeSuggestions = null;
        }
      });
    },
    setChangeSuggestions: (suggestions) => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.changeSuggestions = suggestions as any;
          state.stencilPopup.changeSuggestionsLoading = false;
        }
      });
    },
    setChangeSuggestionsLoading: (v) => {
      set(state => {
        if (state.stencilPopup) state.stencilPopup.changeSuggestionsLoading = v;
      });
    },
    finishNavigation: () => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.phase = 'endSummary';
          state.stencilPopup.changeExpanded = false;
          state.stencilHighlightBlockId = null;
        }
      });
    },
    addReviewedStamp: (stamp) => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.reviewedStamps.push(stamp as any);
        }
      });
    },
    updateStencilPopupAnchor: (rect, blockId) => {
      set(state => {
        if (state.stencilPopup) {
          state.stencilPopup.anchorRect = rect as any;
          state.stencilPopup.anchorBlockId = blockId;
        }
      });
    },

    // ── Mask ──
    toggleMask: (blockId) => {
      set(state => {
        const idx = state.maskedBlockIds.indexOf(blockId);
        if (idx >= 0) {
          state.maskedBlockIds.splice(idx, 1);
        } else {
          state.maskedBlockIds.push(blockId);
        }
      });
    },
    maskSelected: () => {
      set(state => {
        for (const id of state.selectedBlockIds) {
          if (!state.maskedBlockIds.includes(id)) {
            state.maskedBlockIds.push(id);
          }
        }
      });
    },
    unmaskSelected: () => {
      set(state => {
        const sel = new Set(state.selectedBlockIds);
        state.maskedBlockIds = state.maskedBlockIds.filter(id => !sel.has(id));
      });
    },
    unmaskAll: () => set(state => { state.maskedBlockIds = []; }),
    isMasked: (blockId) => get().maskedBlockIds.includes(blockId),

    // ── Text-range selection ──
    setTextSelection: (sel) => {
      set(state => {
        state.textSelection = sel;
        // Also derive selectedBlockIds for backward compat
        if (sel && sel.ranges.length > 0) {
          state.selectedBlockIds = [...new Set(sel.ranges.map(r => r.blockId))];
        }
      });
    },
    clearTextSelection: () => {
      set(state => {
        state.textSelection = null;
      });
    },

    // Apply brush tone to text selection as decorations
    applyBrushToSelection: () => {
      set(state => {
        const { textSelection, brushTone, brushOpacity, brushEmotion, brushStyle, maskedBlockIds, blockTones } = state;
        if (!textSelection || textSelection.ranges.length === 0) return;
        const maskedSet = new Set(maskedBlockIds);

        for (const range of textSelection.ranges) {
          // Skip entirely masked blocks
          if (maskedSet.has(range.blockId)) continue;

          const existing = state.blockDecorations[range.blockId] || [];
          const baseTone = blockTones[range.blockId] || brushTone;
          const decoTone = lerpTone(baseTone, brushTone, brushOpacity);

          const newDeco: TextRangeDecoration = {
            id: `deco-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            blockId: range.blockId,
            start: range.startOffset,
            end: range.endOffset,
            tone: decoTone,
            brushStyle,
            emotionType: brushEmotion,
            isMasked: false,
            waterAmount: state.waterAmount,
          };

          state.blockDecorations[range.blockId] = [...existing, newDeco];
          // Note: blockEffects NOT set here — text-range brush only applies
          // decoration to the selected range, not a block-level watercolor overlay.
        }
      });
    },

    // Apply mask to text selection
    maskSelection: () => {
      set(state => {
        const { textSelection, blockTones, brushStyle, brushEmotion } = state;
        if (!textSelection || textSelection.ranges.length === 0) return;

        for (const range of textSelection.ranges) {
          const existing = state.blockDecorations[range.blockId] || [];
          const baseTone = blockTones[range.blockId] || { ...DEFAULT_TONE };

          const maskDeco: TextRangeDecoration = {
            id: `mask-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            blockId: range.blockId,
            start: range.startOffset,
            end: range.endOffset,
            tone: baseTone,
            brushStyle,
            emotionType: brushEmotion,
            isMasked: true,
            waterAmount: state.waterAmount,
          };

          state.blockDecorations[range.blockId] = [...existing, maskDeco];
        }
      });
    },

    // Remove mask decorations overlapping selection
    unmaskSelection: () => {
      set(state => {
        const { textSelection } = state;
        if (!textSelection || textSelection.ranges.length === 0) return;

        for (const range of textSelection.ranges) {
          const decos = state.blockDecorations[range.blockId];
          if (!decos) continue;
          state.blockDecorations[range.blockId] = decos.filter(d => {
            if (!d.isMasked) return true;
            // Remove mask decorations that overlap this range
            return !(d.start < range.endOffset && d.end > range.startOffset);
          });
        }
      });
    },

    // Pick tone from first selected range's decoration
    pickToneFromSelection: () => {
      const { textSelection, blockDecorations, blockTones } = get();
      if (!textSelection || textSelection.ranges.length === 0) return;
      const range = textSelection.ranges[0];
      const decos = blockDecorations[range.blockId] || [];
      // Find decoration at the start of selection
      const deco = decos.find(d => !d.isMasked && d.start <= range.startOffset && d.end > range.startOffset);
      const tone = deco ? deco.tone : (blockTones[range.blockId] || null);
      if (tone) {
        set(state => { state.brushTone = { ...tone }; });
        useStore.getState().setActiveToneParams({
          color: '',
          axis1: Math.round(tone.formality * 100),
          axis2: Math.round(tone.politeness * 100),
          axis3: Math.round(tone.humor * 100),
        });
      }
    },

    // Sponge: blend tones of adjacent decorations in selected range
    applySpongeToSelection: () => {
      set(state => {
        const { textSelection, blockTones, spongeStrength, blockDecorations, brushStyle, brushEmotion } = state;
        if (!textSelection || textSelection.ranges.length === 0) return;

        for (const range of textSelection.ranges) {
          const baseTone = blockTones[range.blockId] || { ...DEFAULT_TONE };
          const decos = blockDecorations[range.blockId] || [];

          // Find decorations adjacent to the selection range
          const before = decos.filter(d => !d.isMasked && d.end <= range.startOffset).sort((a, b) => b.end - a.end)[0];
          const after = decos.filter(d => !d.isMasked && d.start >= range.endOffset).sort((a, b) => a.start - b.start)[0];
          const inside = decos.filter(d => !d.isMasked && d.start < range.endOffset && d.end > range.startOffset);

          // Determine target tone by blending with neighbors
          let targetTone = inside.length > 0 ? { ...inside[0].tone } : { ...baseTone };
          if (before) targetTone = lerpTone(targetTone, before.tone, spongeStrength * 0.4);
          if (after) targetTone = lerpTone(targetTone, after.tone, spongeStrength * 0.4);

          // Create a new decoration with the blended tone
          const newDeco: TextRangeDecoration = {
            id: `sponge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            blockId: range.blockId,
            start: range.startOffset,
            end: range.endOffset,
            tone: targetTone,
            brushStyle,
            emotionType: brushEmotion,
            isMasked: false,
            waterAmount: state.waterAmount,
          };

          // Remove existing non-mask decorations fully inside the range, add new
          state.blockDecorations[range.blockId] = [
            ...decos.filter(d => d.isMasked || d.end <= range.startOffset || d.start >= range.endOffset),
            newDeco,
          ];
        }
      });
    },

    // Clear all decorations for a block (e.g., on text edit)
    clearBlockDecorations: (blockId) => {
      set(state => {
        delete state.blockDecorations[blockId];
      });
    },

    // Adjust decoration offsets after a text edit
    onBlockTextChanged: (blockId, editOffset, deleteLen, insertLen) => {
      set(state => {
        const decos = state.blockDecorations[blockId];
        if (!decos || decos.length === 0) return;
        state.blockDecorations[blockId] = adjustDecorationsAfterEdit(decos, editOffset, deleteLen, insertLen);
      });
    },

    // ── Real-time painting (immediate during drag) ──
    paintBlock: (blockId) => {
      set(state => {
        if (state.maskedBlockIds.includes(blockId)) return;
        const baseTone = state.blockTones[blockId];
        if (!baseTone) return;
        // Small factor per call — accumulates as user drags over block repeatedly
        const factor = state.brushOpacity * 0.1;
        const newTone = lerpTone(baseTone, state.brushTone, factor);
        state.blockTones[blockId] = newTone;
        state.blockEffects[blockId] = {
          blockId,
          brushStyle: state.brushStyle,
          emotionType: state.brushEmotion,
          tone: newTone,
          color: '',
        };
        // Also add to selection so the block shows in right panel preview
        if (!state.selectedBlockIds.includes(blockId)) {
          state.selectedBlockIds.push(blockId);
        }
      });
    },
    // Sponge drag: add block to multi-selection (no tone change during drag)
    spongeBlock: (blockId) => {
      set(state => {
        const idx = state.selectedBlockIds.indexOf(blockId);
        if (idx >= 0) {
          state.selectedBlockIds.splice(idx, 1);
        } else {
          state.selectedBlockIds.push(blockId);
        }
      });
    },
    pickToneFromCanvas: (r, g, b) => {
      set(state => {
        // Reverse-map RGB to tone values using pigment proximity
        const approx = colorToApproxTone(r, g, b);
        state.brushTone = approx;
        state.sampledTone = { ...approx };
        state.sampledBlockId = null;
        // Auto-revert to cursor after spoid sampling
        state.activeTool = 'cursor';
      });
      // Sync to main store for right panel palette integration
      const tone = get().brushTone;
      const hex = `#${[r, g, b].map(x => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('')}`;
      useStore.getState().setActiveToneParams({
        color: hex,
        axis1: Math.round(tone.formality * 100),
        axis2: Math.round(tone.politeness * 100),
        axis3: Math.round(tone.humor * 100),
      });
    },

    // ── Brush apply (block-level) ──
    applyBrushToSelected: () => {
      set(state => {
        const { selectedBlockIds, brushTone, brushOpacity, blockTones, maskedBlockIds, brushEmotion, brushStyle } = state;
        const maskedSet = new Set(maskedBlockIds);
        for (const id of selectedBlockIds) {
          if (maskedSet.has(id)) continue; // skip masked
          const old = blockTones[id];
          if (!old) continue;
          const after = lerpTone(old, brushTone, brushOpacity);
          state.undoStack.push({ blockId: id, before: { ...old }, after });
          state.blockTones[id] = after;

          // Store the effect for rendering with narrative perspective
          state.blockEffects[id] = {
            blockId: id,
            brushStyle,
            emotionType: brushEmotion,
            tone: after,
            color: '', // computed at render time
            narrativePerspective: state.activeBrushType,
            waterAmount: state.waterAmount,
          };
        }
        state.redoStack = [];
      });
    },

    // ── Sponge apply: converge selected blocks toward their average tone ──
    applySpongeToSelected: (orderedIds) => {
      set(state => {
        if (orderedIds.length < 2) return;
        const { blockTones, spongeStrength, maskedBlockIds } = state;
        const maskedSet = new Set(maskedBlockIds);

        // Compute average tone of all selected (non-masked) blocks
        let sumD = 0, sumW = 0, sumH = 0, sumP = 0, sumF = 0;
        let sumCe = 0, sumCo = 0, sumI = 0, count = 0;
        for (const id of orderedIds) {
          if (maskedSet.has(id)) continue;
          const t = blockTones[id];
          if (!t) continue;
          sumD += t.directness;
          sumW += t.warmth;
          sumH += t.humor;
          sumP += t.politeness;
          sumF += t.formality;
          sumCe += t.certainty;
          sumCo += t.complexity;
          sumI += t.intensity;
          count++;
        }
        if (count === 0) return;
        const avgTone: ToneValues = {
          directness: sumD / count,
          warmth: sumW / count,
          humor: sumH / count,
          politeness: sumP / count,
          formality: sumF / count,
          certainty: sumCe / count,
          complexity: sumCo / count,
          intensity: sumI / count,
        };

        // Lerp each block toward the average by spongeStrength
        for (const id of orderedIds) {
          if (maskedSet.has(id)) continue;
          const curr = blockTones[id];
          if (!curr) continue;
          const blended = lerpTone(curr, avgTone, spongeStrength);
          state.undoStack.push({ blockId: id, before: { ...curr }, after: blended });
          state.blockTones[id] = blended;
        }
        state.redoStack = [];
      });
    },

    // ── Legacy smudge (kept for ContextPanel compatibility) ──
    applySmudgeToSelected: (orderedIds) => {
      set(state => {
        if (orderedIds.length < 2) return;
        const { blockTones, brushOpacity, maskedBlockIds } = state;
        const strength = brushOpacity;
        const maskedSet = new Set(maskedBlockIds);

        for (let i = 0; i < orderedIds.length; i++) {
          const id = orderedIds[i];
          if (maskedSet.has(id)) continue;
          const curr = blockTones[id];
          if (!curr) continue;
          const prev = i > 0 ? blockTones[orderedIds[i - 1]] : null;
          const next = i < orderedIds.length - 1 ? blockTones[orderedIds[i + 1]] : null;

          let blended = { ...curr };
          if (prev) blended = lerpTone(blended, prev, strength * 0.4);
          if (next) blended = lerpTone(blended, next, strength * 0.4);

          state.undoStack.push({ blockId: id, before: { ...curr }, after: blended });
          state.blockTones[id] = blended;
        }
        state.redoStack = [];
      });
    },

    // ── Picker ──
    pickToneFromBlock: (blockId) => {
      const tone = get().blockTones[blockId];
      if (tone) {
        set(state => {
          state.brushTone = { ...tone };
          state.sampledTone = { ...tone };
          state.sampledBlockId = blockId;
          // Auto-revert to cursor after spoid sampling
          state.activeTool = 'cursor';
        });
        // Sync to main store's activeToneParams
        useStore.getState().setActiveToneParams({
          color: '',
          axis1: Math.round(tone.formality * 100),
          axis2: Math.round(tone.politeness * 100),
          axis3: Math.round(tone.humor * 100),
        });
      }
    },

    // ── Paint trail (ephemeral brush stroke) ──
    startPainting: () => {
      set(state => {
        state.isPainting = true;
        state.paintTrail = [];
      });
    },
    addPaintPoint: (x, y) => {
      set(state => {
        if (!state.isPainting) return;
        state.paintTrail.push({ x, y, timestamp: Date.now() });
        // Keep trail manageable (max 500 points)
        if (state.paintTrail.length > 500) {
          state.paintTrail = state.paintTrail.slice(-400);
        }
      });
    },
    endPainting: () => {
      set(state => {
        state.isPainting = false;
        // Auto-revert to cursor after brush/sponge stroke
        if (state.activeTool === 'brush' || state.activeTool === 'sponge') {
          state.activeTool = 'cursor';
        }
      });
    },
    clearPaintTrail: () => {
      set(state => {
        state.paintTrail = [];
        state.isPainting = false;
      });
    },

    // ── Tool animations ──
    setSpoidAnimation: (anim) => {
      set(state => {
        state.spoidAnimation = anim;
      });
    },
    setSpongeAnimation: (anim) => {
      set(state => {
        state.spongeAnimation = anim;
      });
    },

    // ── Viewport ──
    setViewportY: (y) => set(state => { state.viewportY = Math.max(0, y); }),
    setViewportHeight: (h) => set(state => { state.viewportHeight = h; }),

    // ── Undo / Redo (tone) ──
    undo: () => {
      set(state => {
        const last = state.undoStack.pop();
        if (!last) return;
        const current = state.blockTones[last.blockId];
        if (current) {
          state.redoStack.push({ blockId: last.blockId, before: { ...current }, after: last.before });
        }
        state.blockTones[last.blockId] = last.before;
      });
    },
    redo: () => {
      set(state => {
        const last = state.redoStack.pop();
        if (!last) return;
        const current = state.blockTones[last.blockId];
        if (current) {
          state.undoStack.push({ blockId: last.blockId, before: { ...current }, after: last.after });
        }
        state.blockTones[last.blockId] = last.after;
      });
    },

    // ── Undo / Redo (text rewrites) ──
    pushTextUndo: (changes, toneSnapshot) => {
      set(state => {
        const action: TextUndoAction = { changes, ...toneSnapshot };
        state.textUndoStack.push(action);
        state.textRedoStack = [];
      });
    },
    textUndo: () => {
      const action = get().textUndoStack[get().textUndoStack.length - 1];
      if (!action) return;
      const { updateDialogueBatch } = useStore.getState();
      updateDialogueBatch(action.changes.map(c => ({ id: c.blockId, text: c.oldText })));
      set(state => {
        state.textUndoStack.pop();
        state.textRedoStack.push(action);
        // Restore tone/effect to before state
        if (action.tonesBefore) {
          for (const [id, t] of Object.entries(action.tonesBefore)) state.blockTones[id] = t;
        }
        if (action.effectsBefore) {
          for (const [id, e] of Object.entries(action.effectsBefore)) state.blockEffects[id] = e;
        }
      });
    },
    textRedo: () => {
      const action = get().textRedoStack[get().textRedoStack.length - 1];
      if (!action) return;
      const { updateDialogueBatch } = useStore.getState();
      updateDialogueBatch(action.changes.map(c => ({ id: c.blockId, text: c.newText })));
      set(state => {
        state.textRedoStack.pop();
        state.textUndoStack.push(action);
        // Restore tone/effect to after state
        if (action.tonesAfter) {
          for (const [id, t] of Object.entries(action.tonesAfter)) state.blockTones[id] = t;
        }
        if (action.effectsAfter) {
          for (const [id, e] of Object.entries(action.effectsAfter)) state.blockEffects[id] = e;
        }
      });
    },

    // ── Sampled tone ──
    setSampledTone: (tone) => set(state => {
      state.sampledTone = { ...tone };
      state.sampledBlockId = null;
    }),
    clearSampledTone: () => set(state => {
      state.sampledTone = null;
      state.sampledBlockId = null;
    }),

    // ── Rewrite Preview ──
    activateRewritePreview: () => {
      set(state => {
        const { selectedBlockIds, blockTones } = state;
        if (selectedBlockIds.length === 0) return;

        // Save original tones for selected blocks
        const origTones: Record<string, ToneValues> = {};
        let sumD = 0, sumW = 0, sumH = 0, sumP = 0, sumF = 0, sumCe = 0, sumCo = 0, sumI = 0;
        let count = 0;
        for (const id of selectedBlockIds) {
          const t = blockTones[id];
          if (!t) continue;
          origTones[id] = { ...t };
          sumD += t.directness; sumW += t.warmth; sumH += t.humor; sumP += t.politeness;
          sumF += t.formality; sumCe += t.certainty; sumCo += t.complexity; sumI += t.intensity;
          count++;
        }
        if (count === 0) return;

        const avgTone: ToneValues = {
          directness: sumD / count, warmth: sumW / count, humor: sumH / count,
          politeness: sumP / count, formality: sumF / count, certainty: sumCe / count,
          complexity: sumCo / count, intensity: sumI / count,
        };

        state.rewritePreview = {
          active: true,
          targetTone: avgTone,
          originalTones: origTones,
          isRewriting: false,
        };
        // Set brush tone to the average so sliders reflect the target
        state.brushTone = avgTone;
      });
    },

    deactivateRewritePreview: (commit?: boolean) => {
      set(state => {
        if (!state.rewritePreview) return;
        if (commit) {
          // Commit — keep current blockTones (already set to target via setRewriteTargetToneAxis)
          // and clear stale decorations for affected blocks
          for (const id of Object.keys(state.rewritePreview.originalTones)) {
            delete state.blockDecorations[id];
          }
        } else {
          // Cancel — restore original tones
          for (const [id, tone] of Object.entries(state.rewritePreview.originalTones)) {
            state.blockTones[id] = tone;
          }
        }
        state.rewritePreview = null;
        state.morphWords = {};
      });
    },

    setRewriteTargetToneAxis: (axis, value) => {
      set(state => {
        if (!state.rewritePreview) return;
        state.rewritePreview.targetTone[axis] = value;
        // Also update brushTone so sliders stay in sync
        state.brushTone[axis] = value;
        // Lerp each selected block from its original tone toward the new target
        const target = state.rewritePreview.targetTone;
        for (const [id, origTone] of Object.entries(state.rewritePreview.originalTones)) {
          state.blockTones[id] = lerpTone(origTone, target, 0.8);
        }
      });
    },

    setRewritingStatus: (v) => {
      set(state => {
        if (state.rewritePreview) state.rewritePreview.isRewriting = v;
      });
    },

    setMorphWords: (blockId, words) => {
      set(state => {
        state.morphWords[blockId] = words;
      });
    },

    clearAllMorphWords: () => {
      set(state => {
        state.morphWords = {};
      });
    },

    setRewritingBlockIds: (ids) => {
      set(state => {
        state.rewritingBlockIds = ids;
      });
    },

    clearRewritingBlockIds: () => {
      set(state => {
        state.rewritingBlockIds = [];
      });
    },

    setRewritingRanges: (ranges: { blockId: string; start: number; end: number }[]) => {
      set(state => { state.rewritingRanges = ranges; });
    },
    clearRewritingRanges: () => {
      set(state => { state.rewritingRanges = []; });
    },

    // ── Copy block state (Enter-split) ──
    copyBlockState: (fromId, toId) => {
      set(state => {
        if (state.blockTones[fromId]) {
          state.blockTones[toId] = { ...state.blockTones[fromId] };
        }
        if (state.originalTones[fromId]) {
          state.originalTones[toId] = { ...state.originalTones[fromId] };
        }
        if (state.blockEffects[fromId]) {
          state.blockEffects[toId] = { ...state.blockEffects[fromId], blockId: toId };
        }
      });
    },

    // ── Reset for re-extraction ──
    resetForReExtraction: () => {
      set(state => {
        state.blockTones = {};
        state.originalTones = {};
        state.wCharacters = [];
        state.blockEffects = {};
        state.blockDecorations = {};
        state.stencilGroups = [];
        state.characterShapes = {};
        state.stencilSearching = false;
        state.maskedBlockIds = [];
        state.selectedBlockIds = [];
        state.textSelection = null;
        state.undoStack = [];
        state.redoStack = [];
        state.paintTrail = [];
        state.isPainting = false;
        state.spoidAnimation = null;
        state.spongeAnimation = null;
        state.sampledTone = null;
        state.sampledBlockId = null;
      });
    },

    // ── Global visibility toggles ──

    toggleGlobalColorsVisible: () => {
      set(state => {
        state.globalColorsVisible = !state.globalColorsVisible;
      });
    },

    toggleGlobalStencilsVisible: () => {
      set(state => {
        state.globalStencilsVisible = !state.globalStencilsVisible;
      });
    },
  })),
);
