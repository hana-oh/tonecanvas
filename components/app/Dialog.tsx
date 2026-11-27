import React, { useEffect } from 'react';
import { X } from 'lucide-react';

/** Small modal shell shared by the Settings and Help dialogs. */
export const Dialog: React.FC<{
  open: boolean;
  title: string;
  onClose: () => void;
  width?: number;
  children: React.ReactNode;
}> = ({ open, title, onClose, width = 440, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="presentation"
      onMouseDown={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: 'rgba(41, 37, 36, 0.28)',
        backdropFilter: 'blur(2px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          width,
          maxWidth: '100%',
          maxHeight: '100%',
          overflowY: 'auto',
          background: '#fffdf9',
          borderRadius: 12,
          border: '1px solid rgba(139, 115, 85, 0.16)',
          boxShadow: '0 24px 48px rgba(41, 37, 36, 0.18)',
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          color: '#292524',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '14px 18px',
            borderBottom: '1px solid rgba(139, 115, 85, 0.12)',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{
              display: 'flex',
              border: 'none',
              background: 'transparent',
              color: '#78716c',
              cursor: 'pointer',
              padding: 4,
              borderRadius: 6,
            }}
          >
            <X size={16} />
          </button>
        </div>
        <div style={{ padding: '16px 18px 18px' }}>{children}</div>
      </div>
    </div>
  );
};
