/**
 * StencilNavigationSummary — end-of-navigation summary.
 *
 * Shows keep/replace/pass counts and save actions.
 */

import React, { useMemo } from 'react';
import { Check, RefreshCw, SkipForward, Save } from 'lucide-react';
import type { StencilPopupState } from '../watercolor/lib/watercolorStore';

interface Props {
  popup: StencilPopupState;
  termColor: string;
  onSaveToLayer: () => void;
  onClose: () => void;
}

export const StencilNavigationSummary: React.FC<Props> = ({
  popup,
  termColor,
  onSaveToLayer,
  onClose,
}) => {
  const { reviewResults, occurrences, summaryData } = popup;

  const counts = useMemo(() => {
    let accept = 0, change = 0, skip = 0;
    for (const result of Object.values(reviewResults)) {
      if (result === 'accept') accept++;
      else if (result === 'change') change++;
      else if (result === 'skip') skip++;
    }
    return { accept, change, skip, total: occurrences.length };
  }, [reviewResults, occurrences]);

  const reviewed = counts.accept + counts.change + counts.skip;

  return (
    <div style={{ padding: '16px', fontSize: 13 }}>
      {/* Title */}
      <div style={{
        fontSize: 14,
        fontWeight: 600,
        color: '#292524',
        marginBottom: 12,
        textAlign: 'center',
      }}>
        Review Complete
      </div>

      {/* Result counts */}
      <div style={{
        display: 'flex',
        gap: 8,
        marginBottom: 14,
        justifyContent: 'center',
      }}>
        <ResultBadge icon={<Check size={12} />} count={counts.accept} label="Kept" bgColor="rgba(124,141,103,0.12)" textColor="#728667" />
        <ResultBadge icon={<RefreshCw size={12} />} count={counts.change} label="Replaced" bgColor="rgba(186,151,120,0.14)" textColor="#8f7353" />
        <ResultBadge icon={<SkipForward size={12} />} count={counts.skip} label="Passed" bgColor="rgba(240,235,228,0.92)" textColor="#9b8c7d" />
      </div>

      {/* Progress bar */}
      <div style={{
        height: 4,
        borderRadius: 2,
        background: 'rgba(235,230,222,0.76)',
        overflow: 'hidden',
        marginBottom: 14,
      }}>
        <div style={{
          width: `${counts.total > 0 ? (reviewed / counts.total) * 100 : 0}%`,
          height: '100%',
          background: `linear-gradient(90deg, #728667, ${termColor})`,
          borderRadius: 2,
          transition: 'width 0.3s',
        }} />
      </div>

      {/* Consistency score */}
      {summaryData && (
        <div style={{
          textAlign: 'center',
          marginBottom: 14,
          fontSize: 12,
          color: '#78716c',
        }}>
          Consistency Score: <span style={{ fontWeight: 600, color: '#292524' }}>{summaryData.consistencyScore}%</span>
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: 8 }}>
        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onSaveToLayer(); }}
          style={{
            flex: 1,
            padding: '8px 12px',
            background: [
              `radial-gradient(circle at 18% 28%, ${termColor}22 0%, ${termColor}10 38%, rgba(255,255,255,0) 68%)`,
              'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(246,241,232,0.97) 100%)',
            ].join(', '),
            border: '1px solid rgba(171,157,136,0.18)',
            borderRadius: 8,
            color: '#5b5147',
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 5,
            boxShadow: '0 1px 4px rgba(120,98,70,0.08), inset 0 1px 0 rgba(255,255,255,0.62)',
          }}
        >
          <Save size={12} />
          Save to Layer
        </button>
        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }}
          style={{
            padding: '8px 16px',
            background: 'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(246,241,232,0.97) 100%)',
            border: '1px solid rgba(171,157,136,0.18)',
            borderRadius: 8,
            color: '#8b7c6b',
            fontSize: 12,
            cursor: 'pointer',
            boxShadow: '0 1px 4px rgba(120,98,70,0.08), inset 0 1px 0 rgba(255,255,255,0.62)',
          }}
        >
          Close
        </button>
      </div>
    </div>
  );
};

// ── Helper ──

const ResultBadge: React.FC<{
  icon: React.ReactNode;
  count: number;
  label: string;
  bgColor: string;
  textColor: string;
}> = ({ icon, count, label, bgColor, textColor }) => (
  <div style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: 2,
    padding: '6px 12px',
    background: bgColor,
    borderRadius: 6,
    minWidth: 52,
  }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: textColor }}>
      {icon}
      <span style={{ fontSize: 16, fontWeight: 600 }}>{count}</span>
    </div>
    <span style={{ fontSize: 10, color: textColor, opacity: 0.8 }}>{label}</span>
  </div>
);
