import { transactionMatchesSearch } from '../lib/search';
import { useEffect, useMemo, useState } from 'react';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { Search } from 'lucide-react';
import { CreditCard, Transaction, WorkspaceData } from '../types/finance';
import { formatCurrency } from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { CardIssuerLogo } from './ui/CardPicker';

interface CardExpensesModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard | null;
  workspace: WorkspaceData;
  onEditTx: (tx: Transaction) => void;
}

const monthTitle = (month: string) => {
  const s = format(parseISO(`${month}-01`), 'MMMM yyyy', { locale: ptBR });
  return `Fatura de ${s.charAt(0).toUpperCase()}${s.slice(1)}`;
};

/** "Despesas associadas": todos os lançamentos do cartão, de todas as faturas, agrupados por fatura. */
export function CardExpensesModal({ isOpen, onClose, card, workspace, onEditTx }: CardExpensesModalProps) {
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (isOpen) setQuery('');
  }, [isOpen, card?.id]);

  const all = useMemo(
    () =>
      card
        ? workspace.transactions.filter(
            (tx) => tx.cardId === card.id && tx.paymentMethod === 'credit_card' && (tx.type === 'expense' || tx.isRefund)
          )
        : [],
    [card, workspace.transactions]
  );

  const groups = useMemo(() => {
    const map = new Map<string, Transaction[]>();
    for (const tx of all) {
      if (!transactionMatchesSearch(query, tx, workspace)) continue;
      const month = tx.invoiceMonth || tx.dueDate.slice(0, 7);
      map.set(month, [...(map.get(month) || []), tx]);
    }
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([month, list]) => ({
        month,
        list: list.sort((a, b) => (b.purchaseDate || b.registrationDate).localeCompare(a.purchaseDate || a.registrationDate)),
        total: list.reduce((sum, tx) => sum + (tx.isRefund ? -tx.amount : tx.amount), 0),
      }));
  }, [all, query]);

  const count = groups.reduce((n, g) => n + g.list.length, 0);
  const total = groups.reduce((s, g) => s + g.total, 0);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Despesas associadas"
      subtitle={card ? `${card.name} · ${count} ${count === 1 ? 'lançamento' : 'lançamentos'} · ${formatCurrency(total)}` : undefined}
      maxWidth="lg"
    >
      <div className="space-y-4">
        <label className="flex items-center gap-2 rounded-full bg-slate-100 dark:bg-black/20 px-4 py-2">
          <Search size={15} className="text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar pela descrição"
            className="flex-1 bg-transparent text-sm outline-none text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
          />
        </label>

        {groups.length === 0 ? (
          <div className="text-center text-sm text-slate-500 dark:text-slate-400 py-10">
            {all.length === 0 ? 'Nenhuma despesa lançada neste cartão.' : 'Nada encontrado com essa busca.'}
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.month} className="rounded-2xl border border-slate-200 dark:border-white/10 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-2.5 bg-slate-50 dark:bg-white/[0.03]">
                <span className="text-sm font-bold text-slate-900 dark:text-white">{monthTitle(g.month)}</span>
                <span className="text-sm font-bold tabular-nums text-[#D94332]">{formatCurrency(g.total)}</span>
              </div>
              {g.list.map((tx) => {
                const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                const date = (tx.purchaseDate || tx.registrationDate).slice(0, 10);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTx(tx)}
                    className="w-full flex items-center gap-3 px-4 py-2.5 border-t border-slate-100 dark:border-white/5 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] cursor-pointer text-left"
                  >
                    {card && !cat ? (
                      <CardIssuerLogo card={card} size={30} />
                    ) : (
                      <span
                        className="w-[30px] h-[30px] rounded-full flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: cat?.color || '#1877F2' }}
                      >
                        <DynamicIcon name={cat?.icon || 'Tag'} size={14} />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{tx.description}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {format(parseISO(date), 'dd/MM/yyyy')}
                        {cat ? ` · ${cat.name}` : ''}
                      </div>
                    </div>
                    <span
                      className={`text-sm font-bold tabular-nums whitespace-nowrap ${tx.isRefund ? 'text-[#109868]' : 'text-slate-800 dark:text-slate-100'}`}
                    >
                      {tx.isRefund ? '+' : ''}
                      {formatCurrency(tx.amount)}
                    </span>
                  </button>
                );
              })}
            </section>
          ))
        )}
      </div>
    </AppModal>
  );
}
