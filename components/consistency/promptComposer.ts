/**
 * promptComposer — Composes LLM prompts from active consistency layers.
 *
 * Gathers system instructions, examples, and active terms from all
 * visible layers relevant to the given block, sorted by priority.
 */

import type { ConsistencyLayer, ComposedPrompt, PromptExample } from '../../store/consistencyLayerStore';

/**
 * Compose a prompt for a specific block based on active consistency layers.
 *
 * @param layers - All consistency layers
 * @param speakerId - The speaker of the block (null for narrator)
 * @param blockText - The text content of the block
 * @returns ComposedPrompt with merged instructions, examples, and active terms
 */
export function composePromptForBlock(
  layers: ConsistencyLayer[],
  speakerId: string | null,
  blockText: string,
): ComposedPrompt {
  // Normalize null/undefined speakerId to 'narrator' so the narrator layer always matches narration blocks
  const effectiveSpeakerId = speakerId || 'narrator';

  const instructions: { text: string; priority: number }[] = [];
  const examples: PromptExample[] = [];
  const activeTerms: { primary: string; variants: string[] }[] = [];

  // Filter to enabled layers (enabled = master toggle for prompt inclusion;
  // textVisible only controls block display, not prompt activity)
  const activeLayers = layers
    .filter(l => l.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);

  for (const layer of activeLayers) {
    // Character layers: only apply to blocks by that character
    if (layer.type === 'character' && layer.characterMeta) {
      if (effectiveSpeakerId !== layer.characterMeta.characterId) continue;

      // Include CharacterInfo in the prompt for character-specific settings
      const info = layer.characterMeta.info;
      if (info) {
        const charInfoParts: string[] = [];
        charInfoParts.push(`[캐릭터 "${layer.name}" 말투 설정]`);

        // Detect speech level (반말/존댓말) from sentence endings and description
        let detectedSpeechLevel: 'banmal' | 'jondaenmal' | 'unknown' = 'unknown';
        const endings = info.sentenceEndings?.join(' ') ?? '';
        const desc = info.description ?? '';
        const combined = (endings + ' ' + desc).toLowerCase();

        // Check for 반말 indicators
        const banmalIndicators = ['반말', '~해', '~어', '~야', '~지', '~네', '-해', '-어', '-야', '-지', '-네'];
        const jondaenmalIndicators = ['존댓말', '~요', '~습니다', '~니다', '-요', '-습니다', '-니다', '합쇼체', '해요체'];

        if (banmalIndicators.some(ind => combined.includes(ind)) ||
            combined.includes('존댓말 사용하지') || combined.includes('존댓말 쓰지')) {
          detectedSpeechLevel = 'banmal';
        } else if (jondaenmalIndicators.some(ind => combined.includes(ind))) {
          detectedSpeechLevel = 'jondaenmal';
        }

        // Add explicit speech level if detected
        if (detectedSpeechLevel === 'banmal') {
          charInfoParts.push(`- **말투 레벨: 반말** (formality 슬라이더와 관계없이 반말 어미 유지 필수)`);
        } else if (detectedSpeechLevel === 'jondaenmal') {
          charInfoParts.push(`- **말투 레벨: 존댓말** (formality 슬라이더와 관계없이 존댓말 어미 유지 필수)`);
        }

        if (info.pronouns?.firstPerson?.length) {
          charInfoParts.push(`- 1인칭: ${info.pronouns.firstPerson.join(', ')}`);
        }
        if (info.pronouns?.secondPerson?.length) {
          charInfoParts.push(`- 2인칭: ${info.pronouns.secondPerson.join(', ')}`);
        }
        if (info.sentenceEndings?.length) {
          charInfoParts.push(`- 말투/어미: ${info.sentenceEndings.join(', ')}`);
        }
        if (info.addressingOthers && Object.keys(info.addressingOthers).length > 0) {
          const entries = Object.entries(info.addressingOthers).map(([k, v]) => `${k}→${v}`);
          charInfoParts.push(`- 호칭: ${entries.join(', ')}`);
        }
        if (info.description) {
          charInfoParts.push(`- 캐릭터 특징: ${info.description}`);
        }

        // Only add if we have actual character info
        if (charInfoParts.length > 1) {
          charInfoParts.push('⚠️ 이 캐릭터의 말투 레벨(반말/존댓말)과 호칭은 톤 슬라이더보다 우선합니다.');
          instructions.push({
            text: charInfoParts.join('\n'),
            priority: 1, // High priority for character info
          });
        }
      }
    }

    // Layer-level default prompt
    if (layer.defaultPrompt.enabled && layer.defaultPrompt.systemInstruction.trim()) {
      instructions.push({
        text: layer.defaultPrompt.systemInstruction,
        priority: layer.defaultPrompt.priority,
      });
      examples.push(...layer.defaultPrompt.examples.filter(ex => ex.before && ex.after));
    }

    // Tone chip prompts (all active chips in visible layer contribute)
    for (const chip of layer.toneChips) {
      if (chip.brushPrompt.enabled && chip.brushPrompt.systemInstruction.trim()) {
        instructions.push({
          text: chip.brushPrompt.systemInstruction,
          priority: chip.brushPrompt.priority,
        });
        examples.push(...chip.brushPrompt.examples.filter(ex => ex.before && ex.after));
      }
    }

    // Stencil term prompts (only for terms found in blockText)
    for (const term of layer.stencilTerms) {
      const allForms = [term.primaryTerm, ...term.variants.map(v => v.text)];
      const foundInText = allForms.some(f =>
        blockText.toLowerCase().includes(f.toLowerCase())
      );

      if (foundInText) {
        activeTerms.push({
          primary: term.primaryTerm,
          variants: term.variants.map(v => v.text),
        });

        if (term.termPrompt.enabled && term.termPrompt.systemInstruction.trim()) {
          instructions.push({
            text: term.termPrompt.systemInstruction,
            priority: term.termPrompt.priority,
          });
          examples.push(...term.termPrompt.examples.filter(ex => ex.before && ex.after));
        }
      }
    }
  }

  // Sort instructions by priority (lower number = earlier in composition)
  instructions.sort((a, b) => a.priority - b.priority);

  return {
    systemInstructions: instructions.map(i => i.text),
    examples,
    activeTerms,
  };
}

/**
 * Merge multiple ComposedPrompts (e.g., from different blocks) into one.
 */
export function mergeComposedPrompts(prompts: ComposedPrompt[]): ComposedPrompt {
  const seen = new Set<string>();
  const systemInstructions: string[] = [];
  const examples: PromptExample[] = [];
  const activeTerms: { primary: string; variants: string[] }[] = [];
  const seenTerms = new Set<string>();

  for (const p of prompts) {
    for (const inst of p.systemInstructions) {
      if (!seen.has(inst)) {
        seen.add(inst);
        systemInstructions.push(inst);
      }
    }
    for (const ex of p.examples) {
      const key = `${ex.before}|${ex.after}`;
      if (!seen.has(key)) {
        seen.add(key);
        examples.push(ex);
      }
    }
    for (const t of p.activeTerms) {
      if (!seenTerms.has(t.primary)) {
        seenTerms.add(t.primary);
        activeTerms.push(t);
      }
    }
  }

  return { systemInstructions, examples, activeTerms };
}
