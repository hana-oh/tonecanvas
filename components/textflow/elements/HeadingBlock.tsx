import React from 'react';
import { RenderElementProps } from 'slate-react';
import { HeadingElement } from '../slateTypes';

export function HeadingBlock({
  attributes,
  children,
  element,
}: RenderElementProps & { element: HeadingElement }) {
  return (
    <div
      {...attributes}
      data-block-id={element.blockId}
      data-block-type="heading"
      style={{
        fontSize: 'calc(var(--font-size, 14px) * 1.2)',
        fontWeight: 600,
        color: '#1f2937',
        borderBottom: '1px solid #e5e7eb',
        padding: '8px 0 4px',
        margin: '12px 0 8px',
        transition: 'font-size 0.3s ease',
      }}
    >
      {children}
    </div>
  );
}
