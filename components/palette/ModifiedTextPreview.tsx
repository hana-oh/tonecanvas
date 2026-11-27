/**
 * ModifiedTextPreview — shows how the current brush tone would
 * visually modify a selected text block. Displays the text with
 * a watercolor wash background in the brush color.
 */

import React from 'react';
import { toneToColor, type ToneValues } from '../watercolor/lib/toneToColor';

export const ModifiedTextPreview: React.FC<{
  text: string;
  speakerName?: string;
  tone: ToneValues;
}> = ({ text, speakerName, tone }) => {
  const color = toneToColor('', '', tone);
  const displayText = text.length > 60 ? text.slice(0, 60) + '…' : text;

  return (
    <div style={{
      padding: '8px 10px',
      borderRadius: 8,
      background: color,
      border: '1px solid rgba(0,0,0,0.06)',
      minHeight: 40,
      position: 'relative',
      overflow: 'hidden',
    }}>
      {speakerName && (
        <div style={{
          fontSize: 9, fontWeight: 600, color: 'rgba(0,0,0,0.4)',
          marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.05em',
        }}>
          {speakerName}
        </div>
      )}
      <div style={{
        fontSize: 11, color: '#334155', lineHeight: 1.5,
        fontStyle: 'italic',
      }}>
        {displayText}
      </div>
    </div>
  );
};
