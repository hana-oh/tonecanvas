import { TextChunk } from './extraction-types';

const TARGET_SIZE = 5000;
const MIN_SIZE = 3000;
const MAX_SIZE = 7000;

/**
 * 소설 텍스트를 10,000자 단위로 분할한다.
 *
 * 분할 규칙:
 * - 10,000자를 기준으로 가장 가까운 장면 전환 지점에서 자른다
 * - 장면 전환이 없으면 단락 경계, 그 다음 문장 경계
 * - 최소 6,000자 ~ 최대 14,000자 범위 내에서 분할
 */
export function chunkText(fullText: string): TextChunk[] {
  const chunks: TextChunk[] = [];
  let pos = 0;

  while (pos < fullText.length) {
    if (fullText.length - pos <= MAX_SIZE) {
      chunks.push({
        index: chunks.length,
        text: fullText.slice(pos).trim(),
        startOffset: pos,
        endOffset: fullText.length,
      });
      break;
    }

    const searchFrom = pos + MIN_SIZE;
    const searchTo = pos + MAX_SIZE;

    let breakPoint = -1;

    // 1순위: 장면 전환 (빈 줄 2개 이상, "* * *", "---" 등)
    breakPoint = findBreak(fullText, searchFrom, searchTo, /\n\s*\n\s*\n|\n\s*[*]{3,}\s*\n|\n\s*[-]{3,}\s*\n/);

    // 2순위: 단락 경계 (빈 줄 1개)
    if (breakPoint < 0) {
      breakPoint = findBreak(fullText, searchFrom, searchTo, /\n\s*\n/);
    }

    // 3순위: 문장 경계
    if (breakPoint < 0) {
      breakPoint = findBreak(fullText, searchFrom, searchTo, /[.!?。]\s/);
    }

    // 최악의 경우 TARGET_SIZE에서 자름
    if (breakPoint < 0) {
      breakPoint = pos + TARGET_SIZE;
    }

    chunks.push({
      index: chunks.length,
      text: fullText.slice(pos, breakPoint).trim(),
      startOffset: pos,
      endOffset: breakPoint,
    });

    pos = breakPoint;
  }

  return chunks;
}

function findBreak(text: string, from: number, to: number, pattern: RegExp): number {
  const segment = text.slice(from, to);
  const targetAbsolute = from + (TARGET_SIZE - MIN_SIZE);

  let bestPos = -1;
  let bestDist = Infinity;
  let match: RegExpExecArray | null;
  const re = new RegExp(pattern.source, 'g');

  while ((match = re.exec(segment)) !== null) {
    const absPos = from + match.index;
    const dist = Math.abs(absPos - targetAbsolute);
    if (dist < bestDist) {
      bestDist = dist;
      bestPos = absPos + match[0].length;
    }
  }

  return bestPos;
}
