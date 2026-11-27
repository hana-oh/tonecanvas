/**
 * Stencil Search — LLM-based similar term finder for glossary management.
 *
 * Given a selected term and all text blocks, uses OpenAI to find
 * similar words/expressions (variant spellings, abbreviations, typos, etc.)
 */

import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

const SEARCH_MODEL = 'gpt-5.4-mini-2026-03-17';

export interface SimilarTermResult {
  term: string;
  reason: string;
}

/**
 * Find similar terms/expressions in the text that may refer to the same concept.
 * Returns a list of variant forms found in the text.
 */
export async function findSimilarTerms(
  selectedTerm: string,
  allText: string,
): Promise<SimilarTermResult[]> {
  const client = getOpenAIClient();

  // Truncate text if too long
  const maxLen = 12000;
  const text = allText.length > maxLen ? allText.slice(0, maxLen) + '\n...(truncated)' : allText;

  const stream = await client.chat.completions.create({
    model: SEARCH_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are a terminology consistency analyzer for novels/texts. Given a selected term and the full text, find ALL variant forms, alternate spellings, abbreviations, typos, or related expressions that refer to the same entity or concept.

Focus on:
- Character name variants (e.g., "철수" vs "김철수" vs "철수야")
- Honorific/title differences (e.g., "선생님" vs "김선생" vs "선생")
- Abbreviations or shortened forms
- Typos or inconsistent spellings
- Translated variants if the text is multilingual

Return JSON: { "results": [{ "term": "variant found in text", "reason": "brief explanation" }] }
Only include terms that ACTUALLY APPEAR in the provided text. Do NOT invent terms.
If no variants found, return { "results": [] }.`,
      },
      {
        role: 'user',
        content: `Selected term: "${selectedTerm}"

Text to search:
${text}`,
      },
    ],
    response_format: { type: 'json_object' },
    temperature: 0,
    stream: true,
  });

  let raw = '';
  for await (const chunk of stream) {
    raw += chunk.choices[0]?.delta?.content || '';
  }
  raw = raw.trim() || '{}';
  try {
    const parsed = JSON.parse(raw);
    const results = parsed.results ?? [];
    // Filter out the exact selected term and validate results exist in text
    return results
      .filter((r: SimilarTermResult) =>
        r.term &&
        r.term.toLowerCase() !== selectedTerm.toLowerCase() &&
        allText.toLowerCase().includes(r.term.toLowerCase())
      );
  } catch {
    console.warn('Failed to parse stencil search results:', raw);
    return [];
  }
}
