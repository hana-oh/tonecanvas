import React from 'react';
import { useStore } from '../../store';

export function TextFlowHeader() {
  const characters = useStore(s => s.novel.characters);
  const zoom = useStore(s => s.textFlowZoom);
  const setZoom = useStore(s => s.setTextFlowZoom);
  const sceneTitle = useStore(s => {
    const scene = s.novel.scenes[s.activeSceneIndex];
    return scene?.title || '';
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '8px 16px',
        borderBottom: '1px solid #e5e7eb',
        background: '#ffffff',
        flexShrink: 0,
        minHeight: 40,
      }}
    >
      {/* Scene title */}
      <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', marginRight: 8 }}>
        {sceneTitle || 'TextFlow'}
      </span>

      {/* Character legend */}
      <div style={{ display: 'flex', gap: 8, flex: 1, flexWrap: 'wrap' }}>
        {characters
          .filter(c => c.id !== 'narrator')
          .map(c => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                color: '#6b7280',
              }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  background: c.color,
                  flexShrink: 0,
                }}
              />
              <span>{c.name}</span>
            </div>
          ))}
      </div>

      {/* Zoom control */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
        <span style={{ fontSize: 10, color: '#9ca3af' }}>Zoom</span>
        <input
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={zoom}
          onChange={e => setZoom(parseFloat(e.target.value))}
          style={{ width: 80, accentColor: '#6366f1' }}
        />
        <span style={{ fontSize: 10, color: '#9ca3af', width: 28, textAlign: 'right' }}>
          {Math.round(zoom * 100)}%
        </span>
      </div>
    </div>
  );
}
