/**
 * Tone Rewrite API — rewrites text passages to match a target tone.
 * Uses gpt-5-nano for fast response (speed-critical brush interaction).
 */

import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import type { ComposedPrompt, PromptExample } from '../store/consistencyLayerStore';
import type { NarrativePerspective } from '../constants/narrativeBrushes';

const REWRITE_MODEL = 'gpt-5.4-nano-2026-03-17';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

export interface ToneRewriteRequest {
  blocks: { id: string; text: string; speakerId: string | null }[];
  targetTone: ToneValues;
  contextBefore: string[];
  contextAfter: string[];
  composedPrompt?: ComposedPrompt;
  /** When true, each block.text is a partial text range, not a full block.
   *  The prompt tells the LLM to return only the rewritten text content
   *  without any tags, IDs, or metadata wrapping. */
  isTextRange?: boolean;
  /** Narrative perspective shift — triggers pronoun/voice conversion */
  perspectiveShift?: {
    from: NarrativePerspective;
    to: NarrativePerspective;
  };
}

export interface ToneRewriteResult {
  rewrites: { id: string; originalText: string; rewrittenText: string }[];
}

export interface TonePreviewRewriteRequest {
  text: string;
  speakerId: string | null;
  targetTone: ToneValues;
  contextBefore?: string[];
  contextAfter?: string[];
  composedPrompt?: ComposedPrompt;
  exemplarExamples?: PromptExample[];
  previewNotes?: string[];
}

const SYSTEM_PROMPT = `You are a precise tone-adjustment specialist. Your job is to rewrite text to EXACTLY match the target tone values.

## CRITICAL RULES:

1. **PRESERVE ORIGINAL LANGUAGE**: You MUST rewrite in the SAME language as the original text.
   - If original is in English → rewrite in English
   - If original is in Korean (한국어) → rewrite in Korean
   - If original is in Japanese (日本語) → rewrite in Japanese
   - NEVER translate or change the language

2. **YOU MUST CHANGE THE TEXT**: If the target tone differs from neutral (0.5), you MUST modify words, expressions, and style accordingly. Returning unchanged text is WRONG.

## TONE AXES (0.0-1.0 scale, 0.5 = neutral)

Each axis has 5 levels. Apply the EXACT level based on the value:

### WARMTH (emotional temperature)
- 0.0-0.2: ICY — 냉담한, 무감정한 ("그랬군." / "알겠다." / cold, detached)
- 0.3-0.4: COOL — 거리감 있는, 사무적인 ("그렇구나." / "확인했어." / reserved)
- 0.5: NEUTRAL — 평범한 ("그래." / "응." / neither warm nor cold)
- 0.6-0.7: WARM — 친근한, 다정한 ("그렇구나~" / "응, 알겠어!" / friendly, kind)
- 0.8-1.0: HOT — 애정 넘치는, 다정다감 ("정말? 대박이다!" / "와, 좋겠다~" / affectionate, caring)

### FORMALITY (speech level)
- 0.0-0.2: VERY CASUAL — 반말, 축약 ("그래" / "뭐해" / "가자" / informal)
- 0.3-0.4: CASUAL — 부드러운 반말 ("그래요" / "괜찮아" / soft informal)
- 0.5: NEUTRAL — 해요체 ("그래요" / "했어요" / polite but not stiff)
- 0.6-0.7: FORMAL — 존댓말 ("그렇습니다" / "했습니다" / respectful)
- 0.8-1.0: VERY FORMAL — 격식체, 합쇼체 ("그러하십니다" / "하셨습니다" / honorific)

### DIRECTNESS (communication style)
- 0.0-0.2: VERY INDIRECT — 돌려말하기 ("혹시... 그런 게 아닐까 싶어서요" / hints, suggestions)
- 0.3-0.4: INDIRECT — 완곡 표현 ("그럴 수도 있지 않을까요?" / softened)
- 0.5: NEUTRAL — 보통 ("그런 것 같아요" / balanced)
- 0.6-0.7: DIRECT — 명확하게 ("그거야" / "맞아요" / clear, straightforward)
- 0.8-1.0: VERY DIRECT — 단도직입 ("그거잖아" / "당연하지" / blunt, assertive)

### INTENSITY (emotional strength)
- 0.0-0.2: VERY MILD — 담담한, 무덤덤한 ("그랬어." / "음." / understated)
- 0.3-0.4: MILD — 차분한 ("그렇네." / "알겠어." / calm)
- 0.5: NEUTRAL — 보통 ("그래." / "응.")
- 0.6-0.7: STRONG — 감정이 실린 ("정말!" / "진짜야?" / emphatic)
- 0.8-1.0: VERY STRONG — 격앙된, 강렬한 ("대박!!" / "완전 최고야!!" / passionate, exclamatory)

### CERTAINTY (confidence level)
- 0.0-0.2: VERY UNCERTAIN — "아마도..." / "글쎄..." / "모르겠지만..." (doubtful)
- 0.3-0.4: UNCERTAIN — "~인 것 같아" / "~일지도" (hedging)
- 0.5: NEUTRAL — "~인 듯해" / "~겠지"
- 0.6-0.7: CERTAIN — "~이야" / "분명히" (confident)
- 0.8-1.0: VERY CERTAIN — "확실해" / "틀림없어" / "당연하지" (absolute)

### POLITENESS (respect level)
- 0.0-0.2: RUDE — 무례한, 퉁명스러운 ("뭐?" / "알아서 해" / dismissive)
- 0.3-0.4: CURT — 건조한 ("그래" / "됐어" / short, impersonal)
- 0.5: NEUTRAL — 평범한 예의 ("네" / "알겠어요")
- 0.6-0.7: POLITE — 공손한 ("네, 알겠습니다" / "감사합니다" / courteous)
- 0.8-1.0: VERY POLITE — 극존칭 ("정말 감사드립니다" / "죄송합니다만..." / deferential)

### HUMOR (playfulness)
- 0.0-0.2: GRAVE — 진지한, 엄숙한 (serious, no levity)
- 0.3-0.4: SERIOUS — 무거운 (solemn)
- 0.5: NEUTRAL — 보통
- 0.6-0.7: LIGHT — 가벼운, 유쾌한 (cheerful, light-hearted)
- 0.8-1.0: PLAYFUL — 장난스러운, 위트있는 ("ㅋㅋ" / "~라니까요~" / witty, joking)

### COMPLEXITY (language sophistication)
- 0.0-0.2: VERY SIMPLE — 짧고 단순한 문장 (short, plain)
- 0.3-0.4: SIMPLE — 쉬운 표현 (easy words)
- 0.5: NEUTRAL — 보통
- 0.6-0.7: COMPLEX — 세련된 표현 (nuanced, varied vocabulary)
- 0.8-1.0: VERY COMPLEX — 문학적, 정교한 (elaborate, sophisticated)

## EXAMPLES OF SUBTLE CHANGES (0.4 vs 0.5 vs 0.6)

### Korean Examples:
Original (warmth=0.5): "그래, 알겠어."
- warmth=0.4: "응, 알겠어." (slightly cooler, more neutral)
- warmth=0.6: "그래~ 알겠어!" (slightly warmer, friendlier)

Original (formality=0.5): "했어요."
- formality=0.4: "했어." (slightly more casual)
- formality=0.6: "했습니다." (slightly more formal)

Original (intensity=0.5): "좋아."
- intensity=0.4: "괜찮아." (milder)
- intensity=0.6: "좋아!" (more emphatic)

### English Examples:
Original (warmth=0.5): "I see."
- warmth=0.4: "I see." (neutral acknowledgment)
- warmth=0.6: "Oh, I see!" (friendlier, more engaged)

Original (formality=0.5): "Thanks."
- formality=0.4: "Thanks!" (casual)
- formality=0.6: "Thank you." (more formal)

Original (directness=0.5): "Maybe we could try that."
- directness=0.3: "Perhaps we might consider that approach?" (indirect)
- directness=0.7: "Let's try that." (direct)

Original (politeness=0.5): "Could you help?"
- politeness=0.3: "Help me with this." (less polite)
- politeness=0.7: "Would you mind helping me, please?" (more polite)

## RULES
1. **LANGUAGE PRESERVATION (HIGHEST PRIORITY)**: Rewrite in the SAME language as the original. NEVER translate.
2. Rewrite ONLY text inside <rewrite> tags
3. Output must have EXACTLY same number of entries as input
4. "rewrittenText" = prose only, NO [id] or (speaker) prefixes
5. Preserve proper nouns, names, places
6. **CRITICAL — PUNCTUATION & QUOTES (HIGHEST PRIORITY)**:
   - **DIALOGUE DETECTION**: If the original text is dialogue (wrapped in any quotation marks), YOUR REWRITE MUST ALSO BE DIALOGUE with the SAME quotation marks.
   - If the original starts with " or " and ends with " or ", your rewrite MUST start and end with the EXACT same quote characters.
   - If the original starts with ' and ends with ', preserve single quotes.
   - If the original uses 「」or 『』, preserve those exactly.
   - NEVER drop quotation marks — this is a critical error that changes text type from dialogue to narration.
   - NEVER change " to " or vice versa — preserve the exact quote character used.
   - Ending punctuation (. ! ? …) MUST be preserved exactly.
   - Example: Original: "안녕하세요." → Rewrite: "안녕!" (quotes preserved) NOT 안녕! (quotes missing)
6. For Korean: adjust 반말/존댓말/합쇼체 based on formality+politeness
7. Return ONLY JSON: {"rewrites":[{"id":"…","rewrittenText":"…"}]}`;

export async function rewriteWithTone(req: ToneRewriteRequest): Promise<ToneRewriteResult> {
  const client = getOpenAIClient();

  // Build final system prompt with consistency layer instructions
  let finalSystemPrompt = SYSTEM_PROMPT;

  if (req.composedPrompt) {
    const { systemInstructions, examples, activeTerms } = req.composedPrompt;

    if (systemInstructions.length > 0) {
      finalSystemPrompt += '\n\n## CRITICAL CHARACTER CONSISTENCY RULES (HIGHEST PRIORITY):\n';
      finalSystemPrompt += `캐릭터의 말투 설정이 톤 슬라이더보다 우선합니다. 아래 규칙을 반드시 따르세요:

1. **말투/어미 고정**: 캐릭터가 반말(~했어, ~해, ~야)을 쓴다면, formality 슬라이더가 높아져도 반말을 유지하세요. 존댓말(~습니다, ~요)로 바꾸지 마세요.
2. **Formality 재해석**: 반말 캐릭터의 formality가 높으면, 반말 내에서 더 정중한 표현을 사용하세요:
   - 높은 formality + 반말 = "그래" → "그렇지", "알았어" → "알겠어", "뭐야" → "뭐지"
   - 어휘 선택과 표현의 세련됨으로 격식을 표현하되, 어미(-어/-아, -지, -네)는 유지
3. **호칭 유지**: 캐릭터 설정에 정의된 호칭(예: "오빠", "언니", "선배")은 절대 변경하지 마세요.
4. **1인칭/2인칭 유지**: 설정된 1인칭(나/저/오빠), 2인칭(너/자네/당신)을 그대로 사용하세요.

예시:
- 반말 캐릭터 + formality=0.8 → "그래" → "그렇지" (O), "그렇습니다" (X)
- 존댓말 캐릭터 + formality=0.2 → "했습니다" → "했어요" (O), "했어" (X, 캐릭터 설정과 다름)

`;
      finalSystemPrompt += 'ADDITIONAL CHARACTER/LAYER INSTRUCTIONS:\n';
      finalSystemPrompt += systemInstructions
        .map((inst, i) => `${i + 1}. ${inst}`)
        .join('\n');
    }

    if (activeTerms.length > 0) {
      finalSystemPrompt += '\n\nTERMINOLOGY CONSISTENCY RULES:\n';
      finalSystemPrompt += activeTerms
        .map(t => {
          const vars = t.variants.length > 0 ? ` (variants: ${t.variants.join(', ')})` : '';
          return `- Use "${t.primary}" consistently${vars}`;
        })
        .join('\n');
    }

    if (examples.length > 0) {
      finalSystemPrompt += '\n\nEXAMPLES:\n';
      finalSystemPrompt += examples
        .map(ex => {
          let s = `Before: ${ex.before}\nAfter: ${ex.after}`;
          if (ex.note) s += `\nNote: ${ex.note}`;
          return s;
        })
        .join('\n\n');
    }
  }

  // Perspective shift instructions
  if (req.perspectiveShift) {
    const { from, to } = req.perspectiveShift;
    const perspectiveLabels: Record<NarrativePerspective, string> = {
      first_person_protagonist: '1인칭 주인공 시점 ("나는/내가" + 직접 감정 체험, 주관적 묘사)',
      first_person_observer: '1인칭 관찰자 시점 ("나는" + 타인 관찰, 제한된 내면 접근)',
      omniscient_author: '전지적 작가 시점 (모든 인물 내면 묘사 가능, "~했다" 서술)',
      third_person_observer: '3인칭 관찰자 시점 (외부 관찰만, 내면 접근 불가, "그는/그녀는")',
    };
    finalSystemPrompt += `\n\nPERSPECTIVE: ${perspectiveLabels[from]} → ${perspectiveLabels[to]}
Change pronouns/verb endings accordingly. Preserve all events and meaning.`;
  }

  // Text-range mode: the text may be a partial excerpt from a sentence.
  // Reinforce that any punctuation within the excerpt must be preserved exactly.
  if (req.isTextRange) {
    finalSystemPrompt += `\n\nTEXT-RANGE MODE: The text in <rewrite> is a partial excerpt from a longer sentence. Rewrite ONLY the given text portion. If the excerpt contains any punctuation marks (., !, ?, …, ,, ;, :, quotes, brackets, etc.), you MUST preserve them in the exact same positions in your output.`;
  }

  // Helper to describe tone level
  const describeLevel = (axis: string, value: number): string => {
    const labels: Record<string, string[]> = {
      warmth: ['icy', 'cool', 'neutral', 'warm', 'hot'],
      formality: ['very-casual', 'casual', 'neutral', 'formal', 'very-formal'],
      directness: ['very-indirect', 'indirect', 'neutral', 'direct', 'very-direct'],
      intensity: ['very-mild', 'mild', 'neutral', 'strong', 'very-strong'],
      certainty: ['very-uncertain', 'uncertain', 'neutral', 'certain', 'very-certain'],
      politeness: ['rude', 'curt', 'neutral', 'polite', 'very-polite'],
      humor: ['grave', 'serious', 'neutral', 'light', 'playful'],
      complexity: ['very-simple', 'simple', 'neutral', 'complex', 'very-complex'],
    };
    const idx = value <= 0.2 ? 0 : value <= 0.4 ? 1 : value <= 0.6 ? 2 : value <= 0.8 ? 3 : 4;
    return labels[axis]?.[idx] || 'neutral';
  };

  // Always include all axes for precise control, with level descriptions
  const toneEntries = Object.entries(req.targetTone)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => {
      const val = v as number;
      const level = describeLevel(k, val);
      // Only add level tag if not neutral
      if (Math.abs(val - 0.5) > 0.05) {
        return `${k}:${val.toFixed(2)}[${level}]`;
      }
      return `${k}:${val.toFixed(2)}`;
    });
  const toneDesc = toneEntries.join(', ');

  // Build compact user prompt — context limited to 1 sentence each, clearly separated
  const ctxBefore = req.contextBefore.length > 0 ? req.contextBefore.slice(-1)[0] : '';
  const ctxAfter = req.contextAfter.length > 0 ? req.contextAfter[0] : '';

  const blocksSection = req.blocks.map(b =>
    req.isTextRange
      ? `[${b.id}] ${b.text}`
      : `[${b.id}] (${b.speakerId || 'narrator'}) ${b.text}`
  ).join('\n');

  // Highlight which axes deviate from neutral
  const deviatingAxes = Object.entries(req.targetTone)
    .filter(([, v]) => Math.abs((v as number) - 0.5) > 0.05)
    .map(([k, v]) => `${k}=${describeLevel(k, v as number)}`);

  const emphasisNote = deviatingAxes.length > 0
    ? `\nFOCUS ON: ${deviatingAxes.join(', ')} — these differ from neutral and MUST be reflected in your rewrite.`
    : '';

  let userPrompt = `Tone: {${toneDesc}}${emphasisNote}\n`;
  if (ctxBefore) userPrompt += `<context position="before">${ctxBefore}</context>\n`;
  userPrompt += `<rewrite>\n${blocksSection}\n</rewrite>\n`;
  if (ctxAfter) userPrompt += `<context position="after">${ctxAfter}</context>\n`;
  userPrompt += `CRITICAL: Each rewritten text MUST end with the EXACT same punctuation mark as the original. If the original ends with "." the rewrite must end with ".". If it ends with "!" or "?" or "…", preserve that exactly. Never drop or change ending punctuation.\nReturn JSON: {"rewrites":[{"id":"…","rewrittenText":"…"}]}`;

  const stream = await client.chat.completions.create({
    model: REWRITE_MODEL,
    messages: [
      { role: 'system', content: finalSystemPrompt },
      { role: 'user', content: userPrompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0,
    stream: true,
  });

  let raw = '';
  for await (const chunk of stream) {
    raw += chunk.choices[0]?.delta?.content || '';
  }

  const cleaned = raw.trim().replace(/```json\n?|\n?```/g, '').trim();
  const parsed = JSON.parse(cleaned);

  const rawRewrites = Array.isArray(parsed)
    ? parsed
    : (parsed.rewrites || []);

  // Post-process: strip any leaked block IDs or speaker labels from rewrittenText
  const rewrites = rawRewrites.map((rw: { id: string; rewrittenText: string }) => {
    if (!rw.rewrittenText) return rw;

    let text = rw.rewrittenText
      .replace(/^\s*\[[\w\-:.]+\]\s*/, '')   // strip leading [block_id]
      .replace(/^\s*\([\w\-:.]+\)\s*/, '')    // strip leading (speaker)
      .replace(/<\/?rewrite>/gi, '')          // strip <rewrite> tags
      .replace(/<\/?[a-z_]+>/gi, '')          // strip any other XML-like tags
      .replace(/\[변경[^\]]*\]/g, '')         // strip [변경...] markers
      .replace(/\[수정[^\]]*\]/g, '')         // strip [수정...] markers
      .replace(/\[제안[^\]]*\]/g, '')         // strip [제안...] markers
      .trim();

    // Restore dropped quotation marks from original (CRITICAL for dialogue preservation)
    const orig = req.blocks.find(b => b.id === rw.id)?.text ?? '';
    const origTrimmed = orig.trim();

    // Check common quote pairs: various quotation mark styles
    // Order matters: check smart quotes first, then straight quotes
    const quotePairs: [string, string][] = [
      ['"', '"'],   // Smart double quotes (Korean standard)
      ['"', '"'],   // Straight double quotes
      ["'", "'"],   // Smart single quotes
      ["'", "'"],   // Straight single quotes
      ['「', '」'],  // Japanese-style quotes
      ['『', '』'],  // Japanese-style double quotes
      ['《', '》'],  // Guillemets
      ['〈', '〉'],  // Angle brackets
    ];

    for (const [open, close] of quotePairs) {
      const origStartsWithQuote = origTrimmed.startsWith(open);
      const origEndsWithQuote = origTrimmed.endsWith(close) ||
        // Handle cases like "안녕." where punctuation is inside quotes
        (origTrimmed.length > 1 && origTrimmed[origTrimmed.length - 2] === close);

      if (origStartsWithQuote || origEndsWithQuote) {
        // Original was dialogue — ensure rewrite preserves quotes
        if (origStartsWithQuote && !text.startsWith(open)) {
          text = open + text;
        }
        if (origTrimmed.endsWith(close) && !text.endsWith(close)) {
          // Check if punctuation needs to be inside or outside quotes
          const lastChar = text[text.length - 1];
          if (['.', '!', '?', '…'].includes(lastChar)) {
            text = text.slice(0, -1) + close + lastChar;
          } else {
            text = text + close;
          }
        } else if (origTrimmed.length > 1 && origTrimmed[origTrimmed.length - 2] === close) {
          // Punctuation was outside quotes in original: "text".
          const lastChar = text[text.length - 1];
          if (!text.includes(close)) {
            if (['.', '!', '?', '…'].includes(lastChar)) {
              text = text.slice(0, -1) + close + lastChar;
            } else {
              text = text + close;
            }
          }
        }
        break;
      }
    }

    return { ...rw, rewrittenText: text };
  });

  return { rewrites };
}

export async function rewritePreviewWithTone(req: TonePreviewRewriteRequest): Promise<string> {
  const previewPrompt: ComposedPrompt = {
    systemInstructions: [
      'This is a tone-preview rewrite for a fixed anchor sentence.',
      'Preserve the core meaning and situation exactly while rewriting naturally for the target tone.',
      'Use the provided examples as single-axis reference controls. Combine their signals into one fluent sentence; do not splice phrases together.',
      ...(req.previewNotes ?? []),
      ...(req.composedPrompt?.systemInstructions ?? []),
    ],
    examples: [
      ...(req.composedPrompt?.examples ?? []),
      ...(req.exemplarExamples ?? []),
    ],
    activeTerms: req.composedPrompt?.activeTerms ?? [],
  };

  const result = await rewriteWithTone({
    blocks: [{ id: 'preview-anchor', text: req.text, speakerId: req.speakerId }],
    targetTone: req.targetTone,
    contextBefore: req.contextBefore ?? [],
    contextAfter: req.contextAfter ?? [],
    composedPrompt: previewPrompt,
  });

  return result.rewrites[0]?.rewrittenText?.trim() || req.text;
}
