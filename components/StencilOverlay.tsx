/**
 * StencilOverlay — Highlight layer (Layer 3) showing stenciled words.
 *
 * Scans visible text blocks for terms matching stencil groups,
 * uses Range API for precise word positions, and renders bracket
 * highlights「like this」around terms. Confirmed words switch to a
 * visible stamp ticket + seal badge so they read as accepted marks,
 * not just another highlight.
 */

import React, { useMemo, useState, useEffect, useCallback, useRef } from 'react';
import { useWatercolorStore } from './watercolor/lib/watercolorStore';
import { useConsistencyLayerStore } from '../store/consistencyLayerStore';
import type { PersistentStamp } from '../store/consistencyLayerStore';
import type { StencilShape } from '../renderers/stencilShapes';
import { StencilShapeStamp } from './stencil/StencilShapeStamp';
import { useDiffReviewStore } from '../store/diffReviewStore';

interface HighlightWord {
  id: string;
  blockId: string;
  term: string;
  startOffset: number;
  endOffset: number;
  x: number;
  y: number;
  width: number;
  height: number;
  color: string;
  isPrimary: boolean;
  isCurrent: boolean;
  stamp?: { shape: StencilShape; color: string };  // inline stamp if confirmed
}


interface Props {
  scrollRef: React.RefObject<HTMLElement | null>;
}

function hexToRgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const value = normalized.length === 3
    ? normalized.split('').map(ch => ch + ch).join('')
    : normalized;
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Use Range API to get exact pixel position of a text substring.
 * Falls back to null if the text node can't be found.
 */
function getWordRect(
  blockEl: HTMLElement,
  startOffset: number,
  endOffset: number,
  containerRect: DOMRect,
): { x: number; y: number; w: number; h: number } | null {
  // Walk text nodes to find the one containing our offset
  const walker = document.createTreeWalker(blockEl, NodeFilter.SHOW_TEXT);
  let charCount = 0;
  let node: Text | null = null;

  while ((node = walker.nextNode() as Text | null)) {
    const len = node.textContent?.length ?? 0;
    if (charCount + len > startOffset) {
      const localStart = startOffset - charCount;
      const localEnd = Math.min(endOffset - charCount, len);

      try {
        const range = document.createRange();
        range.setStart(node, localStart);
        range.setEnd(node, localEnd);
        const rect = range.getBoundingClientRect();
        range.detach();

        if (rect.width > 0) {
          return {
            x: rect.left - containerRect.left,
            y: rect.top - containerRect.top,
            w: rect.width,
            h: rect.height,
          };
        }
      } catch {
        // Range API failed, skip
      }
      break;
    }
    charCount += len;
  }
  return null;
}

export const StencilOverlay: React.FC<Props> = ({ scrollRef }) => {
  const globalStencilsVisible = useWatercolorStore(s => s.globalStencilsVisible);
  const layers = useConsistencyLayerStore(s => s.layers);
  const persistentStamps = useConsistencyLayerStore(s => s.persistentStamps);
  const stencilPopup = useWatercolorStore(s => s.stencilPopup);
  const pendingChanges = useDiffReviewStore(s => s.pendingChanges);
  const navigatorOccurrence = stencilPopup?.phase === 'navigator'
    ? stencilPopup.occurrences[stencilPopup.currentIndex] ?? null
    : null;

  // Build lookup: term -> { color, isPrimary }
  const termLookup = useMemo(() => {
    const map = new Map<string, { color: string; isPrimary: boolean }>();
    for (const layer of layers) {
      if (!layer.textVisible) continue;
      for (const term of layer.stencilTerms) {
        const color = term.shapeColor;
        map.set(term.primaryTerm.toLowerCase(), { color, isPrimary: true });
        for (const variant of term.variants) {
          map.set(variant.text.toLowerCase(), { color, isPrimary: false });
        }
      }
    }
    if (stencilPopup?.active) {
      map.set(stencilPopup.primaryTerm.toLowerCase(), {
        color: stencilPopup.termColor,
        isPrimary: true,
      });
      for (const variant of stencilPopup.variants) {
        map.set(variant.toLowerCase(), {
          color: stencilPopup.termColor,
          isPrimary: false,
        });
      }
    }
    return map;
  }, [layers, stencilPopup?.active, stencilPopup?.primaryTerm, stencilPopup?.termColor, stencilPopup?.variants]);

  // Group persistent stamps by blockId (data only, no DOM positions)
  const stampsByBlock = useMemo(() => {
    const map = new Map<string, PersistentStamp[]>();
    for (const stamp of persistentStamps) {
      const arr = map.get(stamp.blockId) || [];
      arr.push(stamp);
      map.set(stamp.blockId, arr);
    }
    if (stencilPopup?.reviewedStamps) {
      for (const ss of stencilPopup.reviewedStamps) {
        const termKey = stencilPopup.primaryTerm.toLowerCase();
        const arr = map.get(ss.blockId) || [];
        if (!arr.some(s => s.termKey === termKey)) {
          arr.push({ blockId: ss.blockId, shape: ss.shape, color: ss.color, termKey });
          map.set(ss.blockId, arr);
        }
      }
    }
    return map;
  }, [persistentStamps, stencilPopup?.reviewedStamps, stencilPopup?.primaryTerm]);

  const reviewedStampLookup = useMemo(() => {
    const map = new Map<string, { shape: StencilShape; color: string }>();
    for (const stamp of stencilPopup?.reviewedStamps ?? []) {
      map.set(
        `${stamp.blockId}:${stamp.startOffset}:${stamp.endOffset}`,
        { shape: stamp.shape, color: stamp.color },
      );
    }
    return map;
  }, [stencilPopup?.reviewedStamps]);

  // ── Scroll-synced position state ──
  const [highlightWords, setHighlightWords] = useState<HighlightWord[]>([]);
  const rafRef = useRef<number | null>(null);

  const recomputePositions = useCallback(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const containerRect = scrollEl.getBoundingClientRect();
    const viewH = scrollEl.clientHeight;
    const blockEls = scrollEl.querySelectorAll('[data-block-id]') as NodeListOf<HTMLElement>;

    // Highlights (show when globalStencilsVisible is true, regardless of tool)
    if (termLookup.size > 0) {
      const words: HighlightWord[] = [];
      blockEls.forEach(blockEl => {
        const blockId = blockEl.dataset.blockId;
        // Skip blocks with pending changes (InlineDiff changes DOM structure)
        if (blockId && pendingChanges[blockId]) return;

        const blockRect = blockEl.getBoundingClientRect();
        const relTop = blockRect.top - containerRect.top;
        if (relTop + blockRect.height < -100 || relTop > viewH + 100) return;

        const textEl = (blockEl.querySelector('[data-text-content]') as HTMLElement | null) || blockEl;
        const text = textEl.textContent || '';
        const textLower = text.toLowerCase();

        termLookup.forEach((entry, term) => {
          let searchFrom = 0;
          while (true) {
            const idx = textLower.indexOf(term, searchFrom);
            if (idx < 0) break;
            searchFrom = idx + term.length;

            const endOffset = idx + term.length;
            const wordBlockId = blockEl.dataset.blockId || '';
            const reviewedStamp = reviewedStampLookup.get(`${wordBlockId}:${idx}:${endOffset}`);
            const isCurrentNavigatorWord = !!navigatorOccurrence
              && navigatorOccurrence.blockId === wordBlockId
              && navigatorOccurrence.startOffset === idx
              && navigatorOccurrence.endOffset === endOffset;

            if (navigatorOccurrence && !isCurrentNavigatorWord && !reviewedStamp) {
              continue;
            }

            const rect = getWordRect(textEl, idx, endOffset, containerRect);
            if (!rect) continue;

            // Check if this word has a confirmed stamp
            const blockStamps = stampsByBlock.get(wordBlockId);
            const matchingPersistentStamp = navigatorOccurrence
              ? undefined
              : blockStamps?.find(s => s.termKey === term);
            const matchingStamp = reviewedStamp ?? (
              matchingPersistentStamp
                ? { shape: matchingPersistentStamp.shape, color: matchingPersistentStamp.color }
                : undefined
            );

            words.push({
              id: `${wordBlockId}-${term}-${idx}`,
              blockId: wordBlockId,
              term,
              startOffset: idx,
              endOffset,
              x: rect.x,
              y: rect.y + rect.h - 3,
              width: rect.w,
              height: rect.h,
              color: entry.color,
              isPrimary: entry.isPrimary,
              isCurrent: isCurrentNavigatorWord,
              stamp: matchingStamp ? { shape: matchingStamp.shape, color: matchingStamp.color } : undefined,
            });
          }
        });
      });
      setHighlightWords(words);
    } else {
      setHighlightWords([]);
    }

  }, [scrollRef, termLookup, stampsByBlock, pendingChanges, navigatorOccurrence, reviewedStampLookup]);

  // Recompute on scroll (rAF-throttled) and on data changes
  useEffect(() => {
    recomputePositions();

    const scrollEl = scrollRef.current;
    if (!scrollEl) return;

    const onScroll = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(() => {
        recomputePositions();
        rafRef.current = null;
      });
    };

    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [recomputePositions]);

  // If stencils are globally hidden, return nothing (after all hooks)
  if (!globalStencilsVisible) {
    return null;
  }

  if (highlightWords.length === 0) return null;

  return (
    <div
      style={{
        position: 'absolute',
        top: 0, left: 0,
        width: '100%', height: '100%',
        pointerEvents: 'none',
        zIndex: 8,
        overflow: 'visible',
      }}
    >
      {/* Bracket highlights around unconfirmed terms, stamp tickets for confirmed ones */}
      {highlightWords.map(word => {
        const isConfirmed = !!word.stamp;
        const bracketColor = word.isPrimary ? `${word.color}90` : `${word.color}60`;
        const bracketWidth = word.isPrimary ? 1.5 : 1;

        if (isConfirmed && word.stamp) {
          const sealColor = word.stamp.color;
          const ticketLeft = word.x - 5;
          const ticketTop = word.y - word.height + 1;
          const ticketWidth = word.width + 10;
          const ticketHeight = word.height + 4;
          const sealCenterX = ticketLeft + ticketWidth - 2;
          const sealCenterY = ticketTop - 3;

          return (
            <React.Fragment key={word.id}>
              <div
                style={{
                  position: 'absolute',
                  left: ticketLeft,
                  top: ticketTop,
                  width: ticketWidth,
                  height: ticketHeight,
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    clipPath: 'polygon(7% 0, 93% 0, 100% 20%, 100% 80%, 93% 100%, 7% 100%, 0 80%, 0 20%)',
                    background: [
                      `linear-gradient(180deg, ${hexToRgba(sealColor, 0.18)} 0%, ${hexToRgba(sealColor, 0.12)} 100%)`,
                      `radial-gradient(circle at 24% 28%, ${hexToRgba('#ffffff', 0.46)} 0%, ${hexToRgba('#ffffff', 0)} 24%)`,
                    ].join(', '),
                    border: `1.4px solid ${hexToRgba(sealColor, 0.5)}`,
                    boxShadow: `0 1px 3px ${hexToRgba(sealColor, 0.16)}`,
                    transform: 'rotate(-0.8deg)',
                    transformOrigin: 'center center',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: '2px 3px',
                    clipPath: 'polygon(7% 0, 93% 0, 100% 20%, 100% 80%, 93% 100%, 7% 100%, 0 80%, 0 20%)',
                    border: `1px solid ${hexToRgba(sealColor, 0.18)}`,
                    opacity: 0.9,
                    transform: 'rotate(-0.8deg)',
                    transformOrigin: 'center center',
                  }}
                />
              </div>
              <div
                style={{
                  position: 'absolute',
                  left: sealCenterX - 10,
                  top: sealCenterY - 10,
                  width: 20,
                  height: 20,
                  borderRadius: '28% 32% 26% 30% / 26% 28% 32% 30%',
                  background: `linear-gradient(180deg, ${hexToRgba('#fffaf0', 0.96)} 0%, ${hexToRgba(sealColor, 0.14)} 100%)`,
                  border: `1px solid ${hexToRgba(sealColor, 0.32)}`,
                  boxShadow: `0 2px 5px ${hexToRgba(sealColor, 0.14)}`,
                  transform: 'rotate(8deg)',
                  transformOrigin: 'center center',
                  pointerEvents: 'none',
                }}
              />
              <StencilShapeStamp
                x={sealCenterX}
                y={sealCenterY}
                shape={word.stamp.shape}
                color={sealColor}
                size={14}
                animate={false}
              />
            </React.Fragment>
          );
        }

        return (
          <div
            key={word.id}
            style={{
              position: 'absolute',
              left: word.x - 3,
              top: word.y - word.height + 2,
              width: word.width + 6,
              height: word.height,
              pointerEvents: 'none',
              background: word.isCurrent
                ? [
                  `linear-gradient(180deg, ${hexToRgba(word.color, 0.14)} 0%, ${hexToRgba(word.color, 0.08)} 100%)`,
                  `radial-gradient(circle at 24% 42%, ${hexToRgba('#fffaf0', 0.34)} 0%, ${hexToRgba('#fffaf0', 0)} 42%)`,
                ].join(', ')
                : isConfirmed ? `${word.color}15` : 'transparent',
              borderRadius: word.isCurrent || isConfirmed ? 4 : 0,
              boxShadow: word.isCurrent
                ? `0 0 0 1px ${hexToRgba(word.color, 0.14)} inset`
                : 'none',
            }}
          >
            {/* Left bracket 「 */}
            <svg
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 6,
                height: '100%',
                overflow: 'visible',
              }}
              viewBox="0 0 6 20"
              preserveAspectRatio="none"
            >
              <path
                d={`M 5 1 L 1 1 L 1 19 L 5 19`}
                fill="none"
                stroke={bracketColor}
                strokeWidth={bracketWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            {/* Right bracket 」 */}
            <svg
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                width: 6,
                height: '100%',
                overflow: 'visible',
              }}
              viewBox="0 0 6 20"
              preserveAspectRatio="none"
            >
              <path
                d={`M 1 1 L 5 1 L 5 19 L 1 19`}
                fill="none"
                stroke={bracketColor}
                strokeWidth={bracketWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        );
      })}

    </div>
  );
};
