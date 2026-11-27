/**
 * Bidirectional scroll + zoom sync between panels.
 *
 * Uses window CustomEvent instead of Zustand to bypass React render cycle.
 * Handles late-mounting scroll containers (e.g. EditorPanel's conditional render).
 */

import { useEffect, useRef } from 'react';
import { useStore } from '../store';

// ── Scroll sync via CustomEvent ──

export function useScrollSync(
  scrollEl: HTMLElement | null,
  panelId: string,
) {
  const isSyncingRef = useRef(false);

  useEffect(() => {
    if (!scrollEl) return;

    const handleScroll = () => {
      if (isSyncingRef.current) return;
      const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
      if (maxScroll <= 0) return;
      const ratio = scrollEl.scrollTop / maxScroll;
      window.dispatchEvent(new CustomEvent('panel-scroll-sync', {
        detail: { ratio, source: panelId },
      }));
    };

    const handleSyncEvent = (e: Event) => {
      const { ratio, source } = (e as CustomEvent).detail;
      if (source === panelId) return;
      const maxScroll = scrollEl.scrollHeight - scrollEl.clientHeight;
      if (maxScroll <= 0) return;
      const target = ratio * maxScroll;
      if (Math.abs(scrollEl.scrollTop - target) < 2) return;
      isSyncingRef.current = true;
      scrollEl.scrollTop = target;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { isSyncingRef.current = false; });
      });
    };

    scrollEl.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('panel-scroll-sync', handleSyncEvent);

    return () => {
      scrollEl.removeEventListener('scroll', handleScroll);
      window.removeEventListener('panel-scroll-sync', handleSyncEvent);
    };
  }, [scrollEl, panelId]);
}

// ── Zoom sync via CustomEvent ──

export function useZoomSync(panelId: string) {
  useEffect(() => {
    const handleZoomEvent = (e: Event) => {
      const { delta, source } = (e as CustomEvent).detail;
      if (source === panelId) return;
      const { textFlowZoom, setTextFlowZoom } = useStore.getState();
      setTextFlowZoom(Math.max(0, Math.min(1, textFlowZoom + delta)));
    };

    window.addEventListener('panel-zoom-sync', handleZoomEvent);
    return () => window.removeEventListener('panel-zoom-sync', handleZoomEvent);
  }, [panelId]);
}

export function emitZoomSync(delta: number, source: string) {
  window.dispatchEvent(new CustomEvent('panel-zoom-sync', {
    detail: { delta, source },
  }));
}
