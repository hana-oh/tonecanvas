/**
 * Textoshop-style Selection Bounding Box
 * Blue border with left/right resize handles
 */

import React from 'react';
import { motion } from 'framer-motion';

interface SelectionBoundingBoxProps {
    nodeElements: HTMLElement[];
    onResizeStart?: (nodeId: string, direction: 'left' | 'right') => void;
    onResizeMove?: (nodeId: string, delta: number) => void;
    onResizeEnd?: (nodeId: string) => void;
}

export const SelectionBoundingBox: React.FC<SelectionBoundingBoxProps> = ({
    nodeElements,
    onResizeStart,
    onResizeMove,
    onResizeEnd,
}) => {
    const [resizing, setResizing] = React.useState<{
        nodeId: string;
        direction: 'left' | 'right';
        startX: number;
    } | null>(null);

    const handleResizeMouseDown = (e: React.MouseEvent, nodeId: string, direction: 'left' | 'right') => {
        e.stopPropagation();
        setResizing({ nodeId, direction, startX: e.clientX });
        onResizeStart?.(nodeId, direction);
    };

    React.useEffect(() => {
        if (!resizing) return;

        const handleMouseMove = (e: MouseEvent) => {
            const delta = e.clientX - resizing.startX;
            onResizeMove?.(resizing.nodeId, delta);
        };

        const handleMouseUp = () => {
            onResizeEnd?.(resizing.nodeId);
            setResizing(null);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [resizing, onResizeMove, onResizeEnd]);

    if (nodeElements.length === 0) return null;

    return (
        <>
            {nodeElements.map((element) => {
                const rect = element.getBoundingClientRect();
                const nodeId = element.getAttribute('data-block-id') || '';
                const containerRect = element.offsetParent?.getBoundingClientRect();

                if (!containerRect) return null;

                const relativeTop = rect.top - containerRect.top;
                const relativeLeft = rect.left - containerRect.left;

                return (
                    <motion.div
                        key={nodeId}
                        className="absolute pointer-events-none z-30"
                        style={{
                            left: relativeLeft - 4,
                            top: relativeTop - 2,
                            width: rect.width + 8,
                            height: rect.height + 4,
                        }}
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        transition={{ duration: 0.15, ease: 'easeOut' }}
                    >
                        {/* Blue bounding box */}
                        <div className="absolute inset-0 border-[2px] border-blue-500 rounded-lg bg-blue-500/5" />

                        {/* Left resize handle */}
                        <motion.button
                            className="absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-[2px] border-blue-500 shadow-lg cursor-ew-resize pointer-events-auto hover:scale-125 transition-transform"
                            onMouseDown={(e) => handleResizeMouseDown(e, nodeId, 'left')}
                            whileHover={{ scale: 1.25 }}
                            whileTap={{ scale: 0.9 }}
                        />

                        {/* Right resize handle */}
                        <motion.button
                            className="absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white border-[2px] border-blue-500 shadow-lg cursor-ew-resize pointer-events-auto hover:scale-125 transition-transform"
                            onMouseDown={(e) => handleResizeMouseDown(e, nodeId, 'right')}
                            whileHover={{ scale: 1.25 }}
                            whileTap={{ scale: 0.9 }}
                        />

                        {/* Corner indicators (optional, subtle) */}
                        <div className="absolute top-0 left-0 w-1 h-1 bg-blue-500 rounded-full" />
                        <div className="absolute top-0 right-0 w-1 h-1 bg-blue-500 rounded-full" />
                        <div className="absolute bottom-0 left-0 w-1 h-1 bg-blue-500 rounded-full" />
                        <div className="absolute bottom-0 right-0 w-1 h-1 bg-blue-500 rounded-full" />
                    </motion.div>
                );
            })}
        </>
    );
};
