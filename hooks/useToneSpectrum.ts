/**
 * useToneSpectrum — Caching hook for tone spectrum generation.
 *
 * Uses a request-ID pattern so only the latest result is applied.
 * Stale responses are silently discarded — no AbortController needed.
 */

import { useState, useRef, useCallback } from 'react';
import {
  generateCombinedSpectrum,
  type ToneTarget,
  type CombinedSpectrumResult,
} from '../services/spectrumService';
import { precomputeAlignments } from '../lib/text-morph';
import type { AlignedPair } from '../lib/word-align';

export interface CombinedCacheEntry {
  result: CombinedSpectrumResult;
  alignments: AlignedPair[][];
}

interface UseToneSpectrumReturn {
  requestCombinedSpectrum: (
    blockId: string,
    text: string,
    speakerName: string,
    sourceTone: ToneTarget,
    targetTone: ToneTarget,
  ) => void;
  getCombinedSpectrum: (blockId: string) => CombinedCacheEntry | null;
  isBlockLoading: (blockId: string) => boolean;
  /** Increments when cache or loading state changes; use as render dependency */
  version: number;
}

export function useToneSpectrum(): UseToneSpectrumReturn {
  const cache = useRef<Map<string, CombinedCacheEntry>>(new Map());
  const loadingCount = useRef<Map<string, number>>(new Map());
  const requestIdRef = useRef<Map<string, number>>(new Map());
  const [version, setVersion] = useState(0);

  const requestCombinedSpectrum = useCallback((
    blockId: string,
    text: string,
    speakerName: string,
    sourceTone: ToneTarget,
    targetTone: ToneTarget,
  ) => {
    // If cached result exists with similar target, skip
    const existing = cache.current.get(blockId);
    if (existing) {
      const prev = existing.result.targetTone;
      const dist = Math.sqrt(
        (prev.formality - targetTone.formality) ** 2 +
        (prev.politeness - targetTone.politeness) ** 2 +
        (prev.humor - targetTone.humor) ** 2 +
        ((prev.directness ?? 0.5) - (targetTone.directness ?? 0.5)) ** 2 +
        ((prev.warmth ?? 0.5) - (targetTone.warmth ?? 0.5)) ** 2 +
        ((prev.certainty ?? 0.5) - (targetTone.certainty ?? 0.5)) ** 2 +
        ((prev.complexity ?? 0.5) - (targetTone.complexity ?? 0.5)) ** 2 +
        ((prev.intensity ?? 0.5) - (targetTone.intensity ?? 0.5)) ** 2,
      );
      if (dist < 0.15) return;
    }

    // Assign a unique request ID — only the latest one wins
    const reqId = (requestIdRef.current.get(blockId) ?? 0) + 1;
    requestIdRef.current.set(blockId, reqId);

    // Track loading
    loadingCount.current.set(blockId, (loadingCount.current.get(blockId) ?? 0) + 1);
    setVersion(v => v + 1);

    generateCombinedSpectrum(text, speakerName, sourceTone, targetTone)
      .then(result => {
        // Only apply if this is still the latest request
        if (requestIdRef.current.get(blockId) !== reqId) return;
        const alignments = precomputeAlignments(result.texts);
        cache.current.set(blockId, { result, alignments });
      })
      .catch(err => {
        console.error('[useToneSpectrum] Error:', err);
      })
      .finally(() => {
        const count = (loadingCount.current.get(blockId) ?? 1) - 1;
        if (count <= 0) {
          loadingCount.current.delete(blockId);
        } else {
          loadingCount.current.set(blockId, count);
        }
        setVersion(v => v + 1);
      });
  }, []);

  const getCombinedSpectrum = useCallback((blockId: string): CombinedCacheEntry | null => {
    return cache.current.get(blockId) ?? null;
  }, []);

  const isBlockLoading = useCallback((blockId: string): boolean => {
    return (loadingCount.current.get(blockId) ?? 0) > 0;
  }, []);

  return { requestCombinedSpectrum, getCombinedSpectrum, isBlockLoading, version };
}
