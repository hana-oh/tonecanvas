/**
 * BlockPalette — Popup for per-block brush type, tone chips, and quick apply.
 *
 * Appears when clicking the :: handle in BlockGutter.
 * Contents:
 *   1. Character's Tone Chips (from consistency layers)
 *   2. Brush Type selection (4 narrative perspective brushes)
 *   3. Apply action — sets brush type + tone, triggers rewrite
 */

import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { toneToHex, toneToColor, type ToneValues } from './watercolor/lib/toneToColor';
import { useStore } from '../store';
import { useConsistencyLayerStore, type ToneChip } from '../store/consistencyLayerStore';

interface BlockPaletteProps {
  blockId: string;
  anchorEl: HTMLElement;
  onClose: () => void;
  onApplyTone?: (blockId: string, tone: ToneValues) => void;
}

export const BlockPalette: React.FC<BlockPaletteProps> = ({ blockId, anchorEl, onClose, onApplyTone }) => {
  const characters = useStore(s => s.novel.characters);
  const blocks = useStore(s => s.novel.scenes[s.activeSceneIndex]?.blocks ?? []);
  const updateBlockSpeaker = useStore(s => s.updateBlockSpeaker);
  const clLayers = useConsistencyLayerStore(s => s.layers);

  // Build emoji + color map from consistency layers (authoritative source)
  const charDisplayMap = useMemo(() => {
    const map = new Map<string, { emoji: string; color: string }>();
    clLayers.forEach(l => {
      if (l.type === 'character' && l.characterMeta?.characterId) {
        map.set(l.characterMeta.characterId, {
          emoji: l.emoji ?? '💬',
          color: l.characterMeta.color,
        });
      }
    });
    return map;
  }, [clLayers]);
  const blockTone = useWatercolorStore(s => s.blockTones[blockId]);
  const waterAmount = useWatercolorStore(s => s.waterAmount);
  const setBrushTone = useWatercolorStore(s => s.setBrushTone);
  const selectBlocks = useWatercolorStore(s => s.selectBlocks);
  const applyBrushToSelected = useWatercolorStore(s => s.applyBrushToSelected);

  // Consistency layers for tone chips
  const layers = useConsistencyLayerStore(s => s.layers);

  const panelRef = useRef<HTMLDivElement>(null);
  const [selectedChip, setSelectedChip] = useState<ToneChip | null>(null);
  const [speakerDropdownOpen, setSpeakerDropdownOpen] = useState(false);

  // Find the block's speaker
  const block = useMemo(() => blocks.find(b => b.id === blockId), [blocks, blockId]);
  const speakerId = block?.speakerId || 'narrator';

  const getSpeakerDisplay = useCallback((id: string, name: string) => {
    if (id === 'narrator') return { emoji: '📖', color: '#78716c' };
    const d = charDisplayMap.get(id);
    return { emoji: d?.emoji ?? '💬', color: d?.color ?? '#888' };
  }, [charDisplayMap]);

  const currentSpeaker = useMemo(() => {
    if (speakerId === 'narrator') return { id: 'narrator', name: 'Narrator', color: '#78716c', emoji: '📖' };
    const base = characters.find(c => c.id === speakerId) || { id: 'narrator', name: 'Narrator', color: '#78716c', emoji: '📖' };
    const d = getSpeakerDisplay(base.id, base.name);
    return { ...base, emoji: d.emoji, color: d.color };
  }, [speakerId, characters, getSpeakerDisplay]);

  // Speaker options: narrator + all characters (excluding narrator duplicates)
  const speakerOptions = useMemo(() => {
    const filteredCharacters = characters.filter(c =>
      c.id !== 'narrator' && c.name !== 'Narrator' && c.name.toLowerCase() !== 'narrator'
    );
    return [
      { id: 'narrator', name: 'Narrator', color: '#78716c', emoji: '📖' },
      ...filteredCharacters.map(c => {
        const d = getSpeakerDisplay(c.id, c.name);
        return { ...c, emoji: d.emoji, color: d.color };
      }),
    ];
  }, [characters, getSpeakerDisplay]);

  const handleSpeakerChange = useCallback((newSpeakerId: string) => {
    updateBlockSpeaker(blockId, newSpeakerId);
    setSpeakerDropdownOpen(false);
  }, [blockId, updateBlockSpeaker]);

  // Get tone chips for this block's character
  const characterChips = useMemo(() => {
    const charLayer = layers.find(
      l => l.type === 'character' && l.characterMeta?.characterId === speakerId && l.enabled !== false
    );
    if (charLayer) return charLayer.toneChips;

    // Also check global layers
    const allChips: ToneChip[] = [];
    for (const l of layers) {
      if (l.enabled !== false && l.toneChips.length > 0) {
        allChips.push(...l.toneChips);
      }
    }
    return allChips;
  }, [layers, speakerId]);

  const currentColor = blockTone ? toneToHex(blockTone, waterAmount) : '#c4b5a0';

  // Position the popup near the anchor
  const [pos, setPos] = useState({ top: 0, left: 0 });
  useEffect(() => {
    const rect = anchorEl.getBoundingClientRect();
    setPos({
      top: rect.bottom + 4,
      left: rect.left,
    });
  }, [anchorEl]);

  // Close on outside click (capture phase for reliability)
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    // Use capture phase to catch clicks before they're stopped by other handlers
    const timer = setTimeout(() => {
      document.addEventListener('mousedown', handleClick, true);
      document.addEventListener('click', handleClick, true);
    }, 50);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('mousedown', handleClick, true);
      document.removeEventListener('click', handleClick, true);
    };
  }, [onClose]);

  const handleApply = useCallback(() => {
    if (selectedChip) {
      const prevTone = useWatercolorStore.getState().brushTone;
      setBrushTone({ ...selectedChip.toneValues });
      selectBlocks([blockId]);
      setTimeout(() => {
        useWatercolorStore.getState().applyBrushToSelected();
        if (onApplyTone) {
          onApplyTone(blockId, selectedChip.toneValues);
        }
        setBrushTone(prevTone);
      }, 0);
    }

    onClose();
  }, [blockId, selectedChip, setBrushTone, selectBlocks, applyBrushToSelected, onApplyTone, onClose]);

  return (
    <div
      ref={panelRef}
      style={{
        position: 'fixed',
        top: pos.top,
        left: pos.left,
        zIndex: 100,
        padding: 12,
        borderRadius: 10,
        border: '1px solid rgba(139, 115, 85, 0.15)',
        background: 'rgba(255, 255, 255, 0.96)',
        backdropFilter: 'blur(12px)',
        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
        minWidth: 220,
        maxWidth: 280,
      }}
      onClick={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()}
    >
      {/* Speaker */}
      <div style={{
        fontSize: 9,
        fontWeight: 700,
        color: '#a8a29e',
        letterSpacing: '0.08em',
        textTransform: 'uppercase',
        marginBottom: 6,
      }}>
        Speaker
      </div>
      <div style={{ position: 'relative', marginBottom: 12 }}>
        <button
          onClick={() => setSpeakerDropdownOpen(!speakerDropdownOpen)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            width: '100%',
            padding: '6px 10px',
            borderRadius: 6,
            border: '1px solid rgba(139,115,85,0.15)',
            background: 'rgba(255,255,255,0.8)',
            cursor: 'pointer',
            transition: 'all 0.15s',
          }}
        >
          <div style={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            background: `${currentSpeaker.color}20`,
            border: `1.5px solid ${currentSpeaker.color}50`,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 12,
            lineHeight: 1,
          }}>
            {currentSpeaker.emoji}
          </div>
          <span style={{
            flex: 1,
            textAlign: 'left',
            fontSize: 12,
            fontWeight: 500,
            color: '#374151',
          }}>
            {currentSpeaker.name}
          </span>
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{
            transform: speakerDropdownOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s',
          }}>
            <path d="M3 4.5L6 7.5L9 4.5" stroke="#78716c" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
        </button>

        {/* Dropdown */}
        {speakerDropdownOpen && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            marginTop: 4,
            padding: 4,
            borderRadius: 8,
            border: '1px solid rgba(139,115,85,0.15)',
            background: 'rgba(255,255,255,0.98)',
            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
            zIndex: 10,
            maxHeight: 200,
            overflowY: 'auto',
          }}>
            {speakerOptions.map(speaker => (
              <button
                key={speaker.id}
                onClick={() => handleSpeakerChange(speaker.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  padding: '6px 8px',
                  borderRadius: 4,
                  border: 'none',
                  background: speaker.id === speakerId ? 'rgba(180,83,9,0.08)' : 'transparent',
                  cursor: 'pointer',
                  transition: 'background 0.1s',
                }}
                onMouseEnter={e => {
                  if (speaker.id !== speakerId) e.currentTarget.style.background = 'rgba(0,0,0,0.04)';
                }}
                onMouseLeave={e => {
                  e.currentTarget.style.background = speaker.id === speakerId ? 'rgba(180,83,9,0.08)' : 'transparent';
                }}
              >
                <div style={{
                  width: 20,
                  height: 20,
                  borderRadius: '50%',
                  background: `${speaker.color}20`,
                  border: `1.5px solid ${speaker.color}50`,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 11,
                  lineHeight: 1,
                }}>
                  {speaker.emoji}
                </div>
                <span style={{
                  fontSize: 11,
                  fontWeight: speaker.id === speakerId ? 600 : 400,
                  color: speaker.id === speakerId ? '#b45309' : '#475569',
                }}>
                  {speaker.name}
                </span>
                {speaker.id === speakerId && (
                  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" style={{ marginLeft: 'auto' }}>
                    <path d="M2.5 6L5 8.5L9.5 3.5" stroke="#b45309" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                  </svg>
                )}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Tone Chips */}
      {characterChips.length > 0 && (
        <>
          <div style={{
            fontSize: 9,
            fontWeight: 700,
            color: '#a8a29e',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            marginBottom: 6,
          }}>
            Tone Chips
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 12 }}>
            {characterChips.map(chip => {
              const isSelected = selectedChip?.id === chip.id;
              const chipColor = toneToColor('', '', chip.toneValues);
              return (
                <button
                  key={chip.id}
                  onClick={() => setSelectedChip(isSelected ? null : chip)}
                  title={`${chip.name}\nDir:${Math.round(chip.toneValues.directness * 100)} Wrm:${Math.round(chip.toneValues.warmth * 100)} Hum:${Math.round(chip.toneValues.humor * 100)}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '3px 8px 3px 4px',
                    borderRadius: 8,
                    border: isSelected ? '1.5px solid #b45309' : '1px solid rgba(139,115,85,0.12)',
                    background: isSelected ? chipColor : 'rgba(255,255,255,0.6)',
                    cursor: 'pointer',
                    transition: 'all 0.1s',
                    fontSize: 10,
                    fontWeight: 500,
                    color: '#475569',
                  }}
                >
                  <div style={{
                    width: 14, height: 14, borderRadius: '50%',
                    background: chipColor,
                    border: '1px solid rgba(0,0,0,0.08)',
                    flexShrink: 0,
                  }} />
                  {chip.name}
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* Apply button */}
      <button
        onClick={handleApply}
        style={{
          width: '100%',
          padding: '6px 0',
          borderRadius: 6,
          border: 'none',
          background: selectedChip ? '#b45309' : '#78716c',
          color: '#fff',
          fontSize: 11,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'background 0.15s',
        }}
        onMouseEnter={e => (e.currentTarget.style.background = selectedChip ? '#92400e' : '#57534e')}
        onMouseLeave={e => (e.currentTarget.style.background = selectedChip ? '#b45309' : '#78716c')}
      >
        {selectedChip ? `Apply "${selectedChip.name}"` : 'Apply'}
      </button>
    </div>
  );
};
