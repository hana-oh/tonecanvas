/**
 * useStencilPopupPosition — computes popup and connection line coordinates.
 *
 * The popup is placed in the action lane just past the text column, so it stays
 * visually tied to the current line and doesn't slip under the right panel on
 * smaller screens. Width is responsive and can compact before shifting left.
 */

import type { RefObject } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface AnchorRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PopupPosition {
  popupTop: number;
  popupLeft: number;
  popupWidth: number;
  popupMaxHeight: number;  // 동적으로 계산된 최대 높이
  lineStartX: number;
  lineStartY: number;
  lineEndX: number;
  lineEndY: number;
}

const POPUP_MAX_WIDTH = 290;
const POPUP_MIN_WIDTH = 230;
const POPUP_COMPACT_MIN_WIDTH = 200;
const POPUP_GAP = 6;
const POPUP_RIGHT_PAD = 8;
const POPUP_LEFT_PAD = 12;

export function useStencilPopupPosition(
  scrollRef: RefObject<HTMLDivElement>,
  textRef: RefObject<HTMLDivElement>,
  anchorRect: AnchorRect | null,
  popupHeight: number = 320,
): PopupPosition | null {
  const [position, setPosition] = useState<PopupPosition | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const compute = useCallback(() => {
    if (!scrollRef.current || !textRef.current || !anchorRect) return null;

    const scrollEl = scrollRef.current;
    const scrollRect = scrollEl.getBoundingClientRect();
    const scrollWidth = scrollRect.width;
    const scrollHeight = scrollRect.height;

    // Find the text container's right edge relative to the scroll container
    const textRect = textRef.current.getBoundingClientRect();
    const textRightInScroll = textRect.right - scrollRect.left;

    const preferredLeft = textRightInScroll + POPUP_GAP;
    const maxWidthInViewport = Math.max(
      0,
      Math.min(POPUP_MAX_WIDTH, scrollWidth - POPUP_LEFT_PAD - POPUP_RIGHT_PAD),
    );
    const compactMinWidth = Math.min(POPUP_COMPACT_MIN_WIDTH, maxWidthInViewport);
    let popupWidth = maxWidthInViewport;
    let popupLeft = preferredLeft;

    const overflow = popupLeft + popupWidth - (scrollWidth - POPUP_RIGHT_PAD);
    if (overflow > 0) {
      const compactWidth = popupWidth - overflow;
      if (compactWidth >= compactMinWidth) {
        popupWidth = compactWidth;
      } else {
        popupWidth = Math.max(
          Math.min(POPUP_MIN_WIDTH, maxWidthInViewport),
          compactMinWidth,
        );
        popupLeft = Math.max(
          POPUP_LEFT_PAD,
          scrollWidth - popupWidth - POPUP_RIGHT_PAD,
        );
      }
    }

    popupLeft = Math.max(POPUP_LEFT_PAD, popupLeft);
    popupWidth = Math.min(
      popupWidth,
      scrollWidth - popupLeft - POPUP_RIGHT_PAD,
    );

    // 화면에서 사용 가능한 최대 높이 계산 (상하 여백 32px)
    const maxAvailableHeight = scrollHeight - 32;
    const effectivePopupHeight = Math.min(popupHeight, maxAvailableHeight);

    // Popup top: 화면 중앙에 가깝게 배치하되, 전체가 보이도록 조정
    let popupTop = anchorRect.y - scrollEl.scrollTop;

    // 팝업이 화면 하단을 넘어가면 위로 올림
    if (popupTop + effectivePopupHeight > scrollHeight - 16) {
      popupTop = scrollHeight - effectivePopupHeight - 16;
    }
    // 팝업이 화면 상단을 넘어가면 아래로 내림
    if (popupTop < 8) popupTop = 8;

    // 팝업의 최대 높이 계산 (현재 위치에서 화면 하단까지)
    const popupMaxHeight = Math.min(
      maxAvailableHeight,
      scrollHeight - popupTop - 16
    );

    // Convert back to scroll-content coordinates (absolute inside scrollRef)
    const popupTopAbsolute = popupTop + scrollEl.scrollTop;

    // Connection line: from anchor word right edge to popup left edge
    const lineStartX = anchorRect.x + anchorRect.w;
    const lineStartY = anchorRect.y + anchorRect.h / 2;
    const lineEndX = popupLeft - 4;
    const lineEndY = popupTopAbsolute + 24;

    return {
      popupTop: popupTopAbsolute,
      popupLeft,
      popupWidth,
      popupMaxHeight,
      lineStartX,
      lineStartY,
      lineEndX,
      lineEndY,
    };
  }, [scrollRef, textRef, anchorRect, popupHeight]);

  // Initial compute
  useEffect(() => {
    const result = compute();
    if (result) setPosition(result);
  }, [compute]);

  // Recompute on scroll with debounce
  useEffect(() => {
    const scrollEl = scrollRef.current;
    if (!scrollEl || !anchorRect) return;

    const onScroll = () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        const result = compute();
        if (result) setPosition(result);
      }, 80);
    };

    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      scrollEl.removeEventListener('scroll', onScroll);
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [scrollRef, anchorRect, compute]);

  return position;
}
