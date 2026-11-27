/**
 * StencilBlockNavigator — Phase 2 popup content.
 *
 * Block-by-block review with navigation
 * and always-visible replacement choices.
 */

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import type { StencilOccurrence } from '../../lib/stencil-analysis-cache';
import { StencilChangePanel } from './StencilChangePanel';

interface Props {
  occurrences: StencilOccurrence[];
  currentIndex: number;
  reviewResults: Record<number, 'accept' | 'change' | 'skip'>;
  termColor: string;
  variants: string[];
  changeSuggestions: { text: string; reason: string }[] | null;
  changeSuggestionsLoading: boolean;
  characters: { id: string; name: string }[];
}

export const StencilBlockNavigator: React.FC<Props> = ({
  occurrences,
  currentIndex,
  reviewResults,
  termColor,
  variants,
  changeSuggestions,
  changeSuggestionsLoading,
  characters,
}) => {
  const navigatePrev = useWatercolorStore(s => s.navigatePrev);
  const navigateNext = useWatercolorStore(s => s.navigateNext);
  const reviewChange = useWatercolorStore(s => s.reviewChange);

  if (occurrences.length === 0) {
    return (
      <div style={{ padding: 16, fontSize: 12, color: '#a8a29e', textAlign: 'center' }}>
        No matching items found.
      </div>
    );
  }

  const current = occurrences[currentIndex];
  if (!current) return null;

  const isNarratorBlock = current.speakerId === 'narrator' || current.speakerId === 'narration';
  const charName = isNarratorBlock
    ? 'Narrator'
    : characters.find(c => c.id === current.speakerId)?.name || current.speakerId;
  const blockTypeLabel = current.blockType === 'dialogue' ? 'Dialogue'
    : current.blockType === 'thought' ? 'Thought'
    : 'Narration';
  const showBlockTypeLabel = !(isNarratorBlock && current.blockType === 'narration');
  const currentResult = reviewResults[currentIndex];
  const neutralChipBg = 'rgba(240, 235, 228, 0.9)';
  const neutralChipText = '#5f574d';

  const chipBase: React.CSSProperties = {
    padding: '4px 10px',
    borderRadius: 6,
    fontSize: 13,
    lineHeight: 1.2,
    fontWeight: 500,
  };

  return (
    <div style={{ padding: '12px 14px 13px', fontSize: 13 }}>
      {/* Navigation header — ← prev  N / total  next → */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
        paddingBottom: 9,
        paddingRight: 18,
        borderBottom: '1px solid rgba(120,113,108,0.1)',
      }}>
        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigatePrev(); }}
          disabled={currentIndex === 0}
          style={{
            display: 'flex', alignItems: 'center', gap: 3,
            background: 'none', border: 'none', padding: '4px 6px',
            cursor: currentIndex > 0 ? 'pointer' : 'default',
            opacity: currentIndex > 0 ? 1 : 0.28,
            color: '#57534e', borderRadius: 5, fontSize: 13, fontWeight: 500,
          }}
        >
          <ChevronLeft size={15} />
          <span>prev</span>
        </button>

        <span style={{ fontSize: 14, fontWeight: 700, color: '#1c1917' }}>
          {currentIndex + 1} / {occurrences.length}
        </span>

        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); navigateNext(); }}
          disabled={currentIndex >= occurrences.length - 1}
          style={{
            display: 'flex', alignItems: 'center', gap: 3,
            background: 'none', border: 'none', padding: '4px 6px',
            cursor: currentIndex < occurrences.length - 1 ? 'pointer' : 'default',
            opacity: currentIndex < occurrences.length - 1 ? 1 : 0.28,
            color: '#57534e', borderRadius: 5, fontSize: 13, fontWeight: 500,
          }}
        >
          <span>next</span>
          <ChevronRight size={15} />
        </button>
      </div>

      {/* Block meta */}
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 6,
        marginBottom: 10,
        fontSize: 13,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#a8a29e', minWidth: 54, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Speaker</span>
          <span style={{
            ...chipBase,
            background: neutralChipBg,
            color: neutralChipText,
            fontSize: 13,
          }}>
            {charName}
          </span>
          {showBlockTypeLabel && (
            <span style={{
              ...chipBase,
              background: neutralChipBg,
              color: neutralChipText,
              fontSize: 13,
            }}>
              {blockTypeLabel}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ color: '#a8a29e', minWidth: 54, fontSize: 11, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Term</span>
          <span style={{
            ...chipBase,
            background: `${termColor}15`,
            border: `1px solid ${termColor}2c`,
            color: termColor,
            fontWeight: 700,
            fontSize: 14,
          }}>
            {current.matchedForm}
          </span>
        </div>
      </div>

      {/* Status indicator for already-reviewed */}
      {currentResult && (
        <div style={{
          ...chipBase,
          marginBottom: 10,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          fontSize: 13,
          fontWeight: 600,
          background: currentResult === 'accept' ? 'rgba(124,141,103,0.12)'
            : currentResult === 'change' ? 'rgba(186,151,120,0.14)'
            : 'rgba(240,235,228,0.92)',
          border: currentResult === 'accept' ? '1px solid rgba(124,141,103,0.24)'
            : currentResult === 'change' ? '1px solid rgba(186,151,120,0.26)'
            : '1px solid rgba(214,211,209,0.92)',
          color: currentResult === 'accept' ? '#728667'
            : currentResult === 'change' ? '#8f7353'
            : '#9b8c7d',
        }}>
          {currentResult === 'accept' ? '✓ Kept'
            : currentResult === 'change' ? '✎ Replaced'
            : '— Passed'}
        </div>
      )}

      {/* Replacement suggestions always visible before committing a change */}
      {!currentResult && (
        <StencilChangePanel
          registeredVariants={variants.filter(v => v.toLowerCase() !== current.matchedForm.toLowerCase())}
          suggestions={changeSuggestions}
          suggestionsLoading={changeSuggestionsLoading}
          termColor={termColor}
          onSelect={(text) => reviewChange(text)}
        />
      )}
    </div>
  );
};
