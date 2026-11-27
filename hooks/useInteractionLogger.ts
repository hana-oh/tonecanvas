/**
 * useInteractionLogger — Lightweight interaction capture.
 *
 * Only logs:
 * - Button clicks (with label)
 * - Text edits (debounced — only the final result)
 * - Undo/redo keyboard shortcuts
 */

import { useEffect, useRef, useCallback } from 'react';
import { logInteraction, isActive } from '../lib/interaction-logger';

const TEXT_EDIT_DEBOUNCE_MS = 1500;

function resolveLabel(el: HTMLElement): string {
  const btn = el.tagName === 'BUTTON' ? el : el.closest('button');
  if (btn) {
    return btn.getAttribute('title')
      || btn.getAttribute('aria-label')
      || btn.textContent?.trim().slice(0, 60)
      || 'button';
  }
  if (el.closest('[role="button"]')) {
    const role = el.closest('[role="button"]')!;
    return role.getAttribute('aria-label') || role.textContent?.trim().slice(0, 40) || 'icon-button';
  }
  return el.tagName.toLowerCase();
}

function findBlockId(el: HTMLElement | null): string | null {
  while (el) {
    if (el.getAttribute?.('data-block-id')) return el.getAttribute('data-block-id');
    el = el.parentElement;
  }
  return null;
}

interface PendingEdit {
  target: string;
  blockId: string | null;
  startText: string;
  element: HTMLElement;
}

export function useInteractionLogger() {
  const pendingEditRef = useRef<PendingEdit | null>(null);
  const debounceTimerRef = useRef<number | null>(null);

  const flushPendingEdit = useCallback(() => {
    if (!pendingEditRef.current) return;
    const pending = pendingEditRef.current;
    const el = pending.element;

    let currentText = '';
    if (el.isContentEditable) {
      currentText = el.textContent || '';
    } else if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      currentText = (el as HTMLInputElement | HTMLTextAreaElement).value;
    }

    if (currentText !== pending.startText) {
      logInteraction('text_edit', pending.target, {
        blockId: pending.blockId,
        beforeText: pending.startText.slice(0, 200),
        afterText: currentText.slice(0, 200),
      });
    }
    pendingEditRef.current = null;
  }, []);

  useEffect(() => {
    // Button clicks only
    const handleClick = (e: MouseEvent) => {
      if (!isActive()) return;
      const el = e.target as HTMLElement;
      if (!el) return;

      if (
        el.tagName === 'BUTTON' ||
        el.closest('button') ||
        el.closest('[role="button"]')
      ) {
        logInteraction('button_click', resolveLabel(el), {
          blockId: findBlockId(el),
        });
      }
    };

    // Text edits (debounced — only log final result)
    const handleBeforeInput = (e: Event) => {
      if (!isActive()) return;
      const el = e.target as HTMLElement;
      if (!el) return;
      if (!el.isContentEditable && el.tagName !== 'TEXTAREA' && el.tagName !== 'INPUT') return;

      const blockId = findBlockId(el);
      const target = blockId || el.id || 'input';

      if (!pendingEditRef.current || pendingEditRef.current.element !== el) {
        flushPendingEdit();
        let currentText = '';
        if (el.isContentEditable) currentText = el.textContent || '';
        else currentText = (el as HTMLInputElement).value;

        pendingEditRef.current = { target, blockId, startText: currentText, element: el };
      }

      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = window.setTimeout(() => {
        flushPendingEdit();
        debounceTimerRef.current = null;
      }, TEXT_EDIT_DEBOUNCE_MS);
    };

    // Undo/redo shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isActive()) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
        logInteraction('button_click', e.shiftKey ? 'undo_redo:redo' : 'undo_redo:undo', {});
      }
    };

    document.addEventListener('click', handleClick, true);
    document.addEventListener('beforeinput', handleBeforeInput, true);
    document.addEventListener('keydown', handleKeyDown, true);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      flushPendingEdit();
      document.removeEventListener('click', handleClick, true);
      document.removeEventListener('beforeinput', handleBeforeInput, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [flushPendingEdit]);
}
