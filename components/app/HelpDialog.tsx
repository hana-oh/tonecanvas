import React from 'react';
import { MousePointer2, Paintbrush, Pipette, Stamp, Eraser, PlayCircle } from 'lucide-react';
import { Dialog } from './Dialog';
import { useUiStore } from '../../store/uiStore';

const TOOLS: { icon: React.ReactNode; name: string; key: string; text: string }[] = [
  { icon: <MousePointer2 size={14} />, name: 'Select', key: 'V', text: "Click a line to see its tone on the palette and its speaker in the Character Layer." },
  { icon: <Paintbrush size={14} />, name: 'Brush', key: 'B', text: 'Set a tone on the palette, then paint over lines to rewrite them in that tone.' },
  { icon: <Pipette size={14} />, name: 'Spoid', key: 'I', text: "Pick up a line's tone and load it onto the palette." },
  { icon: <Eraser size={14} />, name: 'Sponge', key: 'S', text: 'Soften a strong tone back toward neutral.' },
  { icon: <Stamp size={14} />, name: 'Stamp', key: 'T', text: 'Replace a name or term (for example "the girl" → "Alice") across the text.' },
];

export const HelpDialog: React.FC = () => {
  const open = useUiStore((s) => s.helpOpen);
  const close = useUiStore((s) => s.closeHelp);
  const startTour = useUiStore((s) => s.startTour);

  return (
    <Dialog open={open} title="How to use ToneCanvas" onClose={close} width={520}>
      <button
        type="button"
        onClick={startTour}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          width: '100%',
          marginBottom: 18,
          padding: '12px 14px',
          borderRadius: 10,
          border: '1px solid rgba(180, 83, 9, 0.25)',
          background: 'rgba(245, 158, 11, 0.08)',
          color: '#92400e',
          textAlign: 'left',
          cursor: 'pointer',
        }}
      >
        <PlayCircle size={22} />
        <span>
          <span style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>Start the interactive tutorial</span>
          <span style={{ display: 'block', fontSize: 11.5, color: '#b45309' }}>
            A step-by-step walkthrough on the screen. Use Next to move through it.
          </span>
        </span>
      </button>
      <Section title="Read the canvas">
        <p style={P}>
          Each line of dialogue gets a watercolor wash. Its color mixes the line's tone across seven dimensions
          (cold–warm, serious–playful, calm–intense, indirect–direct, blunt–polite, casual–formal, hesitant–assertive),
          so a change in a character's voice shows up as a change in color.
        </p>
        <p style={P}>
          Dialogue lines show the speaker's icon on the left. ToneCanvas detects who is speaking automatically,
          and a new manuscript gets its speakers and icons when it is analyzed.
        </p>
      </Section>

      <Section title="Tools (left toolbar)">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {TOOLS.map((t) => (
            <div key={t.name} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 26,
                  height: 26,
                  flexShrink: 0,
                  borderRadius: 7,
                  background: 'rgba(120, 113, 108, 0.08)',
                  color: '#57534e',
                }}
              >
                {t.icon}
              </span>
              <div style={{ fontSize: 12, lineHeight: 1.5, color: '#57534e' }}>
                <strong style={{ color: '#292524' }}>{t.name}</strong>{' '}
                <kbd style={KBD}>{t.key}</kbd>
                <div>{t.text}</div>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Tone Palette">
        <p style={P}>
          Drag the sliders to set a target tone. The water bucket dilutes how strong the tone is.
          The preview sentence shows how that tone would sound (needs an OpenAI API key).
        </p>
      </Section>

      <Section title="Character Layer">
        <p style={P}>
          Each character has a brief, saved tone presets, and stamp terms. Use the eye icon to show or hide
          that character's washes, and filter the canvas to one character at a time.
        </p>
      </Section>

      <Section title="Your own manuscript" last>
        <p style={P}>
          <strong>New</strong> opens a blank page you can type or paste into. <strong>Import</strong> loads a .txt or .md file.
          Then click <strong>Analyze</strong> to detect speakers, add character icons, and paint each line's tone.
          Analysis and rewrites need an OpenAI API key, which you can add under <strong>Settings</strong> (gear icon).
        </p>
      </Section>
    </Dialog>
  );
};

const P: React.CSSProperties = { margin: '0 0 6px', fontSize: 12, lineHeight: 1.6, color: '#57534e' };
const KBD: React.CSSProperties = {
  display: 'inline-block',
  padding: '0 5px',
  marginLeft: 2,
  borderRadius: 4,
  border: '1px solid rgba(120, 113, 108, 0.25)',
  fontSize: 10,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  color: '#78716c',
  background: '#fff',
};

const Section: React.FC<{ title: string; last?: boolean; children: React.ReactNode }> = ({ title, last, children }) => (
  <section style={{ marginBottom: last ? 0 : 16 }}>
    <h3
      style={{
        margin: '0 0 6px',
        fontSize: 11,
        fontWeight: 600,
        letterSpacing: 0.4,
        textTransform: 'uppercase',
        color: '#a8a29e',
      }}
    >
      {title}
    </h3>
    {children}
  </section>
);
