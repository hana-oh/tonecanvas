
import React, { useEffect, useRef } from 'react';
import { useStore } from '../store';

export const usePanelSync = (
    scrollRef: React.RefObject<HTMLElement>,
    dataIdAttribute: string = 'data-id'
) => {
    const selectedDialogueId = useStore(state => state.selectedDialogueId);
    const isScrollingRef = useRef(false);

    useEffect(() => {
        if (!selectedDialogueId || !scrollRef.current) return;
        
        // Lock mechanism to prevent scroll loops if we were 2-way binding scroll positions.
        // For selection-based jumps, this prevents jitter if multiple updates fire.
        if (isScrollingRef.current) return;

        // Find the element in the scroll container
        const target = scrollRef.current.querySelector(`[${dataIdAttribute}="${selectedDialogueId}"]`);
        
        if (target) {
            isScrollingRef.current = true;
            target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            
            // Unlock after animation duration (approx)
            setTimeout(() => {
                isScrollingRef.current = false;
            }, 600);
        }
    }, [selectedDialogueId, scrollRef, dataIdAttribute]);
};
