/**
 * WatercolorLoader — watercolor-themed loading animation.
 * Shows paint drops expanding with blur, and a wash filling left-to-right for progress.
 */

import React, { useEffect, useRef } from 'react';

interface Props {
  status: string;
  progress: number; // 0-1
  detail?: string;
  error?: string;
}

interface Drop {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  birth: number;
  duration: number;
}

export const WatercolorLoader: React.FC<Props> = ({ status, progress, detail, error }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dropsRef = useRef<Drop[]>([]);
  const rafRef = useRef<number>(0);

  // Pastel watercolor palette
  const palette = [
    'rgba(180, 140, 100, 0.4)',   // warm brown
    'rgba(120, 160, 190, 0.35)',  // cool blue
    'rgba(160, 180, 130, 0.3)',   // sage green
    'rgba(190, 140, 140, 0.35)',  // dusty rose
    'rgba(170, 155, 120, 0.3)',   // warm beige
  ];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 320;
    const H = 180;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let lastDrop = 0;

    const render = () => {
      const now = Date.now();

      // Spawn drops periodically
      if (now - lastDrop > 600 + Math.random() * 800) {
        dropsRef.current.push({
          x: 30 + Math.random() * (W - 60),
          y: 30 + Math.random() * (H - 80),
          r: 0,
          maxR: 8 + Math.random() * 18,
          color: palette[Math.floor(Math.random() * palette.length)],
          birth: now,
          duration: 1500 + Math.random() * 1500,
        });
        lastDrop = now;
      }

      // Clear
      ctx.clearRect(0, 0, W, H);

      // Paper texture background
      ctx.fillStyle = '#fefdfb';
      ctx.fillRect(0, 0, W, H);

      // Render drops
      dropsRef.current = dropsRef.current.filter(d => {
        const age = now - d.birth;
        if (age > d.duration) return false;

        const t = age / d.duration;
        const r = d.maxR * Math.min(1, t * 2); // expand quickly
        const alpha = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7; // fade in then out

        ctx.save();
        ctx.globalAlpha = alpha * 0.6;
        ctx.filter = `blur(${3 + t * 8}px)`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
        ctx.fillStyle = d.color;
        ctx.fill();
        ctx.restore();

        return true;
      });

      // Progress wash — watercolor filling left to right
      if (progress > 0) {
        const washWidth = W * progress;
        ctx.save();
        ctx.filter = 'blur(6px)';
        ctx.globalAlpha = 0.12;

        const gradient = ctx.createLinearGradient(0, 0, washWidth, 0);
        gradient.addColorStop(0, 'rgba(180, 140, 100, 0.5)');
        gradient.addColorStop(0.7, 'rgba(160, 170, 140, 0.4)');
        gradient.addColorStop(1, 'rgba(120, 160, 190, 0.3)');
        ctx.fillStyle = gradient;

        // Irregular top edge
        ctx.beginPath();
        ctx.moveTo(0, H);
        ctx.lineTo(0, H * 0.3);
        for (let x = 0; x <= washWidth; x += 15) {
          const waviness = Math.sin(x * 0.08 + progress * 5) * 8;
          ctx.lineTo(x, H * 0.3 + waviness);
        }
        ctx.lineTo(washWidth, H);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      rafRef.current = requestAnimationFrame(render);
    };

    rafRef.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafRef.current);
  }, [progress]);

  return (
    <div className="h-full flex flex-col items-center justify-center space-y-4 p-8 paper-texture">
      <canvas
        ref={canvasRef}
        style={{
          borderRadius: 8,
          boxShadow: 'inset 0 0 30px rgba(0,0,0,0.03)',
        }}
      />
      <h3
        className="text-stone-700"
        style={{
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          fontSize: 16,
          letterSpacing: 0.5,
        }}
      >
        {status}
      </h3>
      {progress > 0 && progress < 1 && (
        <p className="text-xs text-stone-400">
          {Math.round(progress * 100)}%
          {detail && <span className="ml-2 truncate max-w-[200px] inline-block align-bottom">{detail}</span>}
        </p>
      )}
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
};
