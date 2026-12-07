import React, { useMemo } from 'react';
import { addMonths, format, parseISO, subMonths } from 'date-fns';
import { TrendingUp, BarChart3, AlertCircle } from 'lucide-react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Bar,
  BarChart,
} from 'recharts';
import { CreditCard, WorkspaceData } from '../types/finance';
import {
  calculateCardLimitAndInvoice,
  formatCurrency,
  formatMonthNameOnly,
} from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';

interface CardEvolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  selectedMonth: string;
  workspace: WorkspaceData;
}

export function CardEvolutionModal({
  isOpen,
  onClose,
  card,
  selectedMonth,
  workspace,
}: CardEvolutionModalProps) {
  // Dados dos últimos 12 meses
  const evolutionData = useMemo(() => {
    const base = parseISO(`${selectedMonth}-01`);
    const data: {
      monthStr: string;
      label: string;
      total: number;
      usedLimit: number;
    }[] = [];

    for (let i = -11; i <= 0; i++) {
      const d = addMonths(base, i);
      const mStr = format(d, 'yyyy-MM');
      const stats = calculateCardLimitAndInvoice(
        card,
        workspace.transactions,
        workspace.invoicePayments,
        mStr,
        workspace.creditCardMonths || []
      );
      data.push({
        monthStr: mStr,
        label: formatMonthNameOnly(mStr),
        total: stats.monthInvoiceTotal,
        usedLimit: stats.usedLimit,
      });
    }
    return data;
  }, [card, selectedMonth, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths]);

  const maxTotal = Math.max(...evolutionData.map((d) => d.total), card.totalLimit * 0.1);
  const avgTotal =
    evolutionData.reduce((acc, d) => acc + d.total, 0) / (evolutionData.length || 1);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Evolução Anual do Cartão"
      maxWidth="lg"
    >
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-base font-bold text-slate-800 dark:text-white">
              {card.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Histórico de consumo e faturas dos últimos 12 meses
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center">
            <TrendingUp size={20} className="text-[#109868]" />
          </div>
        </div>

        {/* Estatísticas Rápidas */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Média mensal</div>
            <div className="text-base font-bold text-slate-800 dark:text-white mt-0.5">
              {formatCurrency(avgTotal)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Maior fatura</div>
            <div className="text-base font-bold text-[#D94332] mt-0.5">
              {formatCurrency(maxTotal)}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Limite contratado</div>
            <div className="text-base font-bold text-[#1877F2] mt-0.5">
              {formatCurrency(card.totalLimit)}
            </div>
          </div>
        </div>

        {/* Gráfico de Barras */}
        <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-4 bg-white dark:bg-[#1E2536]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
            Valor Total das Faturas (R$)
          </div>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={evolutionData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  tickFormatter={(v) => `R$${v}`}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value: any) => [formatCurrency(Number(value) || 0), 'Fatura']}
                  contentStyle={{
                    backgroundColor: '#1E2536',
                    borderRadius: '12px',
                    border: 'none',
                    color: '#fff',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="total" fill={card.color || '#1877F2'} radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </AppModal>
  );
}