/**
 * Flying Dot Animation for Eyedropper
 * Animates a colored dot from dialogue node to tone picker
 */

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface FlyingDotProps {
    show: boolean;
    color: string;
    fromRect: DOMRect | null;
    toRect: DOMRect | null;
    onComplete: () => void;
}

export const FlyingDot: React.FC<FlyingDotProps> = ({
    show,
    color,
    fromRect,
    toRect,
    onComplete
}) => {
    const [isAnimating, setIsAnimating] = useState(false);

    useEffect(() => {
        if (show && fromRect && toRect) {
            setIsAnimating(true);
        }
    }, [show, fromRect, toRect]);

    if (!show || !fromRect || !toRect || !isAnimating) return null;

    const startX = fromRect.left + fromRect.width / 2;
    const startY = fromRect.top + fromRect.height / 2;
    const endX = toRect.left + toRect.width / 2;
    const endY = toRect.top + toRect.height / 2;

    return (
        <AnimatePresence>
            {isAnimating && (
                <motion.div
                    className="fixed pointer-events-none z-[10000]"
                    style={{
                        left: startX,
                        top: startY,
                        width: 16,
                        height: 16,
                    }}
                    initial={{
                        x: 0,
                        y: 0,
                        scale: 1,
                        opacity: 1,
                    }}
                    animate={{
                        x: endX - startX,
                        y: endY - startY,
                        scale: 0.3,
                        opacity: 0,
                    }}
                    exit={{
                        opacity: 0,
                    }}
                    transition={{
                        duration: 0.6,
                        ease: [0.34, 1.56, 0.64, 1], // Cubic bezier for bounce effect
                    }}
                    onAnimationComplete={() => {
                        setIsAnimating(false);
                        onComplete();
                    }}
                >
                    {/* Main dot */}
                    <div
                        className="w-full h-full rounded-full shadow-2xl"
                        style={{
                            backgroundColor: color,
                            boxShadow: `0 0 20px ${color}, 0 0 40px ${color}80, 0 4px 12px rgba(0,0,0,0.3)`
                        }}
                    />

                    {/* Outer glow ring */}
                    <motion.div
                        className="absolute inset-0 rounded-full"
                        style={{
                            backgroundColor: color,
                            filter: 'blur(12px)',
                        }}
                        animate={{
                            scale: [1, 1.8, 1],
                            opacity: [0.6, 0.3, 0.6],
                        }}
                        transition={{
                            duration: 0.6,
                            repeat: Infinity,
                            ease: 'easeInOut',
                        }}
                    />

                    {/* Sparkle trail effect */}
                    {[...Array(3)].map((_, i) => (
                        <motion.div
                            key={i}
                            className="absolute w-2 h-2 rounded-full"
                            style={{
                                backgroundColor: color,
                                left: '50%',
                                top: '50%',
                                marginLeft: -4,
                                marginTop: -4,
                            }}
                            initial={{
                                scale: 0.8,
                                opacity: 0.8,
                            }}
                            animate={{
                                x: [0, -20 - i * 10, -40 - i * 15],
                                y: [0, Math.random() * 20 - 10, Math.random() * 30 - 15],
                                scale: [0.8, 0.4, 0],
                                opacity: [0.8, 0.4, 0],
                            }}
                            transition={{
                                duration: 0.5,
                                delay: i * 0.05,
                                ease: 'easeOut',
                            }}
                        />
                    ))}
                </motion.div>
            )}
        </AnimatePresence>
    );
};
