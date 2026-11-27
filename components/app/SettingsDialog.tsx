import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Check } from 'lucide-react';
import { Dialog } from './Dialog';
import { useUiStore } from '../../store/uiStore';
import { getEnvOpenAIKey, getStoredOpenAIKey, maskKey, setOpenAIKey } from '../../lib/api-key';

export const SettingsDialog: React.FC = () => {
  const open = useUiStore((s) => s.settingsOpen);
  const close = useUiStore((s) => s.closeSettings);

  const envKey = getEnvOpenAIKey();
  const [storedKey, setStoredKey] = useState(getStoredOpenAIKey());
  const [draft, setDraft] = useState('');
  const [reveal, setReveal] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  useEffect(() => {
    if (!open) return;
    setStoredKey(getStoredOpenAIKey());
    setDraft('');
    setReveal(false);
    setJustSaved(false);
  }, [open]);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setOpenAIKey(draft);
    setStoredKey(draft.trim());
    setDraft('');
    setJustSaved(true);
  };

  const remove = () => {
    setOpenAIKey('');
    setStoredKey('');
    setJustSaved(false);
  };

  return (
    <Dialog open={open} title="Settings" onClose={close}>
      <section>
        <h3 style={{ margin: '0 0 4px', fontSize: 13, fontWeight: 600 }}>OpenAI API key</h3>
        <p style={{ margin: '0 0 12px', fontSize: 12, lineHeight: 1.55, color: '#78716c' }}>
          Needed for live rewrites, the tone preview, and analyzing your own manuscript.
          The bundled sample opens without a key.
        </p>

        {envKey ? (
          <StatusLine ok>
            Using <code>VITE_OPENAI_API_KEY</code> from <code>.env.local</code> ({maskKey(envKey)}).
          </StatusLine>
        ) : (
          <>
            {storedKey ? (
              <StatusLine ok>
                {justSaved ? 'Saved. ' : ''}Active key: <code>{maskKey(storedKey)}</code>
                <button
                  type="button"
                  onClick={remove}
                  style={{
                    marginLeft: 'auto',
                    border: 'none',
                    background: 'transparent',
                    color: '#b91c1c',
                    fontSize: 11,
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Remove
                </button>
              </StatusLine>
            ) : (
              <StatusLine>No key yet. Live rewrites are off.</StatusLine>
            )}

            <form onSubmit={save} style={{ display: 'flex', gap: 6, marginTop: 10 }}>
              <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
                <input
                  type={reveal ? 'text' : 'password'}
                  autoFocus
                  autoComplete="off"
                  spellCheck={false}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => e.stopPropagation()}
                  placeholder={storedKey ? 'Paste a new key to replace it' : 'sk-...'}
                  aria-label="OpenAI API key"
                  style={{
                    width: '100%',
                    padding: '7px 30px 7px 10px',
                    borderRadius: 8,
                    border: '1px solid rgba(139, 115, 85, 0.3)',
                    background: '#fff',
                    fontSize: 12,
                    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                    color: '#44403c',
                    outline: 'none',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setReveal((v) => !v)}
                  aria-label={reveal ? 'Hide key' : 'Show key'}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    display: 'flex',
                    border: 'none',
                    background: 'transparent',
                    color: '#a8a29e',
                    cursor: 'pointer',
                    padding: 2,
                  }}
                >
                  {reveal ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <button
                type="submit"
                disabled={!draft.trim()}
                style={{
                  padding: '7px 14px',
                  borderRadius: 8,
                  border: 'none',
                  background: draft.trim() ? '#57534e' : 'rgba(120,113,108,0.3)',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: draft.trim() ? 'pointer' : 'default',
                }}
              >
                Save
              </button>
            </form>
          </>
        )}

        <p style={{ margin: '12px 0 0', fontSize: 11, lineHeight: 1.5, color: '#a8a29e' }}>
          The key is kept only in this browser (localStorage) and is sent to OpenAI through the local dev server.
          You can create one at{' '}
          <a href="https://platform.openai.com/api-keys" target="_blank" rel="noreferrer" style={{ color: '#78716c' }}>
            platform.openai.com/api-keys
          </a>
          .
        </p>
      </section>
    </Dialog>
  );
};

const StatusLine: React.FC<{ ok?: boolean; children: React.ReactNode }> = ({ ok, children }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 6,
      padding: '7px 10px',
      borderRadius: 8,
      fontSize: 12,
      background: ok ? 'rgba(16, 185, 129, 0.07)' : 'rgba(245, 158, 11, 0.08)',
      color: ok ? '#047857' : '#b45309',
    }}
  >
    {ok && <Check size={13} />}
    {children}
  </div>
);
