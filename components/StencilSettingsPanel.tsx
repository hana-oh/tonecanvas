/**
 * StencilSettingsPanel — Glossary/terminology management panel.
 * Shown in Panel C when Stencil tool is active.
 *
 * Interaction: drag to select a word → LLM finds similar terms → manage & unify.
 */

import React, { useState, useCallback, useMemo } from 'react';
import { useStore } from '../store';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { X, Search, Replace, Loader, Edit3, Check } from 'lucide-react';

// Color palette for stencil groups
const GROUP_COLORS = [
  '#b45309', '#0369a1', '#15803d', '#9333ea',
  '#dc2626', '#0891b2', '#c2410c', '#4f46e5',
];

export const StencilSettingsPanel: React.FC = () => {
  const scene = useStore(s => s.novel.scenes[s.activeSceneIndex]);
  const blocks = scene?.blocks ?? [];
  const updateBlockText = useStore(s => s.updateBlockText);
  const stencilGroups = useWatercolorStore(s => s.stencilGroups);
  const addStencilGroupSimple = useWatercolorStore(s => s.addStencilGroupSimple);
  const addTermToGroup = useWatercolorStore(s => s.addTermToGroup);
  const removeTermFromGroup = useWatercolorStore(s => s.removeTermFromGroup);
  const removeStencilGroup = useWatercolorStore(s => s.removeStencilGroup);
  const setPrimaryTerm = useWatercolorStore(s => s.setPrimaryTerm);
  const stencilSearching = useWatercolorStore(s => s.stencilSearching);

  const [newTerm, setNewTerm] = useState('');
  const [addSynonymGroupId, setAddSynonymGroupId] = useState<string | null>(null);
  const [synonymInput, setSynonymInput] = useState('');
  const [editingPrimaryId, setEditingPrimaryId] = useState<string | null>(null);
  const [editingPrimaryValue, setEditingPrimaryValue] = useState('');

  // Count occurrences of all terms in blocks for each stencil group
  const groupOccurrences = useMemo(() => {
    const result: Record<string, { term: string; count: number }[]> = {};
    for (const g of stencilGroups) {
      const allTerms = [g.primaryTerm, ...g.synonyms];
      const termResults: { term: string; count: number }[] = [];
      for (const term of allTerms) {
        let count = 0;
        const regex = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        for (const b of blocks) {
          const matches = b.text.match(regex);
          if (matches) count += matches.length;
        }
        termResults.push({ term, count });
      }
      result[g.id] = termResults;
    }
    return result;
  }, [stencilGroups, blocks]);

  // Replace all synonyms with primary term
  const handleReplaceAll = useCallback((groupId: string) => {
    const group = stencilGroups.find(g => g.id === groupId);
    if (!group) return;
    for (const syn of group.synonyms) {
      const regex = new RegExp(syn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      for (const b of blocks) {
        if (regex.test(b.text)) {
          updateBlockText(b.id, b.text.replace(regex, group.primaryTerm));
        }
      }
    }
  }, [stencilGroups, blocks, updateBlockText]);

  const handleAddTerm = useCallback(() => {
    if (!newTerm.trim()) return;
    addStencilGroupSimple(newTerm.trim());
    setNewTerm('');
  }, [newTerm, addStencilGroupSimple]);

  const handleAddSynonym = useCallback((groupId: string) => {
    if (!synonymInput.trim()) return;
    addTermToGroup(groupId, synonymInput.trim());
    setSynonymInput('');
    setAddSynonymGroupId(null);
  }, [synonymInput, addTermToGroup]);

  const handleSavePrimary = useCallback((groupId: string) => {
    if (editingPrimaryValue.trim()) {
      setPrimaryTerm(groupId, editingPrimaryValue.trim());
    }
    setEditingPrimaryId(null);
  }, [editingPrimaryValue, setPrimaryTerm]);

  return (
    <div style={{ padding: '8px 12px' }}>
      <div style={sectionLabel}>Glossary</div>

      {/* Usage guide */}
      <div style={{
        fontSize: 10, color: '#78716c', lineHeight: 1.5,
        padding: '6px 8px', marginBottom: 8,
        borderRadius: 6,
        background: 'rgba(147,51,234,0.04)',
        border: '1px solid rgba(147,51,234,0.1)',
      }}>
        Drag to select a term in text and<br />
        AI will automatically find similar expressions.<br />
        Use <strong style={{ color: '#9333ea' }}>Unify All</strong> to apply consistent spelling.
      </div>

      {/* Loading indicator */}
      {stencilSearching && (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '6px 8px', marginBottom: 6,
          borderRadius: 6,
          background: 'rgba(147,51,234,0.06)',
          border: '1px solid rgba(147,51,234,0.12)',
          fontSize: 10, color: '#9333ea',
        }}>
          <Loader size={12} style={{ animation: 'spin 1s linear infinite' }} />
          Searching for similar terms...
        </div>
      )}

      {/* Stencil term groups */}
      {stencilGroups.length === 0 && !stencilSearching && (
        <div style={{ fontSize: 10, color: '#a8a29e', padding: '4px 0', marginBottom: 6 }}>
          Drag words in text to add them to the glossary.
        </div>
      )}

      {stencilGroups.map((g, gi) => {
        const groupColor = GROUP_COLORS[gi % GROUP_COLORS.length];
        const totalCount = (groupOccurrences[g.id] || []).reduce((sum, o) => sum + o.count, 0);

        return (
          <div
            key={g.id}
            style={{
              padding: '6px 8px',
              marginBottom: 5,
              borderRadius: 6,
              border: `1px solid ${groupColor}20`,
              background: `${groupColor}06`,
            }}
          >
            {/* Primary term header */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginBottom: 3 }}>
              <div style={{
                width: 8, height: 8, borderRadius: 2,
                background: groupColor, flexShrink: 0,
              }} />
              {editingPrimaryId === g.id ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 2, flex: 1 }}>
                  <input
                    autoFocus
                    value={editingPrimaryValue}
                    onChange={e => setEditingPrimaryValue(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') handleSavePrimary(g.id); if (e.key === 'Escape') setEditingPrimaryId(null); }}
                    style={{
                      flex: 1, fontSize: 11, fontWeight: 600, padding: '1px 4px',
                      borderRadius: 4, border: `1px solid ${groupColor}40`, outline: 'none',
                    }}
                  />
                  <button
                    onClick={() => handleSavePrimary(g.id)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: groupColor }}
                  >
                    <Check size={12} />
                  </button>
                </div>
              ) : (
                <>
                  <span style={{ fontSize: 11, fontWeight: 600, color: '#57534e', flex: 1 }}>
                    {g.primaryTerm}
                  </span>
                  <button
                    onClick={() => { setEditingPrimaryId(g.id); setEditingPrimaryValue(g.primaryTerm); }}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#a8a29e' }}
                    title="Edit primary term"
                  >
                    <Edit3 size={10} />
                  </button>
                </>
              )}
              {totalCount > 0 && (
                <span style={{
                  fontSize: 9, color: groupColor,
                  background: `${groupColor}12`, padding: '0 4px', borderRadius: 6,
                }}>
                  <Search size={8} style={{ display: 'inline', verticalAlign: 'middle', marginRight: 1 }} />
                  {totalCount}
                </span>
              )}
              <button
                onClick={() => removeStencilGroup(g.id)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#a8a29e' }}
                title="Delete"
              >
                <X size={12} />
              </button>
            </div>

            {/* Synonyms */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, marginBottom: 4 }}>
              {g.synonyms.map(syn => {
                const occ = groupOccurrences[g.id]?.find(o => o.term === syn);
                return (
                  <span
                    key={syn}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 2,
                      padding: '1px 5px', fontSize: 10, borderRadius: 8,
                      background: `${groupColor}10`, color: '#78716c',
                    }}
                  >
                    {syn}
                    {occ && occ.count > 0 && (
                      <span style={{ fontSize: 8, color: groupColor, fontWeight: 600 }}>({occ.count})</span>
                    )}
                    <button
                      onClick={() => removeTermFromGroup(g.id, syn)}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: '#a8a29e', fontSize: 8, lineHeight: 1 }}
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
              {addSynonymGroupId === g.id ? (
                <input
                  autoFocus
                  value={synonymInput}
                  onChange={e => setSynonymInput(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') handleAddSynonym(g.id); if (e.key === 'Escape') setAddSynonymGroupId(null); }}
                  onBlur={() => setAddSynonymGroupId(null)}
                  placeholder="Synonym..."
                  style={{
                    width: 60, fontSize: 10, padding: '1px 4px', borderRadius: 4,
                    border: `1px solid ${groupColor}30`, outline: 'none',
                  }}
                />
              ) : (
                <button
                  onClick={() => { setAddSynonymGroupId(g.id); setSynonymInput(''); }}
                  style={{ fontSize: 10, color: groupColor, background: 'none', border: 'none', cursor: 'pointer', padding: '1px 3px' }}
                >
                  + Add
                </button>
              )}
            </div>

            {/* Replace all → primary term */}
            {g.synonyms.length > 0 && (
              <button
                onClick={() => handleReplaceAll(g.id)}
                style={{
                  display: 'flex', alignItems: 'center', gap: 3,
                  fontSize: 9, padding: '2px 6px', borderRadius: 4,
                  border: `1px solid ${groupColor}30`,
                  background: `${groupColor}08`,
                  color: groupColor, cursor: 'pointer',
                }}
              >
                <Replace size={10} />
                Unify all to "{g.primaryTerm}"
              </button>
            )}
          </div>
        );
      })}

      {/* Add new stencil term */}
      <div style={{ display: 'flex', gap: 4, alignItems: 'center', marginTop: 6 }}>
        <input
          value={newTerm}
          onChange={e => setNewTerm(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') handleAddTerm(); }}
          placeholder="Enter term manually..."
          style={{
            fontSize: 10, padding: '3px 6px', borderRadius: 4,
            border: '1px solid rgba(139,115,85,0.15)', flex: 1, outline: 'none',
          }}
        />
        <button
          onClick={handleAddTerm}
          disabled={!newTerm.trim()}
          style={{
            fontSize: 10, padding: '3px 8px', borderRadius: 4,
            border: '1px solid rgba(147,51,234,0.3)',
            background: 'rgba(147,51,234,0.06)',
            color: '#9333ea', cursor: 'pointer',
            opacity: !newTerm.trim() ? 0.4 : 1,
          }}
        >
          Add
        </button>
      </div>

      {/* CSS for spinner animation */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>
    </div>
  );
};

const sectionLabel: React.CSSProperties = {
  fontSize: 10,
  fontWeight: 600,
  color: '#a8a29e',
  marginBottom: 4,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
};
