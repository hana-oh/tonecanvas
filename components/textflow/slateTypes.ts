import { BaseEditor, Descendant, Element as SlateElement } from 'slate';
import { ReactEditor } from 'slate-react';
import { HistoryEditor } from 'slate-history';
import { ContentBlock, ContentBlockAttributes } from '../../types';

// ── Custom Element Types ──

export interface DialogueElement {
  type: 'dialogue';
  blockId: string;
  speakerId: string | null;
  attributes: ContentBlockAttributes;
  children: CustomText[];
}

export interface NarrationElement {
  type: 'narration';
  blockId: string;
  children: CustomText[];
}

export interface HeadingElement {
  type: 'heading';
  blockId: string;
  children: CustomText[];
}

export type CustomElement = DialogueElement | NarrationElement | HeadingElement;

// ── Custom Leaf Type ──

export interface CustomText {
  text: string;
  diffAdded?: boolean;
  diffRemoved?: boolean;
  brushTarget?: boolean;
}

// ── Slate Module Augmentation ──

declare module 'slate' {
  interface CustomTypes {
    Editor: BaseEditor & ReactEditor & HistoryEditor;
    Element: CustomElement;
    Text: CustomText;
  }
}

// ── Conversion: ContentBlock[] → Slate Descendant[] ──

export function blocksToSlateNodes(blocks: ContentBlock[]): Descendant[] {
  if (blocks.length === 0) {
    return [{ type: 'narration', blockId: 'empty', children: [{ text: '' }] }];
  }

  return blocks.map((block): CustomElement => {
    switch (block.type) {
      case 'dialogue':
        return {
          type: 'dialogue',
          blockId: block.id,
          speakerId: block.speakerId,
          attributes: { ...block.attributes },
          children: [{ text: block.text }],
        };
      case 'heading':
        return {
          type: 'heading',
          blockId: block.id,
          children: [{ text: block.text }],
        };
      case 'narration':
      default:
        return {
          type: 'narration',
          blockId: block.id,
          children: [{ text: block.text }],
        };
    }
  });
}

// ── Conversion: Slate node → block update ──

export function slateNodeToBlockUpdate(node: CustomElement): { id: string; text: string } {
  const text = node.children.map(c => c.text).join('');
  return { id: node.blockId, text };
}

// ── Extract plain text from a Slate element ──

export function getElementText(element: CustomElement): string {
  return element.children.map(c => c.text).join('');
}

// ── Type guard helpers ──

export function isDialogueElement(element: SlateElement): element is DialogueElement {
  return element.type === 'dialogue';
}

export function isNarrationElement(element: SlateElement): element is NarrationElement {
  return element.type === 'narration';
}

export function isHeadingElement(element: SlateElement): element is HeadingElement {
  return element.type === 'heading';
}
