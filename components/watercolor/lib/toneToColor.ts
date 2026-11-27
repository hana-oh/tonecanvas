/**
 * Tone → Color mapping for the watercolor canvas.
 *
 * 8-axis tone model:
 *   1. directness   (0=indirect, 1=direct)
 *   2. warmth       (0=cold, 1=warm)
 *   3. humor        (0=serious, 1=playful)
 *   4. politeness   (0=impolite, 1=polite)
 *   5. formality    (0=casual, 1=formal)
 *   6. certainty    (0=uncertain, 1=certain)
 *   7. complexity   (0=simple, 1=complex)
 *   8. intensity    (0=diluted, 1=concentrated)
 *
 * Colors are derived from 16 watercolor pigments via subtractive mixing.
 * Intensity axis controls opacity/wetness (replaces waterAmount).
 */

import type { ContentBlock } from '../../../types';
import { toneToMixedColor, mixedColorToRGBA, waterAmountToAlpha } from '../../../engine/pigmentMixer';

// ── ToneValues ──

export interface ToneValues {
  directness: number;    // 0 = indirect, 1 = direct
  warmth: number;        // 0 = cold, 1 = warm
  humor: number;         // 0 = serious, 1 = playful
  politeness: number;    // 0 = impolite, 1 = polite
  formality: number;     // 0 = casual, 1 = formal
  certainty: number;     // 0 = uncertain, 1 = certain
  complexity: number;    // 0 = simple, 1 = complex
  intensity: number;     // 0 = diluted, 1 = concentrated
}

// ── Stroke properties (for watercolor rendering) ──

export interface StrokeProps {
  bleed: number;
  softness: number;
}

// ── Default tone ──

export const DEFAULT_TONE: ToneValues = {
  directness: 0, warmth: 0, humor: 0, politeness: 0,
  formality: 0, certainty: 0, complexity: 0, intensity: 0,
};

// ── Extract tone from a ContentBlock ──

export function extractTone(block: ContentBlock): ToneValues {
  const attr = block.attributes;
  const text = block.text || '';

  const sentiment = attr.sentiment ?? 50;
  const emotionIntensity = attr.intensity ?? 40;

  const hasExclaim = (text.match(/!/g) || []).length;
  const hasQuestion = (text.match(/\?/g) || []).length;
  const textLength = text.length;
  const isNarration = block.type === 'narration';

  // Directness: exclamations, short sentences, imperatives
  const directness = clamp(
    0.5 + hasExclaim * 0.15 - hasQuestion * 0.1 + (textLength < 20 ? 0.15 : 0),
  );

  // Warmth: high sentiment → warm
  const warmth = clamp(
    (sentiment / 100) * 0.8 + 0.1,
  );

  // Humor: question marks, short text, high sentiment
  const humor = clamp(
    0.2 + hasQuestion * 0.15 + (textLength < 30 ? 0.15 : 0) + (sentiment > 60 ? 0.1 : 0),
  );

  // Politeness: high sentiment → polite; exclamations → less polite
  const politeness = clamp(
    (sentiment / 100) * 0.7 + 0.15 - hasExclaim * 0.1,
  );

  // Formality: narration tends formal; long text slightly more formal
  const formality = clamp(
    isNarration ? 0.7 : 0.25 + (textLength > 100 ? 0.2 : 0) + (textLength > 200 ? 0.1 : 0),
  );

  // Certainty: questions → uncertain, exclamations → certain
  const certainty = clamp(
    0.5 - hasQuestion * 0.2 + hasExclaim * 0.1 + (isNarration ? 0.1 : 0),
  );

  // Complexity: long text, narration → more complex
  const complexity = clamp(
    0.3 + (textLength > 80 ? 0.15 : 0) + (textLength > 200 ? 0.15 : 0) + (isNarration ? 0.1 : 0),
  );

  // Intensity: from emotion intensity attribute
  const intensity = clamp(
    (emotionIntensity / 100) * 0.8 + 0.1,
  );

  // Snap all axes to the 5 discrete slider stops {0, 0.25, 0.5, 0.75, 1.0}
  const s = (v: number) => Math.round(v * 4) / 4;
  return {
    directness: s(directness), warmth: s(warmth), humor: s(humor),
    politeness: s(politeness), formality: s(formality), certainty: s(certainty),
    complexity: s(complexity), intensity: s(intensity),
  };
}

function clamp(v: number): number {
  return Math.max(0, Math.min(1, v));
}

// ── Tone → color string ──

export function toneToColor(
  _speakerId: string,
  _charColor: string,
  tone: ToneValues,
  waterAmount: number = 0.5,
): string {
  const hex = toneToMixedColor(tone, waterAmount);
  return mixedColorToRGBA(hex, waterAmount);
}

export function toneToHex(tone: ToneValues, waterAmount: number = 0.5): string {
  return toneToMixedColor(tone, waterAmount);
}

// ── Tone → stroke properties ──

export function toneToStroke(tone: ToneValues, _blockType: string): StrokeProps {
  return {
    bleed: 3 + (tone.warmth * 0.7 + tone.directness * 0.3) * 14,
    softness: 2 + (1 - tone.formality) * 10,
  };
}

// ── Tone distance (Euclidean, 8D) ──

export function toneDistance(a: ToneValues, b: ToneValues): number {
  return Math.sqrt(
    (a.directness - b.directness) ** 2 +
    (a.warmth - b.warmth) ** 2 +
    (a.humor - b.humor) ** 2 +
    (a.politeness - b.politeness) ** 2 +
    (a.formality - b.formality) ** 2 +
    (a.certainty - b.certainty) ** 2 +
    (a.complexity - b.complexity) ** 2 +
    (a.intensity - b.intensity) ** 2,
  );
}

// ── Lerp between two tones ──

export function lerpTone(a: ToneValues, b: ToneValues, t: number): ToneValues {
  return {
    directness: a.directness + (b.directness - a.directness) * t,
    warmth: a.warmth + (b.warmth - a.warmth) * t,
    humor: a.humor + (b.humor - a.humor) * t,
    politeness: a.politeness + (b.politeness - a.politeness) * t,
    formality: a.formality + (b.formality - a.formality) * t,
    certainty: a.certainty + (b.certainty - a.certainty) * t,
    complexity: a.complexity + (b.complexity - a.complexity) * t,
    intensity: a.intensity + (b.intensity - a.intensity) * t,
  };
}
