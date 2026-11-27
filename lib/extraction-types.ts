// Extraction pipeline types

export interface Tone {
  directness: number;      // 0=indirect, 1=direct
  warmth: number;          // 0=cold, 1=warm
  humor: number;           // 0=serious, 1=playful
  politeness: number;      // 0=impolite, 1=polite
  formality: number;       // 0=casual, 1=formal
  certainty: number;       // 0=uncertain, 1=certain
  complexity: number;      // 0=simple, 1=complex
  intensity: number;       // 0=diluted, 1=concentrated
}

/** LLM이 반환하는 원시 추출 결과 (청크 하나) */
export interface ExtractedChunk {
  chunkIndex: number;
  blocks: ExtractedBlock[];
  characters: ExtractedCharacter[];
  relationships?: ExtractedRelationship[];
  glossaryTerms?: ExtractedGlossaryTerm[];
  styleNotes?: ExtractedStyleNotes;
}

export type NarrativePerspectiveId =
  | 'first_person_protagonist'
  | 'first_person_observer'
  | 'omniscient_author'
  | 'third_person_observer';

export interface SuggestedToneChipRef {
  id: string;
  name: string;
}

export type TonePreviewAxisId =
  | 'directness'
  | 'warmth'
  | 'humor'
  | 'politeness'
  | 'formality'
  | 'certainty'
  | 'complexity';

export interface TonePreviewConfig {
  anchorText: string;
  speaker: string;
  speakerName?: string;
  sourceTone: Tone;
  contextBefore?: string[];
  contextAfter?: string[];
  exemplars: Record<TonePreviewAxisId, [string, string, string, string, string]>;
}

export interface ExtractedBlock {
  type: 'dialogue' | 'narration' | 'thought';
  speaker: string;
  text: string;
  tone: Tone;
  toneReasoning: string;
  perspective?: NarrativePerspectiveId;
  suggestedToneChip?: SuggestedToneChipRef;
}

export interface ExtractedCharacter {
  id: string;
  name: string;
  description: string;
  defaultTone: Tone;
  emoji?: string;
}

export interface ExtractedRelationship {
  source: string;
  target: string;
  label: string;
}

export interface ExtractedGlossaryTerm {
  term: string;
  variants: string[];
  characterId?: string;
  category: 'character_name' | 'place' | 'organization' | 'concept' | 'item' | 'title';
}

export interface ExtractedStyleNotes {
  narratorStyle: string;
  vocabularyNotes: string;
  registerRules: string;
}

export interface ExtractionProgress {
  status: 'idle' | 'chunking' | 'extracting' | 'merging' | 'done' | 'error';
  totalChunks: number;
  completedChunks: number;
  currentChunkPreview: string;
  error: string | null;
}

export interface TextChunk {
  index: number;
  text: string;
  startOffset: number;
  endOffset: number;
}

/** Cached extraction result for sample texts */
export interface CachedExtraction {
  sampleId: string;
  blocks: ExtractedBlock[];
  characters: ExtractedCharacter[];
  timestamp: number;
  promptVersion?: number;
  glossaryTerms?: ExtractedGlossaryTerm[];
  styleNotes?: ExtractedStyleNotes;
  relationships?: ExtractedRelationship[];
  tonePreview?: TonePreviewConfig;
}
