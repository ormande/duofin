import React, { useEffect, useId, useRef } from 'react';
import { useIsMobile, usePresence, useSheetDrag } from '../../lib/motion';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface AppModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl';
  headerColor?: string;
  headerRight?: React.ReactNode;
}

// Pilha de modais abertos: Esc fecha só o de cima (ex.: seletor de ícone sobre o lançamento)
const openModalStack: string[] = [];

const MAX_WIDTH_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
  xl: 'max-w-2xl',
  '2xl': 'max-w-3xl',
  '3xl': 'max-w-4xl',
};

/**
 * Dialog Container padrão Material 3 (_DialogDefaultsM3) extraído por engenharia reversa do Minhas Finanças:
 * - Renderizado via createPortal diretamente em document.body para cobrir 100% da tela (topbar, sidebar e viewport total).
 * - Cantos elegantemente arredondados (24px de raio).
 * - Superfície opaca com backdrop fosco de alta fidelidade para nunca vazar textos de fundo.
 */
export function AppModal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = 'lg',
  headerRight,
}: AppModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return;
    openModalStack.push(titleId);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === titleId) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      const index = openModalStack.lastIndexOf(titleId);
      if (index >= 0) openModalStack.splice(index, 1);
    };
  }, [isOpen, onClose, titleId]);

  // No celular o modal vira uma folha que sobe de baixo e fecha arrastando para baixo
  const isSheet = useIsMobile(640);
  const drag = useSheetDrag<HTMLDivElement>(onClose, isSheet && isOpen);

  // Mantém o modal montado durante a animação de saída, com o último conteúdo
  const { mounted, closing } = usePresence(isOpen, isSheet ? 220 : undefined);
  const last = useRef({ title, subtitle, children, headerRight });
  if (isOpen) last.current = { title, subtitle, children, headerRight };
  const shown = last.current;

  if (!mounted) return null;

  const modalNode = (
    <div
      className={`fixed inset-0 z-[9999] flex justify-center bg-slate-950/75 ${
        isSheet ? 'items-end p-0 pt-[calc(var(--safe-top)+12px)] overflow-hidden' : 'items-center p-3 sm:p-6 overflow-y-auto'
      } ${
        closing ? 'animate-backdrop-out' : 'animate-backdrop-in'
      }`}
      onMouseDown={(e) => {
        if (!closing && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={drag.ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full bg-white dark:bg-[var(--bg-surface)] overflow-hidden shadow-2xl border border-slate-200/80 dark:border-white/10 flex flex-col ${
          isSheet
            ? `rounded-t-[28px] max-h-full ${closing ? 'mf-sheet-out' : 'mf-sheet-in'}`
            : `${MAX_WIDTH_CLASSES[maxWidth]} rounded-[24px] max-h-[90vh] my-auto ${closing ? 'animate-modal-panel-out' : 'animate-modal-panel'}`
        }`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {isSheet && (
          <div className="shrink-0 pt-2 flex justify-center touch-none cursor-grab" {...drag.handlers}>
            <div className="mf-sheet-handle" />
          </div>
        )}
        {/* Header no padrão Minhas Finanças: X na esquerda, Título e ação na direita */}
        <div
          className={`flex items-center justify-between px-5 sm:px-6 border-b border-slate-200/60 dark:border-white/10 shrink-0 bg-white dark:bg-[var(--bg-surface)] ${
            isSheet ? 'pt-1.5 pb-3 touch-none' : 'py-4'
          }`}
          {...(isSheet ? drag.handlers : {})}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white cursor-pointer shrink-0 transition"
              aria-label="Fechar"
            >
              <X size={19} />
            </button>
            <div className="min-w-0">
              <h2
                id={titleId}
                className="mf-title text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate"
              >
                {shown.title}
              </h2>
              {shown.subtitle && (
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {shown.subtitle}
                </p>
              )}
            </div>
          </div>

          {shown.headerRight && (
            <div className="flex items-center gap-2 shrink-0">{shown.headerRight}</div>
          )}
        </div>

        {/* Corpo rolável com scroll suave */}
        <div
          className="p-5 sm:p-6 overflow-y-auto overscroll-contain modal-panel-scroll flex-1 bg-white dark:bg-[var(--bg-surface)]"
          style={isSheet ? { paddingBottom: 'calc(var(--safe-bottom) + 20px)' } : undefined}
        >
          {shown.children}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
