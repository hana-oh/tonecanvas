/**
 * Textoshop-style Tone Slider
 * 11-segment color track with circular thumb
 */

import React, { useRef, useCallback } from 'react';

interface ToneSliderProps {
    label: [string, string]; // ['Left label', 'Right label']
    value: number;            // 0-100
    onChange: (v: number) => void;
    color: 'red' | 'green' | 'blue';
}

const TRACK_COLORS = {
    red: {
        base: '#ef4444',
        segments: Array.from({ length: 11 }, (_, i) => {
            const opacity = 0.1 + (i / 10) * 0.9;
            return `rgba(239, 68, 68, ${opacity})`;
        })
    },
    green: {
        base: '#22c55e',
        segments: Array.from({ length: 11 }, (_, i) => {
            const opacity = 0.1 + (i / 10) * 0.9;
            return `rgba(34, 197, 94, ${opacity})`;
        })
    },
    blue: {
        base: '#3b82f6',
        segments: Array.from({ length: 11 }, (_, i) => {
            const opacity = 0.1 + (i / 10) * 0.9;
            return `rgba(59, 130, 246, ${opacity})`;
        })
    },
};

export const ToneSlider: React.FC<ToneSliderProps> = ({ label, value, onChange, color }) => {
    const trackRef = useRef<HTMLDivElement>(null);
    const colorScheme = TRACK_COLORS[color];

    const handleInteraction = useCallback((e: React.MouseEvent | React.PointerEvent) => {
        if (!trackRef.current) return;
        const rect = trackRef.current.getBoundingClientRect();
        const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
        const newValue = Math.round((x / rect.width) * 100);
        onChange(newValue);
    }, [onChange]);

    const handlePointerDown = (e: React.PointerEvent) => {
        if (!trackRef.current) return;
        (e.target as HTMLElement).setPointerCapture(e.pointerId);
        handleInteraction(e);
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        if (e.buttons === 1) {
            handleInteraction(e);
        }
    };

    return (
        <div className="tone-slider mb-3">
            {/* Labels */}
            <div className="flex justify-between text-[11px] font-medium text-slate-500 mb-1.5">
                <span>{label[0]}</span>
                <span>{label[1]}</span>
            </div>

            {/* Track Container */}
            <div
                ref={trackRef}
                className="relative h-5 cursor-pointer select-none"
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
            >
                {/* 11-segment track */}
                <div className="absolute top-1/2 -translate-y-1/2 left-0 right-0 h-2 rounded-full flex overflow-hidden gap-[1px] shadow-inner">
                    {colorScheme.segments.map((segmentColor, i) => (
                        <div
                            key={i}
                            className="flex-1 transition-opacity"
                            style={{
                                backgroundColor: segmentColor,
                                borderRadius: i === 0 ? '999px 0 0 999px' : i === 10 ? '0 999px 999px 0' : '0',
                            }}
                        />
                    ))}
                </div>

                {/* Thumb */}
                <div
                    className="absolute top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white pointer-events-none transition-all duration-100 ease-out shadow-lg"
                    style={{
                        left: `calc(${value}% - 10px)`,
                        border: `2.5px solid ${colorScheme.base}`,
                        boxShadow: `0 2px 6px rgba(0, 0, 0, 0.15), 0 0 0 1px ${colorScheme.base}20`
                    }}
                />
            </div>

        </div>
    );
};
