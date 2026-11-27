/**
 * Layout Engine — column-based character swimlanes + Y-timeline.
 *
 * Each visible character gets their own column (swimlane).
 * Blocks are placed in the column of their speaker at a shared Y timeline.
 * Toggling a character layer off removes their column and repacks.
 */

import type { ContentBlock } from '../../../types';
import type { ToneValues } from './toneToColor';
import type { WCharacter } from './watercolorStore';
import { toneToColor, extractTone } from './toneToColor';

// ── Layout result block ──

export interface LayoutBlock {
  id: string;
  index: number;
  type: string;
  speakerId: string;
  text: string;
  tone: ToneValues;
  originalTone: ToneValues | null;
  charName: string;
  charColor: string;
  color: string;       // hsla(...)

  layout: {
    y: number;
    height: number;
    width: number;     // px
    x: number;         // px
  };
}

// ── Column info (for header rendering) ──

export interface ColumnInfo {
  charId: string;
  charName: string;
  charColor: string;
  x: number;
  width: number;
}

// ── Config ──

const BLOCK_PADDING_Y = 6;
const COLUMN_GAP = 3;
const SIDE_PADDING = 4;
const LINE_HEIGHT = 22;
const BLOCK_PADDING_INNER = 10;
const SPEAKER_LABEL_HEIGHT = 0; // speaker label handled via column headers now
const PENDING_CHANGE_EXTRA_HEIGHT = 0; // No extra height needed

/**
 * Measure text height given max width.
 * Uses an approximation: ~7px per character for 13px font.
 * Accounts for explicit newlines in the text.
 */
function measureTextHeight(text: string, maxWidth: number): number {
  const charWidth = 7;
  const charsPerLine = Math.max(1, Math.floor(maxWidth / charWidth));
  // Count lines from explicit newlines and word wrapping
  const paragraphs = text.split('\n');
  let totalLines = 0;
  for (const p of paragraphs) {
    totalLines += Math.max(1, Math.ceil(p.length / charsPerLine));
  }
  return totalLines * LINE_HEIGHT;
}

/**
 * Compute column positions for visible characters.
 */
export function computeColumns(
  characters: WCharacter[],
  canvasWidth: number,
): ColumnInfo[] {
  const visibleChars = characters.filter(c => c.visible);
  if (visibleChars.length === 0) return [];

  const charCount = visibleChars.length;
  const totalPadding = SIDE_PADDING * 2 + COLUMN_GAP * (charCount - 1);
  const columnWidth = Math.max(40, (canvasWidth - totalPadding) / charCount);

  return visibleChars.map((c, i) => ({
    charId: c.id,
    charName: c.name,
    charColor: c.color,
    x: SIDE_PADDING + i * (columnWidth + COLUMN_GAP),
    width: columnWidth,
  }));
}

/**
 * Compute visible layout — column-based swimlane with shared Y timeline.
 * @param pendingBlockIds - Set of block IDs with pending changes (for extra height)
 */
export function computeLayout(
  blocks: ContentBlock[],
  characters: WCharacter[],
  blockTones: Record<string, ToneValues>,
  canvasWidth: number,
  pendingBlockIds?: Set<string>,
): { visibleBlocks: LayoutBlock[]; totalHeight: number; columns: ColumnInfo[] } {
  const columns = computeColumns(characters, canvasWidth);
  if (columns.length === 0) {
    return { visibleBlocks: [], totalHeight: 40, columns: [] };
  }

  const charColumnMap = new Map<string, ColumnInfo>();
  for (const col of columns) charColumnMap.set(col.charId, col);

  const charMap = new Map<string, WCharacter>();
  for (const c of characters) charMap.set(c.id, c);

  // Filter to visible characters
  const filtered = blocks.filter(b => {
    const speaker = b.speakerId || 'narrator';
    return charColumnMap.has(speaker);
  });

  let currentY = BLOCK_PADDING_Y;
  const result: LayoutBlock[] = [];

  for (let i = 0; i < filtered.length; i++) {
    const b = filtered[i];
    const speaker = b.speakerId || 'narrator';
    const col = charColumnMap.get(speaker)!;
    const char = charMap.get(speaker);
    const tone = blockTones[b.id] || extractTone(b);
    const color = toneToColor(speaker, char?.color || '#888', tone);

    const textMaxWidth = col.width - BLOCK_PADDING_INNER * 2;
    const textHeight = measureTextHeight(b.text, textMaxWidth);
    // Add extra height for blocks with pending changes (diff review popups)
    const hasPending = pendingBlockIds?.has(b.id) ?? false;
    const blockHeight = textHeight + BLOCK_PADDING_INNER * 2 + (hasPending ? PENDING_CHANGE_EXTRA_HEIGHT : 0);

    result.push({
      id: b.id,
      index: i,
      type: b.type,
      speakerId: speaker,
      text: b.text,
      tone,
      originalTone: null,
      charName: char?.name || speaker,
      charColor: char?.color || '#888',
      color,
      layout: {
        y: currentY,
        height: blockHeight,
        width: col.width,
        x: col.x,
      },
    });

    // Extra spacing around dialogue blocks for readability
    const isDialogue = b.type === 'dialogue';
    currentY += blockHeight + BLOCK_PADDING_Y + (isDialogue ? 6 : 0);
  }

  return { visibleBlocks: result, totalHeight: currentY + 40, columns };
}

/**
 * Compute ALL blocks layout (for minimap — ignores layer visibility).
 * Uses columns for all characters.
 */
export function computeAllLayout(
  blocks: ContentBlock[],
  characters: WCharacter[],
  blockTones: Record<string, ToneValues>,
  canvasWidth: number,
): LayoutBlock[] {
  // Use all characters for columns (not just visible)
  const allChars = characters.length > 0 ? characters : [];
  if (allChars.length === 0) return [];

  const charCount = allChars.length;
  const totalPadding = SIDE_PADDING * 2 + COLUMN_GAP * (charCount - 1);
  const columnWidth = Math.max(20, (canvasWidth - totalPadding) / charCount);

  const charColumnMap = new Map<string, { x: number; width: number }>();
  allChars.forEach((c, i) => {
    charColumnMap.set(c.id, {
      x: SIDE_PADDING + i * (columnWidth + COLUMN_GAP),
      width: columnWidth,
    });
  });

  let currentY = BLOCK_PADDING_Y;
  const result: LayoutBlock[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const speaker = b.speakerId || 'narrator';
    const col = charColumnMap.get(speaker) || { x: SIDE_PADDING, width: columnWidth };
    const char = allChars.find(c => c.id === speaker);
    const tone = blockTones[b.id] || extractTone(b);
    const color = toneToColor(speaker, char?.color || '#888', tone);

    const textMaxWidth = col.width - BLOCK_PADDING_INNER * 2;
    const textHeight = measureTextHeight(b.text, textMaxWidth);
    const blockHeight = textHeight + BLOCK_PADDING_INNER * 2;

    result.push({
      id: b.id,
      index: i,
      type: b.type,
      speakerId: speaker,
      text: b.text,
      tone,
      originalTone: null,
      charName: char?.name || speaker,
      charColor: char?.color || '#888',
      color,
      layout: {
        y: currentY,
        height: blockHeight,
        width: col.width,
        x: col.x,
      },
    });

    currentY += blockHeight + BLOCK_PADDING_Y;
  }

  return result;
}
