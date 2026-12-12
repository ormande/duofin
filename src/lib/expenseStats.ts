// Estatísticas de despesas (tela "Estatísticas"): totais por período, médias e dias da semana.
import { addDays, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek, subMonths } from 'date-fns';
import { GlobalViewFilter, Transaction } from '../types/finance';
import { doesTransactionMatchView, getEffectiveTransactionAmount } from './financeUtils';

/** Data usada para contabilizar cada lançamento. */
export type StatsDateRef = 'registration' | 'due' | 'paid';

export interface StatsFilters {
  ignoreFixed: boolean;
  ignoreInstallments: boolean;
}

export interface ExpenseEntry {
  date: string; // YYYY-MM-DD
  amount: number;
}

export const STATS_DATE_REF_LABEL: Record<StatsDateRef, string> = {
  registration: 'Lançamento',
  due: 'Vencimento',
  paid: 'Efetivação',
};

export function statsDate(tx: Transaction, ref: StatsDateRef): string {
  if (ref === 'registration') return tx.purchaseDate || tx.registrationDate;
  if (ref === 'paid') return tx.paidDate || tx.dueDate;
  return tx.dueDate;
}

/** Despesas válidas (sem ignoradas e sem estornos), já com data de referência e valor do filtro. */
export function collectExpenses(
  transactions: Transaction[],
  viewFilter: GlobalViewFilter,
  ref: StatsDateRef,
  filters: StatsFilters = { ignoreFixed: false, ignoreInstallments: false }
): ExpenseEntry[] {
  const out: ExpenseEntry[] = [];
  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.isIgnored || tx.isRefund) continue;
    if (!doesTransactionMatchView(tx, viewFilter)) continue;
    if (filters.ignoreFixed && tx.recurrenceType === 'fixed') continue;
    if (filters.ignoreInstallments && tx.recurrenceType === 'installment') continue;
    out.push({ date: statsDate(tx, ref).slice(0, 10), amount: getEffectiveTransactionAmount(tx, viewFilter) });
  }
  return out;
}

const iso = (d: Date) => format(d, 'yyyy-MM-dd');

/** Soma das despesas entre duas datas (inclusive). Opcionalmente só em certos dias da semana (0 = domingo). */
export function sumBetween(entries: ExpenseEntry[], from: Date, to: Date, weekdays?: number[]): number {
  const a = iso(from);
  const b = iso(to);
  let total = 0;
  for (const e of entries) {
    if (e.date < a || e.date > b) continue;
    if (weekdays && !weekdays.includes(parseISO(e.date).getDay())) continue;
    total += e.amount;
  }
  return total;
}

/** Quantos dias do intervalo caem nos dias da semana escolhidos. */
export function countDays(from: Date, to: Date, weekdays?: number[]): number {
  const total = differenceInCalendarDays(to, from) + 1;
  if (!weekdays) return Math.max(total, 0);
  let n = 0;
  for (let i = 0; i < total; i++) if (weekdays.includes(addDays(from, i).getDay())) n++;
  return n;
}

export interface PeriodComparison {
  label: string;
  current: { from: Date; to: Date; total: number };
  previous: { from: Date; to: Date; total: number };
}

/** Hoje, ontem, esta semana e este mês, cada um contra o período equivalente anterior. */
export function quickComparisons(entries: ExpenseEntry[], today: Date): PeriodComparison[] {
  const period = (label: string, from: Date, to: Date, prevFrom: Date, prevTo: Date): PeriodComparison => ({
    label,
    current: { from, to, total: sumBetween(entries, from, to) },
    previous: { from: prevFrom, to: prevTo, total: sumBetween(entries, prevFrom, prevTo) },
  });
  const yesterday = addDays(today, -1);
  const weekStart = startOfWeek(today, { weekStartsOn: 0 });
  const monthStart = startOfMonth(today);
  const prevMonthStart = subMonths(monthStart, 1);
  // Mesmo trecho do mês anterior (dia 1 até o mesmo dia, limitado ao fim do mês).
  const prevMonthEnd = new Date(Math.min(subMonths(today, 1).getTime(), endOfMonth(prevMonthStart).getTime()));
  return [
    period('Hoje', today, today, addDays(today, -7), addDays(today, -7)),
    period('Ontem', yesterday, yesterday, addDays(yesterday, -7), addDays(yesterday, -7)),
    period('Esta semana', weekStart, today, addDays(weekStart, -7), addDays(today, -7)),
    period('Este mês', monthStart, today, prevMonthStart, prevMonthEnd),
  ];
}

export interface MonthTotal {
  month: string; // YYYY-MM
  total: number;
}

/** Total por mês dos `count` meses completos antes de `currentMonth`. */
export function lastCompleteMonths(entries: ExpenseEntry[], currentMonth: string, count: number): MonthTotal[] {
  const base = parseISO(`${currentMonth}-01`);
  return Array.from({ length: count }, (_, i) => {
    const start = subMonths(base, count - i);
    return { month: format(start, 'yyyy-MM'), total: sumBetween(entries, start, endOfMonth(start)) };
  });
}

/** Grupos de dias da semana do bloco "Por dias da semana". */
export const WEEKDAY_GROUPS: { value: string; label: string; days: number[] }[] = [
  { value: 'weekend', label: 'Finais de semana', days: [0, 6] },
  { value: 'weekdays', label: 'Dias úteis', days: [1, 2, 3, 4, 5] },
  { value: '0', label: 'Domingos', days: [0] },
  { value: '1', label: 'Segundas-feiras', days: [1] },
  { value: '2', label: 'Terças-feiras', days: [2] },
  { value: '3', label: 'Quartas-feiras', days: [3] },
  { value: '4', label: 'Quintas-feiras', days: [4] },
  { value: '5', label: 'Sextas-feiras', days: [5] },
  { value: '6', label: 'Sábados', days: [6] },
];
