/**
 * useStoreLogger — Logs meaningful store state changes.
 *
 * Only logs:
 * - Tool switches (brush/sponge/stencil/spoid/cursor)
 * - Block text changes from store updates (LLM rewrites, undo/redo results)
 * - Undo/redo stack size changes (to track undo/redo actions)
 */

import { useEffect } from 'react';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';
import { logInteraction, isActive } from '../lib/interaction-logger';

export function useStoreLogger() {
  useEffect(() => {
    // Watercolor store: tool switch + undo/redo tracking
    const unsubWC = useWatercolorStore.subscribe((state, prevState) => {
      if (!isActive()) return;

      // Tool switch
      if (state.activeTool !== prevState.activeTool) {
        logInteraction('tool_switch', state.activeTool, {
          from: prevState.activeTool,
        });
      }

      // Text undo stack grew (= text change was committed)
      if (state.textUndoStack.length > prevState.textUndoStack.length) {
        const latest = state.textUndoStack[state.textUndoStack.length - 1];
        if (latest) {
          logInteraction('text_edit', 'text_committed', {
            blocks: latest.changes.map(c => ({
              blockId: c.blockId,
              oldText: c.oldText.slice(0, 100),
              newText: c.newText.slice(0, 100),
            })),
          });
        }
      }

      // Text undo stack shrank (= undo was performed)
      if (state.textUndoStack.length < prevState.textUndoStack.length) {
        logInteraction('button_click', 'undo_executed', {
          remainingUndoCount: state.textUndoStack.length,
        });
      }

      // Text redo stack shrank (= redo was performed)
      if (state.textRedoStack.length < prevState.textRedoStack.length) {
        logInteraction('button_click', 'redo_executed', {
          remainingRedoCount: state.textRedoStack.length,
        });
      }
    });

    return () => { unsubWC(); };
  }, []);
}
