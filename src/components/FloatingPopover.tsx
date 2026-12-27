import { useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import './FloatingPopover.css';

interface FloatingPopoverProps {
  anchorRef: RefObject<HTMLElement | null>;
  open: boolean;
  interactive?: boolean;
  popoverRef?: RefObject<HTMLDivElement | null>;
  role?: 'tooltip' | 'dialog';
  className?: string;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  children: ReactNode;
}

const VIEWPORT_PADDING = 12;
const GAP = 8;

export function FloatingPopover({
  anchorRef,
  open,
  interactive = true,
  popoverRef,
  role = 'tooltip',
  className = '',
  onMouseEnter,
  onMouseLeave,
  children,
}: FloatingPopoverProps) {
  const internalRef = useRef<HTMLDivElement>(null);
  const elRef = popoverRef ?? internalRef;
  const [coords, setCoords] = useState<{ top: number; left: number; ready: boolean }>({
    top: -9999,
    left: -9999,
    ready: false,
  });

  useLayoutEffect(() => {
    if (!open) {
      setCoords((prev) => (prev.ready ? { top: -9999, left: -9999, ready: false } : prev));
      return;
    }

    function updatePosition() {
      const anchor = anchorRef.current;
      const pop = elRef.current;
      if (!anchor || !pop) return;

      const anchorRect = anchor.getBoundingClientRect();
      const popWidth = pop.offsetWidth;
      const popHeight = pop.offsetHeight;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // Prefer above; flip below if not enough room above (e.g. top table row or sticky bar)
      let top = anchorRect.top - popHeight - GAP;
      if (top < VIEWPORT_PADDING) {
        top = anchorRect.bottom + GAP;
      }
      // Clamp vertically so very tall popovers stay inside the viewport
      if (top + popHeight > vh - VIEWPORT_PADDING) {
        top = Math.max(VIEWPORT_PADDING, vh - popHeight - VIEWPORT_PADDING);
      }

      let left = anchorRect.left;
      if (left + popWidth > vw - VIEWPORT_PADDING) {
        left = vw - popWidth - VIEWPORT_PADDING;
      }
      if (left < VIEWPORT_PADDING) {
        left = VIEWPORT_PADDING;
      }

      setCoords({ top: Math.round(top), left: Math.round(left), ready: true });
    }

    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, anchorRef, elRef]);

  if (!open) return null;

  return createPortal(
    <div
      ref={elRef}
      role={role}
      className={[
        'floating-popover',
        interactive ? 'floating-popover--interactive' : 'floating-popover--tooltip',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        visibility: coords.ready ? 'visible' : 'hidden',
      }}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      {children}
    </div>,
    document.body,
  );
}
