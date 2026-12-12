import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { formatCurrency } from '../../lib/financeUtils';

/** Grupos de recorrência, com as mesmas cores no Resumo e na página do cartão. */
export const RECURRENCE_GROUPS = [
  { key: 'fixed', name: 'Fixas', color: '#1877F2' },
  { key: 'installment', name: 'Parceladas', color: '#F0B400' },
  { key: 'single', name: 'Variáveis', color: '#D94332' },
] as const;

export interface RecurrenceSlice {
  key: string;
  name: string;
  color: string;
  amount: number;
}

/** Soma as despesas por tipo de recorrência (fixas, parceladas, variáveis); vazios ficam de fora. */
export function groupByRecurrence<T extends { recurrenceType?: string }>(
  items: T[],
  amountOf: (item: T) => number
): RecurrenceSlice[] {
  return RECURRENCE_GROUPS.map((g) => ({
    ...g,
    amount: items.filter((i) => (i.recurrenceType || 'single') === g.key).reduce((sum, i) => sum + amountOf(i), 0),
  })).filter((g) => g.amount > 0);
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

/** Rosca de "Despesas por recorrência" com tooltip e a lista de grupos (valor e %). */
export function RecurrenceDonut({
  data,
  displayMoney = formatCurrency,
  emptyText = 'Nenhuma despesa registrada neste mês',
}: {
  data: RecurrenceSlice[];
  displayMoney?: (value: number) => string;
  emptyText?: string;
}) {
  const total = data.reduce((s, g) => s + g.amount, 0);
  if (data.length === 0) {
    return <div className="flex-1 py-8 flex items-center justify-center text-xs text-slate-400">{emptyText}</div>;
  }
  return (
    <div className="space-y-3">
      <div className="h-40 relative flex items-center justify-center">
        <ResponsiveContainer width="100%" height="100%" className="relative z-10">
          <PieChart>
            <Pie
              data={data}
              dataKey="amount"
              nameKey="name"
              cx="50%"
              cy="50%"
              innerRadius={48}
              outerRadius={68}
              paddingAngle={data.length > 1 ? 3 : 0}
              stroke="none"
            >
              {data.map((g) => (
                <Cell key={g.key} fill={g.color} />
              ))}
            </Pie>
            <Tooltip wrapperStyle={{ zIndex: 50 }} {...tooltipStyle} formatter={(val: any) => displayMoney(Number(val))} />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 z-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-nowrap">{displayMoney(total)}</span>
          <span className="text-xs text-slate-400">Total</span>
        </div>
      </div>
      <div className="space-y-2">
        {data.map((g) => (
          <div key={g.key} className="flex items-center justify-between gap-2 text-xs px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-black/20">
            <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-white">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
              {g.name}
            </span>
            <span className="flex items-center gap-2 whitespace-nowrap">
              <span className="text-slate-400">{Math.round((g.amount / total) * 100)}%</span>
              <span className="font-bold text-slate-800 dark:text-white">{displayMoney(g.amount)}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
