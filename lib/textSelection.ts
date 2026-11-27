/**
 * Text selection capture utility.
 *
 * Converts the browser's native Selection/Range API into our TextRange model,
 * mapping character offsets within [data-block-id] elements.
 */

import type { TextRange, TextSelection } from '../types/textRange';

/**
 * Capture the current browser text selection within a container element.
 * Returns null if there's no selection or it's collapsed (just a cursor).
 */
export function captureTextSelection(
  container: HTMLElement,
): TextSelection | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  const ranges: TextRange[] = [];
  let fullText = '';

  // Walk all block elements that intersect the selection range
  const blockEls = container.querySelectorAll('[data-block-id]') as NodeListOf<HTMLElement>;

  for (const blockEl of blockEls) {
    const blockId = blockEl.dataset.blockId;
    if (!blockId) continue;

    // Find the text content element within this block
    const textEl = findTextContentElement(blockEl);
    if (!textEl) continue;

    // Check if this block intersects the selection
    if (!range.intersectsNode(textEl)) continue;

    // Compute character offsets within this block's text
    const offsets = computeOffsetsInElement(range, textEl);
    if (offsets && offsets.start < offsets.end) {
      ranges.push({
        blockId,
        startOffset: offsets.start,
        endOffset: offsets.end,
      });
      const blockText = textEl.textContent || '';
      fullText += blockText.slice(offsets.start, offsets.end);
    }
  }

  if (ranges.length === 0) return null;
  return { ranges, text: fullText };
}

/**
 * Find the element containing the editable text within a block.
 * Looks for [data-text-content] marker, falls back to contentEditable.
 */
function findTextContentElement(blockEl: HTMLElement): HTMLElement | null {
  // Check if the block element itself has data-text-content (unified inline spans)
  if (blockEl.hasAttribute('data-text-content')) return blockEl;

  const marker = blockEl.querySelector('[data-text-content]') as HTMLElement | null;
  if (marker) return marker;

  if (blockEl.contentEditable === 'true' || blockEl.getAttribute('contenteditable') === 'true') {
    return blockEl;
  }

  const editable = blockEl.querySelector('[contenteditable="true"]') as HTMLElement | null;
  return editable;
}

/**
 * Compute character offsets of a Range within a container element
 * by walking text nodes with a TreeWalker.
 */
function computeOffsetsInElement(
  range: Range,
  container: HTMLElement,
): { start: number; end: number } | null {
  const walker = document.createTreeWalker(
    container,
    NodeFilter.SHOW_TEXT,
  );

  let charCount = 0;
  let startOffset = -1;
  let endOffset = -1;

  let node: Node | null = walker.nextNode();
  while (node) {
    const textNode = node as Text;
    const nodeLength = textNode.length;

    // Check if range start is in this text node
    if (range.startContainer === textNode) {
      startOffset = charCount + range.startOffset;
    } else if (range.startContainer === container && range.startOffset === 0) {
      // Range starts at the container itself
      if (startOffset < 0) startOffset = 0;
    }

    // Check if range end is in this text node
    if (range.endContainer === textNode) {
      endOffset = charCount + range.endOffset;
    }

    charCount += nodeLength;
    node = walker.nextNode();
  }

  // Handle case where selection starts before this element
  if (startOffset < 0) {
    const containerRange = document.createRange();
    containerRange.selectNodeContents(container);
    if (range.compareBoundaryPoints(Range.START_TO_START, containerRange) <= 0) {
      startOffset = 0;
    }
  }

  // Handle case where selection ends after this element
  if (endOffset < 0) {
    const containerRange = document.createRange();
    containerRange.selectNodeContents(container);
    if (range.compareBoundaryPoints(Range.END_TO_END, containerRange) >= 0) {
      endOffset = charCount;
    }
  }

  if (startOffset < 0 || endOffset < 0 || startOffset >= endOffset) return null;
  return { start: startOffset, end: endOffset };
}

/**
 * Capture text selection from mouse coordinates (start/end points).
 * Uses caretRangeFromPoint to compute text positions without relying on
 * browser Selection API. Supports cross-block ranges.
 */
export function captureSelectionFromPoints(
  container: HTMLElement,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): TextSelection | null {
  // Get caret positions at start and end points
  const startRange = caretRangeFromPoint(startX, startY);
  const endRange = caretRangeFromPoint(endX, endY);
  if (!startRange || !endRange) return null;

  // Create a Range spanning start to end
  const fullRange = document.createRange();
  try {
    // Determine order (user may drag right-to-left or bottom-to-top)
    const cmp = startRange.compareBoundaryPoints(Range.START_TO_START, endRange);
    if (cmp <= 0) {
      fullRange.setStart(startRange.startContainer, startRange.startOffset);
      fullRange.setEnd(endRange.startContainer, endRange.startOffset);
    } else {
      fullRange.setStart(endRange.startContainer, endRange.startOffset);
      fullRange.setEnd(startRange.startContainer, startRange.startOffset);
    }
  } catch {
    return null;
  }

  if (fullRange.collapsed) return null;

  // Walk block elements and compute per-block ranges
  const blockEls = container.querySelectorAll('[data-block-id]') as NodeListOf<HTMLElement>;
  const ranges: TextRange[] = [];
  let fullText = '';

  for (const blockEl of blockEls) {
    const blockId = blockEl.dataset.blockId;
    if (!blockId) continue;

    // In unified mode, the block span itself has data-text-content
    const textEl = blockEl.hasAttribute('data-text-content') ? blockEl : findTextContentElement(blockEl);
    if (!textEl) continue;

    if (!fullRange.intersectsNode(textEl)) continue;

    const offsets = computeOffsetsInElement(fullRange, textEl);
    if (offsets && offsets.start < offsets.end) {
      ranges.push({
        blockId,
        startOffset: offsets.start,
        endOffset: offsets.end,
      });
      const blockText = getEditableTextContent(textEl);
      fullText += blockText.slice(offsets.start, offsets.end);
    }
  }

  if (ranges.length === 0) return null;
  return { ranges, text: fullText };
}

/** Get text content excluding contentEditable=false markers */
function getEditableTextContent(el: HTMLElement): string {
  let text = '';
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (parent && parent.contentEditable === 'false') {
      node = walker.nextNode();
      continue;
    }
    text += node.textContent;
    node = walker.nextNode();
  }
  return text;
}

/** Cross-browser caretRangeFromPoint */
function caretRangeFromPoint(x: number, y: number): Range | null {
  if (typeof document.caretRangeFromPoint === 'function') {
    return document.caretRangeFromPoint(x, y);
  }
  // Firefox fallback
  if (typeof (document as any).caretPositionFromPoint === 'function') {
    const pos = (document as any).caretPositionFromPoint(x, y);
    if (!pos) return null;
    const range = document.createRange();
    range.setStart(pos.offsetNode, pos.offset);
    range.setEnd(pos.offsetNode, pos.offset);
    return range;
  }
  return null;
}
