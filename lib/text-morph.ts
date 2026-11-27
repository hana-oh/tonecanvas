/**
 * Text Morph — word-level crossfade between spectrum variations.
 *
 * Given N spectrum texts and a slider position (0–1), computes the
 * visual state of each word (opacity, blur, translateY) for smooth
 * wave-like transitions.
 */

import { alignWords, tokenize, type AlignedPair } from './word-align';

export interface MorphWord {
  text: string;
  opacity: number;     // 0–1
  blur: number;        // px
  translateY: number;  // px offset
  isTransitioning: boolean;
  color?: string;      // watercolor tint (e.g. dissolving blue, appearing green)
  background?: string; // watercolor wash background
  scale?: number;      // scale transform (0–1)
}

/** Smooth step interpolation */
function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Pre-compute alignments between consecutive spectrum texts.
 * Returns (N-1) alignment arrays: [0→1], [1→2], etc.
 */
export function precomputeAlignments(
  spectrumTexts: string[],
): AlignedPair[][] {
  const alignments: AlignedPair[][] = [];
  for (let i = 0; i < spectrumTexts.length - 1; i++) {
    const wordsA = tokenize(spectrumTexts[i]);
    const wordsB = tokenize(spectrumTexts[i + 1]);
    alignments.push(alignWords(wordsA, wordsB));
  }
  return alignments;
}

/**
 * Compute the morph state at a given slider value (0–1).
 *
 * The slider maps to N keyframes. Between two keyframes we crossfade
 * word-by-word with a staggered wave.
 */
export function computeMorphState(
  spectrumTexts: string[],
  alignments: AlignedPair[][],
  sliderValue: number,
): MorphWord[] {
  if (spectrumTexts.length === 0) return [];

  const numSegments = spectrumTexts.length - 1;
  if (numSegments <= 0) {
    return tokenize(spectrumTexts[0]).map(w => ({
      text: w, opacity: 1, blur: 0, translateY: 0, isTransitioning: false,
    }));
  }

  // Determine which segment we're in
  const segFloat = sliderValue * numSegments;
  const seg = Math.min(numSegments - 1, Math.floor(segFloat));
  const localT = segFloat - seg; // 0–1 within segment

  const alignment = alignments[seg];
  if (!alignment || alignment.length === 0) {
    // Fallback: show the closest keyframe text
    const keyframe = Math.round(sliderValue * numSegments);
    const text = spectrumTexts[Math.min(keyframe, spectrumTexts.length - 1)] || '';
    return tokenize(text).map(w => ({
      text: w, opacity: 1, blur: 0, translateY: 0, isTransitioning: false,
    }));
  }

  const words: MorphWord[] = [];
  const total = alignment.length;

  for (let i = 0; i < total; i++) {
    const pair = alignment[i];
    // Stagger: each word transitions slightly later (wave effect)
    const waveOffset = total > 1 ? (i / (total - 1)) * 0.3 : 0;
    const t = smoothstep(waveOffset, waveOffset + 0.7, localT);

    if (pair.type === 'keep') {
      words.push({
        text: pair.wordB || pair.wordA || '',
        opacity: 1,
        blur: 0,
        translateY: 0,
        isTransitioning: false,
      });
    } else if (pair.type === 'replace') {
      // Crossfade: wordA fades out, wordB fades in
      const showB = t > 0.5;
      words.push({
        text: showB ? (pair.wordB || '') : (pair.wordA || ''),
        opacity: showB ? smoothstep(0.4, 0.6, t) : 1 - smoothstep(0.4, 0.6, t),
        blur: Math.abs(t - 0.5) < 0.2 ? 1.5 : 0,
        translateY: showB ? (1 - t) * 4 : -t * 4,
        isTransitioning: t > 0.05 && t < 0.95,
      });
    } else if (pair.type === 'insert') {
      words.push({
        text: pair.wordB || '',
        opacity: t,
        blur: (1 - t) * 2,
        translateY: (1 - t) * 6,
        isTransitioning: t < 0.95,
      });
    } else if (pair.type === 'delete') {
      if (t < 0.95) {
        words.push({
          text: pair.wordA || '',
          opacity: 1 - t,
          blur: t * 2,
          translateY: -t * 6,
          isTransitioning: true,
        });
      }
    }
  }

  return words;
}
