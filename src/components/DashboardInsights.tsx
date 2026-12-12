import React from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { format, getDaysInMonth, parseISO, subMonths } from 'date-fns';
import { GlobalViewFilter, Transaction, WorkspaceData } from '../types/finance';
import { formatCurrency, getEffectiveTransactionAmount } from '../lib/financeUtils';
import { Lightbulb, ThumbsUp, AlertTriangle } from 'lucide-react';
import { groupByRecurrence, RecurrenceDonut } from './ui/RecurrenceDonut';

interface DashboardInsightsProps {
  /** Qual card renderizar: evolução (coluna principal), recorrência ou saúde (lateral). */
  section: 'evolution' | 'recurrence' | 'health';
  workspace: WorkspaceData;
  selectedMonth: string;
  viewFilter: GlobalViewFilter;
  /** Despesas/receitas do mês já filtradas pela visão (mesma base do resto do resumo). */
  monthTransactions: Transaction[];
  /** Mês de referência de um lançamento (mesma regra do resumo). */
  spendingMonthOf: (tx: Transaction) => string;
  /** Data (YYYY-MM-DD) usada para posicionar o gasto no dia. */
  spendingDayOf: (tx: Transaction) => string;
  doesMatchView: (tx: Transaction) => boolean;
  totalMonthIncome: number;
  totalMonthExpense: number;
  totalCurrentBalance: number;
  pendingTotal: number;
  cardsUsedLimit: number;
  cardsTotalLimit: number;
  displayMoney: (val: number) => string;
  onNavigateTab: (tab: string) => void;
}

const tooltipStyle = {
  contentStyle: {
    backgroundColor: 'var(--bg-elevated)',
    border: 'none',
    boxShadow: 'var(--shadow-modal)',
    borderRadius: '12px',
    color: 'var(--text-primary)',
    fontSize: '12px',
  },
  itemStyle: { color: 'var(--text-primary)' },
  labelStyle: { color: 'var(--text-primary)' },
};

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
/** 100 quando value <= good, 0 quando value >= bad, linear entre os dois. */
const scoreLowerIsBetter = (value: number, good: number, bad: number) =>
  clamp(((bad - value) / (bad - good)) * 100);


type Dimension = {
  key: string;
  label: string;
  score: number | null;
  hint: string;
};

function healthLabel(score: number) {
  if (score >= 80) return { text: 'Ótima', color: '#109868' };
  if (score >= 60) return { text: 'Boa', color: '#1877F2' };
  if (score >= 40) return { text: 'Regular', color: '#D97706' };
  return { text: 'Atenção', color: '#D94332' };
}

/** Meia-lua de 0 a 100 com a nota no centro. */
function ScoreGauge({ score, color }: { score: number; color: string }) {
  const r = 42;
  const len = Math.PI * r;
  return (
    <div className="relative w-28 h-[4.5rem] shrink-0">
      <svg viewBox="0 0 100 56" className="w-full h-full">
        <path d="M8 50a42 42 0 0 1 84 0" fill="none" stroke="var(--bg-track)" strokeWidth="9" strokeLinecap="round" />
        <path
          d="M8 50a42 42 0 0 1 84 0"
          fill="none"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={`${(score / 100) * len} ${len}`}
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-x-0 bottom-0 flex flex-col items-center leading-none">
        <span className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">{score}</span>
        <span className="text-[10px] text-slate-400 mt-0.5">de 100</span>
      </div>
    </div>
  );
}

export function DashboardInsights({
  section,
  workspace,
  selectedMonth,
  viewFilter,
  monthTransactions,
  spendingMonthOf,
  spendingDayOf,
  doesMatchView,
  totalMonthIncome,
  totalMonthExpense,
  totalCurrentBalance,
  pendingTotal,
  cardsUsedLimit,
  cardsTotalLimit,
  displayMoney,
  onNavigateTab,
}: DashboardInsightsProps) {
  const monthExpenses = monthTransactions.filter((tx) => tx.type === 'expense' && !tx.isIgnored);

  // ---------- Evolução das despesas (gasto diário + acumulado) ----------
  const evolutionData = React.useMemo(() => {
    const days = getDaysInMonth(parseISO(`${selectedMonth}-01`));
    const daily = Array.from({ length: days }, () => 0);
    for (const tx of monthExpenses) {
      const date = spendingDayOf(tx);
      const day = date.slice(0, 7) === selectedMonth ? Number(date.slice(8, 10)) : 1;
      daily[Math.min(days, Math.max(1, day)) - 1] += getEffectiveTransactionAmount(tx, viewFilter);
    }
    const isCurrentMonth = selectedMonth === format(new Date(), 'yyyy-MM');
    const today = new Date().getDate();
    let acc = 0;
    return daily.map((value, idx) => {
      acc += value;
      const future = isCurrentMonth && idx + 1 > today;
      return {
        day: String(idx + 1).padStart(2, '0'),
        Gasto: Number(value.toFixed(2)),
        Acumulado: future && value === 0 ? null : Number(acc.toFixed(2)),
      };
    });
  }, [monthExpenses, selectedMonth, viewFilter, spendingDayOf]);

  const biggestDay = evolutionData.reduce((best, d) => (d.Gasto > best.Gasto ? d : best), evolutionData[0]);
  const daysWithSpending = evolutionData.filter((d) => d.Gasto > 0).length;

  // ---------- Despesas por recorrência ----------
  const recurrenceData = groupByRecurrence(monthExpenses, (tx) => getEffectiveTransactionAmount(tx, viewFilter));
  const recurrenceTotal = recurrenceData.reduce((s, g) => s + g.amount, 0);
  const committedAmount = recurrenceData
    .filter((g) => g.key !== 'single')
    .reduce((s, g) => s + g.amount, 0);

  // ---------- Saúde financeira ----------
  const avgMonthlyExpense = React.useMemo(() => {
    const base = parseISO(`${selectedMonth}-01`);
    const months = [1, 2, 3].map((i) => format(subMonths(base, i), 'yyyy-MM'));
    const totals = months.map((m) =>
      workspace.transactions
        .filter((tx) => tx.type === 'expense' && !tx.isIgnored && doesMatchView(tx) && spendingMonthOf(tx) === m)
        .reduce((sum, tx) => sum + getEffectiveTransactionAmount(tx, viewFilter), 0)
    );
    const withData = totals.filter((t) => t > 0);
    if (withData.length === 0) return totalMonthExpense;
    return withData.reduce((a, b) => a + b, 0) / withData.length;
  }, [workspace.transactions, selectedMonth, viewFilter, doesMatchView, spendingMonthOf, totalMonthExpense]);

  const budgetResults = (workspace.budgets || []).map((budget) => {
    const spent = monthExpenses
      .filter((tx) => {
        if (budget.scopeType === 'card') return tx.cardId === budget.targetId;
        if (budget.scopeType === 'tag') return tx.tags?.includes(budget.targetId);
        if (tx.categoryId === budget.targetId || tx.subcategoryId === budget.targetId) return true;
        const cat = workspace.categories.find((c) => c.id === tx.categoryId);
        return cat?.parentId === budget.targetId;
      })
      .reduce((sum, tx) => sum + getEffectiveTransactionAmount(tx, viewFilter), 0);
    return spent <= budget.monthlyLimit;
  });

  const savingsRate = totalMonthIncome > 0 ? (totalMonthIncome - totalMonthExpense) / totalMonthIncome : null;
  const commitmentRate = totalMonthIncome > 0 ? committedAmount / totalMonthIncome : null;
  const creditUsage = cardsTotalLimit > 0 ? cardsUsedLimit / cardsTotalLimit : null;
  const reserveMonths = avgMonthlyExpense > 0 ? Math.max(0, totalCurrentBalance) / avgMonthlyExpense : null;

  const dimensions: Dimension[] = [
    {
      key: 'economia',
      label: 'Economia',
      score: savingsRate === null ? null : clamp((savingsRate / 0.2) * 100),
      hint: savingsRate === null
        ? 'Sem receitas no mês para avaliar.'
        : `Você guardou ${Math.round(savingsRate * 100)}% da renda do mês (meta: 20%).`,
    },
    {
      key: 'planejamento',
      label: 'Planejamento',
      score: budgetResults.length === 0 ? null : clamp((budgetResults.filter(Boolean).length / budgetResults.length) * 100),
      hint: budgetResults.length === 0
        ? 'Crie orçamentos para avaliar esta dimensão.'
        : `${budgetResults.filter(Boolean).length} de ${budgetResults.length} orçamentos dentro do limite.`,
    },
    {
      key: 'comprometimento',
      label: 'Comprometimento',
      score: commitmentRate === null ? null : scoreLowerIsBetter(commitmentRate, 0.3, 0.7),
      hint: commitmentRate === null
        ? 'Sem receitas no mês para avaliar.'
        : `${Math.round(commitmentRate * 100)}% da renda vai para despesas fixas e parcelas.`,
    },
    {
      key: 'reserva',
      label: 'Reserva',
      score: reserveMonths === null ? null : clamp((reserveMonths / 6) * 100),
      hint: reserveMonths === null
        ? 'Sem histórico de despesas para avaliar.'
        : `O saldo cobre ${reserveMonths.toFixed(1).replace('.', ',')} ${reserveMonths >= 0.95 && reserveMonths < 1.05 ? 'mês' : 'meses'} de despesas (meta: 6).`,
    },
    {
      key: 'credito',
      label: 'Crédito',
      score: creditUsage === null ? null : scoreLowerIsBetter(creditUsage, 0.3, 0.9),
      hint: creditUsage === null
        ? 'Cadastre um cartão para avaliar esta dimensão.'
        : `${Math.round(creditUsage * 100)}% do limite dos cartões está comprometido.`,
    },
  ];

  const evaluated = dimensions.filter((d) => d.score !== null) as (Dimension & { score: number })[];
  const healthScore = evaluated.length
    ? Math.round(evaluated.reduce((s, d) => s + d.score, 0) / evaluated.length)
    : 0;
  const health = healthLabel(healthScore);
  const radarData = dimensions.map((d) => ({ dimension: d.label, score: d.score ?? 0 }));
  const weakest = [...evaluated].sort((a, b) => a.score - b.score)[0];

  const highlight = (() => {
    if (pendingTotal > 0 && pendingTotal > totalCurrentBalance) {
      return {
        tone: 'warning' as const,
        title: 'Disponibilidade de curto prazo',
        text: `${displayMoney(Math.max(0, totalCurrentBalance))} disponíveis para ${displayMoney(pendingTotal)} em compromissos pendentes. O saldo atual pode não cobrir o período.`,
      };
    }
    if (weakest && weakest.score < 60) {
      return { tone: 'warning' as const, title: `Ponto de atenção: ${weakest.label}`, text: weakest.hint };
    }
    if (evaluated.length > 0) {
      const best = [...evaluated].sort((a, b) => b.score - a.score)[0];
      return { tone: 'good' as const, title: `Destaque positivo: ${best.label}`, text: best.hint };
    }
    return {
      tone: 'info' as const,
      title: 'Ainda sem dados suficientes',
      text: 'Lance receitas e despesas do mês para calcular sua saúde financeira.',
    };
  })();

  const highlightColor = highlight.tone === 'warning' ? '#D97706' : highlight.tone === 'good' ? '#109868' : '#1877F2';
  const HighlightIcon = highlight.tone === 'warning' ? AlertTriangle : highlight.tone === 'good' ? ThumbsUp : Lightbulb;

  if (section === 'health') {
    return (
      <div className="mf-card rounded-2xl p-5 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">Saúde financeira</h3>
          <span className="text-[11px] text-slate-400">{evaluated.length} de 5 avaliadas</span>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-slate-100 dark:bg-black/20 px-3 py-2.5">
          <ScoreGauge score={healthScore} color={health.color} />
          <div className="min-w-0">
            <span
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold"
              style={{ backgroundColor: `${health.color}22`, color: health.color }}
            >
              <ThumbsUp size={11} /> {evaluated.length ? health.text : 'Sem dados'}
            </span>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">Média das dimensões avaliadas no mês.</p>
          </div>
        </div>

        <div className="h-52 -mx-2">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={radarData} outerRadius="68%">
              <PolarGrid stroke="rgba(148, 163, 184, 0.3)" />
              <PolarAngleAxis dataKey="dimension" tick={{ fill: '#64748B', fontSize: 10 }} />
              <Radar dataKey="score" stroke="#1877F2" strokeWidth={2} fill="#1877F2" fillOpacity={0.35} />
              <Tooltip
                {...tooltipStyle}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = dimensions.find((x) => x.label === payload[0].payload.dimension);
                  if (!d) return null;
                  return (
                    <div style={{ ...tooltipStyle.contentStyle, padding: '8px 10px', maxWidth: 220 }}>
                      <div style={{ fontWeight: 700 }}>{d.label}: {d.score === null ? 'não avaliada' : `${d.score} de 100`}</div>
                      <div style={{ opacity: 0.75, marginTop: 2 }}>{d.hint}</div>
                    </div>
                  );
                }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-start gap-3 rounded-2xl bg-slate-100 dark:bg-black/20 px-3 py-2.5">
          <div
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${highlightColor}22`, color: highlightColor }}
          >
            <HighlightIcon size={16} />
          </div>
          <div className="min-w-0">
            <span className="text-[10px] font-extrabold tracking-wider uppercase" style={{ color: highlightColor }}>Destaque</span>
            <div className="text-xs font-bold text-slate-800 dark:text-white">{highlight.title}</div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{highlight.text}</p>
          </div>
        </div>
      </div>
    );
  }

  if (section === 'recurrence') {
    return (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">Despesas por recorrência</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('transactions:expense')}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] cursor-pointer hover:underline"
          >
            Transações
          </button>
        </div>

        <RecurrenceDonut data={recurrenceData} displayMoney={displayMoney} />
      </div>
    );
  }

  return (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">Evolução das despesas</h3>
            <span className="text-xs text-slate-400">Gasto por dia e acumulado no mês</span>
          </div>
          <div className="flex items-center gap-3 text-xs font-bold shrink-0">
            <span className="flex items-center gap-1 text-[#D94332] whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-sm bg-[#D94332]" /> Diário
            </span>
            <span className="flex items-center gap-1 text-[#1877F2] dark:text-[#60A5FA] whitespace-nowrap">
              <span className="w-2.5 h-0.5 rounded-full bg-[#1877F2]" /> Acumulado
            </span>
          </div>
        </div>

        {monthExpenses.length === 0 ? (
          <div className="h-48 flex items-center justify-center text-xs text-slate-400">
            Nenhuma despesa registrada neste mês
          </div>
        ) : (
          <>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={evolutionData} margin={{ top: 6, right: 0, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.15)" vertical={false} />
                  <XAxis dataKey="day" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={14} />
                  <YAxis yAxisId="daily" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} width={46}
                    tickFormatter={(v) => (v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`)} />
                  <YAxis yAxisId="acc" orientation="right" tick={{ fill: '#64748B', fontSize: 10 }} axisLine={false} tickLine={false} width={46}
                    tickFormatter={(v) => (v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`)} />
                  <Tooltip
                    {...tooltipStyle}
                    labelFormatter={(d) => `Dia ${d}`}
                    formatter={(val: any) => formatCurrency(Number(val))}
                  />
                  <Bar yAxisId="daily" dataKey="Gasto" fill="#D94332" radius={[4, 4, 0, 0]} maxBarSize={14} />
                  <Line yAxisId="acc" type="monotone" dataKey="Acumulado" stroke="#1877F2" strokeWidth={2.5} dot={false} connectNulls={false} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
              <div className="rounded-xl bg-slate-100 dark:bg-black/20 px-3 py-2">
                <span className="text-slate-400 block">Maior gasto</span>
                <span className="font-extrabold text-slate-800 dark:text-white whitespace-nowrap">
                  {displayMoney(biggestDay.Gasto)} <span className="font-semibold text-slate-400">dia {biggestDay.day}</span>
                </span>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-black/20 px-3 py-2">
                <span className="text-slate-400 block">Média por dia</span>
                <span className="font-extrabold text-slate-800 dark:text-white whitespace-nowrap">
                  {displayMoney(recurrenceTotal / evolutionData.length)}
                </span>
              </div>
              <div className="rounded-xl bg-slate-100 dark:bg-black/20 px-3 py-2">
                <span className="text-slate-400 block">Dias com gasto</span>
                <span className="font-extrabold text-slate-800 dark:text-white">
                  {daysWithSpending} de {evolutionData.length}
                </span>
              </div>
            </div>
          </>
        )}
      </div>
  );
}
