import React, { useEffect, useId } from 'react';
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const modalNode = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-md transition-opacity duration-200 overflow-y-auto"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`w-full ${MAX_WIDTH_CLASSES[maxWidth]} bg-white dark:bg-[#1E2536] rounded-[24px] overflow-hidden shadow-2xl border border-slate-200/80 dark:border-white/10 animate-modal-panel flex flex-col max-h-[90vh] my-auto`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Header no padrão Minhas Finanças: X na esquerda, Título e ação na direita */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-200/60 dark:border-white/10 shrink-0 bg-white dark:bg-[#1E2536]">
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
                className="text-base sm:text-lg font-bold text-slate-900 dark:text-white tracking-tight truncate"
              >
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {headerRight && (
            <div className="flex items-center gap-2 shrink-0">{headerRight}</div>
          )}
        </div>

        {/* Corpo rolável com scroll suave */}
        <div className="p-5 sm:p-6 overflow-y-auto modal-panel-scroll flex-1 bg-white dark:bg-[#1E2536]">
          {children}
        </div>
      </div>
    </div>
  );

  return createPortal(modalNode, document.body);
}
