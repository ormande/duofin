import { useEffect, useMemo, useState } from 'react';
import { addMonths, endOfMonth, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { CalendarDays, ChevronLeft, ChevronRight, Minus, TrendingDown, TrendingUp } from 'lucide-react';
import { GlobalViewFilter, WorkspaceData } from '../types/finance';
import { formatCurrency } from '../lib/financeUtils';
import {
  collectExpenses,
  countDays,
  lastCompleteMonths,
  PeriodComparison,
  quickComparisons,
  STATS_DATE_REF_LABEL,
  StatsDateRef,
  StatsFilters,
  sumBetween,
  WEEKDAY_GROUPS,
} from '../lib/expenseStats';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';

interface StatisticsModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  viewFilter: GlobalViewFilter;
  /** Mês aberto em Transações: ponto de partida do bloco "Despesas do mês". */
  selectedMonth: string;
}

const PREFS_KEY = 'kofre_stats_prefs';
const NO_FILTERS: StatsFilters = { ignoreFixed: false, ignoreInstallments: false };

interface Prefs {
  dateRef: StatsDateRef;
  historyMonths: number;
}

function loadPrefs(): Prefs {
  try {
    const raw = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
    return {
      dateRef: ['registration', 'due', 'paid'].includes(raw.dateRef) ? raw.dateRef : 'paid',
      historyMonths: [3, 6, 12].includes(raw.historyMonths) ? raw.historyMonths : 3,
    };
  } catch {
    return { dateRef: 'paid', historyMonths: 3 };
  }
}

const d = (date: Date) => format(date, 'dd/MM/yyyy');
const range = (from: Date, to: Date) => (d(from) === d(to) ? d(from) : `${d(from)} a ${d(to)}`);
const monthName = (month: string) => {
  const s = format(parseISO(`${month}-01`), 'MMMM yyyy', { locale: ptBR });
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const card = 'rounded-3xl bg-slate-50 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/5 p-5';
const sectionTitle = 'text-xs font-bold uppercase tracking-wide text-slate-400 mb-3';

/** Comparação rápida (Hoje, Ontem, Esta semana, Este mês) com barras dos dois períodos. */
function ComparisonCard({ c }: { c: PeriodComparison }) {
  const max = Math.max(c.current.total, c.previous.total, 1);
  const diff = c.current.total - c.previous.total;
  const pct = c.previous.total > 0 ? Math.abs(diff / c.previous.total) * 100 : null;
  const bar = (value: number, color: string) => (
    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
      <div className="h-full rounded-full transition-all" style={{ width: `${(value / max) * 100}%`, background: color }} />
    </div>
  );
  return (
    <div className={card}>
      <div className="text-sm font-bold text-slate-900 dark:text-white">{c.label}</div>
      <div className="text-[11px] text-slate-400">{range(c.current.from, c.current.to)}</div>
      <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">{formatCurrency(c.current.total)}</div>
      <div className="text-xs text-slate-500 dark:text-slate-400">
        Anterior ({range(c.previous.from, c.previous.to)}): {formatCurrency(c.previous.total)}
      </div>
      <div className="mt-3 space-y-1.5">
        {bar(c.current.total, '#1877F2')}
        {bar(c.previous.total, '#94A3B8')}
      </div>
      <div
        className={`mt-3 flex items-center gap-1.5 text-xs font-bold ${
          diff > 0 ? 'text-[#D94332]' : diff < 0 ? 'text-[#109868]' : 'text-slate-500'
        }`}
      >
        {diff > 0 ? <TrendingUp size={14} /> : diff < 0 ? <TrendingDown size={14} /> : <Minus size={14} />}
        {diff === 0
          ? 'Mesmo valor do período anterior'
          : `${formatCurrency(Math.abs(diff))} a ${diff > 0 ? 'mais' : 'menos'}${pct !== null ? ` (${pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%)` : ''}`}
      </div>
    </div>
  );
}

function FilterChips({ value, onChange }: { value: StatsFilters; onChange: (v: StatsFilters) => void }) {
  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-semibold border cursor-pointer transition ${
      active
        ? 'bg-[#1877F2]/10 border-[#1877F2]/40 text-[#1877F2]'
        : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
    }`;
  return (
    <div className="flex flex-wrap gap-2 pt-3 mt-3 border-t border-slate-200 dark:border-white/10">
      <button type="button" className={chip(value.ignoreFixed)} onClick={() => onChange({ ...value, ignoreFixed: !value.ignoreFixed })}>
        Ignorar despesas fixas
      </button>
      <button
        type="button"
        className={chip(value.ignoreInstallments)}
        onClick={() => onChange({ ...value, ignoreInstallments: !value.ignoreInstallments })}
      >
        Ignorar despesas parceladas
      </button>
    </div>
  );
}

function Metric({ label, value, align = 'left' }: { label: string; value: string; align?: 'left' | 'right' | 'center' }) {
  return (
    <div className={align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : ''}>
      <div className="text-[11px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-base font-bold tabular-nums text-slate-900 dark:text-white">{value}</div>
    </div>
  );
}

/** Estatísticas de despesas: comparações rápidas, mês escolhido, histórico e dias da semana. */
export function StatisticsModal({ isOpen, onClose, workspace, viewFilter, selectedMonth }: StatisticsModalProps) {
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const [month, setMonth] = useState(selectedMonth);
  const [monthFilters, setMonthFilters] = useState<StatsFilters>(NO_FILTERS);
  const [historyFilters, setHistoryFilters] = useState<StatsFilters>(NO_FILTERS);
  const [weekdayGroup, setWeekdayGroup] = useState('weekend');
  const [weekdayFilters, setWeekdayFilters] = useState<StatsFilters>(NO_FILTERS);

  useEffect(() => {
    if (isOpen) setMonth(selectedMonth);
  }, [isOpen, selectedMonth]);

  const updatePrefs = (next: Partial<Prefs>) => {
    const merged = { ...prefs, ...next };
    setPrefs(merged);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(merged));
    } catch {
      // sem armazenamento: vale só nesta sessão
    }
  };

  const today = useMemo(() => new Date(new Date().toDateString()), [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps
  const collect = (filters: StatsFilters) => collectExpenses(workspace.transactions, viewFilter, prefs.dateRef, filters);

  const comparisons = useMemo(
    () => (isOpen ? quickComparisons(collect(NO_FILTERS), today) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen, workspace.transactions, viewFilter, prefs.dateRef, today]
  );

  // Mês escolhido
  const monthStart = parseISO(`${month}-01`);
  const monthEnd = endOfMonth(monthStart);
  const monthEntries = useMemo(
    () => (isOpen ? collect(monthFilters) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen, workspace.transactions, viewFilter, prefs.dateRef, monthFilters]
  );
  const monthTotal = sumBetween(monthEntries, monthStart, monthEnd);
  const monthDays = countDays(monthStart, monthEnd);

  // Histórico (meses completos antes do mês escolhido)
  const historyEntries = useMemo(
    () => (isOpen ? collect(historyFilters) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen, workspace.transactions, viewFilter, prefs.dateRef, historyFilters]
  );
  const history = lastCompleteMonths(historyEntries, month, prefs.historyMonths);
  const historyStart = parseISO(`${history[0].month}-01`);
  const historyEnd = endOfMonth(parseISO(`${history[history.length - 1].month}-01`));
  const historyTotal = history.reduce((sum, m) => sum + m.total, 0);
  const historyDays = countDays(historyStart, historyEnd);
  const maxMonth = history.reduce((a, b) => (b.total > a.total ? b : a));
  const minMonth = history.reduce((a, b) => (b.total < a.total ? b : a));

  // Por dias da semana (no mês escolhido)
  const group = WEEKDAY_GROUPS.find((g) => g.value === weekdayGroup) || WEEKDAY_GROUPS[0];
  const weekdayEntries = useMemo(
    () => (isOpen ? collect(weekdayFilters) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isOpen, workspace.transactions, viewFilter, prefs.dateRef, weekdayFilters]
  );
  const weekdayTotal = sumBetween(weekdayEntries, monthStart, monthEnd, group.days);
  const weekdayDays = countDays(monthStart, monthEnd, group.days);

  const refButton = (
    <AppSelect
      value={prefs.dateRef}
      onChange={(v) => updatePrefs({ dateRef: v as StatsDateRef })}
      options={(Object.keys(STATS_DATE_REF_LABEL) as StatsDateRef[]).map((k) => ({
        value: k,
        label: STATS_DATE_REF_LABEL[k],
      }))}
      minMenuWidth={160}
      align="right"
    />
  );

  const stepBtn =
    'w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer transition';

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Estatísticas"
      subtitle={`Despesas · Referência: ${STATS_DATE_REF_LABEL[prefs.dateRef]}`}
      maxWidth="3xl"
      headerRight={
        <div className="flex items-center gap-1.5 text-xs text-slate-500">
          <CalendarDays size={15} className="text-[#1877F2]" />
          <div className="w-32">{refButton}</div>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {comparisons.map((c) => (
            <ComparisonCard key={c.label} c={c} />
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          {/* Coluna: mês escolhido */}
          <div className="space-y-3">
            <div className={sectionTitle}>Despesas do mês</div>
            <div className="flex items-center justify-between rounded-full bg-slate-100 dark:bg-black/20 py-1.5 px-2">
              <button type="button" className={stepBtn} onClick={() => setMonth(format(addMonths(monthStart, -1), 'yyyy-MM'))} title="Mês anterior">
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                className="text-sm font-bold text-slate-900 dark:text-white cursor-pointer"
                onClick={() => setMonth(selectedMonth)}
                title="Voltar ao mês aberto"
              >
                {monthName(month)}
              </button>
              <button type="button" className={stepBtn} onClick={() => setMonth(format(addMonths(monthStart, 1), 'yyyy-MM'))} title="Próximo mês">
                <ChevronRight size={18} />
              </button>
            </div>

            <div className={card}>
              <div className="text-sm font-bold text-slate-900 dark:text-white">Total de despesas</div>
              <div className="text-2xl font-bold tabular-nums text-[#D94332]">{formatCurrency(monthTotal)}</div>
              <div className="text-[11px] text-slate-400">{range(monthStart, monthEnd)}</div>
              <div className="mt-3 rounded-2xl bg-white dark:bg-black/20 p-3 flex justify-between">
                <Metric label="Média diária" value={formatCurrency(monthTotal / monthDays)} />
                <Metric label="Dias considerados" value={String(monthDays)} align="right" />
              </div>
              <FilterChips value={monthFilters} onChange={setMonthFilters} />
            </div>

            <div className={card}>
              <div className="text-sm font-bold text-slate-900 dark:text-white mb-2">Por dias da semana</div>
              <AppSelect
                value={weekdayGroup}
                onChange={setWeekdayGroup}
                options={WEEKDAY_GROUPS.map((g) => ({ value: g.value, label: g.label }))}
              />
              <div className="mt-3 text-2xl font-bold tabular-nums text-[#D94332]">{formatCurrency(weekdayTotal)}</div>
              <div className="text-[11px] text-slate-400">
                {group.label} de {monthName(month).toLowerCase()}
              </div>
              <div className="mt-3 rounded-2xl bg-white dark:bg-black/20 p-3 flex justify-between">
                <Metric label="Média por dia" value={formatCurrency(weekdayDays ? weekdayTotal / weekdayDays : 0)} />
                <Metric label="Dias considerados" value={String(weekdayDays)} align="right" />
              </div>
              <FilterChips value={weekdayFilters} onChange={setWeekdayFilters} />
            </div>
          </div>

          {/* Coluna: histórico */}
          <div className="space-y-3">
            <div className={sectionTitle}>Histórico de despesas</div>
            <div className="flex gap-1 rounded-full bg-slate-100 dark:bg-black/20 p-1">
              {[3, 6, 12].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => updatePrefs({ historyMonths: n })}
                  className={`flex-1 py-2 rounded-full text-xs font-bold cursor-pointer transition ${
                    prefs.historyMonths === n ? 'bg-[#1877F2] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Últimos {n} meses
                </button>
              ))}
            </div>

            <div className={card}>
              <div className="text-sm font-bold text-slate-900 dark:text-white">Total de despesas</div>
              <div className="text-2xl font-bold tabular-nums text-[#D94332]">{formatCurrency(historyTotal)}</div>
              <div className="text-[11px] text-slate-400">{range(historyStart, historyEnd)} · meses completos antes de {monthName(month).toLowerCase()}</div>
              <div className="mt-3 rounded-2xl bg-white dark:bg-black/20 p-3 grid grid-cols-3 gap-2">
                <Metric label="Média diária" value={formatCurrency(historyTotal / historyDays)} />
                <Metric label="Média mensal" value={formatCurrency(historyTotal / history.length)} align="center" />
                <Metric label="Dias" value={String(historyDays)} align="right" />
              </div>

              {/* Barras por mês, com maior e menor destacados */}
              <div className="mt-4 space-y-2">
                {history.map((m) => {
                  const max = maxMonth.total || 1;
                  const tag = historyTotal > 0 && m === maxMonth ? 'maior' : historyTotal > 0 && m === minMonth ? 'menor' : null;
                  return (
                    <div key={m.month}>
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-600 dark:text-slate-300">
                          {monthName(m.month)}
                          {tag && (
                            <span
                              className={`ml-1.5 text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                tag === 'maior' ? 'bg-[#D94332]/10 text-[#D94332]' : 'bg-[#109868]/10 text-[#109868]'
                              }`}
                            >
                              {tag}
                            </span>
                          )}
                        </span>
                        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">{formatCurrency(m.total)}</span>
                      </div>
                      <div className="mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-[#D94332]/80" style={{ width: `${(m.total / max) * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
              <FilterChips value={historyFilters} onChange={setHistoryFilters} />
            </div>
          </div>
        </div>
      </div>
    </AppModal>
  );
}
