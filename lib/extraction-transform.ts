import { ExtractedBlock, ExtractedCharacter, ExtractedRelationship, Tone, TonePreviewConfig as ExtractedTonePreviewConfig } from './extraction-types';
import { Character, ContentBlock, Scene, NovelData, StoryArc, Relationship } from '../types';

const COLOR_POOL = ['#db2777', '#2563eb', '#475569', '#9333ea', '#f59e0b', '#059669', '#f97316', '#ec4899', '#0284c7', '#d97706', '#7c3aed', '#eab308', '#78716c', '#64748b', '#ef4444'];

// Matches common chapter headings:
// English: "CHAPTER I. ...", "CHAPTER 1: ...", "Chapter IV" etc.
// Korean: "제1장 ...", "제 2 화 ...", "제3편 ..." etc.
const CHAPTER_HEADING_RE = /^(CHAPTER\s+[IVXLCDM\d]+[\.\:\s].+|제\s*\d+\s*[장화편부][\s\.\:].*|Part\s+[IVXLCDM\d]+[\.\:\s].*)$/i;

export function buildCharacters(
  extracted: ExtractedCharacter[],
  blocks: ExtractedBlock[],
): Character[] {
  const freq = new Map<string, number>();
  for (const b of blocks) freq.set(b.speaker, (freq.get(b.speaker) || 0) + 1);

  const narratorBlocks = blocks.filter(b => b.speaker === 'narrator');
  const characters: Character[] = [{
    id: 'narrator',
    name: '서술자',
    color: '#94a3b8',
    traits: ['관찰', '내면'],
    summary: '등장인물의 속마음과 서술',
    presets: buildDiversePresets('narrator', narratorBlocks),
  }];

  const sorted = [...extracted]
    .filter(c => c.id !== 'narrator')
    .sort((a, b) => (freq.get(b.id) || 0) - (freq.get(a.id) || 0));

  sorted.forEach((char, i) => {
    const charBlocks = blocks.filter(b => b.speaker === char.id);

    characters.push({
      id: char.id,
      name: char.name,
      color: COLOR_POOL[i % COLOR_POOL.length],
      emoji: char.emoji,
      traits: [char.description],
      summary: char.description,
      presets: charBlocks.length > 0
        ? buildDiversePresets(char.id, charBlocks)
        : [{ id: `${char.id}_default`, name: '기본', tone: char.defaultTone, createdAt: Date.now() }],
    });
  });

  return characters;
}

export function buildNovelData(
  allBlocks: ExtractedBlock[],
  characters: Character[],
  title: string,
  extractedRelationships?: ExtractedRelationship[],
  tonePreview?: ExtractedTonePreviewConfig,
): NovelData {
  // Group blocks into scenes by scene breaks (*** or ---)
  const scenes: Scene[] = [];
  let currentBlocks: ContentBlock[] = [];
  let sceneIdx = 0;
  let blockIdx = 0;

  for (const b of allBlocks) {
    // Check if this block is a scene break
    const trimmed = b.text.trim();
    if (/^(\*{3,}|-{3,}|={3,})$/.test(trimmed)) {
      if (currentBlocks.length > 0) {
        scenes.push(buildScene(sceneIdx, currentBlocks, characters));
        sceneIdx++;
        currentBlocks = [];
      }
      continue;
    }

    // Check for chapter heading → start a new scene
    if (b.type === 'narration' && CHAPTER_HEADING_RE.test(trimmed)) {
      if (currentBlocks.length > 0) {
        scenes.push(buildScene(sceneIdx, currentBlocks, characters));
        sceneIdx++;
        currentBlocks = [];
      }
      // Add chapter heading as a heading-type block (first block of new scene)
      currentBlocks.push({
        id: `block_${String(blockIdx).padStart(4, '0')}`,
        type: 'heading',
        text: b.text,
        speakerId: 'narrator',
        attributes: {
          tone: toneToString(b.tone),
          consistencyScore: 85,
          intensity: Math.round(b.tone.intensity * 100),
          sentiment: Math.round((b.tone.warmth + b.tone.politeness) * 50),
          originalText: b.text,
          tags: [],
          analysis: { tone: 'neutral', relation: '', intent: '' },
          subtext: '',
          displayScale: 1.0,
          extractedTone: { ...b.tone },
          extractedPerspective: b.perspective,
          suggestedToneChip: b.suggestedToneChip,
        },
      });
      blockIdx++;
      continue;
    }

    const blockType = b.type === 'thought' ? 'narration' : b.type;

    currentBlocks.push({
      id: `block_${String(blockIdx).padStart(4, '0')}`,
      type: blockType as 'dialogue' | 'narration' | 'heading',
      text: b.text,
      speakerId: b.speaker === 'narrator' ? 'narrator' : b.speaker,
      attributes: {
        tone: toneToString(b.tone),
        consistencyScore: 85,
        intensity: Math.round(b.tone.intensity * 100),
        sentiment: Math.round((b.tone.warmth + b.tone.politeness) * 50),
        originalText: b.text,
        tags: [],
        analysis: {
          tone: toneToString(b.tone),
          relation: '',
          intent: b.toneReasoning,
        },
        subtext: b.type === 'thought' ? b.text : '',
        displayScale: 1.0,
        // Store the raw 8+1 axis tone values for the pipeline
        extractedTone: { ...b.tone },
        extractedPerspective: b.perspective,
        suggestedToneChip: b.suggestedToneChip,
      },
    });
    blockIdx++;
  }

  if (currentBlocks.length > 0) {
    scenes.push(buildScene(sceneIdx, currentBlocks, characters));
  }

  // If no scene breaks were found, treat it all as one scene
  if (scenes.length === 0 && allBlocks.length > 0) {
    scenes.push(buildScene(0, currentBlocks, characters));
  }

  return {
    title,
    scenes,
    characters,
    arcs: buildAutoArcs(scenes),
    relationships: buildRelationships(extractedRelationships ?? [], characters),
    tonePreview: tonePreview ? {
      anchorText: tonePreview.anchorText,
      speakerId: tonePreview.speaker === 'narrator' ? 'narrator' : tonePreview.speaker,
      speakerName: tonePreview.speakerName,
      sourceTone: { ...tonePreview.sourceTone },
      contextBefore: tonePreview.contextBefore ? [...tonePreview.contextBefore] : [],
      contextAfter: tonePreview.contextAfter ? [...tonePreview.contextAfter] : [],
      exemplars: { ...tonePreview.exemplars },
    } : undefined,
  };
}

function buildScene(index: number, blocks: ContentBlock[], characters: Character[]): Scene {
  const involved = new Set<string>();
  for (const b of blocks) {
    if (b.speakerId && b.speakerId !== 'narrator') {
      involved.add(b.speakerId);
    }
  }

  // Use chapter heading text as scene title if the first block is a heading
  const firstBlock = blocks[0];
  const title = (firstBlock && firstBlock.type === 'heading')
    ? firstBlock.text.trim()
    : `Scene ${index + 1}`;

  return {
    id: `scene_${index}`,
    title,
    summary: blocks.slice(0, 3).map(b => b.text.slice(0, 50)).join(' '),
    blocks,
    charactersInvolved: Array.from(involved),
  };
}

function buildAutoArcs(scenes: Scene[]): StoryArc[] {
  if (scenes.length === 0) return [];
  return [{
    id: 'arc-auto-1',
    title: 'Full text',
    summary: 'Automatically extracted full text',
    emotionalArc: 'Extracted',
    startSceneIndex: 0,
    endSceneIndex: scenes.length - 1,
  }];
}

function toneToString(tone: Tone): string {
  if (tone.directness > 0.8 && tone.intensity > 0.7) return 'aggressive';
  if (tone.humor > 0.5) return 'humorous';
  if (tone.formality > 0.7) return 'formal';
  if (tone.warmth > 0.7 && tone.politeness > 0.7) return 'gentle';
  if (tone.formality < 0.3) return 'casual';
  if (tone.complexity > 0.7) return 'elaborate';
  return 'neutral';
}

function buildRelationships(
  extracted: ExtractedRelationship[],
  characters: Character[],
): Relationship[] {
  const charMap = new Map(characters.map(c => [c.id, c]));
  const seen = new Set<string>();

  return extracted
    .filter(r => {
      const key = [r.source, r.target].sort().join('::');
      if (seen.has(key)) return false;
      seen.add(key);
      return charMap.has(r.source) || charMap.has(r.target);
    })
    .map(r => {
      const srcChar = charMap.get(r.source);
      return {
        source: r.source,
        target: r.target,
        label: r.label,
        strength: 50,
        color: srcChar?.color ?? '#94a3b8',
      };
    });
}

// ── Diverse tone preset generation ──

const TONE_AXES = ['directness', 'warmth', 'humor', 'politeness', 'formality', 'certainty', 'complexity', 'intensity'] as const;

const AXIS_LABELS: Record<string, [string, string]> = {
  directness: ['완곡한', '직설적'],
  warmth:     ['차가운', '따뜻한'],
  humor:      ['진지한', '유머러스'],
  politeness: ['거침없는', '공손한'],
  formality:  ['구어체', '격식체'],
  certainty:  ['망설이는', '확신에 찬'],
  complexity: ['단순한', '복합적'],
  intensity:  ['잔잔한', '격한'],
};

function toneDistance(a: Tone, b: Tone): number {
  let sum = 0;
  for (const axis of TONE_AXES) sum += (a[axis] - b[axis]) ** 2;
  return Math.sqrt(sum);
}

function labelTone(tone: Tone, baseline: Tone): string {
  let bestAxis = '';
  let bestDelta = 0;
  for (const axis of TONE_AXES) {
    const delta = tone[axis] - baseline[axis];
    if (Math.abs(delta) > Math.abs(bestDelta)) {
      bestDelta = delta;
      bestAxis = axis;
    }
  }
  if (!bestAxis || Math.abs(bestDelta) < 0.05) return '기본';
  const [lowLabel, highLabel] = AXIS_LABELS[bestAxis];
  return bestDelta > 0 ? highLabel : lowLabel;
}

/** Pick 1–3 diverse presets from a character's blocks using greedy farthest-point selection. */
function buildDiversePresets(charId: string, blocks: ExtractedBlock[]): Character['presets'] {
  if (blocks.length === 0) {
    return [{ id: `${charId}_default`, name: '기본', tone: averageTone([]), createdAt: Date.now() }];
  }

  const avg = averageTone(blocks);
  const now = Date.now();
  const MIN_DISTANCE = 0.15; // minimum distance to be considered a distinct tone

  // Always include baseline
  const presets: NonNullable<Character['presets']> = [
    { id: `${charId}_default`, name: '기본', tone: avg, createdAt: now },
  ];

  if (blocks.length < 5) return presets;

  // Find the block tone furthest from the average
  const tones = blocks.map(b => b.tone);
  let best1: Tone | null = null;
  let best1Dist = 0;
  for (const t of tones) {
    const d = toneDistance(t, avg);
    if (d > best1Dist) { best1Dist = d; best1 = t; }
  }

  if (best1 && best1Dist >= MIN_DISTANCE) {
    const label1 = labelTone(best1, avg);
    presets.push({ id: `${charId}_var1`, name: label1, tone: best1, createdAt: now });

    // Find a third tone furthest from both average and first pick
    let best2: Tone | null = null;
    let best2Dist = 0;
    for (const t of tones) {
      const dAvg = toneDistance(t, avg);
      const d1 = toneDistance(t, best1);
      const minD = Math.min(dAvg, d1);
      if (minD > best2Dist) { best2Dist = minD; best2 = t; }
    }

    if (best2 && best2Dist >= MIN_DISTANCE) {
      let label2 = labelTone(best2, avg);
      if (label2 === label1) label2 = label2 + ' 2';
      presets.push({ id: `${charId}_var2`, name: label2, tone: best2, createdAt: now });
    }
  }

  return presets;
}

function averageTone(blocks: ExtractedBlock[]): Tone {
  if (blocks.length === 0) return { directness: 0.5, warmth: 0.5, humor: 0.2, politeness: 0.5, formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.5 };
  const sum = { directness: 0, warmth: 0, humor: 0, politeness: 0, formality: 0, certainty: 0, complexity: 0, intensity: 0 };
  for (const b of blocks) {
    sum.directness += b.tone.directness;
    sum.warmth += b.tone.warmth;
    sum.humor += b.tone.humor;
    sum.politeness += b.tone.politeness;
    sum.formality += b.tone.formality;
    sum.certainty += b.tone.certainty;
    sum.complexity += b.tone.complexity;
    sum.intensity += b.tone.intensity;
  }
  const n = blocks.length;
  return {
    directness: sum.directness / n,
    warmth: sum.warmth / n,
    humor: sum.humor / n,
    politeness: sum.politeness / n,
    formality: sum.formality / n,
    certainty: sum.certainty / n,
    complexity: sum.complexity / n,
    intensity: sum.intensity / n,
  };
}
