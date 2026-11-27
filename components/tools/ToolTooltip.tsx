/**
 * ToolTooltip — inline tooltip shown below tool grid.
 * Uses framer-motion AnimatePresence for enter/exit transitions.
 *
 * Shows tool-specific help text and current brush tone info:
 * - Brush: "Paint tone onto blocks"
 * - Spoid: "Pick tone from canvas" + current F/P/H/... values
 * - Sponge: "Neutralize tone toward average"
 * - Stamp: "Apply tone with stamp shape"
 * - Mask: "Protect blocks from changes"
 */

import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { ToolId } from '../watercolor/lib/watercolorStore';
import type { ToneValues } from '../watercolor/lib/toneToColor';
import { TONE_AXES } from '../../constants/pigments';

const TOOL_TIPS: Record<ToolId, { title: string; desc: string }> = {
  brush:   { title: 'Brush',   desc: 'Paint the current tone onto selected blocks.' },
  spoid:   { title: 'Spoid',   desc: 'Click a block on canvas to pick its tone.' },
  sponge:  { title: 'Sponge',  desc: 'Neutralize tone of selected blocks toward average.' },
  stencil: { title: 'Stamp', desc: 'Apply tone with stamp shape.' },
  mask:    { title: 'Mask',    desc: 'Protect selected blocks from changes.' },
};

export const ToolTooltip: React.FC<{
  tool: ToolId;
  brushTone: ToneValues;
}> = ({ tool, brushTone }) => {
  const tip = TOOL_TIPS[tool];

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={tool}
        initial={{ opacity: 0, y: -4, height: 0 }}
        animate={{ opacity: 1, y: 0, height: 'auto' }}
        exit={{ opacity: 0, y: -4, height: 0 }}
        transition={{ duration: 0.15, ease: 'easeOut' }}
        style={{ overflow: 'hidden' }}
      >
        <div style={{
          padding: '6px 8px',
          borderRadius: 6,
          background: 'rgba(139,115,85,0.04)',
          border: '1px solid rgba(139,115,85,0.08)',
          fontSize: 10,
          color: '#78716c',
          marginTop: 6,
        }}>
          <div style={{ fontWeight: 600, marginBottom: 2 }}>{tip.title}</div>
          <div>{tip.desc}</div>

          {/* Show current tone values for spoid/brush */}
          {(tool === 'spoid' || tool === 'brush') && (
            <div style={{
              marginTop: 4,
              padding: '3px 6px',
              borderRadius: 4,
              background: 'rgba(0,0,0,0.03)',
              fontFamily: 'monospace',
              fontSize: 9,
              color: '#a8a29e',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '2px 8px',
            }}>
              {TONE_AXES.map(ax => (
                <span key={ax.id}>
                  {ax.label.slice(0, 3)}: {Math.round((brushTone as any)[ax.id] * 100)}
                </span>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
};
