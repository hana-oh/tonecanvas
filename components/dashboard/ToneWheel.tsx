import React, { useRef, useState, useEffect } from 'react';

interface ToneWheelProps {
    color: string;
    onChange: (color: string) => void;
}

export const ToneWheel: React.FC<ToneWheelProps> = ({ color, onChange }) => {
    const wheelRef = useRef<HTMLDivElement>(null);
    const [isDragging, setIsDragging] = useState(false);

    const handleInteraction = (clientX: number, clientY: number) => {
        if (!wheelRef.current) return;
        const rect = wheelRef.current.getBoundingClientRect();
        const x = clientX - rect.left - rect.width / 2;
        const y = clientY - rect.top - rect.height / 2;
        
        // Calculate angle and distance
        const angle = Math.atan2(y, x) * (180 / Math.PI);
        // Simple HSL derivation from angle
        const hue = (angle + 360) % 360;
        
        // Convert HSL to Hex (Simplified)
        const h = hue;
        const s = 80;
        const l = 50;
        
        const c = (1 - Math.abs(2 * l / 100 - 1)) * s / 100;
        const xVal = c * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = l / 100 - c / 2;

        let r = 0, g = 0, b = 0;
        if (0 <= h && h < 60) { r = c; g = xVal; b = 0; }
        else if (60 <= h && h < 120) { r = xVal; g = c; b = 0; }
        else if (120 <= h && h < 180) { r = 0; g = c; b = xVal; }
        else if (180 <= h && h < 240) { r = 0; g = xVal; b = c; }
        else if (240 <= h && h < 300) { r = xVal; g = 0; b = c; }
        else if (300 <= h && h < 360) { r = c; g = 0; b = xVal; }

        const toHex = (n: number) => {
            const hex = Math.round((n + m) * 255).toString(16);
            return hex.length === 1 ? '0' + hex : hex;
        };

        onChange(`#${toHex(r)}${toHex(g)}${toHex(b)}`);
    };

    const handleMouseDown = (e: React.MouseEvent) => {
        setIsDragging(true);
        handleInteraction(e.clientX, e.clientY);
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (isDragging) handleInteraction(e.clientX, e.clientY);
    };

    const handleMouseUp = () => setIsDragging(false);

    useEffect(() => {
        if (isDragging) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isDragging]);

    return (
        <div className="flex justify-center py-4">
            <div 
                ref={wheelRef}
                className="w-48 h-48 rounded-full relative cursor-crosshair shadow-inner"
                style={{
                    background: `conic-gradient(from 90deg, 
                        #ff0000 0deg, 
                        #ffff00 60deg, 
                        #00ff00 120deg, 
                        #00ffff 180deg, 
                        #0000ff 240deg, 
                        #ff00ff 300deg, 
                        #ff0000 360deg)`
                }}
                onMouseDown={handleMouseDown}
            >
                <div className="absolute inset-4 rounded-full bg-white/10 backdrop-blur-[2px] pointer-events-none" />
                <div 
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                >
                     {/* Center Active Color Display */}
                     <div 
                        className="w-16 h-16 rounded-full shadow-lg border-4 border-white transition-colors duration-200"
                        style={{ backgroundColor: color }}
                     />
                </div>
            </div>
        </div>
    );
};
