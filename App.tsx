import React from 'react';
import { SplitLayout } from './components/ui/Layouts';
import { WatercolorEditorPanel } from './components/WatercolorEditorPanel';
import { ContextPanel } from './components/context/ContextPanel';
import { useExperimentStore } from './store/experimentStore';
import { useStore } from './store';
import { ParticipantIdScreen } from './components/experiment/ParticipantIdScreen';
import { ExperimentHomeScreen } from './components/experiment/ExperimentHomeScreen';
import { useInteractionLogger } from './hooks/useInteractionLogger';
import { useStoreLogger } from './hooks/useStoreLogger';
import { ChevronLeft } from 'lucide-react';
import { HeaderActions } from './components/app/HeaderActions';
import { SettingsDialog } from './components/app/SettingsDialog';
import { HelpDialog } from './components/app/HelpDialog';
import { TourOverlay } from './components/app/TourOverlay';

const EditorTaskHeader: React.FC = () => {
  const novelTitle = useStore(s => s.novel.title);
  const activeSceneIndex = useStore(s => s.activeSceneIndex);
  const sceneTitle = useStore(s => s.novel.scenes[s.activeSceneIndex]?.title ?? '');
  const hasScenes = useStore(s => s.novel.scenes.length > 0);
  const zoomLevel = useStore(s => s.view.zoomLevel);
  const resetToUploadScreen = useStore(s => s.resetToUploadScreen);
  const experimentScreen = useExperimentStore(s => s.screen);
  const endTask = useExperimentStore(s => s.endTask);

  if (!hasScenes || zoomLevel === 1) return null;

  const handleBack = () => {
    if (experimentScreen === 'task') endTask();
    else resetToUploadScreen();
  };

  return (
    <div
      className="h-12 flex items-center px-5 justify-between shrink-0"
      style={{
        borderBottom: '1px solid rgba(139, 115, 85, 0.12)',
        background: 'rgba(255, 255, 255, 0.86)',
        backdropFilter: 'blur(8px)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
        <button
          onClick={handleBack}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: 6,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            color: '#78716c',
            transition: 'background 0.15s',
            flexShrink: 0,
          }}
          onMouseEnter={e => { e.currentTarget.style.background = 'rgba(0,0,0,0.06)'; }}
          onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
          title="Back to work selection"
        >
          <ChevronLeft size={18} />
        </button>
        <h1
          className="text-stone-800 truncate"
          style={{
            fontSize: 15,
            fontWeight: 600,
            fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
            margin: 0,
          }}
        >
          {novelTitle} / {sceneTitle}
        </h1>
      </div>

      <HeaderActions />
    </div>
  );
};

const EditorView: React.FC = () => {
  // Remount the editor when the document changes (New / Import / sample switch), so the
  // contentEditable surface never keeps text from the previous document.
  const workId = useStore(s => s.currentWorkId);
  return (
    <div className="h-screen w-screen overflow-hidden font-sans relative flex flex-col" style={{ background: '#e8e5e0' }}>
      <EditorTaskHeader />
      <div className="flex-1 overflow-hidden" style={{ padding: '20px' }}>
        <SplitLayout
          left={
            <div style={{ display: 'flex', gap: '12px', height: '100%' }}>
              <WatercolorEditorPanel key={workId ?? 'none'} hideMainHeader showToolbarOutside />
            </div>
          }
          right={<ContextPanel />}
          initialSplit={70}
        />
      </div>
    </div>
  );
};

const App: React.FC = () => {
  const screen = useExperimentStore((s) => s.screen);

  // Attach global interaction logging listeners
  useInteractionLogger();
  useStoreLogger();

  // Demo mode starts on the tutorial sample, so load it once on first render.
  React.useEffect(() => {
    const { demoMode, currentWorkId } = useExperimentStore.getState();
    if (demoMode && currentWorkId) {
      useStore.getState().loadSampleWithExtraction(currentWorkId);
    }
  }, []);

  let content: React.ReactNode;
  if (screen === 'participant_id') {
    content = <ParticipantIdScreen />;
  } else if (screen === 'home') {
    content = <ExperimentHomeScreen />;
  } else {
    // 'task' screen — editor with inline logging bar in header
    content = <EditorView />;
  }

  return (
    <>
      {content}
      <SettingsDialog />
      <HelpDialog />
      <TourOverlay />
    </>
  );
};

export default App;
