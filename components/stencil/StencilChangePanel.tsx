/**
 * StencilChangePanel — replacement picker shown during review.
 *
 * Shows saved variants, AI suggestions, and custom input
 * without requiring an extra "replace" step first.
 */

import React, { useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';

interface Props {
  registeredVariants: string[];
  suggestions: { text: string; reason: string }[] | null;
  suggestionsLoading: boolean;
  termColor: string;
  onSelect: (text: string) => void;
}

export const StencilChangePanel: React.FC<Props> = ({
  registeredVariants,
  suggestions,
  suggestionsLoading,
  termColor,
  onSelect,
}) => {
  const [customText, setCustomText] = useState('');
  const neutralChipBg = 'rgba(240, 235, 228, 0.9)';
  const neutralChipText = '#5f574d';
  const chipBase: React.CSSProperties = {
    padding: '4px 8px',
    borderRadius: 6,
    fontSize: 12,
    lineHeight: 1.15,
    fontWeight: 500,
  };
  const replacementOptions = useMemo(() => {
    const ordered: string[] = [];
    const seen = new Set<string>();

    const pushOption = (value: string) => {
      const trimmed = value.trim();
      if (!trimmed) return;
      const key = trimmed.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      ordered.push(trimmed);
    };

    registeredVariants.forEach(pushOption);
    (suggestions ?? []).forEach(s => pushOption(s.text));

    return ordered;
  }, [registeredVariants, suggestions]);

  return (
    <div style={{
      marginTop: 8,
      padding: '8px 0 0',
      borderTop: '1px solid rgba(120,113,108,0.08)',
    }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
        marginBottom: replacementOptions.length > 0 ? 7 : 6,
        padding: '0 2px',
      }}>
        <div style={{
          fontSize: 12,
          color: '#78716c',
          fontWeight: 600,
        }}>
          Replace with
        </div>
        {suggestionsLoading && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            fontSize: 12,
            color: '#a8a29e',
          }}>
            <Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} />
            <span>Finding more</span>
          </div>
        )}
      </div>

      {replacementOptions.length > 0 && (
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: 6,
          marginBottom: 8,
          padding: '0 2px',
        }}>
          {replacementOptions.map(option => (
            <HoverItem key={option} onClick={() => onSelect(option)} color={termColor}>
              <span style={{ fontWeight: 500, color: 'inherit' }}>{option}</span>
            </HoverItem>
          ))}
        </div>
      )}

      {!suggestionsLoading && replacementOptions.length === 0 && (
        <div style={{
          marginBottom: 8,
          marginLeft: 2,
          marginRight: 2,
          fontSize: 12,
          lineHeight: 1.2,
          color: '#a8a29e',
        }}>
          No suggestions yet.
        </div>
      )}

      <div style={{
        display: 'flex',
        gap: 4,
        padding: '0 2px',
        alignItems: 'stretch',
      }}>
        <input
          type="text"
          value={customText}
          onChange={e => setCustomText(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter' && customText.trim()) {
              onSelect(customText.trim());
              setCustomText('');
            }
            if (e.key === 'Escape') {
              setCustomText('');
              e.currentTarget.blur();
            }
          }}
          placeholder="New form"
          style={{
            flex: 1,
            minWidth: 0,
            padding: '4px 8px',
            fontSize: 12,
            border: '1px solid rgba(214,211,209,0.95)',
            borderRadius: 6,
            outline: 'none',
            background: 'rgba(255,255,255,0.72)',
            color: '#44403c',
          }}
        />
        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (customText.trim()) {
              onSelect(customText.trim());
              setCustomText('');
            }
          }}
          disabled={!customText.trim()}
          style={{
            ...chipBase,
            flexShrink: 0,
            minWidth: 42,
            background: customText.trim() ? termColor : 'rgba(231,229,228,0.9)',
            color: customText.trim() ? '#fff' : '#a8a29e',
            border: '1px solid transparent',
            cursor: customText.trim() ? 'pointer' : 'default',
          }}
        >
          Add
        </button>
      </div>
    </div>
  );
};

// ── Hover item helper ──

const HoverItem: React.FC<{ onClick: () => void; color: string; children: React.ReactNode }> = ({ onClick, color, children }) => {
  const [hovered, setHovered] = useState(false);
  const neutralChipBg = 'rgba(240, 235, 228, 0.9)';
  const neutralChipText = '#5f574d';
  return (
    <button
      type="button"
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        padding: '4px 8px',
        borderRadius: 6,
        cursor: 'pointer',
        fontSize: 12,
        lineHeight: 1.2,
        background: hovered ? `${color}14` : neutralChipBg,
        border: 'none',
        transition: 'background 0.1s',
        display: 'flex',
        alignItems: 'center',
        gap: 5,
        color: neutralChipText,
      }}
    >
      {children}
    </button>
  );
};
