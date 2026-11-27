/**
 * Stencil Analysis Cache — pre-computes and caches term usage analysis.
 *
 * Two-track strategy:
 * - Fast Track: pre-extracted terms have analysis ready instantly
 * - Discovery Track: new terms get local analysis immediately, LLM comment async
 */

import type { ContentBlock } from '../types';
import type { StencilTerm } from '../store/consistencyLayerStore';
import { generateStencilComment } from './stencil-summary-api';

// ── Types ──

export interface StencilOccurrence {
  blockId: string;
  startOffset: number;
  endOffset: number;
  matchedForm: string;
  speakerId: string;
  blockType: string;        // dialogue | narration | thought
  sceneIndex: number;
  chapterTitle?: string;
}

export interface StencilTermAnalysis {
  primaryTerm: string;
  totalCount: number;
  variantCounts: Record<string, number>;    // form → count
  speakerBreakdown: { speakerId: string; speakerName: string; forms: string[] }[];
  consistencyScore: number;                 // 0-100
  llmComment: string;                       // LLM natural language comment
  occurrences: StencilOccurrence[];
  precomputed: boolean;
}

// ── In-memory cache ──

const analysisCache = new Map<string, StencilTermAnalysis>();

function cacheKey(term: string): string {
  return term.toLowerCase().trim();
}

export function getCachedAnalysis(term: string): StencilTermAnalysis | null {
  return analysisCache.get(cacheKey(term)) ?? null;
}

export function setCachedAnalysis(term: string, data: StencilTermAnalysis): void {
  analysisCache.set(cacheKey(term), data);
}

export function invalidateCache(term?: string): void {
  if (term) {
    analysisCache.delete(cacheKey(term));
  } else {
    analysisCache.clear();
  }
}

// ── Local analysis (no LLM, instant) ──

export function computeLocalAnalysis(
  primaryTerm: string,
  variants: string[],
  blocks: ContentBlock[],
  characters: { id: string; name: string }[],
  scenes?: { title: string; blocks: ContentBlock[] }[],
): StencilTermAnalysis {
  const allForms = [primaryTerm, ...variants];
  const variantCounts: Record<string, number> = {};
  const speakerFormMap: Record<string, Set<string>> = {};
  const occurrences: StencilOccurrence[] = [];

  for (const form of allForms) {
    variantCounts[form] = 0;
  }

  // Build scene index lookup
  const blockSceneMap = new Map<string, number>();
  const blockChapterMap = new Map<string, string>();
  if (scenes) {
    scenes.forEach((scene, scIdx) => {
      scene.blocks.forEach(b => {
        blockSceneMap.set(b.id, scIdx);
        blockChapterMap.set(b.id, scene.title);
      });
    });
  }

  // Scan all blocks
  for (const block of blocks) {
    const textLower = block.text.toLowerCase();
    const speakerId = block.speakerId || 'narrator';

    for (const form of allForms) {
      const formLower = form.toLowerCase();
      let searchFrom = 0;

      while (true) {
        const idx = textLower.indexOf(formLower, searchFrom);
        if (idx < 0) break;
        searchFrom = idx + formLower.length;

        variantCounts[form] = (variantCounts[form] || 0) + 1;

        // Track speaker → forms
        if (!speakerFormMap[speakerId]) speakerFormMap[speakerId] = new Set();
        speakerFormMap[speakerId].add(form);

        occurrences.push({
          blockId: block.id,
          startOffset: idx,
          endOffset: idx + form.length,
          matchedForm: form,
          speakerId,
          blockType: block.type || 'narration',
          sceneIndex: blockSceneMap.get(block.id) ?? 0,
          chapterTitle: blockChapterMap.get(block.id),
        });
      }
    }
  }

  // Speaker breakdown
  const charNameMap = new Map(characters.map(c => [c.id, c.name]));
  const speakerBreakdown = Object.entries(speakerFormMap).map(([speakerId, forms]) => ({
    speakerId,
    speakerName: speakerId === 'narrator' ? 'Narrator' : (charNameMap.get(speakerId) || speakerId),
    forms: Array.from(forms),
  }));

  // Consistency score: what % of occurrences use the primary term
  const totalCount = Object.values(variantCounts).reduce((a, b) => a + b, 0);
  const primaryCount = variantCounts[primaryTerm] || 0;
  const consistencyScore = totalCount > 0 ? Math.round((primaryCount / totalCount) * 100) : 100;

  return {
    primaryTerm,
    totalCount,
    variantCounts,
    speakerBreakdown,
    consistencyScore,
    llmComment: '',
    occurrences,
    precomputed: false,
  };
}

// ── Precompute all terms (background, after extraction) ──

export async function precomputeAllTerms(
  stencilTerms: { primaryTerm: string; variants: { text: string }[] }[],
  blocks: ContentBlock[],
  characters: { id: string; name: string }[],
  scenes?: { title: string; blocks: ContentBlock[] }[],
): Promise<void> {
  // Step 1: Compute local analysis for all terms (instant)
  for (const term of stencilTerms) {
    const variants = term.variants.map(v => v.text);
    const analysis = computeLocalAnalysis(
      term.primaryTerm,
      variants,
      blocks,
      characters,
      scenes,
    );
    analysis.precomputed = true;
    setCachedAnalysis(term.primaryTerm, analysis);
  }

  // Step 2: Generate LLM comments in parallel (batches of 3)
  const BATCH_SIZE = 3;
  const terms = stencilTerms.filter(t => {
    const cached = getCachedAnalysis(t.primaryTerm);
    return cached && cached.totalCount > 0;
  });

  for (let i = 0; i < terms.length; i += BATCH_SIZE) {
    const batch = terms.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
      batch.map(async (term) => {
        try {
          const cached = getCachedAnalysis(term.primaryTerm);
          if (!cached) return;

          // Gather sample blocks for context
          const sampleBlocks = cached.occurrences
            .slice(0, 8)
            .map(occ => {
              const block = blocks.find(b => b.id === occ.blockId);
              return block?.text || '';
            })
            .filter(Boolean);

          const comment = await generateStencilComment(
            term.primaryTerm,
            cached.variantCounts,
            cached.speakerBreakdown,
            sampleBlocks,
          );

          // Update cache with LLM comment
          setCachedAnalysis(term.primaryTerm, {
            ...cached,
            llmComment: comment,
          });
        } catch (err) {
          console.warn(`[stencil-cache] LLM comment failed for "${term.primaryTerm}":`, err);
        }
      }),
    );
  }

}
