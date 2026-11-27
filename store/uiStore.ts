/**
 * UI Store — app-level dialogs (Settings, Help) and the interactive tour.
 */

import { create } from 'zustand';

const TOUR_DONE_KEY = 'tonecanvas-tour-done';

export function isTourDone(): boolean {
  try {
    return localStorage.getItem(TOUR_DONE_KEY) === '1';
  } catch {
    return true;
  }
}

interface UiState {
  settingsOpen: boolean;
  helpOpen: boolean;
  /** Current step of the interactive tour, or null when it is not running. */
  tourStep: number | null;
  openSettings: () => void;
  closeSettings: () => void;
  openHelp: () => void;
  closeHelp: () => void;
  startTour: () => void;
  setTourStep: (step: number) => void;
  endTour: () => void;
}

export const useUiStore = create<UiState>()((set) => ({
  settingsOpen: false,
  helpOpen: false,
  tourStep: null,
  openSettings: () => set({ settingsOpen: true, helpOpen: false, tourStep: null }),
  closeSettings: () => set({ settingsOpen: false }),
  openHelp: () => set({ helpOpen: true, settingsOpen: false, tourStep: null }),
  closeHelp: () => set({ helpOpen: false }),
  startTour: () => set({ tourStep: 0, helpOpen: false, settingsOpen: false }),
  setTourStep: (step) => set({ tourStep: step }),
  endTour: () => {
    try {
      localStorage.setItem(TOUR_DONE_KEY, '1');
    } catch {
      // ignore
    }
    set({ tourStep: null });
  },
}));
