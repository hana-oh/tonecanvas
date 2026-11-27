
import { NovelData, Scene, Character, ContentBlock, DialogueAnalysis } from '../types';
import { MOCK_CHARACTERS } from '../constants';

// Default character aliases (Alice in Wonderland fallback, matches MOCK_CHARACTERS)
const DEFAULT_CHARACTER_ALIASES: Record<string, string[]> = {
  'c1': ['앨리스', '앨리스는', '앨리스가', '소녀', '그녀는', '그녀가'],
  'c2': ['모자장수', '모자장수는', '모자장수가'],
  'c3': ['삼월 토끼', '토끼'],
  'c4': ['겨울잠쥐', '쥐'],
  'narrator': ['서술자', '생각했다', '느꼈다', '떠올렸다', '상상했다'],
};

// Improved speaker detection with Korean name patterns
const assignSpeaker = (characters: Character[], context: string, quote: string, previousSpeaker?: string, characterAliases?: Record<string, string[]>): string => {
  const contextLower = context.toLowerCase();
  const quoteLower = quote.toLowerCase();

  const aliasMap = characterAliases || DEFAULT_CHARACTER_ALIASES;

  // Check for direct name mentions in context (within last 100 chars)
  const recentContext = context.slice(-100);

  // Score each character based on evidence
  const scores: Record<string, number> = {};

  for (const char of characters) {
    scores[char.id] = 0;

    // Check full name
    if (recentContext.includes(char.name)) {
      scores[char.id] += 10;
    }

    // Check first name
    const firstName = char.name.split(' ')[0];
    if (firstName.length > 1 && recentContext.includes(firstName)) {
      scores[char.id] += 8;
    }

    // Check aliases
    const aliases = aliasMap[char.id] || [];
    for (const alias of aliases) {
      if (recentContext.includes(alias)) {
        scores[char.id] += 5;
      }
    }

    // Check speech patterns
    if (char.speechPatterns) {
      for (const pattern of char.speechPatterns) {
        if (pattern.includes('말더듬') || pattern.includes('말을 더듬')) {
          if (quoteLower.includes('저, 저') || quoteLower.includes('그, 그') ||
              quoteLower.includes('하, 하') || quoteLower.match(/[가-힣], [가-힣]/)) {
            scores[char.id] += 7;
          }
        }
        if (pattern.includes('명령조') || pattern.includes('단호')) {
          if (quote.endsWith('.') && quote.length < 30 && !quote.includes('…')) {
            scores[char.id] += 3;
          }
        }
        if (pattern.includes('고압적') || pattern.includes('경멸')) {
          if (quote.includes('!') || quote.includes('마라') || quote.includes('너')) {
            scores[char.id] += 4;
          }
        }
      }
    }
  }

  // Find character with highest score
  let bestId = previousSpeaker || (characters.length > 0 ? characters[0].id : 'unknown');
  let bestScore = scores[bestId] || 0;

  for (const char of characters) {
    if (scores[char.id] > bestScore) {
      bestScore = scores[char.id];
      bestId = char.id;
    }
  }

  // If no strong evidence, use previous speaker (conversation continuation)
  if (bestScore < 5 && previousSpeaker) {
    return previousSpeaker;
  }

  return bestId;
};

// Map tones to gradient colors
const getToneColors = (tone: string): { primary: string, secondary: string } => {
    const t = tone.toLowerCase();
    if (t.includes('intense') || t.includes('angry') || t.includes('aggressive')) {
        return { primary: '#ef4444', secondary: '#7f1d1d' }; 
    }
    if (t.includes('hesitant') || t.includes('fear') || t.includes('nervous')) {
        return { primary: '#94a3b8', secondary: '#475569' }; 
    }
    if (t.includes('inquisitive') || t.includes('curious')) {
        return { primary: '#0ea5e9', secondary: '#0369a1' }; 
    }
    if (t.includes('cold') || t.includes('cynical')) {
        return { primary: '#3b82f6', secondary: '#1e3a8a' }; 
    }
    if (t.includes('warm') || t.includes('kind')) {
        return { primary: '#f472b6', secondary: '#be185d' }; 
    }
    return { primary: '#cbd5e1', secondary: '#64748b' }; 
};

// Mock analysis generator
const generateMockAnalysis = (text: string, character?: Character): DialogueAnalysis => {
    let tone = 'Neutral';
    if (text.includes('!') || text.includes('!!')) tone = 'Intense';
    if (text.includes('…') || text.includes('...')) tone = 'Hesitant';
    if (text.includes('?')) tone = 'Inquisitive';
    
    const r = Math.random();
    if (r > 0.8) tone = 'Cold';
    else if (r > 0.9) tone = 'Warm';

    const colors = getToneColors(tone);

    return {
        tone: tone,
        relation: 'Neutral',
        intent: 'Dialogue',
        primaryColor: colors.primary,
        secondaryColor: colors.secondary
    };
};

// Mock subtext generator for L4 view
const generateMockSubtext = (text: string): string => {
    if (text.length > 50) return "Thinking about the consequences of saying this...";
    if (text.includes("?")) return "Hoping for a specific answer.";
    if (text.includes("!")) return "Trying to assert dominance.";
    return "Concealing true emotions.";
}

export const parseNovelText = (text: string, providedCharacters?: Character[], characterAliases?: Record<string, string[]>): NovelData => {
  const lines = text.split('\n');
  const scenes: Scene[] = [];
  const characters: Character[] = providedCharacters || MOCK_CHARACTERS;

  let currentScene: Scene | null = null;
  let sceneCount = 0;
  let blockCount = 0;
  let previousSpeaker: string | undefined = undefined; // Track conversation flow

  const createScene = (index: number, title: string) => ({
    id: `scene-${index}`,
    title: title,
    summary: 'Scene transition',
    blocks: [],
    charactersInvolved: [],
  });

  // Initial Scene
  currentScene = createScene(0, 'Prologue / Chapter 1');
  scenes.push(currentScene);

  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (!trimmed) {
       // Optional: Add empty narration block or skip
       // Skipping to keep blocks clean, visuals can handle gaps
       return; 
    }

    // Heading Detection
    if (trimmed.startsWith('***') || trimmed.startsWith('---') || trimmed.match(/^(Chapter|Scene|#) \d+/i)) {
       sceneCount++;
       let title = `Scene ${sceneCount + 1}`;
       if (!trimmed.startsWith('*') && !trimmed.startsWith('-')) {
          title = trimmed.replace(/[#*]/g, '').trim();
       }
       
       currentScene = createScene(sceneCount, title);
       scenes.push(currentScene);
       
       // Add the heading as a block too
       currentScene.blocks.push({
           id: `block-${sceneCount}-${blockCount++}`,
           type: 'heading',
           text: trimmed,
           speakerId: null,
           attributes: {}
       });
       return;
    }

    const quoteRegex = /([“”'\u2018\u2019])(.*?)([“”'\u2018\u2019])/;
    const match = line.match(quoteRegex);
    
    if (!match) {
        // Narration Block
        if (currentScene) {
            currentScene.blocks.push({
                id: `block-${sceneCount}-${blockCount++}`,
                type: 'narration',
                text: line,
                speakerId: null,
                attributes: {}
            });
        }
        return;
    }

    // Mixed Line (Narration + Dialogue) or Pure Dialogue
    // For simpler editor feeling, we split them into blocks
    // 1. Pre-text
    const preText = line.substring(0, match.index);
    if (preText.trim() && currentScene) {
        currentScene.blocks.push({
             id: `block-${sceneCount}-${blockCount++}`,
             type: 'narration',
             text: preText,
             speakerId: null,
             attributes: {}
        });
    }

    // 2. Dialogue
    const quoteContent = match[2];
    const prevLine = index > 0 ? lines[index-1] : '';
    const context = (preText.length < 5 ? prevLine : preText) + " " + preText;
    const speakerId = assignSpeaker(characters, context, quoteContent, previousSpeaker, characterAliases);
    const speaker = characters.find(c => c.id === speakerId);

    if (currentScene) {
        currentScene.blocks.push({
            id: `block-${sceneCount}-${blockCount++}`,
            type: 'dialogue',
            text: quoteContent,
            speakerId: speakerId,
            attributes: {
                originalText: quoteContent,
                sentimentScore: Math.random() * 2 - 1,
                intensity: Math.floor(Math.random() * 10),
                consistencyScore: Math.floor(Math.random() * 20) + 80,
                tags: [],
                analysis: generateMockAnalysis(quoteContent, speaker),
                subtext: generateMockSubtext(quoteContent)
            }
        });

        // Update previous speaker for conversation flow
        previousSpeaker = speakerId;

        if (!currentScene.charactersInvolved.includes(speakerId)) {
            currentScene.charactersInvolved.push(speakerId);
        }
    }

    // 3. Post-text
    const postText = line.substring((match.index || 0) + match[0].length);
    if (postText.trim() && currentScene) {
        currentScene.blocks.push({
            id: `block-${sceneCount}-${blockCount++}`,
            type: 'narration',
            text: postText,
            speakerId: null,
            attributes: {}
        });
    }
  });

  return {
    title: 'Uploaded Novel',
    scenes,
    characters,
    arcs: []
  };
};
