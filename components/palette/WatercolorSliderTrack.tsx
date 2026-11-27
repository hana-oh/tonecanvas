/**
 * WatercolorSliderTrack — gradient track for a tone axis slider.
 * Renders a wash gradient from lowColor to highColor.
 */

import React, { useRef, useEffect } from 'react';

export const WatercolorSliderTrack: React.FC<{
  gradient: [string, string];
  width: number;
  height?: number;
}> = ({ gradient, width, height = 6 }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const grad = ctx.createLinearGradient(0, 0, width, 0);
    grad.addColorStop(0, gradient[0]);
    grad.addColorStop(1, gradient[1]);

    const r = height / 2;
    ctx.beginPath();
    ctx.roundRect(0, 0, width, height, r);
    ctx.fillStyle = grad;
    ctx.fill();

    // Subtle paper-texture overlay
    ctx.globalAlpha = 0.04;
    for (let i = 0; i < width * height * 0.3; i++) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      ctx.fillStyle = Math.random() > 0.5 ? '#fff' : '#000';
      ctx.fillRect(x, y, 1, 1);
    }
  }, [gradient, width, height]);

  return (
    <canvas
      ref={ref}
      style={{
        width,
        height,
        display: 'block',
        borderRadius: height / 2,
      }}
    />
  );
};
