import React, { useState, useRef, useEffect, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  subDays,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { useDismissLayer } from '../../lib/useDismissLayer';
import { usePresence } from '../../lib/motion';

interface AppDatePickerProps {
  label?: string;
  value: string; // YYYY-MM-DD
  onChange: (dateStr: string) => void;
  accentColor?: string;
  helperText?: string;
  /** Variante sem caixa (linha limpa, estilo Minhas Finanças) */
  plain?: boolean;
  /** @deprecated o calendário sempre abre na camada de cima da tela */
  portal?: boolean;
}

const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function AppDatePicker({
  label,
  value,
  onChange,
  accentColor = '#1877F2',
  helperText,
  plain = false,
}: AppDatePickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedDate = value ? parseISO(value) : new Date();
  const [viewMonth, setViewMonth] = useState<Date>(startOfMonth(selectedDate));
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [popupPosition, setPopupPosition] = useState<{
    left: number;
    width: number;
    top: number;
    above: boolean;
  } | null>(null);
  // Mantém o calendário na tela enquanto a animação de saída roda
  const { mounted: popupMounted, closing: popupClosing } = usePresence(isOpen, 150);

  // Sempre na camada de cima (portal), posicionado junto ao campo e dentro da tela
  const updatePopupPosition = () => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const width = Math.min(320, window.innerWidth - 24);
    const left = Math.max(12, Math.min(rect.right - width, window.innerWidth - width - 12));
    const height = popupRef.current?.offsetHeight || 380;
    const below = rect.bottom + 8;
    const above = rect.top - 8 - height;
    let top: number;
    let isAbove = false;
    if (below + height <= window.innerHeight - 12) top = below;
    else if (above >= 12) {
      top = above;
      isAbove = true;
    } else top = Math.max(12, window.innerHeight - height - 12);
    setPopupPosition({ left, width, top, above: isAbove });
  };

  useEffect(() => {
    if (value) {
      try {
        setViewMonth(startOfMonth(parseISO(value)));
      } catch {
        // ignore
      }
    }
  }, [value]);

  useDismissLayer(isOpen, () => setIsOpen(false), [containerRef, popupRef]);

  // Calcula a posição antes do navegador desenhar: o calendário já nasce no lugar certo
  useLayoutEffect(() => {
    if (isOpen) updatePopupPosition();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    // Reposiciona com a altura real, caso o conteúdo mude de tamanho
    const frame = requestAnimationFrame(updatePopupPosition);
    window.addEventListener('scroll', updatePopupPosition, true);
    window.addEventListener('resize', updatePopupPosition);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', updatePopupPosition, true);
      window.removeEventListener('resize', updatePopupPosition);
    };
  }, [isOpen]);

  const monthStart = startOfMonth(viewMonth);
  const monthEnd = endOfMonth(monthStart);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
  const days = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  const handleSelectDay = (day: Date) => {
    onChange(format(day, 'yyyy-MM-dd'));
    setIsOpen(false);
  };

  const monthTitle = format(viewMonth, 'MMMM yyyy', { locale: ptBR });

  const calendar = (
    <div ref={popupRef}
      style={{
        position: 'fixed',
        left: popupPosition?.left ?? -9999,
        width: popupPosition?.width ?? 320,
        top: popupPosition?.top ?? 0,
        zIndex: 999999,
        maxHeight: 'calc(100vh - 24px)',
        overflowY: 'auto',
        visibility: popupPosition ? 'visible' : 'hidden',
        // Cresce a partir do campo (o calendário fica alinhado à direita dele)
        transformOrigin: popupPosition?.above ? 'bottom right' : 'top right',
      }}
      className={`bg-white dark:bg-[var(--bg-elevated)] rounded-[24px] p-4 shadow-2xl ${
        popupClosing ? 'mf-pop-out' : 'mf-pop-in'
      }`}>
      {/* Quick Shortcuts */}
      <div className="flex items-center gap-1.5 mb-3 pb-2.5 border-b border-slate-200 dark:border-slate-700">
        <button type="button" onClick={() => handleSelectDay(new Date())}
          className="flex-1 py-1.5 px-2 rounded-xl bg-[#1877F2]/15 hover:bg-[#1877F2]/25 border border-[#1877F2]/40 text-[11px] font-bold text-[#1877F2] dark:text-[#60A5FA] cursor-pointer transition">Hoje</button>
        <button type="button" onClick={() => handleSelectDay(subDays(new Date(), 1))}
          className="flex-1 py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition">Ontem</button>
        <button type="button" onClick={() => handleSelectDay(addMonths(selectedDate, 1))}
          className="flex-1 py-1.5 px-2 rounded-xl bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-200 dark:border-white/10 text-[11px] font-medium text-slate-700 dark:text-slate-200 cursor-pointer transition">+1 Mês</button>
      </div>
      <div className="flex items-center justify-between mb-3">
        <button type="button" onClick={() => setViewMonth(subMonths(viewMonth, 1))}
          className="w-8 h-8 rounded-xl mf-card-interactive flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-black dark:hover:text-white cursor-pointer"><ChevronLeft size={16} /></button>
        <span className="text-sm font-bold text-slate-900 dark:text-white capitalize">{monthTitle}</span>
        <button type="button" onClick={() => setViewMonth(addMonths(viewMonth, 1))}
          className="w-8 h-8 rounded-xl mf-card-interactive flex items-center justify-center text-slate-700 dark:text-slate-200 hover:text-black dark:hover:text-white cursor-pointer"><ChevronRight size={16} /></button>
      </div>
      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAYS.map((dayName) => <div key={dayName}
          className="mf-label text-center text-[10px] font-bold text-slate-400 py-1">{dayName}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((day) => {
          const isCurrentMonth = isSameMonth(day, monthStart);
          const isSelected = value ? isSameDay(day, selectedDate) : false;
          const isToday = isSameDay(day, new Date());
          return <button key={day.toISOString()} type="button" onClick={() => handleSelectDay(day)}
            className={`h-9 rounded-xl text-xs font-semibold flex items-center justify-center transition-all cursor-pointer relative ${
              isSelected ? 'on-vivid shadow-md scale-105' : isCurrentMonth
                ? 'text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-white/15'
                : 'text-slate-400 dark:text-slate-600 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
            style={isSelected ? { backgroundColor: accentColor } : undefined}>
            {format(day, 'd')}
            {isToday && !isSelected && <span className="absolute bottom-1 w-1.5 h-1.5 rounded-full bg-[#10B981]" />}
          </button>;
        })}
      </div>
    </div>
  );

  return (
    <div ref={containerRef} className="relative">
      {label && !plain && (
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
          {label}
        </label>
      )}

      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          if (!isOpen) setPopupPosition(null);
          setIsOpen((prev) => !prev);
        }}
        className={
          plain
            ? 'w-full py-1 flex items-center justify-between gap-3 text-left cursor-pointer'
            : 'w-full mf-input rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:border-slate-400 dark:hover:border-white/30 transition-all'
        }
      >
        {plain ? (
          <>
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">
              {value ? format(parseISO(value), 'dd/MM/yyyy') : 'Escolher'}
            </span>
          </>
        ) : (
        <>
        <div className="flex items-center gap-2.5">
          <span
            className="mf-icon w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: accentColor }}
          >
            <CalendarIcon size={15} />
          </span>
          <span className="text-sm font-bold text-slate-800 dark:text-white">
            {value ? format(parseISO(value), 'dd/MM/yyyy') : 'Escolher data'}
          </span>
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400 capitalize">
          {value ? format(parseISO(value), 'EEE', { locale: ptBR }) : ''}
        </span>
        </>
        )}
      </button>

      {popupMounted && createPortal(calendar, document.body)}
    </div>
  );
}
