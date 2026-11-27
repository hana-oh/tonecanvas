/**
 * StencilSummaryCard — Phase 1 popup content.
 *
 * Shows term analysis: header with consistency score, primary term,
 * variants with speaker info, LLM comment, and prominent Navigate button.
 */

import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import type { StencilTermAnalysis } from '../../lib/stencil-analysis-cache';

interface Props {
  summaryData: StencilTermAnalysis | null;
  loading: boolean;
  termColor: string;
  onStartNavigation: () => void;
  onStartFormNavigation: (form: string) => void;
}

/** Parses **bold** markdown into React elements. */
function parseBold(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={i} style={{ fontWeight: 600, color: '#44403c' }}>{part.slice(2, -2)}</strong>;
    }
    return part;
  });
}

/** A single term row: full-width clickable, → on the right. */
const FormRow: React.FC<{
  form: string;
  count: number;
  isPrimary: boolean;
  termColor: string;
  onClick: () => void;
}> = ({ form, count, isPrimary, termColor, onClick }) => {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
      onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClick(); }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        padding: '5px 8px',
        marginLeft: -8,
        marginRight: -8,
        borderRadius: 7,
        cursor: 'pointer',
        background: hovered ? `${termColor}12` : 'transparent',
        transition: 'background 0.12s',
      }}
    >
      {/* Form name */}
      <span style={{
        fontSize: isPrimary ? 15 : 14,
        fontWeight: isPrimary ? 700 : 500,
        color: isPrimary ? termColor : '#2c2825',
        flex: '0 0 auto',
      }}>
        {form}
      </span>

      {/* Count */}
      <span style={{ color: '#a8a09a', fontSize: 13, flex: '0 0 auto' }}>
        ×{count}
      </span>

      {/* Spacer */}
      <span style={{ flex: 1 }} />

      {/* Arrow — always visible, brightens on hover */}
      <span style={{
        fontSize: 14,
        color: hovered ? termColor : '#c8c0b8',
        transition: 'color 0.12s',
        lineHeight: 1,
      }}>
        →
      </span>
    </div>
  );
};

export const StencilSummaryCard: React.FC<Props> = ({
  summaryData,
  loading,
  termColor,
  onStartNavigation,
  onStartFormNavigation,
}) => {
  if (loading && !summaryData) {
    return (
      <div style={{ padding: 20 }}>
        <div style={{ height: 22, background: 'rgba(231,224,214,0.92)', borderRadius: 4, marginBottom: 14, animation: 'shimmer 1.5s infinite' }} />
        <div style={{ height: 14, background: 'rgba(231,224,214,0.92)', borderRadius: 4, width: '80%', marginBottom: 10, animation: 'shimmer 1.5s infinite' }} />
        <div style={{ height: 14, background: 'rgba(231,224,214,0.92)', borderRadius: 4, width: '60%', marginBottom: 10, animation: 'shimmer 1.5s infinite' }} />
        <div style={{ height: 48, background: 'rgba(231,224,214,0.92)', borderRadius: 8, marginTop: 20, animation: 'shimmer 1.5s infinite' }} />
      </div>
    );
  }

  if (!summaryData) return null;

  const { primaryTerm, totalCount, variantCounts, consistencyScore, llmComment } = summaryData;

  const sortedForms = (Object.entries(variantCounts) as [string, number][])
    .sort(([, a], [, b]) => b - a);

  const primaryEntry = sortedForms.find(([f]) => f === primaryTerm);
  const variantEntries = sortedForms.filter(([f]) => f !== primaryTerm);

  const scoreColor = consistencyScore >= 80 ? '#5c7a4e'
    : consistencyScore >= 50 ? '#9b7444'
    : '#ab786f';

  return (
    <div style={{ padding: '14px 16px 14px', fontSize: 13 }}>
      {/* ── Header: term name + consistency score ──
          paddingRight leaves room for the absolute-positioned X button */}
      <div style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        marginBottom: 10,
        paddingBottom: 10,
        paddingRight: 22,
        borderBottom: '1px solid rgba(139,115,85,0.12)',
      }}>
        <span style={{
          fontWeight: 700,
          fontSize: 17,
          color: '#1c1917',
          letterSpacing: '-0.01em',
        }}>
          {primaryTerm}
        </span>
        <span style={{
          fontSize: 12,
          color: '#78716c',
          fontWeight: 500,
          whiteSpace: 'nowrap',
        }}>
          Consistency:{' '}
          <strong style={{ color: scoreColor, fontWeight: 700, fontSize: 13 }}>
            {consistencyScore}/100
          </strong>
        </span>
      </div>

      {/* ── Primary + Variants list ── */}
      <div style={{ marginBottom: 16 }}>
        {/* Primary row */}
        {primaryEntry && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: variantEntries.length > 0 ? 8 : 0,
          }}>
            <span style={{
              color: '#8a8278',
              fontWeight: 700,
              fontSize: 11,
              width: 58,
              flexShrink: 0,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              Primary
            </span>
            <FormRow
              form={primaryEntry[0]}
              count={primaryEntry[1]}
              isPrimary
              termColor={termColor}
              onClick={() => onStartFormNavigation(primaryEntry[0])}
            />
          </div>
        )}

        {/* Variants rows */}
        {variantEntries.map(([form, count], idx) => (
          <div key={form} style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: idx < variantEntries.length - 1 ? 5 : 0,
          }}>
            <span style={{
              color: '#8a8278',
              fontWeight: 700,
              fontSize: 11,
              width: 58,
              flexShrink: 0,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}>
              {idx === 0 ? 'Variants' : ''}
            </span>
            <FormRow
              form={form}
              count={count}
              isPrimary={false}
              termColor={termColor}
              onClick={() => onStartFormNavigation(form)}
            />
          </div>
        ))}
      </div>

      {/* ── LLM comment ── */}
      {llmComment ? (
        <div style={{
          fontSize: 12,
          color: '#78716c',
          lineHeight: 1.45,
          padding: '7px 10px',
          background: 'rgba(248,243,235,0.82)',
          border: '1px solid rgba(155,141,118,0.12)',
          borderRadius: 8,
          marginBottom: 14,
        }}>
          {parseBold(llmComment)}
        </div>
      ) : loading ? (
        <div style={{
          height: 42,
          background: 'rgba(231,224,214,0.92)',
          borderRadius: 8,
          marginBottom: 14,
          animation: 'shimmer 1.5s infinite',
        }} />
      ) : null}

      {/* ── Navigate button — prominent primary CTA ── */}
      <button
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); onStartNavigation(); }}
        disabled={totalCount === 0}
        style={{
          width: '100%',
          padding: '11px 16px',
          background: totalCount > 0
            ? `linear-gradient(180deg, ${termColor}cc 0%, ${termColor}e8 100%)`
            : 'rgba(231,224,214,0.7)',
          border: 'none',
          borderRadius: 10,
          color: totalCount > 0 ? '#fff' : '#a8a29e',
          fontSize: 14,
          fontWeight: 600,
          cursor: totalCount > 0 ? 'pointer' : 'not-allowed',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          transition: 'filter 0.15s, box-shadow 0.15s',
          opacity: totalCount === 0 ? 0.5 : 1,
          boxShadow: totalCount > 0
            ? `0 2px 8px ${termColor}44, 0 1px 2px rgba(0,0,0,0.08)`
            : 'none',
          letterSpacing: '0.01em',
        }}
        onMouseEnter={e => {
          if (totalCount > 0) e.currentTarget.style.filter = 'brightness(1.08)';
        }}
        onMouseLeave={e => {
          e.currentTarget.style.filter = 'none';
        }}
      >
        Navigate all
        <ArrowRight size={16} />
      </button>
    </div>
  );
};
