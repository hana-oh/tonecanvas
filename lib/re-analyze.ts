import { ContentBlock, Character } from '../types';
import { reAnalyzeWithLLM, clampTone } from './extraction-api';
import type { Tone } from './extraction-types';
import { EXTRACTION_SYSTEM_PROMPT } from './extraction-prompts';

/**
 * 선택된 블록만 앞뒤 컨텍스트와 함께 재분석.
 * Panel A 상단의 [Re-analyze] 버튼 클릭 시 호출.
 *
 * - 블록이 선택되어 있으면: 선택 블록만 재분석
 * - 블록이 선택되어 있지 않으면: 전체 재분석 (caller 측에서 처리)
 */
export async function reAnalyzeBlocks(
  targetIds: string[],
  allBlocks: ContentBlock[],
  characters: Character[],
): Promise<ContentBlock[]> {
  if (targetIds.length === 0) return allBlocks;

  const targets = allBlocks.filter(b => targetIds.includes(b.id));
  if (targets.length === 0) return allBlocks;

  // 앞뒤 3블록 컨텍스트
  const allIds = allBlocks.map(b => b.id);
  const firstIdx = allIds.indexOf(targets[0].id);
  const lastIdx = allIds.indexOf(targets[targets.length - 1].id);
  const ctxStart = Math.max(0, firstIdx - 3);
  const ctxEnd = Math.min(allBlocks.length - 1, lastIdx + 3);
  const context = allBlocks.slice(ctxStart, ctxEnd + 1);

  const targetIdSet = new Set(targetIds);

  const prompt = `Re-analyze tone for the marked passages. Use surrounding context for accuracy.

The 8 tone axes (each 0.0–1.0):
- directness: indirect/roundabout (0) ↔ direct/blunt (1)
- warmth: cold/detached (0) ↔ warm/affectionate (1)
- humor: serious/somber (0) ↔ witty/comedic (1)
- politeness: rude/blunt (0) ↔ polite/considerate (1)
- formality: informal/casual (0) ↔ formal/official (1)
- certainty: uncertain/hesitant (0) ↔ certain/assertive (1)
- complexity: simple/plain (0) ↔ complex/layered (1)
- intensity: calm/muted (0) ↔ intense/passionate (1)

⚠ Score axes independently. They are orthogonal.
⚠ toneReasoning: cite specific words/patterns as evidence.

<characters>
${characters.map(c => `- ${c.id}: ${c.name}`).join('\n')}
</characters>

<passage>
${context.map(b =>
  targetIdSet.has(b.id)
    ? `>>> [${b.speakerId || 'narrator'}] ${b.text} <<<`
    : `[${b.speakerId || 'narrator'}] ${b.text}`
).join('\n\n')}
</passage>

Re-analyze ONLY the >>> marked <<< passages.

Respond with ONLY a JSON object containing an "updates" array:
{
  "updates": [
    {
      "text": "exact text of marked passage",
      "speaker": "character_id",
      "type": "dialogue|narration|thought",
      "tone": { "directness": 0.5, "warmth": 0.5, "humor": 0.2, "politeness": 0.5, "formality": 0.5, "certainty": 0.5, "complexity": 0.3, "intensity": 0.5 },
      "toneReasoning": "specific evidence per axis"
    }
  ]
}`;

  const updates = await reAnalyzeWithLLM(prompt);

  return allBlocks.map(b => {
    if (!targetIdSet.has(b.id)) return b;

    const update = updates.find((u: any) => {
      if (!u.text) return false;
      // Match by exact text or fuzzy
      return u.text === b.text || b.text.includes(u.text) || u.text.includes(b.text);
    });

    if (!update) return b;

    const newTone = clampTone(update.tone);
    return {
      ...b,
      attributes: {
        ...b.attributes,
        extractedTone: newTone,
        tone: toneLabel(newTone),
        analysis: {
          ...(b.attributes.analysis || { tone: '', relation: '', intent: '' }),
          intent: update.toneReasoning || '',
        },
        // Store original tone before re-analysis
        originalExtractedTone: b.attributes.extractedTone || undefined,
      },
    };
  });
}

function toneLabel(tone: Tone): string {
  if (tone.intensity > 0.7 && tone.directness > 0.7) return 'aggressive';
  if (tone.humor > 0.5) return 'humorous';
  if (tone.formality > 0.7) return 'formal';
  if (tone.warmth > 0.7) return 'warm';
  if (tone.politeness > 0.7) return 'gentle';
  if (tone.formality < 0.3) return 'casual';
  if (tone.certainty > 0.7) return 'assertive';
  return 'neutral';
}
