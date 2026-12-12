import { Pop } from '../lib/motion';
import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Eye, FileText, MoreVertical, RotateCcw, SlidersHorizontal, TrendingUp } from 'lucide-react';
import { CreditCard, WorkspaceData } from '../types/finance';
import { calculateCardLimitAndInvoice, formatCurrency } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { CardPicker, YearStepper } from './ui/CardPicker';

interface InvoiceHistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** null = "Todos os cartões". */
  card: CreditCard | null;
  /** Troca de cartão dentro do modal. */
  onChangeCard: (card: CreditCard | null) => void;
  selectedMonth: string;
  workspace: WorkspaceData;
  /** Vai para a lista de cartões no mês escolhido. */
  onSelectMonth: (month: string) => void;
  /** Abre a página detalhada do cartão escolhido naquele mês. */
  onOpenStatement: (month: string) => void;
  onAdjustInvoice: (month: string) => void;
  onReopenInvoice: (month: string) => void;
  onOpenEvolution: () => void;
}

/**
 * Histórico de faturas no modelo do Minhas Finanças: ano no topo, cartão escolhido
 * e a lista dos 12 meses (mais recente primeiro) com valor e menu por fatura.
 */
export function InvoiceHistoryModal({
  isOpen,
  onClose,
  card,
  onChangeCard,
  selectedMonth,
  workspace,
  onSelectMonth,
  onOpenStatement,
  onAdjustInvoice,
  onReopenInvoice,
  onOpenEvolution,
}: InvoiceHistoryModalProps) {
  const [year, setYear] = useState(() => Number(selectedMonth.slice(0, 4)));
  const [menuMonth, setMenuMonth] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setYear(Number(selectedMonth.slice(0, 4)));
      setMenuMonth(null);
    }
  }, [isOpen, selectedMonth]);

  const pickerCards = workspace.cards.filter((c) => !c.archivedAt || c.id === card?.id);

  const rows = useMemo(() => {
    // "Todos os cartões" soma as faturas dos cartões ativos.
    const targets = card ? [card] : workspace.cards.filter((c) => !c.archivedAt);
    const list = [];
    for (let m = 12; m >= 1; m--) {
      const month = `${year}-${String(m).padStart(2, '0')}`;
      const perCard = targets.map((c) =>
        calculateCardLimitAndInvoice(c, workspace.transactions, workspace.invoicePayments, month, workspace.creditCardMonths || [])
      );
      const total = perCard.reduce((sum, st) => sum + st.monthInvoiceTotal, 0);
      const paid = perCard.reduce((sum, st) => sum + st.monthInvoicePaid, 0);
      const invoiceCount = perCard.filter((st) => st.monthInvoiceTotal > 0).length;
      list.push({ month, total, paid, invoiceCount, stats: card ? perCard[0] : null });
    }
    return list;
  }, [year, card, workspace.cards, workspace.transactions, workspace.invoicePayments, workspace.creditCardMonths]);

  const yearTotal = rows.reduce((sum, r) => sum + r.total, 0);
  const openMonth = (month: string) => {
    if (card) onOpenStatement(month);
    else onSelectMonth(month);
    onClose();
  };

  const menuItem =
    'w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer text-left text-xs font-medium text-slate-700 dark:text-slate-200';

  return (
    <AppModal isOpen={isOpen} onClose={onClose} title="Histórico de faturas" maxWidth="md">
      <div className="space-y-4">
        <YearStepper year={year} onChange={setYear} />
        <CardPicker cards={pickerCards} value={card} onChange={onChangeCard} />

        <div className="max-h-[55vh] overflow-y-auto -mx-1 px-1">
          {rows.map(({ month, stats, total, paid, invoiceCount }) => {
            const isCurrent = month === selectedMonth;
            const hasInvoice = total > 0 || paid > 0;
            const status = !hasInvoice || !stats ? '' : stats.isPaid ? 'Paga' : stats.isClosed ? 'Fechada' : 'Aberta';
            const statusColor = stats?.isPaid ? 'text-[#109868]' : stats?.isClosed ? 'text-[#D94332]' : 'text-[#1877F2]';
            return (
              <div
                key={month}
                className="relative flex items-center gap-3 py-3.5 border-b border-slate-100 dark:border-white/5 last:border-b-0"
              >
                <button
                  type="button"
                  onClick={() => openMonth(month)}
                  className="flex-1 min-w-0 text-left cursor-pointer"
                  title={card ? 'Abrir esta fatura' : 'Ver os cartões neste mês'}
                >
                  <span
                    className={`block text-sm uppercase tracking-wide ${
                      isCurrent ? 'text-[#1877F2] font-bold' : 'text-slate-800 dark:text-slate-100 font-medium'
                    }`}
                  >
                    {format(parseISO(`${month}-01`), 'MMMM', { locale: ptBR })}
                  </span>
                  {status && stats && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      <span className={`font-semibold ${statusColor}`}>{status}</span>
                      {' · vence '}
                      {format(parseISO(stats.dueDateStr), 'dd/MM')}
                    </span>
                  )}
                  {!card && invoiceCount > 0 && (
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      {invoiceCount} {invoiceCount === 1 ? 'fatura' : 'faturas'}
                    </span>
                  )}
                </button>
                <span
                  className={`mf-value text-sm tabular-nums ${
                    hasInvoice ? 'font-bold text-slate-900 dark:text-white' : 'text-slate-400'
                  }`}
                >
                  {formatCurrency(total)}
                </span>
                <button
                  type="button"
                  onClick={() => setMenuMonth(menuMonth === month ? null : month)}
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 cursor-pointer shrink-0"
                  title="Opções da fatura"
                >
                  <MoreVertical size={17} />
                </button>
                {menuMonth === month && (
                  <div className="fixed inset-0 z-40" onClick={() => setMenuMonth(null)} />
                )}
                <Pop open={menuMonth === month} origin="top right" className="absolute right-9 top-2 z-50 w-48 rounded-2xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5">
                      {card && (
                        <button type="button" className={menuItem} onClick={() => { setMenuMonth(null); onOpenStatement(month); onClose(); }}>
                          <FileText size={14} className="text-[#0E8C8C]" /> Extrato
                        </button>
                      )}
                      <button type="button" className={menuItem} onClick={() => { setMenuMonth(null); onSelectMonth(month); onClose(); }}>
                        <Eye size={14} className="text-slate-500" /> {card ? 'Ver cartões no mês' : 'Ir para o mês'}
                      </button>
                      {card && (
                        <button type="button" className={menuItem} onClick={() => { setMenuMonth(null); onAdjustInvoice(month); }}>
                          <SlidersHorizontal size={14} className="text-[#1877F2]" /> Reajustar fatura
                        </button>
                      )}
                      {card && stats?.isPaid && (
                        <button type="button" className={menuItem} onClick={() => { setMenuMonth(null); onReopenInvoice(month); }}>
                          <RotateCcw size={14} className="text-amber-600" /> Reabrir fatura
                        </button>
                      )}
                      <button type="button" className={menuItem} onClick={() => { setMenuMonth(null); onOpenEvolution(); }}>
                        <TrendingUp size={14} className="text-[#109868]" /> Evolução mensal
                      </button>
                    </Pop>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/10 text-xs">
          <span className="text-slate-500 dark:text-slate-400">Total de faturas em {year}</span>
          <span className="mf-value text-sm font-bold text-slate-900 dark:text-white">{formatCurrency(yearTotal)}</span>
        </div>
      </div>
    </AppModal>
  );
}
