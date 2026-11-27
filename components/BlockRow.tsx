/**
 * BlockRow — Memoized block row component for the editor.
 *
 * Prevents re-rendering all blocks when unrelated state
 * (brush position, minimap, etc.) changes.
 */

import React from 'react';
import { Check, X } from 'lucide-react';
import type { ContentBlock } from '../types';
import type { ToneValues } from './watercolor/lib/toneToColor';
import type { MorphWord } from '../lib/text-morph';
import type { PendingChange } from '../store/diffReviewStore';
import { BlockGutter } from './BlockGutter';
import { SegmentedText } from './SegmentedText';
import { InlineDiff } from './diff';

export interface BlockRowProps {
  block: ContentBlock;
  baseTone: ToneValues;
  charColor: string;
  charEmoji: string;
  isVisible: boolean;
  isNarration: boolean;
  isSpongeSelected: boolean;
  isRewritingBlock: boolean;
  isStencilHighlighted: boolean;
  stencilColor: string;
  morphWords: MorphWord[] | undefined;
  handleGutterClick: (blockId: string) => void;
  /** Pending change for this block (if any) */
  pendingChange?: PendingChange;
  /** Accept pending change */
  onAcceptChange?: (blockId: string) => void;
  /** Reject pending change */
  onRejectChange?: (blockId: string) => void;
  /** Whether this block is currently being edited (renders plain text to prevent DOM replacement) */
  isEditing?: boolean;
}

export const BlockRow = React.memo<BlockRowProps>(({
  block,
  baseTone,
  charColor,
  charEmoji,
  isVisible,
  isNarration,
  isSpongeSelected,
  isRewritingBlock,
  isStencilHighlighted,
  stencilColor,
  morphWords: blockMorphWords,
  handleGutterClick,
  pendingChange,
  onAcceptChange,
  onRejectChange,
  isEditing,
}) => {
  const speaker = block.speakerId || 'narrator';
  const hasPendingChange = !!pendingChange;

  if (block.type === 'heading') {
    return (
      <div
        data-block-id={block.id}
        className="editor-block"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          position: 'relative',
          padding: '24px 0 8px',
        }}
      >
        <BlockGutter blockId={block.id} onGutterClick={handleGutterClick} />
        <h2
          data-text-content
          className="text-stone-900"
          style={{
            fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
            fontSize: 22,
            fontWeight: 700,
            flex: 1,
            margin: 0,
            paddingLeft: 55,
          }}
        >
          {block.text}
        </h2>
      </div>
    );
  }

  return (
    <div
      data-block-id={block.id}
      className="editor-block"
      {...(isRewritingBlock ? { 'data-rewriting': '' } : {})}
      {...(hasPendingChange ? { 'data-pending-change': '' } : {})}
      style={{
        display: isVisible ? 'flex' : 'none',
        alignItems: 'center',
        position: 'relative',
        // Normal padding (same whether pending or not)
        padding: '6px 0',
        marginBottom: 4,
        filter: isSpongeSelected ? 'saturate(0.5)' : undefined,
        transition: 'outline 0.15s, background 0.15s, padding 0.2s, margin 0.2s',
      }}
    >
      <BlockGutter blockId={block.id} onGutterClick={handleGutterClick} />
      {/* Character emoji in circle - absolutely positioned outside text, only show for dialogue */}
      {!isNarration && (
        <span
          contentEditable={false}
          className="select-none"
          style={{
            position: 'absolute',
            left: 31,
            top: '50%',
            transform: 'translateY(-50%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 28,
            height: 28,
            borderRadius: '50%',
            background: `${charColor}18`,
            border: `1.5px solid ${charColor}40`,
            fontSize: 15,
            lineHeight: 1,
            textAlign: 'center',
            opacity: 1,
            userSelect: 'none',
            pointerEvents: 'none',
          }}
        >
          <span style={{ display: 'block', lineHeight: 1 }}>{charEmoji}</span>
        </span>
      )}
      <div
        data-text-content
        style={{
          flex: hasPendingChange ? 'none' : 1,
          maxWidth: hasPendingChange ? 'calc(100% - 200px)' : undefined, // Reserve space for accept/reject buttons
          paddingLeft: 58,
          color: isNarration ? '#5a5545' : '#2a2a2a',
          fontSize: isNarration ? 16 : 18,
          minHeight: 24,
          borderRadius: isStencilHighlighted || isSpongeSelected ? 4 : undefined,
          outline: isStencilHighlighted
            ? `2px solid ${stencilColor}30`
            : isSpongeSelected ? '1.5px dashed rgba(167,139,250,0.45)' : undefined,
          outlineOffset: isStencilHighlighted || isSpongeSelected ? -1 : undefined,
          background: isStencilHighlighted
            ? `${stencilColor}08`
            : isSpongeSelected ? 'rgba(167,139,250,0.06)' : undefined,
          padding: isStencilHighlighted || isSpongeSelected ? '2px 6px' : undefined,
          transition: 'outline 0.15s, background 0.15s',
        }}
      >
        {/*
          NOTE: The React.memo comparison function prevents re-render during editing,
          so the DOM content (SegmentedText or whatever was rendered before) is preserved.
          ContentEditable manages the text directly while isEditing=true.
        */}
        {hasPendingChange ? (
          <span className="diff-fade-in" style={{
            display: 'inline-block',
            maxWidth: '100%',
            width: '100%',
            wordWrap: 'break-word',
            overflowWrap: 'break-word',
            wordBreak: 'break-word',
          }}>
            <InlineDiff
              originalText={pendingChange.originalText}
              newText={pendingChange.newText}
              onAccept={() => onAcceptChange?.(block.id)}
              onReject={() => onRejectChange?.(block.id)}
              brushColor={pendingChange.brushColor}
            />
          </span>
        ) : isRewritingBlock && !blockMorphWords ? (
          <span contentEditable={false} className="range-rewriting" style={{
            display: 'inline',
            overflow: 'hidden',
          }}>
            {block.text}
          </span>
        ) : blockMorphWords && blockMorphWords.length > 0 ? (
          <span contentEditable={false} style={{ display: 'inline' }}>
            {blockMorphWords.map((mw, wi) => {
              const isDeleting = mw.isTransitioning && mw.translateY > 0;
              const isAppearing = mw.isTransitioning && mw.translateY < 0;
              const wordClass = isDeleting ? 'word-dissolving'
                : isAppearing ? 'word-appearing'
                : mw.isTransitioning ? 'word-morphing' : '';
              const needsBlock = mw.isTransitioning || mw.translateY !== 0 || (mw.scale && mw.scale !== 1);
              return (
                <span
                  key={wi}
                  className={wordClass}
                  style={{
                    display: needsBlock ? 'inline-block' : 'inline',
                    opacity: mw.opacity,
                    filter: mw.blur > 0 ? `blur(${mw.blur}px)` : 'none',
                    transform: [
                      mw.translateY !== 0 ? `translateY(${mw.translateY}px)` : '',
                      mw.scale && mw.scale !== 1 ? `scale(${mw.scale})` : '',
                    ].filter(Boolean).join(' ') || 'none',
                    color: mw.color || undefined,
                    background: mw.background || undefined,
                    borderRadius: mw.background ? '2px' : undefined,
                    transition: 'opacity 0.06s, filter 0.06s, color 0.1s',
                  }}
                >
                  {mw.text}{wi < blockMorphWords.length - 1 ? ' ' : ''}
                </span>
              );
            })}
          </span>
        ) : (
          <SegmentedText
            blockId={block.id}
            text={block.text}
            baseTone={baseTone}
            speakerId={speaker}
            charColor={charColor}
          />
        )}
      </div>

      {/* Accept/Reject buttons - positioned after text when pending */}
      {hasPendingChange && (
        <div
          contentEditable={false}
          onMouseDown={e => e.stopPropagation()}
          onPointerDown={e => e.stopPropagation()}
          style={{
            display: 'flex',
            flexDirection: 'row',
            gap: 6,
            marginLeft: 16,
            userSelect: 'none',
            pointerEvents: 'auto',
            alignItems: 'center',
          }}
        >
          <button
            type="button"
            onClick={e => { e.stopPropagation(); e.preventDefault(); onAcceptChange?.(block.id); }}
            onPointerDown={e => { e.stopPropagation(); e.preventDefault(); onAcceptChange?.(block.id); }}
            style={{
              padding: '5px 12px 5px 11px',
              borderRadius: '9px 12px 10px 13px',
              border: '1px solid rgba(110, 138, 104, 0.25)',
              background: [
                'radial-gradient(circle at 18% 28%, rgba(147, 173, 144, 0.28) 0%, rgba(147, 173, 144, 0.14) 34%, rgba(255,255,255,0) 64%)',
                'linear-gradient(180deg, rgba(242,248,240,0.98) 0%, rgba(235,243,232,0.97) 100%)',
              ].join(', '),
              boxShadow: '0 2px 6px rgba(90, 120, 85, 0.15), inset 0 1px 0 rgba(255,255,255,0.75)',
              color: '#4a6d45',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.5,
              fontWeight: 700,
              fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              outline: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <Check size={11} strokeWidth={2.1} />
            Accept
          </button>
          <button
            type="button"
            onClick={e => { e.stopPropagation(); e.preventDefault(); onRejectChange?.(block.id); }}
            onPointerDown={e => { e.stopPropagation(); e.preventDefault(); onRejectChange?.(block.id); }}
            style={{
              padding: '5px 12px 5px 11px',
              borderRadius: '12px 9px 13px 10px',
              border: '1px solid rgba(154, 113, 101, 0.25)',
              background: [
                'radial-gradient(circle at 82% 26%, rgba(181, 140, 128, 0.28) 0%, rgba(181, 140, 128, 0.16) 34%, rgba(255,255,255,0) 64%)',
                'linear-gradient(180deg, rgba(252,245,242,0.98) 0%, rgba(247,238,233,0.97) 100%)',
              ].join(', '),
              boxShadow: '0 2px 6px rgba(140, 95, 80, 0.15), inset 0 1px 0 rgba(255,255,255,0.75)',
              color: '#7d544a',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10.5,
              fontWeight: 700,
              fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              outline: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            <X size={11} strokeWidth={2.1} />
            Reject
          </button>
        </div>
      )}
    </div>
  );
}, (prevProps, nextProps) => {
  // CRITICAL: When editing, prevent re-render to preserve DOM text content
  // that the user is actively typing. Otherwise React will overwrite user input
  // with stale store values.
  if (prevProps.isEditing && nextProps.isEditing && prevProps.block.id === nextProps.block.id) {
    return true; // Skip re-render - DOM content is managed by contentEditable
  }
  // For non-editing blocks, use default shallow comparison
  return false;
});
