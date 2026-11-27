/**
 * Connector Lines - Visual connection from Tone Picker to Selected Nodes
 * Draws smooth bezier curves showing which nodes the current tone applies to
 */

import React, { useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

interface ConnectorLinesProps {
    fromRect: DOMRect | null;  // Tone picker thumb position
    toRects: DOMRect[];        // Selected dialogue nodes
    color: string;             // Current tone color
    show: boolean;             // Visibility toggle
}

export const ConnectorLines: React.FC<ConnectorLinesProps> = ({
    fromRect,
    toRects,
    color,
    show
}) => {
    const paths = useMemo(() => {
        if (!fromRect || toRects.length === 0) return [];

        const startX = fromRect.left + fromRect.width / 2;
        const startY = fromRect.top + fromRect.height / 2;

        return toRects.map((toRect, index) => {
            const endX = toRect.left + toRect.width / 2;
            const endY = toRect.top + toRect.height / 2;

            const dx = endX - startX;
            const dy = endY - startY;
            const dist = Math.sqrt(dx * dx + dy * dy);

            // Control points for smooth cubic bezier
            // Horizontal curve at start, vertical approach at end
            const ctrlX1 = startX + dist * 0.3;
            const ctrlY1 = startY;
            const ctrlX2 = endX - dist * 0.2;
            const ctrlY2 = endY - dist * 0.15;

            const path = `M ${startX},${startY} C ${ctrlX1},${ctrlY1} ${ctrlX2},${ctrlY2} ${endX},${endY}`;

            return {
                path,
                id: `connector-${index}`,
                endX,
                endY,
                delay: index * 0.05, // Stagger animation
            };
        });
    }, [fromRect, toRects]);

    if (!show || paths.length === 0) return null;

    return (
        <svg
            className="fixed inset-0 pointer-events-none z-[9998]"
            style={{ width: '100vw', height: '100vh' }}
        >
            <defs>
                {/* Gradient for line */}
                <linearGradient id="connector-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={color} stopOpacity="0.8" />
                    <stop offset="100%" stopColor={color} stopOpacity="0.2" />
                </linearGradient>

                {/* Glow filter */}
                <filter id="connector-glow">
                    <feGaussianBlur stdDeviation="3" result="coloredBlur" />
                    <feMerge>
                        <feMergeNode in="coloredBlur" />
                        <feMergeNode in="SourceGraphic" />
                    </feMerge>
                </filter>

                {/* Animated dash */}
                <pattern id="dash-pattern" patternUnits="userSpaceOnUse" width="20" height="1">
                    <rect x="0" y="0" width="10" height="1" fill="white" opacity="0.3" />
                </pattern>
            </defs>

            <AnimatePresence>
                {paths.map((pathData) => (
                    <g key={pathData.id}>
                        {/* Glow background */}
                        <motion.path
                            d={pathData.path}
                            stroke={color}
                            strokeWidth="4"
                            fill="none"
                            opacity="0.15"
                            filter="url(#connector-glow)"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{ pathLength: 1, opacity: 0.15 }}
                            exit={{ opacity: 0 }}
                            transition={{
                                pathLength: { duration: 0.6, ease: 'easeOut', delay: pathData.delay },
                                opacity: { duration: 0.3, delay: pathData.delay }
                            }}
                        />

                        {/* Main line */}
                        <motion.path
                            d={pathData.path}
                            stroke="url(#connector-gradient)"
                            strokeWidth="2"
                            fill="none"
                            strokeLinecap="round"
                            initial={{ pathLength: 0, opacity: 0 }}
                            animate={{ pathLength: 1, opacity: 1 }}
                            exit={{ pathLength: 0, opacity: 0 }}
                            transition={{
                                pathLength: { duration: 0.6, ease: 'easeOut', delay: pathData.delay },
                                opacity: { duration: 0.3, delay: pathData.delay }
                            }}
                        />

                        {/* Animated dashed overlay for movement effect */}
                        <motion.path
                            d={pathData.path}
                            stroke="white"
                            strokeWidth="2"
                            fill="none"
                            strokeDasharray="8 12"
                            strokeLinecap="round"
                            opacity="0.3"
                            initial={{ pathLength: 0, strokeDashoffset: 0 }}
                            animate={{
                                pathLength: 1,
                                strokeDashoffset: -100,
                            }}
                            exit={{ opacity: 0 }}
                            transition={{
                                pathLength: { duration: 0.6, ease: 'easeOut', delay: pathData.delay },
                                strokeDashoffset: {
                                    duration: 2,
                                    repeat: Infinity,
                                    ease: 'linear',
                                    delay: pathData.delay + 0.6,
                                }
                            }}
                        />

                        {/* End dot indicator */}
                        <motion.circle
                            cx={pathData.endX}
                            cy={pathData.endY}
                            r="6"
                            fill={color}
                            stroke="white"
                            strokeWidth="2"
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{
                                delay: pathData.delay + 0.5,
                                duration: 0.3,
                                type: 'spring',
                                stiffness: 400,
                                damping: 20
                            }}
                        />

                        {/* Pulse ring around end dot */}
                        <motion.circle
                            cx={pathData.endX}
                            cy={pathData.endY}
                            r="6"
                            fill="none"
                            stroke={color}
                            strokeWidth="2"
                            initial={{ scale: 1, opacity: 0.8 }}
                            animate={{
                                scale: [1, 2, 1],
                                opacity: [0.8, 0, 0.8],
                            }}
                            transition={{
                                delay: pathData.delay + 0.7,
                                duration: 1.5,
                                repeat: Infinity,
                                ease: 'easeOut'
                            }}
                        />
                    </g>
                ))}
            </AnimatePresence>
        </svg>
    );
};
