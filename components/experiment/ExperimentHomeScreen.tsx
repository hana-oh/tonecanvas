import React from 'react';
import { useExperimentStore } from '../../store/experimentStore';
import { useStore } from '../../store';
import { SAMPLE_WORKS, TUTORIAL_WORK } from '../../constants';
import { LogOut, Upload, BookOpen } from 'lucide-react';

const TaskButton: React.FC<{
  onClick: () => void;
  badge: React.ReactNode;
  badgeBg: string;
  badgeColor: string;
  title: string;
  author: string;
  description: string;
  borderColor?: string;
  hoverBg?: string;
  hoverBorder?: string;
  bg?: string;
}> = ({ onClick, badge, badgeBg, badgeColor, title, author, description, borderColor = 'rgba(139,115,85,0.12)', hoverBg = 'rgba(245,158,11,0.06)', hoverBorder = 'rgba(245,158,11,0.3)', bg = 'rgba(255,255,255,0.7)' }) => (
  <button
    onClick={onClick}
    style={{
      display: 'flex', alignItems: 'center', gap: 14,
      padding: '14px 18px', borderRadius: 10, width: '100%',
      border: `1px solid ${borderColor}`, background: bg,
      cursor: 'pointer', textAlign: 'left', transition: 'all 0.15s',
    }}
    onMouseEnter={e => { e.currentTarget.style.background = hoverBg; e.currentTarget.style.borderColor = hoverBorder; }}
    onMouseLeave={e => { e.currentTarget.style.background = bg; e.currentTarget.style.borderColor = borderColor; }}
  >
    <div style={{
      width: 32, height: 32, borderRadius: 8, background: badgeBg,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0, fontSize: 12, fontWeight: 700, color: badgeColor,
    }}>
      {badge}
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 2 }}>
        <span style={{ fontSize: 15, fontWeight: 600, color: '#292524' }}>{title}</span>
        <span style={{ fontSize: 11, color: '#a8a29e' }}>{author}</span>
      </div>
      <p style={{ fontSize: 12, color: '#78716c', lineHeight: 1.5, margin: 0 }}>{description}</p>
    </div>
  </button>
);

const SectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p style={{ fontSize: 11, color: '#a8a29e', marginBottom: 8, fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
    {children}
  </p>
);

export const ExperimentHomeScreen: React.FC = () => {
  const { participantId, startTask, exitExperiment, demoMode } = useExperimentStore();

  const mainTasks = SAMPLE_WORKS.filter(w => w.taskGroup === 1 && w.id !== TUTORIAL_WORK.id);
  const subTasks = SAMPLE_WORKS.filter(w => w.taskGroup === 2);

  return (
    <div
      className="h-screen w-screen flex flex-col items-center"
      style={{ background: 'linear-gradient(135deg, #fefce8 0%, #fff7ed 50%, #fef3c7 100%)', overflowY: 'auto' }}
    >
      <div style={{ width: 520, padding: '48px 40px', margin: 'auto 0' }}>
        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <h1 className="font-pencil" style={{ fontSize: 28, color: '#292524', marginBottom: 6 }}>
            ToneCanvas
          </h1>
          <p style={{ fontSize: 13, color: '#a8a29e' }}>
            {demoMode
              ? 'Pick a sample to try ToneCanvas. Samples open without an API key.'
              : <>Participant: <span style={{ fontWeight: 600, color: '#78716c' }}>{participantId}</span></>}
          </p>
        </div>

        {/* ── Tutorial ── */}
        <SectionLabel>{demoMode ? 'Sample' : 'Tutorial'}</SectionLabel>
        <div style={{ marginBottom: 24 }}>
          <TaskButton
            onClick={() => startTask(TUTORIAL_WORK.id, `Tutorial — ${TUTORIAL_WORK.title}`)}
            badge={<BookOpen size={15} />}
            badgeBg="rgba(99,102,241,0.1)" badgeColor="#6366f1"
            title={TUTORIAL_WORK.title} author={TUTORIAL_WORK.author}
            description={TUTORIAL_WORK.description}
            borderColor="rgba(99,102,241,0.2)" bg="rgba(99,102,241,0.04)"
            hoverBg="rgba(99,102,241,0.08)" hoverBorder="rgba(99,102,241,0.35)"
          />
        </div>

        {/* ── Main Task ── */}
        {mainTasks.length > 0 && (<>
        <SectionLabel>{demoMode ? 'Samples' : 'Main Task'}</SectionLabel>
        <p style={{ fontSize: 12, color: '#78716c', marginBottom: 12 }}>
          {demoMode ? 'Compare tone in other scenes.' : 'Select the main task as instructed.'}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
          {mainTasks.map(work => (
            <TaskButton
              key={work.id}
              onClick={() => startTask(work.id, `Main ${work.variant} — ${work.title}`)}
              badge={work.variant}
              badgeBg="rgba(245,158,11,0.1)" badgeColor="#b45309"
              title={work.title} author={work.author} description={work.description}
            />
          ))}
        </div>

        </>)}

        {/* ── Sub Task ── */}
        {subTasks.length > 0 && (<>
        <SectionLabel>Sub Task</SectionLabel>
        <p style={{ fontSize: 12, color: '#78716c', marginBottom: 12 }}>
          Select a sample for further exploration.
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 24 }}>
          {subTasks.map(work => (
            <TaskButton
              key={work.id}
              onClick={() => startTask(work.id, `Sub ${work.variant} — ${work.title}`)}
              badge={work.variant}
              badgeBg="rgba(16,185,129,0.1)" badgeColor="#059669"
              title={work.title} author={work.author} description={work.description}
              borderColor="rgba(16,185,129,0.15)" hoverBg="rgba(16,185,129,0.06)" hoverBorder="rgba(16,185,129,0.3)"
            />
          ))}
        </div>
        </>)}

        {/* ── Free Exploration ── */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '4px 0 12px' }}>
          <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.12)' }} />
          <span style={{ fontSize: 11, color: '#a8a29e' }}>or explore freely</span>
          <div style={{ flex: 1, height: 1, background: 'rgba(139,115,85,0.12)' }} />
        </div>
        <div style={{ marginBottom: 32 }}>
          <TaskButton
            onClick={() => { useStore.getState().openDraft('', 'Untitled manuscript'); startTask('free', 'Free Exploration'); }}
            badge={<Upload size={15} />}
            badgeBg="rgba(120,113,108,0.08)" badgeColor="#78716c"
            title="Free Exploration" author=""
            description="Start from a blank page or import your own text. Analysis needs an OpenAI API key."
            borderColor="rgba(120,113,108,0.15)" bg="rgba(255,255,255,0.55)"
            hoverBg="rgba(120,113,108,0.06)" hoverBorder="rgba(120,113,108,0.3)"
          />
        </div>

        {/* Exit (study mode only) */}
        {!demoMode && <div style={{ textAlign: 'center' }}>
          <button
            onClick={exitExperiment}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              padding: '8px 20px', borderRadius: 8,
              border: '1px solid rgba(168,162,158,0.25)',
              background: 'transparent', color: '#a8a29e', fontSize: 12,
              cursor: 'pointer', transition: 'all 0.15s',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = 'rgba(168,162,158,0.5)'; e.currentTarget.style.color = '#78716c'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = 'rgba(168,162,158,0.25)'; e.currentTarget.style.color = '#a8a29e'; }}
          >
            <LogOut size={14} />
            Exit
          </button>
        </div>}
      </div>
    </div>
  );
};
