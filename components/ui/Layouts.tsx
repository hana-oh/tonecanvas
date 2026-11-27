import React, { useState, useCallback, useEffect, useRef } from 'react';

interface SplitLayoutProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialSplit?: number; 
}

export const SplitLayout: React.FC<SplitLayoutProps> = ({ left, right, initialSplit = 50 }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [rightWidthPx, setRightWidthPx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const RESIZER_WIDTH_PX = 4;
  const LEFT_PANEL_MIN_WIDTH_PX = 320;
  const RIGHT_PANEL_MIN_WIDTH_PX = 540;

  const clampRightWidth = useCallback((nextRightWidth: number, totalWidth: number) => {
    const usableWidth = Math.max(0, totalWidth - RESIZER_WIDTH_PX);
    const minRight = Math.min(RIGHT_PANEL_MIN_WIDTH_PX, usableWidth);
    const maxRight = Math.max(minRight, usableWidth - LEFT_PANEL_MIN_WIDTH_PX);
    return Math.max(minRight, Math.min(maxRight, nextRightWidth));
  }, []);

  const handleMouseDown = useCallback(() => {
    setIsDragging(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
    document.body.style.cursor = 'default';
    document.body.style.userSelect = 'auto';
  }, []);

  const handleMouseMove = useCallback((e: MouseEvent) => {
    if (isDragging) {
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const nextRightWidth = rect.right - e.clientX;
      setRightWidthPx(clampRightWidth(nextRightWidth, rect.width));
    }
  }, [isDragging, clampRightWidth]);

  useEffect(() => {
    const syncWidth = () => {
      const container = containerRef.current;
      const totalWidth = container?.clientWidth ?? window.innerWidth;
      const fallbackRightWidth = ((totalWidth - RESIZER_WIDTH_PX) * (100 - initialSplit)) / 100;
      setRightWidthPx(prev => clampRightWidth(prev ?? fallbackRightWidth, totalWidth));
    };

    syncWidth();
    window.addEventListener('resize', syncWidth);
    return () => window.removeEventListener('resize', syncWidth);
  }, [initialSplit, clampRightWidth]);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    } else {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div ref={containerRef} className="flex h-full w-full overflow-hidden" style={{ gap: '4px' }}>
      {/* Left panel */}
      <div
        className="h-full relative overflow-hidden flex-1 min-w-0"
      >
        {left}
      </div>

      {/* Resizer */}
      <div
        className={`cursor-col-resize transition-colors flex items-center justify-center z-50 ${isDragging ? 'opacity-80' : ''}`}
        style={{
          width: 4,
          background: 'transparent',
        }}
        onMouseDown={handleMouseDown}
      >
         <div className="w-1 h-12 rounded-full" style={{ background: 'rgba(139, 115, 85, 0.2)' }} />
      </div>

      {/* Right panel - Floating style */}
      <div
        style={{
          width: rightWidthPx ?? `${100 - initialSplit}%`,
          minWidth: RIGHT_PANEL_MIN_WIDTH_PX,
          background: '#ffffff',
          borderRadius: '12px',
          boxShadow: '0 8px 32px rgba(0, 0, 0, 0.12), 0 2px 8px rgba(0, 0, 0, 0.08)',
        }}
        className="h-full relative overflow-hidden flex-shrink-0 default-cursor-zone"
      >
        {right}
      </div>
    </div>
  );
};

interface TriSplitLayoutProps {
    left: React.ReactNode;
    center: React.ReactNode;
    right: React.ReactNode;
}

export const TriSplitLayout: React.FC<TriSplitLayoutProps> = ({ left, center, right }) => {
    const [leftWidth, setLeftWidth] = useState(28);
    const [rightWidth, setRightWidth] = useState(28); // Right pane width
    const [dragTarget, setDragTarget] = useState<'left' | 'right' | null>(null);

    // Center width is calculated: 100 - left - right

    const handleMouseDownLeft = () => {
        setDragTarget('left');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    const handleMouseDownRight = () => {
        setDragTarget('right');
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
    };

    const handleMouseUp = () => {
        setDragTarget(null);
        document.body.style.cursor = 'default';
        document.body.style.userSelect = 'auto';
    };

    const handleMouseMove = useCallback((e: MouseEvent) => {
        const totalWidth = window.innerWidth;
        const xPercent = (e.clientX / totalWidth) * 100;

        if (dragTarget === 'left') {
            // Constrain: Left pane min 20%, Center min 20%
            // rightWidth is fixed from the right side, so center max extent is (100 - rightWidth - 20)
            if (xPercent > 15 && xPercent < (100 - rightWidth - 20)) {
                setLeftWidth(xPercent);
            }
        } else if (dragTarget === 'right') {
            // Dragging the second bar changes the boundary between Center and Right.
            // e.clientX is position from left. 
            // Right Width = 100 - xPercent
            const newRightWidth = 100 - xPercent;
            if (newRightWidth > 15 && newRightWidth < (100 - leftWidth - 20)) {
                setRightWidth(newRightWidth);
            }
        }
    }, [dragTarget, leftWidth, rightWidth]);

    useEffect(() => {
        if (dragTarget) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        } else {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        }
        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [dragTarget, handleMouseMove]);

    return (
        <div className="flex h-full w-full overflow-hidden bg-white text-slate-900">
            {/* Left Pane (Editor) */}
            <div style={{ width: `${leftWidth}%` }} className="h-full overflow-hidden relative">
                {left}
            </div>

            {/* Resizer 1 */}
            <div
                className={`w-1 h-full bg-slate-100 hover:bg-blue-300 cursor-col-resize z-50 border-x border-slate-200 flex items-center justify-center ${dragTarget === 'left' ? 'bg-blue-500' : ''}`}
                onMouseDown={handleMouseDownLeft}
            >
                <div className="w-0.5 h-8 bg-slate-300 rounded-full" />
            </div>

            {/* Center Pane (Dialogue) */}
            <div style={{ width: `${100 - leftWidth - rightWidth}%` }} className="h-full overflow-hidden relative bg-slate-50">
                {center}
            </div>

            {/* Resizer 2 */}
            <div
                className={`w-1 h-full bg-slate-100 hover:bg-blue-300 cursor-col-resize z-50 border-x border-slate-200 flex items-center justify-center ${dragTarget === 'right' ? 'bg-blue-500' : ''}`}
                onMouseDown={handleMouseDownRight}
            >
                <div className="w-0.5 h-8 bg-slate-300 rounded-full" />
            </div>

            {/* Right Pane (Attributes) */}
            <div style={{ width: `${rightWidth}%` }} className="h-full overflow-hidden relative bg-white">
                {right}
            </div>
        </div>
    );
};
