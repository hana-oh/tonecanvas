/**
 * SpongeSettingsPanel — strength control + usage guide.
 * Shown in Panel C when Sponge tool is active.
 *
 * Interaction: drag to multi-select blocks → press Sponge apply → tones converge to average.
 */

import React from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';

export const SpongeSettingsPanel: React.FC = () => {
  const spongeStrength = useWatercolorStore(s => s.spongeStrength);
  const setSpongeStrength = useWatercolorStore(s => s.setSpongeStrength);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);

  return (
    <div style={{ padding: '8px 12px' }}>
      <div style={sectionLabel}>Sponge Settings</div>

      {/* Usage guide */}
      <div style={{
        fontSize: 10, color: '#78716c', lineHeight: 1.5,
        padding: '6px 8px', marginBottom: 10,
        borderRadius: 6,
        background: 'rgba(180,83,9,0.04)',
        border: '1px solid rgba(180,83,9,0.1)',
      }}>
        Drag to select multiple blocks, then press<br />
        <strong style={{ color: '#b45309' }}>Apply Sponge</strong> button<br />
        to neutralize their tones toward average.
      </div>

      {/* Strength */}
      <div style={{ marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#a8a29e', marginBottom: 2 }}>
          <span>Strength</span>
          <span style={{ color: '#b45309', fontWeight: 600 }}>{(spongeStrength * 100).toFixed(0)}%</span>
        </div>
        <input
          type="range" min="0" max="100" value={Math.round(spongeStrength * 100)}
          onChange={e => setSpongeStrength(+e.target.value / 100)}
          style={{ width: '100%', accentColor: '#b45309' }}
        />
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#a8a29e', marginTop: 1 }}>
          <span>Light</span>
          <span>Strong</span>
        </div>
      </div>

      {/* Selection count */}
      {selectedBlockIds.length > 0 && (
        <div style={{
          fontSize: 10, color: '#57534e', padding: '4px 8px',
          borderRadius: 6, background: 'rgba(180,83,9,0.06)',
          border: '1px solid rgba(180,83,9,0.12)',
          textAlign: 'center',
        }}>
          <strong style={{ color: '#b45309' }}>{selectedBlockIds.length}</strong> block{selectedBlockIds.length > 1 ? 's' : ''} selected
        </div>
      )}
    </div>
  );
};

const sectionLabel: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  color: '#a8a29e',
  marginBottom: 6,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
};
