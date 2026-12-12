import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Area, AreaChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatCurrency } from '../lib/financeUtils';
import { StatementDay } from './StatementList';

interface StatementEvolutionProps {
  days: StatementDay[];
}

const SERIES = [
  { key: 'balance', label: 'Saldo', color: '#1877F2' },
  { key: 'income', label: 'Entradas', color: '#109868' },
  { key: 'expense', label: 'Saídas', color: '#D94332' },
] as const;

const compact = (v: number) => {
  const abs = Math.abs(v);
  const sign = v < 0 ? '-' : '';
  if (abs >= 1000) return `${sign}${(abs / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return `${sign}${Math.round(abs)}`;
};

/** Evolução do extrato: saldo ao fim de cada dia, entradas e saídas, em gráfico ou tabela. */
export function StatementEvolution({ days }: StatementEvolutionProps) {
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const data = days.map((d) => ({ ...d, label: format(parseISO(d.date), 'dd') }));

  const segBtn = (active: boolean) =>
    `px-4 py-1.5 rounded-full text-xs font-bold cursor-pointer transition ${
      active ? 'bg-[#1877F2] text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <div className="mf-card rounded-2xl p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <span className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">Evolução do extrato</span>
        <div className="flex items-center gap-1 rounded-full bg-slate-100 dark:bg-black/20 p-1">
          <button type="button" className={segBtn(view === 'chart')} onClick={() => setView('chart')}>
            Gráfico
          </button>
          <button type="button" className={segBtn(view === 'table')} onClick={() => setView('table')}>
            Tabela
          </button>
        </div>
      </div>

      {days.length === 0 ? (
        <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-10">Sem lançamentos neste mês.</p>
      ) : view === 'chart' ? (
        SERIES.map((s) => (
          <div key={s.key}>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">{s.label}</div>
            <div className="h-36 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id={`stmt-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={s.color} stopOpacity={0.35} />
                      <stop offset="100%" stopColor={s.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-white/10" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 10, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} />
                  <YAxis tickFormatter={compact} tick={{ fontSize: 10, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} width={48} />
                  {s.key === 'balance' && <ReferenceLine y={0} stroke="currentColor" className="text-slate-300 dark:text-white/20" />}
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const d = payload[0].payload as (typeof data)[number];
                      return (
                        <div className="rounded-xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-lg px-3 py-2 text-xs">
                          <div className="font-bold text-slate-900 dark:text-white">
                            {format(parseISO(d.date), "dd 'de' MMMM", { locale: ptBR })}
                          </div>
                          <div className="font-semibold" style={{ color: s.color }}>
                            {s.label}: {formatCurrency(d[s.key])}
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="linear"
                    dataKey={s.key}
                    stroke={s.color}
                    strokeWidth={2}
                    fill={`url(#stmt-${s.key})`}
                    dot={{ r: 2.5, fill: s.color, strokeWidth: 0 }}
                    activeDot={{ r: 4 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))
      ) : (
        <div className="max-h-[60vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 dark:bg-[var(--bg-elevated)] text-xs text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-left font-semibold px-3 py-2">Dia</th>
                <th className="text-right font-semibold px-3 py-2">Entradas</th>
                <th className="text-right font-semibold px-3 py-2">Saídas</th>
                <th className="text-right font-semibold px-3 py-2">Saldo</th>
              </tr>
            </thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.date} className="border-t border-slate-100 dark:border-white/5">
                  <td className="px-3 py-2 text-slate-800 dark:text-slate-100 tabular-nums">{format(parseISO(d.date), 'dd/MM')}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#109868]">{formatCurrency(d.income)}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-[#D94332]">{formatCurrency(d.expense)}</td>
                  <td className={`px-3 py-2 text-right tabular-nums font-semibold ${d.balance < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}`}>
                    {formatCurrency(d.balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
