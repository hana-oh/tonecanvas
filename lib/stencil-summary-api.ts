/**
 * Stencil Summary API — generates LLM natural language comments
 * about term usage patterns.
 *
 * Only the comment is LLM-generated; frequency/speaker data is computed locally.
 */

import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

const COMMENT_MODEL = 'gpt-5.4-mini-2026-03-17';

/**
 * Generate a 1-2 sentence natural language insight about term usage.
 */
export async function generateStencilComment(
  primaryTerm: string,
  variantCounts: Record<string, number>,
  speakerBreakdown: { speakerId: string; speakerName: string; forms: string[] }[],
  sampleBlocks: string[],
): Promise<string> {
  const client = getOpenAIClient();

  const variantSummary = Object.entries(variantCounts)
    .map(([form, count]) => `"${form}": ${count} times`)
    .join(', ');

  const speakerSummary = speakerBreakdown
    .map(s => `${s.speakerName}: ${s.forms.map(f => `"${f}"`).join(', ')}`)
    .join('\n');

  const sampleText = sampleBlocks.slice(0, 5).join('\n---\n');

  const stream = await client.chat.completions.create({
    model: COMMENT_MODEL,
    messages: [
      {
        role: 'system',
        content: `You are a terminology consistency analyzer for novels. Given term usage statistics, write exactly ONE short sentence in English summarizing the key pattern. No more than 20 words. Wrap term names in **double asterisks** for emphasis (e.g. **Alice**). No other markdown.`,
      },
      {
        role: 'user',
        content: `Term: "${primaryTerm}"

Usage frequency:
${variantSummary}

Usage by speaker:
${speakerSummary}

Sample text:
${sampleText}`,
      },
    ],
    max_completion_tokens: 60,
    temperature: 0,
    stream: true,
  });

  let content = '';
  for await (const chunk of stream) {
    content += chunk.choices[0]?.delta?.content || '';
  }
  // 마크다운 포맷팅 제거 (**볼드**, *이탤릭* 등)
  return content.trim().replace(/\*\*/g, '').replace(/\*/g, '');
}
