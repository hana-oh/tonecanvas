import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';
import { TextChunk, ExtractedChunk, ExtractedCharacter, ExtractedRelationship, ExtractedGlossaryTerm, ExtractedStyleNotes, Tone, type NarrativePerspectiveId } from './extraction-types';
import { EXTRACTION_SYSTEM_PROMPT, FIRST_CHUNK_PROMPT, SUBSEQUENT_CHUNK_PROMPT } from './extraction-prompts';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

const EXTRACTION_MODEL = 'gpt-5.4-2026-03-05';

export async function extractChunk(
  chunk: TextChunk,
  knownCharacters: ExtractedCharacter[],
  language: string,
  isFirst: boolean,
): Promise<ExtractedChunk> {
  const client = getOpenAIClient();

  const userPrompt = isFirst
    ? FIRST_CHUNK_PROMPT(chunk.text, language)
    : SUBSEQUENT_CHUNK_PROMPT(chunk.text, knownCharacters, language);

  const response = await client.chat.completions.create({
    model: EXTRACTION_MODEL,
    messages: [
      { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
      { role: 'user', content: userPrompt },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: 65536,
  });

  const choice = response.choices[0];
  const raw = choice?.message?.content?.trim() || '{}';

  if (choice?.finish_reason === 'length') {
    console.warn('[extraction] Response truncated (max_tokens reached)');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    let sanitized = raw
      .replace(/```json\n?|\n?```/g, '')
      .replace(/,\s*}/g, '}')
      .replace(/,\s*]/g, ']')
      .replace(/\/\/.*/g, '')
      .trim();

    // If truncated, try to close open JSON structures
    if (choice?.finish_reason === 'length' && sanitized.length > 10) {
      sanitized = sanitized.replace(/,\s*$/, '');
      let openBraces = 0, openBrackets = 0;
      for (const ch of sanitized) {
        if (ch === '{') openBraces++;
        else if (ch === '}') openBraces--;
        else if (ch === '[') openBrackets++;
        else if (ch === ']') openBrackets--;
      }
      for (let k = 0; k < openBrackets; k++) sanitized += ']';
      for (let k = 0; k < openBraces; k++) sanitized += '}';
    }

    try {
      parsed = JSON.parse(sanitized);
    } catch (e2) {
      console.error('[extraction] Failed to parse response:', raw.slice(0, 300));
      throw e2;
    }
  }

  validate(parsed, chunk.text);

  const characters = isFirst
    ? (parsed.characters ?? [])
    : (parsed.newCharacters ?? []);

  return {
    chunkIndex: chunk.index,
    blocks: (parsed.blocks ?? []).map((b: any) => ({
      type: normalizeType(b.type),
      speaker: normalizeId(b.speaker),
      text: b.text,
      tone: clampTone(b.tone),
      toneReasoning: b.toneReasoning ?? '',
      perspective: normalizePerspective(b.perspective),
    })),
    characters: characters.map((c: any) => ({
      id: normalizeId(c.id),
      name: c.name,
      description: c.description ?? '',
      defaultTone: clampTone(c.defaultTone),
      emoji: typeof c.emoji === 'string' ? c.emoji : undefined,
    })),
    relationships: normalizeRelationships(parsed.relationships),
    glossaryTerms: normalizeGlossaryTerms(parsed.glossaryTerms),
    styleNotes: normalizeStyleNotes(parsed.styleNotes),
  };
}

export async function reAnalyzeWithLLM(
  prompt: string,
): Promise<any[]> {
  const client = getOpenAIClient();

  const response = await client.chat.completions.create({
    model: EXTRACTION_MODEL,
    messages: [
      { role: 'system', content: EXTRACTION_SYSTEM_PROMPT },
      { role: 'user', content: prompt },
    ],
    response_format: { type: 'json_object' },
    max_completion_tokens: 4096,
  });

  const raw = response.choices[0]?.message?.content?.trim() || '{}';
  const cleaned = raw.replace(/```json\n?|\n?```/g, '').trim();
  const parsed = JSON.parse(cleaned);

  // Could be { updates: [...] } or just [...]
  if (Array.isArray(parsed)) return parsed;
  for (const key of Object.keys(parsed)) {
    if (Array.isArray(parsed[key])) return parsed[key];
  }
  return [];
}

const VALID_PERSPECTIVES: NarrativePerspectiveId[] = [
  'first_person_protagonist', 'first_person_observer', 'omniscient_author', 'third_person_observer',
];

function normalizePerspective(p: any): NarrativePerspectiveId | undefined {
  if (typeof p === 'string' && VALID_PERSPECTIVES.includes(p as any)) return p as NarrativePerspectiveId;
  return undefined;
}

function normalizeRelationships(rels: any): ExtractedRelationship[] {
  if (!Array.isArray(rels)) return [];
  return rels
    .filter((r: any) => r && typeof r.source === 'string' && typeof r.target === 'string' && typeof r.label === 'string')
    .map((r: any) => ({
      source: normalizeId(r.source),
      target: normalizeId(r.target),
      label: r.label,
    }));
}

const VALID_CATEGORIES: ExtractedGlossaryTerm['category'][] = [
  'character_name', 'place', 'organization', 'concept', 'item', 'title',
];

function normalizeStyleNotes(notes: any): ExtractedStyleNotes | undefined {
  if (!notes || typeof notes !== 'object') return undefined;
  return {
    narratorStyle: typeof notes.narratorStyle === 'string' ? notes.narratorStyle : '',
    vocabularyNotes: typeof notes.vocabularyNotes === 'string' ? notes.vocabularyNotes : '',
    registerRules: typeof notes.registerRules === 'string' ? notes.registerRules : '',
  };
}

function normalizeGlossaryTerms(terms: any): ExtractedGlossaryTerm[] {
  if (!Array.isArray(terms)) return [];
  return terms
    .filter((t: any) => t && typeof t.term === 'string' && t.term.trim())
    .map((t: any) => ({
      term: t.term.trim(),
      variants: Array.isArray(t.variants) ? t.variants.filter((v: any) => typeof v === 'string') : [],
      characterId: typeof t.characterId === 'string' ? normalizeId(t.characterId) : undefined,
      category: VALID_CATEGORIES.includes(t.category) ? t.category : 'concept',
    }));
}

function normalizeType(type: string): 'dialogue' | 'narration' | 'thought' {
  const t = type?.toLowerCase().trim();
  if (t === 'dialogue' || t === 'dialog') return 'dialogue';
  if (t === 'thought' || t === 'inner_thought') return 'thought';
  return 'narration';
}

function normalizeId(id: string): string {
  return (id ?? 'narrator').toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/_+/g, '_');
}

export function clampTone(tone: any): Tone {
  return {
    directness: clamp(tone?.directness, 0.5),
    warmth: clamp(tone?.warmth, 0.5),
    humor: clamp(tone?.humor, 0.2),
    politeness: clamp(tone?.politeness, 0.5),
    formality: clamp(tone?.formality, 0.5),
    certainty: clamp(tone?.certainty, 0.5),
    complexity: clamp(tone?.complexity, 0.3),
    intensity: clamp(tone?.intensity, 0.5),
  };
}

function clamp(v: any, fallback: number): number {
  const n = Number(v);
  if (isNaN(n)) return fallback;
  return Math.max(0, Math.min(1, n));
}

function validate(parsed: any, originalText: string) {
  if (!Array.isArray(parsed.blocks)) {
    throw new Error('Response missing blocks array');
  }
  // Filter out incomplete blocks (from truncation) that lack text
  parsed.blocks = parsed.blocks.filter((b: any) => b && typeof b.text === 'string' && b.text.length > 0);
  if (parsed.blocks.length === 0) {
    throw new Error('Empty blocks array');
  }
  const extracted = parsed.blocks.map((b: any) => b.text ?? '').join('');
  const originalClean = originalText.replace(/\s+/g, '');
  const extractedClean = extracted.replace(/\s+/g, '');
  const coverage = extractedClean.length / Math.max(1, originalClean.length);
  if (coverage < 0.6) {
    console.warn(`Low extraction coverage: ${(coverage * 100).toFixed(0)}%`);
  }
}
