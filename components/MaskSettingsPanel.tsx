/**
 * MaskSettingsPanel — mask mode, apply/clear buttons, stats.
 * Shown in Panel C when Mask tool is active.
 */

import React from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { Lock, Unlock, Trash2 } from 'lucide-react';

export const MaskSettingsPanel: React.FC = () => {
  const maskedBlockIds = useWatercolorStore(s => s.maskedBlockIds);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);
  const maskSelected = useWatercolorStore(s => s.maskSelected);
  const unmaskSelected = useWatercolorStore(s => s.unmaskSelected);
  const unmaskAll = useWatercolorStore(s => s.unmaskAll);

  const selCount = selectedBlockIds.length;
  const maskCount = maskedBlockIds.length;

  return (
    <div style={{ padding: '8px 12px' }}>
      <div style={sectionLabel}>Mask Settings</div>

      <div style={{ fontSize: 11, color: '#78716c', marginBottom: 8 }}>
        Masked blocks are protected from Brush/Sponge tone changes and Re-analyze.
        Stencil can still be applied.
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 10 }}>
        <button
          onClick={maskSelected}
          disabled={selCount === 0}
          style={buttonStyle(selCount > 0)}
        >
          <Lock size={12} />
          Mask Selection {selCount > 0 && `(${selCount})`}
        </button>

        <button
          onClick={unmaskSelected}
          disabled={selCount === 0}
          style={buttonStyle(selCount > 0)}
        >
          <Unlock size={12} />
          Unmask Selection {selCount > 0 && `(${selCount})`}
        </button>
      </div>

      {/* Stats */}
      <div style={{
        padding: '6px 8px',
        borderRadius: 6,
        background: 'rgba(139,115,85,0.05)',
        border: '1px solid rgba(139,115,85,0.1)',
        marginBottom: 8,
      }}>
        <div style={{ fontSize: 11, color: '#78716c' }}>
          Masked: <strong style={{ color: '#57534e' }}>{maskCount} block{maskCount !== 1 ? 's' : ''}</strong>
        </div>
      </div>

      <button
        onClick={unmaskAll}
        disabled={maskCount === 0}
        style={{
          ...buttonStyle(maskCount > 0),
          color: maskCount > 0 ? '#dc2626' : '#a8a29e',
          borderColor: maskCount > 0 ? 'rgba(220,38,38,0.2)' : 'rgba(139,115,85,0.1)',
        }}
      >
        <Trash2 size={12} />
        Clear All Masks
      </button>
    </div>
  );
};

function buttonStyle(enabled: boolean): React.CSSProperties {
  return {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    width: '100%',
    padding: '6px 10px',
    fontSize: 11,
    borderRadius: 6,
    border: `1px solid ${enabled ? 'rgba(139,115,85,0.2)' : 'rgba(139,115,85,0.08)'}`,
    background: enabled ? 'rgba(245,240,232,0.5)' : 'transparent',
    color: enabled ? '#57534e' : '#a8a29e',
    cursor: enabled ? 'pointer' : 'default',
    transition: 'all 0.1s',
  };
}

const sectionLabel: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  color: '#a8a29e',
  marginBottom: 6,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
};
