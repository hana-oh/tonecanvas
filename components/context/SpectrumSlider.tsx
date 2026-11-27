/**
 * SpectrumSlider — Read-only slider showing position within the tone spectrum.
 *
 * Displays 5 keyframe markers and the current position indicator.
 * This is a display-only component (actual value changes happen via ToneSliders).
 */

import React from 'react';

interface SpectrumSliderProps {
  value: number;    // 0–1
  markers: number;  // number of keyframe markers (typically 5)
  color: string;    // accent color
}

export const SpectrumSlider: React.FC<SpectrumSliderProps> = ({ value, markers, color }) => {
  return (
    <div style={{ position: 'relative', height: 12, marginTop: 4 }}>
      {/* Track */}
      <div style={{
        position: 'absolute', top: '50%', left: 0, right: 0,
        height: 3, borderRadius: 2, transform: 'translateY(-50%)',
        background: 'rgba(228,221,210,0.88)',
      }} />

      {/* Filled portion */}
      <div style={{
        position: 'absolute', top: '50%', left: 0,
        width: `${value * 100}%`,
        height: 3, borderRadius: 2, transform: 'translateY(-50%)',
        background: `${color}60`,
        transition: 'width 0.1s ease-out',
      }} />

      {/* Keyframe markers */}
      {Array.from({ length: markers }).map((_, i) => {
        const pos = i / (markers - 1);
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${pos * 100}%`,
              top: '50%',
              transform: 'translate(-50%, -50%)',
              width: 5, height: 5,
              borderRadius: '50%',
              background: Math.abs(value - pos) < 0.03 ? color : 'rgba(205,195,182,0.94)',
              border: '1px solid rgba(255,252,246,0.96)',
              transition: 'background 0.1s',
            }}
          />
        );
      })}

      {/* Current position indicator */}
      <div style={{
        position: 'absolute',
        left: `${value * 100}%`,
        top: '50%',
        transform: 'translate(-50%, -50%)',
        width: 8, height: 8,
        borderRadius: '50%',
        background: color,
        border: '2px solid rgba(255,252,246,0.96)',
        boxShadow: '0 1px 3px rgba(120,98,70,0.16)',
        transition: 'left 0.1s ease-out',
      }} />
    </div>
  );
};
