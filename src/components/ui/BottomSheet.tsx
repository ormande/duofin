import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { usePresence, useSheetDrag } from '../../lib/motion';

/**
 * Folha que sobe de baixo (padrão iOS) para menus e escolhas rápidas no celular.
 * Fecha tocando fora, arrastando para baixo ou com Esc.
 */
export function BottomSheet({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
}) {
  const { mounted, closing } = usePresence(open, 220);
  const last = useRef(children);
  if (open) last.current = children;
  const drag = useSheetDrag<HTMLDivElement>(onClose, open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;
  return createPortal(
    <div className="fixed inset-0 z-[9998]" role="presentation">
      <div
        className={`absolute inset-0 bg-slate-950/55 ${closing ? 'animate-backdrop-out' : 'animate-backdrop-in'}`}
        onClick={onClose}
      />
      <div
        ref={drag.ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`absolute inset-x-0 bottom-0 max-h-[88dvh] flex flex-col rounded-t-[28px] bg-white dark:bg-[var(--bg-surface)] shadow-[0_-8px_40px_rgba(0,0,0,0.28)] ${
          closing ? 'mf-sheet-out' : 'mf-sheet-in'
        }`}
        style={{ paddingBottom: 'calc(var(--safe-bottom) + 10px)' }}
      >
        <div className="shrink-0 pt-2 pb-1 touch-none cursor-grab" {...drag.handlers}>
          <div className="mf-sheet-handle mx-auto" />
          {title && (
            <div className="px-5 pt-3 pb-1 text-[13px] font-semibold text-slate-500 dark:text-slate-400 text-center">
              {title}
            </div>
          )}
        </div>
        <div className="overflow-y-auto overscroll-contain px-3 pb-1">{open ? children : last.current}</div>
      </div>
    </div>,
    document.body
  );
}
