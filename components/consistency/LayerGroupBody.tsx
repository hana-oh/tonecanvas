/**
 * LayerGroupBody — Expanded content showing character info, writing style, and tone/term chips.
 *
 * For character layers: shows structured CharacterAttributesSection and WritingStyleSection
 * For global layers: shows inline prompt editor
 */

import React, { useCallback, useState } from 'react';
import {
  useConsistencyLayerStore,
  type ConsistencyLayer,
  type CharacterInfo,
  DEFAULT_PROMPT,
} from '../../store/consistencyLayerStore';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { toneToHex } from '../watercolor/lib/toneToColor';
import { ToneChipComponent } from './ToneChipComponent';
import { StencilTermComponent } from './StencilTermComponent';
import { InlinePromptEditor } from './PromptEditor';
import { CharacterAttributesSection } from './CharacterInfoSections';
import { Plus } from 'lucide-react';

interface Props {
  layer: ConsistencyLayer;
}

export const LayerGroupBody: React.FC<Props> = React.memo(({ layer }) => {
  const addToneChip = useConsistencyLayerStore(s => s.addToneChip);
  const addStencilTerm = useConsistencyLayerStore(s => s.addStencilTerm);
  const updateCharacterInfo = useConsistencyLayerStore(s => s.updateCharacterInfo);
  const updateLayer = useConsistencyLayerStore(s => s.updateLayer);
  const brushTone = useWatercolorStore(s => s.brushTone);

  const [addingChip, setAddingChip] = useState(false);
  const [chipName, setChipName] = useState('');
  const [addingTerm, setAddingTerm] = useState(false);
  const [termName, setTermName] = useState('');

  const handleAddChip = useCallback(() => {
    if (!chipName.trim()) return;
    addToneChip(layer.id, {
      name: chipName.trim(),
      toneValues: { ...brushTone },
      color: toneToHex(brushTone),
      brushPrompt: { ...DEFAULT_PROMPT },
    });
    setChipName('');
    setAddingChip(false);
  }, [chipName, brushTone, layer.id, addToneChip]);

  const handleAddTerm = useCallback(() => {
    if (!termName.trim()) return;
    addStencilTerm(layer.id, {
      primaryTerm: termName.trim(),
      variants: [],
      shape: 'star',
      shapeColor: layer.characterMeta?.color ?? '#b45309',
      termPrompt: { ...DEFAULT_PROMPT },
    });
    setTermName('');
    setAddingTerm(false);
  }, [termName, layer.id, layer.characterMeta?.color, addStencilTerm]);

  const updatePrompt = useConsistencyLayerStore(s => s.updatePrompt);

  const handleSaveDefaultPrompt = useCallback((prompt: typeof layer.defaultPrompt) => {
    updatePrompt({ level: 'layer', layerId: layer.id }, prompt);
  }, [layer.id, updatePrompt]);

  const handleUpdateCharacterInfo = useCallback((info: CharacterInfo) => {
    updateCharacterInfo(layer.id, info);
  }, [layer.id, updateCharacterInfo]);

  const handleUpdateName = useCallback((name: string) => {
    updateLayer(layer.id, { name });
  }, [layer.id, updateLayer]);

  // Check if this is a character layer with info
  const isCharacterLayer = layer.type === 'character' && layer.characterMeta;
  const charInfo = layer.characterMeta?.info;

  return (
    <div style={{ padding: '8px 10px 10px', background: 'rgba(255,250,244,0.45)' }}>
      {/* ── Character Info Sections (for character layers) ── */}
      {isCharacterLayer && (
        <>
          <CharacterAttributesSection
            info={charInfo}
            characterName={layer.name}
            defaultExpanded={false}
            onUpdate={handleUpdateCharacterInfo}
            onUpdateName={handleUpdateName}
            locked={layer.locked}
          />
          {/* Separator line */}
          <div style={{
            height: 1,
            background: 'rgba(155, 141, 118, 0.1)',
            margin: '10px 0 12px',
          }} />
        </>
      )}

      {/* ── Default Prompt (only for global layers) ── */}
      {!isCharacterLayer && (
        <>
          <InlinePromptEditor
            prompt={layer.defaultPrompt}
            onSave={handleSaveDefaultPrompt}
            label="Default Prompt"
            compact
            locked={layer.locked}
          />
          {/* Separator line */}
          <div style={{
            height: 1,
            background: 'rgba(155, 141, 118, 0.1)',
            margin: '10px 0 12px',
          }} />
        </>
      )}

      {/* ── Tone Chips Section ── */}
      <div style={{ marginBottom: 6 }}>
        <div style={{
          fontSize: 12,
          fontWeight: 600,
          color: '#6f665d',
          marginBottom: 5,
        }}>
          Tone Presets
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          {layer.toneChips.map(chip => (
            <ToneChipComponent key={chip.id} chip={chip} layerId={layer.id} locked={layer.locked} />
          ))}

          {/* Add tone button or input */}
          {!layer.locked && (
            addingChip ? (
              <form
                onSubmit={e => { e.preventDefault(); handleAddChip(); }}
                style={{ display: 'inline-flex', gap: 2 }}
              >
                <input
                  autoFocus
                  value={chipName}
                  onChange={e => setChipName(e.target.value)}
                  onBlur={() => { if (!chipName.trim()) setAddingChip(false); }}
                  placeholder="Tone..."
                  style={{
                    width: 60, padding: '2px 5px', fontSize: 12, borderRadius: 6,
                    border: '1px solid rgba(155,141,118,0.18)', outline: 'none',
                    background: 'rgba(255,252,246,0.92)',
                  }}
                />
              </form>
            ) : (
              <button
                onClick={() => { setChipName(''); setAddingChip(true); }}
                title="Add tone"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 2,
                  padding: '2px 6px', borderRadius: 8,
                  fontSize: 12, color: '#a49683',
                  background: 'rgba(255,252,246,0.56)',
                  border: '1px dashed rgba(171,157,136,0.28)',
                  cursor: 'pointer',
                }}
              >
                <Plus size={10} /> Tone
              </button>
            )
          )}

          {/* Empty state */}
          {layer.toneChips.length === 0 && !addingChip && (
            <span style={{ fontSize: 12, color: '#b9ad9b', fontStyle: 'italic' }}>
              No tones yet
            </span>
          )}
        </div>
      </div>

      {/* ── Stamp Terms Section ── */}
      <div>
        <div style={{
          fontSize: 12,
          fontWeight: 600,
          color: '#6f665d',
          marginBottom: 5,
        }}>
          Stamp Terms
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
          {layer.stencilTerms.map(term => (
            <StencilTermComponent key={term.id} term={term} layerId={layer.id} locked={layer.locked} />
          ))}

          {/* Add term button or input */}
          {!layer.locked && (
            addingTerm ? (
              <form
                onSubmit={e => { e.preventDefault(); handleAddTerm(); }}
                style={{ display: 'inline-flex', gap: 2 }}
              >
                <input
                  autoFocus
                  value={termName}
                  onChange={e => setTermName(e.target.value)}
                  onBlur={() => { if (!termName.trim()) setAddingTerm(false); }}
                  placeholder="Stamp..."
                  style={{
                    width: 60, padding: '2px 5px', fontSize: 12, borderRadius: 6,
                    border: '1px solid rgba(155,141,118,0.18)', outline: 'none',
                    background: 'rgba(255,252,246,0.92)',
                  }}
                />
              </form>
            ) : (
              <button
                onClick={() => { setTermName(''); setAddingTerm(true); }}
                title="Add stamp term"
                style={{
                  display: 'inline-flex', alignItems: 'center', gap: 2,
                  padding: '2px 6px', borderRadius: 8,
                  fontSize: 12, color: '#a49683',
                  background: 'rgba(255,252,246,0.56)',
                  border: '1px dashed rgba(171,157,136,0.28)',
                  cursor: 'pointer',
                }}
              >
                <Plus size={10} /> Stamp
              </button>
            )
          )}

          {/* Empty state */}
          {layer.stencilTerms.length === 0 && !addingTerm && (
            <span style={{ fontSize: 12, color: '#b9ad9b', fontStyle: 'italic' }}>
              No stamp terms yet
            </span>
          )}
        </div>
      </div>
    </div>
  );
});
