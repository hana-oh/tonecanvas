/**
 * Character Tone Presets — Watercolor Swatch Edition
 *
 * Displays per-character preset swatches as small watercolor paint dots.
 * Click to load a saved tone into the palette; hover to reveal F/P/H/T
 * values and delete (×). [+ Add] saves the current brush tone.
 */

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useStore } from '../../store';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { toneToHex, toneToColor } from '../watercolor/lib/toneToColor';
import { getCharacterEmoji } from '../watercolor/lib/characterEmoji';
import { drawIrregularCircle, withAlpha } from '../../engine/watercolorEngine';
import { seededRandom, hashString } from '../watercolor/lib/colorUtils';
import type { Character, CharacterTonePreset } from '../../types';

const PAPER_BORDER = 'rgba(171,157,136,0.16)';
const PAPER_BORDER_STRONG = 'rgba(171,157,136,0.28)';
const PAPER_BG = 'rgba(255,252,246,0.86)';
const PAPER_BG_SOFT = 'rgba(248,243,235,0.76)';
const PAPER_TOOLTIP = 'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(248,243,235,0.96) 100%)';
const PAPER_INK = '#5b5147';
const PAPER_MUTED = '#a79a89';
const PAPER_MUTED_FAINT = '#b9ad9b';
const ACCENT = '#8f7353';

// ── Watercolor Swatch ──

const WatercolorSwatch: React.FC<{
  tone: { directness: number; warmth: number; humor: number; politeness: number; formality: number; certainty: number; complexity: number; intensity: number };
  size?: number;
  seed: string;
}> = ({ tone, size = 18, seed }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hex = toneToHex(tone);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const r = size * 0.4;
    const rng = seededRandom(hashString(seed));

    // Watercolor dot
    ctx.fillStyle = withAlpha(hex, 0.75);
    ctx.beginPath();
    drawIrregularCircle(ctx, { x: cx, y: cy }, r, rng);
    ctx.fill();

    // Center pooling
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, withAlpha(hex, 0.25));
    grad.addColorStop(1, withAlpha(hex, 0));
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }, [hex, size, seed]);

  return <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block', flexShrink: 0 }} />;
};

// ── Main component ──

export const CharacterTones: React.FC = () => {
  const characters = useStore(s => s.novel.characters);
  const addPreset = useStore(s => s.addCharacterPreset);
  const removePreset = useStore(s => s.removeCharacterPreset);
  const loadPreset = useStore(s => s.loadCharacterPreset);

  const setBrushTone = useWatercolorStore(s => s.setBrushTone);
  const brushTone = useWatercolorStore(s => s.brushTone);

  const [addingFor, setAddingFor] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [hoveredPreset, setHoveredPreset] = useState<string | null>(null);

  const handleLoad = useCallback((preset: CharacterTonePreset) => {
    loadPreset(preset.id, preset.tone);
    setBrushTone({ ...preset.tone });
  }, [loadPreset, setBrushTone]);

  const handleAdd = useCallback((charId: string) => {
    if (!newName.trim()) return;
    addPreset(charId, newName.trim(), { ...brushTone });
    setNewName('');
    setAddingFor(null);
  }, [addPreset, brushTone, newName]);

  if (characters.length === 0) return null;

  return (
    <div style={{ padding: '8px 16px', borderTop: '1px solid rgba(139,115,85,0.08)' }}>
      <h4 style={{
        fontSize: 10, fontWeight: 600, color: PAPER_MUTED, margin: '0 0 8px',
        letterSpacing: '0.08em', textTransform: 'uppercase',
      }}>
        Character Tones
      </h4>

      {characters.map(char => (
        <CharacterRow
          key={char.id}
          char={char}
          addingFor={addingFor}
          newName={newName}
          hoveredPreset={hoveredPreset}
          onSetAddingFor={setAddingFor}
          onSetNewName={setNewName}
          onAdd={handleAdd}
          onLoad={handleLoad}
          onRemove={removePreset}
          onHoverPreset={setHoveredPreset}
          allCharacters={characters}
        />
      ))}
    </div>
  );
};

// ── Per-character row ──

interface CharacterRowProps {
  char: Character;
  addingFor: string | null;
  newName: string;
  hoveredPreset: string | null;
  onSetAddingFor: (id: string | null) => void;
  onSetNewName: (name: string) => void;
  onAdd: (charId: string) => void;
  onLoad: (preset: CharacterTonePreset) => void;
  onRemove: (charId: string, presetId: string) => void;
  onHoverPreset: (id: string | null) => void;
  allCharacters: Character[];
}

const CharacterRow: React.FC<CharacterRowProps> = ({
  char, addingFor, newName, hoveredPreset,
  onSetAddingFor, onSetNewName, onAdd, onLoad, onRemove, onHoverPreset, allCharacters,
}) => {
  const presets = char.presets ?? [];
  const emoji = getCharacterEmoji(char.id, allCharacters);
  const isAdding = addingFor === char.id;

  return (
    <div style={{ marginBottom: 10 }}>
      {/* Character header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 4 }}>
        {emoji && <span style={{ fontSize: 12 }}>{emoji}</span>}
        <span style={{ fontSize: 11, fontWeight: 500, color: PAPER_INK }}>{char.name}</span>
      </div>

      {/* Preset swatches */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
        {presets.map(p => {
          const isHov = hoveredPreset === p.id;
          const bg = toneToColor('', '', p.tone);
          return (
            <div
              key={p.id}
              onClick={() => onLoad(p)}
              onMouseEnter={() => onHoverPreset(p.id)}
              onMouseLeave={() => onHoverPreset(null)}
              style={{
                position: 'relative',
                display: 'inline-flex', alignItems: 'center', gap: 4,
                padding: '2px 8px 2px 3px', borderRadius: 12,
                fontSize: 10, color: PAPER_INK, fontWeight: 500,
                background: isHov ? bg : PAPER_BG,
                border: `1px solid ${isHov ? 'rgba(133,109,83,0.14)' : PAPER_BORDER}`,
                cursor: 'pointer',
                transition: 'all 0.15s',
                boxShadow: isHov ? '0 2px 6px rgba(123,102,74,0.08)' : '0 1px 1px rgba(123,102,74,0.03)',
              }}
            >
              <WatercolorSwatch tone={p.tone} size={16} seed={p.id} />
              <span>{p.name}</span>

              {/* Hover tooltip: F/P/H/T values */}
              {isHov && (
                <div style={{
                  position: 'absolute', bottom: '100%', left: '50%',
                  transform: 'translateX(-50%)',
                  marginBottom: 4,
                  padding: '3px 6px', borderRadius: 4,
                  background: PAPER_TOOLTIP,
                  border: '1px solid rgba(155,141,118,0.16)',
                  boxShadow: '0 6px 14px rgba(120,98,70,0.12), inset 0 1px 0 rgba(255,255,255,0.68)',
                  color: '#6a5e51',
                  fontSize: 9, fontFamily: 'monospace',
                  whiteSpace: 'nowrap', zIndex: 10,
                  pointerEvents: 'none',
                }}>
                  Dir:{Math.round(p.tone.directness * 100)}
                  {' '}Wrm:{Math.round(p.tone.warmth * 100)}
                  {' '}Hum:{Math.round(p.tone.humor * 100)}
                  {' '}Pol:{Math.round(p.tone.politeness * 100)}
                  {' '}Frm:{Math.round(p.tone.formality * 100)}
                  {' '}Cer:{Math.round(p.tone.certainty * 100)}
                  {' '}Cmx:{Math.round(p.tone.complexity * 100)}
                  {' '}Int:{Math.round(p.tone.intensity * 100)}
                </div>
              )}

              {isHov && (
                <span
                  onClick={e => { e.stopPropagation(); onRemove(char.id, p.id); }}
                  style={{
                    marginLeft: 1, fontSize: 10, color: '#b97b73',
                    cursor: 'pointer', lineHeight: 1, fontWeight: 700,
                  }}
                >
                  ×
                </span>
              )}
            </div>
          );
        })}

        {/* Add button / inline input */}
        {isAdding ? (
          <form
            onSubmit={e => { e.preventDefault(); onAdd(char.id); }}
            style={{ display: 'inline-flex', gap: 2 }}
          >
            <input
              autoFocus
              value={newName}
              onChange={e => onSetNewName(e.target.value)}
              onBlur={() => { if (!newName.trim()) onSetAddingFor(null); }}
              placeholder="Name…"
              style={{
                width: 64, padding: '1px 5px', fontSize: 10, borderRadius: 6,
                border: `1px solid ${PAPER_BORDER_STRONG}`, outline: 'none',
                background: 'rgba(255,252,246,0.96)',
                color: PAPER_INK,
              }}
            />
            <button
              type="submit"
              style={{
                padding: '1px 6px', fontSize: 10, borderRadius: 6,
                border: `1px solid ${PAPER_BORDER}`, background: PAPER_BG_SOFT,
                color: ACCENT, cursor: 'pointer',
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.52)',
              }}
            >
              Save
            </button>
          </form>
        ) : (
          <button
            onClick={() => { onSetNewName(''); onSetAddingFor(char.id); }}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 2,
              padding: '2px 7px', borderRadius: 10,
              fontSize: 10, color: PAPER_MUTED_FAINT, fontWeight: 500,
              background: 'none', border: `1px dashed ${PAPER_BORDER_STRONG}`,
              cursor: 'pointer',
            }}
          >
            + Add
          </button>
        )}
      </div>
    </div>
  );
};
