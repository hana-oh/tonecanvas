/**
 * useWatercolorRendering — Custom hook for watercolor canvas overlay rendering.
 *
 * Extracts the renderOverlay callback and related scheduling logic from WatercolorEditorPanel.
 * Handles:
 *   - Canvas overlay rendering for watercolor effects
 *   - Paint trail animation
 *   - Spoid/sponge animations
 *   - Scroll-based GPU transform optimization
 *   - DOM mutation observation for re-rendering
 */

import { useCallback, useEffect, useRef } from 'react';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';
import { useDiffReviewStore } from '../store/diffReviewStore';
import { toneToColor } from '../components/watercolor/lib/toneToColor';
import type { ToneValues } from '../components/watercolor/lib/toneToColor';
import type { ContentBlock, Character } from '../types';
import {
  renderWatercolorOverlay,
  renderPaintTrail,
  renderSpoidEffect,
  renderSpongeBlend,
  type OverlayBlockRect,
  type WatercolorEffect,
} from '../renderers/watercolorRenderer';
import { classifyNarrativeLayer } from '../lib/narrativeClassifier';

interface UseWatercolorRenderingOptions {
  scrollRef: React.RefObject<HTMLDivElement>;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  textRef: React.RefObject<HTMLDivElement>;
  blocks: ContentBlock[];
  characters: Character[];
  colorVisibleCharIds: Set<string>;
  maskedSet: Set<string>;
}

interface UseWatercolorRenderingReturn {
  scheduleOverlay: (delayMs?: number) => void;
  renderOverlay: () => void;
}

export function useWatercolorRendering({
  scrollRef,
  canvasRef,
  textRef,
  blocks,
  characters,
  colorVisibleCharIds,
  maskedSet,
}: UseWatercolorRenderingOptions): UseWatercolorRenderingReturn {
  const blockTones = useWatercolorStore(s => s.blockTones);
  const blockEffects = useWatercolorStore(s => s.blockEffects);
  const rewritingBlockIds = useWatercolorStore(s => s.rewritingBlockIds);
  const diffPendingChanges = useDiffReviewStore(s => s.pendingChanges);

  const rafRef = useRef<number>(0);
  const lastPaintScrollTopRef = useRef(0);
  const overlayTimerRef = useRef(0);

  // ── Watercolor canvas overlay rendering ──
  const renderOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const scrollEl = scrollRef.current;
    if (!canvas || !scrollEl) return;

    const ctx = canvas.getContext('2d', { willReadFrequently: false });
    if (!ctx) return;

    // Always clear any scroll-tracking transform before measuring DOM positions
    canvas.style.transform = '';

    const containerRect = scrollEl.getBoundingClientRect();

    // Resize canvas only when container size changes
    const displayWidth = scrollEl.clientWidth;
    const displayHeight = scrollEl.clientHeight;
    const wStr = `${displayWidth}px`;
    const hStr = `${displayHeight}px`;
    if (canvas.style.width !== wStr) canvas.style.width = wStr;
    if (canvas.style.height !== hStr) canvas.style.height = hStr;

    // Collect block rects from DOM elements (inline spans may wrap across lines)
    const blockElements = scrollEl.querySelectorAll<HTMLElement>('[data-block-id]');
    const blockRects: OverlayBlockRect[] = [];

    // Build a block lookup map once (avoids O(n) find per block)
    const blockMap = new Map(blocks.map(b => [b.id, b]));
    const charMap = new Map(characters.map(c => [c.id, c]));
    const storeDecos = useWatercolorStore.getState().blockDecorations;

    blockElements.forEach(el => {
      const id = el.dataset.blockId;
      if (!id) return;
      // Skip hidden (collapsed) blocks
      if (el.style.display === 'none') return;
      // Skip blocks being rewritten (pending changes still show original overlay)
      if (el.hasAttribute('data-rewriting')) return;
      // Skip heading blocks — no watercolor overlay on titles
      const block0 = blockMap.get(id);
      if (block0?.type === 'heading') return;

      // ── Early viewport culling ── skip blocks far outside visible area
      // One cheap getBoundingClientRect call to avoid expensive segment/range queries
      const elBounds = el.getBoundingClientRect();
      const relTop = elBounds.top - containerRect.top;
      if (relTop + elBounds.height < -200 || relTop > displayHeight + 200) return;

      // For pending changes, use toneBefore to show original appearance
      const pendingChange = diffPendingChanges[id];
      const tone = pendingChange?.toneBefore || blockTones[id] || { directness: 0.5, warmth: 0.5, humor: 0.5, politeness: 0.5, formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.5 };
      const block = blockMap.get(id);
      const speaker = block?.speakerId || 'narrator';
      // Skip watercolor overlay for characters with colorVisible off
      if (!colorVisibleCharIds.has(speaker)) return;
      const char = charMap.get(speaker);
      const color = toneToColor(speaker, char?.color || '#888', tone);

      // Collect per-segment rects if decorations exist
      // Skip segments for pending blocks — just show block-level watercolor
      const decos = storeDecos[id];
      let segments: OverlayBlockRect['segments'];
      if (decos && decos.length > 0 && !pendingChange) {
        const segEls = el.querySelectorAll('[data-seg]');
        if (segEls.length > 0) {
          segments = [];
          segEls.forEach(segEl => {
            // Use getClientRects for per-line fragments of inline segments
            const segClientRects = segEl.getClientRects();
            const seg = segEl as HTMLElement;
            const segStart = parseInt(seg.dataset.segStart || '0', 10);
            const segEnd = parseInt(seg.dataset.segEnd || '0', 10);
            const isMaskedSeg = seg.style.fontWeight === '650';
            const matchDeco = decos.find(d => d.start <= segStart && d.end >= segEnd);
            const segTone = matchDeco ? matchDeco.tone : tone;
            const segColor = toneToColor(speaker, char?.color || '#888', segTone);

            for (const segRect of segClientRects) {
              const sx = segRect.left - containerRect.left;
              const sy = segRect.top - containerRect.top;
              if (sy + segRect.height < -50 || sy > displayHeight + 50) continue;
              segments!.push({
                x: sx, y: sy,
                width: segRect.width, height: segRect.height,
                color: segColor, tone: segTone, isMasked: isMaskedSeg,
              });
            }
          });
        }
      }

      // Use Range over [data-text-content] children to measure actual text rects,
      // not the full-width block div. This ensures watercolor covers text only.
      // For pending blocks, use single bounding rect (no per-line overlay)
      const textContentEl = el.querySelector('[data-text-content]') || el;
      let rects: DOMRectList | DOMRect[];
      if (pendingChange) {
        // Pending blocks: single block-level rect only
        rects = [textContentEl.getBoundingClientRect()];
      } else if (textContentEl.firstChild && textContentEl.lastChild) {
        const range = document.createRange();
        range.setStartBefore(textContentEl.firstChild);
        range.setEndAfter(textContentEl.lastChild);
        const rangeRects = range.getClientRects();
        rects = rangeRects.length > 0 ? rangeRects : [textContentEl.getBoundingClientRect()];
      } else {
        rects = [textContentEl.getBoundingClientRect()];
      }
      for (const elRect of rects) {
        const x = elRect.left - containerRect.left;
        const y = elRect.top - containerRect.top;
        if (y + elRect.height < -50 || y > displayHeight + 50) continue;

        blockRects.push({
          id,
          x, y,
          width: elRect.width,
          height: elRect.height,
          color, tone,
          isSelected: false,
          isHovered: false,
          isMasked: maskedSet.has(id),
          // For pending changes, use effectBefore to show original appearance
          effect: pendingChange?.effectBefore || blockEffects[id],
          segments: segments,
          narrativeLayerType: block ? classifyNarrativeLayer(block) : undefined,
          blockType: block?.type,
        });
      }
    });

    renderWatercolorOverlay(ctx, blockRects, displayWidth, displayHeight);

    // Read ephemeral animation state from store (avoids React re-renders)
    const store = useWatercolorStore.getState();

    // Paint trail overlay (brush dragging)
    if (store.paintTrail.length > 1) {
      const trailColor = toneToColor('narrator', '#888', store.brushTone);
      renderPaintTrail(ctx, store.paintTrail, trailColor, store.brushSize, store.brushOpacity);
    }

    // Spoid extraction animation
    if (store.spoidAnimation) {
      const still = renderSpoidEffect(ctx, store.spoidAnimation, Date.now());
      if (!still) store.setSpoidAnimation(null);
    }

    // Sponge blend animation
    if (store.spongeAnimation) {
      const still = renderSpongeBlend(ctx, store.spongeAnimation, Date.now());
      if (!still) store.setSpongeAnimation(null);
    }

    lastPaintScrollTopRef.current = scrollEl.scrollTop;
  }, [blocks, characters, blockTones, maskedSet, blockEffects, colorVisibleCharIds, diffPendingChanges, scrollRef, canvasRef]);

  // ── Single debounced repaint scheduler ──
  // All triggers (state change, scroll, DOM mutation) funnel through this
  // to avoid redundant repaints.
  const scheduleOverlay = useCallback((delayMs = 0) => {
    clearTimeout(overlayTimerRef.current);
    if (delayMs <= 0) {
      renderOverlay();
    } else {
      overlayTimerRef.current = window.setTimeout(() => renderOverlay(), delayMs);
    }
  }, [renderOverlay]);

  // Render overlay on static state change.
  // Use RAF to defer until after the browser has painted the updated DOM,
  // so getBoundingClientRect() returns correct positions on initial load.
  useEffect(() => {
    const raf = requestAnimationFrame(() => scheduleOverlay(0));
    return () => cancelAnimationFrame(raf);
  }, [scheduleOverlay]);

  // Explicitly re-render overlay when blockTones or blockEffects change
  // This ensures color updates are visible immediately after brush application
  useEffect(() => {
    scheduleOverlay(0);
  }, [blockTones, blockEffects, scheduleOverlay]);

  // Animation RAF loop — only runs when painting or animations are active
  useEffect(() => {
    let animating = false;
    let running = true;

    const loop = () => {
      if (!running) return;
      renderOverlay();
      const s = useWatercolorStore.getState();
      if (s.isPainting || s.paintTrail.length > 0 || s.spoidAnimation || s.spongeAnimation) {
        rafRef.current = requestAnimationFrame(loop);
      } else {
        animating = false;
      }
    };

    const unsub = useWatercolorStore.subscribe((state, prev) => {
      if (
        state.isPainting !== prev.isPainting ||
        state.paintTrail !== prev.paintTrail ||
        state.spoidAnimation !== prev.spoidAnimation ||
        state.spongeAnimation !== prev.spongeAnimation
      ) {
        if (!animating && running) {
          animating = true;
          rafRef.current = requestAnimationFrame(loop);
        }
      }
    });

    return () => {
      running = false;
      cancelAnimationFrame(rafRef.current);
      unsub();
    };
  }, [renderOverlay]);

  // Scroll: GPU transform trick + debounced repaint
  useEffect(() => {
    const el = scrollRef.current;
    const canvas = canvasRef.current;
    if (!el || !canvas) return;

    const onScroll = () => {
      const delta = el.scrollTop - lastPaintScrollTopRef.current;
      canvas.style.transform = `translateY(${-delta}px)`;
      scheduleOverlay(100);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [scheduleOverlay, scrollRef, canvasRef]);

  // DOM structure changes (accept/reject removes InlineDiff, text edits)
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const observer = new MutationObserver(() => scheduleOverlay(80));
    // Only watch structural changes, NOT characterData (too noisy during typing)
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [scheduleOverlay, textRef]);

  // Pending changes sync — multiple passes to ensure DOM positions are captured after React re-render
  // This fixes the issue where watercolor backgrounds don't align with text when pending changes appear
  const prevPendingCountRef = useRef(0);
  useEffect(() => {
    const count = Object.keys(diffPendingChanges).length;
    // Only trigger on actual change to pending count
    if (count === prevPendingCountRef.current) return;
    prevPendingCountRef.current = count;

    // Wait for React to finish DOM updates, then render overlay multiple times
    // to ensure getBoundingClientRect captures the new padding/positions
    requestAnimationFrame(() => {
      scheduleOverlay(0);
      // Second pass after a delay to catch any late layout shifts
      requestAnimationFrame(() => {
        scheduleOverlay(0);
        // Third pass for safety
        setTimeout(() => scheduleOverlay(0), 50);
      });
    });
  }, [diffPendingChanges, scheduleOverlay]);

  // Listen for force-canvas-sync custom event
  useEffect(() => {
    const handleForceSync = () => scheduleOverlay(0);
    window.addEventListener('force-canvas-sync', handleForceSync);
    return () => window.removeEventListener('force-canvas-sync', handleForceSync);
  }, [scheduleOverlay]);

  return { scheduleOverlay, renderOverlay };
}
