/**
 * Tone Name API — generates suggested names and prompts for tone presets using GPT.
 */

import OpenAI from 'openai';
import { getOpenAIKey, MISSING_KEY_MESSAGE } from './api-key';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';

const NAME_MODEL = 'gpt-5.4-nano-2026-03-17';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error(MISSING_KEY_MESSAGE);
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

function formatToneValues(tone: ToneValues): string {
  return `- Directness: ${Math.round(tone.directness * 100)}% (0=indirect, 100=direct)
- Warmth: ${Math.round(tone.warmth * 100)}% (0=cold, 100=warm)
- Humor: ${Math.round(tone.humor * 100)}% (0=serious, 100=playful)
- Politeness: ${Math.round(tone.politeness * 100)}% (0=blunt, 100=polite)
- Formality: ${Math.round(tone.formality * 100)}% (0=casual, 100=formal)
- Certainty: ${Math.round(tone.certainty * 100)}% (0=hesitant, 100=assertive)
- Complexity: ${Math.round(tone.complexity * 100)}% (0=simple, 100=complex)
- Intensity: ${Math.round(tone.intensity * 100)}% (0=subtle, 100=intense)`;
}

// ── Full tone profile (name + instruction + examples) ──

export interface ToneProfile {
  name: string;
  systemInstruction: string;
  examples: { before: string; after: string }[];
}

function extractJson(text: string): unknown {
  // Try direct parse first
  try { return JSON.parse(text); } catch { /* continue */ }
  // Extract from markdown code block
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced) { try { return JSON.parse(fenced[1]); } catch { /* continue */ } }
  // Extract first {...} block
  const curly = text.match(/\{[\s\S]*\}/);
  if (curly) { try { return JSON.parse(curly[0]); } catch { /* continue */ } }
  return null;
}

export async function suggestToneProfile(tone: ToneValues): Promise<ToneProfile> {
  try {
    const client = getOpenAIClient();

    const systemPrompt = `You are a creative writing assistant that defines tone presets for fiction writers.

Given tone axis values (0–100%), return a JSON object with exactly these fields:
- "name": A short English name for this tone (2–4 words). Focus on the most distinctive axes (>70% or <30%). Ignore neutral values (40–60%).
- "systemInstruction": One or two English sentences describing how to rewrite dialogue in this tone.
- "examples": Array of 2–3 objects, each with "before" and "after" strings showing the tone shift.

Tone descriptions:
- Directness: how direct vs. indirect the speech is
- Warmth: emotional warmth vs. coldness
- Humor: playful/witty vs. serious
- Politeness: polite vs. blunt
- Formality: formal vs. casual
- Certainty: assertive/confident vs. hesitant
- Intensity: emotionally intense vs. subtle

Good name examples: "Warm Confidence", "Playful Banter", "Firm Authority", "Casual Ease", "Gentle Reserve"

Return ONLY valid JSON. No markdown, no explanation.

Example:
{"name":"Warm Confidence","systemInstruction":"Rewrite with genuine warmth and quiet self-assurance. Keep language direct but inviting.","examples":[{"before":"I think maybe we could try that.","after":"Let's try that — I know it'll work out."},{"before":"Sorry to bother you.","after":"Hey, got a minute? I have something good to share."}]}`;

    const userPrompt = `Tone axis values:\n${formatToneValues(tone)}\n\nReturn JSON:`;

    const response = await client.chat.completions.create({
      model: NAME_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.4,
      max_completion_tokens: 500,
    });

    const raw = response.choices[0]?.message?.content?.trim() ?? '';
    console.log('[tone-name-api] raw response:', raw);

    const parsed = extractJson(raw) as Partial<ToneProfile> | null;

    if (!parsed) {
      console.error('[tone-name-api] Failed to parse JSON from response:', raw);
      return { name: 'Custom Tone', systemInstruction: '', examples: [] };
    }

    const name = (parsed.name ?? 'Custom Tone').replace(/^["']|["']$/g, '').trim();
    const systemInstruction = typeof parsed.systemInstruction === 'string' ? parsed.systemInstruction.trim() : '';
    const examples = Array.isArray(parsed.examples)
      ? parsed.examples.filter((e): e is { before: string; after: string } => !!e?.before && !!e?.after).slice(0, 3)
      : [];

    return { name, systemInstruction, examples };

  } catch (error) {
    console.error('[tone-name-api] Error:', error);
    return { name: 'Custom Tone', systemInstruction: '', examples: [] };
  }
}

// ── Legacy: name-only ──

export async function suggestToneName(tone: ToneValues): Promise<string> {
  const profile = await suggestToneProfile(tone);
  return profile.name;
}
