/**
 * StencilPopup — main orchestrator component.
 *
 * Renders inside the scroll container (absolute positioned).
 * Switches between SummaryCard → BlockNavigator → NavigationSummary.
 * Includes connection line to the highlighted word.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useWatercolorStore } from '../watercolor/lib/watercolorStore';
import { useConsistencyLayerStore } from '../../store/consistencyLayerStore';
import { useStencilPopupPosition } from '../../hooks/useStencilPopupPosition';
import { StencilConnectionLine } from './StencilConnectionLine';
import { StencilSummaryCard } from './StencilSummaryCard';
import { StencilBlockNavigator } from './StencilBlockNavigator';
import { StencilNavigationSummary } from './StencilNavigationSummary';
import { useStore } from '../../store';
import { STENCIL_SHAPES } from '../../renderers/stencilShapes';
import { suggestAlternatives } from '../../lib/stencil-suggest-api';
import type { StencilOccurrence } from '../../lib/stencil-analysis-cache';

interface Props {
  scrollRef: React.RefObject<HTMLDivElement>;
  textRef: React.RefObject<HTMLDivElement>;
}

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h + s.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function getOccurrenceAnchorRect(
  textEl: HTMLElement,
  occ: StencilOccurrence,
  containerRect: DOMRect,
  scrollEl: HTMLDivElement,
): { x: number; y: number; w: number; h: number } | null {
  const walker = document.createTreeWalker(textEl, NodeFilter.SHOW_TEXT);
  let charCount = 0;
  let node: Text | null = null;

  while ((node = walker.nextNode() as Text | null)) {
    const len = node.textContent?.length ?? 0;
    if (charCount + len > occ.startOffset) {
      const localStart = occ.startOffset - charCount;
      const localEnd = Math.min(occ.endOffset - charCount, len);

      try {
        const range = document.createRange();
        range.setStart(node, localStart);
        range.setEnd(node, localEnd);
        const rect = range.getBoundingClientRect();
        range.detach();

        if (rect.width > 0) {
          return {
            x: rect.left - containerRect.left + scrollEl.scrollLeft,
            y: rect.top - containerRect.top + scrollEl.scrollTop,
            w: rect.width,
            h: rect.height,
          };
        }
      } catch {
        break;
      }
      break;
    }
    charCount += len;
  }

  return null;
}

export const StencilPopup: React.FC<Props> = ({ scrollRef, textRef }) => {
  const popup = useWatercolorStore(s => s.stencilPopup);
  const closeStencilPopup = useWatercolorStore(s => s.closeStencilPopup);
  const startBlockNavigation = useWatercolorStore(s => s.startBlockNavigation);
  const finishNavigation = useWatercolorStore(s => s.finishNavigation);
  const updateStencilPopupAnchor = useWatercolorStore(s => s.updateStencilPopupAnchor);
  const setChangeSuggestions = useWatercolorStore(s => s.setChangeSuggestions);
  const setChangeSuggestionsLoading = useWatercolorStore(s => s.setChangeSuggestionsLoading);
  const addStencilTerm = useConsistencyLayerStore(s => s.addStencilTerm);
  const characters = useStore(s => s.novel.characters);
  const scenes = useStore(s => s.novel.scenes);
  const blocks = useMemo(() => scenes.flatMap(sc => sc.blocks), [scenes]);
  const layers = useConsistencyLayerStore(s => s.layers);

  const popupRef = useRef<HTMLDivElement>(null);
  const [popupHeight, setPopupHeight] = useState(320);

  // Fetch LLM suggestions automatically during navigator review
  useEffect(() => {
    if (!popup || popup.phase !== 'navigator') return;
    if (popup.changeSuggestions !== null) return; // already fetched

    const occ = popup.occurrences[popup.currentIndex];
    if (!occ) return;

    setChangeSuggestionsLoading(true);

    const block = blocks.find(b => b.id === occ.blockId);
    const blockText = block?.text ?? '';
    const charName = characters.find(c => c.id === occ.speakerId)?.name || occ.speakerId;

    // Get context from surrounding blocks
    const blockIdx = blocks.findIndex(b => b.id === occ.blockId);
    const ctxBefore = blockIdx > 0 ? blocks[blockIdx - 1]?.text ?? '' : '';
    const ctxAfter = blockIdx < blocks.length - 1 ? blocks[blockIdx + 1]?.text ?? '' : '';

    // Find the term's termPrompt instruction from consistency layers
    let termInstruction: string | undefined;
    for (const layer of layers) {
      if (!layer.enabled) continue;
      for (const term of layer.stencilTerms) {
        const allForms = [term.primaryTerm, ...term.variants.map(v => v.text)];
        if (allForms.some(f => f.toLowerCase() === popup.primaryTerm.toLowerCase())) {
          if (term.termPrompt.enabled && term.termPrompt.systemInstruction.trim()) {
            termInstruction = term.termPrompt.systemInstruction;
          }
          break;
        }
      }
      if (termInstruction) break;
    }

    suggestAlternatives(
      occ.matchedForm,
      blockText,
      charName,
      ctxBefore,
      ctxAfter,
      popup.variants,
      termInstruction,
    ).then(suggestions => {
      setChangeSuggestions(suggestions);
    }).catch(() => {
      setChangeSuggestions([]);
    });
  }, [popup?.phase, popup?.currentIndex]);

  // Measure popup height for position calculation
  useEffect(() => {
    if (popupRef.current) {
      const h = popupRef.current.getBoundingClientRect().height;
      if (h > 0 && Math.abs(h - popupHeight) > 2) setPopupHeight(h);
    }
  }, [popup?.phase, popup?.summaryData, popup?.currentIndex, popupHeight]);

  const position = useStencilPopupPosition(scrollRef, textRef, popup?.anchorRect ?? null, popupHeight);

  // 팝업이 열릴 때 앵커 블록이 화면에 잘 보이도록 스크롤 조정
  useEffect(() => {
    if (!popup?.active || !scrollRef.current || !popup.anchorRect) return;
    if (popup.phase !== 'summary') return;

    // 팝업 렌더링 후 스크롤 조정 (약간의 딜레이)
    const timer = setTimeout(() => {
      const scrollEl = scrollRef.current;
      if (!scrollEl) return;

      const scrollRect = scrollEl.getBoundingClientRect();
      const anchorY = popup.anchorRect!.y;
      const currentScroll = scrollEl.scrollTop;
      const anchorInViewport = anchorY - currentScroll;

      // 예상 팝업 높이 (최소 400px 확보)
      const neededSpace = 400;

      // 앵커 아래에 팝업이 들어갈 공간이 부족하면 스크롤 조정
      const spaceBelow = scrollRect.height - anchorInViewport;
      if (spaceBelow < neededSpace) {
        // 앵커를 화면 상단 100px 지점에 위치시킴
        const targetScroll = anchorY - 100;
        scrollEl.scrollTo({ top: Math.max(0, targetScroll), behavior: 'smooth' });
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [popup?.active, popup?.phase, popup?.anchorRect, scrollRef]);

  // Keyboard navigation handler
  const navigatePrev = useWatercolorStore(s => s.navigatePrev);
  const navigateNext = useWatercolorStore(s => s.navigateNext);
  const reviewAccept = useWatercolorStore(s => s.reviewAccept);
  const reviewSkip = useWatercolorStore(s => s.reviewSkip);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!popup?.active) return;

      // Escape key
      if (e.key === 'Escape') {
        if (popup.phase === 'navigator') {
          finishNavigation();
        } else {
          closeStencilPopup();
        }
        e.stopPropagation();
        e.preventDefault();
        return;
      }

      // Navigator phase keyboard shortcuts
      if (popup.phase === 'navigator') {
        const currentResult = popup.reviewResults[popup.currentIndex];

        // Arrow keys for navigation
        if (e.key === 'ArrowLeft' || e.key === '[' || e.key === ',') {
          e.preventDefault();
          navigatePrev();
        } else if (e.key === 'ArrowRight' || e.key === ']' || e.key === '.') {
          e.preventDefault();
          navigateNext();
        }
        // Action shortcuts (only when not already reviewed)
        else if (!currentResult) {
          if (e.key === 'a' || e.key === 'A' || e.key === 'Enter') {
            e.preventDefault();
            reviewAccept();
          } else if (e.key === 's' || e.key === 'S' || e.key === ' ') {
            e.preventDefault();
            reviewSkip();
          }
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [popup, closeStencilPopup, finishNavigation, navigatePrev, navigateNext, reviewAccept, reviewSkip]);

  // Auto-scroll to current block during navigation and update popup anchor
  useEffect(() => {
    if (!popup || popup.phase !== 'navigator' || !scrollRef.current) return;
    const occ = popup.occurrences[popup.currentIndex];
    if (!occ) return;

    const scrollEl = scrollRef.current;
    const blockEl = scrollEl.querySelector(`[data-block-id="${occ.blockId}"]`) as HTMLElement | null;
    if (!blockEl) return;

    blockEl.scrollIntoView({ behavior: 'smooth', block: 'center' });

    // After scroll settles, re-anchor to the exact occurrence so the popup stays
    // visually attached to the reviewed word rather than the whole row.
    const updateAnchor = () => {
      const containerRect = scrollEl.getBoundingClientRect();
      const textEl = blockEl.querySelector('[data-text-content]') as HTMLElement | null;
      const exactRect = textEl
        ? getOccurrenceAnchorRect(textEl, occ, containerRect, scrollEl)
        : null;

      if (exactRect) {
        updateStencilPopupAnchor(exactRect, occ.blockId);
        return;
      }

      const fallbackEl = textEl || blockEl;
      const fallbackRect = fallbackEl.getBoundingClientRect();
      updateStencilPopupAnchor(
        {
          x: fallbackRect.left - containerRect.left + scrollEl.scrollLeft,
          y: fallbackRect.top - containerRect.top + scrollEl.scrollTop,
          w: fallbackRect.width,
          h: fallbackRect.height,
        },
        occ.blockId,
      );
    };

    // Delay to let smooth scroll finish
    const timer = setTimeout(updateAnchor, 280);
    return () => clearTimeout(timer);
  }, [popup?.phase, popup?.currentIndex, popup?.occurrences, scrollRef, updateStencilPopupAnchor]);

  const handleStartNavigation = useCallback(() => {
    if (!popup?.summaryData) return;
    startBlockNavigation(popup.summaryData.occurrences);
  }, [popup, startBlockNavigation]);

  // 특정 표기만 필터링해서 네비게이션 시작
  const handleStartFormNavigation = useCallback((form: string) => {
    if (!popup?.summaryData) return;
    // 해당 form으로 사용된 것만 필터링
    const filteredOccurrences = popup.summaryData.occurrences.filter(
      occ => occ.matchedForm.toLowerCase() === form.toLowerCase()
    );
    if (filteredOccurrences.length > 0) {
      startBlockNavigation(filteredOccurrences);
    }
  }, [popup, startBlockNavigation]);

  const handleSaveToLayer = useCallback(() => {
    if (!popup) return;

    // Find an appropriate layer to save to
    // For fast track, the term already exists — just close
    if (popup.track === 'fast') {
      closeStencilPopup();
      return;
    }

    // Discovery track: create a new StencilTerm
    // Try to find a matching character layer, or use the first global layer
    let targetLayerId: string | null = null;

    for (const layer of layers) {
      if (layer.type === 'global') {
        targetLayerId = layer.id;
        break;
      }
    }

    if (!targetLayerId && layers.length > 0) {
      targetLayerId = layers[0].id;
    }

    if (targetLayerId) {
      const shape = STENCIL_SHAPES[hashString(popup.primaryTerm) % STENCIL_SHAPES.length];
      addStencilTerm(targetLayerId, {
        primaryTerm: popup.primaryTerm,
        variants: popup.variants.map(v => ({
          text: v,
          language: 'auto',
          isPreferred: false,
        })),
        shape,
        shapeColor: popup.termColor,
        termPrompt: {
          systemInstruction: '',
          examples: [],
          enabled: false,
          priority: 5,
        },
      });
    }

    closeStencilPopup();
  }, [popup, layers, addStencilTerm, closeStencilPopup]);


  if (!popup?.active || !position) return null;

  const charList = characters.map(c => ({ id: c.id, name: c.name }));

  return (
    <>
      {/* Connection line */}
      <StencilConnectionLine
        startX={position.lineStartX}
        startY={position.lineStartY}
        endX={position.lineEndX}
        endY={position.lineEndY}
        color={popup.termColor}
        seed={hashString(popup.primaryTerm)}
      />

      {/* Popup card */}
      <div
        ref={popupRef}
        contentEditable={false}
        style={{
          position: 'absolute',
          top: position.popupTop,
          left: position.popupLeft,
          width: position.popupWidth,
          background: 'linear-gradient(180deg, rgba(255,252,247,0.98), rgba(251,247,240,0.98))',
          border: '1px solid rgba(120,113,108,0.14)',
          borderRadius: 10,
          boxShadow: '0 10px 24px rgba(120,113,108,0.12), inset 0 1px 0 rgba(255,255,255,0.72)',
          zIndex: 15,
          userSelect: 'none',
          transition: 'top 0.2s ease',
          overflow: 'visible',
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          fontSize: 11,
        }}
      >
        {/* Close button — positioned away from nav arrows */}
        <button
          onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
          onClick={(e) => { e.preventDefault(); e.stopPropagation(); closeStencilPopup(); }}
          style={{
            position: 'absolute',
            top: 5,
            right: 5,
            background: 'rgba(255,255,255,0.7)',
            border: '1px solid rgba(120,113,108,0.1)',
            padding: 4,
            cursor: 'pointer',
            color: '#a8a29e',
            zIndex: 1,
            borderRadius: 999,
            lineHeight: 0,
          }}
        >
          <X size={14} />
        </button>

        {/* Phase content */}
        {popup.phase === 'summary' && (
          <StencilSummaryCard
            summaryData={popup.summaryData}
            loading={popup.summaryLoading}
            termColor={popup.termColor}
            onStartNavigation={handleStartNavigation}
            onStartFormNavigation={handleStartFormNavigation}
          />
        )}

        {popup.phase === 'navigator' && (
          <StencilBlockNavigator
            occurrences={popup.occurrences}
            currentIndex={popup.currentIndex}
            reviewResults={popup.reviewResults}
            termColor={popup.termColor}
            variants={popup.variants}
            changeSuggestions={popup.changeSuggestions}
            changeSuggestionsLoading={popup.changeSuggestionsLoading}
            characters={charList}
          />
        )}

        {popup.phase === 'endSummary' && (
          <StencilNavigationSummary
            popup={popup}
            termColor={popup.termColor}
            onSaveToLayer={handleSaveToLayer}
            onClose={closeStencilPopup}
          />
        )}
      </div>
    </>
  );
};
