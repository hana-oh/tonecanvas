/**
 * useBlockNavigation — Keyboard navigation for text blocks.
 *
 * Provides:
 *   - Arrow Up/Down: Navigate between blocks
 *   - Cmd/Ctrl+Z: Undo text changes
 *   - Cmd/Ctrl+Shift+Z: Redo text changes
 *   - Delete/Backspace at block boundary: Merge blocks
 */

import { useCallback, useEffect, RefObject } from 'react';
import { useStore } from '../store';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';

interface UseBlockNavigationOptions {
  /** Reference to the scroll container */
  scrollRef: RefObject<HTMLElement>;
  /** Reference to the unified text editor container */
  editorRef: RefObject<HTMLElement>;
  /** Blocks array */
  blocks: { id: string; type: string; text: string }[];
  /** Whether navigation is enabled */
  enabled?: boolean;
}

export function useBlockNavigation({
  scrollRef,
  editorRef,
  blocks,
  enabled = true,
}: UseBlockNavigationOptions) {
  const { selectDialogue, selectedDialogueId } = useStore();
  const { selectedBlockIds, selectBlock } = useWatercolorStore();

  // Navigate to a specific block by index
  const navigateToBlock = useCallback((index: number) => {
    if (index < 0 || index >= blocks.length) return;

    const targetBlock = blocks[index];
    if (!targetBlock) return;

    // Select the block
    selectBlock(targetBlock.id, false);
    selectDialogue(targetBlock.id);

    // Scroll to the block
    const scrollEl = scrollRef.current;
    const editorEl = editorRef.current;
    if (!scrollEl || !editorEl) return;

    const blockEl = editorEl.querySelector(`[data-block-id="${targetBlock.id}"]`) as HTMLElement;
    if (!blockEl) return;

    // Scroll the block into view with some padding
    const blockRect = blockEl.getBoundingClientRect();
    const scrollRect = scrollEl.getBoundingClientRect();
    const relativeTop = blockRect.top - scrollRect.top + scrollEl.scrollTop;

    scrollEl.scrollTo({
      top: relativeTop - 100, // 100px padding from top
      behavior: 'smooth',
    });

    // Focus the block for editing
    requestAnimationFrame(() => {
      const textContent = blockEl.querySelector('[data-text-content]') as HTMLElement;
      if (textContent) {
        const range = document.createRange();
        const sel = window.getSelection();

        // Find first text node
        const walker = document.createTreeWalker(textContent, NodeFilter.SHOW_TEXT);
        let firstText = walker.nextNode();
        while (firstText) {
          const parent = firstText.parentElement;
          if (parent && parent.contentEditable === 'false') {
            firstText = walker.nextNode();
            continue;
          }
          break;
        }

        if (firstText) {
          range.setStart(firstText, 0);
          range.collapse(true);
          sel?.removeAllRanges();
          sel?.addRange(range);
        }
      }
    });
  }, [blocks, scrollRef, editorRef, selectBlock, selectDialogue]);

  // Navigate to next block
  const navigateNext = useCallback(() => {
    const currentId = selectedDialogueId || selectedBlockIds[0];
    if (!currentId) {
      if (blocks.length > 0) navigateToBlock(0);
      return;
    }

    const currentIndex = blocks.findIndex(b => b.id === currentId);
    if (currentIndex < blocks.length - 1) {
      navigateToBlock(currentIndex + 1);
    }
  }, [selectedDialogueId, selectedBlockIds, blocks, navigateToBlock]);

  // Navigate to previous block
  const navigatePrev = useCallback(() => {
    const currentId = selectedDialogueId || selectedBlockIds[0];
    if (!currentId) {
      if (blocks.length > 0) navigateToBlock(blocks.length - 1);
      return;
    }

    const currentIndex = blocks.findIndex(b => b.id === currentId);
    if (currentIndex > 0) {
      navigateToBlock(currentIndex - 1);
    }
  }, [selectedDialogueId, selectedBlockIds, blocks, navigateToBlock]);

  // Navigate forward (alias for next)
  const navigateForward = navigateNext;

  // Navigate backward (alias for prev)
  const navigateBackward = navigatePrev;

  // Keyboard event handler
  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Skip if in a form input or select
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA') {
        return;
      }

      // Check if we're in contentEditable
      const isInEditor = target.closest('[contenteditable="true"]');

      // Navigation with Cmd/Ctrl + Arrow keys (works even in editor)
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          navigatePrev();
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          navigateNext();
          return;
        }
      }

      // Alt + Arrow keys for block navigation (works even in editor)
      if (e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          navigatePrev();
          return;
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          navigateNext();
          return;
        }
      }

      // If in editor, don't handle other navigation keys
      if (isInEditor) return;

      // Plain arrow keys when not editing
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        navigatePrev();
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        navigateNext();
      }

      // J/K vim-style navigation
      if (e.key === 'j' || e.key === 'J') {
        navigateNext();
      }
      if (e.key === 'k' || e.key === 'K') {
        navigatePrev();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, navigateNext, navigatePrev]);

  return {
    navigateToBlock,
    navigateNext,
    navigatePrev,
    navigateForward,
    navigateBackward,
  };
}
