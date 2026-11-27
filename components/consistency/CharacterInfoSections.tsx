/**
 * CharacterInfoSections — User-friendly display of character attributes and writing style.
 *
 * Replaces raw prompt display with structured, readable sections:
 * - CharacterAttributesSection: 기본 정보 (성별, 연령, 인칭, 호칭)
 * - WritingStyleSection: 말투 특성 (어미, 설정/특징)
 *
 * Double-click to edit any field.
 */

import React, { useState, useCallback } from 'react';
import { ChevronDown, ChevronRight, User, MessageSquare, Pencil, X, Plus } from 'lucide-react';
import type { CharacterInfo } from '../../store/consistencyLayerStore';

// ── Shared styles ──

const sectionHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  padding: '4px 0',
  cursor: 'pointer',
  fontSize: 11,
  fontWeight: 600,
  color: '#7c7267',
  userSelect: 'none',
};

const sectionContentStyle: React.CSSProperties = {
  padding: '4px 0 8px 16px',
  fontSize: 11,
  color: '#5d5349',
  lineHeight: 1.5,
};

const WARM_CHIP_BG = 'rgba(189, 167, 134, 0.14)';
const WARM_CHIP_COLOR = '#83694b';
const PAPER_FIELD_BG = 'rgba(252, 248, 241, 0.92)';
const PAPER_FIELD_BORDER = 'rgba(155, 141, 118, 0.1)';
const PAPER_FIELD_STRONG = 'rgba(171, 157, 136, 0.28)';

const labelStyle: React.CSSProperties = {
  color: '#75695f',
  fontWeight: 500,
  marginRight: 4,
};

const valueStyle: React.CSSProperties = {
  color: '#4d4338',
  background: PAPER_FIELD_BG,
  padding: '3px 8px',
  borderRadius: 6,
  border: `1px solid ${PAPER_FIELD_BORDER}`,
  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.46)',
};

const chipStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 2,
  padding: '3px 8px',
  marginRight: 4,
  marginBottom: 2,
  background: 'rgba(252, 248, 241, 0.92)',
  borderRadius: 6,
  border: '1px solid rgba(155, 141, 118, 0.1)',
  fontSize: 12,
  color: '#4d4338',
};

const editableStyle: React.CSSProperties = {
  cursor: 'pointer',
  borderRadius: 6,
  padding: '3px 8px',
  background: PAPER_FIELD_BG,
  border: `1px solid ${PAPER_FIELD_BORDER}`,
};

const inputStyle: React.CSSProperties = {
  padding: '4px 6px',
  fontSize: 11,
  border: `1px solid ${PAPER_FIELD_STRONG}`,
  borderRadius: 6,
  outline: 'none',
  background: 'rgba(255,252,246,0.96)',
  color: '#4d4338',
};

// ── Editable Value Component ──

interface EditableValueProps {
  value: string;
  onSave: (newValue: string) => void;
  placeholder?: string;
  style?: React.CSSProperties;
  multiline?: boolean;
}

const EditableValue: React.FC<EditableValueProps> = ({
  value,
  onSave,
  placeholder = '(none)',
  style,
  multiline = false,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const handleDoubleClick = useCallback(() => {
    setDraft(value);
    setEditing(true);
  }, [value]);

  const handleSave = useCallback(() => {
    onSave(draft);
    setEditing(false);
  }, [draft, onSave]);

  const handleCancel = useCallback(() => {
    setDraft(value);
    setEditing(false);
  }, [value]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !multiline) {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      handleCancel();
    }
  }, [multiline, handleSave, handleCancel]);

  if (editing) {
    return multiline ? (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <textarea
          autoFocus
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={handleSave}
          rows={4}
          style={{
            ...inputStyle,
            width: '100%',
            resize: 'vertical',
            fontFamily: 'inherit',
            lineHeight: 1.5,
          }}
        />
      </div>
    ) : (
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={handleKeyDown}
        onBlur={handleSave}
        style={{ ...inputStyle, ...style }}
      />
    );
  }

  return (
    <span
      onDoubleClick={handleDoubleClick}
      style={{
        ...valueStyle,
        ...editableStyle,
        ...style,
        color: value ? '#4d4338' : '#a79a89',
      }}
      title="Double-click to edit"
    >
      {value || placeholder}
    </span>
  );
};

// ── Editable Chip List ──

interface EditableChipListProps {
  items: string[];
  onSave: (items: string[]) => void;
  chipColor?: string;
  chipBg?: string;
}

const EditableChipList: React.FC<EditableChipListProps> = ({
  items,
  onSave,
  chipColor = '#5d5349',
  chipBg = 'rgba(245, 238, 228, 0.9)',
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(items.join(', '));

  const handleDoubleClick = useCallback(() => {
    setDraft(items.join(', '));
    setEditing(true);
  }, [items]);

  const handleSave = useCallback(() => {
    const newItems = draft.split(',').map(s => s.trim()).filter(Boolean);
    onSave(newItems);
    setEditing(false);
  }, [draft, onSave]);

  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        value={draft}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Enter') handleSave();
          if (e.key === 'Escape') setEditing(false);
        }}
        onBlur={handleSave}
        placeholder="Separate with commas"
        style={{ ...inputStyle, width: '100%' }}
      />
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 2,
        cursor: 'pointer',
        padding: '4px 6px',
        borderRadius: 8,
        background: 'rgba(252, 248, 241, 0.86)',
        border: '1px solid rgba(155, 141, 118, 0.08)',
        transition: 'all 0.15s',
      }}
      onDoubleClick={handleDoubleClick}
      title="Double-click to edit"
    >
      {items.map((item, idx) => (
        <span key={idx} style={{ ...chipStyle, background: chipBg, color: chipColor }}>
          {item}
        </span>
      ))}
      {items.length === 0 && (
        <span style={{ ...chipStyle, color: '#b2a595', fontStyle: 'italic' }}>
          (none - double-click to add)
        </span>
      )}
    </div>
  );
};

// ── Editable Key-Value Chips (for addressingOthers) ──

interface EditableKeyValueChipsProps {
  items: Record<string, string>;
  onSave: (items: Record<string, string>) => void;
}

const EditableKeyValueChips: React.FC<EditableKeyValueChipsProps> = ({ items, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  const handleDoubleClick = useCallback(() => {
    const text = Object.entries(items).map(([k, v]) => `${k}: ${v}`).join('\n');
    setDraft(text);
    setEditing(true);
  }, [items]);

  const handleSave = useCallback(() => {
    const newItems: Record<string, string> = {};
    draft.split('\n').forEach(line => {
      const colonIdx = line.indexOf(':');
      if (colonIdx > 0) {
        const key = line.slice(0, colonIdx).trim();
        const value = line.slice(colonIdx + 1).trim();
        if (key && value) newItems[key] = value;
      }
    });
    onSave(newItems);
    setEditing(false);
  }, [draft, onSave]);

  if (editing) {
    return (
      <div>
        <textarea
          autoFocus
          value={draft}
          onChange={e => setDraft(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') setEditing(false);
          }}
          onBlur={handleSave}
          placeholder="Target: Form of address (one per line)"
          rows={4}
          style={{
            ...inputStyle,
            width: '100%',
            resize: 'vertical',
            fontFamily: 'inherit',
            lineHeight: 1.5,
          }}
        />
        <div style={{ fontSize: 9, color: '#a79a89', marginTop: 2 }}>
          e.g., Duchess: formal speech
        </div>
      </div>
    );
  }

  const entries = Object.entries(items);

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 2,
        cursor: 'pointer',
        padding: '4px 6px',
        borderRadius: 8,
        background: 'rgba(252, 248, 241, 0.86)',
        border: '1px solid rgba(155, 141, 118, 0.08)',
        transition: 'all 0.15s',
      }}
      onDoubleClick={handleDoubleClick}
      title="Double-click to edit"
    >
      {entries.map(([target, addressing]) => (
        <span key={target} style={chipStyle}>
          {target}: {addressing}
        </span>
      ))}
      {entries.length === 0 && (
        <span style={{ ...chipStyle, color: '#b2a595', fontStyle: 'italic' }}>
          (none - double-click to add)
        </span>
      )}
    </div>
  );
};

// ── Character Brief Section ──
// Five fields: Name, Age, Description, Addressing Style, Voice Notes

interface CharacterAttributesSectionProps {
  info?: CharacterInfo;
  characterName: string;
  defaultExpanded?: boolean;
  onUpdate?: (info: CharacterInfo) => void;
  onUpdateName?: (name: string) => void;
  locked?: boolean;
}

export const CharacterAttributesSection: React.FC<CharacterAttributesSectionProps> = ({
  info,
  characterName,
  defaultExpanded = false,
  onUpdate,
  onUpdateName,
  locked = false,
}) => {
  const handleUpdate = useCallback((field: keyof CharacterInfo, value: any) => {
    if (!onUpdate || locked) return;
    onUpdate({ ...info, [field]: value });
  }, [info, onUpdate, locked]);

  return (
    <div style={{ marginBottom: 6 }}>
      {/* Section header */}
      <div style={{
        fontSize: 11,
        fontWeight: 700,
        color: '#7c7267',
        letterSpacing: '0.04em',
        textTransform: 'uppercase',
        marginBottom: 7,
      }}>
        Character Brief
      </div>

      {/* Five-field grid */}
      <div style={{
        fontSize: 12,
        color: '#4d4338',
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        gap: '5px 10px',
        alignItems: 'start',
        paddingLeft: 4,
      }}>

        {/* 1. Name */}
        <span style={labelStyle}>Name</span>
        <div>
          {locked ? (
            <span style={valueStyle}>{characterName}</span>
          ) : (
            <EditableValue
              value={characterName}
              onSave={v => onUpdateName?.(v || characterName)}
              placeholder="(not set)"
            />
          )}
        </div>

        {/* 2. Age */}
        <span style={labelStyle}>Age</span>
        <div>
          {locked ? (
            <span style={valueStyle}>{info?.age || '-'}</span>
          ) : (
            <EditableValue
              value={info?.age || ''}
              onSave={v => handleUpdate('age', v || undefined)}
              placeholder="(not set)"
            />
          )}
        </div>

        {/* 3. Description */}
        <span style={labelStyle}>Description</span>
        <div>
          {locked ? (
            <span style={{ ...valueStyle, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
              {info?.description || '-'}
            </span>
          ) : (
            <EditableValue
              value={info?.description || ''}
              onSave={v => handleUpdate('description', v || undefined)}
              placeholder="(double-click to add)"
              multiline
            />
          )}
        </div>

        {/* 4. Addressing Style */}
        <span style={labelStyle}>Addressing</span>
        <div>
          {locked ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
              {Object.entries(info?.addressingOthers || {}).map(([target, form]) => (
                <span key={target} style={chipStyle}>{target}: {form}</span>
              ))}
              {!info?.addressingOthers && <span style={{ ...valueStyle, color: '#a79a89' }}>-</span>}
            </div>
          ) : (
            <EditableKeyValueChips
              items={info?.addressingOthers || {}}
              onSave={v => handleUpdate('addressingOthers', v)}
            />
          )}
        </div>

        {/* 5. Voice Notes */}
        <span style={labelStyle}>Voice Notes</span>
        <div>
          {locked ? (
            <span style={{ ...valueStyle, whiteSpace: 'pre-wrap', lineHeight: 1.5, fontStyle: info?.voiceNotes ? 'normal' : 'italic', color: info?.voiceNotes ? '#4d4338' : '#a79a89' }}>
              {info?.voiceNotes || '-'}
            </span>
          ) : (
            <EditableValue
              value={info?.voiceNotes || ''}
              onSave={v => handleUpdate('voiceNotes', v || undefined)}
              placeholder="e.g., short, clipped sentences; avoids contractions"
              multiline
            />
          )}
        </div>
      </div>
    </div>
  );
};

// ── Writing Style Section ──

interface WritingStyleSectionProps {
  info?: CharacterInfo;
  defaultExpanded?: boolean;
  onUpdate?: (info: CharacterInfo) => void;
  locked?: boolean;
}

export const WritingStyleSection: React.FC<WritingStyleSectionProps> = ({
  info,
  defaultExpanded = true,
  onUpdate,
  locked = false,
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);

  const handleUpdate = useCallback((field: keyof CharacterInfo, value: any) => {
    if (!onUpdate || locked) return;
    onUpdate({ ...info, [field]: value });
  }, [info, onUpdate, locked]);

  // Check if there's any style data to show
  const hasData = info && (
    (info.sentenceEndings?.length ?? 0) > 0 ||
    info.description
  );

  if (!hasData && !onUpdate) return null;

  return (
    <div style={{ borderBottom: '1px solid rgba(139, 115, 85, 0.08)', marginBottom: 4 }}>
      <div style={sectionHeaderStyle} onClick={() => setExpanded(!expanded)}>
        {expanded ? <ChevronDown size={10} /> : <ChevronRight size={10} />}
        <MessageSquare size={10} />
        <span>Speech Style</span>
      </div>

      {expanded && (
        <div style={sectionContentStyle}>
          {/* Sentence endings as chips */}
          <div style={{ marginBottom: 6 }}>
            <div style={{ ...labelStyle, marginBottom: 3 }}>Sentence Endings:</div>
            {locked ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
                {info?.sentenceEndings?.map((ending, idx) => (
                  <span key={idx} style={{
                    ...chipStyle,
                    background: WARM_CHIP_BG,
                    color: WARM_CHIP_COLOR,
                  }}>
                    {ending}
                  </span>
                ))}
              </div>
            ) : (
              <EditableChipList
                items={info?.sentenceEndings || []}
                onSave={items => handleUpdate('sentenceEndings', items)}
                chipColor={WARM_CHIP_COLOR}
                chipBg={WARM_CHIP_BG}
              />
            )}
          </div>

          {/* Description - formatted as readable text */}
          <div>
            <div style={{ ...labelStyle, marginBottom: 2 }}>Description:</div>
            {locked ? (
              <div style={{
                ...valueStyle,
                background: 'rgba(252,248,241,0.86)',
                padding: '6px 8px',
                borderRadius: 6,
                border: `1px solid ${PAPER_FIELD_BORDER}`,
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
              }}>
                {info?.description || '(no description)'}
              </div>
            ) : (
              <div
                onDoubleClick={() => {}}
                style={{
                  background: 'rgba(252,248,241,0.86)',
                  padding: '6px 8px',
                  borderRadius: 6,
                  border: `1px solid ${PAPER_FIELD_BORDER}`,
                  lineHeight: 1.6,
                }}
              >
                <EditableValue
                  value={info?.description || ''}
                  onSave={v => handleUpdate('description', v || undefined)}
                  placeholder="(double-click to add description)"
                  multiline
                  style={{ width: '100%' }}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
