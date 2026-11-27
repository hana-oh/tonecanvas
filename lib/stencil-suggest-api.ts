/**
 * Stencil Suggest API — LLM-based contextual alternative suggestions
 * for the Change action in Block Navigator.
 *
 * Uses a fast model (nano) for speed-critical interactive use.
 */

import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

const SUGGEST_MODEL = 'gpt-5.4-nano-2026-03-17';

export interface TermSuggestion {
  text: string;
  reason: string;
}

/**
 * Suggest alternative expressions for a term, considering speaker and context.
 * @param termInstruction — optional system instruction from the stencil term's prompt config
 */
export async function suggestAlternatives(
  currentForm: string,
  blockText: string,
  speakerName: string,
  contextBefore: string,
  contextAfter: string,
  registeredVariants: string[],
  termInstruction?: string,
): Promise<TermSuggestion[]> {
  const client = getOpenAIClient();

  let systemContent = `You are a terminology consistency assistant for novel PROOFREADING (검수).
Your job is to help editors find and FIX ERRORS in term usage.

The current text may contain ERRORS that need correction. You must:
1. Analyze the REGISTERED VARIANTS to understand what the CORRECT/STANDARD forms are
2. Determine if the current usage is an error based on context (speaker, situation, register)
3. Suggest the CORRECT form from registered variants

CRITICAL RULES:
- The PRIMARY TERM (첫 번째 등록된 용어) is usually the STANDARD/CORRECT form
- If the current form differs from registered variants, it's likely an ERROR to fix
- ONLY suggest from registered variants - these are the approved correct forms
- Consider WHO is speaking and HOW they should refer to the term
- Example: If "어린왕자" is the standard and text has "어린왕자님", suggest "어린왕자" (removing honorific if context doesn't require it)
- DO NOT suggest the current form back - we want to FIX it, not keep it
- If the current form IS correct, return empty suggestions
- MUST use Korean for Korean text - never suggest English translations`;

  if (termInstruction) {
    systemContent += `\n\nTERM-SPECIFIC INSTRUCTIONS:\n${termInstruction}`;
  }

  systemContent += `\n\nReturn JSON: { "suggestions": [{ "text": "alternative", "reason": "brief reason in Korean" }] }
IMPORTANT: In the "reason" field, use plain text only. DO NOT use any markdown formatting such as **bold**, *italic*, or any other special characters.`;

  const stream = await client.chat.completions.create({
    model: SUGGEST_MODEL,
    messages: [
      { role: 'system', content: systemContent },
      {
        role: 'user',
        content: `현재 표현: "${currentForm}"
화자: ${speakerName}
등록된 변형: ${registeredVariants.length > 0 ? registeredVariants.join(', ') : '없음'}

전후 맥락:
...${contextBefore}
[[ ${currentForm} ]]
${contextAfter}...

블록 전문:
${blockText}`,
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
    return (parsed.suggestions ?? [])
      .filter((s: TermSuggestion) => s.text && s.text.toLowerCase() !== currentForm.toLowerCase())
      .map((s: TermSuggestion) => ({
        text: s.text,
        // **볼드** 마크다운 제거
        reason: (s.reason || '').replace(/\*\*/g, '').replace(/\*/g, ''),
      }));
  } catch {
    console.warn('Failed to parse stencil suggestions:', raw);
    return [];
  }
}
