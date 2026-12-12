import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CreditCard, WorkspaceData } from '../types/finance';
import { calculateCardLimitAndInvoice, formatCurrency } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { CardPicker, YearStepper } from './ui/CardPicker';

interface CardEvolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** null = "Todos os cartões". */
  card: CreditCard | null;
  onChangeCard: (card: CreditCard | null) => void;
  selectedMonth: string;
  workspace: WorkspaceData;
}

const compactMoney = (v: number) =>
  v >= 1000 ? `R$${(v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}k` : `R$${Math.round(v)}`;

/** Evolução mensal das faturas de um cartão ao longo do ano (modelo Minhas Finanças). */
export function CardEvolutionModal({
  isOpen,
  onClose,
  card,
  onChangeCard,
  selectedMonth,
  workspace,
}: CardEvolutionModalProps) {
  const [year, setYear] = useState(() => Number(selectedMonth.slice(0, 4)));
  useEffect(() => {
    if (isOpen) setYear(Number(selectedMonth.slice(0, 4)));
  }, [isOpen, selectedMonth]);

  const pickerCards = workspace.cards.filter((c) => !c.archivedAt || c.id === card?.id);
  const color = card?.color || '#1877F2';

  const data = useMemo(() => {
    return Array.from({ length: 12 }, (_, i) => {
      const month = `${year}-${String(i + 1).padStart(2, '0')}`;
      // "Todos os cartões" soma as faturas dos cartões ativos.
      const targets = card ? [card] : workspace.cards.filter((c) => !c.archivedAt);
      const total = targets.reduce(
        (sum, c) =>
          sum +
          calculateCardLimitAndInvoice(c, workspace.transactions, workspace.invoicePayments, month, workspace.creditCardMonths || [])
            .monthInvoiceTotal,
        0
      );
      const label = format(parseISO(`${month}-01`), 'MMM', { locale: ptBR }).replace('.', '');
      return { month, label: label.charAt(0).toUpperCase() + label.slice(1), total };
    });
  }, [year, card, workspace.cards, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths]);

  const yearTotal = data.reduce((s, d) => s + d.total, 0);
  const withInvoice = data.filter((d) => d.total > 0);
  const average = withInvoice.length ? yearTotal / withInvoice.length : 0;
  const biggest = withInvoice.reduce<(typeof data)[number] | null>((max, d) => (!max || d.total > max.total ? d : max), null);

  return (
    <AppModal isOpen={isOpen} onClose={onClose} title="Evolução mensal" maxWidth="lg">
      <div className="space-y-4">
        <YearStepper year={year} onChange={setYear} />
        <CardPicker cards={pickerCards} value={card} onChange={onChangeCard} />

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: `Total em ${year}`, value: formatCurrency(yearTotal), cls: 'text-slate-900 dark:text-white' },
            { label: 'Média por fatura', value: formatCurrency(average), cls: 'text-slate-900 dark:text-white' },
            {
              label: biggest ? `Maior fatura (${biggest.label.toLowerCase()})` : 'Maior fatura',
              value: formatCurrency(biggest?.total || 0),
              cls: 'text-[#D94332]',
            },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl bg-slate-100 dark:bg-black/20 p-3 min-w-0">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{s.label}</div>
              <div className={`mf-value text-sm sm:text-base font-bold mt-0.5 truncate ${s.cls}`}>{s.value}</div>
            </div>
          ))}
        </div>

        <div className="h-64 w-full">
          {withInvoice.length === 0 ? (
            <div className="h-full flex items-center justify-center text-sm text-slate-400">
              Nenhuma fatura neste ano.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="card-evolution-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                    <stop offset="100%" stopColor={color} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-slate-200 dark:text-white/10" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={compactMoney} tick={{ fontSize: 10, fill: 'currentColor' }} className="text-slate-500" tickLine={false} axisLine={false} width={56} />
                <Tooltip
                  cursor={{ stroke: color, strokeOpacity: 0.3 }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const d = payload[0].payload as (typeof data)[number];
                    return (
                      <div className="rounded-xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-lg px-3 py-2 text-xs">
                        <div className="text-slate-500 dark:text-slate-400 capitalize">
                          {format(parseISO(`${d.month}-01`), 'MMMM yyyy', { locale: ptBR })}
                        </div>
                        <div className="font-bold text-slate-900 dark:text-white">{formatCurrency(d.total)}</div>
                      </div>
                    );
                  }}
                />
                <Area
                  type="linear"
                  dataKey="total"
                  stroke={color}
                  strokeWidth={2.5}
                  fill="url(#card-evolution-fill)"
                  dot={{ r: 3, fill: color, strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </AppModal>
  );
}
