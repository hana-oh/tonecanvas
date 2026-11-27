/**
 * Consistency Layer Store — Zustand + Immer.
 *
 * Manages consistency assets: character groups and global groups,
 * each containing tone chips and stencil terms with LLM prompt configs.
 *
 * Replaces: CharacterTones presets + LayerPanel visibility + watercolorStore stencilGroups.
 */

import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import type { StencilShape } from '../renderers/stencilShapes';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';
import { hasStaticData } from '../lib/extraction-cache';

// ── Tone snapping ──
// Slider has 5 discrete stops: 0, 0.25, 0.5, 0.75, 1.0
// All toneValues loaded from extraction must snap to these stops.
function snapTone(v: number): number {
  return Math.round(v * 4) / 4;
}
function snapToneValues(t: ToneValues): ToneValues {
  const out: Partial<ToneValues> = {};
  for (const k of Object.keys(t) as (keyof ToneValues)[]) {
    out[k] = t[k] !== undefined ? snapTone(t[k] as number) : undefined;
  }
  return out as ToneValues;
}

// ── Prompt Configuration ──

export interface PromptExample {
  before: string;
  after: string;
  note?: string;
}

export interface PromptConfig {
  systemInstruction: string;
  examples: PromptExample[];
  enabled: boolean;
  priority: number; // Lower number = applied earlier in composition
}

export const DEFAULT_PROMPT: PromptConfig = {
  systemInstruction: '',
  examples: [],
  enabled: false,
  priority: 5,
};

// ── Term Variant ──

export interface TermVariant {
  text: string;
  language: string;       // 'ko' | 'en' | 'ja' etc.
  contextNote?: string;
  isPreferred: boolean;
}

// ── Stencil Term ──

export interface StencilTerm {
  id: string;
  primaryTerm: string;
  variants: TermVariant[];
  shape: StencilShape;
  shapeColor: string;
  termPrompt: PromptConfig;
}

// ── Tone Chip ──

export interface ToneChip {
  id: string;
  name: string;
  toneValues: ToneValues;
  color: string;
  brushPrompt: PromptConfig;
  contextDescription?: string;
}

// ── Character Metadata ──

export interface CharacterInfo {
  gender?: string;
  age?: string;
  pronouns?: {
    firstPerson: string[];
    secondPerson: string[];
  };
  sentenceEndings?: string[];
  description?: string;
  addressingOthers?: Record<string, string>;
  voiceNotes?: string;  // e.g. "short, clipped sentences; avoids contractions"
}

export interface CharacterMeta {
  characterId: string;
  color: string;
  aliases: string[];
  info?: CharacterInfo;
}

// ── Persistent Reviewed Stamp ──
// Stored per block+term — survives text edits.
// Rendered as small shapes on the right side of each block.

export interface PersistentStamp {
  blockId: string;
  shape: StencilShape;
  color: string;
  termKey: string; // primaryTerm lowercase — dedup key
}

// ── Layer Types ──

export type LayerType = 'character' | 'global';

export interface ConsistencyLayer {
  id: string;
  type: LayerType;
  name: string;
  emoji?: string;
  enabled: boolean;        // Master toggle — include layer prompts in composition
  textVisible: boolean;    // Eye toggle — text block visibility
  colorVisible: boolean;   // Color dot toggle — watercolor overlay visibility
  locked: boolean;
  collapsed: boolean;
  sortOrder: number;
  defaultPrompt: PromptConfig;
  toneChips: ToneChip[];
  stencilTerms: StencilTerm[];
  characterMeta?: CharacterMeta;
}

// ── Prompt Editor Target ──

export type PromptEditorTarget =
  | { level: 'layer'; layerId: string }
  | { level: 'chip'; layerId: string; chipId: string }
  | { level: 'term'; layerId: string; termId: string };

// ── Composed Prompt (output of composition) ──

export interface ComposedPrompt {
  systemInstructions: string[];
  examples: PromptExample[];
  activeTerms: { primary: string; variants: string[] }[];
}

// ── ID generator ──

function genId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

// ── Store State ──

interface ConsistencyLayerState {
  layers: ConsistencyLayer[];
  persistentStamps: PersistentStamp[];
  currentWorkId: string | null;
  promptEditorTarget: PromptEditorTarget | null;

  // Layer CRUD
  addCharacterLayer: (characterId: string, name: string, color: string, emoji?: string) => void;
  addGlobalLayer: (name: string) => void;
  removeLayer: (layerId: string) => void;
  updateLayer: (layerId: string, updates: Partial<Pick<ConsistencyLayer, 'name' | 'emoji' | 'locked' | 'collapsed' | 'sortOrder'>>) => void;
  reorderLayers: (orderedIds: string[]) => void;
  updateCharacterInfo: (layerId: string, info: CharacterInfo) => void;

  // Visibility & enable toggles
  toggleLayerEnabled: (layerId: string) => void;
  toggleLayerTextVisible: (layerId: string) => void;
  toggleLayerColorVisible: (layerId: string) => void;
  toggleLayerLock: (layerId: string) => void;
  toggleLayerCollapse: (layerId: string) => void;
  /** Show only this layer's text, hide all others */
  showOnlyLayerText: (layerId: string) => void;

  // Tone Chip CRUD
  addToneChip: (layerId: string, chip: Omit<ToneChip, 'id'>) => void;
  updateToneChip: (layerId: string, chipId: string, updates: Partial<ToneChip>) => void;
  removeToneChip: (layerId: string, chipId: string) => void;

  // Stencil Term CRUD
  addStencilTerm: (layerId: string, term: Omit<StencilTerm, 'id'>) => void;
  updateStencilTerm: (layerId: string, termId: string, updates: Partial<StencilTerm>) => void;
  removeStencilTerm: (layerId: string, termId: string) => void;
  addVariant: (layerId: string, termId: string, variant: TermVariant) => void;
  removeVariant: (layerId: string, termId: string, variantText: string) => void;

  // Prompt editor
  openPromptEditor: (target: PromptEditorTarget) => void;
  closePromptEditor: () => void;
  updatePrompt: (target: PromptEditorTarget, prompt: PromptConfig) => void;

  // Auto-init from characters
  initLayersFromCharacters: (
    characters: { id: string; name: string; color: string; emoji?: string; summary?: string; presets?: { id: string; name: string; tone: ToneValues }[] }[],
    glossaryTerms?: { term: string; variants: string[]; characterId?: string; category: string }[],
    styleNotes?: { narratorStyle: string; vocabularyNotes: string; registerRules: string },
  ) => void;

  // Per-work switching
  saveAndSwitchWork: (newWorkId: string, skipHydrate?: boolean) => void;
  clearLayers: () => void;

  // Persistence
  persistToLocalStorage: () => void;
  hydrateFromLocalStorage: (workId?: string) => boolean;

  // Persistent stamps
  addPersistentStamp: (stamp: PersistentStamp) => void;
  addPersistentStamps: (stamps: PersistentStamp[]) => void;

  // Import/Export
  exportLayers: () => string;
  importLayers: (json: string) => void;

  /** 정적 JSON에서 직접 layers를 로드 (localStorage 우회) */
  importLayersDirect: (layers: any[]) => void;

  /** 캐릭터 데이터에서 info 필드를 레이어에 추가 (기존 레이어에 info 보강) */
  enrichLayersWithCharacterInfo: (characters: {
    id: string;
    gender?: string;
    age?: string;
    pronouns?: { firstPerson: string[]; secondPerson: string[] };
    sentenceEndings?: string[];
    description?: string;
    addressingOthers?: Record<string, string>;
  }[]) => void;
}

// ── localStorage key (per-work) ──

const STORAGE_KEY_BASE = 'novelist-consistency-layers';

function storageKeyForWork(workId: string | null): string {
  return workId ? `${STORAGE_KEY_BASE}-${workId}` : STORAGE_KEY_BASE;
}

// ── Debounced persist ──

let persistTimer: ReturnType<typeof setTimeout> | null = null;
function debouncedPersist(store: ConsistencyLayerState) {
  // 정적 데이터 샘플은 localStorage에 저장하지 않음 (매번 fresh load)
  if (store.currentWorkId && hasStaticData(store.currentWorkId)) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => store.persistToLocalStorage(), 500);
}

// ── Store ──

export const useConsistencyLayerStore = create<ConsistencyLayerState>()(
  immer((set, get) => ({
    layers: [],
    persistentStamps: [],
    currentWorkId: null,
    promptEditorTarget: null,

    // ── Layer CRUD ──

    addCharacterLayer: (characterId, name, color, emoji) => {
      set(state => {
        // Don't add duplicate character layers
        if (state.layers.some(l => l.type === 'character' && l.characterMeta?.characterId === characterId)) return;
        state.layers.push({
          id: genId('cl'),
          type: 'character',
          name,
          emoji,
          enabled: true,
          textVisible: true,
          colorVisible: true,
          locked: false,
          collapsed: true,
          sortOrder: state.layers.filter(l => l.type === 'character').length,
          defaultPrompt: { ...DEFAULT_PROMPT },
          toneChips: [],
          stencilTerms: [],
          characterMeta: { characterId, color, aliases: [] },
        });
      });
      debouncedPersist(get());
    },

    addGlobalLayer: (name) => {
      set(state => {
        state.layers.push({
          id: genId('gl'),
          type: 'global',
          name,
          enabled: true,
          textVisible: true,
          colorVisible: true,
          locked: false,
          collapsed: true,
          sortOrder: 100 + state.layers.filter(l => l.type === 'global').length,
          defaultPrompt: { ...DEFAULT_PROMPT },
          toneChips: [],
          stencilTerms: [],
        });
      });
      debouncedPersist(get());
    },

    removeLayer: (layerId) => {
      set(state => {
        state.layers = state.layers.filter(l => l.id !== layerId);
      });
      debouncedPersist(get());
    },

    updateLayer: (layerId, updates) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (layer) Object.assign(layer, updates);
      });
      debouncedPersist(get());
    },

    reorderLayers: (orderedIds) => {
      set(state => {
        orderedIds.forEach((id, idx) => {
          const layer = state.layers.find(l => l.id === id);
          if (layer) layer.sortOrder = idx;
        });
      });
      debouncedPersist(get());
    },

    updateCharacterInfo: (layerId, info) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (layer?.characterMeta) {
          layer.characterMeta.info = info;
        }
      });
      debouncedPersist(get());
    },

    // ── Enable & visibility toggles ──

    toggleLayerEnabled: (layerId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (layer) layer.enabled = !layer.enabled;
      });
      debouncedPersist(get());
    },

    toggleLayerTextVisible: (layerId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer) return;
        layer.textVisible = !layer.textVisible;
        // Sync character visibility to watercolorStore
        if (layer.type === 'character' && layer.characterMeta) {
          useWatercolorStore.getState().toggleCharacterVisibility(layer.characterMeta.characterId);
        }
      });
      debouncedPersist(get());
    },

    toggleLayerColorVisible: (layerId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer) return;
        layer.colorVisible = !layer.colorVisible;
        // Sync color visibility to watercolorStore
        if (layer.type === 'character' && layer.characterMeta) {
          useWatercolorStore.getState().toggleCharacterColorVisibility(layer.characterMeta.characterId);
        }
      });
      debouncedPersist(get());
    },

    toggleLayerLock: (layerId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (layer) layer.locked = !layer.locked;
      });
      debouncedPersist(get());
    },

    toggleLayerCollapse: (layerId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (layer) layer.collapsed = !layer.collapsed;
      });
      debouncedPersist(get());
    },

    showOnlyLayerText: (layerId) => {
      let showAll = false;
      const soloCharIds: string[] = [];
      set(state => {
        // Check if this layer is already the only visible one
        const currentlyVisibleLayers = state.layers.filter(l => l.textVisible);
        const isAlreadySolo = currentlyVisibleLayers.length === 1 &&
                              currentlyVisibleLayers[0].id === layerId;

        if (isAlreadySolo) {
          // Toggle back to showing all layers
          showAll = true;
          for (const layer of state.layers) {
            layer.textVisible = true;
          }
        } else {
          // Solo mode: show only this layer
          for (const layer of state.layers) {
            const shouldBeVisible = layer.id === layerId;
            layer.textVisible = shouldBeVisible;
            if (shouldBeVisible && layer.type === 'character' && layer.characterMeta) {
              soloCharIds.push(layer.characterMeta.characterId);
            }
          }
        }
      });

      if (showAll) {
        // Restore all characters visible (including narrator)
        const allIds = useWatercolorStore.getState().wCharacters.map(c => c.id);
        useWatercolorStore.getState().setOnlyVisible(allIds);
      } else {
        // Solo: show only the selected character(s)
        useWatercolorStore.getState().setOnlyVisible(soloCharIds);
      }
      debouncedPersist(get());
    },

    // ── Tone Chip CRUD ──

    addToneChip: (layerId, chip) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        layer.toneChips.push({ ...chip, id: genId('tc') });
      });
      debouncedPersist(get());
    },

    updateToneChip: (layerId, chipId, updates) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        const chip = layer.toneChips.find(c => c.id === chipId);
        if (chip) Object.assign(chip, updates);
      });
      debouncedPersist(get());
    },

    removeToneChip: (layerId, chipId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        layer.toneChips = layer.toneChips.filter(c => c.id !== chipId);
      });
      debouncedPersist(get());
    },

    // ── Stencil Term CRUD ──

    addStencilTerm: (layerId, term) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        layer.stencilTerms.push({ ...term, id: genId('st') });
      });
      debouncedPersist(get());
    },

    updateStencilTerm: (layerId, termId, updates) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        const term = layer.stencilTerms.find(t => t.id === termId);
        if (term) Object.assign(term, updates);
      });
      debouncedPersist(get());
    },

    removeStencilTerm: (layerId, termId) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        layer.stencilTerms = layer.stencilTerms.filter(t => t.id !== termId);
      });
      debouncedPersist(get());
    },

    addVariant: (layerId, termId, variant) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        const term = layer.stencilTerms.find(t => t.id === termId);
        if (term && !term.variants.some(v => v.text === variant.text)) {
          term.variants.push(variant);
        }
      });
      debouncedPersist(get());
    },

    removeVariant: (layerId, termId, variantText) => {
      set(state => {
        const layer = state.layers.find(l => l.id === layerId);
        if (!layer || layer.locked) return;
        const term = layer.stencilTerms.find(t => t.id === termId);
        if (term) {
          term.variants = term.variants.filter(v => v.text !== variantText);
        }
      });
      debouncedPersist(get());
    },

    // ── Prompt Editor ──

    openPromptEditor: (target) => {
      set(state => { state.promptEditorTarget = target; });
    },

    closePromptEditor: () => {
      set(state => { state.promptEditorTarget = null; });
    },

    updatePrompt: (target, prompt) => {
      set(state => {
        const layer = state.layers.find(l => l.id === target.layerId);
        if (!layer) return;

        if (target.level === 'layer') {
          layer.defaultPrompt = prompt;
        } else if (target.level === 'chip') {
          const chip = layer.toneChips.find(c => c.id === (target as any).chipId);
          if (chip) chip.brushPrompt = prompt;
        } else if (target.level === 'term') {
          const term = layer.stencilTerms.find(t => t.id === (target as any).termId);
          if (term) term.termPrompt = prompt;
        }
      });
      debouncedPersist(get());
    },

    // ── Auto-init from characters ──

    initLayersFromCharacters: (characters, glossaryTerms, styleNotes) => {
      const { layers } = get();
      // Only init if no layers exist yet
      if (layers.length > 0) return;

      set(state => {
        // Track if first character layer has been added
        let firstCharacterAdded = false;

        // Build character layers
        for (const char of characters) {
          if (char.id === 'narrator') continue;

          const toneChips: ToneChip[] = (char.presets ?? []).map(p => ({
            id: genId('tc'),
            name: p.name,
            toneValues: snapToneValues(p.tone),
            color: '',
            brushPrompt: { ...DEFAULT_PROMPT },
          }));

          // Build character info from structured fields
          const charInfo: string[] = [];
          const c = char as any; // Extended character fields

          if (c.gender && c.gender !== '-') charInfo.push(`성별: ${c.gender}`);
          if (c.age && c.age !== '-') charInfo.push(`연령: ${c.age}`);
          if (c.pronouns?.firstPerson?.length && c.pronouns.firstPerson[0] !== '-') {
            charInfo.push(`1인칭: ${c.pronouns.firstPerson.join(', ')}`);
          }
          if (c.pronouns?.secondPerson?.length && c.pronouns.secondPerson[0] !== '-') {
            charInfo.push(`2인칭: ${c.pronouns.secondPerson.join(', ')}`);
          }
          if (c.sentenceEndings?.length && c.sentenceEndings[0] !== '(대사 없음)') {
            charInfo.push(`어미: ${c.sentenceEndings.join(', ')}`);
          }
          if (c.description) charInfo.push(`설정: ${c.description}`);
          if (c.addressingOthers && Object.keys(c.addressingOthers).length > 0) {
            const addrList = Object.entries(c.addressingOthers)
              .map(([k, v]) => `${k}: ${v}`)
              .join(', ');
            charInfo.push(`호칭: ${addrList}`);
          }

          // Fallback to summary if no structured fields
          const hasInfo = charInfo.length > 0 || !!char.summary?.trim();
          const systemInstruction = charInfo.length > 0
            ? `[${char.name} 캐릭터 설정]\n${charInfo.join('\n')}\n\n이 캐릭터의 말투와 특성을 유지하며 텍스트를 리라이트하세요.`
            : char.summary?.trim()
              ? `이 캐릭터(${char.name})의 말투 특성: ${char.summary}\n이 특성을 유지하며 텍스트를 리라이트하세요.`
              : '';

          const defaultPrompt: PromptConfig = {
            systemInstruction,
            examples: [],
            enabled: hasInfo,
            priority: 5,
          };

          // Collect glossary terms for this character
          const charTerms: StencilTerm[] = (glossaryTerms ?? [])
            .filter(gt => gt.characterId === char.id)
            .map(gt => ({
              id: genId('st'),
              primaryTerm: gt.term,
              variants: gt.variants.map(v => ({
                text: v,
                language: 'auto',
                isPreferred: false,
              })),
              shape: 'star' as const,
              shapeColor: char.color,
              termPrompt: { ...DEFAULT_PROMPT },
            }));

          // Build character info object
          const charInfoData: import('./consistencyLayerStore').CharacterInfo = {};
          if (c.gender && c.gender !== '-') charInfoData.gender = c.gender;
          if (c.age && c.age !== '-') charInfoData.age = c.age;
          if (c.pronouns) {
            charInfoData.pronouns = {
              firstPerson: c.pronouns.firstPerson?.filter((p: string) => p !== '-') ?? [],
              secondPerson: c.pronouns.secondPerson?.filter((p: string) => p !== '-') ?? [],
            };
          }
          if (c.sentenceEndings?.length && c.sentenceEndings[0] !== '(대사 없음)') {
            charInfoData.sentenceEndings = c.sentenceEndings;
          }
          if (c.description) charInfoData.description = c.description;
          if (c.addressingOthers && Object.keys(c.addressingOthers).length > 0) {
            charInfoData.addressingOthers = c.addressingOthers;
          }

          // 첫 번째 캐릭터 레이어만 펼친 상태로 추가
          const isFirstCharacter = !firstCharacterAdded;
          firstCharacterAdded = true;

          state.layers.push({
            id: genId('cl'),
            type: 'character',
            name: char.name,
            emoji: char.emoji,
            enabled: true,
            textVisible: true,
            colorVisible: true,
            locked: false,
            collapsed: !isFirstCharacter,
            sortOrder: state.layers.length,
            defaultPrompt,
            toneChips,
            stencilTerms: charTerms,
            characterMeta: {
              characterId: char.id,
              color: char.color,
              aliases: [],
              info: Object.keys(charInfoData).length > 0 ? charInfoData : undefined,
            },
          });
        }

        // Collect orphan glossary terms (no characterId or unmatched) into a global "Base layer"
        const assignedCharIds = new Set(characters.filter(c => c.id !== 'narrator').map(c => c.id));
        const worldTerms = (glossaryTerms ?? []).filter(
          gt => !gt.characterId || !assignedCharIds.has(gt.characterId)
        );

        if (worldTerms.length > 0) {
          state.layers.push({
            id: genId('gl'),
            type: 'global',
            name: 'Base layer',
            enabled: true,
            textVisible: true,
            colorVisible: true,
            locked: false,
            collapsed: true,
            sortOrder: 100,
            defaultPrompt: {
              systemInstruction: '작품 세계관의 고유 용어입니다. 리라이트 시 이 용어들의 일관성을 유지하세요.',
              examples: [],
              enabled: true,
              priority: 3,
            },
            toneChips: [],
            stencilTerms: worldTerms.map(gt => ({
              id: genId('st'),
              primaryTerm: gt.term,
              variants: gt.variants.map(v => ({
                text: v,
                language: 'auto',
                isPreferred: false,
              })),
              shape: 'star' as const,
              shapeColor: '#b45309',
              termPrompt: { ...DEFAULT_PROMPT },
            })),
          });
        }

        // Create narrator layer from narrator character + style notes
        const narrator = characters.find(c => c.id === 'narrator');
        if (narrator || styleNotes) {
          const narratorInstruction = [
            styleNotes?.narratorStyle ? `서술자 문체: ${styleNotes.narratorStyle}` : '',
            styleNotes?.vocabularyNotes ? `어휘 규칙: ${styleNotes.vocabularyNotes}` : '',
            narrator?.summary && narrator.summary !== '등장인물의 속마음과 서술'
              ? `서술 특성: ${narrator.summary}` : '',
          ].filter(Boolean).join('\n');

          if (narratorInstruction) {
            state.layers.push({
              id: genId('cl'),
              type: 'character',
              name: narrator?.name ?? '서술자',
              emoji: '📖',
              enabled: true,
              textVisible: true,
              colorVisible: true,
              locked: false,
              collapsed: true,
              sortOrder: state.layers.length,
              defaultPrompt: {
                systemInstruction: `${narratorInstruction}\n이 문체를 유지하며 서술부를 리라이트하세요.`,
                examples: [],
                enabled: true,
                priority: 3,
              },
              toneChips: narrator?.presets ? narrator.presets.map(p => ({
                id: genId('tc'),
                name: p.name,
                toneValues: snapToneValues(p.tone),
                color: '',
                brushPrompt: { ...DEFAULT_PROMPT },
              })) : [],
              stencilTerms: [],
              characterMeta: { characterId: 'narrator', color: '#94a3b8', aliases: [] },
            });
          }
        }

      });
      debouncedPersist(get());
    },

    // ── Persistence ──

    // ── Per-work switching ──

    saveAndSwitchWork: (newWorkId: string, skipHydrate?: boolean) => {
      const { currentWorkId, persistToLocalStorage } = get();

      // 1. Save current work's layers (if any work is active)
      //    정적 샘플의 layers는 localStorage에 저장하지 않음
      if (currentWorkId && !hasStaticData(currentWorkId)) {
        persistToLocalStorage();
      }

      // 2. Clear layers and update workId
      set(state => {
        state.layers = [];
        state.currentWorkId = newWorkId;
      });

      // 3. Try to hydrate the new work's layers from localStorage
      //    정적 샘플은 hydrate 스킵 (caller가 importLayersDirect로 직접 로드)
      if (!skipHydrate) {
        get().hydrateFromLocalStorage(newWorkId);
      }
    },

    clearLayers: () => {
      set(state => { state.layers = []; });
    },

    // ── Persistence ──

    persistToLocalStorage: () => {
      try {
        const { layers, currentWorkId } = get();
        localStorage.setItem(storageKeyForWork(currentWorkId), JSON.stringify(layers));
      } catch { /* quota exceeded, etc. */ }
    },

    hydrateFromLocalStorage: (workId?: string) => {
      try {
        const id = workId ?? get().currentWorkId;
        const raw = localStorage.getItem(storageKeyForWork(id));
        if (!raw) return false;
        const layers = (JSON.parse(raw) as ConsistencyLayer[]).filter(l => l.name !== 'Writing Style');
        if (!Array.isArray(layers)) return false;
        set(state => { state.layers = layers; });
        return true;
      } catch {
        return false;
      }
    },

    // ── Persistent Stamps ──

    addPersistentStamp: (stamp) => {
      set(state => {
        // Dedup by blockId + termKey (one stamp per term per block)
        const exists = state.persistentStamps.some(
          s => s.blockId === stamp.blockId && s.termKey === stamp.termKey,
        );
        if (!exists) state.persistentStamps.push(stamp as any);
      });
    },

    addPersistentStamps: (stamps) => {
      set(state => {
        for (const stamp of stamps) {
          const exists = state.persistentStamps.some(
            s => s.blockId === stamp.blockId && s.termKey === stamp.termKey,
          );
          if (!exists) state.persistentStamps.push(stamp as any);
        }
      });
    },

    // ── Import / Export ──

    exportLayers: () => {
      return JSON.stringify(get().layers, null, 2);
    },

    importLayers: (json) => {
      try {
        const layers = JSON.parse(json) as ConsistencyLayer[];
        if (!Array.isArray(layers)) return;
        set(state => { state.layers = layers; });
        debouncedPersist(get());
      } catch { /* invalid JSON */ }
    },

    importLayersDirect: (layers) => {
      if (!Array.isArray(layers)) return;
      set(state => {
        // 첫 번째 캐릭터 레이어만 펼친 상태로, 나머지는 접은 상태로 설정
        let firstCharacterFound = false;
        state.layers = (layers as ConsistencyLayer[]).map(layer => {
          const snappedLayer = {
            ...layer,
            toneChips: layer.toneChips.map(chip => ({
              ...chip,
              toneValues: snapToneValues(chip.toneValues),
            })),
          };
          if (snappedLayer.type === 'character' && !firstCharacterFound) {
            firstCharacterFound = true;
            return { ...snappedLayer, collapsed: false };
          }
          return { ...snappedLayer, collapsed: true };
        });
      });
      // localStorage에는 저장하지 않음 — 정적 데이터이므로
    },

    enrichLayersWithCharacterInfo: (characters) => {
      set(state => {
        for (const layer of state.layers) {
          if (layer.type !== 'character' || !layer.characterMeta) continue;

          const char = characters.find(c => c.id === layer.characterMeta!.characterId);
          if (!char) continue;

          // Build character info object
          const info: CharacterInfo = {};
          if (char.gender && char.gender !== '-') info.gender = char.gender;
          if (char.age && char.age !== '-') info.age = char.age;
          if (char.pronouns) {
            info.pronouns = {
              firstPerson: char.pronouns.firstPerson?.filter(p => p !== '-') ?? [],
              secondPerson: char.pronouns.secondPerson?.filter(p => p !== '-') ?? [],
            };
          }
          if (char.sentenceEndings?.length && char.sentenceEndings[0] !== '(대사 없음)') {
            info.sentenceEndings = char.sentenceEndings;
          }
          if (char.description) info.description = char.description;
          if (char.addressingOthers && Object.keys(char.addressingOthers).length > 0) {
            info.addressingOthers = char.addressingOthers;
          }

          // Only assign if there's actual info
          if (Object.keys(info).length > 0) {
            layer.characterMeta.info = info;

            // Auto-generate default prompt from character info if not already set
            if (!layer.defaultPrompt.systemInstruction.trim()) {
              const parts: string[] = [];
              parts.push(`캐릭터 "${char.name}"의 대사를 수정할 때 다음을 반드시 유지하세요:`);
              if (info.pronouns?.firstPerson?.length) {
                parts.push(`- 1인칭: ${info.pronouns.firstPerson.join(', ')}`);
              }
              if (info.pronouns?.secondPerson?.length) {
                parts.push(`- 2인칭: ${info.pronouns.secondPerson.join(', ')}`);
              }
              if (info.sentenceEndings?.length) {
                parts.push(`- 말투/어미: ${info.sentenceEndings.join(', ')}`);
              }
              if (info.addressingOthers && Object.keys(info.addressingOthers).length > 0) {
                const entries = Object.entries(info.addressingOthers).map(([k, v]) => `${k}→${v}`);
                parts.push(`- 호칭: ${entries.join(', ')}`);
              }
              if (info.description) {
                parts.push(`- 캐릭터 특징: ${info.description}`);
              }
              if (parts.length > 1) {
                layer.defaultPrompt.systemInstruction = parts.join('\n');
                layer.defaultPrompt.enabled = true;
                layer.defaultPrompt.priority = 10;
              }
            }
          }
        }
      });
    },
  })),
);

/**
 * Derived selector: aggregate all stencil terms from enabled layers.
 * Used to unify stencil term management (single source of truth).
 */
export function useAllStencilTerms() {
  return useConsistencyLayerStore(s =>
    s.layers
      .filter(l => l.enabled !== false)
      .flatMap(l => l.stencilTerms.map(t => ({
        ...t,
        layerId: l.id,
        layerName: l.name,
        characterId: l.characterMeta?.characterId,
      })))
  );
}
