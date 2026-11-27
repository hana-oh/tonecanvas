/**
 * WatercolorThumb — positioned dot thumb for tone slider.
 * A small circle with watercolor feel at the current value position.
 */

import React from 'react';

export const WatercolorThumb: React.FC<{
  color: string;
  size?: number;
}> = ({ color, size = 14 }) => {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: color,
        border: '2px solid white',
        boxShadow: '0 1px 3px rgba(0,0,0,0.2)',
        cursor: 'grab',
        flexShrink: 0,
      }}
    />
  );
};
