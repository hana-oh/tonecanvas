/**
 * TaskStatusBar — Compact inline logging indicator.
 * Displayed next to the work title in the editor header.
 */

import React, { useState, useEffect } from 'react';
import { useExperimentStore } from '../../store/experimentStore';
import { getLogs } from '../../lib/interaction-logger';
import { Square, LayoutGrid } from 'lucide-react';

export const TaskStatusBar: React.FC = () => {
  const { endTask, isLogging, demoMode } = useExperimentStore();
  const [elapsed, setElapsed] = useState(0);
  const [logCount, setLogCount] = useState(0);

  useEffect(() => {
    if (!isLogging) return;
    const start = Date.now();
    const interval = setInterval(() => {
      setElapsed(Date.now() - start);
      setLogCount(getLogs().length);
    }, 1000);
    return () => clearInterval(interval);
  }, [isLogging]);

  // Demo mode: no recording, just a way back to the sample list.
  if (demoMode) {
    return (
      <button
        onClick={(e) => {
          e.stopPropagation();
          endTask();
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 4,
          padding: '3px 8px',
          borderRadius: 6,
          border: '1px solid rgba(120,113,108,0.25)',
          background: 'rgba(120,113,108,0.06)',
          color: '#57534e',
          fontSize: 10,
          fontWeight: 600,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <LayoutGrid size={10} />
        Samples
      </button>
    );
  }

  if (!isLogging) return null;

  const mins = Math.floor(elapsed / 60000);
  const secs = Math.floor((elapsed % 60000) / 1000);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      {/* REC dot + timer */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '2px 8px',
          borderRadius: 10,
          background: 'rgba(239,68,68,0.08)',
        }}
      >
        <div
          style={{
            width: 6,
            height: 6,
            borderRadius: '50%',
            background: '#ef4444',
            animation: 'rec-pulse 1.5s ease-in-out infinite',
          }}
        />
        <span style={{ fontSize: 10, fontFamily: 'monospace', color: '#b91c1c', fontWeight: 600 }}>
          {timeStr}
        </span>
        <span style={{ fontSize: 9, color: '#a8a29e' }}>
          ({logCount})
        </span>
      </div>

      {/* End Task button */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          endTask();
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 3,
          padding: '3px 8px',
          borderRadius: 6,
          border: '1px solid rgba(239,68,68,0.2)',
          background: 'rgba(239,68,68,0.06)',
          color: '#b91c1c',
          fontSize: 10,
          fontWeight: 600,
          cursor: 'pointer',
          transition: 'all 0.15s',
          whiteSpace: 'nowrap',
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(239,68,68,0.14)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(239,68,68,0.06)';
        }}
      >
        <Square size={8} />
        End & save
      </button>

      <style>{`
        @keyframes rec-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
};
