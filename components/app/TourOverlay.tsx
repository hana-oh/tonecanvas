import React, { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useUiStore, isTourDone } from '../../store/uiStore';
import { useStore } from '../../store';
import { useExperimentStore } from '../../store/experimentStore';

interface TourStep {
  /** value of the target element's data-tour attribute */
  target: string;
  title: string;
  body: string;
}

const STEPS: TourStep[] = [
  {
    target: 'canvas',
    title: 'Your manuscript',
    body: "Each line gets a watercolor wash that shows its tone, so a change in a character's voice shows up as a change in color. Dialogue lines show the speaker's icon on the left.",
  },
  {
    target: 'toolbar',
    title: 'Painting tools',
    body: 'Select (V) a line to inspect it. Brush (B) paints a new tone onto lines and rewrites them. Spoid (I) picks up a tone, Sponge (S) softens it, and Stamp (T) swaps names or terms.',
  },
  {
    target: 'palette',
    title: 'Tone Palette',
    body: 'Tone is split into seven dimensions. Drag a slider to set the tone you want. The water bucket controls how strong it is, and the blob shows the mixed color.',
  },
  {
    target: 'preview',
    title: 'Live preview',
    body: 'This sentence is rewritten in the tone you set, so you can hear it before you paint. It needs an OpenAI API key.',
  },
  {
    target: 'characters',
    title: 'Character Layer',
    body: "Each character's brief, saved tone presets, and stamp terms live here. Use the eye icon to show or hide one character's washes.",
  },
  {
    target: 'doc-actions',
    title: 'Your own text',
    body: 'New opens a blank page you can type or paste into. Import loads a .txt or .md file. Analyze detects who is speaking, adds character icons, and paints each line.',
  },
  {
    target: 'settings',
    title: 'Settings',
    body: 'Add your OpenAI API key here to turn on rewrites and analysis. The key stays in this browser.',
  },
  {
    target: 'help',
    title: "That's it",
    body: 'Open the guide or replay this tour any time from the ? button.',
  },
];

const PAD = 6;
const CARD_W = 310;
const GAP = 14;

type Rect = { top: number; left: number; width: number; height: number };

function findTarget(target: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-tour="${target}"]`);
}

function visibleRect(el: HTMLElement): Rect | null {
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const top = Math.max(r.top, 0);
  const left = Math.max(r.left, 0);
  const bottom = Math.min(r.bottom, vh);
  const right = Math.min(r.right, vw);
  if (bottom - top < 4 || right - left < 4) return null;
  return { top: top - PAD, left: left - PAD, width: right - left + PAD * 2, height: bottom - top + PAD * 2 };
}

function placeCard(rect: Rect | null, cardH: number): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!rect) return { top: vh / 2 - cardH / 2, left: vw / 2 - CARD_W / 2 };
  const clampTop = (t: number) => Math.min(Math.max(t, 12), vh - cardH - 12);
  const clampLeft = (l: number) => Math.min(Math.max(l, 12), vw - CARD_W - 12);
  // right of target
  if (rect.left + rect.width + GAP + CARD_W <= vw - 12) {
    return { top: clampTop(rect.top), left: rect.left + rect.width + GAP };
  }
  // left of target
  if (rect.left - GAP - CARD_W >= 12) {
    return { top: clampTop(rect.top), left: rect.left - GAP - CARD_W };
  }
  // below target
  if (rect.top + rect.height + GAP + cardH <= vh - 12) {
    return { top: rect.top + rect.height + GAP, left: clampLeft(rect.left + rect.width - CARD_W) };
  }
  // above target
  if (rect.top - GAP - cardH >= 12) {
    return { top: rect.top - GAP - cardH, left: clampLeft(rect.left) };
  }
  // overlap: bottom-right corner of the viewport
  return { top: vh - cardH - 16, left: vw - CARD_W - 16 };
}

/** Step-by-step coach marks with Back / Next, shown over the editor. */
export const TourOverlay: React.FC = () => {
  const step = useUiStore((s) => s.tourStep);
  const setStep = useUiStore((s) => s.setTourStep);
  const endTour = useUiStore((s) => s.endTour);
  const startTour = useUiStore((s) => s.startTour);
  const screen = useExperimentStore((s) => s.screen);
  const demoMode = useExperimentStore((s) => s.demoMode);
  const hasScenes = useStore((s) => s.novel.scenes.length > 0);

  const [rect, setRect] = useState<Rect | null>(null);
  const [cardH, setCardH] = useState(170);
  const cardRef = React.useRef<HTMLDivElement>(null);

  // First visit: start the tour once the sample is on screen.
  useEffect(() => {
    if (!demoMode || screen !== 'task' || !hasScenes || isTourDone()) return;
    const t = window.setTimeout(() => {
      if (useUiStore.getState().tourStep === null && !isTourDone()) startTour();
    }, 900);
    return () => window.clearTimeout(t);
  }, [demoMode, screen, hasScenes, startTour]);

  const measure = useCallback(() => {
    if (step === null) return;
    const el = findTarget(STEPS[step].target);
    setRect(el ? visibleRect(el) : null);
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [step]);

  useLayoutEffect(() => {
    if (step === null) return;
    const el = findTarget(STEPS[step].target);
    el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
    const raf = requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step, measure]);

  const next = useCallback(() => {
    if (step === null) return;
    if (step >= STEPS.length - 1) endTour();
    else setStep(step + 1);
  }, [step, setStep, endTour]);

  const back = useCallback(() => {
    if (step === null || step === 0) return;
    setStep(step - 1);
  }, [step, setStep]);

  useEffect(() => {
    if (step === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); endTour(); }
      else if (e.key === 'ArrowRight' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); back(); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [step, next, back, endTour]);

  if (step === null || screen !== 'task') return null;

  const current = STEPS[step];
  const pos = placeCard(rect, cardH);
  const isLast = step === STEPS.length - 1;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 900 }} aria-live="polite">
      {/* click-blocker (also dims everything when the target is not on screen) */}
      <div
        style={{ position: 'absolute', inset: 0, background: rect ? 'transparent' : 'rgba(28, 25, 23, 0.5)' }}
        onMouseDown={(e) => e.preventDefault()}
      />
      {rect && (
        <div
          style={{
            position: 'fixed',
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            borderRadius: 10,
            boxShadow: '0 0 0 9999px rgba(28, 25, 23, 0.5)',
            outline: '2px solid rgba(251, 191, 36, 0.9)',
            pointerEvents: 'none',
            transition: 'top 0.25s ease, left 0.25s ease, width 0.25s ease, height 0.25s ease',
          }}
        />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={`Tutorial step ${step + 1} of ${STEPS.length}: ${current.title}`}
        style={{
          position: 'fixed',
          top: pos.top,
          left: pos.left,
          width: CARD_W,
          background: '#fffdf9',
          borderRadius: 12,
          border: '1px solid rgba(139, 115, 85, 0.18)',
          boxShadow: '0 18px 40px rgba(28, 25, 23, 0.25)',
          padding: '14px 16px 12px',
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          transition: 'top 0.25s ease, left 0.25s ease',
        }}
      >
        <div style={{ fontSize: 10, fontWeight: 600, letterSpacing: 0.4, color: '#b45309', marginBottom: 4 }}>
          TUTORIAL · {step + 1} / {STEPS.length}
        </div>
        <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600, color: '#292524' }}>{current.title}</h3>
        <p style={{ margin: '0 0 12px', fontSize: 12.5, lineHeight: 1.55, color: '#57534e' }}>{current.body}</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ display: 'flex', gap: 4, flex: 1 }}>
            {STEPS.map((_, i) => (
              <span
                key={i}
                style={{
                  width: i === step ? 14 : 6,
                  height: 6,
                  borderRadius: 3,
                  background: i === step ? '#b45309' : 'rgba(120, 113, 108, 0.25)',
                  transition: 'width 0.2s',
                }}
              />
            ))}
          </div>
          {!isLast && (
            <button type="button" onClick={endTour} style={GHOST}>
              Skip
            </button>
          )}
          {step > 0 && (
            <button type="button" onClick={back} style={GHOST}>
              Back
            </button>
          )}
          <button type="button" onClick={next} autoFocus style={PRIMARY}>
            {isLast ? 'Done' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
};

const GHOST: React.CSSProperties = {
  padding: '5px 10px',
  borderRadius: 7,
  border: 'none',
  background: 'transparent',
  color: '#78716c',
  fontSize: 12,
  cursor: 'pointer',
};

const PRIMARY: React.CSSProperties = {
  padding: '5px 14px',
  borderRadius: 7,
  border: 'none',
  background: '#b45309',
  color: '#fff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};
