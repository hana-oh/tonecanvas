/**
 * Panel C — Tone Palette & Watercolor Controls (v5)
 *
 * Tone slider palette with blend result blob,
 * character presets, and relationship graph.
 *
 * Layout:
 * ┌─ Tone Palette (header)                    ─┐
 * ├─ 7× ToneSliderRow (visible tone axes)      │
 * ├─ BlendResultBlob + ModifiedTextPreview      │
 * ├─ CharacterTones (presets per character)      │
 * ├─ Character Relations (RelationshipGraph)    │
 * └─ Active color footer                       │
 */

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../../store';
import { ToneSliderRow } from '../palette/ToneSliderRow';
import { BlendResultBlob } from '../palette/BlendResultBlob';
import { WaterBucket } from '../palette/WaterBucket';
import { ConsistencyLayerPanel } from '../consistency/ConsistencyLayerPanel';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { useConsistencyLayerStore, DEFAULT_PROMPT, type ConsistencyLayer, type PromptExample, type ToneChip } from '../../store/consistencyLayerStore';
import { precomputeAllTerms } from '../../lib/stencil-analysis-cache';
import { toneDistance, toneToHex, type ToneValues } from '../watercolor/lib/toneToColor';
import { TONE_AXES, type ToneAxisId } from '../../constants/pigments';
import { composePromptForBlock } from '../consistency/promptComposer';
import { rewritePreviewWithTone } from '../../lib/tone-rewrite-api';
import { API_KEY_CHANGE_EVENT, hasOpenAIKey, isMissingKeyError } from '../../lib/api-key';
import { useUiStore } from '../../store/uiStore';
import type { SuggestedToneChipRef, TonePreviewAxisId, TonePreviewConfig } from '../../types';
import { Plus, ChevronDown, ChevronRight, Palette, KeyRound } from 'lucide-react';

const EXACT_MATCH_THRESHOLD = 0.005;
const SAMPLE_LOCK_THRESHOLD = 0.04;
const UNNAMED_TONE_LABEL = 'Unnamed tone';
const VISIBLE_TONE_AXES = TONE_AXES;
const VISIBLE_TONE_AXIS_IDS = VISIBLE_TONE_AXES.map(axis => axis.id) as TonePreviewAxisId[];
const PAPER_TEXTURE_BACKGROUND = [
  'radial-gradient(circle at 18% 14%, rgba(255,255,255,0.88) 0%, rgba(255,255,255,0) 22%)',
  'radial-gradient(circle at 82% 18%, rgba(221, 211, 193, 0.08) 0%, rgba(221, 211, 193, 0) 30%)',
  'radial-gradient(circle at 18% 84%, rgba(234, 227, 216, 0.08) 0%, rgba(234, 227, 216, 0) 26%)',
  'radial-gradient(circle at 76% 78%, rgba(210, 201, 185, 0.08) 0%, rgba(210, 201, 185, 0) 24%)',
  'radial-gradient(circle at 52% 42%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0) 38%)',
  'radial-gradient(circle at 46% 64%, rgba(216, 206, 191, 0.08) 0%, rgba(216, 206, 191, 0) 36%)',
  'linear-gradient(180deg, rgba(253,251,247,0.99) 0%, rgba(248,245,239,0.99) 100%)',
].join(', ');

const PAPER_TAPE_STRIPS = [
  { key: 'top-left', top: 1, left: -12, width: 42, height: 13, rotate: -36 },
  { key: 'top-right', top: 1, right: -12, width: 42, height: 13, rotate: 36 },
  { key: 'bottom-left', bottom: 1, left: -12, width: 42, height: 13, rotate: 36 },
  { key: 'bottom-right', bottom: 1, right: -12, width: 42, height: 13, rotate: -36 },
] as const;

type TonePreviewStatus = 'idle' | 'smudging' | 'ready' | 'error';
type TonePreviewLevels = Record<TonePreviewAxisId, number>;

function quantizeTonePreviewLevel(value: number): number {
  return Math.max(1, Math.min(5, Math.round(value * 4) + 1));
}

function getTonePreviewLevels(tone: ToneValues | TonePreviewConfig['sourceTone']): TonePreviewLevels {
  return VISIBLE_TONE_AXIS_IDS.reduce((levels, axisId) => {
    levels[axisId] = quantizeTonePreviewLevel(tone[axisId]);
    return levels;
  }, {} as TonePreviewLevels);
}

function getTonePreviewKey(levels: TonePreviewLevels): string {
  return VISIBLE_TONE_AXIS_IDS.map(axisId => `${axisId}:${levels[axisId]}`).join('|');
}

interface ToneMatch {
  chip: ToneChip;
  layer: ConsistencyLayer;
  distance: number;
}

function getToneChipCandidates(layers: ConsistencyLayer[], speakerId?: string | null): ToneMatch[] {
  const relevant: ToneMatch[] = [];
  const fallback: ToneMatch[] = [];

  for (const layer of layers) {
    for (const chip of layer.toneChips) {
      const entry = { chip, layer, distance: Number.POSITIVE_INFINITY };
      if (speakerId && layer.characterMeta?.characterId === speakerId) {
        relevant.push(entry);
      } else {
        fallback.push(entry);
      }
    }
  }

  return [...relevant, ...fallback];
}

function findClosestToneChip(
  tone: ToneValues,
  layers: ConsistencyLayer[],
  speakerId?: string | null,
): ToneMatch | null {
  let best: ToneMatch | null = null;

  for (const candidate of getToneChipCandidates(layers, speakerId)) {
    const distance = toneDistance(tone, candidate.chip.toneValues);
    if (!best || distance < best.distance) {
      best = { ...candidate, distance };
    }
  }

  if (!best || best.distance > EXACT_MATCH_THRESHOLD) return null;
  return best;
}

// ══════════════════════════════════════════

export const ContextPanel: React.FC = () => {
  const characters = useStore(s => s.novel.characters);
  const scenes = useStore(s => s.novel.scenes);
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const tonePreviewConfig = useStore(s => s.novel.tonePreview);
  const allBlocks = useMemo(() => scenes.flatMap(sc => sc.blocks), [scenes]);

  // Watercolor store
  const brushTone = useWatercolorStore(s => s.brushTone);
  const setBrushTone = useWatercolorStore(s => s.setBrushTone);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);
  const waterAmount = useWatercolorStore(s => s.waterAmount);
  const setWaterAmount = useWatercolorStore(s => s.setWaterAmount);
  const sampledTone = useWatercolorStore(s => s.sampledTone);
  const sampledBlockId = useWatercolorStore(s => s.sampledBlockId);
  const rewritePreview = useWatercolorStore(s => s.rewritePreview);
  const setRewriteTargetToneAxis = useWatercolorStore(s => s.setRewriteTargetToneAxis);

  // Section collapse state
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [isToneSliderDragging, setIsToneSliderDragging] = useState(false);
  const [previewText, setPreviewText] = useState('');
  const [previewStatus, setPreviewStatus] = useState<TonePreviewStatus>('idle');
  const [previewResolvedKey, setPreviewResolvedKey] = useState('preview-anchor');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [isPreviewPaperHovered, setIsPreviewPaperHovered] = useState(false);
  // Whether an OpenAI key is configured (Settings or .env.local)
  const [hasApiKey, setHasApiKey] = useState(() => hasOpenAIKey());
  useEffect(() => {
    const sync = () => setHasApiKey(hasOpenAIKey());
    window.addEventListener(API_KEY_CHANGE_EVENT, sync);
    return () => window.removeEventListener(API_KEY_CHANGE_EVENT, sync);
  }, []);
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const previewRequestIdRef = useRef(0);
  const previewPendingKeyRef = useRef<string | null>(null);
  const skipNextBrushPreviewSyncRef = useRef(false);

  // Save-as-chip state
  const [savingChip, setSavingChip] = useState(false);
  const [chipName, setChipName] = useState('');
  const [chipLayerId, setChipLayerId] = useState('');
  const [chipPrompt, setChipPrompt] = useState<{ systemInstruction: string; examples: PromptExample[] } | null>(null);
  const [confirmingLayerId, setConfirmingLayerId] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const suppressBlurSaveRef = useRef(false);
  const blobContainerRef = useRef<HTMLDivElement>(null);
  const layers = useConsistencyLayerStore(s => s.layers);
  const addToneChip = useConsistencyLayerStore(s => s.addToneChip);
  const preferredChipLayerId = useMemo(() => {
    const speakerId = sampledBlockId
      ? allBlocks.find(b => b.id === sampledBlockId)?.speakerId
      : allBlocks.find(b => b.id === selectedBlockIds[0])?.speakerId;
    const speakerLayer = layers.find(l => l.characterMeta?.characterId === (speakerId ?? 'narrator'));
    return speakerLayer?.id ?? chipLayerId ?? layers[0]?.id ?? '';
  }, [layers, chipLayerId, allBlocks, sampledBlockId, selectedBlockIds]);

  const handleSaveChip = useCallback((tone: ToneValues, targetId?: string) => {
    const targetLayerId = targetId ?? chipLayerId ?? preferredChipLayerId;
    if (!chipName.trim() || !targetLayerId) return;

    const name = chipName.trim();
    const chipColor = toneToHex(tone);

    addToneChip(targetLayerId, {
      name,
      toneValues: { ...tone },
      color: chipColor,
      brushPrompt: chipPrompt
        ? { systemInstruction: chipPrompt.systemInstruction, examples: chipPrompt.examples, enabled: true, priority: 5 }
        : { ...DEFAULT_PROMPT },
    });

    // Show "Saved!" then close
    setChipName('');
    setChipPrompt(null);
    setConfirmingLayerId(null);
    setSavedFlash(true);
    setTimeout(() => {
      setSavedFlash(false);
      setSavingChip(false);
    }, 1000);
  }, [chipName, chipLayerId, preferredChipLayerId, addToneChip, chipPrompt]);

  // Default to first available layer
  useEffect(() => {
    if (!chipLayerId && layers.length > 0) {
      setChipLayerId(layers[0].id);
    }
  }, [layers, chipLayerId]);


  // Auto-init consistency layers from characters (per-work)
  const currentWorkId = useStore(s => s.currentWorkId);
  const initLayers = useConsistencyLayerStore(s => s.initLayersFromCharacters);
  const hydrateLayers = useConsistencyLayerStore(s => s.hydrateFromLocalStorage);
  const layerCount = useConsistencyLayerStore(s => s.layers.length);
  useEffect(() => {
    if (!currentWorkId) return;
    // If layers were already loaded by saveAndSwitchWork, skip
    if (layerCount > 0) return;
    // Try to hydrate from localStorage for this work
    const hydrated = hydrateLayers(currentWorkId);
    // If nothing stored, initialize from characters
    if (!hydrated && characters.length > 0) {
      initLayers(characters);
    }
  }, [currentWorkId, characters, initLayers, hydrateLayers, layerCount]);

  // Precompute stencil term analysis once after layers are initialized
  const allLayers = useConsistencyLayerStore(s => s.layers);
  const allSceneBlocks = useMemo(() => scenes.flatMap(sc => sc.blocks), [scenes]);
  const stencilPrecomputedRef = useRef(false);
  useEffect(() => {
    if (stencilPrecomputedRef.current) return;
    if (allLayers.length === 0 || allSceneBlocks.length === 0) return;
    const allTerms = allLayers.flatMap(l => l.stencilTerms);
    if (allTerms.length === 0) return;
    stencilPrecomputedRef.current = true;
    const charList = characters.map(c => ({ id: c.id, name: c.name }));
    precomputeAllTerms(allTerms, allSceneBlocks, charList).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allLayers, allSceneBlocks]);

  const previewSourceLevels = useMemo(
    () => tonePreviewConfig ? getTonePreviewLevels(tonePreviewConfig.sourceTone) : null,
    [tonePreviewConfig],
  );

  const previewSourceKey = useMemo(
    () => previewSourceLevels ? getTonePreviewKey(previewSourceLevels) : '',
    [previewSourceLevels],
  );

  // Apply water dilution: more water → axes pulled toward neutral (0.5)
  // waterAmount=0 → full intensity (scale=1.0), waterAmount=1 → 20% of deviation
  const diluteToneAxis = useCallback((v: number, water: number): number => {
    const scale = 1 - water * 0.8;
    return 0.5 + (v - 0.5) * scale;
  }, []);

  const buildPreviewTargetTone = useCallback((tone: ToneValues): ToneValues | null => {
    if (!tonePreviewConfig) return null;
    const src = tonePreviewConfig.sourceTone;
    const w = waterAmount;
    const d = (v: number) => diluteToneAxis(v, w);
    return {
      ...src,
      directness: d(tone.directness ?? src.directness),
      warmth: d(tone.warmth ?? src.warmth),
      humor: d(tone.humor ?? src.humor),
      politeness: d(tone.politeness ?? src.politeness),
      formality: d(tone.formality ?? src.formality),
      certainty: d(tone.certainty ?? src.certainty),
      complexity: d(tone.complexity ?? src.complexity),
      intensity: d(tone.intensity ?? src.intensity),
    };
  }, [tonePreviewConfig, waterAmount, diluteToneAxis]);

  const requestTonePreview = useCallback(async (tone: ToneValues) => {
    if (!tonePreviewConfig || !previewSourceLevels) return;

    const previewTargetTone = buildPreviewTargetTone(tone);
    if (!previewTargetTone) return;

    const targetLevels = getTonePreviewLevels(previewTargetTone);
    const targetKey = getTonePreviewKey(targetLevels);

    if (previewPendingKeyRef.current === targetKey) return;

    if (targetKey === previewSourceKey) {
      previewPendingKeyRef.current = null;
      setPreviewText(tonePreviewConfig.anchorText);
      setPreviewStatus('ready');
      setPreviewError(null);
      setPreviewResolvedKey(targetKey);
      return;
    }

    const cachedPreview = previewCacheRef.current.get(targetKey);
    if (cachedPreview) {
      previewPendingKeyRef.current = null;
      setPreviewText(cachedPreview);
      setPreviewStatus('ready');
      setPreviewError(null);
      setPreviewResolvedKey(targetKey);
      return;
    }

    const changedAxes = VISIBLE_TONE_AXIS_IDS.filter(axisId => targetLevels[axisId] !== previewSourceLevels[axisId]);
    if (changedAxes.length === 0) {
      previewPendingKeyRef.current = null;
      setPreviewText(tonePreviewConfig.anchorText);
      setPreviewStatus('ready');
      setPreviewError(null);
      setPreviewResolvedKey(previewSourceKey);
      return;
    }

    const composedPrompt = composePromptForBlock(layers, tonePreviewConfig.speakerId, tonePreviewConfig.anchorText);
    const exemplarExamples: PromptExample[] = changedAxes.map(axisId => ({
      before: tonePreviewConfig.anchorText,
      after: tonePreviewConfig.exemplars[axisId][targetLevels[axisId] - 1],
      note: `${axisId} level ${targetLevels[axisId]}/5 single-axis reference`,
    }));
    const previewNotes = [
      `Base tone levels: ${VISIBLE_TONE_AXIS_IDS.map(axisId => `${axisId}=${previewSourceLevels[axisId]}/5`).join(', ')}`,
      `Target tone levels: ${VISIBLE_TONE_AXIS_IDS.map(axisId => `${axisId}=${targetLevels[axisId]}/5`).join(', ')}`,
      `Changed axes: ${changedAxes.join(', ')}`,
    ];

    previewPendingKeyRef.current = targetKey;
    const requestId = ++previewRequestIdRef.current;
    setPreviewStatus('smudging');
    setPreviewError(null);

    try {
      const rewrittenPreview = await rewritePreviewWithTone({
        text: tonePreviewConfig.anchorText,
        speakerId: tonePreviewConfig.speakerId,
        targetTone: previewTargetTone,
        contextBefore: tonePreviewConfig.contextBefore ?? [],
        contextAfter: tonePreviewConfig.contextAfter ?? [],
        composedPrompt,
        exemplarExamples,
        previewNotes,
      });

      if (previewRequestIdRef.current !== requestId) return;

      previewCacheRef.current.set(targetKey, rewrittenPreview);
      previewPendingKeyRef.current = null;
      setPreviewText(rewrittenPreview);
      setPreviewStatus('ready');
      setPreviewResolvedKey(targetKey);
    } catch (error) {
      if (previewRequestIdRef.current !== requestId) return;
      previewPendingKeyRef.current = null;
      setPreviewStatus('error');
      const msg = error instanceof Error ? error.message : 'Preview rewrite failed';
      // A missing key is an expected state (the "+ Add OpenAI API key" button handles it).
      if (!isMissingKeyError(error)) console.error('[Preview] rewritePreviewWithTone failed:', error);
      setPreviewError(msg);
    }
  }, [buildPreviewTargetTone, layers, previewSourceKey, previewSourceLevels, tonePreviewConfig]);

  // When a key is added in Settings, retry a preview that failed for lack of one.
  useEffect(() => {
    if (hasApiKey && previewStatus === 'error' && isMissingKeyError(previewError)) {
      requestTonePreview(brushTone);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasApiKey]);

  useEffect(() => {
    if (!tonePreviewConfig || !previewSourceLevels) {
      previewCacheRef.current.clear();
      previewPendingKeyRef.current = null;
      setPreviewText('');
      setPreviewStatus('idle');
      setPreviewResolvedKey('preview-anchor');
      setPreviewError(null);
      return;
    }

    previewCacheRef.current = new Map([[previewSourceKey, tonePreviewConfig.anchorText]]);
    previewPendingKeyRef.current = null;
    previewRequestIdRef.current += 1;
    skipNextBrushPreviewSyncRef.current = true;
    setPreviewText(tonePreviewConfig.anchorText);
    setPreviewStatus('ready');
    setPreviewResolvedKey(previewSourceKey || 'preview-anchor');
    setPreviewError(null);
  }, [previewSourceKey, previewSourceLevels, tonePreviewConfig]);


  // ── Preview block (first selected block) ──
  const previewBlock = useMemo(() => {
    if (selectedBlockIds.length === 0) return null;
    return allBlocks.find(b => b.id === selectedBlockIds[0]) ?? null;
  }, [selectedBlockIds, allBlocks]);

  const sampledBlock = useMemo(() => {
    if (!sampledBlockId) return null;
    return allBlocks.find(b => b.id === sampledBlockId) ?? null;
  }, [sampledBlockId, allBlocks]);

  const activeSourceBlock = sampledBlock ?? previewBlock;
  const isLockedToSample = !!sampledTone && toneDistance(brushTone, sampledTone) <= SAMPLE_LOCK_THRESHOLD;
  const sampledPresetToneChip = useMemo<SuggestedToneChipRef | null>(() => {
    if (!sampledBlock || !isLockedToSample) return null;
    return sampledBlock.attributes.suggestedToneChip ?? null;
  }, [sampledBlock, isLockedToSample]);

  // Load tone from preview config when it changes (on refresh/init)
  useEffect(() => {
    if (!tonePreviewConfig) return;
    // Initialize brushTone from the preview's source tone
    setBrushTone(tonePreviewConfig.sourceTone);
  }, [tonePreviewConfig?.anchorText]);

  // Load tone from selected block when selection changes
  useEffect(() => {
    if (!previewBlock) return;
    // Don't load if preview config is active (preview takes priority)
    if (tonePreviewConfig) return;
    const suggestedChip = previewBlock.attributes.suggestedToneChip;
    if (suggestedChip && suggestedChip.toneValues) {
      // Don't override if user is actively mixing (sampled tone exists and is different)
      if (sampledTone && toneDistance(brushTone, sampledTone) <= SAMPLE_LOCK_THRESHOLD) return;
      setBrushTone(suggestedChip.toneValues);
    }
  }, [previewBlock?.id, previewBlock?.attributes.suggestedToneChip]);

  const exactToneChip = useMemo(
    () => findClosestToneChip(brushTone, layers, activeSourceBlock?.speakerId),
    [brushTone, layers, activeSourceBlock?.speakerId],
  );

  const isNamedPresetTone = !!exactToneChip;
  const displayedToneName = useMemo(() => {
    if (sampledPresetToneChip) return sampledPresetToneChip.name;
    if (exactToneChip) return exactToneChip.chip.name;
    return UNNAMED_TONE_LABEL;
  }, [sampledPresetToneChip, exactToneChip]);

  const displayedToneKey = useMemo(() => {
    if (sampledPresetToneChip) return sampledPresetToneChip.id;
    if (exactToneChip) return exactToneChip.chip.id;
    return sampledBlock ? `unsaved-${sampledBlock.id}` : 'unsaved-mix';
  }, [sampledPresetToneChip, exactToneChip, sampledBlock]);

  const openToneNaming = useCallback(async () => {
    if (preferredChipLayerId) {
      setChipLayerId(preferredChipLayerId);
    }
    setSavingChip(true);
    setChipPrompt(null);

    // Show placeholder while generating
    setChipName('Generating...');

    // Get suggested name + prompt from AI
    try {
      const { suggestToneProfile } = await import('../../lib/tone-name-api');
      const profile = await suggestToneProfile(brushTone);
      setChipName(profile.name);
      setChipPrompt({ systemInstruction: profile.systemInstruction, examples: profile.examples });
    } catch (error) {
      console.error('Failed to generate tone profile:', error);
      setChipName('Custom Tone');
    }
  }, [preferredChipLayerId, brushTone]);

  const handleToneNameBlur = useCallback(() => {
    if (suppressBlurSaveRef.current) {
      suppressBlurSaveRef.current = false;
      return;
    }
    if (!savingChip) return;
    if (chipName.trim()) {
      handleSaveChip(brushTone);
    } else {
      setSavingChip(false);
      setChipPrompt(null);
    }
  }, [savingChip, chipName, handleSaveChip, brushTone]);

  // Clear preview cache when waterAmount changes — cached previews were generated with
  // a different dilution level and are no longer valid at the new water setting.
  const prevWaterAmountRef = useRef(waterAmount);
  useEffect(() => {
    if (!tonePreviewConfig) return;
    if (prevWaterAmountRef.current === waterAmount) return;
    prevWaterAmountRef.current = waterAmount;
    // Keep only the source anchor entry; discard all tone-adjusted previews
    previewCacheRef.current = new Map([[previewSourceKey, tonePreviewConfig.anchorText]]);
    setPreviewResolvedKey('');
  }, [waterAmount, tonePreviewConfig, previewSourceKey]);

  useEffect(() => {
    if (!tonePreviewConfig) return;
    if (skipNextBrushPreviewSyncRef.current) {
      skipNextBrushPreviewSyncRef.current = false;
      return;
    }
    if (isToneSliderDragging) return;

    const previewTargetTone = buildPreviewTargetTone(brushTone);
    if (!previewTargetTone) return;

    const toneKey = getTonePreviewKey(getTonePreviewLevels(previewTargetTone));
    if (toneKey === previewResolvedKey || toneKey === previewPendingKeyRef.current) return;

    requestTonePreview(brushTone);
  }, [brushTone, waterAmount, buildPreviewTargetTone, isToneSliderDragging, previewResolvedKey, requestTonePreview, tonePreviewConfig]);

  const handleSliderInteractionStart = useCallback(() => {
    setIsToneSliderDragging(true);
  }, []);

  const handleSliderInteractionEnd = useCallback((axisId: ToneAxisId, value: number) => {
    setIsToneSliderDragging(false);
    const store = useWatercolorStore.getState();
    const committedTone = store.rewritePreview?.active
      ? { ...store.rewritePreview.targetTone }
      : { ...store.brushTone };
    committedTone[axisId as keyof ToneValues] = value;
    requestTonePreview(committedTone as ToneValues);
  }, [requestTonePreview]);

  // ── Slider change handler ──
  const handleSliderChange = useCallback((axisId: ToneAxisId, value: number) => {
    if (rewritePreview?.active) {
      setRewriteTargetToneAxis(axisId as keyof ToneValues, value);
    } else {
      setBrushTone({ ...brushTone, [axisId]: value });
    }
  }, [brushTone, setBrushTone, rewritePreview, setRewriteTargetToneAxis]);

  // ── Render ──

  if (!scene || characters.length === 0) {
    return (
      <div style={{ height: '100%', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <p style={{ fontSize: 12, color: '#a8a29e' }}>Load a scene</p>
      </div>
    );
  }

  return (
    <>
    <div style={{ height: '100%', background: '#ffffff', display: 'flex', flexDirection: 'column', overflow: 'hidden', minWidth: 540 }}>
      {/* Scrollable body */}
      <div style={{ flex: 1, overflowY: 'auto', overflowX: 'auto', paddingRight: 0 }} className="watercolor-scrollbar">

        {/* ═══ Section 1: Tone Palette ═══ */}
        <SectionHeader icon={<Palette size={13} />} title="Tone Palette" open={paletteOpen} onToggle={() => setPaletteOpen(!paletteOpen)} />
        {paletteOpen && <>

        {/* ── Sliders + Blend Result side by side ── */}
        <div data-tour="palette" style={{
          padding: '10px 12px 6px',
          display: 'flex',
          gap: 16,
          justifyContent: 'center',
          alignItems: 'flex-start',
          minWidth: 520,
          overflow: 'hidden',
        }}>
          {/* Left: visible tone sliders */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            {VISIBLE_TONE_AXES.map(axis => (
              <ToneSliderRow
                key={axis.id}
                axis={axis}
                value={(brushTone as any)[axis.id] ?? 0.5}
                onChange={(v) => handleSliderChange(axis.id, v)}
                onInteractionStart={handleSliderInteractionStart}
                onInteractionEnd={(v) => handleSliderInteractionEnd(axis.id, v)}
              />
            ))}
          </div>

          {/* Right: Water Bucket + Blend Result Blob */}
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, alignSelf: 'center' }}>
            {/* Water bucket */}
            <div style={{ position: 'relative', overflow: 'visible', width: 'fit-content' }}>
              <WaterBucket waterAmount={waterAmount} onChange={setWaterAmount} scale={1.3} />
            </div>

            {/* Paint blob with dish + inline tone naming */}
            <div ref={blobContainerRef} style={{ position: 'relative' }}>
              <BlendResultBlob tone={brushTone} size={70} waterAmount={waterAmount} />
              <div
                style={{
                  position: 'absolute',
                  left: 14,
                  right: 14,
                  bottom: savingChip ? 9 : 9,
                  display: 'flex',
                  justifyContent: 'center',
                  transition: 'bottom 0.2s ease',
                }}
              >
                <AnimatePresence mode="wait">
                  {savedFlash ? (
                    <motion.div
                      key="tone-saved"
                      initial={{ opacity: 0, scale: 0.85 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 1.05 }}
                      transition={{ duration: 0.18 }}
                      style={{
                        padding: '4px 14px', borderRadius: 12,
                        background: 'rgba(74, 180, 120, 0.18)',
                        border: '1px solid rgba(74, 180, 120, 0.5)',
                        fontSize: 12, fontWeight: 500, color: '#2d7a52',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      ✓ Saved!
                    </motion.div>
                  ) : confirmingLayerId ? (
                    /* ── Step 2: confirm which character ── */
                    (() => {
                      const confirmLayer = layers.find(l => l.id === confirmingLayerId);
                      const confirmColor = confirmLayer?.characterMeta?.color ?? '#94a3b8';
                      return (
                        <motion.div
                          key="tone-confirm"
                          initial={{ opacity: 0, y: 4, filter: 'blur(6px)' }}
                          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                          exit={{ opacity: 0, y: -3, filter: 'blur(6px)' }}
                          transition={{ duration: 0.2, ease: 'easeOut' }}
                          style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}
                        >
                          {/* Who + name */}
                          <div style={{
                            display: 'flex', alignItems: 'center', gap: 5,
                            padding: '3px 10px',
                            borderRadius: 10,
                            background: `${confirmColor}18`,
                            border: `1px solid ${confirmColor}55`,
                            fontSize: 12,
                            color: '#334155',
                            maxWidth: 170,
                          }}>
                            <span style={{ fontSize: 14 }}>{confirmLayer?.emoji ?? '?'}</span>
                            <span style={{ color: '#64748b', flexShrink: 0 }}>Save to</span>
                            <span style={{ fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {confirmLayer?.name}
                            </span>
                          </div>
                          {/* Back / Save */}
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              onMouseDown={(e: React.MouseEvent) => {
                                e.preventDefault();
                                suppressBlurSaveRef.current = true;
                                setConfirmingLayerId(null);
                              }}
                              style={{
                                padding: '3px 10px', borderRadius: 8,
                                border: '1px solid rgba(148,163,184,0.4)',
                                background: 'rgba(255,255,255,0.8)',
                                fontSize: 11, color: '#64748b', cursor: 'pointer',
                              }}
                            >
                              ← Back
                            </button>
                            <button
                              type="button"
                              onMouseDown={(e: React.MouseEvent) => {
                                e.preventDefault();
                                suppressBlurSaveRef.current = true;
                                handleSaveChip(brushTone, confirmingLayerId);
                              }}
                              style={{
                                padding: '3px 12px', borderRadius: 8,
                                border: `1px solid ${confirmColor}88`,
                                background: `${confirmColor}22`,
                                fontSize: 11, fontWeight: 600,
                                color: confirmColor, cursor: 'pointer',
                              }}
                            >
                              Save
                            </button>
                          </div>
                        </motion.div>
                      );
                    })()
                  ) : savingChip ? (
                    /* ── Step 1: name input + character picker ── */
                    <motion.div
                      key="tone-editor"
                      initial={{ opacity: 0, y: 4, filter: 'blur(7px)' }}
                      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -3, filter: 'blur(6px)' }}
                      transition={{ duration: 0.22, ease: 'easeOut' }}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}
                    >
                      {/* Name input */}
                      <input
                        autoFocus
                        value={chipName}
                        onChange={(e: React.ChangeEvent<HTMLInputElement>) => setChipName(e.target.value)}
                        onBlur={handleToneNameBlur}
                        placeholder="Name this tone"
                        onKeyDown={(e: React.KeyboardEvent<HTMLInputElement>) => {
                          if (e.key === 'Escape') {
                            suppressBlurSaveRef.current = true;
                            setChipName('');
                            setSavingChip(false);
                          }
                        }}
                        style={{
                          width: 150,
                          padding: '4px 10px',
                          borderRadius: 8,
                          background: 'rgba(255,255,255,0.95)',
                          border: '1px solid rgba(148, 163, 184, 0.4)',
                          boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                          fontSize: 12,
                          fontWeight: 400,
                          lineHeight: 1.4,
                          color: '#334155',
                          textAlign: 'center',
                          outline: 'none',
                        }}
                      />
                      {/* Layer (character) picker — click to go to confirm step */}
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        {layers.filter(l => l.type === 'character').map(layer => {
                          const color = layer.characterMeta?.color ?? '#94a3b8';
                          return (
                            <button
                              key={layer.id}
                              type="button"
                              onMouseDown={(e: React.MouseEvent) => {
                                e.preventDefault();
                                suppressBlurSaveRef.current = true;
                                if (chipName.trim()) {
                                  setConfirmingLayerId(layer.id);
                                } else {
                                  setChipLayerId(layer.id);
                                }
                              }}
                              title={`Save to ${layer.name}`}
                              style={{
                                width: 26,
                                height: 26,
                                borderRadius: '50%',
                                border: `2px solid ${color}66`,
                                background: `${color}15`,
                                cursor: 'pointer',
                                fontSize: 14,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                padding: 0,
                                transition: 'all 0.15s',
                              }}
                              onMouseEnter={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = `${color}30`; }}
                              onMouseLeave={(e: React.MouseEvent<HTMLButtonElement>) => { e.currentTarget.style.background = `${color}15`; }}
                            >
                              {layer.emoji ?? '?'}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  ) : isNamedPresetTone ? (
                    <motion.div
                      key={displayedToneKey}
                      initial={{ opacity: 0, y: 4, scaleX: 1.08, filter: 'blur(7px)' }}
                      animate={{ opacity: 1, y: 0, scaleX: 1, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -3, scaleX: 0.92, filter: 'blur(6px)' }}
                      transition={{ duration: 0.26, ease: 'easeOut' }}
                      style={{
                        width: 'max-content',
                        minWidth: 80,
                        maxWidth: 180,
                        padding: '3px 10px',
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.72)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                        backdropFilter: 'blur(6px)',
                        fontSize: 12,
                        fontWeight: 400,
                        lineHeight: 1.4,
                        letterSpacing: '0.01em',
                        color: sampledPresetToneChip ? '#5b5147' : '#8e8172',
                        textAlign: 'center',
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                      }}
                    >
                      {displayedToneName}
                    </motion.div>
                  ) : (
                    <motion.button
                      key={displayedToneKey}
                      type="button"
                      onClick={openToneNaming}
                      initial={{ opacity: 0, y: 4, scaleX: 1.08, filter: 'blur(7px)' }}
                      animate={{ opacity: 1, y: 0, scaleX: 1, filter: 'blur(0px)' }}
                      exit={{ opacity: 0, y: -3, scaleX: 0.92, filter: 'blur(6px)' }}
                      transition={{ duration: 0.26, ease: 'easeOut' }}
                      style={{
                        width: 'max-content',
                        minWidth: 80,
                        maxWidth: 180,
                        padding: '3px 10px',
                        borderRadius: 12,
                        background: 'rgba(255,255,255,0.78)',
                        border: '1px dashed rgba(148, 163, 184, 0.45)',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
                        backdropFilter: 'blur(6px)',
                        fontSize: 12,
                        fontWeight: 400,
                        lineHeight: 1.4,
                        letterSpacing: '0.01em',
                        color: '#8e8172',
                        textAlign: 'center',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        whiteSpace: 'normal',
                        wordBreak: 'break-word',
                      }}
                    >
                      <Plus size={9} strokeWidth={1.8} style={{ flexShrink: 0 }} />
                      <span>{displayedToneName}</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {tonePreviewConfig && (
          <div data-tour="preview" style={{ padding: '8px 18px 14px' }}>
            <div
              style={{
                position: 'relative',
                padding: '6px',
                margin: '0 4px',
                overflow: 'visible',
              }}
            >
              {PAPER_TAPE_STRIPS.map(strip => (
                <div
                  key={strip.key}
                  style={{
                    position: 'absolute',
                    width: strip.width,
                    height: strip.height,
                    top: 'top' in strip ? strip.top : undefined,
                    bottom: 'bottom' in strip ? strip.bottom : undefined,
                    left: 'left' in strip ? strip.left : undefined,
                    right: 'right' in strip ? strip.right : undefined,
                    transform: `rotate(${strip.rotate}deg)`,
                    transformOrigin: 'center center',
                    borderRadius: 1,
                    background: [
                      'linear-gradient(180deg, rgba(255,243,197,0.74) 0%, rgba(236,218,170,0.66) 100%)',
                      'repeating-linear-gradient(90deg, rgba(168,140,91,0.06) 0px, rgba(168,140,91,0.06) 1px, rgba(255,255,255,0) 1px, rgba(255,255,255,0) 8px)',
                    ].join(', '),
                    border: '1px solid rgba(184, 153, 101, 0.18)',
                    boxShadow: '0 2px 6px rgba(104, 79, 42, 0.08), inset 0 1px 0 rgba(255,255,255,0.34)',
                    clipPath: 'polygon(0 26%, 14% 0, 86% 0, 100% 24%, 90% 50%, 100% 76%, 86% 100%, 14% 100%, 0 74%, 10% 50%)',
                    opacity: 0.95,
                    zIndex: 2,
                    pointerEvents: 'none',
                  }}
                />
              ))}

              <div
                onPointerEnter={() => setIsPreviewPaperHovered(true)}
                onPointerLeave={() => setIsPreviewPaperHovered(false)}
                style={{
                  position: 'relative',
                  minHeight: 62,
                  padding: '16px 20px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 3,
                  backgroundImage: PAPER_TEXTURE_BACKGROUND,
                  backgroundPosition: 'center',
                  backgroundSize: 'cover',
                  backgroundBlendMode: 'screen, multiply, multiply, multiply, multiply, multiply, normal',
                  border: '1px solid rgba(155, 141, 118, 0.12)',
                  boxShadow: '0 12px 22px rgba(120, 98, 70, 0.06), inset 0 1px 0 rgba(255,255,255,0.62), inset 0 -12px 18px rgba(161, 148, 126, 0.05)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(180deg, rgba(255,255,255,0.09) 0%, rgba(255,255,255,0) 18%, rgba(146,132,108,0.02) 100%)',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: -16,
                    left: 8,
                    width: 108,
                    height: 58,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(199, 193, 184, 0.1) 0%, rgba(199, 193, 184, 0) 72%)',
                    filter: 'blur(12px)',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    right: -18,
                    bottom: -18,
                    width: 118,
                    height: 80,
                    borderRadius: '50%',
                    background: 'radial-gradient(circle, rgba(214, 204, 188, 0.1) 0%, rgba(214, 204, 188, 0) 74%)',
                    filter: 'blur(14px)',
                    pointerEvents: 'none',
                  }}
                />
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={isPreviewPaperHovered ? 'original' : previewResolvedKey}
                    initial={{ opacity: 0, y: 6, filter: 'blur(8px)' }}
                    animate={{
                      opacity: previewStatus === 'smudging' ? 0.52 : 1,
                      y: 0,
                      filter: previewStatus === 'smudging' ? 'blur(4px)' : 'blur(0px)',
                      scale: previewStatus === 'smudging' ? 1.01 : 1,
                    }}
                    exit={{ opacity: 0, y: -4, filter: 'blur(8px)' }}
                    transition={{ duration: 0.24, ease: 'easeOut' }}
                    style={{
                      position: 'relative',
                      width: '100%',
                      fontSize: 15,
                      lineHeight: 1.62,
                      color: 'rgba(76, 62, 47, 0.9)',
                      letterSpacing: '0',
                      fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
                      fontWeight: 400,
                      textShadow: '0 1px 0 rgba(255,255,255,0.2)',
                      textAlign: 'center',
                    }}
                  >
                    {isPreviewPaperHovered ? tonePreviewConfig.anchorText : (previewText || tonePreviewConfig.anchorText)}
                  </motion.div>
                </AnimatePresence>

                {!hasApiKey && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); useUiStore.getState().openSettings(); }}
                    title="Live preview needs an OpenAI API key. Click to open Settings."
                    aria-label="Add OpenAI API key in Settings"
                    style={{
                      position: 'absolute',
                      right: 6,
                      bottom: 5,
                      zIndex: 2,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 3,
                      padding: '2px 6px',
                      borderRadius: 999,
                      border: 'none',
                      background: 'rgba(255,252,247,0.85)',
                      color: '#a8a29e',
                      fontSize: 9.5,
                      cursor: 'pointer',
                    }}
                  >
                    <KeyRound size={10} />
                    Add key
                  </button>
                )}
                {hasApiKey && previewStatus === 'error' && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); requestTonePreview(brushTone); }}
                    title={previewError ?? 'Preview rewrite failed'}
                    style={{
                      position: 'absolute',
                      right: 6,
                      bottom: 5,
                      zIndex: 2,
                      padding: '2px 6px',
                      borderRadius: 999,
                      border: 'none',
                      background: 'rgba(255,252,247,0.85)',
                      color: '#b45309',
                      fontSize: 9.5,
                      cursor: 'pointer',
                    }}
                  >
                    Retry
                  </button>
                )}

              </div>

            </div>
          </div>
        )}

        </>}

        {/* ═══ Character Layers (always visible) ═══ */}
        <ConsistencyLayerPanel />

      </div>

      {/* Active color footer */}
    </div>
    </>
  );
};

// ── Collapsible section header ──

const SectionHeader: React.FC<{
  icon: React.ReactNode;
  title: string;
  open: boolean;
  onToggle: () => void;
}> = ({ icon, title, open, onToggle }) => (
  <button
    onClick={onToggle}
    style={{
      display: 'flex', alignItems: 'center', gap: 6,
      width: '100%', padding: '10px 16px',
      background: open
        ? 'linear-gradient(180deg, rgba(255,252,246,0.96) 0%, rgba(248,243,235,0.94) 100%)'
        : 'linear-gradient(180deg, rgba(255,252,246,0.82) 0%, rgba(247,241,232,0.8) 100%)',
      border: 'none',
      borderTop: '1px solid rgba(139,115,85,0.1)',
      borderBottom: open ? '1px solid rgba(139,115,85,0.06)' : 'none',
      boxShadow: open ? 'inset 0 1px 0 rgba(255,255,255,0.56)' : 'none',
      cursor: 'pointer',
      fontSize: 14, fontWeight: 600, color: '#57534e',
      textAlign: 'left',
    }}
  >
    <span style={{ color: '#a79a89', display: 'flex' }}>{icon}</span>
    <span style={{ flex: 1 }}>{title}</span>
    {open
      ? <ChevronDown size={14} style={{ color: '#a79a89' }} />
      : <ChevronRight size={14} style={{ color: '#a79a89' }} />
    }
  </button>
);
