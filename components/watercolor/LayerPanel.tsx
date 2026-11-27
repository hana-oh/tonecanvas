/**
 * LayerPanel — right 200px panel inside the watercolor center.
 * Character layer toggles + tone sliders + apply button.
 * Dark theme.
 */

import React, { useCallback } from 'react';
import { useStore } from '../../store';
import { useWatercolorStore, type WCharacter } from './lib/watercolorStore';
import { toneToColor } from './lib/toneToColor';
import { Eye, EyeOff, Focus } from 'lucide-react';

// ── Tone Slider ──

interface ToneSliderProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  leftColor: string;
  rightColor: string;
}

const ToneSlider: React.FC<ToneSliderProps> = ({ label, value, onChange, leftColor, rightColor }) => (
  <div style={{ marginBottom: 12 }}>
    <div style={{
      display: 'flex', justifyContent: 'space-between',
      fontSize: 10, color: '#64748b', marginBottom: 4,
    }}>
      <span>{label.split('↔')[0]?.trim()}</span>
      <span>{label.split('↔')[1]?.trim()}</span>
    </div>
    <div style={{ position: 'relative', height: 18 }}>
      {/* Track gradient */}
      <div style={{
        position: 'absolute', top: '50%', left: 0, right: 0,
        height: 4, borderRadius: 2, transform: 'translateY(-50%)',
        background: `linear-gradient(90deg, ${leftColor}60, ${rightColor}60)`,
      }} />
      <input
        type="range" min="0" max="100" value={Math.round(value * 100)}
        onChange={e => onChange(+e.target.value / 100)}
        style={{
          width: '100%', position: 'relative', accentColor: '#38bdf8',
          appearance: 'none', background: 'transparent', height: 18,
          cursor: 'pointer',
        }}
      />
    </div>
  </div>
);

// ── Layer Row ──

const LayerRow: React.FC<{
  character: WCharacter;
  onToggle: () => void;
  onSolo: () => void;
  onDoubleClick: () => void;
}> = ({ character, onToggle, onSolo, onDoubleClick }) => (
  <div
    style={{
      display: 'flex', alignItems: 'center', gap: 4,
      padding: '5px 8px', borderRadius: 5, cursor: 'pointer',
      opacity: character.visible ? 1 : 0.4,
      transition: 'opacity 0.2s, background 0.15s',
    }}
    onDoubleClick={onDoubleClick}
    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(30,41,59,0.6)')}
    onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
  >
    <button
      onClick={(e) => { e.stopPropagation(); onToggle(); }}
      title={character.visible ? 'Hide' : 'Show'}
      style={{
        width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'none', border: 'none', cursor: 'pointer', padding: 0,
        color: character.visible ? '#94a3b8' : '#334155',
      }}
    >
      {character.visible ? <Eye size={13} /> : <EyeOff size={13} />}
    </button>

    <button
      onClick={(e) => { e.stopPropagation(); onSolo(); }}
      title="Show only this character"
      style={{
        width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: 'none', border: 'none', cursor: 'pointer', padding: 0,
        color: '#475569',
        transition: 'color 0.15s',
      }}
      onMouseEnter={e => (e.currentTarget.style.color = '#f59e0b')}
      onMouseLeave={e => (e.currentTarget.style.color = '#475569')}
    >
      <Focus size={12} />
    </button>

    <div style={{
      width: 10, height: 10, borderRadius: '50%', flexShrink: 0,
      background: `hsl(${character.baseHue}, 60%, 55%)`,
    }} />

    <span style={{
      fontSize: 12, color: '#e2e8f0', flex: 1,
      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
    }}>
      {character.name}
    </span>
  </div>
);

// ── Main LayerPanel ──

export const LayerPanel: React.FC = () => {
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const blocks = scene?.blocks ?? [];

  const wCharacters = useWatercolorStore(s => s.wCharacters);
  const toggleCharacterVisibility = useWatercolorStore(s => s.toggleCharacterVisibility);
  const setOnlyVisible = useWatercolorStore(s => s.setOnlyVisible);
  const selectBySpeaker = useWatercolorStore(s => s.selectBySpeaker);
  const selectedBlockIds = useWatercolorStore(s => s.selectedBlockIds);
  const activeTool = useWatercolorStore(s => s.activeTool);
  const brushTone = useWatercolorStore(s => s.brushTone);
  const setBrushTone = useWatercolorStore(s => s.setBrushTone);
  const applyBrushToSelected = useWatercolorStore(s => s.applyBrushToSelected);
  const applySmudgeToSelected = useWatercolorStore(s => s.applySmudgeToSelected);

  const selCount = selectedBlockIds.length;
  const brushColor = toneToColor('narrator', '#888', brushTone);

  const handleApply = useCallback(() => {
    if (activeTool === 'sponge') {
      // Order selected blocks by their original index
      const blockIndexMap = new Map(blocks.map((b, i) => [b.id, i]));
      const ordered = [...selectedBlockIds].sort((a, b) =>
        (blockIndexMap.get(a) ?? 0) - (blockIndexMap.get(b) ?? 0)
      );
      applySmudgeToSelected(ordered);
    } else {
      applyBrushToSelected();
    }
  }, [activeTool, selectedBlockIds, blocks, applyBrushToSelected, applySmudgeToSelected]);

  return (
    <div style={{
      width: 200, display: 'flex', flexDirection: 'column',
      borderLeft: '1px solid rgba(148,163,184,0.15)',
      background: '#0f172a', flexShrink: 0, overflow: 'hidden',
    }}>
      {/* ── Layers section ── */}
      <div style={{ padding: '10px 10px 8px', borderBottom: '1px solid rgba(148,163,184,0.12)' }}>
        <h3 style={{
          fontSize: 10, fontWeight: 600, color: '#64748b',
          margin: '0 0 6px', letterSpacing: '0.08em', textTransform: 'uppercase',
        }}>
          Layers
        </h3>
        {wCharacters.map(c => (
          <LayerRow
            key={c.id}
            character={c}
            onToggle={() => toggleCharacterVisibility(c.id)}
            onSolo={() => setOnlyVisible([c.id])}
            onDoubleClick={() => selectBySpeaker(c.id, blocks)}
          />
        ))}
      </div>

      {/* ── Tone sliders ── */}
      <div style={{ padding: '12px 10px', flex: 1, overflowY: 'auto' }}>
        <h3 style={{
          fontSize: 10, fontWeight: 600, color: '#64748b',
          margin: '0 0 10px', letterSpacing: '0.08em', textTransform: 'uppercase',
        }}>
          Tone {activeTool === 'brush' ? '(Brush)' : selCount > 0 ? '(Selected)' : ''}
        </h3>

        {/* Brush preview */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, marginBottom: 14,
        }}>
          <div style={{
            width: 24, height: 24, borderRadius: 6,
            background: brushColor,
            border: '1px solid rgba(255,255,255,0.1)',
          }} />
          <span style={{ fontSize: 10, color: '#475569', fontFamily: 'monospace' }}>
            {brushColor.slice(0, 30)}...
          </span>
        </div>

        <ToneSlider
          label="Informal ↔ Formal"
          value={brushTone.formality}
          onChange={v => setBrushTone({ ...brushTone, formality: v })}
          leftColor="#94a3b8" rightColor="#8b5cf6"
        />
        <ToneSlider
          label="Impolite ↔ Polite"
          value={brushTone.politeness}
          onChange={v => setBrushTone({ ...brushTone, politeness: v })}
          leftColor="#64748b" rightColor="#22c55e"
        />
        <ToneSlider
          label="Serious ↔ Humorous"
          value={brushTone.humor}
          onChange={v => setBrushTone({ ...brushTone, humor: v })}
          leftColor="#cbd5e1" rightColor="#f59e0b"
        />

        {/* Apply button */}
        {selCount > 0 && (
          <button
            onClick={handleApply}
            style={{
              width: '100%', marginTop: 14, padding: '8px 0',
              background: 'rgba(56,189,248,0.15)',
              border: '1px solid rgba(56,189,248,0.3)',
              borderRadius: 8, cursor: 'pointer',
              color: '#7dd3fc', fontSize: 12, fontWeight: 500,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = 'rgba(56,189,248,0.25)')}
            onMouseLeave={e => (e.currentTarget.style.background = 'rgba(56,189,248,0.15)')}
          >
            {activeTool === 'sponge' ? 'Smudge' : 'Apply to'} {selCount} block{selCount > 1 ? 's' : ''}
          </button>
        )}
      </div>
    </div>
  );
};
