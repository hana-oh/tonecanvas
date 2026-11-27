import { CachedExtraction, ExtractedBlock, ExtractedCharacter, ExtractedGlossaryTerm, ExtractedStyleNotes, ExtractedRelationship } from './extraction-types';
import { PROMPT_VERSION } from './extraction-prompts';

// ── Static JSON imports (bundled extraction + consistency layer data) ──
import aliceEnData from '../samples/extractions/alice-en.json';

/** 정적 JSON 파일에 저장되는 통합 포맷 */
export interface StaticSampleData {
  extraction: CachedExtraction | null;
  consistencyLayers: any[] | null;  // ConsistencyLayer[] from consistencyLayerStore
}

const STATIC_DATA: Record<string, StaticSampleData> = {
  'alice-en': aliceEnData as unknown as StaticSampleData,
};

const CACHE_KEY_PREFIX = 'novel-extraction-cache-';
const CL_STORAGE_KEY_BASE = 'novelist-consistency-layers';

/**
 * 정적 JSON 파일에 유효한 데이터가 있는지 확인.
 * extraction과 consistencyLayers 모두 존재해야 true.
 */
export function hasStaticData(sampleId: string): boolean {
  const data = STATIC_DATA[sampleId];
  return !!(data?.extraction?.blocks?.length && data?.consistencyLayers?.length);
}

/** 정적 JSON에서 extraction 데이터 반환 */
export function getStaticExtraction(sampleId: string): CachedExtraction | null {
  const data = STATIC_DATA[sampleId];
  if (data?.extraction?.blocks?.length) return data.extraction;
  return null;
}

/** 정적 JSON에서 consistency layers 반환 */
export function getStaticConsistencyLayers(sampleId: string): any[] | null {
  const data = STATIC_DATA[sampleId];
  if (data?.consistencyLayers?.length) return data.consistencyLayers;
  return null;
}

/**
 * 샘플 텍스트의 추출 결과를 로드한다.
 * 1) 정적 JSON 파일에 데이터가 있으면 사용 (매번 동일한 초기 상태)
 * 2) 없으면 localStorage 캐시를 폴백으로 사용
 */
export function getCachedExtraction(sampleId: string): CachedExtraction | null {
  // 1. 정적 JSON에서 로드
  const staticExtraction = getStaticExtraction(sampleId);
  if (staticExtraction) {
    return staticExtraction;
  }

  // 2. 폴백: localStorage 캐시
  try {
    const key = CACHE_KEY_PREFIX + sampleId;
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const cached: CachedExtraction = JSON.parse(raw);
    if (!cached.blocks || !cached.characters) return null;
    if ((cached.promptVersion ?? 0) !== PROMPT_VERSION) return null;
    return cached;
  } catch {
    return null;
  }
}

export function setCachedExtraction(
  sampleId: string,
  blocks: ExtractedBlock[],
  characters: ExtractedCharacter[],
  glossaryTerms?: ExtractedGlossaryTerm[],
  styleNotes?: ExtractedStyleNotes,
  relationships?: ExtractedRelationship[],
): void {
  try {
    const key = CACHE_KEY_PREFIX + sampleId;
    const data: CachedExtraction = {
      sampleId,
      blocks,
      characters,
      timestamp: Date.now(),
      promptVersion: PROMPT_VERSION,
      glossaryTerms,
      styleNotes,
      relationships,
    };
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn('Failed to cache extraction result:', e);
  }
}

export function clearCachedExtraction(sampleId: string): void {
  try {
    localStorage.removeItem(CACHE_KEY_PREFIX + sampleId);
  } catch {}
}

/** 캐싱 대상 샘플 ID 목록 */
export const CACHEABLE_SAMPLE_IDS = ['alice-en'];

export function isCacheableSample(sampleId: string): boolean {
  return CACHEABLE_SAMPLE_IDS.includes(sampleId);
}

// ── Export Utility ──
// 브라우저 콘솔에서 window.__exportExtractions() 호출하여
// extraction cache + consistency layers를 JSON 파일로 다운로드

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  // 약간 지연 후 정리
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 100);
}

export async function exportAllCachedExtractions(): Promise<void> {
  const items: { sampleId: string; data: StaticSampleData }[] = [];

  for (const sampleId of CACHEABLE_SAMPLE_IDS) {
    // Extraction cache
    const extractionKey = CACHE_KEY_PREFIX + sampleId;
    const extractionRaw = localStorage.getItem(extractionKey);
    const extraction = extractionRaw ? JSON.parse(extractionRaw) : null;

    // Consistency layers
    const clKey = `${CL_STORAGE_KEY_BASE}-${sampleId}`;
    const clRaw = localStorage.getItem(clKey);
    const consistencyLayers = clRaw ? JSON.parse(clRaw) : null;

    if (!extraction && !consistencyLayers) {
      console.warn(`[export] No data for ${sampleId} — skipping`);
      continue;
    }

    items.push({ sampleId, data: { extraction, consistencyLayers } });
  }

  // 브라우저 다운로드 차단 방지를 위해 하나씩 딜레이
  for (let i = 0; i < items.length; i++) {
    const { sampleId, data } = items[i];
    downloadJson(`${sampleId}.json`, data);
    if (i < items.length - 1) {
      await new Promise(r => setTimeout(r, 500));
    }
  }

}

// Expose to browser console
if (typeof window !== 'undefined') {
  (window as any).__exportExtractions = exportAllCachedExtractions;
}
