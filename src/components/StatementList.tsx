import React, { useMemo } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { EyeOff } from 'lucide-react';
import { formatCurrency } from '../lib/financeUtils';
import { StatementPrefs } from '../lib/statementPrefs';

export interface StatementItem {
  key: string;
  /** YYYY-MM-DD */
  date: string;
  label: string;
  sublabel?: string;
  /** Valor exibido, com sinal (entrada +, saída −; transferência 0 = neutra). */
  amount: number;
  /** Quanto o lançamento move o saldo das contas consideradas. */
  effect: number;
  /** Movimento entre contas consideradas: mostra o valor em cinza, sem sinal. */
  neutral?: boolean;
  pending: boolean;
  ignored?: boolean;
  category?: { label: string; color: string };
  avatar: React.ReactNode;
  onClick?: () => void;
}

interface StatementListProps {
  items: StatementItem[];
  initialBalance: number;
  prefs: StatementPrefs;
  /** Com busca ativa a lista mostra só parte do mês: os saldos ficariam errados, então somem. */
  hideBalances?: boolean;
}

const money = (v: number) => formatCurrency(v);

export interface StatementDay {
  date: string;
  items: StatementItem[];
  /** Saldo ao fim do dia. */
  balance: number;
  income: number;
  expense: number;
}

/** Dias em ordem cronológica, com entradas, saídas e o saldo corrido ao fim de cada um. */
export function buildStatementDays(
  items: StatementItem[],
  initialBalance: number,
  prefs: Pick<StatementPrefs, 'includeInitialBalance'>
): StatementDay[] {
  const byDay = new Map<string, StatementItem[]>();
  for (const item of items) {
    const key = item.date.slice(0, 10);
    byDay.set(key, [...(byDay.get(key) || []), item]);
  }
  let running = prefs.includeInitialBalance ? initialBalance : 0;
  return [...byDay.keys()].sort().map((date) => {
    const list = byDay.get(date)!;
    running += list.reduce((sum, i) => sum + i.effect, 0);
    const income = list.reduce((sum, i) => sum + (!i.ignored && !i.neutral && i.amount > 0 ? i.amount : 0), 0);
    const expense = list.reduce((sum, i) => sum + (!i.ignored && !i.neutral && i.amount < 0 ? -i.amount : 0), 0);
    return { date, items: list, balance: Number(running.toFixed(2)), income, expense };
  });
}

/** Extrato agrupado por dia, com o saldo ao fim de cada dia. */
export function StatementList({ items, initialBalance, prefs, hideBalances = false }: StatementListProps) {
  const days = useMemo(() => {
    const ascending = buildStatementDays(items, initialBalance, prefs).map((day) => ({
      ...day,
      items: [...day.items].sort((a, b) =>
        prefs.alphaWithinDay ? a.label.localeCompare(b.label, 'pt-BR') : Math.abs(b.amount) - Math.abs(a.amount)
      ),
    }));
    return prefs.dateDesc ? ascending.reverse() : ascending;
  }, [items, initialBalance, prefs]);

  const balanceColor = (v: number) => (v < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]');

  return (
    <div className="divide-y divide-slate-100 dark:divide-white/5">
      {prefs.includeInitialBalance && !hideBalances && (
        <div className="flex items-center justify-between px-5 py-3 text-xs text-slate-500 dark:text-slate-400">
          <span>Saldo inicial do mês</span>
          <span className={`font-bold tabular-nums ${balanceColor(initialBalance)}`}>{money(initialBalance)}</span>
        </div>
      )}
      {days.map((day) => {
        const date = parseISO(day.date);
        return (
          <section key={day.date}>
            <div className="flex items-center justify-between gap-3 px-5 py-2.5 bg-slate-50 dark:bg-white/[0.03]">
              <span className="text-sm font-bold text-[#1877F2] dark:text-[#60A5FA]">
                {format(date, 'dd')} • {format(date, 'EEEE', { locale: ptBR })}
              </span>
              <span className="flex items-center gap-3 text-xs tabular-nums">
                {prefs.showDailyIncome && day.income > 0 && <span className="text-[#109868] font-semibold">+{money(day.income)}</span>}
                {prefs.showDailyExpense && day.expense > 0 && <span className="text-[#D94332] font-semibold">-{money(day.expense)}</span>}
              </span>
            </div>
            {day.items.map((item) => (
              <div
                key={item.key}
                onClick={item.onClick}
                className={`flex items-center gap-3 px-5 py-3 transition ${
                  item.onClick ? 'cursor-pointer hover:bg-slate-100/70 dark:hover:bg-white/[0.04]' : ''
                } ${item.ignored ? 'opacity-60' : ''}`}
              >
                <span className="shrink-0">{item.avatar}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">{item.label}</span>
                    {item.ignored && <EyeOff size={13} className="text-slate-400 shrink-0" />}
                    {item.pending && (
                      <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#F0B400]/15 text-[#B8860B] dark:text-[#F0B400]">
                        pendente
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 min-w-0">
                    {item.sublabel && <span className="text-xs text-slate-500 dark:text-slate-400 truncate">{item.sublabel}</span>}
                    {prefs.showCategories && item.category && (
                      <span
                        className="text-[10px] font-semibold px-2 py-0.5 rounded-full truncate"
                        style={{ background: `${item.category.color}22`, color: item.category.color }}
                      >
                        {item.category.label}
                      </span>
                    )}
                  </div>
                </div>
                <span
                  className={`text-sm font-bold tabular-nums whitespace-nowrap ${
                    item.neutral
                      ? 'text-slate-500 dark:text-slate-400'
                      : item.amount > 0
                        ? 'text-[#109868]'
                        : item.amount < 0
                          ? 'text-[#D94332]'
                          : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {item.neutral ? money(Math.abs(item.amount)) : `${item.amount > 0 ? '+' : ''}${money(item.amount)}`}
                </span>
              </div>
            ))}
            {!hideBalances && (
              <div className="flex items-center justify-between px-5 py-2.5">
                <span className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                  <span className="w-2 h-2 rounded-full bg-[#1877F2] ml-3" />
                  Saldo
                </span>
                <span className={`text-sm font-bold tabular-nums ${balanceColor(day.balance)}`}>{money(day.balance)}</span>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
