
import { create } from 'zustand';
import { immer } from 'zustand/middleware/immer';
import { NovelData, Scene, Character, ContentBlock, AnalysisPhase, Relationship, GlossaryTerm, TonePreset, ZoomLevel, ActiveTool, LayerConfig, RibbonZoomLevel } from '../types';
import { parseNovelText } from '../services/parserService';
import { extractStoryMetadata, batchRewriteCharacterDialogues, extractDialoguesWithLLM } from '../services/geminiService';
import { SAMPLE_WORKS, TUTORIAL_WORK } from '../constants';
import { ExtractionProgress } from '../lib/extraction-types';
import { extractNovel } from '../lib/extraction-pipeline';
import { reAnalyzeBlocks } from '../lib/re-analyze';
import { clearCachedExtraction, hasStaticData, getStaticConsistencyLayers, getStaticExtraction } from '../lib/extraction-cache';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';
import { useConsistencyLayerStore } from './consistencyLayerStore';

/**
 * Build an editable, not-yet-analyzed document from plain text.
 * Each paragraph becomes a block; quoted lines are marked as dialogue (speaker unknown
 * until the user runs Analyze). An empty text gives one placeholder block to type into.
 */
export const DRAFT_PLACEHOLDER_CHAR = '\u200B';

/** Text with the zero-width caret placeholder removed. */
export function visibleText(text: string): string {
  return text.replace(/\u200B/g, '');
}

function buildDraftNovel(text: string, title: string): NovelData {
  const paragraphs = text.split(/\n+/).map(s => s.trim()).filter(Boolean);
  // An empty draft still needs one non-empty block, or the editor has nowhere to put the caret.
  const blocks: ContentBlock[] = (paragraphs.length > 0 ? paragraphs : [DRAFT_PLACEHOLDER_CHAR]).map((p, i) => {
    const isDialogue = /^["“'‘「『]/.test(p);
    return {
      id: `block_${String(i).padStart(4, '0')}`,
      type: isDialogue ? 'dialogue' : 'narration',
      text: p,
      speakerId: isDialogue ? null : 'narrator',
      attributes: {
        tone: 'neutral',
        consistencyScore: 85,
        intensity: 50,
        sentiment: 50,
        originalText: p,
        tags: [],
        analysis: { tone: 'neutral', relation: '', intent: '' },
        subtext: '',
        displayScale: 1.0,
      },
    };
  });
  return {
    title,
    arcs: [],
    characters: [
      { id: 'narrator', name: 'Narrator', color: '#64748b', traits: [], summary: "Narration and characters' inner thoughts" },
    ],
    scenes: [{ id: 'scene_0', title: 'Draft', summary: '', blocks, charactersInvolved: [] }],
  };
}

interface ToneParams {
    color: string;
    axis1: number;
    axis2: number;
    axis3: number;
}

interface ViewState {
    zoomLevel: ZoomLevel;
    focusRange: string | null; // ID of focused element
}

interface AppState {
  // Document State
  currentWorkId: string | null;
  novel: NovelData;
  relationships: Relationship[];
  glossary: GlossaryTerm[];
  tonePresets: TonePreset[];
  
  // View State
  view: ViewState;
  activeSceneIndex: number;
  activeCharacterId: string | null;
  selectedDialogueId: string | null;
  selectedDialogueIds: string[];
  
  // Ribbon / Panel B State
  ribbonZoomLevel: RibbonZoomLevel;
  textFlowZoom: number; // 0.0 (zoomed in) to 1.0 (zoomed out)
  focusedBlockId: string | null;
  setRibbonZoomLevel: (level: RibbonZoomLevel) => void;
  setTextFlowZoom: (zoom: number) => void;
  setFocusedBlock: (id: string | null) => void;

  // Tool & Layer State (Textoshop)
  activeTool: ActiveTool;
  layers: LayerConfig;
  
  // Tool State
  activeToneParams: ToneParams;
  tonePickerVisible: boolean;
  tonePickerThumbRect: DOMRect | null;
  isAnalysisPanelOpen: boolean;
  analysisPhase: AnalysisPhase;
  isUploading: boolean;
  processingBlockIds: string[]; // For Optimistic UI

  // Extraction Pipeline State
  extractionProgress: ExtractionProgress;

  // Actions
  loadSample: (workId?: string) => void;
  loadSampleWithExtraction: (workId: string) => Promise<void>;
  reExtractSample: (workId: string) => Promise<void>;
  uploadFile: (text: string) => Promise<void>;
  uploadFileWithExtraction: (text: string, language?: string) => Promise<void>;
  /** Open an editable draft (blank, or with imported text) without calling the LLM. */
  openDraft: (text: string, title: string) => void;
  /** Run the extraction pipeline on the current draft text (speakers, icons, tone). */
  analyzeCurrentText: () => Promise<void>;
  reanalyzeSelectedBlocks: () => Promise<void>;
  
  setZoomLevel: (level: ZoomLevel) => void;
  setActiveScene: (index: number) => void;
  selectCharacter: (id: string | null) => void;
  selectDialogue: (id: string | null) => void;
  toggleDialogueSelection: (id: string, multi?: boolean) => void;
  
  updateBlockText: (blockId: string, newText: string) => void;
  splitBlock: (blockId: string, cursorOffset: number) => string; // Notion-style Enter split, returns new block ID
  deleteBlock: (blockId: string) => void; // Remove a block entirely (used for block merge)
  updateBlockSpeaker: (blockId: string, speakerId: string) => void; // Change dialogue speaker
  reanalyzeDialogues: () => Promise<void>; // Re-extract dialogues with LLM
  updateDialogueBatch: (updates: {id: string, text: string}[]) => void;
  updateBlockLayout: (ids: string[], scale: number) => void; // Visual update
  updateCharacter: (id: string, updates: Partial<Character>) => void;
  
  // Textoshop Actions
  setActiveTool: (tool: ActiveTool) => void;
  toggleLayer: (layer: keyof LayerConfig) => void;
  setTonePickerVisible: (visible: boolean) => void;
  setTonePickerThumbRect: (rect: DOMRect | null) => void;
  resizeDialogue: (ids: string[], scaleFactor: number) => Promise<void>; // Elastic Box
  smudgeDialogues: (id1: string, id2: string) => Promise<void>; // Consistency Smudge
  autoSelectInconsistent: (characterId: string) => void; // Magic Wand

  rewriteBeat: (dialogueIds: string[], context: { mood: string, thought: string, traits: string[], glossary: string }) => Promise<void>;
  setAnalysisPhase: (phase: AnalysisPhase) => void;
  
  setActiveToneParams: (params: Partial<ToneParams>) => void;
  applyActiveToneToDialogue: (targetId: string) => Promise<void>;
  addGlossaryTerm: (term: GlossaryTerm) => void;
  resetToUploadScreen: () => void;

  // Character tone presets
  addCharacterPreset: (characterId: string, name: string, tone: { directness: number; warmth: number; humor: number; politeness: number; formality: number; certainty: number; complexity: number; intensity: number }) => void;
  removeCharacterPreset: (characterId: string, presetId: string) => void;
  loadCharacterPreset: (presetId: string, tone: { directness: number; warmth: number; humor: number; politeness: number; formality: number; certainty: number; complexity: number; intensity: number }) => void;

  // Panel scroll sync
  scrollRatio: number;
  scrollSourcePanel: string | null;
  setScrollSync: (ratio: number, source: string) => void;
}

// Per-work character presets persistence
function presetsKeyForWork(workId?: string | null): string {
  return workId ? `novelist-character-presets-${workId}` : 'novelist-character-presets';
}

function hydratePresets(characters: Character[], workId?: string | null) {
  try {
    const raw = localStorage.getItem(presetsKeyForWork(workId));
    if (!raw) return;
    const saved: { id: string; presets: any[] }[] = JSON.parse(raw);
    for (const entry of saved) {
      const char = characters.find(c => c.id === entry.id);
      if (char && entry.presets?.length) {
        char.presets = entry.presets;
      }
    }
  } catch {}
}

function persistPresets(characters: Character[], workId?: string | null) {
  const allPresets = characters.map(c => ({ id: c.id, presets: c.presets || [] }));
  try { localStorage.setItem(presetsKeyForWork(workId), JSON.stringify(allPresets)); } catch {}
}

export const useStore = create<AppState>()(
  immer((set, get) => ({
  currentWorkId: null,
  novel: { title: '', scenes: [], characters: [], arcs: [] },
  relationships: [],
  glossary: [
      { id: 'g1', term: 'Remdragon Knights', definition: 'Order of knights led by Riftan.', scope: 'global', category: 'name' },
      { id: 'g2', term: 'Secto', definition: 'The Red Dragon defeated by Riftan.', scope: 'global', category: 'lore' },
  ],
  tonePresets: [
      { id: 't1', name: 'Cold & Aristocratic', colors: ['#1e293b', '#334155'], description: 'Formal, detached, high-status.', exampleLine: 'I expect nothing less.' },
      { id: 't2', name: 'Passionate Anger', colors: ['#b91c1c', '#f87171'], description: 'Heated, loud, uncontrollable.', exampleLine: 'How dare you say that!' },
  ],
  
  view: {
      zoomLevel: 2, // Default to Scene Level
      focusRange: null
  },

  ribbonZoomLevel: 2,
  textFlowZoom: 0.15,
  focusedBlockId: null,

  activeSceneIndex: 0,
  activeCharacterId: null,
  selectedDialogueId: null,
  selectedDialogueIds: [],
  
  activeTool: 'cursor',
  layers: {
      text: true,
      subtext: false,
      heatmap: false
  },

  activeToneParams: {
      color: '#3b82f6',
      axis1: 50,
      axis2: 50,
      axis3: 50
  },

  tonePickerVisible: false,
  tonePickerThumbRect: null,

  scrollRatio: 0,
  scrollSourcePanel: null,

  isAnalysisPanelOpen: true,
  analysisPhase: 'idle',
  isUploading: false,
  processingBlockIds: [],

  extractionProgress: {
    status: 'idle',
    totalChunks: 0,
    completedChunks: 0,
    currentChunkPreview: '',
    error: null,
  },

  loadSample: (workId?: string) => {
    const work = workId
      ? SAMPLE_WORKS.find(w => w.id === workId) || SAMPLE_WORKS[0]
      : SAMPLE_WORKS[0];

    const resolvedWorkId = work.id;

    // Save outgoing work & switch consistency layers
    useConsistencyLayerStore.getState().saveAndSwitchWork(resolvedWorkId);
    useWatercolorStore.getState().resetForReExtraction();

    const data = parseNovelText(work.text, work.characters, work.characterAliases);
    data.characters = work.characters;

    set(state => {
        state.currentWorkId = resolvedWorkId;
        state.novel = data;
        state.novel.title = work.title;
        state.novel.arcs = work.arcs;
        state.activeSceneIndex = 0;
        state.relationships = work.relationships;
        hydratePresets(state.novel.characters, resolvedWorkId);
    });
  },

  uploadFile: async (text: string) => {
    const uploadWorkId = `upload-${Date.now()}`;

    // Save outgoing work & switch consistency layers
    useConsistencyLayerStore.getState().saveAndSwitchWork(uploadWorkId);
    useWatercolorStore.getState().resetForReExtraction();

    set(state => { state.currentWorkId = uploadWorkId; state.isUploading = true; state.analysisPhase = 'analyzing'; });
    try {
        const initialParse = parseNovelText(text);
        set(state => { state.novel = initialParse; state.activeSceneIndex = 0; });

        const metadata = await extractStoryMetadata(text);
        if (metadata.characters.length > 0) {
            const refinedNovel = parseNovelText(text, metadata.characters);
            set(state => {
                state.novel = refinedNovel;
                state.novel.arcs = metadata.arcs || []; // Populate Arcs
                state.relationships = metadata.relationships;
                state.isUploading = false;
                state.analysisPhase = 'idle';
                hydratePresets(state.novel.characters, uploadWorkId);
            });
        } else {
            set({ isUploading: false, analysisPhase: 'idle' });
        }
    } catch (e) {
        console.error("Upload failed", e);
        set({ isUploading: false, analysisPhase: 'idle' });
    }
  },

  // ── Draft documents (blank project / imported text) ──

  openDraft: (text: string, title: string) => {
    const draftWorkId = `draft-${Date.now()}`;
    useConsistencyLayerStore.getState().saveAndSwitchWork(draftWorkId);
    useWatercolorStore.getState().resetForReExtraction();
    const novel = buildDraftNovel(text, title);
    set(state => {
      state.currentWorkId = draftWorkId;
      state.novel = novel;
      state.relationships = [];
      state.activeSceneIndex = 0;
      state.isUploading = false;
      state.analysisPhase = 'idle';
      state.extractionProgress = { status: 'idle', completedChunks: 0, totalChunks: 0, currentChunkPreview: '', error: null };
    });
  },

  analyzeCurrentText: async () => {
    const { novel, uploadFileWithExtraction } = get();
    const title = novel.title;
    const text = novel.scenes
      .map(scene => scene.blocks.map(b => visibleText(b.text).trim()).filter(Boolean).join('\n\n'))
      .filter(Boolean)
      .join('\n\n***\n\n');
    if (!text.trim()) return;
    await uploadFileWithExtraction(text, 'Auto');
    if (title && get().novel.scenes.length > 0) {
      set(state => { state.novel.title = title; });
    }
  },

  // ── Extraction Pipeline Actions ──

  loadSampleWithExtraction: async (workId: string) => {
    const work = SAMPLE_WORKS.find(w => w.id === workId) ?? (TUTORIAL_WORK.id === workId ? TUTORIAL_WORK : undefined);
    if (!work) return;

    const isStatic = hasStaticData(workId);

    // Save outgoing work & switch consistency layers
    // 정적 데이터가 있는 샘플은 localStorage hydrate 스킵 (항상 fresh init)
    useConsistencyLayerStore.getState().saveAndSwitchWork(workId, isStatic);
    useWatercolorStore.getState().resetForReExtraction();

    set(state => {
      state.currentWorkId = workId;
      state.isUploading = true;
      state.analysisPhase = 'analyzing';
      state.extractionProgress = { status: 'idle', totalChunks: 0, completedChunks: 0, currentChunkPreview: '', error: null };
    });

    try {
      const novelData = await extractNovel(
        work.text,
        'Korean',
        (progress) => set(state => { state.extractionProgress = progress; }),
        workId,
      );

      // Merge with existing sample metadata (relationships, arcs) if available
      novelData.title = work.title;
      if (work.arcs.length > 0) novelData.arcs = work.arcs;
      if (work.relationships.length > 0) novelData.relationships = work.relationships;

      set(state => {
        state.novel = novelData;
        state.relationships = work.relationships;
        state.activeSceneIndex = 0;
        state.isUploading = false;
        state.analysisPhase = 'idle';
        if (!isStatic) hydratePresets(state.novel.characters, workId);
      });

      // Consistency layers 초기화
      const clStore = useConsistencyLayerStore.getState();
      if (isStatic) {
        // 정적 데이터: 번들된 consistency layers를 직접 로드
        const staticLayers = getStaticConsistencyLayers(workId);
        if (staticLayers) {
          clStore.importLayersDirect(staticLayers);
          // 정적 JSON에서 원본 캐릭터 데이터를 가져와 info 필드 보강
          // (novelData.characters는 변환된 데이터라 확장 필드가 누락됨)
          const staticExtraction = getStaticExtraction(workId);
          if (staticExtraction?.characters) {
            clStore.enrichLayersWithCharacterInfo(staticExtraction.characters as any);
          }
        } else {
          // 정적 layers가 없으면 extraction 데이터에서 생성
          const glossaryTerms = (novelData as any)._glossaryTerms;
          const styleNotes = (novelData as any)._styleNotes;
          clStore.initLayersFromCharacters(novelData.characters, glossaryTerms, styleNotes);
        }
      } else if (clStore.layers.length === 0) {
        // 동적 데이터: localStorage에서 hydrate 안 된 경우만 init
        const glossaryTerms = (novelData as any)._glossaryTerms;
        const styleNotes = (novelData as any)._styleNotes;
        clStore.initLayersFromCharacters(novelData.characters, glossaryTerms, styleNotes);
      }
    } catch (e) {
      console.error('Extraction pipeline failed, falling back to parser:', e);
      set(state => {
        state.extractionProgress.status = 'error';
        state.extractionProgress.error = String(e);
      });
      // Fallback to existing parser
      const data = parseNovelText(work.text, work.characters, work.characterAliases);
      data.characters = work.characters;
      set(state => {
        state.novel = data;
        state.novel.title = work.title;
        state.novel.arcs = work.arcs;
        state.activeSceneIndex = 0;
        state.relationships = work.relationships;
        state.isUploading = false;
        state.analysisPhase = 'idle';
        if (!isStatic) hydratePresets(state.novel.characters, workId);
      });
    }
  },

  reExtractSample: async (workId: string) => {
    // Force re-extraction: clear cache and consistency layers, then run pipeline
    clearCachedExtraction(workId);
    useConsistencyLayerStore.getState().clearLayers();
    await get().loadSampleWithExtraction(workId);
  },

  uploadFileWithExtraction: async (text: string, language: string = 'Auto') => {
    const uploadWorkId = `upload-${Date.now()}`;

    // Save outgoing work & switch consistency layers
    useConsistencyLayerStore.getState().saveAndSwitchWork(uploadWorkId);
    useWatercolorStore.getState().resetForReExtraction();

    set(state => {
      state.currentWorkId = uploadWorkId;
      state.isUploading = true;
      state.analysisPhase = 'analyzing';
    });

    try {
      const novelData = await extractNovel(
        text,
        language,
        (progress) => set(state => { state.extractionProgress = progress; }),
      );

      set(state => {
        state.novel = novelData;
        state.activeSceneIndex = 0;
        state.isUploading = false;
        state.analysisPhase = 'idle';
        hydratePresets(state.novel.characters, uploadWorkId);
      });

      // Initialize consistency layers from extraction results
      const glossaryTerms = (novelData as any)._glossaryTerms;
      const styleNotes = (novelData as any)._styleNotes;
      useConsistencyLayerStore.getState().initLayersFromCharacters(novelData.characters, glossaryTerms, styleNotes);
    } catch (e) {
      console.error('Extraction pipeline failed:', e);
      set(state => {
        state.extractionProgress.status = 'error';
        state.extractionProgress.error = String(e);
        state.isUploading = false;
        state.analysisPhase = 'idle';
      });
    }
  },

  reanalyzeSelectedBlocks: async () => {
    const { novel, activeSceneIndex, selectedDialogueIds } = get();
    const scene = novel.scenes[activeSceneIndex];
    if (!scene) return;

    const targetIds = selectedDialogueIds.length > 0
      ? selectedDialogueIds
      : scene.blocks.map(b => b.id);

    set(state => { state.isUploading = true; state.processingBlockIds.push(...targetIds); });

    try {
      const updatedBlocks = await reAnalyzeBlocks(targetIds, scene.blocks, novel.characters);

      set(state => {
        state.novel.scenes[activeSceneIndex].blocks = updatedBlocks;
        state.isUploading = false;
        state.processingBlockIds = state.processingBlockIds.filter(id => !targetIds.includes(id));
      });
    } catch (e) {
      console.error('Re-analyze failed:', e);
      set(state => {
        state.isUploading = false;
        state.processingBlockIds = state.processingBlockIds.filter(id => !targetIds.includes(id));
      });
    }
  },

  setZoomLevel: (level) => set(state => { state.view.zoomLevel = level }),
  setRibbonZoomLevel: (level) => set(state => { state.ribbonZoomLevel = level }),
  setTextFlowZoom: (zoom) => set(state => { state.textFlowZoom = Math.max(0, Math.min(1, zoom)); }),
  setFocusedBlock: (id) => set(state => { state.focusedBlockId = id; }),
  setActiveScene: (index) => set(state => { state.activeSceneIndex = index }),
  selectCharacter: (id) => set(state => { 
      state.activeCharacterId = id; 
      state.selectedDialogueIds = [];
  }),
  selectDialogue: (id) => set(state => { 
      state.selectedDialogueId = id; 
      state.selectedDialogueIds = id ? [id] : [];
  }),

  toggleDialogueSelection: (id, multi = false) => {
      set(state => {
          if (!multi) {
              state.selectedDialogueId = id;
              state.selectedDialogueIds = [id];
          } else {
              if (state.selectedDialogueIds.includes(id)) {
                  state.selectedDialogueIds = state.selectedDialogueIds.filter(d => d !== id);
                  state.selectedDialogueId = state.selectedDialogueIds[0] || null;
              } else {
                  state.selectedDialogueIds.push(id);
              }
          }
      });
  },

  updateBlockText: (blockId, newText) => {
    set(state => {
        // Search all scenes for the block (all-chapters view)
        for (const scene of state.novel.scenes) {
          const block = scene.blocks.find(b => b.id === blockId);
          if (block) {
            block.text = newText;
            if (block.type === 'dialogue') {
              block.attributes.originalText = newText;
            }
            break;
          }
        }
    });
  },

  splitBlock: (blockId, cursorOffset) => {
    const newBlockId = `block-split-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set(state => {
      // Search all scenes for the block (all-chapters view)
      for (const scene of state.novel.scenes) {
        const blockIdx = scene.blocks.findIndex(b => b.id === blockId);
        if (blockIdx === -1) continue;
        const block = scene.blocks[blockIdx];
        const textBefore = block.text.slice(0, cursorOffset);
        const textAfter = block.text.slice(cursorOffset);

        block.text = textBefore;
        if (block.type === 'dialogue') {
          block.attributes.originalText = textBefore;
        }

        const newBlock: ContentBlock = {
          id: newBlockId,
          type: block.type,
          text: textAfter,
          speakerId: block.speakerId,
          attributes: {
            ...JSON.parse(JSON.stringify(block.attributes)),
            originalText: block.type === 'dialogue' ? textAfter : undefined,
          },
        };

        scene.blocks.splice(blockIdx + 1, 0, newBlock);
        break;
      }
    });
    return newBlockId;
  },

  deleteBlock: (blockId) => {
    set(state => {
      // Search all scenes for the block and remove it
      for (const scene of state.novel.scenes) {
        const blockIdx = scene.blocks.findIndex(b => b.id === blockId);
        if (blockIdx !== -1) {
          scene.blocks.splice(blockIdx, 1);
          break;
        }
      }
    });
  },

  updateBlockSpeaker: (blockId, speakerId) => {
    set(state => {
        const scene = state.novel.scenes[state.activeSceneIndex];
        const block = scene.blocks.find(b => b.id === blockId);
        if (block && block.type === 'dialogue') {
            block.speakerId = speakerId;
            // Update charactersInvolved if needed
            if (!scene.charactersInvolved.includes(speakerId)) {
                scene.charactersInvolved.push(speakerId);
            }
        }
    });
  },

  reanalyzeDialogues: async () => {
    const { novel, activeSceneIndex } = get();
    const scene = novel.scenes[activeSceneIndex];

    // Build full scene text from all blocks
    const sceneText = scene.blocks
      .map(b => (b.type === 'dialogue' ? `"${b.text}"` : b.text))
      .join('\n');

    // Extract dialogues with LLM
    try {
      set(state => { state.isUploading = true; });
      const extractedDialogues = await extractDialoguesWithLLM(sceneText, novel.characters);

      // Update speaker assignments based on LLM analysis
      set(state => {
        const currentScene = state.novel.scenes[activeSceneIndex];
        extractedDialogues.forEach(extracted => {
          // Find matching dialogue block by text similarity
          const block = currentScene.blocks.find(b =>
            b.type === 'dialogue' &&
            (b.text === extracted.text || b.text.includes(extracted.text) || extracted.text.includes(b.text))
          );

          if (block && block.type === 'dialogue') {
            block.speakerId = extracted.speakerId;

            // Update charactersInvolved
            if (!currentScene.charactersInvolved.includes(extracted.speakerId)) {
              currentScene.charactersInvolved.push(extracted.speakerId);
            }
          }
        });
      });
    } catch (error) {
      console.error('Failed to reanalyze dialogues:', error);
    } finally {
      set(state => { state.isUploading = false; });
    }
  },

  updateDialogueBatch: (updates) => {
    if (!Array.isArray(updates) || updates.length === 0) return;
    set((state) => {
      state.novel.scenes.forEach(scene => {
          scene.blocks.forEach(block => {
             const update = updates.find(u => u.id === block.id);
             if (update) {
                 block.text = update.text;
             }
          });
      });
    });
  },

  updateBlockLayout: (ids, scale) => {
      set(state => {
          const scene = state.novel.scenes[state.activeSceneIndex];
          scene.blocks.forEach(b => {
              if (ids.includes(b.id)) {
                  b.attributes.displayScale = scale;
              }
          });
      });
  },

  updateCharacter: (id, updates) => {
      set((state) => {
          const char = state.novel.characters.find(c => c.id === id);
          if (char) Object.assign(char, updates);
      });
  },

  // --- Textoshop Actions ---

  setActiveTool: (tool) => set(state => { state.activeTool = tool }),

  toggleLayer: (layer) => set(state => { state.layers[layer] = !state.layers[layer] }),

  setTonePickerVisible: (visible) => set(state => { state.tonePickerVisible = visible }),

  setTonePickerThumbRect: (rect) => set(state => { state.tonePickerThumbRect = rect }),

  resizeDialogue: async (ids, scaleFactor) => {
      // Elastic Text Box
      // scaleFactor > 1 : Expand (More verbose)
      // scaleFactor < 1 : Compress (More concise)
      const { rewriteBeat } = get();
      
      set(state => { 
          state.processingBlockIds.push(...ids);
          // Reset scale visually so text can reflow naturally with new content
          const scene = state.novel.scenes[state.activeSceneIndex];
          scene.blocks.forEach(b => {
              if (ids.includes(b.id)) b.attributes.displayScale = 1.0;
          });
      });
      
      let intent = "";
      if (scaleFactor > 1.2) intent = "Expand this dialogue significantly. Make it more verbose, explanatory, or rambling.";
      else if (scaleFactor > 1) intent = "Slightly expand this dialogue. Add a bit more detail.";
      else if (scaleFactor < 0.8) intent = "Compress this dialogue. Make it blunt, short, and to the point.";
      else intent = "Slightly shorten this dialogue.";

      await rewriteBeat(ids, {
          mood: "Maintaining character voice",
          thought: "Elastic resizing...",
          traits: [],
          glossary: intent
      });
      
      set(state => { state.processingBlockIds = state.processingBlockIds.filter(bid => !ids.includes(bid)) });
  },

  smudgeDialogues: async (id1, id2) => {
      // Consistency Smudge
      const { rewriteBeat } = get();
      set(state => { state.processingBlockIds.push(id1, id2) });
      
      await rewriteBeat([id1, id2], {
          mood: "Flow Blending",
          thought: "Smoothing the transition between these two lines...",
          traits: [],
          glossary: "Rewrite these two lines so they flow naturally into each other. Remove any awkward pauses or disjointed context."
      });
      
      set(state => { state.processingBlockIds = state.processingBlockIds.filter(bid => bid !== id1 && bid !== id2) });
  },

  autoSelectInconsistent: (characterId) => {
      // Magic Wand
      set(state => {
          const scene = state.novel.scenes[state.activeSceneIndex];
          const inconsistentIds = scene.blocks
            .filter(b => b.type === 'dialogue' && b.speakerId === characterId)
            .filter(b => (b.attributes.consistencyScore || 100) < 80)
            .map(b => b.id);
          
          state.selectedDialogueIds = inconsistentIds;
          state.selectedDialogueId = inconsistentIds[0] || null;
      });
  },

  rewriteBeat: async (dialogueIds, context) => {
     const { novel, activeCharacterId, activeSceneIndex } = get();
     // If activeCharacterId is null, try to infer from first dialogue
     let character = novel.characters.find(c => c.id === activeCharacterId);
     const scene = novel.scenes[activeSceneIndex];
     
     if (!scene) return;
     
     // If no global active character, pick the speaker of the first block
     if (!character && dialogueIds.length > 0) {
         const firstBlock = scene.blocks.find(b => b.id === dialogueIds[0]);
         if (firstBlock && firstBlock.speakerId) {
             character = novel.characters.find(c => c.id === firstBlock.speakerId);
         }
     }
     
     if (!character) return; // Fallback if still unknown

     set({ analysisPhase: 'analyzing' });
     
     // Find blocks in current scene
     const targetBlocks = scene.blocks.filter(b => dialogueIds.includes(b.id));

     if(targetBlocks.length === 0) {
         set({ analysisPhase: 'idle' });
         return;
     }

     setTimeout(() => set({ analysisPhase: 'drafting' }), 500);

     const payload = targetBlocks.map(d => ({ id: d.id, text: d.text }));
     
     const richContext = `
        Scene Context: ${scene.summary}
        Current Psychological State: ${context.thought}
        Specific Terminology/Glossary to Apply: ${context.glossary}
     `.trim();

     const updates = await batchRewriteCharacterDialogues(
         payload,
         character,
         context.traits, 
         context.mood, 
         richContext
     );

     get().updateDialogueBatch(updates);
     set({ analysisPhase: 'idle' });
  },

  setAnalysisPhase: (phase) => set({ analysisPhase: phase }),

  addGlossaryTerm: (term) => set((state) => { state.glossary.push(term) }),

  resetToUploadScreen: () => set((state) => {
    state.currentWorkId = null;
    state.novel = { title: '', scenes: [], characters: [], arcs: [] };
    state.relationships = [];
    state.extractionProgress = { status: 'idle', completedChunks: 0, totalChunks: 0, error: null };
  }),

  setActiveToneParams: (params) => set((state) => { Object.assign(state.activeToneParams, params) }),

  setScrollSync: (ratio, source) => set(state => { state.scrollRatio = ratio; state.scrollSourcePanel = source; }),

  applyActiveToneToDialogue: async (targetId: string) => {
      const { rewriteBeat, activeToneParams, selectedDialogueIds } = get();
      
      const targetIds = selectedDialogueIds.includes(targetId) 
        ? [...selectedDialogueIds] 
        : [targetId];

      set({ processingBlockIds: targetIds });

      let moodDesc = "Neutral";
      if (activeToneParams.axis1 > 70) moodDesc += ", Formal";
      if (activeToneParams.axis1 < 30) moodDesc += ", Informal";
      if (activeToneParams.axis2 > 70) moodDesc += ", Polite";
      if (activeToneParams.axis2 < 30) moodDesc += ", Impolite";
      if (activeToneParams.axis3 > 70) moodDesc += ", Humorous";
      if (activeToneParams.axis3 < 30) moodDesc += ", Serious";

      await rewriteBeat(targetIds, {
          mood: moodDesc,
          thought: "Applying Tone Brush settings...",
          traits: [],
          glossary: ''
      });

      set((state) => {
          state.processingBlockIds = state.processingBlockIds.filter(id => !targetIds.includes(id));
      });
  },

  // ── Character tone presets ──
  addCharacterPreset: (characterId, name, tone) => {
    set(state => {
      const char = state.novel.characters.find(c => c.id === characterId);
      if (!char) return;
      if (!char.presets) char.presets = [];
      char.presets.push({
        id: `cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        tone: { ...tone },
        createdAt: Date.now(),
      });
      persistPresets(state.novel.characters, state.currentWorkId);
    });
  },

  removeCharacterPreset: (characterId, presetId) => {
    set(state => {
      const char = state.novel.characters.find(c => c.id === characterId);
      if (!char?.presets) return;
      char.presets = char.presets.filter(p => p.id !== presetId);
      persistPresets(state.novel.characters, state.currentWorkId);
    });
  },

  loadCharacterPreset: (_presetId, tone) => {
    const r = Math.round(40 + tone.humor * 180);
    const g = Math.round(40 + tone.politeness * 160);
    const b = Math.round(40 + tone.formality * 190);
    const hex = `#${[r, g, b].map((x: number) => x.toString(16).padStart(2, '0')).join('')}`;
    set(state => {
      state.activeToneParams = {
        color: hex,
        axis1: Math.round(tone.formality * 100),
        axis2: Math.round(tone.politeness * 100),
        axis3: Math.round(tone.humor * 100),
      };
    });
  },
})));
