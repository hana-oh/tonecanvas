/**
 * Inconsistency detection — flags dialogue blocks where a character's
 * tone deviates significantly from their base tone.
 */

import type { ToneValues } from './toneToColor';
import { toneDistance, lerpTone } from './toneToColor';

interface BlockSummary {
  id: string;
  speakerId: string;
  type: string;
  tone: ToneValues;
}

export interface InconsistencyIssue {
  blockId: string;
  speakerId: string;
  type: 'shift' | 'deviation';
  distance: number;
}

/**
 * Compute average tone per character from all dialogue blocks.
 */
export function computeCharacterBaseTones(
  blocks: BlockSummary[],
): Map<string, ToneValues> {
  const sums = new Map<string, { dir: number; wrm: number; hum: number; pol: number; frm: number; cer: number; cmx: number; int: number; count: number }>();

  for (const b of blocks) {
    if (b.type !== 'dialogue') continue;
    const s = sums.get(b.speakerId) || { dir: 0, wrm: 0, hum: 0, pol: 0, frm: 0, cer: 0, cmx: 0, int: 0, count: 0 };
    s.dir += b.tone.directness;
    s.wrm += b.tone.warmth;
    s.hum += b.tone.humor;
    s.pol += b.tone.politeness;
    s.frm += b.tone.formality;
    s.cer += b.tone.certainty;
    s.cmx += b.tone.complexity;
    s.int += b.tone.intensity;
    s.count++;
    sums.set(b.speakerId, s);
  }

  const result = new Map<string, ToneValues>();
  for (const [id, s] of sums) {
    if (s.count === 0) continue;
    const n = s.count;
    result.set(id, {
      directness: s.dir / n, warmth: s.wrm / n, humor: s.hum / n,
      politeness: s.pol / n, formality: s.frm / n, certainty: s.cer / n,
      complexity: s.cmx / n, intensity: s.int / n,
    });
  }
  return result;
}

/**
 * Pairwise dialogue tone between character pairs.
 */
export interface PairwiseTone {
  sourceId: string;
  targetId: string;
  tone: ToneValues;
  count: number;
}

/**
 * Compute average dialogue tone between character pairs.
 * Uses adjacency: when A speaks, then B speaks (or vice versa),
 * A's tone characterizes the A↔B edge.
 */
export function computePairwiseDialogueTones(
  blocks: { id: string; speakerId: string | null; type: string }[],
  toneMap: Record<string, ToneValues>,
): PairwiseTone[] {
  const pairMap = new Map<string, { tone: ToneValues; count: number }>();

  const dialogueBlocks = blocks.filter(b => b.type === 'dialogue' && b.speakerId);

  for (let i = 0; i < dialogueBlocks.length - 1; i++) {
    const current = dialogueBlocks[i];
    const next = dialogueBlocks[i + 1];
    if (!current.speakerId || !next.speakerId) continue;
    if (current.speakerId === next.speakerId) continue;

    const pairKey = [current.speakerId, next.speakerId].sort().join('|');
    const tone = toneMap[current.id];
    if (!tone) continue;

    const existing = pairMap.get(pairKey);
    if (existing) {
      existing.tone = lerpTone(existing.tone, tone, 1 / (existing.count + 1));
      existing.count++;
    } else {
      pairMap.set(pairKey, { tone: { ...tone }, count: 1 });
    }
  }

  return Array.from(pairMap.entries()).map(([key, val]) => {
    const [sourceId, targetId] = key.split('|');
    return { sourceId, targetId, tone: val.tone, count: val.count };
  });
}

/**
 * Detect inconsistencies:
 * 1. "shift" — consecutive same-speaker dialogues with tone distance > threshold
 * 2. "deviation" — block tone far from character base tone
 */
export function detectInconsistencies(
  blocks: BlockSummary[],
  baseTones: Map<string, ToneValues>,
  shiftThreshold = 0.4,
  deviationThreshold = 0.5,
): InconsistencyIssue[] {
  const issues: InconsistencyIssue[] = [];
  const lastBySpeaker = new Map<string, BlockSummary>();

  for (const b of blocks) {
    if (b.type !== 'dialogue') continue;

    // Check shift from previous same-speaker block
    const prev = lastBySpeaker.get(b.speakerId);
    if (prev) {
      const dist = toneDistance(prev.tone, b.tone);
      if (dist > shiftThreshold) {
        issues.push({ blockId: b.id, speakerId: b.speakerId, type: 'shift', distance: dist });
      }
    }

    // Check deviation from base tone
    const base = baseTones.get(b.speakerId);
    if (base) {
      const dist = toneDistance(b.tone, base);
      if (dist > deviationThreshold) {
        issues.push({ blockId: b.id, speakerId: b.speakerId, type: 'deviation', distance: dist });
      }
    }

    lastBySpeaker.set(b.speakerId, b);
  }

  return issues;
}
