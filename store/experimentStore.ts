/**
 * Experiment Store — manages experiment session state.
 *
 * Demo mode (default): opens the tutorial sample right away, no participant ID, no logging.
 *   'task' (tutorial) ⇄ 'home' (sample list)
 * Study mode (`?study` in the URL):
 *   'participant_id' → 'home' (sample works) → 'task' (editor + logging) → 'home' → ...
 */

import { create } from 'zustand';
import {
  startLogging,
  stopLogging,
  downloadLog,
  isActive as isLoggingActive,
} from '../lib/interaction-logger';
import { useStore } from './index';
import { TUTORIAL_WORK } from '../constants';

export type ExperimentScreen = 'participant_id' | 'home' | 'task';

/** Study mode is opt-in via `?study` in the URL. Everything else runs as a demo. */
export const DEMO_MODE =
  typeof window === 'undefined' || !new URLSearchParams(window.location.search).has('study');

interface ExperimentState {
  demoMode: boolean;
  screen: ExperimentScreen;
  participantId: string;
  currentTaskName: string;  // e.g. "Task 1 — 봄봄"
  currentWorkId: string;    // SAMPLE_WORKS id
  isLogging: boolean;
  completedTasks: string[]; // work ids that have been completed

  // Actions
  setParticipantId: (id: string) => void;
  confirmParticipantId: () => void;
  startTask: (workId: string, taskLabel: string) => void;
  endTask: () => void;
  exitExperiment: () => void;
}

export const useExperimentStore = create<ExperimentState>()((set, get) => ({
  demoMode: DEMO_MODE,
  screen: DEMO_MODE ? 'task' : 'participant_id',
  participantId: DEMO_MODE ? 'demo' : '',
  currentTaskName: DEMO_MODE ? `Tutorial — ${TUTORIAL_WORK.title}` : '',
  currentWorkId: DEMO_MODE ? TUTORIAL_WORK.id : '',
  isLogging: false,
  completedTasks: [],

  setParticipantId: (id) => set({ participantId: id }),

  confirmParticipantId: () => {
    const { participantId } = get();
    if (!participantId.trim()) return;
    set({ screen: 'home' });
  },

  startTask: (workId, taskLabel) => {
    const { participantId, demoMode } = get();
    if (!demoMode) startLogging(participantId, taskLabel);
    // Load the sample work via main store (skip for free exploration — user uploads themselves)
    if (workId !== 'free') {
      useStore.getState().loadSampleWithExtraction(workId);
    }
    set({
      screen: 'task',
      currentTaskName: taskLabel,
      currentWorkId: workId,
      isLogging: !demoMode,
    });
  },

  endTask: () => {
    if (!get().demoMode) {
      stopLogging();
      downloadLog();
    }
    useStore.getState().resetToUploadScreen();
    set({
      screen: 'home',
      currentTaskName: '',
      currentWorkId: '',
      isLogging: false,
    });
  },

  exitExperiment: () => {
    if (isLoggingActive()) {
      stopLogging();
      downloadLog();
    }
    useStore.getState().resetToUploadScreen();
    set({
      screen: 'participant_id',
      participantId: '',
      currentTaskName: '',
      currentWorkId: '',
      isLogging: false,
      completedTasks: [],
    });
  },
}));
