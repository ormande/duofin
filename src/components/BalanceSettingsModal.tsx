import { useEffect, useState } from 'react';
import { ArrowDownUp, Info, Landmark } from 'lucide-react';
import { BalancePrefs, DEFAULT_BALANCE_PREFS } from '../lib/balancePrefs';
import { AppModal } from './ui/AppModal';
import { AppCheckbox } from './ui/AppCheckbox';

interface BalanceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  prefs: BalancePrefs;
  onSave: (prefs: BalancePrefs) => void;
  hasBudgets: boolean;
}

/** "Configurar saldo": o que o card de Balanço do Resumo mostra e como calcula o previsto. */
export function BalanceSettingsModal({ isOpen, onClose, prefs, onSave, hasBudgets }: BalanceSettingsModalProps) {
  const [draft, setDraft] = useState(prefs);
  useEffect(() => {
    if (isOpen) setDraft(prefs);
  }, [isOpen, prefs]);

  const set = (patch: Partial<BalancePrefs>) => setDraft((d) => ({ ...d, ...patch }));
  const segBtn = (active: boolean) =>
    `flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold border cursor-pointer transition ${
      active
        ? 'bg-[#1877F2]/10 border-[#1877F2]/50 text-[#1877F2] dark:text-[#60A5FA]'
        : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
    }`;
  const radio = (active: boolean) =>
    `w-4 h-4 rounded-full ring-2 ring-inset flex items-center justify-center shrink-0 ${
      active ? 'ring-[#1877F2]' : 'ring-slate-400 dark:ring-slate-500'
    }`;

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Configurar saldo"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={() => {
            onSave(draft);
            onClose();
          }}
          className="px-4 py-1.5 rounded-full bg-[#1877F2] hover:bg-[#1466d8] text-white text-sm font-bold cursor-pointer transition"
        >
          Salvar
        </button>
      }
    >
      <div className="space-y-5">
        <div className="space-y-3">
          <AppCheckbox
            checked={draft.considerInitial}
            onChange={(v) => set({ considerInitial: v })}
            label="Considerar saldo inicial"
            description="Desmarcado, o card mostra só o que entrou e saiu no mês."
          />
          <AppCheckbox
            checked={draft.accumulateFuture}
            onChange={(v) => set({ accumulateFuture: v })}
            label="Acumular saldo na navegação futura"
            description="Em meses futuros, soma as pendências dos meses do meio. Desmarcado, parte do saldo de hoje."
          />
        </div>

        <div>
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">Valores exibidos no saldo</div>
          <div className="flex gap-2">
            <button type="button" className={segBtn(draft.display === 'balances')} onClick={() => set({ display: 'balances' })}>
              <Landmark size={14} />
              Saldo inicial e previsto
            </button>
            <button type="button" className={segBtn(draft.display === 'flow')} onClick={() => set({ display: 'flow' })}>
              <ArrowDownUp size={14} />
              Entrada e saída
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 space-y-3">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">Orçamentos</div>
          <AppCheckbox
            checked={draft.budgetsInProjected}
            onChange={(v) => set({ budgetsInProjected: v })}
            label="Orçamentos de despesas no saldo previsto"
            description={
              hasBudgets
                ? 'Deduz do previsto o que os orçamentos ainda reservam no mês.'
                : 'Você ainda não tem orçamentos; a opção vale quando criar um.'
            }
          />
          <div className={`space-y-1 pt-1 ${draft.budgetsInProjected ? '' : 'opacity-40 pointer-events-none'}`}>
            <div className="text-[11px] text-slate-400 mb-1">Cálculo do saldo previsto com orçamentos</div>
            {(
              [
                ['total', 'Deduz o saldo total dos orçamentos'],
                ['available', 'Deduz apenas orçamentos com saldo disponível'],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => set({ budgetMode: value })}
                className="w-full flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer text-left"
              >
                <span className={radio(draft.budgetMode === value)}>
                  {draft.budgetMode === value && <span className="w-2 h-2 rounded-full bg-[#1877F2]" />}
                </span>
                <span className="text-sm text-slate-800 dark:text-slate-100">{label}</span>
              </button>
            ))}
            <div className="flex gap-2 rounded-xl bg-[#1877F2]/10 px-3 py-2.5 text-xs text-slate-600 dark:text-slate-300">
              <Info size={14} className="text-[#1877F2] shrink-0 mt-0.5" />
              {draft.budgetMode === 'available'
                ? 'Orçamentos estourados são ignorados. Só deduzimos o que ainda tem saldo disponível.'
                : 'Soma limite menos gasto de todos: um orçamento estourado diminui o que é deduzido dos outros.'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setDraft({ ...DEFAULT_BALANCE_PREFS })}
          className="text-xs font-semibold text-[#1877F2] hover:underline cursor-pointer"
        >
          Restaurar padrão
        </button>
      </div>
    </AppModal>
  );
}
