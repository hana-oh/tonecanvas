import React, { useMemo } from 'react';
import { RenderElementProps } from 'slate-react';
import { DialogueElement } from '../slateTypes';
import { useStore } from '../../../store';
import { hexToHSL } from '../../../utils/ribbonColors';
import { Character, ContentBlock } from '../../../types';

// ── Hue blending on the color wheel (shortest path) ──

function blendHue(hueA: number, hueB: number, ratio: number): number {
  let diff = hueB - hueA;
  if (diff > 180) diff -= 360;
  if (diff < -180) diff += 360;
  return (hueA + diff * ratio + 360) % 360;
}

// ── Detect listener from adjacent blocks ──

function findListener(
  blockId: string,
  blocks: ContentBlock[],
  characters: Character[]
): Character | null {
  const idx = blocks.findIndex(b => b.id === blockId);
  if (idx < 0) return null;
  const currentSpeaker = blocks[idx].speakerId;
  // Search nearby blocks for a different speaker
  for (const offset of [-1, 1, -2, 2]) {
    const neighbor = blocks[idx + offset];
    if (
      neighbor &&
      neighbor.type === 'dialogue' &&
      neighbor.speakerId &&
      neighbor.speakerId !== currentSpeaker
    ) {
      return characters.find(c => c.id === neighbor.speakerId) || null;
    }
  }
  return null;
}

// ── Compute highlight background style ──

function getDialogueHighlight(
  speaker: Character,
  listener: Character | null,
  attributes: DialogueElement['attributes'],
  alphaBoost: number
): React.CSSProperties {
  const [speakerHue, speakerSat] = hexToHSL(speaker.color);
  const intensity = attributes.intensity ?? 5;
  const toneIntensity = intensity / 10;
  const consistency = (attributes.consistencyScore ?? 80) / 100;
  const saturation = 30 + toneIntensity * 40;
  const baseAlpha = (0.12 + consistency * 0.18) * alphaBoost;

  if (listener) {
    const [listenerHue] = hexToHSL(listener.color);
    const speakerColor = `hsla(${speakerHue}, ${saturation}%, 65%, ${baseAlpha})`;
    const blendedHue = blendHue(speakerHue, listenerHue, 0.25);
    const blendedColor = `hsla(${blendedHue}, ${saturation}%, 65%, ${baseAlpha * 0.7})`;

    return {
      background: `linear-gradient(90deg, ${speakerColor} 0%, ${speakerColor} 60%, ${blendedColor} 100%)`,
    };
  }

  return {
    background: `hsla(${speakerHue}, ${25 + toneIntensity * 30}%, 70%, ${0.15 * alphaBoost})`,
  };
}

// ── CSS variables for wave animation ──

function getWaveVars(speaker: Character): Record<string, string> {
  const [hue] = hexToHSL(speaker.color);
  return {
    '--speaker-color-alpha': `hsla(${hue}, 55%, 65%, 0.25)`,
    '--speaker-color-alpha-light': `hsla(${hue}, 55%, 75%, 0.15)`,
    '--speaker-color-border': `hsla(${hue}, 60%, 55%, 0.5)`,
  };
}

// Stable empty array for selector fallback
const EMPTY_BLOCKS: never[] = [];

// ── Component ──

export function DialogueBlock({
  attributes: slateAttrs,
  children,
  element,
}: RenderElementProps & { element: DialogueElement }) {
  const characters = useStore(s => s.novel.characters);
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const blocks = scene?.blocks ?? EMPTY_BLOCKS;
  const selectedIds = useStore(s => s.selectedDialogueIds);
  const processingIds = useStore(s => s.processingBlockIds);

  const speaker = useMemo(
    () => characters.find(c => c.id === element.speakerId) || null,
    [characters, element.speakerId]
  );

  const listener = useMemo(
    () => (speaker ? findListener(element.blockId, blocks, characters) : null),
    [speaker, element.blockId, blocks, characters]
  );

  const isSelected = selectedIds.includes(element.blockId);
  const isProcessing = processingIds.includes(element.blockId);
  const selectedIndex = isSelected ? selectedIds.indexOf(element.blockId) : -1;

  // Read CSS variable for alpha boost (set by zoom system on parent)
  const alphaBoost = 1; // Will be overridden by CSS calc at runtime

  const highlightStyle = speaker
    ? getDialogueHighlight(speaker, listener, element.attributes, alphaBoost)
    : {};

  const waveVars = speaker ? getWaveVars(speaker) : {};

  return (
    <span
      {...slateAttrs}
      data-block-id={element.blockId}
      data-block-type="dialogue"
      data-speaker-id={element.speakerId || ''}
      className={[
        'dialogue-block',
        isSelected ? 'dialogue-selected' : '',
        isProcessing ? 'dialogue-processing' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        ...highlightStyle,
        ...waveVars,
        '--wave-delay': isSelected ? `${selectedIndex * 0.15}s` : '0s',
        display: 'inline',
        borderRadius: 'var(--highlight-border-radius, 3px)',
        padding: '1px 2px',
        minHeight: 'var(--dialogue-min-height, 0px)',
        transition: 'background 0.3s ease, border-radius 0.3s ease, padding 0.3s ease',
        position: 'relative',
      } as React.CSSProperties}
    >
      {children}
    </span>
  );
}
