import React, { useMemo } from 'react';
import { addMonths, format, parseISO, subMonths } from 'date-fns';
import { Sparkles, TrendingUp, TrendingDown, AlertTriangle, ShieldCheck, PieChart } from 'lucide-react';
import { CreditCard, WorkspaceData } from '../types/finance';
import {
  calculateCardLimitAndInvoice,
  formatCurrency,
  formatMonthLabel,
} from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { DynamicIcon } from '../lib/icons';

interface CardAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  selectedMonth: string;
  workspace: WorkspaceData;
}

export function CardAnalysisModal({
  isOpen,
  onClose,
  card,
  selectedMonth,
  workspace,
}: CardAnalysisModalProps) {
  const currentStats = useMemo(() => {
    return calculateCardLimitAndInvoice(
      card,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.creditCardMonths || []
    );
  }, [card, selectedMonth, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths]);

  // Médias dos 3 meses anteriores
  const prevMonthsStats = useMemo(() => {
    const base = parseISO(`${selectedMonth}-01`);
    const list = [-3, -2, -1].map((offset) => {
      const mStr = format(addMonths(base, offset), 'yyyy-MM');
      return calculateCardLimitAndInvoice(
        card,
        workspace.transactions,
        workspace.invoicePayments,
        mStr,
        workspace.creditCardMonths || []
      );
    });
    // Média só dos meses que tiveram fatura (cartão novo não puxa a média pra baixo).
    const withInvoice = list.filter((st) => st.monthInvoiceTotal > 0);
    const avg = withInvoice.length
      ? withInvoice.reduce((a, b) => a + b.monthInvoiceTotal, 0) / withInvoice.length
      : 0;
    return { list, avg };
  }, [card, selectedMonth, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths]);

  const diffFromAvg = currentStats.monthInvoiceTotal - prevMonthsStats.avg;
  const pctFromAvg =
    prevMonthsStats.avg > 0
      ? Math.round((diffFromAvg / prevMonthsStats.avg) * 100)
      : 0;

  // Categoria com maior gasto nesta fatura
  const topCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const tx of currentStats.invoiceTransactions) {
      if (tx.isRefund || tx.isIgnored) continue;
      map.set(tx.categoryId, (map.get(tx.categoryId) || 0) + tx.amount);
    }
    let topId = '';
    let topVal = 0;
    for (const [id, val] of map.entries()) {
      if (val > topVal) {
        topVal = val;
        topId = id;
      }
    }
    const cat = workspace.categories.find((c) => c.id === topId);
    return { cat, amount: topVal };
  }, [currentStats.invoiceTransactions, workspace.categories]);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Análise do cartão"
      maxWidth="md"
    >
      <div className="space-y-4 pt-1 text-slate-800 dark:text-slate-100">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-base font-bold">{card.name}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Fatura de {formatMonthLabel(selectedMonth)}
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-950/40 flex items-center justify-center">
            <Sparkles size={20} className="text-amber-600 dark:text-amber-400" />
          </div>
        </div>

        {/* Comparativo com Média Móvel */}
        <div
          className={`rounded-2xl p-4 border flex items-start gap-3.5 ${
            pctFromAvg > 15
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/40 text-red-900 dark:text-red-100'
              : pctFromAvg < -15
              ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-900 dark:text-emerald-100'
              : 'bg-slate-100 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-800 dark:text-white'
          }`}
        >
          {pctFromAvg > 15 ? (
            <TrendingUp size={22} className="text-[#D94332] shrink-0 mt-0.5" />
          ) : pctFromAvg < -15 ? (
            <TrendingDown size={22} className="text-[#109868] shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck size={22} className="text-[#1877F2] shrink-0 mt-0.5" />
          )}

          <div className="text-xs space-y-1">
            <div className="font-bold text-sm">
              {pctFromAvg > 15
                ? `Gastos ${pctFromAvg}% acima da sua média recente`
                : pctFromAvg < -15
                ? `Economia de ${Math.abs(pctFromAvg)}% em relação à média`
                : prevMonthsStats.avg > 0
                ? 'Gastos dentro do padrão usual'
                : 'Ainda sem histórico para comparar'}
            </div>
            <div className="mf-value opacity-90">
              Esta fatura soma <strong>{formatCurrency(currentStats.monthInvoiceTotal)}</strong>
              {prevMonthsStats.avg > 0 ? ',' : ''}
              {prevMonthsStats.avg > 0 ? (
                <>
                  {' '}enquanto sua média dos últimos 3 meses foi de{' '}
                  <strong>{formatCurrency(prevMonthsStats.avg)}</strong>.
                </>
              ) : (
                '. Nos 3 meses anteriores não houve fatura neste cartão.'
              )}
            </div>
          </div>
        </div>

        {/* Diagnósticos Principais */}
        <div className="space-y-2.5">
          {topCategory.cat && (
            <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2.5">
                <span
                  className="mf-icon w-8 h-8 rounded-full flex items-center justify-center text-white shrink-0 font-bold"
                  style={{ backgroundColor: topCategory.cat.color || '#7C3AED' }}
                >
                  <DynamicIcon name={topCategory.cat.icon} size={15} />
                </span>
                <div>
                  <div className="font-semibold text-slate-800 dark:text-white">
                    Maior foco de consumo: {topCategory.cat.name}
                  </div>
                  <div className="text-slate-500 dark:text-slate-400">
                    Concentrou{' '}
                    {currentStats.monthInvoiceTotal > 0
                      ? Math.round((topCategory.amount / currentStats.monthInvoiceTotal) * 100)
                      : 0}
                    % do valor total da fatura
                  </div>
                </div>
              </div>
              <div className="mf-value font-bold text-sm text-slate-800 dark:text-white">
                {formatCurrency(topCategory.amount)}
              </div>
            </div>
          )}

          {/* Alerta de comprometimento de limite */}
          <div className="rounded-2xl border border-slate-200 dark:border-white/10 p-3.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2.5">
              <span
                className={`mf-icon w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                  currentStats.usagePercent > 80
                    ? 'bg-[#D94332]'
                    : 'bg-[#1877F2]'
                }`}
              >
                <AlertTriangle size={16} />
              </span>
              <div>
                <div className="font-semibold text-slate-800 dark:text-white">
                  Uso do limite
                </div>
                <div className="text-slate-500 dark:text-slate-400">
                  {currentStats.usagePercent}% do limite está travado com faturas e parcelas
                </div>
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-400">Livre</div>
              <div className="mf-value font-bold text-emerald-600">
                {formatCurrency(currentStats.availableLimit)}
              </div>
            </div>
          </div>
        </div>
      </div>
    </AppModal>
  );
}