/**
 * WatercolorEditorPanel — Unified Panel A+B.
 *
 * Merges the text editor (EditorPanel) with the watercolor canvas
 * into a single panel where watercolor effects render directly
 * over the text via a transparent canvas overlay.
 *
 * Layer structure:
 *   Layer 0: Paper texture background (CSS)
 *   Layer 1: Text blocks (DOM, contentEditable)
 *   Layer 2: Watercolor canvas overlay (pointer-events: none)
 *   Layer 3: Stencil SVG overlay (pointer-events: none)
 *
 * Floating layer controls at top-left toggle text/color visibility per character.
 * Minimap overlay in bottom-right corner.
 */

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useStore, visibleText } from '../store';
import type { ContentBlock } from '../types';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { toneToColor, lerpTone } from './watercolor/lib/toneToColor';
import type { ToneValues } from './watercolor/lib/toneToColor';
import { getCharacterEmoji } from './watercolor/lib/characterEmoji';
import { StencilOverlay } from './StencilOverlay';
import { useCursorStyle } from '../hooks/useCursorStyle';
import {
  Upload, ZoomIn, Layers, ChevronLeft, Download,
} from 'lucide-react';
import { WatercolorLoader } from './watercolor/WatercolorLoader';
import { VerticalToolbar } from './watercolor/VerticalToolbar';
import { BlockGutter } from './BlockGutter';
import { BlockPalette } from './BlockPalette';
import { motion } from 'framer-motion';
import { SAMPLE_WORKS } from '../constants';
import { findSimilarTerms } from '../lib/stencil-search';
import { rewriteWithTone } from '../lib/tone-rewrite-api';
import { StencilPopup } from './stencil/StencilPopup';
import { computeLocalAnalysis, getCachedAnalysis } from '../lib/stencil-analysis-cache';
import { generateStencilComment } from '../lib/stencil-summary-api';
import { suggestAlternatives } from '../lib/stencil-suggest-api';
import { STENCIL_SHAPES } from '../renderers/stencilShapes';
import { alignWords, tokenize } from '../lib/word-align';
import type { MorphWord } from '../lib/text-morph';
import { useConsistencyLayerStore } from '../store/consistencyLayerStore';
import { composePromptForBlock, mergeComposedPrompts } from './consistency/promptComposer';
import { useExperimentStore } from '../store/experimentStore';
import { useUiStore } from '../store/uiStore';
import { hasOpenAIKey } from '../lib/api-key';
import { HeaderActions } from './app/HeaderActions';
import { useDiffReviewStore } from '../store/diffReviewStore';
import { BlockRow } from './BlockRow';
import { useWatercolorRendering } from '../hooks/useWatercolorRendering';

const EMPTY_BLOCKS: never[] = [];

const DEFAULT_TONE = { directness: 0.5, warmth: 0.5, humor: 0.5, politeness: 0.5, formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.5 };

// BlockRow component moved to ./BlockRow.tsx

// ═══════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════

interface WatercolorEditorPanelProps {
  hideMainHeader?: boolean;
  showToolbarOutside?: boolean;
}

export const WatercolorEditorPanel: React.FC<WatercolorEditorPanelProps> = ({ hideMainHeader = false, showToolbarOutside = false }) => {
  const {
    novel,
    activeSceneIndex,
    activeCharacterId,
    selectedDialogueId,
    selectDialogue,
    toggleDialogueSelection,
    updateBlockText,
    splitBlock,
    deleteBlock,
    uploadFile,
    uploadFileWithExtraction,
    loadSample,
    loadSampleWithExtraction,
    isUploading,
    extractionProgress,
    view,
    setZoomLevel,
    setActiveScene,
    setFocusedBlock,
    resetToUploadScreen,
  } = useStore();

  const experimentScreen = useExperimentStore(s => s.screen);
  const experimentEndTask = useExperimentStore(s => s.endTask);
  const experimentCurrentWorkId = useExperimentStore(s => s.currentWorkId);
  const isEmptyDraft = useStore(s =>
    !!s.currentWorkId && s.currentWorkId.startsWith('draft-') &&
    s.novel.scenes.every(sc => sc.blocks.every(b => visibleText(b.text).trim() === '')),
  );
  const isExperimentTask = experimentScreen === 'task';
  const isFreeExploration = experimentCurrentWorkId === 'free';

  // In task mode, back goes to experiment home; otherwise, to upload screen
  const handleBack = useCallback(() => {
    if (isExperimentTask) {
      experimentEndTask();
    } else {
      resetToUploadScreen();
    }
  }, [isExperimentTask, experimentEndTask, resetToUploadScreen]);

  const activeScene = novel.scenes[activeSceneIndex];
  // Flatten all scenes' blocks for continuous all-chapters scroll
  const allBlocks = useMemo<ContentBlock[]>(() => novel.scenes.flatMap(s => s.blocks), [novel.scenes]);
  const blocks = allBlocks;
  const characters = novel.characters;
  const clLayers = useConsistencyLayerStore(s => s.layers);
  const charMap = useMemo(() => {
    // Build color lookup from consistencyLayers (extraction.characters has no color field)
    const colorFromLayer = new Map<string, string>();
    clLayers.forEach(l => {
      if (l.characterMeta?.characterId && l.characterMeta.color) {
        colorFromLayer.set(l.characterMeta.characterId, l.characterMeta.color);
      }
    });
    return new Map(characters.map(c => [c.id, { ...c, color: colorFromLayer.get(c.id) ?? c.color ?? '#888' }]));
  }, [characters, clLayers]);

  // Watercolor store
  const wCharacters = useWatercolorStore(s => s.wCharacters);
  const blockTones = useWatercolorStore(s => s.blockTones);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);
  const initFromBlocks = useWatercolorStore(s => s.initFromBlocks);
  const activeTool = useWatercolorStore(s => s.activeTool);
  const setActiveTool = useWatercolorStore(s => s.setActiveTool);
  const blockEffects = useWatercolorStore(s => s.blockEffects);
  const setTextSelection = useWatercolorStore(s => s.setTextSelection);
  const clearBlockDecorations = useWatercolorStore(s => s.clearBlockDecorations);
  const copyBlockState = useWatercolorStore(s => s.copyBlockState);
  // blockDecorations read from store directly in renderOverlay (not subscribed to avoid re-renders during painting)
  const applySpongeToSelected = useWatercolorStore(s => s.applySpongeToSelected);
  // Ephemeral animation state — read from store directly (not React subscriptions)
  // to avoid React re-renders during drag/animation (perf critical).
  // Only brushTone is subscribed for dynamic ::selection color.
  const startPainting = useWatercolorStore(s => s.startPainting);
  const addPaintPoint = useWatercolorStore(s => s.addPaintPoint);
  const endPainting = useWatercolorStore(s => s.endPainting);
  const clearPaintTrail = useWatercolorStore(s => s.clearPaintTrail);
  const setSpoidAnimation = useWatercolorStore(s => s.setSpoidAnimation);
  const setSpongeAnimation = useWatercolorStore(s => s.setSpongeAnimation);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const globalColorsVisible = useWatercolorStore(s => s.globalColorsVisible);
  const globalStencilsVisible = useWatercolorStore(s => s.globalStencilsVisible);
  // applyBrushToSelection/applySpongeToSelection removed — brush applies tone on mouseUp
  const spongeBlock = useWatercolorStore(s => s.spongeBlock);
  const pickToneFromCanvas = useWatercolorStore(s => s.pickToneFromCanvas);
  const addStencilGroup = useWatercolorStore(s => s.addStencilGroup);
  const addStencilGroupSimple = useWatercolorStore(s => s.addStencilGroupSimple);
  const addTermToGroup = useWatercolorStore(s => s.addTermToGroup);
  const clearSelection = useWatercolorStore(s => s.clearSelection);
  const setStencilSearching = useWatercolorStore(s => s.setStencilSearching);
  const stencilPopup = useWatercolorStore(s => s.stencilPopup);
  const openStencilPopup = useWatercolorStore(s => s.openStencilPopup);
  const setStencilSummaryData = useWatercolorStore(s => s.setStencilSummaryData);
  const setStencilSummaryLoading = useWatercolorStore(s => s.setStencilSummaryLoading);
  const setChangeSuggestions = useWatercolorStore(s => s.setChangeSuggestions);
  const setChangeSuggestionsLoading = useWatercolorStore(s => s.setChangeSuggestionsLoading);
  const rewritePreview = useWatercolorStore(s => s.rewritePreview);
  const activateRewritePreview = useWatercolorStore(s => s.activateRewritePreview);
  const setRewritingStatus = useWatercolorStore(s => s.setRewritingStatus);
  const setMorphWords = useWatercolorStore(s => s.setMorphWords);
  const clearAllMorphWords = useWatercolorStore(s => s.clearAllMorphWords);
  const morphWords = useWatercolorStore(s => s.morphWords);
  const deactivateRewritePreview = useWatercolorStore(s => s.deactivateRewritePreview);
  const rewritingBlockIds = useWatercolorStore(s => s.rewritingBlockIds);
  const setRewritingBlockIds = useWatercolorStore(s => s.setRewritingBlockIds);
  const clearRewritingBlockIds = useWatercolorStore(s => s.clearRewritingBlockIds);
  // Character visibility is now controlled via ConsistencyLayerPanel

  // Diff review store — for inline accept/reject
  const diffPendingChanges = useDiffReviewStore(s => s.pendingChanges);
  const acceptDiffBlockRaw = useDiffReviewStore(s => s.acceptBlock);
  const rejectDiffBlockRaw = useDiffReviewStore(s => s.rejectBlock);
  const acceptAllRaw = useDiffReviewStore(s => s.acceptAll);
  const rejectAllRaw = useDiffReviewStore(s => s.rejectAll);
  const pendingCount = Object.keys(diffPendingChanges).length;

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const unifiedTextRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingRef = useRef(false);
  const lastPaintedBlockRef = useRef<string | null>(null);
  // IME composition state - don't update store during Korean/Japanese input composition
  const isComposingRef = useRef(false);

  // Custom cursor — applied to entire panel so brush cursor is visible everywhere
  useCursorStyle(panelRef);

  // Local state
  const [exportProgress, setExportProgress] = useState<{ done: number; total: number } | null>(null);
  const handleExportPNGs = useCallback(async () => {
    const { exportWatercolorPNGs } = await import('../lib/exportWatercolorPNGs');
    setExportProgress({ done: 0, total: 20 });
    await exportWatercolorPNGs((done, total) => setExportProgress({ done, total }));
    setExportProgress(null);
  }, []);


  const [uploadLanguage, setUploadLanguage] = useState('Auto');
  const [uploadText, setUploadText] = useState('');
  const [showSamplePicker, setShowSamplePicker] = useState(false);
  // Track which block is being edited to prevent SegmentedText re-rendering during input
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  // dragOverId removed — no per-block drag-drop in unified text

  // BlockPalette popup state
  const [paletteBlockId, setPaletteBlockId] = useState<string | null>(null);
  const [paletteAnchorEl, setPaletteAnchorEl] = useState<HTMLElement | null>(null);

  // Force canvas re-render by dispatching sync event
  const forceCanvasSync = useCallback(() => {
    // Dispatch event to trigger canvas re-render
    window.dispatchEvent(new CustomEvent('force-canvas-sync'));
  }, []);

  // Wrapped diff accept/reject — clear editingBlockId + sponge selection + force canvas sync
  const acceptDiffBlock = useCallback((blockId: string) => {
    setEditingBlockId(null);
    acceptDiffBlockRaw(blockId);
    // Force canvas to re-render with new text/tones
    requestAnimationFrame(() => {
      forceCanvasSync();
    });
    // If no more pending changes after this, clear sponge selection
    const remaining = Object.keys(useDiffReviewStore.getState().pendingChanges).length;
    if (remaining === 0) clearSelection();
  }, [acceptDiffBlockRaw, clearSelection, forceCanvasSync]);

  const rejectDiffBlock = useCallback((blockId: string) => {
    setEditingBlockId(null);
    rejectDiffBlockRaw(blockId);
    // Force canvas to re-render
    requestAnimationFrame(() => {
      forceCanvasSync();
    });
    const remaining = Object.keys(useDiffReviewStore.getState().pendingChanges).length;
    if (remaining === 0) clearSelection();
  }, [rejectDiffBlockRaw, clearSelection, forceCanvasSync]);

  const handleAcceptAll = useCallback(() => {
    setEditingBlockId(null);
    acceptAllRaw();
    // Force canvas to re-render
    requestAnimationFrame(() => {
      forceCanvasSync();
    });
    clearSelection();
  }, [acceptAllRaw, clearSelection, forceCanvasSync]);

  const handleRejectAll = useCallback(() => {
    setEditingBlockId(null);
    rejectAllRaw();
    // Force canvas to re-render
    requestAnimationFrame(() => {
      forceCanvasSync();
    });
    clearSelection();
  }, [rejectAllRaw, clearSelection, forceCanvasSync]);

  const handleGutterClick = useCallback((blockId: string, anchorEl: HTMLElement) => {
    setPaletteBlockId(blockId);
    setPaletteAnchorEl(anchorEl);
  }, []);

  const handlePaletteClose = useCallback(() => {
    setPaletteBlockId(null);
    setPaletteAnchorEl(null);
  }, []);

  // Masked block set — kept empty now that mask tool is removed
  const maskedSet = useMemo(() => new Set<string>(), []);

  // Init block tones + characters on scene load
  useEffect(() => {
    if (blocks.length > 0) {
      initFromBlocks(blocks, characters);
    }
  }, [blocks, characters, initFromBlocks]);

  // Character visibility map
  const visibleCharIds = useMemo(() => {
    const s = new Set<string>();
    for (const c of wCharacters) {
      if (c.visible) s.add(c.id);
    }
    return s;
  }, [wCharacters]);

  const allCharsHidden = wCharacters.length > 0 && wCharacters.every(c => !c.visible);

  // Color-layer visibility map (for watercolor overlay)
  const colorVisibleCharIds = useMemo(() => {
    // If global colors are off, return empty set
    if (!globalColorsVisible) return new Set<string>();
    const s = new Set<string>();
    for (const c of wCharacters) {
      if (c.colorVisible) s.add(c.id);
    }
    return s;
  }, [wCharacters, globalColorsVisible]);

  // Layer controls collapsed state
  // layerControlsOpen removed — now handled by ConsistencyLayerPanel

  const waterAmount = useWatercolorStore(s => s.waterAmount);

  // Dynamic selection color matching brush tone — visible highlight during brush drag
  const selectionColor = useMemo(() => {
    const c = toneToColor('narrator', '#888', brushTone, waterAmount);
    return c.replace(/[\d.]+\)$/, '0.38)');
  }, [brushTone, waterAmount]);

  // ── Watercolor canvas overlay rendering (extracted to hook) ──
  useWatercolorRendering({
    scrollRef,
    canvasRef,
    textRef: unifiedTextRef,
    blocks,
    characters,
    colorVisibleCharIds,
    maskedSet,
  });

  // ── Unified undo/redo (shared by keyboard shortcuts + toolbar buttons) ──
  const handleUnifiedUndo = useCallback(() => {
    const ws = useWatercolorStore.getState();
    if (ws.textUndoStack.length > 0) {
      setEditingBlockId(null);
      // Cancel any pending sync to avoid overwriting the undo
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
        isTypingRef.current = false;
      }
      // Clear pending diff changes for affected blocks
      const action = ws.textUndoStack[ws.textUndoStack.length - 1];
      if (action) {
        for (const c of action.changes) {
          if (useDiffReviewStore.getState().hasPendingChange(c.blockId)) {
            useDiffReviewStore.getState().rejectBlock(c.blockId);
          }
        }
      }
      ws.textUndo();
    } else {
      ws.undo();
    }
  }, []);

  const handleUnifiedRedo = useCallback(() => {
    const ws = useWatercolorStore.getState();
    if (ws.textRedoStack.length > 0) {
      setEditingBlockId(null);
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
        isTypingRef.current = false;
      }
      const action = ws.textRedoStack[ws.textRedoStack.length - 1];
      if (action) {
        for (const c of action.changes) {
          if (useDiffReviewStore.getState().hasPendingChange(c.blockId)) {
            useDiffReviewStore.getState().rejectBlock(c.blockId);
          }
        }
      }
      ws.textRedo();
    } else {
      ws.redo();
    }
  }, []);

  // ── Keyboard shortcuts ──
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const inEditable = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target as HTMLElement)?.isContentEditable;

      // Undo/Redo — always intercept when we have text undo entries
      // (even inside contentEditable, since LLM rewrites bypass native undo)
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        const ws = useWatercolorStore.getState();
        const hasTextUndo = e.shiftKey ? ws.textRedoStack.length > 0 : ws.textUndoStack.length > 0;
        if (hasTextUndo) {
          e.preventDefault();
          if (e.shiftKey) handleUnifiedRedo();
          else handleUnifiedUndo();
          return;
        }
        // No text undo entries — let browser handle native undo in contentEditable
        if (inEditable) return;
        // Outside contentEditable, try tone undo
        e.preventDefault();
        if (e.shiftKey) ws.redo();
        else ws.undo();
        return;
      }

      // All other shortcuts: skip if in editable
      if (inEditable) return;

      // Tool shortcuts
      if (e.key === 'b' || e.key === 'B') useWatercolorStore.getState().setActiveTool('brush');
      if (e.key === 'i' || e.key === 'I') useWatercolorStore.getState().setActiveTool('spoid');
      if (e.key === 's' || e.key === 'S') useWatercolorStore.getState().setActiveTool('sponge');
      if (e.key === 't' || e.key === 'T') useWatercolorStore.getState().setActiveTool('stencil');
      if (e.key === 'v' || e.key === 'V') useWatercolorStore.getState().setActiveTool('cursor');

      // Narrative perspective shortcuts (1-4)
      if (e.key === '1') useWatercolorStore.getState().setActiveBrushType('first_person_protagonist');
      if (e.key === '2') useWatercolorStore.getState().setActiveBrushType('first_person_observer');
      if (e.key === '3') useWatercolorStore.getState().setActiveBrushType('omniscient_author');
      if (e.key === '4') useWatercolorStore.getState().setActiveBrushType('third_person_observer');

      // Brush size shortcuts ([ and ])
      if (e.key === '[') {
        const s = useWatercolorStore.getState();
        s.setBrushSize(Math.max(10, s.brushSize - 5));
      }
      if (e.key === ']') {
        const s = useWatercolorStore.getState();
        s.setBrushSize(Math.min(100, s.brushSize + 5));
      }

      if (e.key === 'Escape') {
        useWatercolorStore.getState().clearTextSelection();
        useWatercolorStore.getState().clearSelection();
        window.getSelection()?.removeAllRanges();
      }

      // Block navigation shortcuts (when not in editable)
      // Alt+Arrow or J/K for vim-style navigation
      if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
        e.preventDefault();
        const currentBlockId = useStore.getState().selectedDialogueId || useWatercolorStore.getState().selectedBlockIds[0];
        const allBlocks = novel.scenes.flatMap(s => s.blocks);
        if (allBlocks.length === 0) return;

        let targetIndex = 0;
        if (currentBlockId) {
          const currentIndex = allBlocks.findIndex(b => b.id === currentBlockId);
          if (e.key === 'ArrowUp') {
            targetIndex = Math.max(0, currentIndex - 1);
          } else {
            targetIndex = Math.min(allBlocks.length - 1, currentIndex + 1);
          }
        }

        const targetBlock = allBlocks[targetIndex];
        if (targetBlock) {
          useWatercolorStore.getState().selectBlock(targetBlock.id, false);
          useStore.getState().selectDialogue(targetBlock.id);
          // Scroll to block
          const scrollEl = scrollRef.current;
          const blockEl = scrollEl?.querySelector(`[data-block-id="${targetBlock.id}"]`) as HTMLElement;
          if (blockEl && scrollEl) {
            blockEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }

      // J/K vim-style navigation (when not in editable)
      if ((e.key === 'j' || e.key === 'k') && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const currentBlockId = useStore.getState().selectedDialogueId || useWatercolorStore.getState().selectedBlockIds[0];
        const allBlocks = novel.scenes.flatMap(s => s.blocks);
        if (allBlocks.length === 0) return;

        let targetIndex = 0;
        if (currentBlockId) {
          const currentIndex = allBlocks.findIndex(b => b.id === currentBlockId);
          if (e.key === 'k') {
            targetIndex = Math.max(0, currentIndex - 1);
          } else {
            targetIndex = Math.min(allBlocks.length - 1, currentIndex + 1);
          }
        }

        const targetBlock = allBlocks[targetIndex];
        if (targetBlock) {
          useWatercolorStore.getState().selectBlock(targetBlock.id, false);
          useStore.getState().selectDialogue(targetBlock.id);
          // Scroll to block
          const scrollEl = scrollRef.current;
          const blockEl = scrollEl?.querySelector(`[data-block-id="${targetBlock.id}"]`) as HTMLElement;
          if (blockEl && scrollEl) {
            blockEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [novel.scenes]);

  // ── IntersectionObserver for focusedBlockId ──
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || novel.scenes.length === 0) return;

    const visibilityMap = new Map<string, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.blockId;
          if (id) visibilityMap.set(id, entry.intersectionRatio);
        }
        let bestId: string | null = null;
        let bestRatio = 0;
        visibilityMap.forEach((ratio, id) => {
          if (ratio > bestRatio) { bestRatio = ratio; bestId = id; }
        });
        if (bestId) setFocusedBlock(bestId);
      },
      { root: scrollEl, threshold: [0, 0.25, 0.5, 0.75, 1.0] },
    );

    const targets = scrollEl.querySelectorAll('[data-block-id]');
    targets.forEach(t => observer.observe(t));
    return () => observer.disconnect();
  }, [novel.scenes, setFocusedBlock]);

  // ── IntersectionObserver for scroll-based chapter tracking ──
  const activeSceneRef = useRef(activeSceneIndex);
  activeSceneRef.current = activeSceneIndex;
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || novel.scenes.length <= 1) return;

    const ratioMap = new Map<number, number>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const idx = Number((entry.target as HTMLElement).dataset.sceneIndex);
          if (!isNaN(idx)) ratioMap.set(idx, entry.intersectionRatio);
        }
        let bestIdx = activeSceneRef.current;
        let bestRatio = 0;
        ratioMap.forEach((ratio, idx) => {
          if (ratio > bestRatio) { bestRatio = ratio; bestIdx = idx; }
        });
        if (bestIdx !== activeSceneRef.current) {
          setActiveScene(bestIdx);
        }
      },
      { root: scrollEl, threshold: [0, 0.1, 0.25, 0.5, 0.75, 1.0] },
    );

    const sceneEls = scrollEl.querySelectorAll('[data-scene-index]');
    sceneEls.forEach(el => observer.observe(el));
    return () => observer.disconnect();
  }, [novel.scenes.length, setActiveScene]);

  // Sync watercolor selection to main store
  const prevSelectedRef = useRef<string[]>([]);
  useEffect(() => {
    const prev = prevSelectedRef.current;
    if (
      selectedBlockIds.length === prev.length &&
      selectedBlockIds.every((id, i) => id === prev[i])
    ) return;
    prevSelectedRef.current = [...selectedBlockIds];

    if (selectedBlockIds.length === 0) {
      selectDialogue(null);
    } else {
      selectDialogue(selectedBlockIds[0]);
      for (let i = 1; i < selectedBlockIds.length; i++) {
        toggleDialogueSelection(selectedBlockIds[i], true);
      }
    }
  }, [selectedBlockIds, selectDialogue, toggleDialogueSelection]);

  // ── Handlers ──

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          const text = event.target.result as string;
          setUploadText(text);
          uploadFileWithExtraction(text, uploadLanguage);
        }
      };
      reader.readAsText(file);
    }
  };

  const handleTextAnalyze = () => {
    if (!uploadText.trim()) return;
    uploadFileWithExtraction(uploadText, uploadLanguage);
  };

  // ── Debounced text sync - prevents React re-renders during typing ──
  const syncTimeoutRef = useRef<number | null>(null);
  // Store cursor position for restoration after React re-render
  const savedCursorRef = useRef<{ blockId: string; offset: number } | null>(null);

  // Helper to get cursor position within a block
  const getCursorPosition = useCallback((): { blockId: string; offset: number } | null => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);

    // Find block element
    let node: Node | null = range.startContainer;
    let blockEl: HTMLElement | null = null;
    while (node && node !== unifiedTextRef.current) {
      if (node instanceof HTMLElement && node.dataset.blockId) {
        blockEl = node;
        break;
      }
      node = node.parentNode;
    }
    if (!blockEl) return null;

    const blockId = blockEl.dataset.blockId!;
    const textContentEl = blockEl.querySelector('[data-text-content]');
    if (!textContentEl) return null;

    // Calculate offset using Range API - more reliable
    let offset = 0;
    try {
      if (textContentEl.contains(range.startContainer)) {
        const preCaretRange = document.createRange();
        preCaretRange.selectNodeContents(textContentEl);
        preCaretRange.setEnd(range.startContainer, range.startOffset);
        offset = preCaretRange.toString().length;
      }
    } catch (e) {
      // Fallback: return null if we can't calculate
      return null;
    }

    return { blockId, offset };
  }, []);

  // Helper to restore cursor position
  const restoreCursorPosition = useCallback((cursor: { blockId: string; offset: number }) => {
    const container = unifiedTextRef.current;
    if (!container) return;

    const blockEl = container.querySelector(`[data-block-id="${cursor.blockId}"]`);
    if (!blockEl) return;

    const textContentEl = blockEl.querySelector('[data-text-content]');
    if (!textContentEl) return;

    // Find the text node at the cursor offset
    let currentOffset = 0;
    const walker = document.createTreeWalker(textContentEl, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    let targetNode: Node | null = null;
    let targetOffset = 0;

    while (textNode) {
      const parent = textNode.parentElement;
      if (parent && parent.contentEditable === 'false') {
        textNode = walker.nextNode();
        continue;
      }
      const len = (textNode.textContent || '').length;
      if (currentOffset + len >= cursor.offset) {
        targetNode = textNode;
        targetOffset = cursor.offset - currentOffset;
        break;
      }
      currentOffset += len;
      textNode = walker.nextNode();
    }

    // If cursor is at the end or no text node found, use last text node
    if (!targetNode) {
      const lastWalker = document.createTreeWalker(textContentEl, NodeFilter.SHOW_TEXT);
      let lastText: Node | null = null;
      let n = lastWalker.nextNode();
      while (n) {
        const p = n.parentElement;
        if (!(p && p.contentEditable === 'false')) {
          lastText = n;
        }
        n = lastWalker.nextNode();
      }
      if (lastText) {
        targetNode = lastText;
        targetOffset = (lastText.textContent || '').length;
      }
    }

    if (targetNode) {
      try {
        const sel = window.getSelection();
        const range = document.createRange();
        range.setStart(targetNode, Math.min(targetOffset, (targetNode.textContent || '').length));
        range.collapse(true);
        sel?.removeAllRanges();
        sel?.addRange(range);
      } catch (e) {
        console.warn('[restoreCursor] Failed:', e);
      }
    }
  }, []);

  // Flag to track if we're in the middle of typing (for debounce optimization)
  const isTypingRef = useRef(false);

  const syncTextToStore = useCallback(() => {
    const container = unifiedTextRef.current;
    if (!container) return;

    // Don't sync if user is still typing or composing
    if (isTypingRef.current || isComposingRef.current) return;

    // Save cursor position BEFORE updating store
    const cursorPos = getCursorPosition();

    let hasChanges = false;
    const blockSpans = container.querySelectorAll<HTMLElement>('[data-block-id]');
    blockSpans.forEach(span => {
      const blockId = span.dataset.blockId;
      if (!blockId) return;
      const block = blocks.find(b => b.id === blockId);
      if (!block) return;

      // Get text content from text nodes (skip non-editable markers)
      let currentText = '';
      const textContentEl = span.querySelector('[data-text-content]') || span;
      const walker = document.createTreeWalker(textContentEl, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const parent = node.parentElement;
        if (parent && parent.contentEditable === 'false') {
          node = walker.nextNode();
          continue;
        }
        currentText += node.textContent;
        node = walker.nextNode();
      }

      if (currentText !== block.text) {
        hasChanges = true;
        useWatercolorStore.getState().pushTextUndo([{ blockId, oldText: block.text, newText: currentText }]);
        updateBlockText(blockId, currentText);
        clearBlockDecorations(blockId);
      }
    });

    // Restore cursor position after React re-renders (if there were changes)
    if (hasChanges && cursorPos) {
      savedCursorRef.current = cursorPos;
      // Use double rAF to ensure React has finished DOM updates
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (savedCursorRef.current) {
            restoreCursorPosition(savedCursorRef.current);
            savedCursorRef.current = null;
          }
        });
      });
    }
  }, [blocks, updateBlockText, clearBlockDecorations, getCursorPosition, restoreCursorPosition]);

  // ── Unified text input handler - ALL inputs are debounced ──
  const handleUnifiedInput = useCallback(() => {
    // Mark as typing
    isTypingRef.current = true;

    // Update editing block ID to prevent SegmentedText re-render during typing
    const cursorPos = getCursorPosition();
    if (cursorPos) {
      setEditingBlockId(cursorPos.blockId);
      // Save cursor position immediately for later restoration
      savedCursorRef.current = cursorPos;
    }

    // Skip store sync during IME composition
    if (isComposingRef.current) return;

    // Debounce store updates
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      isTypingRef.current = false;
      syncTextToStore();
      syncTimeoutRef.current = null;
    }, 150); // 150ms - shorter for more responsive sync
  }, [syncTextToStore, getCursorPosition]);

  const handleUnifiedPaste = useCallback((e: React.ClipboardEvent) => {
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain');
    document.execCommand('insertText', false, text);
  }, []);

  // IME composition handlers for Korean/Japanese/Chinese input
  const handleCompositionStart = useCallback(() => {
    isComposingRef.current = true;
    // Clear any pending sync - we'll sync after composition ends
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = null;
    }
  }, []);

  const handleCompositionEnd = useCallback(() => {
    isComposingRef.current = false;
    // Save cursor position immediately after composition ends
    const cursorPos = getCursorPosition();
    if (cursorPos) {
      savedCursorRef.current = cursorPos;
      setEditingBlockId(cursorPos.blockId);
    }
    // Debounce after IME composition
    if (syncTimeoutRef.current) {
      clearTimeout(syncTimeoutRef.current);
    }
    syncTimeoutRef.current = window.setTimeout(() => {
      isTypingRef.current = false;
      syncTextToStore();
      syncTimeoutRef.current = null;
    }, 150);
  }, [syncTextToStore, getCursorPosition]);

  // Track editing block on click/focus
  const handleEditorClick = useCallback(() => {
    // Use requestAnimationFrame to get cursor after click settles
    requestAnimationFrame(() => {
      const cursorPos = getCursorPosition();
      if (cursorPos) {
        setEditingBlockId(cursorPos.blockId);
      }
    });
  }, [getCursorPosition]);

  // Clear editing block on blur (with small delay to allow click events to process)
  const handleEditorBlur = useCallback(() => {
    // Delay clearing to allow DOM operations to complete
    setTimeout(() => {
      // Only clear if focus has truly left the editor
      const activeEl = document.activeElement;
      if (!unifiedTextRef.current?.contains(activeEl)) {
        setEditingBlockId(null);
      }
    }, 100);
  }, []);

  // ── Keyboard handling: Enter (split), Backspace/Delete (merge) ──
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;

    // Find the block element the cursor is in
    const range = sel.getRangeAt(0);
    let node: Node | null = range.startContainer;
    let blockEl: HTMLElement | null = null;
    while (node && node !== unifiedTextRef.current) {
      if (node instanceof HTMLElement && node.dataset.blockId) {
        blockEl = node;
        break;
      }
      node = node.parentNode;
    }
    if (!blockEl) return;

    const blockId = blockEl.dataset.blockId!;
    // Always update editing block during keyboard interaction
    setEditingBlockId(blockId);
    const block = blocks.find(b => b.id === blockId);
    if (!block) return;
    const blockIndex = blocks.findIndex(b => b.id === blockId);

    // Get cursor position within the text content
    const textContentEl = blockEl.querySelector('[data-text-content]');
    if (!textContentEl) return;

    // Calculate cursor offset using Range API - more reliable than TreeWalker
    let cursorOffset = -1; // -1 means unknown/couldn't determine
    try {
      // Check if cursor is within textContentEl
      if (textContentEl.contains(range.startContainer)) {
        const preCaretRange = document.createRange();
        preCaretRange.selectNodeContents(textContentEl);
        preCaretRange.setEnd(range.startContainer, range.startOffset);
        // Get text length from start of textContentEl to cursor position
        cursorOffset = preCaretRange.toString().length;
      }
    } catch (e) {
      // Range API can throw in edge cases - keep cursorOffset as -1
      console.warn('[handleKeyDown] Failed to calculate cursor offset:', e);
    }

    // ── Backspace at start of block → merge with previous ──
    // Only trigger merge if we're CERTAIN the cursor is at position 0
    if (e.key === 'Backspace' && cursorOffset === 0 && blockIndex > 0) {
      const prevBlock = blocks[blockIndex - 1];
      // Don't merge heading blocks
      if (prevBlock && prevBlock.type !== 'heading' && block.type !== 'heading') {
        e.preventDefault();
        const newText = prevBlock.text + block.text;
        const cursorPos = prevBlock.text.length;

        // Push undo before making changes
        useWatercolorStore.getState().pushTextUndo([
          { blockId: prevBlock.id, oldText: prevBlock.text, newText },
          { blockId, oldText: block.text, newText: '' },
        ]);

        // Update previous block with merged text
        updateBlockText(prevBlock.id, newText);

        // Actually delete the current block
        deleteBlock(blockId);

        // Move cursor to merge point in previous block
        setEditingBlockId(prevBlock.id);
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            restoreCursorPosition({ blockId: prevBlock.id, offset: cursorPos });
          });
        });
        return;
      }
    }

    // ── Delete at end of block → merge with next ──
    // Only trigger merge if we know the cursor position
    if (e.key === 'Delete' && cursorOffset !== -1 && cursorOffset >= block.text.length && blockIndex < blocks.length - 1) {
      const nextBlock = blocks[blockIndex + 1];
      // Don't merge heading blocks
      if (nextBlock && nextBlock.type !== 'heading' && block.type !== 'heading') {
        e.preventDefault();
        const newText = block.text + nextBlock.text;
        const currentCursorPos = cursorOffset;

        // Push undo before making changes
        useWatercolorStore.getState().pushTextUndo([
          { blockId, oldText: block.text, newText },
          { blockId: nextBlock.id, oldText: nextBlock.text, newText: '' },
        ]);

        // Update current block with merged text
        updateBlockText(blockId, newText);

        // Actually delete the next block
        deleteBlock(nextBlock.id);

        // Restore cursor position
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            restoreCursorPosition({ blockId, offset: currentCursorPos });
          });
        });
        return;
      }
    }

    // ── Enter key → Notion-style block split ──
    if (e.key !== 'Enter' || e.shiftKey || e.metaKey || e.ctrlKey) return;

    // Don't split heading blocks
    if (block.type === 'heading') return;

    // If cursor position is unknown, don't try to split
    if (cursorOffset === -1) return;

    e.preventDefault();

    // Clamp offset (cursorOffset was already calculated above)
    const clampedOffset = Math.max(0, Math.min(cursorOffset, block.text.length));

    // Split the block
    const newBlockId = splitBlock(blockId, clampedOffset);

    // Copy watercolor state (tone, effects) to new block
    copyBlockState(blockId, newBlockId);

    // After React re-render, set cursor to start of new block
    setEditingBlockId(newBlockId);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        restoreCursorPosition({ blockId: newBlockId, offset: 0 });
      });
    });
  }, [blocks, splitBlock, deleteBlock, copyBlockState, restoreCursorPosition, updateBlockText]);

  // ── Left-click rewrite: when rewritePreview is active and user clicks a selected block ──
  const handleRewriteClick = useCallback(async (blockId: string) => {
    const store = useWatercolorStore.getState();
    if (!store.rewritePreview?.active || store.rewritePreview.isRewriting) return;
    if (!store.selectedBlockIds.includes(blockId)) return;

    const selectedIds = store.selectedBlockIds;
    setRewritingStatus(true);
    // Start wave loading animation on all selected blocks
    setRewritingBlockIds([...selectedIds]);

    // Capture tone/effect snapshots before rewrite
    // IMPORTANT: Use rewritePreview.originalTones (not current blockTones) because
    // blockTones may have been lerped via setRewriteTargetToneAxis slider adjustments
    const tonesBefore: Record<string, import('./watercolor/lib/toneToColor').ToneValues> = {};
    const effectsBefore: Record<string, import('../renderers/watercolorRenderer').WatercolorEffect> = {};
    const originalTones = store.rewritePreview?.originalTones || {};
    for (const id of selectedIds) {
      if (originalTones[id]) tonesBefore[id] = { ...originalTones[id] };
      if (store.blockEffects[id]) effectsBefore[id] = { ...store.blockEffects[id] };
    }
    const reviewBrushColor = store.rewritePreview?.targetTone
      ? toneToColor('narrator', '#888', store.rewritePreview.targetTone, store.waterAmount)
      : undefined;

    try {
      const allBlocks = blocks;
      const selectedBlocks = selectedIds
        .map(id => allBlocks.find(b => b.id === id))
        .filter((b): b is NonNullable<typeof b> => !!b);

      if (selectedBlocks.length === 0) return;

      const firstIdx = allBlocks.findIndex(b => b.id === selectedIds[0]);
      const lastIdx = allBlocks.findIndex(b => b.id === selectedIds[selectedIds.length - 1]);
      const ctxBefore = allBlocks.slice(Math.max(0, firstIdx - 2), firstIdx).map(b => b.text);
      const ctxAfter = allBlocks.slice(lastIdx + 1, lastIdx + 3).map(b => b.text);

      // Compose consistency layer prompts for all selected blocks
      const clLayers = useConsistencyLayerStore.getState().layers;
      const blockPrompts = selectedBlocks.map(b =>
        composePromptForBlock(clLayers, b.speakerId || 'narrator', b.text)
      );
      const composedPrompt = mergeComposedPrompts(blockPrompts);

      const result = await rewriteWithTone({
        blocks: selectedBlocks.map(b => ({
          id: b.id,
          text: b.text,
          speakerId: b.speakerId || 'narrator',
        })),
        targetTone: store.rewritePreview.targetTone,
        contextBefore: ctxBefore,
        contextAfter: ctxAfter,
        composedPrompt,
      });

      // Stop wave loading — transition begins
      clearRewritingBlockIds();

      // Watercolor word-level morph animation with staggered wave
      const ANIM_DURATION = 1000; // ms
      const STAGGER_SPAN = 0.25; // 25% of total time spread across words

      for (const rw of result.rewrites) {
        const origWords = tokenize(rw.originalText);
        const newWords = tokenize(rw.rewrittenText);
        const pairs = alignWords(origWords, newWords);
        const total = pairs.length;

        // Initial frame: show original text
        const initWords: MorphWord[] = pairs.map(p => {
          if (p.type === 'keep') return { text: p.wordA || '', opacity: 1, blur: 0, translateY: 0, isTransitioning: false };
          if (p.type === 'delete') return { text: p.wordA || '', opacity: 1, blur: 0, translateY: 0, isTransitioning: true };
          if (p.type === 'replace') return { text: p.wordA || '', opacity: 1, blur: 0, translateY: 0, isTransitioning: true };
          return { text: '', opacity: 0, blur: 0, translateY: 0, isTransitioning: true };
        });
        setMorphWords(rw.id, initWords);

        const startTime = performance.now();
        const animate = (now: number) => {
          const elapsed = now - startTime;
          const globalT = Math.min(1, elapsed / ANIM_DURATION);

          const morphed: MorphWord[] = pairs.map((p, i) => {
            // Staggered wave: each word starts slightly later (left→right)
            const waveDelay = total > 1 ? (i / (total - 1)) * STAGGER_SPAN : 0;
            const localT = Math.max(0, Math.min(1, (globalT - waveDelay) / (1 - STAGGER_SPAN)));

            if (p.type === 'keep') {
              return { text: p.wordB || p.wordA || '', opacity: 1, blur: 0, translateY: 0, isTransitioning: false };
            }

            if (p.type === 'delete') {
              // Dissolve: blur up, drip down, blue watercolor tint, fade out
              const fadeOut = Math.max(0, 1 - localT / 0.5);
              const blurAmt = localT * 5;
              const drip = localT * 10; // drip downward
              // Blue watercolor tint intensifies then fades with opacity
              const blueTint = localT < 0.6
                ? `rgba(120, 180, 220, ${0.3 * (localT / 0.6)})`
                : `rgba(120, 180, 220, ${0.3 * fadeOut})`;
              return {
                text: p.wordA || '',
                opacity: fadeOut,
                blur: blurAmt,
                translateY: drip,
                isTransitioning: localT < 0.95,
                color: localT > 0.1 ? `rgba(100, 160, 210, ${Math.min(1, localT * 2)})` : undefined,
                background: blueTint,
                scale: 1 - localT * 0.15,
              };
            }

            if (p.type === 'replace') {
              // Phase 1 (0–0.45): old word dissolves with blue tint
              // Phase 2 (0.45–1): new word appears with green wash
              const showNew = localT > 0.45;

              if (!showNew) {
                const phase1T = localT / 0.45;
                const fadeOut = Math.max(0, 1 - phase1T);
                return {
                  text: p.wordA || '',
                  opacity: fadeOut,
                  blur: phase1T * 4,
                  translateY: phase1T * 8,
                  isTransitioning: true,
                  color: `rgba(100, 160, 210, ${Math.min(1, phase1T * 1.5)})`,
                  background: `rgba(120, 180, 220, ${0.25 * phase1T})`,
                  scale: 1 - phase1T * 0.1,
                };
              } else {
                const phase2T = Math.min(1, (localT - 0.45) / 0.55);
                return {
                  text: p.wordB || '',
                  opacity: 0.15 + phase2T * 0.85,
                  blur: (1 - phase2T) * 3.5,
                  translateY: (1 - phase2T) * -8,
                  isTransitioning: phase2T < 0.95,
                  color: phase2T < 0.7 ? `rgba(60, 150, 80, ${0.8 * (1 - phase2T / 0.7)})` : undefined,
                  background: `rgba(140, 210, 160, ${0.25 * (1 - phase2T)})`,
                  scale: 0.92 + phase2T * 0.08,
                };
              }
            }

            // insert: new word painted in from above with green watercolor wash
            const fadeIn = localT > 0.35 ? Math.min(1, (localT - 0.35) / 0.65) : 0;
            return {
              text: p.wordB || '',
              opacity: fadeIn,
              blur: (1 - fadeIn) * 4,
              translateY: (1 - fadeIn) * -10,
              isTransitioning: fadeIn < 0.95,
              color: fadeIn < 0.7 ? `rgba(60, 150, 80, ${0.7 * (1 - fadeIn)})` : undefined,
              background: `rgba(140, 210, 160, ${0.3 * (1 - fadeIn)})`,
              scale: 0.85 + fadeIn * 0.15,
            };
          }).filter(w => w.opacity > 0.01 || w.text.length > 0);

          setMorphWords(rw.id, morphed);

          if (globalT < 1) {
            requestAnimationFrame(animate);
          } else {
            const finalWords: MorphWord[] = newWords.map(w => ({
              text: w, opacity: 1, blur: 0, translateY: 0, isTransitioning: false,
            }));
            setMorphWords(rw.id, finalWords);
          }
        };
        requestAnimationFrame(animate);
      }

      // After animation, show diff review panel for accept/reject
      setTimeout(() => {
        clearAllMorphWords();
        deactivateRewritePreview(true); // commit: keep target tones

        // Capture the new tones after deactivation
        const wcState = useWatercolorStore.getState();
        const tonesAfter: Record<string, import('./watercolor/lib/toneToColor').ToneValues> = {};
        for (const rw of result.rewrites) {
          if (wcState.blockTones[rw.id]) {
            tonesAfter[rw.id] = { ...wcState.blockTones[rw.id] };
          }
        }

        // Show diff review panel instead of auto-committing
        const changesForReview = result.rewrites.map(rw => ({
          blockId: rw.id,
          originalText: rw.originalText,
          newText: rw.rewrittenText,
          brushColor: reviewBrushColor,
          toneBefore: tonesBefore[rw.id],
          toneAfter: tonesAfter[rw.id],
          effectBefore: effectsBefore[rw.id],
        }));
        useDiffReviewStore.getState().startReview(changesForReview);
        // Force canvas sync after showing diff review
        requestAnimationFrame(() => {
          window.dispatchEvent(new CustomEvent('force-canvas-sync'));
        });
      }, ANIM_DURATION + 150);

    } catch (err) {
      console.error('Tone rewrite failed:', err);
      clearRewritingBlockIds();
    } finally {
      setRewritingStatus(false);
    }
  }, [blocks, setRewritingStatus, setMorphWords, clearAllMorphWords, deactivateRewritePreview, setRewritingBlockIds, clearRewritingBlockIds]);

  // ── Unified rewrite: blink during LLM → morph animation → commit ──
  // Handles all three modes:
  //   1. Brush text-range: blinks selected range, morphs changed words
  //   2. Block-level (:: palette): blinks entire block, morphs changed words
  //   3. Sponge multi-block: blinks selected blocks, morphs changed words
  const isRewritingRef = useRef(false);
  const handleBrushRewrite = useCallback(async (
    paintedIds: string[],
    textRanges?: { blockId: string; startOffset: number; endOffset: number }[],
    overrideTargetTone?: ToneValues,
    perspectiveShift?: { from: import('../constants/narrativeBrushes').NarrativePerspective; to: import('../constants/narrativeBrushes').NarrativePerspective },
  ) => {
    if (isRewritingRef.current) return;
    isRewritingRef.current = true;

    const isTextRange = !!(textRanges && textRanges.length > 0);

    // Phase 1: Blink — text-range blinks only the dragged range via SegmentedText,
    //          block-level blinks entire block via rewritingBlockIds
    if (isTextRange) {
      useWatercolorStore.getState().setRewritingRanges(
        textRanges.map(r => ({ blockId: r.blockId, start: r.startOffset, end: r.endOffset }))
      );
      // Don't set rewritingBlockIds — SegmentedText handles partial range highlight
    } else {
      setRewritingBlockIds([...paintedIds]);
    }

    try {
      const allBlocks = blocks;
      const selectedBlocks = paintedIds
        .map(id => allBlocks.find(b => b.id === id))
        .filter((b): b is NonNullable<typeof b> => !!b);
      if (selectedBlocks.length === 0) return;

      const firstIdx = allBlocks.findIndex(b => b.id === paintedIds[0]);
      const lastIdx = allBlocks.findIndex(b => b.id === paintedIds[paintedIds.length - 1]);
      const ctxBefore = allBlocks.slice(Math.max(0, firstIdx - 2), firstIdx).map(b => b.text);
      const ctxAfter = allBlocks.slice(lastIdx + 1, lastIdx + 3).map(b => b.text);

      const clLayers2 = useConsistencyLayerStore.getState().layers;
      const paintPrompts = selectedBlocks.map(b =>
        composePromptForBlock(clLayers2, b.speakerId || 'narrator', b.text)
      );
      const composedPrompt2 = mergeComposedPrompts(paintPrompts);

      const blocksForRewrite = isTextRange
        ? selectedBlocks.map(b => {
            const ranges = textRanges.filter(r => r.blockId === b.id);
            if (ranges.length > 0) {
              const minStart = Math.min(...ranges.map(r => r.startOffset));
              const maxEnd = Math.max(...ranges.map(r => r.endOffset));
              return { id: b.id, text: b.text.slice(minStart, maxEnd), speakerId: b.speakerId || 'narrator' };
            }
            return { id: b.id, text: b.text, speakerId: b.speakerId || 'narrator' };
          })
        : selectedBlocks.map(b => ({ id: b.id, text: b.text, speakerId: b.speakerId || 'narrator' }));

      // ── API call (blink/shimmer runs during this await) ──
      const result = await rewriteWithTone({
        blocks: blocksForRewrite,
        targetTone: overrideTargetTone || useWatercolorStore.getState().brushTone,
        contextBefore: ctxBefore,
        contextAfter: ctxAfter,
        composedPrompt: composedPrompt2,
        isTextRange,
        perspectiveShift,
      });

      // ── API returned — stop blink, go straight to diff review ──
      if (isTextRange) useWatercolorStore.getState().clearRewritingRanges();
      clearRewritingBlockIds();

      // Compute final texts
      const blockFinalTexts = new Map<string, { oldText: string; newText: string }>();
      for (const rw of result.rewrites) {
        const origBlock = allBlocks.find(b => b.id === rw.id);
        if (!origBlock) continue;
        if (isTextRange) {
          const ranges = textRanges.filter(r => r.blockId === rw.id);
          if (ranges.length > 0) {
            const minStart = Math.min(...ranges.map(r => r.startOffset));
            const maxEnd = Math.max(...ranges.map(r => r.endOffset));
            blockFinalTexts.set(rw.id, {
              oldText: origBlock.text,
              newText: origBlock.text.slice(0, minStart) + rw.rewrittenText + origBlock.text.slice(maxEnd),
            });
          }
        } else {
          blockFinalTexts.set(rw.id, { oldText: origBlock.text, newText: rw.rewrittenText });
        }
      }

      // Apply brush tone/effect immediately
      const wcState = useWatercolorStore.getState();
      const targetTone = overrideTargetTone || wcState.brushTone;
      const reviewBrushColor = toneToColor('narrator', '#888', targetTone, wcState.waterAmount);

      const tonesBefore: Record<string, import('./watercolor/lib/toneToColor').ToneValues> = {};
      const tonesAfter: Record<string, import('./watercolor/lib/toneToColor').ToneValues> = {};
      const effectsBefore: Record<string, import('../renderers/watercolorRenderer').WatercolorEffect> = {};
      for (const id of paintedIds) {
        if (wcState.blockTones[id]) tonesBefore[id] = { ...wcState.blockTones[id] };
        if (wcState.blockEffects[id]) effectsBefore[id] = { ...wcState.blockEffects[id] };
      }

      useWatercolorStore.setState(state => {
        for (const id of paintedIds) {
          const oldTone = state.blockTones[id];
          state.blockTones[id] = oldTone ? lerpTone(oldTone, targetTone, wcState.brushOpacity) : { ...targetTone };
          tonesAfter[id] = { ...state.blockTones[id] }; // Capture new tone for pending changes
          const block = allBlocks.find(b => b.id === id);
          const isDialogue = block?.type === 'dialogue';
          state.blockEffects[id] = {
            blockId: id, brushStyle: wcState.brushStyle, emotionType: wcState.brushEmotion,
            tone: state.blockTones[id], color: '',
            // Dialogue: no perspective (always flat_wash), Narration: apply perspective
            ...(!isDialogue ? { narrativePerspective: perspectiveShift?.to || wcState.activeBrushType } : {}),
            waterAmount: wcState.waterAmount,
          };
        }
      });

      // Show diff review directly (InlineDiff already handles layout stability)
      const changesForReview = Array.from(blockFinalTexts.entries()).map(
        ([id, { oldText, newText }]) => ({
          blockId: id, originalText: oldText, newText,
          brushColor: reviewBrushColor,
          toneBefore: tonesBefore[id],
          toneAfter: tonesAfter[id],
          effectBefore: effectsBefore[id],
        })
      );
      useDiffReviewStore.getState().startReview(changesForReview);
      // Force canvas sync after showing diff review
      requestAnimationFrame(() => {
        window.dispatchEvent(new CustomEvent('force-canvas-sync'));
      });
    } catch (err) {
      console.error('Brush rewrite failed:', err);
      clearRewritingBlockIds();
      useWatercolorStore.getState().clearRewritingRanges();
    } finally {
      isRewritingRef.current = false;
    }
  }, [blocks, setRewritingBlockIds, clearRewritingBlockIds]);

  // ── Sponge: Shift release → compute avg tone → LLM rewrite + color blend ──
  useEffect(() => {
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key !== 'Shift') return;
      const store = useWatercolorStore.getState();
      if (store.activeTool !== 'sponge') return;
      const ids = store.selectedBlockIds;
      if (ids.length < 2) return;
      // Order by document position
      const blockIndexMap = new Map<string, number>(blocks.map((b, i) => [b.id, i]));
      const ordered = [...ids].sort((a, b) =>
        (blockIndexMap.get(a) ?? 0) - (blockIndexMap.get(b) ?? 0)
      );

      // Compute average tone of selected blocks (non-masked)
      const { blockTones, maskedBlockIds } = store;
      const maskedSet = new Set(maskedBlockIds);
      let sumD = 0, sumW = 0, sumH = 0, sumP = 0, sumF = 0;
      let sumCe = 0, sumCo = 0, sumI = 0, count = 0;
      for (const id of ordered) {
        if (maskedSet.has(id)) continue;
        const t = blockTones[id];
        if (!t) continue;
        sumD += t.directness; sumW += t.warmth; sumH += t.humor;
        sumP += t.politeness; sumF += t.formality;
        sumCe += t.certainty; sumCo += t.complexity; sumI += t.intensity;
        count++;
      }
      if (count === 0) return;
      const avgTone = {
        directness: sumD / count, warmth: sumW / count, humor: sumH / count,
        politeness: sumP / count, formality: sumF / count,
        certainty: sumCe / count, complexity: sumCo / count, intensity: sumI / count,
      };

      // Blend watercolor colors immediately
      applySpongeToSelected(ordered);
      // LLM rewrite toward average tone (blink → rewrite → morph → commit)
      handleBrushRewrite(ordered, undefined, avgTone);
    };
    window.addEventListener('keyup', handleKeyUp);
    return () => window.removeEventListener('keyup', handleKeyUp);
  }, [blocks, applySpongeToSelected, handleBrushRewrite]);

  // Callback for BlockPalette tone apply → triggers rewrite
  const handlePaletteApplyTone = useCallback((blockId: string, _tone: any) => {
    handleBrushRewrite([blockId]);
  }, [handleBrushRewrite]);

// ── Paint trail mouse handlers ──
  // Brush/Sponge: real-time painting during drag
  // Spoid: pick tone from block on mousedown

  const handleScrollMouseDown = useCallback((e: React.MouseEvent) => {
    // Cursor tool — let contentEditable handle everything (default text selection)
    if (activeTool === 'cursor') return;
    if (activeTool !== 'brush' && activeTool !== 'spoid' && activeTool !== 'sponge' && activeTool !== 'stencil') return;

    // Rewrite mode: left-click on selected block triggers LLM rewrite
    if (activeTool === 'brush' && rewritePreview?.active) {
      const blockEl = (e.target as HTMLElement)?.closest('[data-block-id]') as HTMLElement;
      if (blockEl?.dataset.blockId) {
        const clickedId = blockEl.dataset.blockId;
        if (useWatercolorStore.getState().selectedBlockIds.includes(clickedId)) {
          e.preventDefault();
          e.stopPropagation();
          handleRewriteClick(clickedId);
          return;
        }
      }
    }

    dragStartRef.current = { x: e.clientX, y: e.clientY };
    isDraggingRef.current = false;
    lastPaintedBlockRef.current = null;
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    const rect = scrollEl.getBoundingClientRect();

    // Spoid: pick tone from block + select it for preview
    if (activeTool === 'spoid') {
      const blockEl = (e.target as HTMLElement)?.closest('[data-block-id]') as HTMLElement;
      if (blockEl?.dataset.blockId) {
        const blockId = blockEl.dataset.blockId;
        // Pick tone from block (sets brushTone + syncs to main store)
        useWatercolorStore.getState().pickToneFromBlock(blockId);
        // Select the block so it appears in right panel preview
        useWatercolorStore.getState().selectBlocks([blockId]);
        // Show extraction animation
        const sourceRect = blockEl.getBoundingClientRect();
        const brushColor = toneToColor('narrator', '#888', useWatercolorStore.getState().brushTone);
        setSpoidAnimation({
          sourceRect: {
            x: sourceRect.left - rect.left,
            y: sourceRect.top - rect.top,
            width: sourceRect.width,
            height: sourceRect.height,
          },
          targetPos: { x: e.clientX - rect.left, y: e.clientY - rect.top },
          color: brushColor,
          startTime: Date.now(),
        });
        setTimeout(() => { setSpoidAnimation(null); setActiveTool('brush'); }, 500);
      } else {
        // Fallback: pick from canvas pixel
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const dpr = window.devicePixelRatio || 1;
            const cx = (e.clientX - rect.left) * dpr;
            const cy = (e.clientY - rect.top) * dpr;
            const pixel = ctx.getImageData(Math.round(cx), Math.round(cy), 1, 1).data;
            if (pixel[3] > 10) {
              pickToneFromCanvas(pixel[0], pixel[1], pixel[2]);
            }
          }
        }
        setActiveTool('brush');
      }
      return;
    }

    // Sponge: Shift+click to add blocks to selection; plain click selects one block
    if (activeTool === 'sponge') {
      e.preventDefault();
      if (!e.shiftKey) {
        clearSelection();
      }
      const blockEl = (e.target as HTMLElement)?.closest('[data-block-id]') as HTMLElement;
      if (blockEl?.dataset.blockId) {
        spongeBlock(blockEl.dataset.blockId);
      }
      return;
    }

    // Brush: allow native text selection (like cursor), apply brush on mouseUp
    if (activeTool === 'brush') {
      // Don't preventDefault — let native text selection work
      clearSelection();
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      isDraggingRef.current = false;
      lastPaintedBlockRef.current = null;
      return;
    }

    // Stencil: allow native text selection (like brush), capture on mouseUp
    if (activeTool === 'stencil') {
      // Don't preventDefault — let native text selection work
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      isDraggingRef.current = false;
      return;
    }
  }, [activeTool, startPainting, addPaintPoint, spongeBlock, clearSelection, pickToneFromCanvas, setSpoidAnimation, setActiveTool, rewritePreview, handleRewriteClick]);

  const handleScrollMouseMove = useCallback((e: React.MouseEvent) => {
    // Brush / Stencil: track drag state — native ::selection provides the visual
    if ((activeTool === 'brush' || activeTool === 'stencil') && dragStartRef.current) {
      if (!isDraggingRef.current) {
        const dx = e.clientX - dragStartRef.current.x;
        const dy = e.clientY - dragStartRef.current.y;
        if (dx * dx + dy * dy > 16) {
          isDraggingRef.current = true;
        }
      }
      return;
    }

    // Other tools: paint trail tracking
    if (!useWatercolorStore.getState().isPainting) return;
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;
    const rect = scrollEl.getBoundingClientRect();
    addPaintPoint(e.clientX - rect.left, e.clientY - rect.top);

    // Detect drag (moved > 4px from start)
    if (dragStartRef.current && !isDraggingRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (dx * dx + dy * dy > 16) {
        isDraggingRef.current = true;
      }
    }
  }, [activeTool, addPaintPoint]);

  // Handle mouse up — cleanup
  const handleScrollMouseUp = useCallback((e: React.MouseEvent) => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const wasPainting = useWatercolorStore.getState().isPainting;
    const wasDrag = isDraggingRef.current;
    if (wasPainting) endPainting();
    dragStartRef.current = null;
    isDraggingRef.current = false;
    lastPaintedBlockRef.current = null;

    // Brush: capture text selection only — block-level apply is via :: (BlockPalette)
    if (activeTool === 'brush') {
      const selection = window.getSelection();
      const selectedText = selection?.toString().trim();

      // Only apply if user dragged to select text
      if (selectedText && selectedText.length > 0 && selection && selection.rangeCount > 0) {
        // Extract text ranges from native selection
        const ranges: { blockId: string; startOffset: number; endOffset: number }[] = [];
        const affectedBlockIds = new Set<string>();

        for (let i = 0; i < selection.rangeCount; i++) {
          const range = selection.getRangeAt(i);
          const blockEls = scrollEl.querySelectorAll('[data-block-id]');
          for (const blockEl of blockEls) {
            const textEl = blockEl.querySelector('[data-text-content]');
            if (!textEl) continue;
            if (!range.intersectsNode(textEl)) continue;

            const blockId = (blockEl as HTMLElement).dataset.blockId;
            if (!blockId) continue;

            const blockText = blocks.find(b => b.id === blockId)?.text ?? '';
            if (!blockText) continue;

            const treeWalker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
            let charOffset = 0;
            let startOffset = 0;
            let endOffset = blockText.length;
            let foundStart = false;
            let foundEnd = false;

            let node: Node | null;
            while ((node = treeWalker.nextNode())) {
              const nodeLen = (node.textContent || '').length;
              if (!foundStart && range.intersectsNode(node)) {
                if (node === range.startContainer) {
                  startOffset = charOffset + range.startOffset;
                } else {
                  startOffset = charOffset;
                }
                foundStart = true;
              }
              if (foundStart && !foundEnd) {
                if (node === range.endContainer) {
                  endOffset = charOffset + range.endOffset;
                  foundEnd = true;
                } else if (!range.intersectsNode(node)) {
                  endOffset = charOffset;
                  foundEnd = true;
                }
              }
              charOffset += nodeLen;
            }

            if (startOffset < endOffset) {
              ranges.push({ blockId, startOffset, endOffset });
              affectedBlockIds.add(blockId);
            }
          }
        }

        // Clear native selection
        selection.removeAllRanges();

        if (ranges.length > 0) {
          const store = useWatercolorStore.getState();
          store.setTextSelection({
            ranges: ranges.map(r => ({
              blockId: r.blockId,
              startOffset: r.startOffset,
              endOffset: r.endOffset,
            })),
            text: selectedText,
          });
          store.applyBrushToSelection();

          // Rewrite only the selected text ranges (not entire blocks)
          // Do NOT selectBlocks — that would trigger block-level visual effects
          const blockIds = [...affectedBlockIds];

          // Check if active brush perspective differs from block's current perspective
          const activePerspective = useWatercolorStore.getState().activeBrushType;
          const firstBlock = blocks.find(b => b.id === blockIds[0]);
          const oldPerspective = (firstBlock?.attributes?.extractedPerspective as import('../constants/narrativeBrushes').NarrativePerspective) || 'omniscient_author';

          if (firstBlock?.type === 'narration' && oldPerspective !== activePerspective) {
            handleBrushRewrite(blockIds, ranges, undefined, { from: oldPerspective, to: activePerspective });
          } else {
            handleBrushRewrite(blockIds, ranges);
          }
        }
      }
      // Click without drag — no block-level apply (use :: for that)
      return;
    }

    // Stencil: two-track popup system
    if (activeTool === 'stencil') {
      const selection = window.getSelection();
      const selectedText = selection?.toString().trim();
      if (selectedText && selectedText.length > 0) {
        // Compute anchor rect for popup positioning
        const range = selection?.getRangeAt(0);
        const rangeRect = range?.getBoundingClientRect();
        const scrollEl = scrollRef.current;
        let anchorRect = { x: 0, y: 0, w: 0, h: 0 };
        let anchorBlockId = '';
        if (rangeRect && scrollEl) {
          const containerRect = scrollEl.getBoundingClientRect();
          anchorRect = {
            x: rangeRect.left - containerRect.left + scrollEl.scrollLeft,
            y: rangeRect.top - containerRect.top + scrollEl.scrollTop,
            w: rangeRect.width,
            h: rangeRect.height,
          };
          // Find the block this selection is in
          let node: Node | null = range?.startContainer ?? null;
          while (node && node !== scrollEl) {
            if (node instanceof HTMLElement && node.dataset.blockId) {
              anchorBlockId = node.dataset.blockId;
              break;
            }
            node = node.parentNode;
          }
        }

        // Check if term exists in ConsistencyLayer (Fast Track)
        const clLayers = useConsistencyLayerStore.getState().layers;
        let matchedTerm: { termId: string; layerId: string; primaryTerm: string; variants: string[]; color: string } | null = null;
        const selLower = selectedText.toLowerCase();

        for (const layer of clLayers) {
          if (!layer.enabled) continue;
          for (const term of layer.stencilTerms) {
            const allForms = [term.primaryTerm.toLowerCase(), ...term.variants.map(v => v.text.toLowerCase())];
            if (allForms.includes(selLower)) {
              matchedTerm = {
                termId: term.id,
                layerId: layer.id,
                primaryTerm: term.primaryTerm,
                variants: term.variants.map(v => v.text),
                color: term.shapeColor,
              };
              break;
            }
          }
          if (matchedTerm) break;
        }

        const characters = useStore.getState().novel?.characters ?? [];
        const charList = characters.map(c => ({ id: c.id, name: c.name }));

        function hashStr(s: string) { let h = 0; for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0; return Math.abs(h); }

        if (matchedTerm) {
          // ── Fast Track: existing term ──
          const cached = getCachedAnalysis(matchedTerm.primaryTerm);
          const termShape = STENCIL_SHAPES[hashStr(matchedTerm.primaryTerm) % STENCIL_SHAPES.length];

          openStencilPopup({
            active: true,
            track: 'fast',
            existingTermId: matchedTerm.termId,
            existingLayerId: matchedTerm.layerId,
            primaryTerm: matchedTerm.primaryTerm,
            variants: matchedTerm.variants,
            termColor: matchedTerm.color,
            termShape,
            anchorRect,
            anchorBlockId,
            summaryData: cached ?? null,
            summaryLoading: !cached,
          });

          // If no cache, compute on-the-fly
          if (!cached) {
            const analysis = computeLocalAnalysis(matchedTerm.primaryTerm, matchedTerm.variants, blocks, charList);
            setStencilSummaryData(analysis);
            // LLM comment async
            const sampleBlocks = analysis.occurrences.slice(0, 8).map(o => blocks.find(b => b.id === o.blockId)?.text || '').filter(Boolean);
            generateStencilComment(matchedTerm.primaryTerm, analysis.variantCounts, analysis.speakerBreakdown, sampleBlocks)
              .then(comment => {
                const popup = useWatercolorStore.getState().stencilPopup;
                if (popup?.active && popup.primaryTerm === matchedTerm!.primaryTerm) {
                  setStencilSummaryData({ ...analysis, llmComment: comment });
                }
              })
              .catch(() => {});
          }
        } else {
          // ── Discovery Track: new term ──
          addStencilGroupSimple(selectedText);
          const termShape = STENCIL_SHAPES[hashStr(selectedText) % STENCIL_SHAPES.length];
          const termColor = '#b45309'; // amber default for new terms

          // Immediate local analysis (no variants yet)
          const localAnalysis = computeLocalAnalysis(selectedText, [], blocks, charList);

          openStencilPopup({
            active: true,
            track: 'discovery',
            primaryTerm: selectedText,
            variants: [],
            termColor,
            termShape,
            anchorRect,
            anchorBlockId,
            summaryData: localAnalysis,
            summaryLoading: true,
          });

          // Kick off LLM variant search
          const allText = blocks.map(b => b.text).join('\n');
          setStencilSearching(true);

          findSimilarTerms(selectedText, allText)
            .then(results => {
              const latestGroups = useWatercolorStore.getState().stencilGroups;
              const newGroup = latestGroups[latestGroups.length - 1];
              const newVariants: string[] = [];
              for (const r of results) {
                if (newGroup) addTermToGroup(newGroup.id, r.term);
                newVariants.push(r.term);
              }

              // Recompute analysis with discovered variants
              const updatedAnalysis = computeLocalAnalysis(selectedText, newVariants, blocks, charList);
              const popup = useWatercolorStore.getState().stencilPopup;
              if (popup?.active && popup.primaryTerm === selectedText) {
                // Update variants in popup
                useWatercolorStore.setState(s => {
                  if (s.stencilPopup) s.stencilPopup.variants = newVariants;
                });
                setStencilSummaryData(updatedAnalysis);
              }

              // LLM comment
              const sampleBlocks = updatedAnalysis.occurrences.slice(0, 8).map(o => blocks.find(b => b.id === o.blockId)?.text || '').filter(Boolean);
              return generateStencilComment(selectedText, updatedAnalysis.variantCounts, updatedAnalysis.speakerBreakdown, sampleBlocks)
                .then(comment => {
                  const p = useWatercolorStore.getState().stencilPopup;
                  if (p?.active && p.primaryTerm === selectedText) {
                    setStencilSummaryData({ ...updatedAnalysis, llmComment: comment });
                  }
                });
            })
            .catch(err => console.warn('Stencil LLM search failed:', err))
            .finally(() => {
              setStencilSearching(false);
              setStencilSummaryLoading(false);
            });
        }

        selection?.removeAllRanges();
      }
      return;
    }

    // Click (no drag) → let contentEditable handle focus
    if (!wasDrag) {
      clearPaintTrail();
      return;
    }

    // Sponge: selection done via click — just clean up trail
    if (activeTool === 'sponge') {
      clearPaintTrail();
      return;
    }
  }, [activeTool, blocks, endPainting, setTextSelection, clearPaintTrail, addStencilGroupSimple, addTermToGroup, setStencilSearching, handleBrushRewrite, openStencilPopup, setStencilSummaryData, setStencilSummaryLoading]);

  // ── Right-click: activate rewrite preview in right panel ──
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (activeTool !== 'brush') return;
    const store = useWatercolorStore.getState();
    if (store.selectedBlockIds.length === 0) return;
    e.preventDefault();
    activateRewritePreview();
  }, [activeTool, activateRewritePreview]);

  // ══════════════════════════════
  // Render: Loading screen
  // ══════════════════════════════

  if (isUploading) {
    const ep = extractionProgress;
    const statusText = ep.status === 'chunking' ? 'Preparing the canvas...'
      : ep.status === 'extracting' ? 'Painting the story...'
      : ep.status === 'merging' ? 'Blending the colors...'
      : 'Mixing watercolors...';
    const prog = ep.status === 'extracting' && ep.totalChunks > 0
      ? ep.completedChunks / Math.max(1, ep.totalChunks)
      : ep.status === 'merging' ? 0.9
      : ep.status === 'chunking' ? 0.1
      : 0;
    return (
      <WatercolorLoader
        status={statusText}
        progress={prog}
        detail={ep.status === 'extracting' && ep.totalChunks > 0
          ? `Chunk ${ep.completedChunks}/${ep.totalChunks}`
          : undefined}
        error={ep.error || undefined}
      />
    );
  }

  // ══════════════════════════════
  // Render: Upload screen
  // ══════════════════════════════



  if (novel.scenes.length === 0) {
    return (
      <div className="flex flex-col h-full overflow-y-auto paper-texture">
        {/* Back-to-home header for experiment task mode */}
        {isExperimentTask && (
          <div
            className="shrink-0 flex items-center px-5 gap-6"
            style={{
              height: 44,
              borderBottom: '1px solid rgba(139,115,85,0.12)',
              background: 'rgba(255,255,255,0.8)',
              backdropFilter: 'blur(8px)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                onClick={handleBack}
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  width: 28, height: 28, borderRadius: 6,
                  border: 'none', background: 'transparent',
                  cursor: 'pointer', color: '#78716c',
                  transition: 'background 0.15s',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.06)'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                title="Back to task selection"
              >
                <ChevronLeft size={18} />
              </button>
              <span style={{ fontSize: 14, fontWeight: 600, color: '#292524' }}>
                {isFreeExploration ? 'New manuscript' : 'Upload'}
              </span>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <HeaderActions />
            </div>
          </div>
        )}

        <div style={{ maxWidth: 520, width: '100%', margin: '0 auto', padding: '48px 24px 32px' }}>
          {/* Sample works section — hidden in free exploration mode */}
          {!isFreeExploration && (
            <>
              <h2 className="font-pencil text-stone-800" style={{ fontSize: 26, marginBottom: 6 }}>Sample Works</h2>
              <p className="text-stone-500" style={{ fontSize: 13, marginBottom: 20 }}>Select a work and AI will automatically analyze it.</p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 32 }}>
                {SAMPLE_WORKS.map((work) => (
                  <div
                    key={work.id}
                    onClick={() => { loadSampleWithExtraction(work.id); }}
                    style={{
                      padding: '14px 18px',
                      borderRadius: 10,
                      border: '1px solid rgba(139,115,85,0.12)',
                      background: 'rgba(255,255,255,0.7)',
                      cursor: 'pointer',
                      transition: 'all 0.15s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'rgba(245,158,11,0.06)'; e.currentTarget.style.borderColor = 'rgba(245,158,11,0.3)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255,255,255,0.7)'; e.currentTarget.style.borderColor = 'rgba(139,115,85,0.12)'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 4 }}>
                      <span style={{ fontSize: 15, fontWeight: 600, color: '#292524' }}>{work.title}</span>
                      <span style={{ fontSize: 11, color: '#a8a29e' }}>{work.author}</span>
                    </div>
                    <p style={{ fontSize: 12, color: '#78716c', lineHeight: 1.5, margin: 0 }}>{work.description}</p>
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.12)' }} />
                <span style={{ fontSize: 11, color: '#a8a29e' }}>or upload your own</span>
                <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.12)' }} />
              </div>
            </>
          )}

          {/* Free exploration title */}
          {isFreeExploration && (
            <>
              <h2 className="font-pencil text-stone-800" style={{ fontSize: 26, marginBottom: 6 }}>New manuscript</h2>
              <p className="text-stone-500" style={{ fontSize: 13, marginBottom: 20 }}>Paste or upload your text. ToneCanvas detects who is speaking, adds character icons, and paints each line's tone.</p>
            </>
          )}

          {/* Upload area */}
          <label style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            padding: '24px 16px', borderRadius: 10,
            border: '2px dashed rgba(168,162,158,0.4)',
            cursor: 'pointer', textAlign: 'center',
            transition: 'all 0.15s', marginBottom: 12,
          }}>
            <input type="file" ref={fileInputRef} accept=".txt,.md,.text" onChange={handleFileUpload} className="hidden" />
            <Upload size={24} style={{ color: '#a8a29e', marginBottom: 6 }} />
            <p style={{ fontSize: 13, color: '#78716c', margin: 0 }}>Drag and drop .txt or .md file, or click to browse</p>
          </label>

          <textarea
            value={uploadText}
            onChange={e => setUploadText(e.target.value)}
            placeholder="Or paste text directly here..."
            style={{
              width: '100%', height: 120, padding: 12, borderRadius: 8,
              border: '1px solid rgba(168,162,158,0.3)',
              fontSize: 13, color: '#44403c', resize: 'none',
              outline: 'none', background: 'rgba(255,255,255,0.5)',
              marginBottom: 12,
            }}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11, color: '#a8a29e' }}>Language:</span>
              {['English', 'Korean', 'Auto'].map(l => (
                <button key={l} onClick={() => setUploadLanguage(l)}
                  style={{
                    padding: '3px 10px', fontSize: 11, borderRadius: 12,
                    border: uploadLanguage === l ? '1px solid rgba(245,158,11,0.4)' : '1px solid transparent',
                    background: uploadLanguage === l ? 'rgba(245,158,11,0.1)' : 'rgba(168,162,158,0.1)',
                    color: uploadLanguage === l ? '#b45309' : '#78716c',
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}>{l}</button>
              ))}
            </div>
            <div style={{ flex: 1 }} />
            {uploadText.trim() && (
              <button
                onClick={handleTextAnalyze}
                disabled={isUploading}
                style={{
                  padding: '6px 20px', fontSize: 13, fontWeight: 500,
                  background: '#b45309', color: '#fff', border: 'none',
                  borderRadius: 8, cursor: isUploading ? 'not-allowed' : 'pointer',
                  opacity: isUploading ? 0.4 : 1, transition: 'all 0.15s',
                }}
              >
                Analyze
              </button>
            )}
          </div>
          {!hasOpenAIKey() && (
            <div
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                marginTop: 14, padding: '8px 12px', borderRadius: 8,
                background: 'rgba(245,158,11,0.08)', color: '#b45309', fontSize: 12,
              }}
            >
              <span style={{ flex: 1 }}>
                Analyzing a manuscript (speakers, icons, tone) needs an OpenAI API key.
              </span>
              <button
                type="button"
                onClick={() => useUiStore.getState().openSettings()}
                style={{
                  border: '1px solid rgba(180,83,9,0.3)', background: '#fff', color: '#b45309',
                  borderRadius: 6, padding: '3px 10px', fontSize: 12, fontWeight: 600, cursor: 'pointer',
                }}
              >
                Add key
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ══════════════════════════════
  // Render: Zoom Level 1 (Structure Overview)
  // ══════════════════════════════

  if (view.zoomLevel === 1) {
    return (
      <div className="flex flex-col h-full overflow-hidden paper-texture">
        <div className="h-14 border-b border-stone-200/50 flex items-center px-6 justify-between bg-stone-50/30 backdrop-blur sticky top-0 z-10 shrink-0">
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={handleBack}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 28, height: 28, borderRadius: 6,
                border: 'none', background: 'transparent',
                cursor: 'pointer', color: '#78716c',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.06)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              title="Back to work selection"
            >
              <ChevronLeft size={18} />
            </button>
            <h1 className="font-semibold text-stone-800">Structure Overview</h1>
          </div>
          <button onClick={() => setZoomLevel(2)} className="p-1 hover:bg-stone-100 rounded text-stone-500"><ZoomIn size={18} /></button>
        </div>
        <div className="flex-1 overflow-y-auto p-8 space-y-6 watercolor-scrollbar">
          {novel.arcs.length === 0 && <div className="text-center text-stone-400">No narrative structure analyzed yet.</div>}
          {novel.arcs.map((arc) => (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              key={arc.id}
              className="bg-white/60 p-6 rounded-xl border border-stone-200/50 shadow-sm hover:shadow-md transition-shadow cursor-pointer backdrop-blur"
              onClick={() => { setActiveScene(arc.startSceneIndex); setZoomLevel(2); }}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-1 rounded-full">Story Arc</span>
                <span className="text-xs text-stone-400">Scenes {arc.startSceneIndex + 1} - {arc.endSceneIndex + 1}</span>
              </div>
              <h2 className="text-xl font-pencil text-stone-800 mb-2" style={{ fontSize: 24 }}>{arc.title}</h2>
              <p className="text-stone-600 text-sm leading-relaxed mb-4">{arc.summary}</p>
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Layers size={14} />
                <span>Emotional Arc: {arc.emotionalArc}</span>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    );
  }

  // ══════════════════════════════
  // Render: Main Editor (Zoom Level 2+)
  // ══════════════════════════════

  const mainPanel = (
    <div
      ref={panelRef}
      data-tour="canvas"
      className="flex flex-col h-full overflow-hidden paper-texture"
      style={{
        position: 'relative',
        background: '#ffffff',
        borderRadius: '12px',
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08)',
        flex: showToolbarOutside ? 1 : undefined,
      }}
    >
      {isEmptyDraft && (
        <div
          aria-hidden
          style={{
            position: 'absolute',
            top: 92,
            left: 0,
            right: 0,
            textAlign: 'center',
            pointerEvents: 'none',
            color: '#a8a29e',
            fontSize: 14,
            lineHeight: 1.7,
            zIndex: 1,
          }}
        >
          Start typing, or paste your manuscript here.
          <br />
          <span style={{ fontSize: 12 }}>Use Import for a .txt or .md file, then Analyze to detect speakers and tone.</span>
        </div>
      )}
      {!hideMainHeader && (
        <div
          className="h-12 flex items-center px-5 justify-between shrink-0"
          style={{
            borderBottom: '1px solid rgba(139, 115, 85, 0.12)',
            background: 'rgba(255, 255, 255, 0.8)',
            backdropFilter: 'blur(8px)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={handleBack}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                width: 28, height: 28, borderRadius: 6,
                border: 'none', background: 'transparent',
                cursor: 'pointer', color: '#78716c',
                transition: 'background 0.15s',
              }}
              onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.06)'; }}
              onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
              title="Back to work selection"
            >
              <ChevronLeft size={18} />
            </button>
            <h1 className="text-stone-800 truncate" style={{ fontSize: 15, fontWeight: 600, fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
              {novel.title} / {novel.scenes[activeSceneIndex]?.title ?? ''}
            </h1>
          </div>

          {/* Export watercolor overlays as ZIP */}
          <button
            onClick={handleExportPNGs}
            disabled={!!exportProgress}
            title="Export watercolor overlays as ZIP"
            style={{
              display: 'flex', alignItems: 'center', gap: 5,
              height: 28, padding: '0 10px', borderRadius: 6,
              border: '1px solid rgba(139,115,85,0.2)',
              background: exportProgress ? 'rgba(139,115,85,0.08)' : 'transparent',
              cursor: exportProgress ? 'default' : 'pointer',
              color: exportProgress ? '#a07850' : '#78716c',
              fontSize: 12, fontWeight: 500,
              transition: 'all 0.15s',
            }}
            onMouseEnter={e => { if (!exportProgress) e.currentTarget.style.background = 'rgba(139,115,85,0.08)'; }}
            onMouseLeave={e => { if (!exportProgress) e.currentTarget.style.background = 'transparent'; }}
          >
            <Download size={13} />
            <span>{exportProgress ? `${exportProgress.done} / ${exportProgress.total}` : 'Export PNG'}</span>
          </button>

        </div>
      )}

      {/* removed CharacterFilterBar — layer controls now float inside scroll area */}

      {/* Scrollable content with canvas overlay */}
      <div ref={contentRef} style={{ flex: 1, position: 'relative', overflow: 'hidden' }}>
        {/* Scroll container */}
        <div
          ref={scrollRef}
          className={`watercolor-scrollbar${activeTool === 'brush' ? ' brush-mode-active' : ''}`}
          onMouseDown={handleScrollMouseDown}
          onMouseMove={handleScrollMouseMove}
          onMouseUp={handleScrollMouseUp}
          onContextMenu={handleContextMenu}
          style={{
            position: 'absolute',
            inset: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            background: '#ffffff',
            paddingRight: 8,
          }}
        >
          {/* Text content (Layer 1) — Unified flowing text */}
          <div
            ref={unifiedTextRef}
            className="pencil-text unified-text-editor"
            contentEditable
            suppressContentEditableWarning
            spellCheck={false}
            onInput={handleUnifiedInput}
            onPaste={handleUnifiedPaste}
            onKeyDown={handleKeyDown}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            onClick={handleEditorClick}
            onBlur={handleEditorBlur}
            style={{
              padding: '32px clamp(24px, 4vw, 48px)',
              marginLeft: 'auto',
              marginRight: 'auto',
              width: '100%',
              maxWidth: 'clamp(460px, calc(100% - 220px), 760px)',
              fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
              fontSize: 16,
              lineHeight: 1.85,
              color: '#2a2a2a',
              position: 'relative',
              outline: 'none',
              whiteSpace: 'pre-wrap',
            }}
          >
            {novel.scenes.map((sc, scIdx) => (
              <React.Fragment key={sc.id}>
                {/* Chapter divider between scenes */}
                {scIdx > 0 && (
                  <div
                    contentEditable={false}
                    style={{
                      margin: '28px 0 20px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      pointerEvents: 'none',
                      userSelect: 'none',
                    }}
                  >
                    <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.2)' }} />
                    <span style={{ fontSize: 9, color: '#a8a29e', fontWeight: 500, letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>
                      {sc.title}
                    </span>
                    <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.2)' }} />
                  </div>
                )}
                {/* Scene wrapper for IntersectionObserver chapter tracking */}
                <div data-scene-index={scIdx}>
                  {sc.blocks
                    .filter(block => block.text !== '') // Skip empty blocks (defensive)
                    .map((block) => {
                      const speaker = block.speakerId || 'narrator';
                      const charObj = charMap.get(speaker);
                      return (
                        <BlockRow
                          key={block.id}
                          block={block}
                          baseTone={blockTones[block.id] || DEFAULT_TONE}
                          charColor={charObj?.color || '#888'}
                          charEmoji={block.type === 'dialogue' && !block.speakerId ? '💬' : getCharacterEmoji(speaker, characters)}
                          isVisible={visibleCharIds.has(speaker)}
                          isNarration={block.type === 'narration'}
                          isSpongeSelected={activeTool === 'sponge' && selectedBlockIds.includes(block.id)}
                          isRewritingBlock={rewritingBlockIds.includes(block.id)}
                          isStencilHighlighted={false}
                          stencilColor={stencilPopup?.termColor || '#b45309'}
                          morphWords={morphWords[block.id]}
                          handleGutterClick={handleGutterClick}
                          pendingChange={diffPendingChanges[block.id]}
                          onAcceptChange={acceptDiffBlock}
                          onRejectChange={rejectDiffBlock}
                          isEditing={editingBlockId === block.id}
                        />
                      );
                    })}
                </div>
              </React.Fragment>
            ))}
            <div className="h-32" />
          </div>

          {/* Stencil Popup (inside scroll container for natural scrolling) */}
          {stencilPopup?.active && <StencilPopup scrollRef={scrollRef} textRef={unifiedTextRef} />}

        </div>

        {/* Accept All / Reject All bar — shown when multiple pending changes exist */}
        {pendingCount > 1 && (
          <div style={{
            position: 'absolute',
            bottom: 12,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            display: 'flex',
            gap: 8,
            alignItems: 'center',
            padding: '6px 14px',
            borderRadius: 10,
            background: 'rgba(255,255,255,0.92)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(139,115,85,0.15)',
            boxShadow: '0 2px 12px rgba(0,0,0,0.08)',
            userSelect: 'none',
          }}>
            <span style={{ fontSize: 11, color: '#78716c', fontWeight: 500 }}>
              {pendingCount} change{pendingCount > 1 ? 's' : ''}
            </span>
            <button
              onClick={handleAcceptAll}
              onPointerDown={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              style={{
                padding: '4px 12px', borderRadius: 6, border: 'none',
                background: '#4a7c5c', color: '#fff', fontSize: 11, fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Accept All
            </button>
            <button
              onClick={handleRejectAll}
              onPointerDown={e => e.stopPropagation()}
              onMouseDown={e => e.stopPropagation()}
              style={{
                padding: '4px 12px', borderRadius: 6, border: 'none',
                background: '#9e6b5a', color: '#fff', fontSize: 11, fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reject All
            </button>
          </div>
        )}

        {/* Watercolor canvas overlay (Layer 2) */}
        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
            zIndex: 5,
            mixBlendMode: 'multiply',
            willChange: 'transform',
          }}
        />

        {/* Stencil SVG overlay (Layer 3) */}
        <StencilOverlay scrollRef={scrollRef} />

        {/* Vertical Toolbar — draggable (only render inside when not outside) */}
        {!showToolbarOutside && <VerticalToolbar onUndo={handleUnifiedUndo} onRedo={handleUnifiedRedo} />}

        {/* Sponge instruction / selection badge — top-right */}
        {activeTool === 'sponge' && (
          <div style={{
            position: 'absolute',
            top: 8,
            right: 12,
            zIndex: 20,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 4,
          }}>
            {selectedBlockIds.length === 0 ? (
              <div style={{
                padding: '5px 10px',
                borderRadius: 8,
                background: 'rgba(148,163,184,0.12)',
                border: '1px solid rgba(148,163,184,0.25)',
                backdropFilter: 'blur(8px)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}>
                <span style={{ fontSize: 11, color: '#64748b', fontWeight: 500 }}>
                  Hold Shift and click blocks to select
                </span>
              </div>
            ) : (
              <>
                <div style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  background: 'rgba(167,139,250,0.12)',
                  border: '1px solid rgba(167,139,250,0.3)',
                  backdropFilter: 'blur(8px)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}>
                  <span style={{
                    width: 18, height: 18, borderRadius: '50%',
                    background: 'rgba(167,139,250,0.25)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 11, fontWeight: 700, color: '#7c3aed',
                  }}>
                    {selectedBlockIds.length}
                  </span>
                  <span style={{ fontSize: 11, color: '#6d28d9', fontWeight: 500 }}>
                    block{selectedBlockIds.length > 1 ? 's' : ''} selected
                  </span>
                </div>
                <span style={{
                  fontSize: 10, color: '#64748b', fontStyle: 'italic',
                  background: 'rgba(255,255,255,0.8)',
                  padding: '2px 6px', borderRadius: 4,
                }}>
                  Release Shift to neutralize tone
                </span>
              </>
            )}
          </div>
        )}

        {/* BlockPalette popup */}
        {paletteBlockId && paletteAnchorEl && (
          <BlockPalette
            blockId={paletteBlockId}
            anchorEl={paletteAnchorEl}
            onClose={handlePaletteClose}
            onApplyTone={handlePaletteApplyTone}
          />
        )}

      </div>

      <style>{`
        @keyframes shimmer { 100% { transform: translateX(200%); } }
        .animate-shimmer { animation: shimmer 1.5s infinite; }
        .unified-text-editor ::selection { background: ${selectionColor}; }
      `}</style>
    </div>
  );

  // Return toolbar outside if requested (Photoshop-style layout)
  if (showToolbarOutside) {
    return (
      <>
        <VerticalToolbar onUndo={handleUnifiedUndo} onRedo={handleUnifiedRedo} isStatic={true} />
        {mainPanel}
      </>
    );
  }

  return mainPanel;
};
