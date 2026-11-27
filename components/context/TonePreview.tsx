/**
 * TonePreview — Unified morphing preview for the selected block.
 *
 * Architecture:
 *   - LLM generates 1 rewrite at the target tone (fast, single output)
 *   - Cache stores [original, rewrite] pair
 *   - blendFactor (0–1) controls word-level crossfade locally — instant, no LLM
 *   - New LLM call only fires when target tone direction changes significantly
 *
 * Background color updates instantly from brush tone.
 */

import React, { useMemo, useEffect, useRef, useState, useCallback } from 'react';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { toneToColor, toneDistance, extractTone } from '../watercolor/lib/toneToColor';
import { useToneSpectrum } from '../../hooks/useToneSpectrum';
import { computeMorphState, type MorphWord } from '../../lib/text-morph';
import { tokenize, alignWords } from '../../lib/word-align';
import type { ToneTarget } from '../../services/spectrumService';
import type { ContentBlock } from '../../types';

interface TonePreviewProps {
  block: ContentBlock;
  speakerName: string;
}

const MAX_TONE_DISTANCE = 2.83;
const DEBOUNCE_MS = 250;
const MORPH_DURATION_MS = 500;
const PREVIEW_PAPER = 'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(248,243,235,0.96) 100%)';
const PREVIEW_BORDER = 'rgba(155,141,118,0.14)';
const PREVIEW_INK = '#5b5147';
const PREVIEW_MUTED = '#8b7c6b';
const PREVIEW_FAINT = '#b2a595';

/** Create static MorphWord array from plain text */
function textToWords(text: string): MorphWord[] {
  return tokenize(text).map(w => ({
    text: w, opacity: 1, blur: 0, translateY: 0, isTransitioning: false,
  }));
}

export const TonePreview: React.FC<TonePreviewProps> = ({ block, speakerName }) => {
  const brushTone = useWatercolorStore(s => s.brushTone);
  const { requestCombinedSpectrum, getCombinedSpectrum, isBlockLoading, version } = useToneSpectrum();
  const lastRequestKeyRef = useRef<string>('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const morphAnimRef = useRef<number | null>(null);
  const prevVisibleTextRef = useRef<string>(block.text);

  // Display state — only source of truth for what's rendered
  const [displayWords, setDisplayWords] = useState<MorphWord[]>(() => textToWords(block.text));
  // Track whether we've applied dissolve so we don't re-apply
  const dissolveAppliedRef = useRef(false);

  // ── Tone calculations ──

  const originalTone = useMemo<ToneTarget>(() => {
    const t = extractTone(block);
    return {
      formality: t.formality, politeness: t.politeness, humor: t.humor,
      directness: t.directness, warmth: t.warmth, certainty: t.certainty,
      complexity: t.complexity, intensity: t.intensity,
    };
  }, [block]);

  const targetTone = useMemo<ToneTarget>(() => ({
    formality: brushTone.formality, politeness: brushTone.politeness,
    humor: brushTone.humor, directness: brushTone.directness,
    warmth: brushTone.warmth, certainty: brushTone.certainty,
    complexity: brushTone.complexity, intensity: brushTone.intensity,
  }), [brushTone]);

  const bgColor = useMemo(() => toneToColor('', '', brushTone), [brushTone]);

  const originalFull = useMemo(() => ({
    directness: originalTone.directness ?? 0.5, warmth: originalTone.warmth ?? 0.5,
    humor: originalTone.humor, politeness: originalTone.politeness,
    formality: originalTone.formality, certainty: originalTone.certainty ?? 0.5,
    complexity: originalTone.complexity ?? 0.5, intensity: originalTone.intensity ?? 0.5,
  }), [originalTone]);

  const targetFull = useMemo(() => ({
    directness: targetTone.directness ?? 0.5, warmth: targetTone.warmth ?? 0.5,
    humor: targetTone.humor, politeness: targetTone.politeness,
    formality: targetTone.formality, certainty: targetTone.certainty ?? 0.5,
    complexity: targetTone.complexity ?? 0.5, intensity: targetTone.intensity ?? 0.5,
  }), [targetTone]);

  const blendFactor = useMemo(() => {
    const dist = toneDistance(originalFull, targetFull);
    return Math.min(1, dist / MAX_TONE_DISTANCE);
  }, [originalFull, targetFull]);

  // ── Morph animation helper ──

  const runMorphAnimation = useCallback((oldText: string, newWords: MorphWord[]) => {
    if (morphAnimRef.current) cancelAnimationFrame(morphAnimRef.current);

    const newText = newWords.map(w => w.text).join(' ');
    const oldTokens = tokenize(oldText);
    const newTokens = tokenize(newText);
    const pairs = alignWords(oldTokens, newTokens);
    const startTime = performance.now();

    const animate = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / MORPH_DURATION_MS);
      const t = progress * progress * (3 - 2 * progress); // smoothstep

      const words: MorphWord[] = [];
      const total = pairs.length;

      for (let i = 0; i < total; i++) {
        const pair = pairs[i];
        const waveDelay = total > 1 ? (i / (total - 1)) * 0.25 : 0;
        const lt = Math.max(0, Math.min(1, (t - waveDelay) / Math.max(0.01, 1 - waveDelay)));

        if (pair.type === 'keep') {
          words.push({ text: pair.wordB || pair.wordA || '', opacity: 1, blur: 0, translateY: 0, isTransitioning: false });
        } else if (pair.type === 'replace') {
          const showNew = lt > 0.4;
          words.push({
            text: showNew ? (pair.wordB || '') : (pair.wordA || ''),
            opacity: showNew ? Math.min(1, (lt - 0.3) / 0.4) : Math.max(0.15, 1 - lt * 2),
            blur: lt > 0.2 && lt < 0.6 ? 1.5 : 0,
            translateY: showNew ? (1 - lt) * 3 : -lt * 3,
            isTransitioning: true,
            color: showNew ? undefined : 'rgba(154,122,78,0.3)',
          });
        } else if (pair.type === 'insert') {
          words.push({ text: pair.wordB || '', opacity: lt, blur: (1 - lt) * 2, translateY: (1 - lt) * 5, isTransitioning: true });
        } else if (pair.type === 'delete') {
          if (lt < 0.9) {
            words.push({
              text: pair.wordA || '', opacity: Math.max(0, 1 - lt * 1.5),
              blur: lt * 2.5, translateY: -lt * 5, isTransitioning: true, color: 'rgba(154,122,78,0.38)',
            });
          }
        }
      }

      setDisplayWords(words);

      if (progress < 1) {
        morphAnimRef.current = requestAnimationFrame(animate);
      } else {
        morphAnimRef.current = null;
        prevVisibleTextRef.current = newText;
        setDisplayWords(newWords);
      }
    };

    morphAnimRef.current = requestAnimationFrame(animate);
  }, []);

  // ── Effects ──

  // 1) Debounced LLM request when tone changes significantly
  useEffect(() => {
    // Don't fire LLM for near-neutral shifts
    if (blendFactor < 0.05) return;

    const keyParts = [block.id, ...Object.values(targetTone).map(v => Math.round(((v as number) ?? 0.5) * 10))];
    const key = keyParts.join('::');
    if (key === lastRequestKeyRef.current) return;

    if (debounceRef.current) clearTimeout(debounceRef.current);
    dissolveAppliedRef.current = false; // allow new dissolve

    debounceRef.current = setTimeout(() => {
      lastRequestKeyRef.current = key;
      requestCombinedSpectrum(block.id, block.text, speakerName, originalTone, targetTone);
    }, DEBOUNCE_MS);

    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [block.id, block.text, speakerName, originalTone, targetTone, blendFactor, requestCombinedSpectrum]);

  // 2) React to cache/loading changes via version counter + instant local blend
  useEffect(() => {
    const loading = isBlockLoading(block.id);
    const cached = getCombinedSpectrum(block.id);

    if (loading && !dissolveAppliedRef.current) {
      // Apply subtle dissolve effect once when loading starts
      dissolveAppliedRef.current = true;
      setDisplayWords(prev => prev.map(w => ({
        ...w,
        opacity: Math.max(0.5, w.opacity * 0.8),
        blur: 0.5,
        isTransitioning: true,
      })));
      return;
    }

    if (!loading && cached) {
      // Data arrived — compute morph target from spectrum
      const morphTarget = computeMorphState(cached.result.texts, cached.alignments, blendFactor);
      if (morphTarget.length === 0) return;

      const newText = morphTarget.map(w => w.text).join(' ');
      if (newText !== prevVisibleTextRef.current) {
        // Text changed — run morph animation
        runMorphAnimation(prevVisibleTextRef.current, morphTarget);
      } else {
        // Same text but blend changed — update directly
        setDisplayWords(morphTarget);
      }
      dissolveAppliedRef.current = false;
    }
  }, [version, blendFactor]);  // eslint-disable-line react-hooks/exhaustive-deps

  // 3) Instant local blend when slider moves and cache exists (no LLM needed)
  useEffect(() => {
    if (blendFactor < 0.02) {
      // Near neutral — show original text
      setDisplayWords(textToWords(block.text));
      prevVisibleTextRef.current = block.text;
      return;
    }

    const cached = getCombinedSpectrum(block.id);
    if (!cached || isBlockLoading(block.id)) return;

    // Use cached [original, rewrite] with local blendFactor interpolation
    const morphTarget = computeMorphState(cached.result.texts, cached.alignments, blendFactor);
    if (morphTarget.length === 0) return;

    const newText = morphTarget.map(w => w.text).join(' ');
    // Direct update (no animation) for smooth slider tracking
    setDisplayWords(morphTarget);
    prevVisibleTextRef.current = newText;
  }, [blendFactor]); // eslint-disable-line react-hooks/exhaustive-deps

  // 4) Reset display when block changes
  useEffect(() => {
    if (morphAnimRef.current) cancelAnimationFrame(morphAnimRef.current);
    morphAnimRef.current = null;
    prevVisibleTextRef.current = block.text;
    setDisplayWords(textToWords(block.text));
  }, [block.id, block.text]);

  // Cleanup on unmount
  useEffect(() => () => {
    if (morphAnimRef.current) cancelAnimationFrame(morphAnimRef.current);
    if (debounceRef.current) clearTimeout(debounceRef.current);
  }, []);

  // ── Render ──

  const textColor = PREVIEW_INK;

  return (
    <div style={{
      borderRadius: 8, border: `1px solid ${PREVIEW_BORDER}`,
      background: PREVIEW_PAPER,
      boxShadow: '0 4px 12px rgba(120,98,70,0.06), inset 0 1px 0 rgba(255,255,255,0.62)',
      overflow: 'hidden', transition: 'background 0.2s ease',
    }}>
      {/* Header */}
      <div style={{
        padding: '5px 10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: 'rgba(255,252,246,0.78)', borderBottom: '1px solid rgba(139,115,85,0.06)',
      }}>
        <span style={{ fontSize: 10, fontWeight: 600, color: PREVIEW_MUTED, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
          Preview
        </span>
        <span style={{ fontSize: 10, color: PREVIEW_FAINT }}>
          {(blendFactor * 100).toFixed(0)}% shift
        </span>
      </div>

      {/* Morph text */}
      <div style={{
        padding: '10px 12px', minHeight: 40,
        background: bgColor, transition: 'background 0.15s ease',
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 4px', lineHeight: 1.6 }}>
          {displayWords.map((w, i) => (
            <span
              key={`${i}-${w.text}`}
              style={{
                display: 'inline-block',
                opacity: w.opacity,
                filter: w.blur > 0 ? `blur(${w.blur}px)` : 'none',
                transform: w.translateY !== 0 ? `translateY(${w.translateY}px)` : 'none',
                transition: w.isTransitioning ? 'opacity 0.15s ease-out, filter 0.15s ease-out' : 'none',
                fontSize: 12,
                color: w.color || textColor,
              }}
            >
              {w.text}
            </span>
          ))}
        </div>
      </div>

      {/* Blend bar */}
      <div style={{
        height: 3,
        background: `linear-gradient(90deg, rgba(228,221,210,0.88) ${(1 - blendFactor) * 100}%, ${bgColor} ${(1 - blendFactor) * 100}%)`,
        transition: 'background 0.15s ease',
      }} />
    </div>
  );
};
