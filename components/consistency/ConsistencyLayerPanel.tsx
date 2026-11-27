/**
 * ConsistencyLayerPanel — Main container for the Character Layers system.
 *
 * Renders in Panel C between the blend preview and RelationshipGraph.
 * Lists all character + global layers with collapsible groups.
 */

import React, { useCallback, useMemo, useState } from 'react';
import { useConsistencyLayerStore, type ConsistencyLayer } from '../../store/consistencyLayerStore';
import { useStore } from '../../store';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { LayerGroupHeader } from './LayerGroupHeader';
import { LayerGroupBody } from './LayerGroupBody';
import { Plus, ChevronDown, Palette, Users } from 'lucide-react';

const StampIcon: React.FC<{ size?: number }> = ({ size = 12 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="6.5" r="4.2" />
    <line x1="9.8" y1="10.2" x2="10" y2="14" />
    <line x1="14.2" y1="10.2" x2="14" y2="14" />
    <rect x="10" y="14" width="4" height="3" rx="1" />
    <rect x="3" y="17" width="18" height="5.5" rx="2" />
    <line x1="3.5" y1="20.5" x2="20.5" y2="20.5" />
  </svg>
);

export const ConsistencyLayerPanel: React.FC = () => {
  const layers = useConsistencyLayerStore(s => s.layers);
  const addCharacterLayer = useConsistencyLayerStore(s => s.addCharacterLayer);
  const addGlobalLayer = useConsistencyLayerStore(s => s.addGlobalLayer);
  const characters = useStore(s => s.novel.characters);

  // Global visibility toggles
  const globalColorsVisible = useWatercolorStore(s => s.globalColorsVisible);
  const globalStencilsVisible = useWatercolorStore(s => s.globalStencilsVisible);
  const toggleGlobalColorsVisible = useWatercolorStore(s => s.toggleGlobalColorsVisible);
  const toggleGlobalStencilsVisible = useWatercolorStore(s => s.toggleGlobalStencilsVisible);

  const [showAddMenu, setShowAddMenu] = useState(false);

  // Filter out "Writing Style" layers and combine all layers in one sorted list
  const allSortedLayers = useMemo(() => {
    return layers
      .filter(l => l.name !== 'Writing Style')
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [layers]);

  // Characters not yet assigned to a layer
  const unassignedCharacters = useMemo(() => {
    const assignedIds = new Set(
      layers
        .filter(l => l.type === 'character' && l.characterMeta)
        .map(l => l.characterMeta!.characterId)
    );
    return characters.filter(c => c.id !== 'narrator' && !assignedIds.has(c.id));
  }, [layers, characters]);

  const handleAddCharacterLayer = useCallback((charId: string) => {
    const char = characters.find(c => c.id === charId);
    if (!char) return;
    addCharacterLayer(char.id, char.name, char.color, char.emoji);
    setShowAddMenu(false);
  }, [characters, addCharacterLayer]);

  const handleAddGlobalLayer = useCallback(() => {
    addGlobalLayer('New Global Group');
    setShowAddMenu(false);
  }, [addGlobalLayer]);

  return (
    <div data-tour="characters" style={{ padding: '0 16px 8px' }}>
      {/* Section header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        margin: '0 -16px 8px',
        padding: '10px 16px',
        background: 'linear-gradient(180deg, rgba(255,252,246,0.96) 0%, rgba(248,243,235,0.94) 100%)',
        borderTop: '1px solid rgba(139,115,85,0.1)',
        borderBottom: '1px solid rgba(139,115,85,0.06)',
        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.56)',
      }}>
        <h4 style={{
          display: 'flex', alignItems: 'center', gap: 6,
          fontSize: 14, fontWeight: 600, color: '#57534e', margin: 0,
        }}>
          <Users size={13} style={{ color: '#a79a89' }} />
          Character Layer
        </h4>

        {/* Add button */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setShowAddMenu(!showAddMenu)}
            style={{
              display: 'flex', alignItems: 'center', gap: 2,
              padding: '3px 8px', borderRadius: 8,
              fontSize: 11, color: '#a79a89', fontWeight: 500,
              background: 'rgba(255,252,246,0.76)', border: '1px dashed rgba(171,157,136,0.28)',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.48)',
              cursor: 'pointer',
            }}
          >
            <Plus size={11} />
            <ChevronDown size={9} />
          </button>

          {/* Dropdown menu */}
          {showAddMenu && (
            <div
              style={{
                position: 'absolute', top: '100%', right: 0, marginTop: 4,
                background: 'rgba(255,252,246,0.98)', border: '1px solid rgba(155,141,118,0.14)',
                borderRadius: 10, padding: 4, minWidth: 160,
                boxShadow: '0 10px 20px rgba(123, 102, 74, 0.08)',
                zIndex: 50,
              }}
            >
              {/* Character layers */}
              {unassignedCharacters.length > 0 && (
                <>
                  <div style={{
                    fontSize: 11, color: '#a79a89', padding: '4px 8px',
                    fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em',
                  }}>
                    Character Group
                  </div>
                  {unassignedCharacters.map(char => (
                    <button
                      key={char.id}
                      onClick={() => handleAddCharacterLayer(char.id)}
                      style={{
                        display: 'flex', alignItems: 'center', gap: 6,
                        width: '100%', padding: '6px 10px', border: 'none',
                        background: 'none', cursor: 'pointer', borderRadius: 4,
                        fontSize: 12, color: '#5c5147', textAlign: 'left',
                      }}
                      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(244,238,229,0.92)')}
                      onMouseLeave={e => (e.currentTarget.style.background = 'none')}
                    >
                      {char.emoji && <span style={{ fontSize: 14 }}>{char.emoji}</span>}
                      <span>{char.name}</span>
                    </button>
                  ))}
                  <div style={{ height: 1, background: 'rgba(155,141,118,0.1)', margin: '4px 0' }} />
                </>
              )}

              {/* Global layer */}
              <button
                onClick={handleAddGlobalLayer}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6,
                  width: '100%', padding: '6px 10px', border: 'none',
                  background: 'none', cursor: 'pointer', borderRadius: 4,
                  fontSize: 12, color: '#5c5147', textAlign: 'left',
                }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(244,238,229,0.92)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'none')}
              >
                <span style={{ fontSize: 14 }}>🌍</span>
                <span>Global Group</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Close dropdown on outside click */}
      {showAddMenu && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 49 }}
          onClick={() => setShowAddMenu(false)}
        />
      )}

      {/* Global visibility toggles */}
      <div style={{
        display: 'flex',
        gap: 6,
        marginBottom: 10,
        padding: '0 2px',
      }}>
        <WatercolorVisibilityToggle
          onClick={toggleGlobalColorsVisible}
          active={globalColorsVisible}
          icon={<Palette size={12} />}
          label="Tones"
          accent="rgba(110, 145, 171, 1)"
          title={globalColorsVisible ? 'Hide tone colors' : 'Show tone colors'}
        />

        <WatercolorVisibilityToggle
          onClick={toggleGlobalStencilsVisible}
          active={globalStencilsVisible}
          icon={<StampIcon size={12} />}
          label="Stamp"
          accent="rgba(163, 118, 156, 1)"
          title={globalStencilsVisible ? 'Hide stamp' : 'Show stamp'}
        />
      </div>

      {/* All layers (character + global, unified) */}
      {allSortedLayers.map(layer => (
        <LayerGroup key={layer.id} layer={layer} />
      ))}

      {/* Empty state */}
      {allSortedLayers.length === 0 && (
        <div style={{
          fontSize: 10, color: '#b9ad9b', fontStyle: 'italic',
          textAlign: 'center', padding: '12px 0',
        }}>
          No voices yet. Add a character or global group.
        </div>
      )}

    </div>
  );
};

const WatercolorVisibilityToggle: React.FC<{
  onClick: () => void;
  active: boolean;
  icon: React.ReactNode;
  label: string;
  title: string;
  accent: string;
}> = ({ onClick, active, icon, label, title, accent }) => (
  <button
    onClick={onClick}
    title={title}
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      gap: 6,
      padding: '4px 9px 4px 8px',
      borderRadius: 11,
      fontSize: 12,
      fontWeight: active ? 600 : 500,
      background: active
        ? `linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(245,237,226,0.98) 100%),
           radial-gradient(circle at 18% 26%, ${accent.replace(', 1)', ', 0.26)')} 0%, ${accent.replace(', 1)', ', 0.14)')} 34%, rgba(255,255,255,0) 66%),
           radial-gradient(circle at 82% 74%, ${accent.replace(', 1)', ', 0.1)')} 0%, rgba(255,255,255,0) 46%)`
        : 'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(246,242,236,0.88) 100%)',
      color: active ? accent.replace(', 1)', ', 0.96)') : '#a79a89',
      border: `1px solid ${active ? accent.replace(', 1)', ', 0.34)') : 'rgba(139, 115, 85, 0.12)'}`,
      boxShadow: active
        ? `0 3px 8px ${accent.replace(', 1)', ', 0.14)')}, inset 0 1px 0 rgba(255,255,255,0.64)`
        : '0 1px 2px rgba(120, 98, 70, 0.05), inset 0 1px 0 rgba(255,255,255,0.52)',
      cursor: 'pointer',
      transition: 'all 0.15s',
      opacity: active ? 1 : 0.78,
    }}
    onMouseEnter={e => {
      e.currentTarget.style.transform = 'translateY(-0.5px)';
      e.currentTarget.style.boxShadow = active
        ? `0 4px 10px ${accent.replace(', 1)', ', 0.18)')}, inset 0 1px 0 rgba(255,255,255,0.64)`
        : '0 2px 6px rgba(120, 98, 70, 0.08), inset 0 1px 0 rgba(255,255,255,0.52)';
      e.currentTarget.style.opacity = '1';
    }}
    onMouseLeave={e => {
      e.currentTarget.style.transform = 'translateY(0)';
      e.currentTarget.style.boxShadow = active
        ? `0 3px 8px ${accent.replace(', 1)', ', 0.14)')}, inset 0 1px 0 rgba(255,255,255,0.64)`
        : '0 1px 2px rgba(120, 98, 70, 0.05), inset 0 1px 0 rgba(255,255,255,0.52)';
      e.currentTarget.style.opacity = active ? '1' : '0.78';
    }}
  >
    <span style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      width: 18,
      height: 18,
      borderRadius: 999,
      color: active ? accent.replace(', 1)', ', 0.96)') : '#ac9f90',
      background: active
        ? accent.replace(', 1)', ', 0.12)')
        : 'rgba(255,252,246,0.66)',
      boxShadow: active
        ? `inset 0 1px 0 ${accent.replace(', 1)', ', 0.18)')}`
        : 'inset 0 1px 0 rgba(255,255,255,0.52)',
    }}>
      {icon}
    </span>
    <span>{label}</span>
    <span
      style={{
        minWidth: 24,
        padding: '1px 6px',
        borderRadius: 999,
        fontSize: 9,
        fontWeight: 600,
        letterSpacing: '0.04em',
        textTransform: 'lowercase',
        color: active ? '#fffdf8' : '#8b7b66',
        background: active
          ? `linear-gradient(180deg, ${accent.replace(', 1)', ', 0.96)')} 0%, ${accent.replace(', 1)', ', 0.82)')} 100%)`
          : 'linear-gradient(180deg, rgba(255,255,255,0.78) 0%, rgba(237,229,216,0.94) 100%)',
        boxShadow: active
          ? `inset 0 1px 0 ${accent.replace(', 1)', ', 0.34)')}`
          : 'inset 0 1px 0 rgba(255,255,255,0.52)',
      }}
    >
      {active ? 'on' : 'off'}
    </span>
  </button>
);

// ── Individual layer group (header + body) ──

const LayerGroup: React.FC<{ layer: ConsistencyLayer }> = React.memo(({ layer }) => {
  const isDisabled = layer.enabled === false;
  const washTint = layer.characterMeta?.color ? `${layer.characterMeta.color}10` : 'rgba(186, 167, 137, 0.08)';
  return (
    <div style={{
      marginBottom: 6,
      border: `1px solid ${isDisabled ? 'rgba(155,141,118,0.08)' : 'rgba(155,141,118,0.14)'}`,
      borderRadius: 12,
      overflow: 'hidden',
      background: isDisabled
        ? 'linear-gradient(180deg, rgba(252,250,246,0.78) 0%, rgba(244,239,231,0.82) 100%)'
        : `linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(248,243,235,0.97) 100%), radial-gradient(circle at 14% 14%, ${washTint} 0%, rgba(255,255,255,0) 46%)`,
      boxShadow: isDisabled
        ? 'inset 0 1px 0 rgba(255,255,255,0.45)'
        : '0 10px 20px rgba(123, 102, 74, 0.05), inset 0 1px 0 rgba(255,255,255,0.6)',
      opacity: isDisabled ? 0.54 : (layer.textVisible ? 1 : 0.82),
      transition: 'opacity 0.2s, box-shadow 0.2s',
    }}>
      <LayerGroupHeader layer={layer} />
      {!layer.collapsed && <LayerGroupBody layer={layer} />}
    </div>
  );
});
