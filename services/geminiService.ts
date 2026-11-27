
import { getOpenAIKey } from '../lib/api-key';
import { GoogleGenAI, Type } from '@google/genai';
import OpenAI from 'openai';
import { Character, SteeringConfig, Dialogue, Relationship, StoryArc } from '../types';

// ────────────────────────────────────────────────────────────────────────────
// AI Provider Configuration
// ────────────────────────────────────────────────────────────────────────────

type AIProvider = 'openai' | 'gemini';

const AI_PROVIDER: AIProvider = (import.meta.env.VITE_AI_PROVIDER as AIProvider) || 'openai';
const OPENAI_MODEL = import.meta.env.VITE_OPENAI_MODEL || 'gpt-5.4-mini-2026-03-17';
const GEMINI_MODEL = 'gemini-3-flash-preview';

// Helper to get OpenAI client
const getOpenAIClient = () => {
  const apiKey = getOpenAIKey();
  if (!apiKey) throw new Error("OpenAI API Key missing");
  return new OpenAI({ apiKey, baseURL: `${window.location.origin}/openai-proxy/v1`, dangerouslyAllowBrowser: true });
};

// Helper to get Gemini client
const getGeminiClient = () => {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (!apiKey) throw new Error("Gemini API Key missing");
  return new GoogleGenAI({ apiKey });
};

// ────────────────────────────────────────────────────────────────────────────
// 1. Analyze Story Structure (Characters, Relationships, & Arcs)
// ────────────────────────────────────────────────────────────────────────────

export const extractStoryMetadata = async (text: string): Promise<{ characters: Character[], relationships: Relationship[], arcs: StoryArc[] }> => {
  const contextText = text.slice(0, 30000);

  const prompt = `
    Analyze the following novel text.

    Task 1: Identify up to 6 main characters. Include "speechPatterns" (e.g., "Stutters when nervous", "Uses formal language").
    Task 2: Identify key relationships. Include "tension" (0-100) and "dynamics" (short description of their current state).
    Task 3: Analyze the Narrative Structure (Story Arcs).

    Novel Excerpt:
    "${contextText}..."

    Output JSON format:
    {
      "characters": [
         { "id": "c1", "name": "...", "color": "#hex", "traits": ["..."], "summary": "...", "speechPatterns": ["..."] }
      ],
      "relationships": [
         { "source": "c1", "target": "c2", "label": "Rivals", "strength": 5, "tension": 80, "dynamics": "They are competing for...", "color": "#hex" }
      ],
      "arcs": [
         { "id": "a1", "title": "...", "summary": "...", "emotionalArc": "...", "startSceneIndex": 0, "endSceneIndex": 5 }
      ]
    }
  `;

  try {
    if (AI_PROVIDER === 'openai') {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0,
      });

      const data = JSON.parse(response.choices[0]?.message?.content || '{"characters": [], "relationships": [], "arcs": []}');
      return data;
    } else {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              characters: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    name: { type: Type.STRING },
                    color: { type: Type.STRING },
                    traits: { type: Type.ARRAY, items: { type: Type.STRING } },
                    summary: { type: Type.STRING },
                    speechPatterns: { type: Type.ARRAY, items: { type: Type.STRING } }
                  }
                }
              },
              relationships: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    source: { type: Type.STRING },
                    target: { type: Type.STRING },
                    label: { type: Type.STRING },
                    strength: { type: Type.NUMBER },
                    tension: { type: Type.NUMBER },
                    dynamics: { type: Type.STRING },
                    color: { type: Type.STRING },
                  }
                }
              },
              arcs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    title: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    emotionalArc: { type: Type.STRING },
                    startSceneIndex: { type: Type.INTEGER },
                    endSceneIndex: { type: Type.INTEGER },
                  }
                }
              }
            }
          }
        }
      });

      const data = JSON.parse(response.text || '{"characters": [], "relationships": [], "arcs": []}');
      return data;
    }
  } catch (e) {
    console.error("Story Metadata Extraction Failed", e);
    return { characters: [], relationships: [], arcs: [] };
  }
};

// ────────────────────────────────────────────────────────────────────────────
// 2. Analyze Single Dialogue
// ────────────────────────────────────────────────────────────────────────────

export const analyzeDialogueConsistency = async (
  dialogue: string,
  character: Character,
  context: string
): Promise<{ score: number; tags: string[]; reason: string }> => {
  const prompt = `
    Analyze the following dialogue line for character consistency.
    Character: ${character.name} (${character.traits.join(', ')}).
    Context: ${character.summary}
    Recent Plot: ${context}

    Line: "${dialogue}"

    Return JSON with:
    - score (0-100, integer)
    - tags (array of strings, e.g. ["Defensive", "Out of Character"])
    - reason (short explanation)
  `;

  try {
    if (AI_PROVIDER === 'openai') {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0,
      });

      return JSON.parse(response.choices[0]?.message?.content || '{"score": 85, "tags": ["Analysis Failed"], "reason": "Could not connect to AI."}');
    } else {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              score: { type: Type.INTEGER },
              tags: { type: Type.ARRAY, items: { type: Type.STRING } },
              reason: { type: Type.STRING }
            }
          }
        }
      });

      return JSON.parse(response.text || '{"score": 85, "tags": ["Analysis Failed"], "reason": "Could not connect to AI."}');
    }
  } catch (e) {
    console.error("Dialogue Consistency Analysis Failed", e);
    return { score: 85, tags: ['Analysis Failed'], reason: "Could not connect to AI." };
  }
};

// ────────────────────────────────────────────────────────────────────────────
// 3. Steer Dialogue (Tone Brush Core)
// ────────────────────────────────────────────────────────────────────────────

export const steerDialogue = async (
  originalDialogue: Dialogue,
  character: Character,
  config: SteeringConfig,
  prevLines: string
): Promise<string> => {
  const prompt = `
    Act as a professional novel editor. Rewrite the dialogue line below to match specific stylistic parameters (Tone Brush).

    Speaker: ${character.name} (Traits: ${character.traits.join(', ')})
    Current Line: "${originalDialogue.text}"
    Context: ${prevLines}

    Target Tone Configuration:
    - Politeness (0-100): ${config.politeness}
    - Directness (0-100): ${config.directness}
    - Calmness (0-100): ${config.calmness}
    - Specific Instruction: ${config.customPrompt}

    Ensure the rewrite maintains the character's core voice but shifts the delivery to match the target tone.
    Return ONLY the rewritten dialogue text string.
  `;

  try {
    if (AI_PROVIDER === 'openai') {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        temperature: 0,
      });

      return response.choices[0]?.message?.content || originalDialogue.text;
    } else {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
      });

      return response.text || originalDialogue.text;
    }
  } catch (e) {
    console.error("Dialogue Steering Failed", e);
    return originalDialogue.text;
  }
};

// ────────────────────────────────────────────────────────────────────────────
// 4. Batch Rewrite for Character Persona Change
// ────────────────────────────────────────────────────────────────────────────

export const batchRewriteCharacterDialogues = async (
  dialogues: { id: string, text: string }[],
  character: Character,
  newTraits: string[],
  mood: string,
  sceneSummary: string
): Promise<{ id: string, text: string }[]> => {
  const prompt = `
    You are an expert novel editor using a "Tone Brush" tool.
    I need to rewrite a batch of dialogues spoken by "${character.name}" to apply a consistent tone shift.

    Original Character Summary: ${character.summary}

    TARGET TONE / PERSONA:
    - Traits to emphasize: ${newTraits.join(', ')}
    - Current Mood/Attitude: ${mood}

    Scene Context: ${sceneSummary}

    Input Dialogues (JSON):
    ${JSON.stringify(dialogues)}

    Task:
    Rewrite each dialogue text to reflect the TARGET TONE while keeping the plot meaning intact.

    Output JSON:
    [
        { "id": "...", "text": "Rewritten text..." }
    ]
  `;

  try {
    if (AI_PROVIDER === 'openai') {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0,
      });

      const content = response.choices[0]?.message?.content || '{"dialogues": []}';
      const parsed = JSON.parse(content);
      // OpenAI returns a JSON object — extract the array regardless of key name
      if (Array.isArray(parsed)) return parsed;
      // Look for any array-valued property
      for (const key of Object.keys(parsed)) {
        if (Array.isArray(parsed[key])) return parsed[key];
      }
      return [];
    } else {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                text: { type: Type.STRING }
              }
            }
          }
        }
      });

      return JSON.parse(response.text || '[]');
    }
  } catch (e) {
    console.error("Batch Rewrite Failed", e);
    return [];
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 5. Analyze Tone from Text (for Eyedropper Tool)
// ────────────────────────────────────────────────────────────────────────────

export const analyzeToneFromText = async (
  text: string,
  character: Character
): Promise<{ formality: number; emotion: number; intensity: number; color: string }> => {
  const prompt = `
    You are a tone analysis expert. Analyze the following dialogue line and extract its tone parameters.

    Speaker: ${character.name} (Traits: ${character.traits.join(', ')})
    Dialogue: "${text}"

    Analyze the tone on three axes (0-100 scale):
    1. Formality: 0 = Very Casual/Informal, 100 = Very Formal/Professional
    2. Emotion: 0 = Cold/Detached, 100 = Warm/Emotional
    3. Intensity: 0 = Restrained/Subtle, 100 = Explosive/Dramatic

    Return JSON with:
    - formality (0-100, integer)
    - emotion (0-100, integer)
    - intensity (0-100, integer)
  `;

  try {
    let data: { formality: number; emotion: number; intensity: number };

    if (AI_PROVIDER === 'openai') {
      const client = getOpenAIClient();
      const response = await client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        temperature: 0,
      });

      data = JSON.parse(response.choices[0]?.message?.content || '{"formality": 50, "emotion": 50, "intensity": 50}');
    } else {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              formality: { type: Type.INTEGER },
              emotion: { type: Type.INTEGER },
              intensity: { type: Type.INTEGER }
            }
          }
        }
      });

      data = JSON.parse(response.text || '{"formality": 50, "emotion": 50, "intensity": 50}');
    }

    // Convert tone parameters to RGB color
    const r = Math.round((data.formality / 100) * 255);
    const g = Math.round((data.emotion / 100) * 255);
    const b = Math.round((data.intensity / 100) * 255);
    const color = `#${[r, g, b].map(x => x.toString(16).padStart(2, '0')).join('')}`;

    return {
      formality: data.formality,
      emotion: data.emotion,
      intensity: data.intensity,
      color
    };
  } catch (e) {
    console.error("Tone Analysis Failed", e);
    return {
      formality: 50,
      emotion: 50,
      intensity: 50,
      color: '#808080'
    };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// 6. Extract Dialogues and Inner Thoughts from Text (LLM-based)
// ────────────────────────────────────────────────────────────────────────────

export interface ExtractedDialogue {
  text: string;
  speaker: string; // Character name or "서술자" for narrator
  type: 'dialogue' | 'inner_thought' | 'narration';
  lineNumber: number;
  context: string; // Surrounding text for context
}

export const extractDialoguesWithLLM = async (
  novelText: string,
  characters: Character[]
): Promise<ExtractedDialogue[]> => {
  // Split into chunks if text is too long
  const maxChunkSize = 8000;
  const chunks: string[] = [];

  if (novelText.length > maxChunkSize) {
    const lines = novelText.split('\n');
    let currentChunk = '';

    for (const line of lines) {
      if (currentChunk.length + line.length > maxChunkSize && currentChunk.length > 0) {
        chunks.push(currentChunk);
        currentChunk = line;
      } else {
        currentChunk += (currentChunk ? '\n' : '') + line;
      }
    }

    if (currentChunk) chunks.push(currentChunk);
  } else {
    chunks.push(novelText);
  }

  const characterNames = characters.map(c => c.name).join(', ');
  const allExtractions: ExtractedDialogue[] = [];

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];

    const prompt = `
      You are an expert at analyzing Korean novels. Extract ALL dialogues and inner thoughts from the following text.

      **Characters in this novel:** ${characterNames}

      **Instructions:**
      1. Extract ALL quoted dialogues ("...") and identify the speaker
      2. Extract inner thoughts and internal monologues (often in narration, marked by phrases like "생각했다", "떠올렸다", etc.)
      3. For each line, identify:
         - The exact text
         - Who is speaking (use full character name, or "서술자" for narrator)
         - Type: "dialogue", "inner_thought", or "narration"
         - Brief context (who said it in what situation)

      **Text to analyze:**
      ${chunk}

      Return a JSON array of extracted dialogues. For example:
      [
        {
          "text": "죄, 죄송해요....",
          "speaker": "지우",
          "type": "dialogue",
          "context": "지우가 어머니에게 사과하며"
        },
        {
          "text": "내 탓이 아니다",
          "speaker": "지우",
          "type": "inner_thought",
          "context": "지우의 속마음, 반론하고 싶지만 참음"
        }
      ]
    `;

    try {
      if (AI_PROVIDER === 'openai') {
        const client = getOpenAIClient();
        const response = await client.chat.completions.create({
          model: OPENAI_MODEL,
          messages: [{ role: 'user', content: prompt }],
          response_format: { type: 'json_object' },
          temperature: 0,
        });

        const content = response.choices[0]?.message?.content || '{"dialogues": []}';
        const parsed = JSON.parse(content);
        const dialogues = parsed.dialogues || parsed.extractions || parsed;

        if (Array.isArray(dialogues)) {
          allExtractions.push(...dialogues.map((d: any, idx: number) => ({
            text: d.text || '',
            speaker: d.speaker || '서술자',
            type: d.type || 'dialogue',
            lineNumber: i * 100 + idx,
            context: d.context || ''
          })));
        }
      } else {
        const ai = getGeminiClient();
        const response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          }
        });

        const data = JSON.parse(response.text || '{"dialogues": []}');
        const dialogues = data.dialogues || data.extractions || data;

        if (Array.isArray(dialogues)) {
          allExtractions.push(...dialogues.map((d: any, idx: number) => ({
            text: d.text || '',
            speaker: d.speaker || '서술자',
            type: d.type || 'dialogue',
            lineNumber: i * 100 + idx,
            context: d.context || ''
          })));
        }
      }
    } catch (e) {
      console.error(`Failed to extract dialogues from chunk ${i}:`, e);
    }
  }

  return allExtractions;
}
