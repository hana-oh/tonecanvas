/**
 * WaterBucket — Visual water amount control.
 * Click/drag to adjust water level.
 */

import React, { useRef, useCallback } from 'react';

interface WaterBucketProps {
  waterAmount: number; // 0-1
  onChange: (amount: number) => void;
  scale?: number; // size multiplier, default 1
}

export const WaterBucket: React.FC<WaterBucketProps> = ({ waterAmount, onChange, scale = 1 }) => {
  const W = Math.round(50 * scale);
  const H = Math.round(70 * scale);
  const containerRef = useRef<HTMLDivElement>(null);

  // Wrapper width is just the bucket, labels overflow without affecting layout
  const wrapperWidth = W;

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;

    const updateFromEvent = (clientY: number) => {
      const rect = container.getBoundingClientRect();
      // Invert: top = 1 (full), bottom = 0 (empty)
      const ratio = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      onChange(Math.round(ratio * 100) / 100);
    };

    updateFromEvent(e.clientY);

    const onMove = (ev: PointerEvent) => updateFromEvent(ev.clientY);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  }, [onChange]);

  // Water color based on amount
  const waterColor = `rgba(100, 180, 220, ${0.4 + waterAmount * 0.4})`;
  const waterHighlight = `rgba(150, 210, 240, ${0.3 + waterAmount * 0.3})`;

  return (
    <div style={{ width: wrapperWidth, height: H, position: 'relative' }}>
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        style={{
          width: W,
          height: H,
          position: 'relative',
          cursor: 'ns-resize',
          userSelect: 'none',
        }}
      >
      {/* Bucket SVG */}
      <svg
        width={W}
        height={H}
        viewBox="0 0 50 70"
        fill="none"
        style={{ position: 'absolute', top: 0, left: 0 }}
      >
        {/* Handle */}
        <path
          d="M 12 12 C 12 4, 38 4, 38 12"
          stroke="#9ca3af"
          strokeWidth="2.5"
          fill="none"
          strokeLinecap="round"
        />

        {/* Bucket body */}
        <path
          d="M 6 18 L 10 62 C 10 66, 40 66, 40 62 L 44 18 Z"
          fill="#e8e4dc"
          stroke="#c4beb4"
          strokeWidth="1.5"
        />

        {/* Bucket rim */}
        <ellipse cx="25" cy="18" rx="19" ry="5" fill="#dcd6cc" stroke="#c4beb4" strokeWidth="1.5" />

        {/* Water clip path */}
        <defs>
          <clipPath id="water-clip">
            <path d="M 7 18 L 10.5 61 C 10.5 64, 39.5 64, 39.5 61 L 43 18 Z" />
          </clipPath>
        </defs>

        {/* Water fill */}
        <g clipPath="url(#water-clip)">
          {/* Water body */}
          <rect
            x="6"
            y={18 + (1 - waterAmount) * 46}
            width="38"
            height={waterAmount * 46 + 4}
            fill={waterColor}
          />

          {/* Water surface highlight */}
          <ellipse
            cx="25"
            cy={18 + (1 - waterAmount) * 46}
            rx="16"
            ry="3"
            fill={waterHighlight}
          />

          {/* Water ripples */}
          {waterAmount > 0.1 && (
            <>
              <ellipse
                cx="20"
                cy={22 + (1 - waterAmount) * 46}
                rx="8"
                ry="1.5"
                fill="rgba(255,255,255,0.15)"
              />
              <ellipse
                cx="30"
                cy={26 + (1 - waterAmount) * 46}
                rx="6"
                ry="1"
                fill="rgba(255,255,255,0.1)"
              />
            </>
          )}
        </g>

        {/* Bucket rim highlight */}
        <ellipse cx="25" cy="17" rx="15" ry="2.5" fill="rgba(255,255,255,0.25)" />

        {/* Bucket body highlight */}
        <path
          d="M 10 22 L 12 58"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>

      {/* Water level indicator */}
      <div
        style={{
          position: 'absolute',
          bottom: 4,
          left: '50%',
          transform: 'translateX(-50%)',
          fontSize: 9,
          fontWeight: 600,
          color: '#64748b',
          background: 'rgba(255,255,255,0.8)',
          padding: '1px 4px',
          borderRadius: 3,
          pointerEvents: 'none',
        }}
      >
        {Math.round(waterAmount * 100)}%
      </div>

      </div>
    </div>
  );
};
