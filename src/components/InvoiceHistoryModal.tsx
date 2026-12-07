import React, { useMemo } from 'react';
import { addMonths, format, parseISO, subMonths } from 'date-fns';
import {
  CalendarDays,
  CheckCircle2,
  Lock,
  LockOpen,
  RotateCcw,
  Receipt,
  ChevronRight,
} from 'lucide-react';
import { CreditCard, WorkspaceData } from '../types/finance';
import {
  calculateCardLimitAndInvoice,
  formatCurrency,
  formatMonthLabel,
} from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';

interface InvoiceHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  selectedMonth: string;
  workspace: WorkspaceData;
  onSelectMonth: (month: string) => void;
  onReopenInvoice: (month: string) => void;
}

export function InvoiceHistoryModal({
  isOpen,
  onClose,
  card,
  selectedMonth,
  workspace,
  onSelectMonth,
  onReopenInvoice,
}: InvoiceHistoryModalProps) {
  // Gera uma janela de 6 meses passados até 12 meses futuros
  const monthsList = useMemo(() => {
    const base = parseISO(`${selectedMonth}-01`);
    const list: string[] = [];
    for (let i = -6; i <= 12; i++) {
      const d = addMonths(base, i);
      list.push(format(d, 'yyyy-MM'));
    }
    return list;
  }, [selectedMonth]);

  const cardMonthsData = useMemo(() => {
    return monthsList.map((m) => {
      const stats = calculateCardLimitAndInvoice(
        card,
        workspace.transactions,
        workspace.invoicePayments,
        m,
        workspace.creditCardMonths || []
      );
      return {
        month: m,
        stats,
        isCurrent: m === selectedMonth,
      };
    });
  }, [monthsList, card, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths, selectedMonth]);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Histórico de Faturas"
      maxWidth="lg"
    >
      <div className="space-y-4 pt-1">
        <div className="flex items-center justify-between px-1">
          <div>
            <div className="text-base font-bold text-slate-800 dark:text-white">
              {card.name}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Acompanhamento de faturas passadas, abertas e projeções futuras
            </div>
          </div>
          <div className="w-10 h-10 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center">
            <Receipt size={20} className="text-[#1877F2]" />
          </div>
        </div>

        <div className="max-h-[60vh] overflow-y-auto space-y-2 pr-1">
          {cardMonthsData.map(({ month, stats, isCurrent }) => {
            const isPaid = stats.isPaid;
            const isClosed = stats.isClosed;

            const badgeBg = isPaid
              ? 'bg-[#109868]/10 text-[#109868] border-[#109868]/30'
              : isClosed
              ? 'bg-[#D94332]/10 text-[#D94332] border-[#D94332]/30'
              : 'bg-[#1877F2]/10 text-[#1877F2] border-[#1877F2]/30';

            const StatusIcon = isPaid ? CheckCircle2 : isClosed ? Lock : LockOpen;
            const statusLabel = isPaid ? 'Paga' : isClosed ? 'Fechada' : 'Aberta';

            return (
              <div
                key={month}
                className={`rounded-2xl border p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  isCurrent
                    ? 'border-[#1877F2] bg-[#1877F2]/5 dark:bg-[#1877F2]/10 shadow-sm'
                    : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#1E2536] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-start sm:items-center gap-3">
                  <span
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${badgeBg}`}
                  >
                    <StatusIcon size={16} />
                  </span>

                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800 dark:text-white text-sm sm:text-base">
                        {formatMonthLabel(month)}
                      </span>
                      {isCurrent && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#1877F2] text-white">
                          Atual
                        </span>
                      )}
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${badgeBg}`}>
                        {statusLabel}
                      </span>
                    </div>

                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                      <span>Vencimento: {format(parseISO(stats.dueDateStr), 'dd/MM/yyyy')}</span>
                      <span>•</span>
                      <span>{stats.invoiceTransactions.length} lançamentos</span>
                      {stats.carryOverBalance > 0 && (
                        <>
                          <span>•</span>
                          <span className="text-amber-600 dark:text-amber-400">
                            Rolagem: {formatCurrency(stats.carryOverBalance)}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-white/5">
                  <div className="text-right">
                    <div className="text-xs text-slate-400">Valor da fatura</div>
                    <div className="text-sm sm:text-base font-bold text-slate-800 dark:text-white">
                      {formatCurrency(stats.monthInvoiceTotal)}
                    </div>
                    {isPaid && stats.monthInvoicePaid > 0 && (
                      <div className="text-[11px] text-[#109868] font-medium">
                        Pago: {formatCurrency(stats.monthInvoicePaid)}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isPaid && (
                      <button
                        type="button"
                        onClick={() => onReopenInvoice(month)}
                        title="Reabrir fatura paga"
                        className="p-2 rounded-xl text-slate-500 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30 transition cursor-pointer"
                      >
                        <RotateCcw size={16} />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        onSelectMonth(month);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-semibold text-[#1877F2] hover:bg-[#1877F2]/10 transition flex items-center gap-1 cursor-pointer"
                    >
                      <span>Ver</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppModal>
  );
}