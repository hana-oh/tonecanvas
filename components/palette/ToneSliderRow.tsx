/**
 * ToneSliderRow — one row in the 8-axis tone palette.
 *
 * Layout: [PigmentChip] [lowLabel] [─── gradient slider ───] [highLabel]
 *
 * The slider track uses the axis's gradient colors from TONE_AXES.
 * The thumb is positioned at the current value (0-1).
 */

import React, { useRef, useCallback } from 'react';
import { PigmentChip } from './PigmentChip';
import type { ToneAxisConfig } from '../../constants/pigments';

const TRACK_WIDTH = 140;
const TRACK_HEIGHT = 8;
const TRACK_SHEET_HEIGHT = 12;
const TRACK_INSET = 6;
const THUMB_WIDTH = 24;
const THUMB_HEIGHT = 29;
const STEP_COUNT = 5;
const BRUSH_OUTLINE = '#3a3027';

function snapToFiveStep(value: number): number {
  return Math.round(value * (STEP_COUNT - 1)) / (STEP_COUNT - 1);
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map(ch => ch + ch).join('')
    : normalized;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function lerpHexColor(a: string, b: string, t: number): string {
  const ar = parseInt(a.slice(1, 3), 16), ag = parseInt(a.slice(3, 5), 16), ab = parseInt(a.slice(5, 7), 16);
  const br = parseInt(b.slice(1, 3), 16), bg = parseInt(b.slice(3, 5), 16), bb = parseInt(b.slice(5, 7), 16);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${bl.toString(16).padStart(2, '0')}`;
}

function getTrackPosition(value: number): string {
  const offsetPx = (1 - value * 2) * TRACK_INSET;
  return `calc(${value * 100}% + ${offsetPx}px)`;
}

export const ToneSliderRow: React.FC<{
  axis: ToneAxisConfig;
  value: number;
  onChange: (value: number) => void;
  onInteractionStart?: () => void;
  onInteractionEnd?: (value: number) => void;
}> = ({ axis, value, onChange, onInteractionStart, onInteractionEnd }) => {
  const trackRef = useRef<HTMLDivElement>(null);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const track = trackRef.current;
    if (!track) return;
    onInteractionStart?.();

    let latestValue = value;

    const update = (clientX: number) => {
      const rect = track.getBoundingClientRect();
      const usableWidth = Math.max(1, rect.width - TRACK_INSET * 2);
      const relativeX = Math.max(0, Math.min(usableWidth, clientX - rect.left - TRACK_INSET));
      const ratio = relativeX / usableWidth;
      latestValue = snapToFiveStep(ratio);
      onChange(latestValue);
    };

    update(e.clientX);

    const onMove = (ev: PointerEvent) => update(ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      onInteractionEnd?.(latestValue);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [onChange, onInteractionStart, onInteractionEnd, value]);

  // Interpolate thumb color between low and high pole
  const thumbColor = lerpHexColor(axis.sliderTrackGradient[0], axis.sliderTrackGradient[1], value);
  const activeStopIndex = Math.round(value * (STEP_COUNT - 1));
  const handleGradientId = `${axis.id}-brush-handle-soft`;
  const ferruleGradientId = `${axis.id}-brush-ferrule-soft`;
  const bristlesGradientId = `${axis.id}-brush-bristles-soft`;
  const pigmentGradientId = `${axis.id}-brush-pigment-soft`;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 42 }}>
      {/* Pigment paint on palette */}
      <PigmentChip hex={axis.pigmentColor} seed={axis.id} />

      {/* Low label */}
      <span style={{
        fontSize: 12, color: '#57534e', width: 60, textAlign: 'right',
        flexShrink: 0, userSelect: 'none', fontWeight: 500,
      }}>
        {axis.lowLabel}
      </span>

      {/* Track + Thumb */}
      <div
        ref={trackRef}
        onPointerDown={handlePointerDown}
        style={{
          width: TRACK_WIDTH,
          flexShrink: 0,
          position: 'relative',
          height: 28,
          display: 'flex',
          alignItems: 'center',
          cursor: 'pointer',
          touchAction: 'none',
        }}
      >
        {/* Paper strip + watercolor wash */}
        <div style={{
          width: '100%',
          height: TRACK_SHEET_HEIGHT,
          borderRadius: 999,
          background: [
            'radial-gradient(circle at 18% 24%, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0) 22%)',
            'repeating-linear-gradient(0deg, rgba(138,114,87,0.03) 0px, rgba(138,114,87,0.03) 1px, transparent 1px, transparent 7px)',
            'linear-gradient(180deg, rgba(251,248,241,0.96) 0%, rgba(245,239,228,0.94) 100%)',
          ].join(', '),
          position: 'relative',
          overflow: 'hidden',
          boxShadow: 'inset 0 1px 2px rgba(120,98,70,0.1), inset 0 -1px 1px rgba(255,255,255,0.55)',
        }}>
          <div style={{
            position: 'absolute',
            left: 3,
            right: 3,
            top: '50%',
            transform: 'translateY(-50%)',
            height: TRACK_HEIGHT,
            borderRadius: 999,
            background: [
              `radial-gradient(circle at 14% 50%, ${hexToRgba(axis.sliderTrackGradient[0], 0.48)} 0%, ${hexToRgba(axis.sliderTrackGradient[0], 0)} 28%)`,
              `radial-gradient(circle at 86% 50%, ${hexToRgba(axis.sliderTrackGradient[1], 0.52)} 0%, ${hexToRgba(axis.sliderTrackGradient[1], 0)} 28%)`,
              `linear-gradient(to right, ${hexToRgba(axis.sliderTrackGradient[0], 0.28)}, ${hexToRgba(axis.sliderTrackGradient[1], 0.32)})`,
            ].join(', '),
            opacity: 1.0,
          }} />
          <div style={{
            position: 'absolute', inset: 0,
            borderRadius: 999,
            background: 'linear-gradient(180deg, rgba(255,255,255,0.2) 0%, rgba(255,255,255,0) 42%, rgba(117,89,58,0.04) 100%)',
            pointerEvents: 'none',
          }} />
        </div>

        {/* Dots */}
        {Array.from({ length: STEP_COUNT }, (_, idx) => {
          const stopValue = idx / (STEP_COUNT - 1);
          const isActiveStop = idx === activeStopIndex;
          // Use pigment color for all dots to ensure visibility
          const dotColor = axis.pigmentColor;
          return (
            <div
              key={idx}
              style={{
                position: 'absolute',
                left: getTrackPosition(stopValue),
                top: '50%',
                transform: 'translate(-50%, -50%)',
                width: 12,
                height: 12,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
              }}
            >
              {/* Always show dots, but make active one more subtle */}
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50% 50% 46% 54% / 48% 52% 48% 52%',
                  background: isActiveStop
                    ? `radial-gradient(circle at 32% 30%, rgba(255,255,255,0.68) 0%, ${hexToRgba(dotColor, 0.22)} 70%, ${hexToRgba(dotColor, 0.12)} 100%)`
                    : `radial-gradient(circle at 32% 30%, rgba(255,255,255,0.68) 0%, ${hexToRgba(dotColor, 0.42)} 65%, ${hexToRgba(dotColor, 0.26)} 100%)`,
                  boxShadow: isActiveStop
                    ? `0 0 0 1px ${hexToRgba(dotColor, 0.08)}`
                    : `0 0 0 1px ${hexToRgba(dotColor, 0.12)}`,
                  opacity: isActiveStop ? 0.5 : 1.0,
                }}
              />
            </div>
          );
        })}

        {/* Thumb */}
        <div style={{
          position: 'absolute',
          left: getTrackPosition(value),
          top: '50%',
          width: THUMB_WIDTH,
          height: THUMB_HEIGHT,
          transform: 'translate(calc(-50% + 5px), -72%)',
          pointerEvents: 'none',
          transition: 'left 0.05s ease-out',
          zIndex: 10,
        }}>
          <svg
            width={THUMB_WIDTH}
            height={THUMB_HEIGHT}
            viewBox="0 0 24 29"
            style={{
              display: 'block',
              overflow: 'visible',
              filter: `drop-shadow(0 1px 2px ${hexToRgba('#5b4637', 0.1)})`,
            }}
          >
            <g transform="translate(12 14.5) rotate(18) translate(-12 -14.5)">
              <path
                d="M13 4.2 C15.7 4.8 17.5 6.2 18.3 8.4 C17.2 9.8 15.7 11.2 14 12.7 C12.7 12.2 11.5 11.9 10.3 11.7 C11.1 9.3 12 6.9 13 4.2 Z"
                stroke={BRUSH_OUTLINE}
                strokeWidth="1.02"
                fill={`url(#${handleGradientId})`}
                strokeLinejoin="round"
              />
              <path
                d="M9.4 11.5 C10.9 11.2 12.8 11.6 14.9 12.9 C14.5 14.5 13.4 15.9 11.9 16.8 C10.1 16.7 8.7 16.1 7.7 14.8 C7.8 13.6 8.4 12.4 9.4 11.5 Z"
                stroke={BRUSH_OUTLINE}
                strokeWidth="1.02"
                fill={`url(#${ferruleGradientId})`}
                strokeLinejoin="round"
              />
              <path
                d="M5.8 14.7 C8.3 15.2 10.4 16.7 11.9 19.2 C10.9 22.5 8.7 25.1 4.5 27.1 C3.3 26.8 2.5 25.9 2.1 24.5 C2.6 21 3.9 17.9 5.8 14.7 Z"
                stroke={BRUSH_OUTLINE}
                strokeWidth="1.02"
                fill={`url(#${bristlesGradientId})`}
                strokeLinejoin="round"
              />
              <path
                d="M3.3 22.5 C4.8 20.2 6.4 18.8 8.1 18.4 C9.5 18.1 10.5 18.7 11.1 19.2 C10.4 21.8 8.8 23.9 5.7 25.8 C4.4 25.7 3.7 24.7 3.3 22.5 Z"
                fill={`url(#${pigmentGradientId})`}
              />
              <path
                d="M3.5 25.2 C4.8 22.6 5.9 20.7 7 18.8"
                fill="none"
                stroke={BRUSH_OUTLINE}
                strokeWidth="0.68"
                strokeLinecap="round"
              />
              <path
                d="M4.9 25.9 C6.3 23.2 7.5 21.3 8.8 19.8"
                fill="none"
                stroke={BRUSH_OUTLINE}
                strokeWidth="0.68"
                strokeLinecap="round"
              />
              <path
                d="M6.4 25.6 C7.8 23.4 8.9 21.7 10 20.3"
                fill="none"
                stroke={BRUSH_OUTLINE}
                strokeWidth="0.68"
                strokeLinecap="round"
              />
              <path
                d="M4.4 22.2 C6.1 20.1 8 19.1 10 19.3"
                fill="none"
                stroke={hexToRgba('#ffffff', 0.5)}
                strokeWidth="0.82"
                strokeLinecap="round"
              />
              <path
                d="M13 5.2 C14.7 5.8 15.9 6.8 16.5 8.4"
                fill="none"
                stroke={hexToRgba('#fffaf2', 0.28)}
                strokeWidth="0.72"
                strokeLinecap="round"
              />
            </g>
            <defs>
              <linearGradient id={handleGradientId} x1="11" y1="4" x2="18" y2="14" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#cfab88" />
                <stop offset="100%" stopColor="#bc9170" />
              </linearGradient>
              <linearGradient id={ferruleGradientId} x1="8" y1="11" x2="14" y2="17" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#e9d7bf" />
                <stop offset="100%" stopColor="#d8c2a4" />
              </linearGradient>
              <linearGradient id={bristlesGradientId} x1="4" y1="14" x2="8" y2="26" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#fffefb" />
                <stop offset="100%" stopColor="#f3eee5" />
              </linearGradient>
              <linearGradient id={pigmentGradientId} x1="3" y1="18" x2="10" y2="25" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor={hexToRgba(thumbColor, 0.94)} />
                <stop offset="100%" stopColor={hexToRgba(thumbColor, 0.58)} />
              </linearGradient>
            </defs>
          </svg>
        </div>
      </div>

      {/* High label */}
      <span style={{
        fontSize: 12, color: '#57534e', width: 60,
        flexShrink: 0, userSelect: 'none', fontWeight: 500,
      }}>
        {axis.highLabel}
      </span>
    </div>
  );
};
