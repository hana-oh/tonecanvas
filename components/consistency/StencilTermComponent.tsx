/**
 * StencilTermComponent — Individual stencil term display.
 *
 * Click to expand: shows variants management + prompt editor.
 * Inline editing of primary term text.
 */

import React, { useCallback, useState } from 'react';
import {
  useConsistencyLayerStore,
  type StencilTerm,
} from '../../store/consistencyLayerStore';
import { STENCIL_LABELS } from '../../renderers/stencilShapes';
import { X } from 'lucide-react';

const TERM_PAPER = 'rgba(255,252,246,0.9)';
const TERM_PAPER_SOFT = 'rgba(252,248,242,0.82)';
const TERM_BORDER = 'rgba(155,141,118,0.12)';
const TERM_BORDER_STRONG = 'rgba(171,157,136,0.28)';
const TERM_INK = '#5c5147';
const TERM_MUTED = '#a79a89';
const TERM_TOOLTIP_BG = 'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(248,243,235,0.96) 100%)';
const TERM_TOOLTIP_BORDER = '1px solid rgba(155,141,118,0.16)';
const TERM_TOOLTIP_SHADOW = '0 6px 14px rgba(120,98,70,0.12), inset 0 1px 0 rgba(255,255,255,0.68)';
const TERM_ACCENT = '#8f7353';

interface Props {
  term: StencilTerm;
  layerId: string;
  locked: boolean;
}

export const StencilTermComponent: React.FC<Props> = React.memo(({ term, layerId, locked }) => {
  const updateStencilTerm = useConsistencyLayerStore(s => s.updateStencilTerm);
  const removeStencilTerm = useConsistencyLayerStore(s => s.removeStencilTerm);
  const addVariant = useConsistencyLayerStore(s => s.addVariant);
  const removeVariant = useConsistencyLayerStore(s => s.removeVariant);
  const [hovered, setHovered] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [editName, setEditName] = useState(term.primaryTerm);
  const [newVariant, setNewVariant] = useState('');

  const shapeLabel = STENCIL_LABELS[term.shape] ?? '★';
  const variantCount = term.variants.length;

  const handleToggleExpand = useCallback(() => {
    setExpanded(prev => !prev);
  }, []);

  const handleDelete = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (!locked) removeStencilTerm(layerId, term.id);
  }, [locked, layerId, term.id, removeStencilTerm]);

  const handleNameDoubleClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    if (locked) return;
    setEditName(term.primaryTerm);
    setEditingName(true);
  }, [term.primaryTerm, locked]);

  const handleNameSubmit = useCallback(() => {
    if (editName.trim() && editName.trim() !== term.primaryTerm) {
      updateStencilTerm(layerId, term.id, { primaryTerm: editName.trim() });
    }
    setEditingName(false);
  }, [editName, term.primaryTerm, layerId, term.id, updateStencilTerm]);

  const handleAddVariant = useCallback(() => {
    if (!newVariant.trim()) return;
    addVariant(layerId, term.id, {
      text: newVariant.trim(),
      language: 'auto',
      isPreferred: false,
    });
    setNewVariant('');
  }, [newVariant, layerId, term.id, addVariant]);

  const handleRemoveVariant = useCallback((variantText: string) => {
    removeVariant(layerId, term.id, variantText);
  }, [layerId, term.id, removeVariant]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
      <div
        onClick={handleToggleExpand}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: 'relative',
          display: 'inline-flex', alignItems: 'center', gap: 3,
          padding: '2px 7px', borderRadius: 8,
          fontSize: 12, color: '#5c5147', fontWeight: 500,
          background: expanded ? 'rgba(247,241,232,0.96)' : (hovered ? 'rgba(249,244,236,0.92)' : 'rgba(255,252,246,0.72)'),
          border: `1px solid ${expanded ? 'rgba(155,141,118,0.18)' : 'rgba(155,141,118,0.12)'}`,
          cursor: 'pointer',
          transition: 'background 0.15s, border-color 0.15s',
        }}
      >
        {/* Shape icon */}
        <span style={{ color: '#a79a89', fontSize: 10, lineHeight: 1 }}>
          {shapeLabel}
        </span>

        {/* Primary term (inline editable) */}
        {editingName ? (
          <input
            autoFocus
            value={editName}
            onChange={e => setEditName(e.target.value)}
            onBlur={handleNameSubmit}
            onKeyDown={e => {
              if (e.key === 'Enter') handleNameSubmit();
              if (e.key === 'Escape') setEditingName(false);
            }}
            onClick={e => e.stopPropagation()}
            style={{
              width: 80, padding: '1px 4px', fontSize: 12,
              borderRadius: 3, border: `1px solid ${TERM_BORDER_STRONG}`,
              outline: 'none', fontWeight: 500,
              background: 'rgba(255,252,246,0.96)',
              color: TERM_INK,
            }}
          />
        ) : (
          <span onDoubleClick={handleNameDoubleClick}>{term.primaryTerm}</span>
        )}

        {/* Variant count */}
        {variantCount > 0 && (
          <span style={{
            fontSize: 9, color: '#a79a89',
            background: 'rgba(164, 151, 132, 0.12)',
            padding: '0 3px', borderRadius: 3,
          }}>
            +{variantCount}
          </span>
        )}

        {/* Hover tooltip: variants (only when collapsed) */}
        {hovered && variantCount > 0 && !expanded && (
          <div style={{
            position: 'absolute', bottom: '100%', left: '50%',
            transform: 'translateX(-50%)', marginBottom: 4,
            padding: '3px 6px', borderRadius: 4,
            background: TERM_TOOLTIP_BG,
            border: TERM_TOOLTIP_BORDER,
            boxShadow: TERM_TOOLTIP_SHADOW,
            color: '#6a5e51',
            fontSize: 9, whiteSpace: 'nowrap', zIndex: 10,
            pointerEvents: 'none',
          }}>
            {term.variants.map(v => v.text).join(', ')}
          </div>
        )}

        {/* Delete on hover */}
        {hovered && !locked && (
          <span
            onClick={handleDelete}
            style={{
              fontSize: 10, color: '#b97b73',
              cursor: 'pointer', lineHeight: 1, fontWeight: 700,
            }}
          >
            ×
          </span>
        )}
      </div>

      {/* Expanded: variants + prompt */}
      {expanded && (
        <div style={{
          marginLeft: 8, marginTop: 2,
          padding: '4px 6px',
          borderRadius: 6,
          border: `1px solid ${TERM_BORDER}`,
          background: TERM_PAPER_SOFT,
        }}>
          {/* Variants section */}
          <div style={{ marginBottom: 4 }}>
            <div style={{
              fontSize: 12, fontWeight: 600, color: '#8e8172',
              textTransform: 'uppercase', marginBottom: 3,
            }}>
              Variants
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
              {term.variants.map(v => (
                <span
                  key={v.text}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: 2,
                    padding: '1px 5px', borderRadius: 4,
                    fontSize: 12, color: '#5c5147',
                    background: 'rgba(255,252,246,0.88)',
                    border: '1px solid rgba(155,141,118,0.1)',
                  }}
                >
                  {v.text}
                  {!locked && (
                    <X
                      size={8}
                      style={{ color: '#ef4444', cursor: 'pointer' }}
                      onClick={(e) => { e.stopPropagation(); handleRemoveVariant(v.text); }}
                    />
                  )}
                </span>
              ))}
              {!locked && (
                <form
                  onSubmit={e => { e.preventDefault(); handleAddVariant(); }}
                  onClick={e => e.stopPropagation()}
                  style={{ display: 'inline-flex', gap: 2 }}
                >
                  <input
                    value={newVariant}
                    onChange={e => setNewVariant(e.target.value)}
                    placeholder="+ variant"
                    style={{
                      width: 60, padding: '1px 4px', fontSize: 12,
                      borderRadius: 3, border: `1px dashed ${TERM_BORDER_STRONG}`,
                      outline: 'none', background: 'rgba(255,252,246,0.82)',
                      color: TERM_INK,
                    }}
                  />
                  {newVariant.trim() && (
                    <button
                      type="submit"
                      style={{
                        padding: '1px 4px', fontSize: 12, borderRadius: 3,
                        border: '1px solid rgba(171,157,136,0.18)',
                        background: [
                          'radial-gradient(circle at 24% 28%, rgba(180, 158, 121, 0.14) 0%, rgba(180, 158, 121, 0.06) 38%, rgba(255,255,255,0) 68%)',
                          'linear-gradient(180deg, rgba(255,252,246,0.98) 0%, rgba(246,241,232,0.96) 100%)',
                        ].join(', '),
                        color: TERM_ACCENT, cursor: 'pointer',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)',
                      }}
                    >
                      Add
                    </button>
                  )}
                </form>
              )}
            </div>
          </div>

        </div>
      )}
    </div>
  );
});
