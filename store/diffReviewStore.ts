/**
 * Diff Review Store — manages pending text changes for inline review.
 *
 * Simple store that tracks blocks with pending changes from AI rewrites.
 * Changes are shown inline with accept/reject buttons on each block.
 */

import { create } from 'zustand';
import { useStore } from './index';
import { useWatercolorStore } from '../components/watercolor/lib/watercolorStore';

export interface PendingChange {
  blockId: string;
  originalText: string;
  newText: string;
  /** Brush color (rgba) applied during this rewrite — shown as soft background in review */
  brushColor?: string;
  /** Tone/effect snapshots before the brush was applied — for undo/reject */
  toneBefore?: import('../components/watercolor/lib/toneToColor').ToneValues;
  effectBefore?: import('../renderers/watercolorRenderer').WatercolorEffect;
  /** New tone applied with the brush (for showing updated background color) */
  toneAfter?: import('../components/watercolor/lib/toneToColor').ToneValues;
}

interface DiffReviewState {
  /** Blocks with pending changes (keyed by blockId) */
  pendingChanges: Record<string, PendingChange>;

  /** Start review with pending changes */
  startReview: (changes: PendingChange[]) => void;

  /** Accept changes for a block */
  acceptBlock: (blockId: string) => void;

  /** Reject changes for a block (revert to original) */
  rejectBlock: (blockId: string) => void;

  /** Accept all pending changes */
  acceptAll: () => void;

  /** Reject all pending changes */
  rejectAll: () => void;

  /** Check if a block has pending changes */
  hasPendingChange: (blockId: string) => boolean;

  /** Get pending change for a block */
  getPendingChange: (blockId: string) => PendingChange | undefined;

  /** Clear all pending changes */
  clear: () => void;
}

export const useDiffReviewStore = create<DiffReviewState>()((set, get) => ({
  pendingChanges: {},

  startReview: (changes) => {
    const current = get().pendingChanges;
    const newPending: Record<string, PendingChange> = { ...current }; // Preserve existing pending changes
    for (const c of changes) {
      newPending[c.blockId] = c;
    }
    set({ pendingChanges: newPending });
  },

  acceptBlock: (blockId) => {
    const change = get().pendingChanges[blockId];
    if (!change) return;

    useStore.getState().updateBlockText(blockId, change.newText);

    // Push undo with tone/effect snapshots for color overlay restore
    const wc = useWatercolorStore.getState();
    const toneSnapshot = change.toneBefore ? {
      tonesBefore: { [blockId]: change.toneBefore },
      tonesAfter: wc.blockTones[blockId] ? { [blockId]: { ...wc.blockTones[blockId] } } : {},
      effectsBefore: change.effectBefore ? { [blockId]: change.effectBefore } : {},
      effectsAfter: wc.blockEffects[blockId] ? { [blockId]: { ...wc.blockEffects[blockId] } } : {},
    } : undefined;

    wc.pushTextUndo([{
      blockId,
      oldText: change.originalText,
      newText: change.newText,
    }], toneSnapshot);

    wc.clearBlockDecorations(blockId);

    const { [blockId]: _, ...rest } = get().pendingChanges;
    set({ pendingChanges: rest });
  },

  rejectBlock: (blockId) => {
    const change = get().pendingChanges[blockId];
    if (!change) return;

    // Restore tone/effect to pre-brush state
    useWatercolorStore.setState(state => {
      if (change.toneBefore) {
        state.blockTones[blockId] = change.toneBefore;
        if (change.effectBefore) {
          state.blockEffects[blockId] = change.effectBefore;
        } else {
          delete state.blockEffects[blockId];
        }
      } else {
        // No toneBefore means block had no tone before brush - remove it
        delete state.blockTones[blockId];
        delete state.blockEffects[blockId];
      }
      // Clear decorations that may have been added during brush
      delete state.blockDecorations[blockId];
    });

    const { [blockId]: _, ...rest } = get().pendingChanges;
    set({ pendingChanges: rest });
  },

  acceptAll: () => {
    const changes = Object.values(get().pendingChanges);
    if (changes.length === 0) return;

    // Apply all changes
    const updates = changes.map(c => ({ id: c.blockId, text: c.newText }));
    useStore.getState().updateDialogueBatch(updates);

    // Push undo
    useWatercolorStore.getState().pushTextUndo(
      changes.map(c => ({
        blockId: c.blockId,
        oldText: c.originalText,
        newText: c.newText,
      }))
    );

    // Clear decorations
    const wcStore = useWatercolorStore.getState();
    for (const c of changes) {
      wcStore.clearBlockDecorations(c.blockId);
    }

    // Clear pending
    set({ pendingChanges: {} });
  },

  rejectAll: () => {
    const changes = Object.values(get().pendingChanges);
    if (changes.length === 0) return;

    // Restore tone/effect to pre-brush state for all blocks
    useWatercolorStore.setState(state => {
      for (const change of changes) {
        if (change.toneBefore) {
          state.blockTones[change.blockId] = change.toneBefore;
          if (change.effectBefore) {
            state.blockEffects[change.blockId] = change.effectBefore;
          } else {
            delete state.blockEffects[change.blockId];
          }
        } else {
          // No toneBefore means block had no tone before brush - remove it
          delete state.blockTones[change.blockId];
          delete state.blockEffects[change.blockId];
        }
        // Clear decorations that may have been added during brush
        delete state.blockDecorations[change.blockId];
      }
    });

    // Clear all pending
    set({ pendingChanges: {} });
  },

  hasPendingChange: (blockId) => {
    return blockId in get().pendingChanges;
  },

  getPendingChange: (blockId) => {
    return get().pendingChanges[blockId];
  },

  clear: () => {
    set({ pendingChanges: {} });
  },
}));
