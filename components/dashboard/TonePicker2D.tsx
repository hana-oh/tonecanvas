import React, { useRef, useState, useEffect, useCallback, useMemo } from 'react';
import { useStore } from '../../store';

interface ToneParams {
    color: string;
    axis1: number;  // Formality 0-100
    axis2: number;  // Politeness 0-100
    axis3: number;  // Humor 0-100
}

interface TonePicker2DProps {
    value: ToneParams;
    intensity?: number; // 0-100, controls thumb alpha display
    onChange: (params: ToneParams) => void;
}

const WHEEL_SIZE = 180;

// ── Triaxial vertex directions at 120° intervals (math coords, y-up) ──
const SQRT3_2 = Math.sqrt(3) / 2;
// Humor (Red) — top vertex
const VH_X = 0,        VH_Y = 1;
// Politeness (Green) — bottom-left vertex
const VP_X = -SQRT3_2, VP_Y = -0.5;
// Formality (Blue) — bottom-right vertex
const VF_X = SQRT3_2,  VF_Y = -0.5;

/**
 * Map a normalized 2D position (within unit circle) to three tone axes [0–1].
 * Each axis = 0.5 + dot(position, vertexDirection) × 0.5
 *
 * At center: all 0.5. At a vertex: that axis=1, others=0.25.
 */
function posToTones(nx: number, ny: number): [number, number, number] {
    const humor      = Math.max(0, Math.min(1, 0.5 + (nx * VH_X + ny * VH_Y) * 0.5));
    const politeness = Math.max(0, Math.min(1, 0.5 + (nx * VP_X + ny * VP_Y) * 0.5));
    const formality  = Math.max(0, Math.min(1, 0.5 + (nx * VF_X + ny * VF_Y) * 0.5));
    return [formality, politeness, humor];
}

/**
 * Map three tone axis values (0–100) back to a 2D position.
 * P = (2/3)(dH·V_H + dP·V_P + dF·V_F), clamped to circle.
 */
function tonesToPos(a1: number, a2: number, a3: number): { nx: number; ny: number } {
    const dF = (a1 / 100) - 0.5;
    const dP = (a2 / 100) - 0.5;
    const dH = (a3 / 100) - 0.5;
    const nx = (2 / 3) * (dH * VH_X + dP * VP_X + dF * VF_X);
    const ny = (2 / 3) * (dH * VH_Y + dP * VP_Y + dF * VF_Y);
    return { nx, ny };
}

/**
 * Compute display color composited over white.
 *
 *   Humor(axis3)       → R = 40 + humor × 180
 *   Politeness(axis2)  → G = 40 + politeness × 160
 *   Formality(axis1)   → B = 40 + formality × 190
 *   Offensiveness(off) → A = 0.15 + off × 0.55
 */
function axesToDisplayColor(a1: number, a2: number, a3: number, off: number): string {
    const r = 40 + (a3 / 100) * 180;
    const g = 40 + (a2 / 100) * 160;
    const b = 40 + (a1 / 100) * 190;
    const alpha = 0.15 + (off / 100) * 0.55;
    const rc = Math.round(r * alpha + 255 * (1 - alpha));
    const gc = Math.round(g * alpha + 255 * (1 - alpha));
    const bc = Math.round(b * alpha + 255 * (1 - alpha));
    return `rgb(${rc}, ${gc}, ${bc})`;
}

export const TonePicker2D: React.FC<TonePicker2DProps> = ({ value, intensity = 25, onChange }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const thumbRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);
    const { setTonePickerThumbRect } = useStore();

    const radius = (WHEEL_SIZE / 2) - 4;

    const displayColor = useMemo(() =>
        axesToDisplayColor(value.axis1, value.axis2, value.axis3, intensity),
    [value.axis1, value.axis2, value.axis3, intensity]);

    const updateColor = useCallback((a1: number, a2: number, a3: number) => {
        const color = axesToDisplayColor(a1, a2, a3, intensity);
        onChange({ color, axis1: a1, axis2: a2, axis3: a3 });
    }, [onChange, intensity]);

    // ── Draw triaxial RGB color wheel ──
    // All 3 RGB channels are spatially represented:
    //   Top vertex       = Humor (Red)
    //   Bottom-left      = Politeness (Green)
    //   Bottom-right     = Formality (Blue)
    //   Center           = Neutral (all 50%)
    // The wheel is static — intensity (alpha) is shown on the thumb and slider.
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const bufSize = Math.round(WHEEL_SIZE * dpr);
        canvas.width = bufSize;
        canvas.height = bufSize;

        const radiusBuf = radius * dpr;
        const cxBuf = bufSize / 2;
        const cyBuf = bufSize / 2;

        const imageData = ctx.createImageData(bufSize, bufSize);
        const data = imageData.data;

        for (let py = 0; py < bufSize; py++) {
            for (let px = 0; px < bufSize; px++) {
                const dx = px - cxBuf;
                const dy = py - cyBuf;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist > radiusBuf) continue;

                const nx = dx / radiusBuf;
                const ny = -dy / radiusBuf;  // y-up

                const [formality, politeness, humor] = posToTones(nx, ny);

                const r = Math.round(40 + humor * 180);
                const g = Math.round(40 + politeness * 160);
                const b = Math.round(40 + formality * 190);

                // Soft edge fade
                const edgeFade = dist > radiusBuf * 0.92
                    ? 1 - (dist - radiusBuf * 0.92) / (radiusBuf * 0.08)
                    : 1;

                const idx = (py * bufSize + px) * 4;
                data[idx]     = r;
                data[idx + 1] = g;
                data[idx + 2] = b;
                data[idx + 3] = Math.round(255 * Math.max(0, edgeFade));
            }
        }

        ctx.putImageData(imageData, 0, 0);

        // Subtle radial guidelines toward each vertex
        ctx.save();
        ctx.globalAlpha = 0.1;
        ctx.strokeStyle = '#000';
        ctx.lineWidth = dpr * 0.5;
        for (const [gx, gy] of [[VH_X, VH_Y], [VP_X, VP_Y], [VF_X, VF_Y]]) {
            ctx.beginPath();
            ctx.moveTo(cxBuf, cyBuf);
            ctx.lineTo(cxBuf + gx * radiusBuf * 0.88, cyBuf - gy * radiusBuf * 0.88);
            ctx.stroke();
        }
        ctx.restore();

        // Border
        ctx.beginPath();
        ctx.arc(cxBuf, cyBuf, radiusBuf, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(0,0,0,0.08)';
        ctx.lineWidth = dpr;
        ctx.stroke();
    }, [radius]);

    // ── Canvas interaction: click/drag sets ALL 3 axes ──
    const handleCanvasInteraction = useCallback((clientX: number, clientY: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const cx = WHEEL_SIZE / 2;
        const cy = WHEEL_SIZE / 2;
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        const dx = x - cx;
        const dy = -(y - cy);
        const len = Math.sqrt(dx * dx + dy * dy);
        const clampedLen = Math.min(len, radius);
        const nx = len > 0 ? (dx / len) * (clampedLen / radius) : 0;
        const ny = len > 0 ? (dy / len) * (clampedLen / radius) : 0;

        const [formality, politeness, humor] = posToTones(nx, ny);
        updateColor(
            Math.round(formality * 100),
            Math.round(politeness * 100),
            Math.round(humor * 100),
        );
    }, [updateColor, radius]);

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        handleCanvasInteraction(e.clientX, e.clientY);
    };

    useEffect(() => {
        if (!isDragging) return;
        const onMove = (e: MouseEvent) => handleCanvasInteraction(e.clientX, e.clientY);
        const onUp = () => setIsDragging(false);
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
        return () => {
            window.removeEventListener('mousemove', onMove);
            window.removeEventListener('mouseup', onUp);
        };
    }, [isDragging, handleCanvasInteraction]);

    // Thumb position: project 3 axis values back to 2D
    const thumbPos = useMemo(() => {
        const cx = WHEEL_SIZE / 2;
        const cy = WHEEL_SIZE / 2;
        const { nx, ny } = tonesToPos(value.axis1, value.axis2, value.axis3);
        const len = Math.sqrt(nx * nx + ny * ny);
        const clampedLen = Math.min(len, 0.95);
        const scale = len > 0 ? clampedLen / len : 0;
        return {
            x: cx + nx * scale * radius,
            y: cy - ny * scale * radius,
        };
    }, [value.axis1, value.axis2, value.axis3, radius]);

    useEffect(() => {
        if (thumbRef.current) {
            setTonePickerThumbRect(thumbRef.current.getBoundingClientRect());
        }
    }, [thumbPos, setTonePickerThumbRect]);

    return (
        <div style={{ padding: '0 16px' }}>
            <div style={{ display: 'flex', justifyContent: 'center', padding: '22px 0 20px' }}>
                <div style={{ position: 'relative', width: WHEEL_SIZE, height: WHEEL_SIZE, flexShrink: 0 }}>
                    <canvas
                        ref={canvasRef}
                        style={{ display: 'block', width: WHEEL_SIZE, height: WHEEL_SIZE, borderRadius: '50%', cursor: 'crosshair' }}
                        onMouseDown={handleMouseDown}
                    />

                    {/* Vertex labels — colored to match their RGB channel */}
                    {/* Humor (Red) — top */}
                    <span style={{
                        position: 'absolute', top: -18, left: '50%', transform: 'translateX(-50%)',
                        fontSize: 10, color: '#dc2626', fontWeight: 600,
                        pointerEvents: 'none', whiteSpace: 'nowrap',
                    }}>
                        Playful
                    </span>
                    {/* Politeness (Green) — bottom-left */}
                    <span style={{
                        position: 'absolute', bottom: 30, left: -38,
                        fontSize: 10, color: '#16a34a', fontWeight: 600,
                        pointerEvents: 'none', whiteSpace: 'nowrap',
                    }}>
                        Polite
                    </span>
                    {/* Formality (Blue) — bottom-right */}
                    <span style={{
                        position: 'absolute', bottom: 30, right: -38,
                        fontSize: 10, color: '#2563eb', fontWeight: 600,
                        pointerEvents: 'none', whiteSpace: 'nowrap',
                    }}>
                        Formal
                    </span>
                    {/* Opposite labels (subtle) */}
                    <span style={{
                        position: 'absolute', bottom: -16, left: '50%', transform: 'translateX(-50%)',
                        fontSize: 9, color: '#94a3b8', fontWeight: 500,
                        pointerEvents: 'none', whiteSpace: 'nowrap',
                    }}>
                        Serious
                    </span>

                    {/* Thumb — shows composited RGBA color */}
                    <div
                        ref={thumbRef}
                        style={{
                            position: 'absolute',
                            left: thumbPos.x - 8,
                            top: thumbPos.y - 8,
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            border: '2.5px solid #fff',
                            background: displayColor,
                            boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
                            pointerEvents: 'none',
                        }}
                    />
                </div>
            </div>
        </div>
    );
};
