import { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronUp, RotateCcw } from 'lucide-react';
import { AppModal } from './ui/AppModal';
import {
  DASHBOARD_CARDS,
  DashboardColumn,
  DashboardLayout,
  getDefaultDashboardLayout,
} from '../lib/dashboardLayout';

interface DashboardLayoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  layout: DashboardLayout;
  onSave: (layout: DashboardLayout) => void;
}

const COLUMN_TITLES: Record<DashboardColumn, { title: string; hint: string }> = {
  main: { title: 'Coluna principal', hint: 'Cards menores lado a lado formam dupla' },
  side: { title: 'Coluna lateral', hint: 'Cards enxutos à direita' },
};

/** "Configurar resumo": liga/desliga e reordena os cards de cada coluna do Resumo. */
export function DashboardLayoutModal({ isOpen, onClose, layout, onSave }: DashboardLayoutModalProps) {
  const [draft, setDraft] = useState<DashboardLayout>(layout);

  useEffect(() => {
    if (isOpen) setDraft(layout);
  }, [isOpen, layout]);

  const move = (column: DashboardColumn, index: number, dir: -1 | 1) => {
    const list = [...draft[column]];
    const target = index + dir;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    setDraft({ ...draft, [column]: list });
  };

  const toggle = (column: DashboardColumn, index: number) => {
    const list = draft[column].map((item, i) => (i === index ? { ...item, visible: !item.visible } : item));
    setDraft({ ...draft, [column]: list });
  };

  const arrowBtn =
    'p-1.5 rounded-lg bg-slate-200/70 dark:bg-white/5 hover:bg-slate-300/70 dark:hover:bg-white/15 disabled:opacity-25 disabled:cursor-not-allowed text-slate-600 dark:text-slate-300 cursor-pointer transition';

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar resumo"
      subtitle="Escolha quais cards aparecem e em que ordem"
      maxWidth="md"
    >
      <div className="space-y-5">
        {(['main', 'side'] as DashboardColumn[]).map((column) => (
          <section key={column} className="space-y-2">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-xs font-extrabold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {COLUMN_TITLES[column].title}
              </h4>
              <span className="text-[11px] text-slate-400">{COLUMN_TITLES[column].hint}</span>
            </div>
            <div className="space-y-1.5">
              {draft[column].map((item, index) => {
                const meta = DASHBOARD_CARDS[item.id];
                return (
                  <div
                    key={item.id}
                    className={`p-2.5 pl-3 rounded-xl border flex items-center justify-between gap-3 transition ${
                      item.visible
                        ? 'bg-slate-100 dark:bg-black/20 border-slate-200 dark:border-white/10'
                        : 'bg-transparent border-dashed border-slate-300 dark:border-white/15'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggle(column, index)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        role="switch"
                        aria-checked={item.visible}
                        className={`relative w-9 h-5 rounded-full shrink-0 transition-colors ${
                          item.visible ? 'bg-[#1877F2]' : 'bg-slate-300 dark:bg-white/15'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                            item.visible ? 'translate-x-4' : ''
                          }`}
                        />
                      </span>
                      <span className={`min-w-0 ${item.visible ? '' : 'opacity-55'}`}>
                        <span className="block text-sm font-bold text-slate-900 dark:text-white truncate">
                          {meta.label}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {meta.description}
                        </span>
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => move(column, index, -1)}
                        className={arrowBtn}
                        title="Mover para cima"
                      >
                        <ChevronUp size={15} />
                      </button>
                      <button
                        type="button"
                        disabled={index === draft[column].length - 1}
                        onClick={() => move(column, index, 1)}
                        className={arrowBtn}
                        title="Mover para baixo"
                      >
                        <ChevronDown size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={() => setDraft(getDefaultDashboardLayout())}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={13} /> Restaurar padrão
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
              className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Check size={14} /> Salvar
            </button>
          </div>
        </div>
      </div>
    </AppModal>
  );
}
