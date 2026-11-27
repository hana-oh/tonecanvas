/**
 * Needleman-Wunsch word alignment.
 *
 * Aligns two tokenised sentences and returns an array of AlignedPairs
 * that describe keep / replace / insert / delete operations.
 */

export interface AlignedPair {
  type: 'keep' | 'replace' | 'insert' | 'delete';
  wordA: string | null;  // from source (null for inserts)
  wordB: string | null;  // from target (null for deletes)
  indexA: number;         // source word index (-1 for inserts)
  indexB: number;         // target word index (-1 for deletes)
}

const MATCH_SCORE = 2;
const MISMATCH_PENALTY = -1;
const GAP_PENALTY = -2;

function similarity(a: string, b: string): number {
  if (a === b) return MATCH_SCORE;
  if (a.toLowerCase() === b.toLowerCase()) return MATCH_SCORE - 0.5;
  // Partial prefix match bonus
  const minLen = Math.min(a.length, b.length);
  let common = 0;
  for (let i = 0; i < minLen; i++) {
    if (a[i].toLowerCase() === b[i].toLowerCase()) common++;
    else break;
  }
  if (common >= 3) return MATCH_SCORE * 0.3;
  return MISMATCH_PENALTY;
}

/**
 * Align two word arrays using Needleman-Wunsch.
 */
export function alignWords(wordsA: string[], wordsB: string[]): AlignedPair[] {
  const m = wordsA.length;
  const n = wordsB.length;

  // Score matrix
  const score: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) score[i][0] = score[i - 1][0] + GAP_PENALTY;
  for (let j = 1; j <= n; j++) score[0][j] = score[0][j - 1] + GAP_PENALTY;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const match = score[i - 1][j - 1] + similarity(wordsA[i - 1], wordsB[j - 1]);
      const del = score[i - 1][j] + GAP_PENALTY;
      const ins = score[i][j - 1] + GAP_PENALTY;
      score[i][j] = Math.max(match, del, ins);
    }
  }

  // Traceback
  const result: AlignedPair[] = [];
  let i = m, j = n;

  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && score[i][j] === score[i - 1][j - 1] + similarity(wordsA[i - 1], wordsB[j - 1])) {
      const isKeep = wordsA[i - 1].toLowerCase() === wordsB[j - 1].toLowerCase();
      result.push({
        type: isKeep ? 'keep' : 'replace',
        wordA: wordsA[i - 1],
        wordB: wordsB[j - 1],
        indexA: i - 1,
        indexB: j - 1,
      });
      i--; j--;
    } else if (i > 0 && score[i][j] === score[i - 1][j] + GAP_PENALTY) {
      result.push({
        type: 'delete',
        wordA: wordsA[i - 1],
        wordB: null,
        indexA: i - 1,
        indexB: -1,
      });
      i--;
    } else {
      result.push({
        type: 'insert',
        wordA: null,
        wordB: wordsB[j - 1],
        indexA: -1,
        indexB: j - 1,
      });
      j--;
    }
  }

  return result.reverse();
}

/**
 * Tokenise text into words (preserving punctuation attached to words).
 */
export function tokenize(text: string): string[] {
  return text.split(/\s+/).filter(w => w.length > 0);
}
