import React, { useEffect, useRef, useState } from 'react';
import { FilePlus2, FileUp, Sparkles, HelpCircle, Settings, Loader2 } from 'lucide-react';
import { useUiStore } from '../../store/uiStore';
import { useStore, visibleText } from '../../store';
import { useExperimentStore } from '../../store/experimentStore';
import { API_KEY_CHANGE_EVENT, hasOpenAIKey } from '../../lib/api-key';

/**
 * Right side of the editor header, like a document editor's toolbar:
 * New · Import · Analyze | Help · Settings
 */
export const HeaderActions: React.FC<{ showDocActions?: boolean }> = ({ showDocActions = true }) => {
  const openHelp = useUiStore((s) => s.openHelp);
  const openSettings = useUiStore((s) => s.openSettings);
  const demoMode = useExperimentStore((s) => s.demoMode);
  const currentWorkId = useStore((s) => s.currentWorkId);
  const isUploading = useStore((s) => s.isUploading);
  const hasText = useStore((s) => s.novel.scenes.some((sc) => sc.blocks.some((b) => visibleText(b.text).trim().length > 0)));
  const [hasKey, setHasKey] = useState(() => hasOpenAIKey());
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const sync = () => setHasKey(hasOpenAIKey());
    window.addEventListener(API_KEY_CHANGE_EVENT, sync);
    return () => window.removeEventListener(API_KEY_CHANGE_EVENT, sync);
  }, []);

  // Analyze applies to the user's own text (a draft, or a previously analyzed upload).
  const isOwnText = !!currentWorkId && (currentWorkId.startsWith('draft-') || currentWorkId.startsWith('upload-'));
  const isDraft = !!currentWorkId && currentWorkId.startsWith('draft-');

  const newDocument = () => {
    useStore.getState().openDraft('', 'Untitled manuscript');
  };

  const onImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const title = file.name.replace(/\.(txt|md|text)$/i, '') || 'Imported manuscript';
      useStore.getState().openDraft(text, title);
    };
    reader.readAsText(file);
  };

  const analyze = () => {
    if (!hasKey) {
      openSettings();
      return;
    }
    useStore.getState().analyzeCurrentText();
  };

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
      {demoMode && showDocActions && (
        <div data-tour="doc-actions" style={{ display: 'flex', alignItems: 'center', gap: 4, marginRight: 6 }}>
          <button type="button" onClick={newDocument} title="New blank manuscript" style={TEXT_BUTTON}>
            <FilePlus2 size={14} />
            New
          </button>
          <button type="button" onClick={() => fileInputRef.current?.click()} title="Import a .txt or .md file" style={TEXT_BUTTON}>
            <FileUp size={14} />
            Import
          </button>
          <input ref={fileInputRef} type="file" accept=".txt,.md,.text,text/plain,text/markdown" onChange={onImportFile} style={{ display: 'none' }} />
          {isOwnText && (
            <button
              type="button"
              onClick={analyze}
              disabled={isUploading || !hasText}
              title={
                !hasKey
                  ? 'Add an OpenAI API key in Settings to analyze'
                  : 'Detect speakers, add character icons, and paint each line\'s tone'
              }
              style={{
                ...TEXT_BUTTON,
                ...(isDraft && hasText ? PRIMARY_BUTTON : {}),
                opacity: isUploading || !hasText ? 0.5 : 1,
                cursor: isUploading || !hasText ? 'default' : 'pointer',
              }}
            >
              {isUploading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {isUploading ? 'Analyzing…' : isDraft ? 'Analyze' : 'Re-analyze'}
            </button>
          )}
        </div>
      )}
      <button
        type="button"
        data-tour="help"
        onClick={openHelp}
        title="Help and tutorial"
        aria-label="Help"
        style={ICON_BUTTON}
      >
        <HelpCircle size={17} />
      </button>
      <button
        type="button"
        data-tour="settings"
        onClick={openSettings}
        title={hasKey ? 'Settings' : 'Settings: add an OpenAI API key'}
        aria-label="Settings"
        style={{ ...ICON_BUTTON, position: 'relative' }}
      >
        <Settings size={17} />
        {!hasKey && (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              top: 4,
              right: 4,
              width: 7,
              height: 7,
              borderRadius: '50%',
              background: '#f59e0b',
              border: '1.5px solid #fff',
            }}
          />
        )}
      </button>
    </div>
  );
};

const ICON_BUTTON: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 30,
  height: 30,
  borderRadius: 7,
  border: 'none',
  background: 'transparent',
  color: '#78716c',
  cursor: 'pointer',
};

const TEXT_BUTTON: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  height: 30,
  padding: '0 10px',
  borderRadius: 7,
  border: '1px solid rgba(139, 115, 85, 0.22)',
  background: 'rgba(255, 255, 255, 0.7)',
  color: '#57534e',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};

const PRIMARY_BUTTON: React.CSSProperties = {
  background: '#b45309',
  borderColor: '#b45309',
  color: '#fff',
};
