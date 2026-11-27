import { TextChunk, ExtractedChunk, ExtractedBlock, ExtractedCharacter, ExtractedRelationship, ExtractedGlossaryTerm, ExtractedStyleNotes, ExtractionProgress } from './extraction-types';
import { chunkText } from './text-chunker';
import { extractChunk } from './extraction-api';
import { buildCharacters, buildNovelData } from './extraction-transform';
import { getCachedExtraction, setCachedExtraction, isCacheableSample } from './extraction-cache';
import { NovelData } from '../types';

const CONCURRENCY = 2;

/** 샘플 ID → 제목 매핑 */
const sampleTitleMap: Record<string, string> = {
  'alice-en': 'Alice in Wonderland',
};

/**
 * 소설 텍스트를 LLM으로 분석하는 메인 파이프라인.
 *
 * sampleId가 주어지면 캐시를 먼저 확인하고,
 * 캐시가 있으면 LLM 호출 없이 즉시 결과를 반환한다.
 */
export async function extractNovel(
  text: string,
  language: string,
  onProgress: (p: ExtractionProgress) => void,
  sampleId?: string,
): Promise<NovelData> {
  // 캐시 확인 (샘플인 경우)
  if (sampleId && isCacheableSample(sampleId)) {
    const cached = getCachedExtraction(sampleId);
    if (cached) {
      onProgress({ status: 'merging', totalChunks: 1, completedChunks: 1, currentChunkPreview: '', error: null });
      const characters = buildCharacters(cached.characters, cached.blocks);
      const novelData = buildNovelData(cached.blocks, characters, sampleTitleMap[sampleId] ?? 'Untitled', cached.relationships, cached.tonePreview);
      // Restore glossary terms and style notes from cache
      if (cached.glossaryTerms) (novelData as any)._glossaryTerms = cached.glossaryTerms;
      if (cached.styleNotes) (novelData as any)._styleNotes = cached.styleNotes;
      onProgress({ status: 'done', totalChunks: 1, completedChunks: 1, currentChunkPreview: '', error: null });
      return novelData;
    }
  }

  // Step 1: 청킹
  onProgress({ status: 'chunking', totalChunks: 0, completedChunks: 0, currentChunkPreview: '', error: null });
  const chunks = chunkText(text);

  // Step 2: 첫 번째 청크 (캐릭터 감지)
  onProgress({
    status: 'extracting', totalChunks: chunks.length, completedChunks: 0,
    currentChunkPreview: chunks[0].text.slice(0, 40) + '...', error: null,
  });

  const first = await extractChunk(chunks[0], [], language, true);
  let allCharacters: ExtractedCharacter[] = [...first.characters];
  const allBlocks: ExtractedBlock[] = [...first.blocks];
  const allRelationships: ExtractedRelationship[] = [...(first.relationships ?? [])];
  const allGlossaryTerms: ExtractedGlossaryTerm[] = [...(first.glossaryTerms ?? [])];
  let styleNotes: ExtractedStyleNotes | undefined = first.styleNotes;

  onProgress({
    status: 'extracting', totalChunks: chunks.length, completedChunks: 1,
    currentChunkPreview: '', error: null,
  });

  // Step 3: 후속 청크 (2개씩 병렬)
  const remaining = chunks.slice(1);

  for (let i = 0; i < remaining.length; i += CONCURRENCY) {
    const batch = remaining.slice(i, i + CONCURRENCY);

    const results = await Promise.all(
      batch.map(chunk =>
        extractChunk(chunk, allCharacters, language, false)
          .catch(err => {
            console.error(`Chunk ${chunk.index} failed:`, err);
            return fallbackChunk(chunk);
          })
      )
    );

    for (const result of results) {
      for (const c of result.characters) {
        if (!allCharacters.find(x => x.id === c.id)) {
          allCharacters.push(c);
        }
      }
      allBlocks.push(...result.blocks);
      if (result.relationships) {
        allRelationships.push(...result.relationships);
      }
      if (result.glossaryTerms) {
        for (const gt of result.glossaryTerms) {
          if (!allGlossaryTerms.some(x => x.term === gt.term)) {
            allGlossaryTerms.push(gt);
          }
        }
      }
    }

    onProgress({
      status: 'extracting',
      totalChunks: chunks.length,
      completedChunks: Math.min(1 + i + batch.length, chunks.length),
      currentChunkPreview: batch[0]?.text.slice(0, 40) + '...',
      error: null,
    });
  }

  // Step 4: 캐시 저장 (샘플인 경우)
  if (sampleId && isCacheableSample(sampleId)) {
    setCachedExtraction(sampleId, allBlocks, allCharacters, allGlossaryTerms, styleNotes, allRelationships);
  }

  // Step 5: 변환
  onProgress({ status: 'merging', totalChunks: chunks.length, completedChunks: chunks.length, currentChunkPreview: '', error: null });

  const characters = buildCharacters(allCharacters, allBlocks);
  const title = (sampleId && sampleTitleMap[sampleId]) || 'Uploaded Novel';

  const novelData = buildNovelData(allBlocks, characters, title, allRelationships);
  // Attach glossary terms and style notes for consistency layer initialization
  (novelData as any)._glossaryTerms = allGlossaryTerms;
  (novelData as any)._styleNotes = styleNotes;

  onProgress({ status: 'done', totalChunks: chunks.length, completedChunks: chunks.length, currentChunkPreview: '', error: null });

  return novelData;
}

/** 추출 실패 시 원본 텍스트를 narration으로 대체 */
function fallbackChunk(chunk: TextChunk): ExtractedChunk {
  return {
    chunkIndex: chunk.index,
    blocks: [{
      type: 'narration',
      speaker: 'narrator',
      text: chunk.text,
      tone: { directness: 0.5, warmth: 0.5, humor: 0.2, politeness: 0.5, formality: 0.5, certainty: 0.5, complexity: 0.3, intensity: 0.5 },
      toneReasoning: 'extraction failed — fallback',
    }],
    characters: [],
    relationships: [],
  };
}
