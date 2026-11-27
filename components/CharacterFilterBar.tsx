/**
 * CharacterFilterBar — horizontal toggle bar for filtering character dialogue blocks.
 *
 * [Show all] [캐릭터A 🟢] [캐릭터B 🔵] [캐릭터C 🟡] ...
 *
 * Reads from watercolorStore for character list + visibility state.
 */

import React, { useCallback, useRef, useEffect } from 'react';
import { useStore } from '../store';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { getCharacterEmoji } from './watercolor/lib/characterEmoji';
import { toneToHex } from './watercolor/lib/toneToColor';
import { drawIrregularCircle, withAlpha } from '../engine/watercolorEngine';
import { seededRandom, hashString } from './watercolor/lib/colorUtils';

// Tiny watercolor dot for filter bar chips
const FilterBarSwatch: React.FC<{ color: string; charId: string; visible: boolean }> = ({ color, charId, visible }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = 12;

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

    if (!visible) {
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ccc';
      ctx.fill();
      return;
    }

    const rng = seededRandom(hashString(charId));
    ctx.fillStyle = withAlpha(color, 0.8);
    ctx.beginPath();
    drawIrregularCircle(ctx, { x: size / 2, y: size / 2 }, 4, rng);
    ctx.fill();
  }, [color, charId, visible]);

  return <canvas ref={canvasRef} style={{ width: size, height: size, display: 'block', flexShrink: 0 }} />;
};

export const CharacterFilterBar: React.FC = () => {
  const characters = useStore(s => s.novel.characters);
  const wCharacters = useWatercolorStore(s => s.wCharacters);
  const toggleCharacterVisibility = useWatercolorStore(s => s.toggleCharacterVisibility);

  const allVisible = wCharacters.length > 0 && wCharacters.every(c => c.visible);

  const handleShowAll = useCallback(() => {
    // Show all characters
    for (const c of useWatercolorStore.getState().wCharacters) {
      if (!c.visible) {
        toggleCharacterVisibility(c.id);
      }
    }
  }, [toggleCharacterVisibility]);

  if (wCharacters.length === 0) return null;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 4,
        padding: '6px 12px',
        borderBottom: '1px solid rgba(139, 115, 85, 0.12)',
        background: 'rgba(255, 255, 255, 0.7)',
        flexShrink: 0,
        overflowX: 'auto',
        overflowY: 'hidden',
      }}
      className="watercolor-scrollbar"
    >
      {/* Show All button */}
      <button
        onClick={handleShowAll}
        style={{
          padding: '3px 10px',
          fontSize: 11,
          fontWeight: 500,
          borderRadius: 12,
          border: allVisible ? '1.5px solid rgba(139, 115, 85, 0.3)' : '1px solid rgba(139, 115, 85, 0.15)',
          background: allVisible ? 'rgba(139, 115, 85, 0.1)' : 'transparent',
          color: allVisible ? '#5d4e37' : '#8b7355',
          cursor: 'pointer',
          whiteSpace: 'nowrap',
          transition: 'all 0.15s',
          flexShrink: 0,
        }}
      >
        Show all
      </button>

      <div style={{ width: 1, height: 16, background: 'rgba(139, 115, 85, 0.12)', flexShrink: 0 }} />

      {/* Character chips */}
      {wCharacters.map(wc => {
        const emoji = getCharacterEmoji(wc.id, characters);
        return (
          <button
            key={wc.id}
            onClick={() => toggleCharacterVisibility(wc.id)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              padding: '3px 10px 3px 6px',
              fontSize: 11,
              fontWeight: 500,
              borderRadius: 12,
              border: wc.visible
                ? `1.5px solid ${wc.color}50`
                : '1px solid rgba(139, 115, 85, 0.1)',
              background: wc.visible
                ? `${wc.color}15`
                : 'transparent',
              color: wc.visible ? '#2a2a2a' : '#a89880',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
              transition: 'all 0.15s',
              flexShrink: 0,
              opacity: wc.visible ? 1 : 0.5,
            }}
          >
            <FilterBarSwatch color={wc.color} charId={wc.id} visible={wc.visible} />
            <span style={{ fontSize: 12 }}>{emoji}</span>
            <span>{wc.name}</span>
          </button>
        );
      })}
    </div>
  );
};
