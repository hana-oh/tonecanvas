/**
 * LayerGroupHeader — Collapsible group header with visibility toggles.
 *
 * Character layers have two visibility toggles:
 *   - Eye: text visible (shows/hides character's text blocks)
 *   - Palette dot: color visible (shows/hides watercolor overlay)
 *
 * Global layers have a single Eye toggle.
 */

import React, { useCallback, useState } from 'react';
import {
  useConsistencyLayerStore,
  type ConsistencyLayer,
} from '../../store/consistencyLayerStore';
import { Eye, EyeOff, ChevronDown, ChevronRight, Focus, Palette } from 'lucide-react';

const StampIcon: React.FC<{ size?: number }> = ({ size = 11 }) => (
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

interface Props {
  layer: ConsistencyLayer;
}

export const LayerGroupHeader: React.FC<Props> = React.memo(({ layer }) => {
  const toggleTextVisible = useConsistencyLayerStore(s => s.toggleLayerTextVisible);
  const toggleCollapse = useConsistencyLayerStore(s => s.toggleLayerCollapse);
  const showOnlyLayerText = useConsistencyLayerStore(s => s.showOnlyLayerText);
  const updateLayer = useConsistencyLayerStore(s => s.updateLayer);

  // Determine if this layer is currently "focused" (solo visible)
  const isFocused = useConsistencyLayerStore(s => {
    const visibleLayers = s.layers.filter(l => l.textVisible);
    return visibleLayers.length === 1 && visibleLayers[0].id === layer.id;
  });

  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState(layer.name);

  const handleNameDoubleClick = useCallback(() => {
    setEditName(layer.name);
    setIsEditing(true);
  }, [layer.name]);

  const handleNameSubmit = useCallback(() => {
    if (editName.trim()) {
      updateLayer(layer.id, { name: editName.trim() });
    }
    setIsEditing(false);
  }, [editName, layer.id, updateLayer]);

  const chipCount = layer.toneChips.length;
  const termCount = layer.stencilTerms.length;
  const isCharacter = layer.type === 'character';
  const warmIconColor = '#a79a89';
  const warmActiveColor = '#8f7f6e';
  const layerColor = layer.characterMeta?.color || '#94a3b8';

  return (
    <div
      data-consistency-layer-id={layer.id}
      style={{
        display: 'flex', alignItems: 'center', gap: 4,
        padding: '4px 7px',
        background: 'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(249,245,238,0.94) 100%)',
        borderBottom: layer.collapsed ? 'none' : '1px solid rgba(155,141,118,0.08)',
        cursor: 'pointer',
        userSelect: 'none',
      }}
    >
      {/* Type icon — with colored circular background matching character color */}
      <div style={{
        width: 24,
        height: 24,
        borderRadius: '50%',
        background: `${layerColor}18`,
        border: `1.5px solid ${layerColor}40`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}>
        <span style={{ fontSize: 12, lineHeight: 1 }}>
          {layer.emoji ?? (isCharacter ? '📁' : '📖')}
        </span>
      </div>

      {/* Name */}
      {isEditing ? (
        <input
          autoFocus
          value={editName}
          onChange={e => setEditName(e.target.value)}
          onBlur={handleNameSubmit}
          onKeyDown={e => {
            if (e.key === 'Enter') handleNameSubmit();
            if (e.key === 'Escape') setIsEditing(false);
          }}
          style={{
            flex: 1, fontSize: 12, fontWeight: 500,
            padding: '1px 4px', borderRadius: 4,
            border: '1px solid rgba(171,157,136,0.3)', outline: 'none',
            background: 'rgba(255,252,246,0.94)',
            color: '#5b5147',
            minWidth: 0,
          }}
          onClick={e => e.stopPropagation()}
        />
      ) : (
        <span
          onDoubleClick={handleNameDoubleClick}
          style={{
            flex: 1, fontSize: 14, fontWeight: 500, color: '#5b5147',
            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
            minWidth: 0,
          }}
        >
          {layer.name}
        </span>
      )}

      {/* Collapsed badges */}
      {layer.collapsed && (chipCount > 0 || termCount > 0) && (
        <div style={{ display: 'flex', gap: 3, flexShrink: 0 }}>
          {chipCount > 0 && (
            <HeaderPill icon={<Palette size={11} />} label={String(chipCount)} />
          )}
          {termCount > 0 && (
            <HeaderPill icon={<StampIcon size={11} />} label={String(termCount)} />
          )}
        </div>
      )}

      {/* Controls — focus + collapse */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
        <PillIconButton
          title={layer.textVisible ? 'Hide this layer' : 'Show this layer'}
          onClick={(e) => { e.stopPropagation(); toggleTextVisible(layer.id); }}
          active={layer.textVisible}
          color={warmIconColor}
          activeColor={warmActiveColor}
        >
          {layer.textVisible ? <Eye size={15} /> : <EyeOff size={15} />}
        </PillIconButton>

        {/* Show only this layer (focus) */}
        <button
          title={isFocused ? 'Show all characters' : 'Show only this character'}
          onClick={(e) => { e.stopPropagation(); showOnlyLayerText(layer.id); }}
          style={{
            width: 26,
            height: 22,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: isFocused ? 'rgba(244, 238, 229, 0.98)' : 'rgba(255,252,246,0.84)',
            border: isFocused ? '1.5px solid rgba(155,141,118,0.24)' : '1px solid rgba(155,141,118,0.14)',
            cursor: 'pointer',
            padding: 0,
            color: isFocused ? warmActiveColor : warmIconColor,
            borderRadius: 4,
            transition: 'all 0.15s',
          }}
          onMouseEnter={e => {
            if (!isFocused) e.currentTarget.style.background = 'rgba(244,238,229,0.94)';
          }}
          onMouseLeave={e => {
            if (!isFocused) e.currentTarget.style.background = 'rgba(255,252,246,0.84)';
          }}
        >
          <Focus size={15} />
        </button>

        {/* Collapse/expand */}
        <PillIconButton
          title={layer.collapsed ? 'Expand' : 'Collapse'}
          onClick={(e) => { e.stopPropagation(); toggleCollapse(layer.id); }}
        >
          {layer.collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
        </PillIconButton>
      </div>
    </div>
  );
});

const HeaderPill: React.FC<{
  icon: React.ReactNode;
  label: string;
}> = ({ icon, label }) => (
  <div
    style={{
      height: 20,
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      padding: '0 6px',
      borderRadius: 4,
      border: '1px solid rgba(155,141,118,0.14)',
      background: 'rgba(255,252,246,0.84)',
      color: '#9f9385',
      fontSize: 10,
      fontWeight: 500,
      lineHeight: 1,
    }}
  >
    {icon}
    <span>{label}</span>
  </div>
);

// ── Pill icon button ──

const PillIconButton: React.FC<{
  title?: string;
  onClick: (e: React.MouseEvent) => void;
  children: React.ReactNode;
  active?: boolean;
  color?: string;
  activeColor?: string;
}> = ({ title, onClick, children, active = false, color = '#b0aaa2', activeColor = '#78716c' }) => (
  <button
    title={title}
    onClick={onClick}
    style={{
      width: 26, height: 22,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(255,252,246,0.84)',
      border: '1px solid rgba(155,141,118,0.14)',
      cursor: 'pointer',
      padding: 0,
      color: active ? activeColor : color,
      borderRadius: 4,
      transition: 'background 0.15s, color 0.15s, border-color 0.15s',
    }}
    onMouseEnter={e => {
      e.currentTarget.style.background = 'rgba(244,238,229,0.94)';
    }}
    onMouseLeave={e => {
      e.currentTarget.style.background = 'rgba(255,252,246,0.84)';
    }}
  >
    {children}
  </button>
);
