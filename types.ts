
export type ZoomLevel = 1 | 2 | 3 | 4;

export type ActiveTool = 'cursor' | 'brush' | 'resize' | 'smudge' | 'wand' | 'eyedropper';

export interface LayerConfig {
    text: boolean;
    subtext: boolean;
    heatmap: boolean;
}

export interface CharacterTonePreset {
  id: string;
  name: string;
  tone: {
    directness: number; warmth: number; humor: number; politeness: number;
    formality: number; certainty: number; complexity: number; intensity: number;
  };
  createdAt: number;
}

export interface Character {
  id: string;
  name: string;
  color: string;
  emoji?: string;
  traits: string[];
  summary: string;
  speechPatterns?: string[];
  presets?: CharacterTonePreset[];
}

export interface Relationship {
  source: string;
  target: string;
  label: string; // e.g., "Rivals"
  strength: number; 
  tension?: number; // 0-100
  dynamics?: string; // Description of current dynamic
  color: string;
}

export interface DialogueAnalysis {
  tone: string;
  relation: string;
  intent: string;
  primaryColor?: string; 
  secondaryColor?: string;
}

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

export interface TonePreviewTone {
  directness: number;
  warmth: number;
  humor: number;
  politeness: number;
  formality: number;
  certainty: number;
  complexity: number;
  intensity: number;
}

export interface TonePreviewConfig {
  anchorText: string;
  speakerId: string | null;
  speakerName?: string;
  sourceTone: TonePreviewTone;
  contextBefore?: string[];
  contextAfter?: string[];
  exemplars: Record<TonePreviewAxisId, [string, string, string, string, string]>;
}

export interface ContentBlockAttributes {
    tone?: string;
    consistencyScore?: number;
    intensity?: number;
    sentiment?: number;
    primaryColor?: string;
    secondaryColor?: string;
    originalText?: string;
    tags?: string[];
    analysis?: DialogueAnalysis;
    subtext?: string; // Added for L4 Zoom Level (Inner thoughts)
    displayScale?: number; // Added for Elastic Text Box visual state (1.0 = normal)
    suggestedToneChip?: SuggestedToneChipRef;
    [key: string]: any;
}

export interface ContentBlock {
  id: string;
  type: 'dialogue' | 'narration' | 'heading';
  text: string;
  speakerId: string | null;
  attributes: ContentBlockAttributes;
}

// Backward compatibility alias for parts of the app that expect "Dialogue"
export type Dialogue = ContentBlock; 

export interface CharacterBeat {
    id: string;
    range: { startId: string; endId: string }; 
    dialogueIds: string[];
    timestamp: number; 
    mood: string; 
    innerThought: string; 
    traitsInEffect: string[]; 
}

export interface StoryArc {
    id: string;
    title: string;
    summary: string;
    startSceneIndex: number;
    endSceneIndex: number;
    emotionalArc: string; // e.g., "Rising Tension", "Resolution"
}

export interface Scene {
  id: string;
  title: string;
  summary: string;
  blocks: ContentBlock[]; 
  charactersInvolved: string[]; 
  arcId?: string;
}

export interface NovelData {
  title: string;
  arcs: StoryArc[];
  scenes: Scene[];
  characters: Character[];
  relationships?: Relationship[];
  tonePreview?: TonePreviewConfig;
}

export type AnalysisPhase = 'idle' | 'analyzing' | 'remembering' | 'drafting' | 'diff';

export interface SteeringConfig {
  politeness: number; 
  directness: number; 
  calmness: number; 
  customPrompt: string;
}

export interface GlossaryTerm {
    id: string;
    term: string;
    definition: string;
    scope: 'global' | 'scene';
    sceneIndex?: number;
    category: 'name' | 'item' | 'lore' | 'slang';
}

export interface TonePreset {
    id: string;
    name: string;
    colors: [string, string];
    description: string;
    exampleLine: string;
}

// --- Sankey Ribbon Layout Types ---

export interface RibbonPoint {
    y: number;
    width: number;
    color: string;
    blockId: string | null;
    consistencyScore: number;
}

export interface RibbonLane {
    characterId: string;
    x: number;       // 레인 중심 X좌표 (픽셀)
    points: RibbonPoint[];
}

export interface InteractionArc {
    fromCharId: string;
    toCharId: string;
    fromX: number;
    toX: number;
    y: number;
    nextY: number;
    strength: number; // 0-1
}

export type RibbonZoomLevel = 1 | 2 | 3; // 1=Bird's Eye, 2=Scene, 3=Close-Up
