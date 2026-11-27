import { SteeringConfig, Character, Relationship, StoryArc } from './types';

// --- Sample Work Type ---
export interface SampleWork {
  id: string;
  title: string;
  author: string;
  description: string;
  text: string;
  characters: Character[];
  relationships: Relationship[];
  arcs: StoryArc[];
  characterAliases: Record<string, string[]>;
  /** Task group number used by the study home screen */
  taskGroup?: number;
  /** Variant label within the task group (e.g. 'A', 'B') */
  variant?: string;
}

// --- Fallback characters (used by parserService when none are provided) ---
export const MOCK_CHARACTERS: Character[] = [
  { id: 'c1', name: 'Alice', color: '#db2777', traits: ['curious', 'outspoken', 'logical'], summary: 'A girl who has fallen into Wonderland.' },
  { id: 'c2', name: 'Hatter', color: '#2563eb', traits: ['eccentric', 'rude', 'playful'], summary: 'Host of the never-ending tea party.' },
  { id: 'c3', name: 'March Hare', color: '#475569', traits: ['capricious', 'mischievous'], summary: "The Hatter's tea-party companion." },
  { id: 'c4', name: 'Dormouse', color: '#9333ea', traits: ['sleepy', 'slow'], summary: 'Dozes through most of the tea party.' },
  { id: 'narrator', name: 'Narrator', color: '#64748b', traits: ['observant', 'inner voice'], summary: "Narration and characters' inner thoughts" },
];

export const DEFAULT_STEERING: SteeringConfig = {
  politeness: 50,
  directness: 50,
  calmness: 50,
  customPrompt: ''
};

// =====================================================================
// SAMPLE WORKS
// =====================================================================

/** English sample with a precomputed extraction, so it opens without an API key. */
const ALICE_EN_WORK: SampleWork = {
  id: 'alice-en',
  title: 'Alice in Wonderland',
  author: 'Lewis Carroll',
  description: 'Chapter VII, "A Mad Tea-Party". The Hatter, the March Hare, and the Dormouse trade absurd wordplay with Alice.',
  text: '',  // loaded from samples/extractions/alice-en.json
  characters: [],
  relationships: [],
  arcs: [],
  characterAliases: {},
  taskGroup: 1,
  variant: 'EN',
};

/** The sample that opens first in demo mode. */
export const TUTORIAL_WORK: SampleWork = ALICE_EN_WORK;

export const SAMPLE_WORKS: SampleWork[] = [ALICE_EN_WORK];
