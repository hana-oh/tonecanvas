import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { diffWords, Change } from 'diff';

interface TextDiffProps {
    original: string;
    updated: string;
    onComplete?: () => void;
    className?: string;
}

/**
 * Text Change Highlighting Component
 *
 * Implements Chevalier et al. guidelines:
 * 1. Deleted text: Red color → Shrink + Fade out (1s)
 * 2. Added text: Green color → Grow + Fade in (1s, delayed 0.5s)
 * 3. Unchanged text: No animation
 */
export const TextDiff: React.FC<TextDiffProps> = ({ original, updated, onComplete, className = '' }) => {
    const [changes, setChanges] = useState<Change[]>([]);
    const [phase, setPhase] = useState<'deleting' | 'adding' | 'complete'>('deleting');

    useEffect(() => {
        // Compute diff between original and updated
        const diff = diffWords(original, updated);
        setChanges(diff);
        setPhase('deleting');

        // Phase transitions:
        // 0-1s: Delete phase (red shrink)
        // 1-1.5s: Transition
        // 1.5-2.5s: Add phase (green grow)
        // 2.5s+: Complete
        const deleteTimer = setTimeout(() => setPhase('adding'), 1000);
        const completeTimer = setTimeout(() => {
            setPhase('complete');
            onComplete?.();
        }, 2500);

        return () => {
            clearTimeout(deleteTimer);
            clearTimeout(completeTimer);
        };
    }, [original, updated, onComplete]);

    if (phase === 'complete') {
        // After animation completes, show final text normally
        return <span className={className}>{updated}</span>;
    }

    return (
        <span className={`inline ${className}`}>
            <AnimatePresence mode="sync">
                {changes.map((change, idx) => {
                    const key = `${idx}-${change.value}`;

                    if (change.removed) {
                        // Deleted text: Red → Shrink + Fade out
                        return (
                            <motion.span
                                key={key}
                                className="text-red-500 font-medium"
                                initial={{ opacity: 1, scaleX: 1, display: 'inline-block' }}
                                animate={{
                                    opacity: 0,
                                    scaleX: 0,
                                    maxWidth: 0,
                                }}
                                transition={{
                                    duration: 1.0,
                                    ease: 'easeOut',
                                }}
                                style={{
                                    transformOrigin: 'left center',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {change.value}
                            </motion.span>
                        );
                    } else if (change.added) {
                        // Added text: Green → Grow + Fade in (delayed)
                        return (
                            <motion.span
                                key={key}
                                className="text-green-500 font-medium"
                                initial={{ opacity: 0, scaleX: 0, display: 'inline-block' }}
                                animate={{
                                    opacity: phase === 'adding' ? [0, 1] : 0,
                                    scaleX: phase === 'adding' ? [0, 1] : 0,
                                    color: phase === 'adding' ? ['#22c55e', '#22c55e', 'inherit'] : '#22c55e',
                                }}
                                transition={{
                                    duration: 1.0,
                                    ease: 'easeIn',
                                    delay: 0.5,
                                }}
                                style={{
                                    transformOrigin: 'left center',
                                    whiteSpace: 'nowrap',
                                }}
                            >
                                {change.value}
                            </motion.span>
                        );
                    } else {
                        // Unchanged text
                        return <span key={key}>{change.value}</span>;
                    }
                })}
            </AnimatePresence>
        </span>
    );
};
