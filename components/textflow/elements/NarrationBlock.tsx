import React from 'react';
import { RenderElementProps } from 'slate-react';
import { NarrationElement } from '../slateTypes';

export function NarrationBlock({
  attributes,
  children,
  element,
}: RenderElementProps & { element: NarrationElement }) {
  return (
    <p
      {...attributes}
      data-block-id={element.blockId}
      data-block-type="narration"
      className="narration-block"
      style={{
        color: '#4b5563',
        fontSize: 'var(--font-size, 14px)',
        lineHeight: 'var(--line-height, 1.8)',
        opacity: 'var(--narration-opacity, 1)',
        maxHeight: 'var(--narration-max-height, none)',
        overflow: 'hidden',
        transition: 'opacity 0.3s ease, font-size 0.3s ease, line-height 0.3s ease, max-height 0.3s ease',
        margin: '2px 0',
      }}
    >
      {children}
    </p>
  );
}
