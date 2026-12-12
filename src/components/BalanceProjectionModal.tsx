import { useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { GlobalViewFilter, WorkspaceData } from '../types/finance';
import { formatCurrency } from '../lib/financeUtils';
import { computeBalanceProjection, DateFilterMode } from '../lib/balanceProjection';
import { AppModal } from './ui/AppModal';

interface BalanceProjectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  selectedMonth: string;
  viewFilter: GlobalViewFilter;
  dateFilterMode: DateFilterMode;
  includeOverdraftInTotals: boolean;
}

const MONTHS = 12;
const INCOME = '#109868';
const EXPENSE = '#D94332';
const BALANCE = '#1877F2';

const monthShort = (month: string) =>
  format(parseISO(`${month}-01`), 'MMM yy', { locale: ptBR }).replace('.', '');

const compactMoney = (v: number) => {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1000) return `${sign}R$ ${(abs / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return `${sign}R$ ${Math.round(abs)}`;
};

/** Projeção de saldo: receitas, despesas e saldo previsto dos próximos 12 meses. */
export function BalanceProjectionModal({
  isOpen,
  onClose,
  workspace,
  selectedMonth,
  viewFilter,
  dateFilterMode,
  includeOverdraftInTotals,
}: BalanceProjectionModalProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');

  const rows = useMemo(
    () =>
      isOpen
        ? computeBalanceProjection(workspace, selectedMonth, MONTHS, viewFilter, dateFilterMode, includeOverdraftInTotals)
        : [],
    [isOpen, workspace, selectedMonth, viewFilter, dateFilterMode, includeOverdraftInTotals]
  );
  const data = rows.map((r) => ({ ...r, label: monthShort(r.month) }));
  const lowest = rows.reduce<(typeof rows)[number] | null>(
    (min, r) => (!min || r.projectedBalance < min.projectedBalance ? r : min),
    null
  );
  const firstNegative = rows.find((r) => r.projectedBalance < 0);
  const range = rows.length ? `${monthShort(rows[0].month)} – ${monthShort(rows[rows.length - 1].month)}` : '';

  const segBtn = (active: boolean) =>
    `px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
      active ? 'bg-[#1877F2] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Projeção de saldo"
      subtitle={`Próximos ${MONTHS} meses`}
      maxWidth="2xl"
      headerRight={
        <div className="flex items-center gap-1 rounded-full bg-slate-100 dark:bg-black/20 p-1">
          <button type="button" className={segBtn(view === 'chart')} onClick={() => setView('chart')}>
            Gráfico
          </button>
          <button type="button" className={segBtn(view === 'table')} onClick={() => setView('table')}>
            Tabela
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Alerta: mês em que o previsto fica negativo */}
        {firstNegative ? (
          <div className="rounded-2xl px-4 py-3 text-xs bg-[#D94332]/10 text-slate-700 dark:text-slate-200">
            O saldo previsto fica <strong className="text-[#D94332]">negativo em {format(parseISO(`${firstNegative.month}-01`), "MMMM 'de' yyyy", { locale: ptBR })}</strong>
            {lowest && lowest.projectedBalance < 0 && (
              <>
                {' '}e chega ao mais baixo em {format(parseISO(`${lowest.month}-01`), 'MMMM', { locale: ptBR })} (
                <strong className="text-[#D94332]">{formatCurrency(lowest.projectedBalance)}</strong>)
              </>
            )}
            .
          </div>
        ) : rows.length > 0 ? (
          <div className="rounded-2xl px-4 py-3 text-xs bg-[#109868]/10 text-slate-700 dark:text-slate-200">
            O saldo previsto fica <strong className="text-[#109868]">positivo nos {MONTHS} meses</strong>; o ponto mais baixo é{' '}
            {lowest && formatCurrency(lowest.projectedBalance)}.
          </div>
        ) : null}

        {view === 'chart' ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data} margin={{ top: 10, right: 8, left: 0, bottom: 0 }} barGap={3}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-white/10" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={compactMoney} tick={{ fontSize: 10, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} width={72} />
                <ReferenceLine y={0} stroke="currentColor" className="text-slate-300 dark:text-white/20" />
                <Tooltip
                  cursor={{ fill: 'currentColor', className: 'text-slate-200/50 dark:text-white/5' } as never}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as (typeof data)[number];
                    return (
                      <div className="rounded-xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-lg px-3 py-2 text-xs space-y-0.5">
                        <div className="font-bold text-slate-900 dark:text-white capitalize">
                          {format(parseISO(`${d.month}-01`), 'MMMM yyyy', { locale: ptBR })}
                        </div>
                        <div className="flex justify-between gap-4"><span className="text-slate-500">Receitas</span><span className="font-semibold text-[#109868]">{formatCurrency(d.income)}</span></div>
                        <div className="flex justify-between gap-4"><span className="text-slate-500">Despesas</span><span className="font-semibold text-[#D94332]">{formatCurrency(d.expense)}</span></div>
                        <div className="flex justify-between gap-4"><span className="text-slate-500">Saldo previsto</span><span className={`font-bold ${d.projectedBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2]'}`}>{formatCurrency(d.projectedBalance)}</span></div>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="income" name="Receitas" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Bar dataKey="expense" name="Despesas" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={14} />
                <Line
                  type="linear"
                  dataKey="projectedBalance"
                  name="Saldo previsto"
                  stroke={BALANCE}
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: BALANCE, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="max-h-[55vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-50 dark:bg-[var(--bg-elevated)] text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-left font-semibold px-4 py-2.5">Mês</th>
                  <th className="text-right font-semibold px-4 py-2.5">Receitas</th>
                  <th className="text-right font-semibold px-4 py-2.5">Despesas</th>
                  <th className="text-right font-semibold px-4 py-2.5">Saldo previsto</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.month} className="border-t border-slate-100 dark:border-white/5">
                    <td className="px-4 py-2.5 capitalize text-slate-800 dark:text-slate-100">{monthShort(r.month)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#109868]">{formatCurrency(r.income)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#D94332]">{formatCurrency(r.expense)}</td>
                    <td className={`px-4 py-2.5 text-right tabular-nums font-semibold ${r.projectedBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2]'}`}>
                      {formatCurrency(r.projectedBalance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: INCOME }} />Receitas</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: EXPENSE }} />Despesas</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full" style={{ background: BALANCE }} />Saldo previsto</span>
          </div>
          <span className="capitalize">{range}</span>
        </div>
        <p className="text-[11px] text-slate-400">
          O saldo previsto é o mesmo do Resumo, mês a mês: considera pendências atrasadas, faturas de cartão em aberto e
          lançamentos futuros já cadastrados (parcelas e fixas).
        </p>
      </div>
    </AppModal>
  );
}
