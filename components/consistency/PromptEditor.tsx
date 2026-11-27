/**
 * InlinePromptEditor — Inline expandable prompt editor.
 *
 * Embeds directly within the panel (not a modal popup).
 * Used for layer default prompts, tone chip prompts, and stencil term prompts.
 * Collapses to a single line showing instruction preview, expands to full editing.
 */

import React, { useCallback, useState, useEffect } from 'react';
import type { PromptConfig, PromptExample } from '../../store/consistencyLayerStore';
import { Plus, Trash2, ChevronDown, ChevronRight } from 'lucide-react';

const PROMPT_PAPER = 'rgba(255,252,246,0.94)';
const PROMPT_PAPER_SOFT = 'rgba(249,244,236,0.76)';
const PROMPT_BORDER = 'rgba(171,157,136,0.2)';
const PROMPT_BORDER_STRONG = 'rgba(171,157,136,0.32)';
const PROMPT_INK = '#5b5147';
const PROMPT_MUTED = '#a79a89';
const PROMPT_ACCENT = '#9a7a4e';
const PROMPT_ACCENT_SOFT = 'rgba(154,122,78,0.12)';
const PROMPT_SUCCESS = '#7c8d67';
const PROMPT_SUCCESS_BG = 'rgba(124,141,103,0.12)';
const PROMPT_DIRTY = '#b9894d';

interface Props {
  prompt: PromptConfig;
  onSave: (prompt: PromptConfig) => void;
  label?: string;         // e.g., "Default Prompt", "Brush Prompt", "Term Prompt"
  compact?: boolean;      // If true, starts collapsed
  locked?: boolean;
}

export const InlinePromptEditor: React.FC<Props> = ({
  prompt, onSave, label = 'Prompt', compact = true, locked = false,
}) => {
  const [expanded, setExpanded] = useState(!compact);
  const [instruction, setInstruction] = useState(prompt.systemInstruction);
  const [examples, setExamples] = useState<PromptExample[]>([...prompt.examples]);
  const [enabled, setEnabled] = useState(prompt.enabled);
  const [priority, setPriority] = useState(prompt.priority);
  const [dirty, setDirty] = useState(false);

  // Sync from prop when prompt changes externally
  useEffect(() => {
    setInstruction(prompt.systemInstruction);
    setExamples([...prompt.examples]);
    setEnabled(prompt.enabled);
    setPriority(prompt.priority);
    setDirty(false);
  }, [prompt]);

  const markDirty = useCallback(() => setDirty(true), []);

  const handleSave = useCallback(() => {
    const newPrompt: PromptConfig = {
      systemInstruction: instruction,
      examples: examples.filter(ex => ex.before || ex.after),
      enabled: enabled || !!instruction.trim(),
      priority,
    };
    onSave(newPrompt);
    setDirty(false);
  }, [instruction, examples, enabled, priority, onSave]);

  const handleAddExample = useCallback(() => {
    setExamples(prev => [...prev, { before: '', after: '', note: '' }]);
    markDirty();
  }, [markDirty]);

  const handleRemoveExample = useCallback((idx: number) => {
    setExamples(prev => prev.filter((_, i) => i !== idx));
    markDirty();
  }, [markDirty]);

  const handleUpdateExample = useCallback((idx: number, field: keyof PromptExample, value: string) => {
    setExamples(prev => prev.map((ex, i) => i === idx ? { ...ex, [field]: value } : ex));
    markDirty();
  }, [markDirty]);

  const hasContent = !!instruction.trim() || examples.length > 0;
  const preview = instruction.trim()
    ? instruction.trim().slice(0, 60) + (instruction.length > 60 ? '...' : '')
    : '(empty)';

  return (
    <div style={{
      borderRadius: 6,
      border: `1px solid ${hasContent ? PROMPT_BORDER_STRONG : 'rgba(139,115,85,0.08)'}`,
      background: hasContent
        ? 'linear-gradient(180deg, rgba(255,252,246,0.96) 0%, rgba(247,241,232,0.92) 100%)'
        : 'linear-gradient(180deg, rgba(255,252,246,0.78) 0%, rgba(248,244,237,0.7) 100%)',
      overflow: 'hidden',
      marginTop: 3,
      boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5)',
    }}>
      {/* Toggle header */}
      <button
        onClick={() => setExpanded(!expanded)}
        style={{
          display: 'flex', alignItems: 'center', gap: 4,
          width: '100%', padding: '3px 6px',
          background: 'none', border: 'none', cursor: 'pointer',
          fontSize: 9, color: hasContent ? PROMPT_ACCENT : PROMPT_MUTED,
          fontWeight: 500, textAlign: 'left',
        }}
      >
        {expanded ? <ChevronDown size={9} /> : <ChevronRight size={9} />}
        <span style={{ fontWeight: 600 }}>{label}</span>
        {!expanded && hasContent && (
          <span style={{
            flex: 1, overflow: 'hidden', textOverflow: 'ellipsis',
            whiteSpace: 'nowrap', color: '#8b7c6b', fontWeight: 400,
          }}>
            — {preview}
          </span>
        )}
        {hasContent && enabled && (
          <span style={{
            fontSize: 7, color: PROMPT_SUCCESS, background: PROMPT_SUCCESS_BG,
            padding: '0 3px', borderRadius: 3, flexShrink: 0,
          }}>
            ON
          </span>
        )}
        {dirty && (
          <span style={{
            fontSize: 7, color: PROMPT_DIRTY, flexShrink: 0,
          }}>
            *
          </span>
        )}
      </button>

      {/* Expanded content */}
      {expanded && (
        <div style={{ padding: '4px 6px 6px' }}>
          {/* System instruction */}
          <textarea
            value={instruction}
            onChange={e => { setInstruction(e.target.value); markDirty(); }}
            placeholder="LLM instructions for this context..."
            rows={3}
            disabled={locked}
            style={{
              width: '100%', padding: '5px 7px', borderRadius: 6,
              border: `1px solid ${PROMPT_BORDER}`, outline: 'none',
              fontSize: 10, lineHeight: 1.5, color: PROMPT_INK,
              resize: 'vertical', fontFamily: 'inherit',
              background: locked ? 'rgba(252,248,242,0.82)' : PROMPT_PAPER,
              boxSizing: 'border-box',
              boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.56)',
            }}
            onFocus={e => (e.currentTarget.style.borderColor = PROMPT_ACCENT)}
            onBlur={e => (e.currentTarget.style.borderColor = PROMPT_BORDER)}
          />

          {/* Examples */}
          {examples.length > 0 && (
            <div style={{ marginTop: 4 }}>
              <div style={{
                fontSize: 8, fontWeight: 600, color: PROMPT_MUTED,
                textTransform: 'uppercase', marginBottom: 3,
              }}>
                Examples
              </div>
              {examples.map((ex, idx) => (
                <div key={idx} style={{
                  display: 'flex', gap: 3, marginBottom: 3,
                  padding: '3px 4px', borderRadius: 4,
                  background: PROMPT_PAPER_SOFT,
                  border: `1px solid ${PROMPT_BORDER}`,
                  alignItems: 'flex-start',
                }}>
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <input
                      value={ex.before}
                      onChange={e => handleUpdateExample(idx, 'before', e.target.value)}
                      placeholder="Before..."
                      disabled={locked}
                      style={{
                        width: '100%', padding: '2px 4px', fontSize: 9, borderRadius: 3,
                        border: `1px solid ${PROMPT_BORDER}`, outline: 'none', boxSizing: 'border-box',
                        background: PROMPT_PAPER,
                        color: PROMPT_INK,
                      }}
                    />
                    <input
                      value={ex.after}
                      onChange={e => handleUpdateExample(idx, 'after', e.target.value)}
                      placeholder="After..."
                      disabled={locked}
                      style={{
                        width: '100%', padding: '2px 4px', fontSize: 9, borderRadius: 3,
                        border: `1px solid ${PROMPT_BORDER}`, outline: 'none', boxSizing: 'border-box',
                        background: PROMPT_PAPER,
                        color: PROMPT_INK,
                      }}
                    />
                  </div>
                  {!locked && (
                    <button
                      onClick={() => handleRemoveExample(idx)}
                      style={{
                        background: 'none', border: 'none', cursor: 'pointer',
                        color: '#b97b73', padding: 1, marginTop: 2,
                      }}
                    >
                      <Trash2 size={9} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Bottom row: settings + actions */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6, marginTop: 4,
            flexWrap: 'wrap',
          }}>
            {!locked && (
              <button
                onClick={handleAddExample}
                style={{
                  display: 'flex', alignItems: 'center', gap: 2,
                  padding: '2px 5px', borderRadius: 4,
                  fontSize: 8, color: '#8b7c6b',
                  background: 'rgba(255,252,246,0.72)', border: `1px dashed ${PROMPT_BORDER_STRONG}`,
                  cursor: 'pointer',
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.46)',
                }}
              >
                <Plus size={8} /> Example
              </button>
            )}

            <label style={{
              display: 'flex', alignItems: 'center', gap: 3,
              fontSize: 9, color: '#75695f', cursor: locked ? 'default' : 'pointer',
            }}>
              <input
                type="checkbox"
                checked={enabled}
                onChange={e => { setEnabled(e.target.checked); markDirty(); }}
                disabled={locked}
                style={{ accentColor: PROMPT_ACCENT, width: 10, height: 10 }}
              />
              Enabled
            </label>

            <div style={{ flex: 1 }} />

            {dirty && !locked && (
              <button
                onClick={handleSave}
                style={{
                  padding: '3px 10px', borderRadius: 4,
                  fontSize: 9, fontWeight: 600, color: '#fffaf3',
                  background: `linear-gradient(180deg, ${PROMPT_ACCENT} 0%, #866945 100%)`,
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 1px 3px rgba(120,98,70,0.16), inset 0 1px 0 rgba(255,255,255,0.14)',
                }}
              >
                Save
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
