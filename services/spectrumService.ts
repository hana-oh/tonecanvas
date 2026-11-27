/**
 * Spectrum Service — Generate tone-shifted text variations via LLM.
 *
 * Two modes:
 *   1. Single-axis:  5 variations along one axis (formality, politeness, etc.)
 *   2. Combined:     5 variations interpolating between a source tone and target tone
 *
 * Uses the same OpenAI/Gemini dual-provider pattern from geminiService.ts.
 */

import { getOpenAIKey } from '../lib/api-key';
import OpenAI from 'openai';
import { GoogleGenAI } from '@google/genai';

type AIProvider = 'openai' | 'gemini';

const AI_PROVIDER: AIProvider = (import.meta.env.VITE_AI_PROVIDER as AIProvider) || 'openai';
const OPENAI_MODEL_DEFAULT = import.meta.env.VITE_OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17';
const OPENAI_MODEL_FAST = 'gpt-5.4-nano-2026-03-17';
const GEMINI_MODEL = 'gemini-3-flash-preview';

const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error('OpenAI API Key missing');
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

const getGeminiClient = () => {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) throw new Error('Gemini API Key missing');
  return new GoogleGenAI({ apiKey });
};

// ── Types ──

export type ToneAxis = 'formality' | 'politeness' | 'humor' | 'directness' | 'warmth' | 'certainty' | 'complexity' | 'intensity';

export interface ToneTarget {
  formality: number;      // 0-1
  politeness: number;     // 0-1
  humor: number;          // 0-1
  directness?: number;
  warmth?: number;
  certainty?: number;
  complexity?: number;
  intensity?: number;
}

export interface SpectrumResult {
  axis: ToneAxis;
  texts: string[];
}

export interface CombinedSpectrumResult {
  texts: string[];
  sourceTone: ToneTarget;
  targetTone: ToneTarget;
}

// ── Helpers ──

function toneDescription(tone: ToneTarget): string {
  const parts: string[] = [];
  if (tone.formality > 0.6) parts.push('formal');
  else if (tone.formality < 0.4) parts.push('informal/casual');
  if (tone.politeness > 0.6) parts.push('polite');
  else if (tone.politeness < 0.4) parts.push('blunt/rude');
  if (tone.humor > 0.6) parts.push('humorous/witty');
  else if (tone.humor < 0.4) parts.push('serious');
  if ((tone.directness ?? 0.5) > 0.6) parts.push('direct');
  else if ((tone.directness ?? 0.5) < 0.4) parts.push('indirect');
  if ((tone.warmth ?? 0.5) > 0.6) parts.push('warm');
  else if ((tone.warmth ?? 0.5) < 0.4) parts.push('cold');
  if ((tone.intensity ?? 0.5) > 0.6) parts.push('intense');
  else if ((tone.intensity ?? 0.5) < 0.4) parts.push('calm');
  return parts.length > 0 ? parts.join(', ') : 'neutral';
}

async function callLLM(prompt: string): Promise<string[]> {
  if (AI_PROVIDER === 'openai') {
    const client = getOpenAIClient();
    const stream = await client.chat.completions.create({
      model: OPENAI_MODEL_FAST,
      messages: [{ role: 'user', content: prompt }],
      response_format: { type: 'json_object' },
      temperature: 0,
      stream: true,
    });
    let content = '';
    for await (const chunk of stream) {
      content += chunk.choices[0]?.delta?.content || '';
    }
    const data = JSON.parse(content || '{"texts":[]}');
    return data.texts || (data.text ? [data.text] : []);
  } else {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
    });
    const data = JSON.parse(response.text ?? '{"texts":[]}');
    return data.texts || (data.text ? [data.text] : []);
  }
}

function ensureTexts(texts: string[], fallback: string, count: number): string[] {
  while (texts.length < count) texts.push(fallback);
  return texts.slice(0, count);
}

// ── Single-axis spectrum ──

const AXIS_LABELS: Record<ToneAxis, [string, string]> = {
  formality:      ['very informal / slang-heavy', 'very formal / professional'],
  politeness:     ['blunt / impolite / rude',     'very polite / respectful'],
  humor:          ['dead serious / somber',        'very humorous / witty'],
  directness:     ['indirect / roundabout',        'direct / blunt'],
  warmth:         ['cold / detached',              'warm / affectionate'],
  certainty:      ['uncertain / hesitant',         'certain / assertive'],
  complexity:     ['simple / plain',               'complex / layered'],
  intensity:      ['calm / muted',                 'intense / passionate'],
};

export async function generateToneSpectrum(
  text: string,
  speakerName: string,
  axis: ToneAxis,
): Promise<SpectrumResult> {
  const [lowLabel, highLabel] = AXIS_LABELS[axis];

  const prompt = `Rewrite this line in 3 variations from "${lowLabel}" to "${highLabel}".
Speaker: ${speakerName || 'narrator'}
Line: "${text}"
Return JSON: {"texts":["low","mid","high"]}`;

  try {
    const texts = await callLLM(prompt);
    return { axis, texts: ensureTexts(texts, text, 3) };
  } catch (err) {
    console.error('[spectrumService] Failed:', err);
    return { axis, texts: [text, text, text] };
  }
}

// ── Combined tone spectrum ──

export async function generateCombinedSpectrum(
  text: string,
  speakerName: string,
  sourceTone: ToneTarget,
  targetTone: ToneTarget,
): Promise<CombinedSpectrumResult> {
  const tgtDesc = toneDescription(targetTone);

  // Only include axes that actually differ
  const axisDiffs = [
    ['formality', sourceTone.formality, targetTone.formality],
    ['politeness', sourceTone.politeness, targetTone.politeness],
    ['humor', sourceTone.humor, targetTone.humor],
    ['directness', sourceTone.directness ?? 0.5, targetTone.directness ?? 0.5],
    ['warmth', sourceTone.warmth ?? 0.5, targetTone.warmth ?? 0.5],
    ['certainty', sourceTone.certainty ?? 0.5, targetTone.certainty ?? 0.5],
    ['complexity', sourceTone.complexity ?? 0.5, targetTone.complexity ?? 0.5],
    ['intensity', sourceTone.intensity ?? 0.5, targetTone.intensity ?? 0.5],
  ].filter(([, s, t]) => Math.abs((s as number) - (t as number)) > 0.05)
   .map(([n, s, t]) => `${n}:${((s as number) * 100).toFixed(0)}→${((t as number) * 100).toFixed(0)}`)
   .join(', ');

  // Request just 1 rewrite at target tone — local blendFactor handles interpolation
  const prompt = `Rewrite to target tone. Keep unchanged words identical.
Speaker: ${speakerName || 'narrator'}
Line: "${text}"
Target: ${tgtDesc} (${axisDiffs})
Return JSON: {"text":"rewritten_line"}`;

  try {
    const texts = await callLLM(prompt);
    const rewrite = (texts[0] || text).trim();
    // Return [original, rewrite] — computeMorphState interpolates between them
    return { texts: [text, rewrite], sourceTone, targetTone };
  } catch (err) {
    console.error('[spectrumService] Combined spectrum failed:', err);
    return { texts: [text, text], sourceTone, targetTone };
  }
}
