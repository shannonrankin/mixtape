import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';

interface InfoDrawerProps {
  title: string;
  children: React.ReactNode;
  compact?: boolean;
}

/**
 * Clickable `ⓘ` progressive disclosure button & viewport-clamped portal popover.
 * Renders via `createPortal` so it never shifts flex headers or clips inside
 * `overflow-hidden` sidebars.
 */
export const InfoDrawer: React.FC<InfoDrawerProps> = ({ title, children, compact = false }) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const popRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return undefined;

    const updatePosition = () => {
      const rect = btnRef.current?.getBoundingClientRect();
      if (!rect) return;
      const popWidth = Math.min(360, window.innerWidth - 24);
      const clampedLeft = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - popWidth - 12)
      );
      const top =
        rect.bottom + 240 > window.innerHeight
          ? Math.max(12, rect.top - 180)
          : rect.bottom + 8;
      setCoords({ top, left: clampedLeft });
    };

    updatePosition();

    const handleOutside = (ev: MouseEvent) => {
      const target = ev.target as Node;
      if (
        popRef.current &&
        !popRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };

    const handleKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <span className="inline-flex items-center align-middle">
      <button
        ref={btnRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        title={`Info: ${title}`}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 rounded-full border transition-all mt-spring-btn ${
          open
            ? 'border-primary bg-primary text-white shadow-sm'
            : 'border-bordercol bg-subtle/90 text-muted hover:text-primary hover:border-primary'
        } ${compact ? 'p-1 text-xs' : 'px-2.5 py-0.5 text-xs font-semibold'}`}
      >
        <Info className={`w-3.5 h-3.5 ${open ? 'text-white' : 'text-primary'}`} />
        {!compact && <span>Info</span>}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popRef}
            onClick={(e) => e.stopPropagation()}
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-50 w-80 sm:w-[356px] p-4 rounded-2xl bg-surface border-2 border-primary/45 shadow-elevated text-left text-xs text-ink leading-relaxed animate-popover-in"
          >
            <div className="flex items-center justify-between gap-2 pb-2 mb-2.5 border-b border-bordercol">
              <span className="font-extrabold text-primary flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0" />
                {title}
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="p-1 rounded-lg hover:bg-subtle text-muted hover:text-ink"
                aria-label="Close info drawer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-2 text-muted">{children}</div>
          </div>,
          document.body
        )}
    </span>
  );
};
