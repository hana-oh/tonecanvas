/**
 * InlineDiff — Changes shown directly above their position.
 *
 * Layout per line:
 *            [제안1]              [제안2]
 *   원문단어1 취소선단어 원문단어3 취소선단어 원문단어5  [✓][✗]
 *
 * Accept/Reject buttons appear on the right side of the block.
 */

import React, { memo, useMemo } from 'react';
import { Check, X } from 'lucide-react';
import { alignWords, tokenize } from '../../lib/word-align';

function parseRGBA(rgba: string): { r: number; g: number; b: number } {
  const m = rgba.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3] };
  return { r: 180, g: 160, b: 130 };
}

const WC_ORIG = {
  color: '#9e6b5a',
  line: 'rgba(180, 120, 100, 0.55)',
};

interface InlineDiffProps {
  originalText: string;
  newText: string;
  onAccept?: () => void;
  onReject?: () => void;
  brushColor?: string;
}

interface LinePairProps {
  origLine: string;
  newLine: string;
  bc: {
    suggestBg: string;
    suggestColor: string;
  };
}

const CHANGE_STACK_STYLE: React.CSSProperties = {
  position: 'relative',
  display: 'inline-flex',
  flexDirection: 'column',
  alignItems: 'center',
  justifyContent: 'flex-end',
  verticalAlign: 'bottom',
};

const SUGGESTION_STYLE = (bc: LinePairProps['bc']): React.CSSProperties => ({
  background: bc.suggestBg,
  color: bc.suggestColor,
  padding: '1px 4px',
  borderRadius: 4,
  fontSize: '0.85em',
  fontWeight: 500,
  marginBottom: 1,
  whiteSpace: 'nowrap',
  boxShadow: 'none', // Removed for softer watercolor feel
  lineHeight: 1.2,
  backdropFilter: 'blur(2px)', // Soft watercolor blur
});

const BASELINE_SLOT_STYLE: React.CSSProperties = {
  minHeight: '1.45em',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  lineHeight: 1.6,
};

/** Render one line with suggestions above changed words */
const LinePair: React.FC<LinePairProps> = memo(({ origLine, newLine, bc }) => {
  const pairs = useMemo(() => {
    const wordsA = tokenize(origLine);
    const wordsB = tokenize(newLine);
    return alignWords(wordsA, wordsB);
  }, [origLine, newLine]);

  const hasChanges = pairs.some(p => p.type !== 'keep');

  // If no changes, just show original
  if (!hasChanges) {
    return (
      <div style={{ lineHeight: 1.6, marginBottom: 1 }}>
        {origLine || '\u00A0'}
      </div>
    );
  }

  // Build inline content with suggestions above changed words
  const content = pairs.map((pair, i) => {
    const spacer = i < pairs.length - 1 ? ' ' : '';

    if (pair.type === 'keep') {
      return <span key={i}>{pair.wordA}{spacer}</span>;
    }

    if (pair.type === 'delete') {
      // Deleted word - strikethrough, no suggestion above
      return (
        <span
          key={i}
          style={{
            color: WC_ORIG.color,
            textDecoration: 'line-through',
            textDecorationColor: WC_ORIG.line,
            textDecorationThickness: '1.5px',
            opacity: 0.85,
          }}
        >
          {pair.wordA}{spacer}
        </span>
      );
    }

    if (pair.type === 'insert') {
      // Inserted word - show suggestion with insertion marker below
      return (
        <span
          key={i}
          style={{
            ...CHANGE_STACK_STYLE,
            marginRight: spacer ? '0.26ch' : 0,
          }}
        >
          {/* Suggestion above */}
          <span style={SUGGESTION_STYLE(bc)}>
            {pair.wordB}
          </span>
          <span style={BASELINE_SLOT_STYLE}>
            <span style={{ color: bc.suggestColor, opacity: 0.6, fontSize: '0.9em', lineHeight: 1 }}>
              ‸
            </span>
          </span>
        </span>
      );
    }

    // Replace - show suggestion above, original with strikethrough below
    return (
      <span
        key={i}
        style={{
          ...CHANGE_STACK_STYLE,
          marginRight: spacer ? '0.26ch' : 0,
        }}
      >
        {/* Suggestion above */}
        <span style={SUGGESTION_STYLE(bc)}>
          {pair.wordB}
        </span>
        <span style={BASELINE_SLOT_STYLE}>
          <span
            style={{
              color: WC_ORIG.color,
              textDecoration: 'line-through',
              textDecorationColor: WC_ORIG.line,
              textDecorationThickness: '1.5px',
              opacity: 0.85,
            }}
          >
            {pair.wordA}
          </span>
        </span>
      </span>
    );
  });

  return (
    <div
      style={{
        lineHeight: 1.6,
        marginBottom: 1,
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'flex-end',
        gap: '0 2px',
      }}
    >
      {content}
    </div>
  );
});

export const InlineDiff: React.FC<InlineDiffProps> = memo(({
  originalText,
  newText,
  onAccept,
  onReject,
  brushColor,
}) => {
  if (originalText === newText) {
    return <span>{newText}</span>;
  }

  const bc = useMemo(() => {
    if (!brushColor) {
      return {
        suggestBg: 'rgba(140, 200, 160, 0.15)',
        suggestColor: '#2d5a3d',
        acceptBorder: 'rgba(90, 170, 110, 0.5)',
        acceptIcon: '#4a7c5c',
      };
    }
    const { r, g, b } = parseRGBA(brushColor);
    return {
      suggestBg: `rgba(${r}, ${g}, ${b}, 0.18)`, // Reduced from 0.35 to 0.18 for lighter watercolor feel
      suggestColor: `rgb(${Math.round(r * 0.5)}, ${Math.round(g * 0.5)}, ${Math.round(b * 0.5)})`, // Slightly lighter text
      acceptBorder: `rgba(${r}, ${g}, ${b}, 0.4)`,
      acceptIcon: `rgb(${Math.round(r * 0.6)}, ${Math.round(g * 0.6)}, ${Math.round(b * 0.6)})`,
    };
  }, [brushColor]);

  // Split by newlines
  const origLines = originalText.split('\n');
  const newLines = newText.split('\n');

  // Align lines
  const maxLines = Math.max(origLines.length, newLines.length);
  const linePairs: Array<{ orig: string; new: string }> = [];
  for (let i = 0; i < maxLines; i++) {
    linePairs.push({
      orig: origLines[i] ?? '',
      new: newLines[i] ?? '',
    });
  }

  return (
    <div>
      {linePairs.map((pair, i) => (
        <LinePair
          key={i}
          origLine={pair.orig}
          newLine={pair.new}
          bc={bc}
        />
      ))}
    </div>
  );
});

/** @deprecated */
export const DiffActions: React.FC<{
  onAccept: () => void;
  onReject: () => void;
}> = memo(() => null);

export default InlineDiff;
