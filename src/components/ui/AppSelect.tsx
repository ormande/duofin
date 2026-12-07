import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check, Search } from 'lucide-react';
import { DynamicIcon } from '../../lib/icons';

export interface SelectOption {
  value: string;
  label: string;
  sublabel?: string;
  icon?: string;
  color?: string;
  badge?: string;
}

interface AppSelectProps {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  searchable?: boolean;
  className?: string;
  /** Variante sem caixa (linha limpa, estilo Minhas Finanças) */
  plain?: boolean;
  /** Alinhamento do texto e trigger */
  align?: 'left' | 'right';
  /** Largura mínima do menu dropdown */
  minMenuWidth?: number;
}

export function AppSelect({
  label,
  value,
  onChange,
  options,
  placeholder = 'Selecione uma opção...',
  searchable = false,
  className = '',
  plain = false,
  align = 'left',
  minMenuWidth,
}: AppSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [coords, setCoords] = useState<{
    top: number;
    bottom: number;
    left: number;
    width: number;
    placeAbove: boolean;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.value === value);

  // Calcula a posição do menu em relação ao viewport para usar via Portal
  const updateCoords = () => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const spaceAbove = rect.top;
    const placeAbove = spaceBelow < 260 && spaceAbove > spaceBelow;

    const calcWidth = minMenuWidth
      ? Math.max(rect.width, minMenuWidth)
      : Math.max(rect.width, 220);

    let left = align === 'right' ? rect.right - calcWidth : rect.left;
    // Evita transbordar tela
    if (left + calcWidth > window.innerWidth - 12) {
      left = window.innerWidth - calcWidth - 12;
    }
    if (left < 12) {
      left = 12;
    }

    setCoords({
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
      left,
      width: Math.min(calcWidth, window.innerWidth - 24),
      placeAbove,
    });
  };

  const handleToggle = () => {
    if (!isOpen) {
      updateCoords();
      setIsOpen(true);
    } else {
      setIsOpen(false);
      setSearch('');
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    updateCoords();

    const handleScrollOrResize = () => {
      updateCoords();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearch('');
      }
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setIsOpen(false);
        setSearch('');
      }
    };

    // Usar capture para detectar scroll dentro de modais
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleClickOutside);

    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const filteredOptions = searchable
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(search.toLowerCase()) ||
          (o.sublabel && o.sublabel.toLowerCase().includes(search.toLowerCase()))
      )
    : options;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label
          className={`block text-xs font-semibold text-slate-500 dark:text-slate-400 ${
            plain ? 'mb-0.5' : 'mb-1.5'
          }`}
        >
          {label}
        </label>
      )}

      <button
        ref={buttonRef}
        type="button"
        onClick={handleToggle}
        className={
          plain
            ? `w-full py-1 text-left flex items-center ${
                align === 'right' ? 'justify-end' : 'justify-between'
              } gap-2 cursor-pointer transition-all`
            : 'w-full mf-input rounded-2xl px-3.5 py-2.5 text-left flex items-center justify-between gap-2 cursor-pointer hover:border-slate-400 dark:hover:border-white/30 transition-all'
        }
      >
        <div className={`flex items-center gap-2.5 min-w-0 ${align === 'right' ? 'justify-end' : ''}`}>
          {selectedOption?.icon && (
            <span
              className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
              style={{
                backgroundColor: `${selectedOption.color || '#1877F2'}22`,
                color: selectedOption.color || '#1877F2',
                border: `1px solid ${selectedOption.color || '#1877F2'}44`,
              }}
            >
              <DynamicIcon name={selectedOption.icon} size={15} />
            </span>
          )}
          {!selectedOption?.icon && selectedOption?.color && (
            <span
              className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
              style={{ backgroundColor: selectedOption.color }}
            />
          )}
          <div className="truncate">
            <div
              className={`text-sm font-semibold truncate ${
                plain
                  ? 'text-[#1877F2] dark:text-[#60A5FA]'
                  : 'text-slate-800 dark:text-white'
              }`}
            >
              {selectedOption ? selectedOption.label : <span className="text-slate-400">{placeholder}</span>}
            </div>
            {selectedOption?.sublabel && (
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {selectedOption.sublabel}
              </div>
            )}
          </div>
        </div>

        <ChevronDown
          size={16}
          className={`text-slate-400 shrink-0 transition-transform duration-200 ${
            isOpen ? 'rotate-180 text-[#1877F2]' : ''
          }`}
        />
      </button>

      {/* Dropdown renderizado via React Portal no document.body com position: fixed */}
      {isOpen &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            style={{
              position: 'fixed',
              top: coords.placeAbove ? 'auto' : `${coords.top}px`,
              bottom: coords.placeAbove ? `${coords.bottom}px` : 'auto',
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              zIndex: 999999,
            }}
            className="bg-white dark:bg-[#1E2536] rounded-2xl border border-slate-200 dark:border-white/10 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 backdrop-blur-xl"
          >
            {searchable && (
              <div className="p-2.5 border-b border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-black/20">
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar..."
                    className="w-full bg-white dark:bg-[#131722] border border-slate-200 dark:border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-hidden focus:border-[#1877F2]"
                    autoFocus
                  />
                </div>
              </div>
            )}

            <div className="max-h-64 overflow-y-auto p-1.5 space-y-0.5 custom-scrollbar">
              {filteredOptions.length === 0 ? (
                <div className="py-4 text-center text-xs text-slate-400">
                  Nenhuma opção encontrada
                </div>
              ) : (
                filteredOptions.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setIsOpen(false);
                        setSearch('');
                      }}
                      className={`w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left transition-all cursor-pointer ${
                        active
                          ? 'bg-[#1877F2]/15 border border-[#1877F2]/40 text-[#1877F2] dark:text-[#60A5FA] font-bold'
                          : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {opt.icon && (
                          <span
                            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                            style={{
                              backgroundColor: `${opt.color || '#1877F2'}22`,
                              color: opt.color || '#1877F2',
                              border: `1px solid ${opt.color || '#1877F2'}44`,
                            }}
                          >
                            <DynamicIcon name={opt.icon} size={15} />
                          </span>
                        )}
                        {!opt.icon && opt.color && (
                          <span
                            className="w-3.5 h-3.5 rounded-full shrink-0 shadow-xs"
                            style={{ backgroundColor: opt.color }}
                          />
                        )}
                        <div className="truncate">
                          <div className="text-xs font-semibold truncate">{opt.label}</div>
                          {opt.sublabel && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {opt.sublabel}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {opt.badge && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                            {opt.badge}
                          </span>
                        )}
                        {active && <Check size={15} className="text-[#1877F2]" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
