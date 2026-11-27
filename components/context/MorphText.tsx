/**
 * MorphText — Word-level crossfade rendering.
 *
 * Renders an array of MorphWord objects with per-word opacity,
 * blur, and translateY animations for smooth morphing effect.
 */

import React from 'react';
import type { MorphWord } from '../../lib/text-morph';

interface MorphTextProps {
  words: MorphWord[];
  textColor?: string;
}

export const MorphText: React.FC<MorphTextProps> = ({ words, textColor = '#334155' }) => {
  if (words.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 4px', lineHeight: 1.6 }}>
      {words.map((w, i) => (
        <span
          key={`${i}-${w.text}`}
          style={{
            display: 'inline-block',
            opacity: w.opacity,
            filter: w.blur > 0 ? `blur(${w.blur}px)` : 'none',
            transform: w.translateY !== 0 ? `translateY(${w.translateY}px)` : 'none',
            transition: w.isTransitioning ? 'all 0.15s ease-out' : 'none',
            fontSize: 12,
            color: textColor,
          }}
        >
          {w.text}
        </span>
      ))}
    </div>
  );
};
