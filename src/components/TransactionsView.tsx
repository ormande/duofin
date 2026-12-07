import React, { useState } from 'react';
import {
  GlobalViewFilter,
  PaymentMethod,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  doesTransactionMatchView,
  formatCurrency,
  formatDateBR,
  getEffectiveTransactionAmount,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppSelect } from './ui/AppSelect';
import {
  Search,
  Plus,
  Copy,
  Edit3,
  Trash2,
  CheckCircle2,
  Clock,
  Download,
  Lock,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowLeftRight,
  ListOrdered,
  SlidersHorizontal,
  Landmark,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

interface TransactionsViewProps {
  workspace: WorkspaceData;
  selectedMonth: string;
  viewFilter: GlobalViewFilter;
  dateFilterMode: 'dueDate' | 'registrationDate';
  sessionRole?: 'me' | 'partner';
  initialAccountFilter?: string;
  onClearAccountFilter?: () => void;
  /** Sub-aba ativa (controlada pelo App para a Topbar acompanhar) */
  typeFilter: 'all' | 'expense' | 'income' | 'transfer';
  onTypeFilterChange: (value: 'all' | 'expense' | 'income' | 'transfer') => void;
  /** Busca vinda da Topbar */
  searchQuery: string;
  sortMode: 'date-desc' | 'date-asc' | 'amount-desc' | 'alpha';
  /** Contadores incrementados pela Topbar para abrir filtros / exportar CSV */
  toggleFiltersTrigger: number;
  exportTrigger: number;
  onOpenNewTx: (type: 'expense' | 'income', method?: PaymentMethod) => void;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
  onToggleTxStatus: (tx: Transaction) => void;
}

export function TransactionsView({
  workspace,
  selectedMonth,
  viewFilter,
  dateFilterMode,
  sessionRole = 'me',
  initialAccountFilter,
  onClearAccountFilter,
  typeFilter,
  onTypeFilterChange,
  searchQuery,
  sortMode,
  toggleFiltersTrigger,
  exportTrigger,
  onOpenNewTx,
  onEditTx,
  onDuplicateTx,
  onDeleteTx,
  onToggleTxStatus,
}: TransactionsViewProps) {
  const search = searchQuery;
  const setTypeFilter = onTypeFilterChange;
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'pending'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [accountFilter, setAccountFilter] = useState<string>(initialAccountFilter || 'all');
  const [showFilters, setShowFilters] = useState(false);
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(10);
  const [page, setPage] = useState(1);

  React.useEffect(() => { setPage(1); }, [selectedMonth, typeFilter, statusFilter,
    categoryFilter, accountFilter, search, sortMode, dateFilterMode, pageSize]);

  React.useEffect(() => {
    if (initialAccountFilter) {
      setAccountFilter(initialAccountFilter);
    }
  }, [initialAccountFilter]);

  const meMember = workspace.members.find((m) => m.role === 'me') || {
    name: 'Membro 1',
  };
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || {
    name: 'Membro 2',
  };

  const filtered = workspace.transactions
    .filter((tx) => {
      if (!doesTransactionMatchView(tx, viewFilter)) return false;

      const refMonth =
        tx.paymentMethod === 'credit_card' &&
        tx.invoiceMonth &&
        dateFilterMode === 'dueDate'
          ? tx.invoiceMonth
          : (dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate).slice(
              0,
              7
            );

      if (refMonth !== selectedMonth) return false;
      const displayType = tx.type === 'expense' && tx.isRefund ? 'income' : tx.type;
      if (typeFilter !== 'all' && displayType !== typeFilter) return false;
      if (statusFilter !== 'all' && tx.status !== statusFilter) return false;
      if (
        categoryFilter !== 'all' &&
        tx.categoryId !== categoryFilter &&
        tx.subcategoryId !== categoryFilter
      ) {
        return false;
      }
      if (accountFilter !== 'all') {
        const matchesAcc =
          tx.accountId === accountFilter || tx.destinationAccountId === accountFilter;
        if (!matchesAcc) return false;
      }
      if (
        search.trim() &&
        !tx.description.toLowerCase().includes(search.trim().toLowerCase())
      ) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      switch (sortMode) {
        case 'date-asc':
          return a.dueDate.localeCompare(b.dueDate);
        case 'amount-desc':
          return (
            getEffectiveTransactionAmount(b, viewFilter) -
            getEffectiveTransactionAmount(a, viewFilter)
          );
        case 'alpha':
          return a.description.localeCompare(b.description, 'pt-BR');
        default:
          return b.dueDate.localeCompare(a.dueDate);
      }
    });

  // Pagamentos aparecem apenas no Extrato, separados das compras e sem categoria.
  const filteredPayments = typeFilter === 'all' && categoryFilter === 'all' && statusFilter !== 'pending'
    ? (workspace.invoicePayments || []).filter((payment) => {
        if (payment.paidDate.slice(0, 7) !== selectedMonth) return false;
        if (accountFilter !== 'all' && payment.accountId !== accountFilter) return false;
        const cardName = workspace.cards.find((card) => card.id === payment.cardId)?.name || '';
        return !search.trim() || `pagamento de fatura ${cardName}`.toLowerCase().includes(search.trim().toLowerCase());
      })
    : [];
  const entries = [
    ...filtered.map((tx) => ({ kind: 'transaction' as const, tx, date: tx.dueDate,
      amount: getEffectiveTransactionAmount(tx, viewFilter), label: tx.description })),
    ...filteredPayments.map((payment) => ({ kind: 'payment' as const, payment,
      date: payment.paidDate, amount: payment.amount,
      label: `Pagamento de fatura: ${workspace.cards.find((card) => card.id === payment.cardId)?.name || 'Cartão de crédito'}` })),
  ].sort((a, b) => {
    if (sortMode === 'amount-desc') return b.amount - a.amount;
    if (sortMode === 'alpha') return a.label.localeCompare(b.label, 'pt-BR');
    return sortMode === 'date-asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
  });
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageEntries = entries.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  let paidSum = 0;
  let pendingSum = 0;
  let incomeSum = 0;
  let expenseSum = 0;

  for (const tx of filtered) {
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    if (tx.type === 'transfer') continue;
    const signedAmount = tx.type === 'expense' ? -val : val;
    if (signedAmount >= 0) incomeSum += signedAmount;
    else expenseSum += Math.abs(signedAmount);
    if (tx.status === 'paid') paidSum += signedAmount;
    else pendingSum += signedAmount;
  }

  const netSum =
    typeFilter === 'expense'
      ? expenseSum
      : typeFilter === 'income'
      ? incomeSum
      : incomeSum - expenseSum;

  const handleExportCSV = () => {
    const headers = [
      'Descricao',
      'Tipo',
      'Valor',
      'Data_Lancamento',
      'Data_Vencimento',
      'Status',
      'Meio',
      'Responsavel',
    ];
    const rows = filtered.map((t) => [
      `"${t.description.replace(/"/g, '""')}"`,
      t.isRefund ? 'estorno' : t.type,
      t.amount.toFixed(2),
      t.registrationDate,
      t.dueDate,
      t.status,
      t.paymentMethod,
      t.responsibility,
    ]);
    rows.push(...filteredPayments.map((payment) => [
      `"Pagamento de fatura: ${(workspace.cards.find((card) => card.id === payment.cardId)?.name || 'Cartão de crédito').replace(/"/g, '""')}"`,
      'pagamento_fatura', payment.amount.toFixed(2), payment.paidDate, payment.paidDate,
      'paid', 'account', payment.paidBy,
    ]));
    const csv = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transacoes_${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Gatilhos vindos da Topbar (Filtrar / Exportar CSV)
  const handleExportRef = React.useRef(handleExportCSV);
  handleExportRef.current = handleExportCSV;
  // Compara com o valor visto na montagem para não reagir a cliques antigos ao voltar para a aba
  const lastFiltersTrigger = React.useRef(toggleFiltersTrigger);
  const lastExportTrigger = React.useRef(exportTrigger);
  React.useEffect(() => {
    if (toggleFiltersTrigger !== lastFiltersTrigger.current) {
      lastFiltersTrigger.current = toggleFiltersTrigger;
      setShowFilters((prev) => !prev);
    }
  }, [toggleFiltersTrigger]);
  React.useEffect(() => {
    if (exportTrigger !== lastExportTrigger.current) {
      lastExportTrigger.current = exportTrigger;
      handleExportRef.current();
    }
  }, [exportTrigger]);

  const activeThemeColor =
    typeFilter === 'expense'
      ? '#D94332'
      : typeFilter === 'income'
      ? '#109868'
      : typeFilter === 'transfer'
      ? '#F0B400'
      : '#1877F2';

  return (
    <div className="space-y-4 animate-screen-slide">
      {/* Sub-abas (padrão Minhas Finanças): Despesas | Receitas | Transferências | Extrato.
          Busca, filtros, exportar e "+" ficam na Topbar única. */}
      <div className="mf-card rounded-2xl p-2">
        <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-black/20 p-1 rounded-xl">
          {(
            [
              { id: 'expense', label: 'Despesas', icon: ArrowDownCircle, vivid: 'btn-vivid-crimson' },
              { id: 'income', label: 'Receitas', icon: ArrowUpCircle, vivid: 'btn-vivid-emerald' },
              { id: 'transfer', label: 'Transferências', icon: ArrowLeftRight, vivid: 'btn-vivid-amber' },
              { id: 'all', label: 'Extrato', icon: ListOrdered, vivid: 'btn-vivid-blue' },
            ] as const
          ).map(({ id, label, icon: Icon, vivid }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTypeFilter(id)}
              className={`py-2 px-2.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                typeFilter === id
                  ? `${vivid} on-vivid`
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon size={14} />
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Painel Expansível de Filtros */}
      {showFilters && (
        <div className="mf-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 animate-screen-slide">
          <AppSelect
            label="Conta Bancária / Carteira"
            value={accountFilter}
            onChange={(v) => {
              setAccountFilter(v);
              if (v === 'all') onClearAccountFilter?.();
            }}
            options={[
              {
                value: 'all',
                label: 'Todas as Contas',
                icon: 'Layers',
                color: '#1877F2',
              },
              ...workspace.accounts.map((a) => {
                const parent = a.parentAccountId
                  ? workspace.accounts.find((p) => p.id === a.parentAccountId)
                  : null;
                return {
                  value: a.id,
                  label: parent ? `${parent.name} › ${a.name}` : a.name,
                  icon: a.icon,
                  color: a.color,
                };
              }),
            ]}
          />

          <AppSelect
            label="Categoria"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              {
                value: 'all',
                label: 'Todas as Categorias',
                icon: 'Layers',
                color: '#1877F2',
              },
              ...workspace.categories
                .filter((c) => !c.parentId)
                .map((c) => ({
                  value: c.id,
                  label: c.name,
                  icon: c.icon,
                  color: c.color,
                })),
            ]}
          />

          <AppSelect
            label="Situação"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as any)}
            options={[
              {
                value: 'all',
                label: 'Todas (Efetivadas e Pendentes)',
                icon: 'Filter',
                color: '#1877F2',
              },
              {
                value: 'paid',
                label: 'Somente Efetivadas',
                icon: 'CheckCircle2',
                color: '#109868',
              },
              {
                value: 'pending',
                label: 'Somente Pendentes',
                icon: 'Clock',
                color: '#F0B400',
              },
            ]}
          />
        </div>
      )}

      {/* Pill Indicando Filtro de Conta Ativo */}
      {accountFilter !== 'all' && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#1877F2]/15 border border-[#1877F2]/30 text-xs text-[#60A5FA]">
          <div className="flex items-center gap-2 min-w-0">
            <Landmark size={14} className="shrink-0" />
            <span className="truncate">
              Exibindo extrato da conta:{' '}
              <strong className="text-white">
                {workspace.accounts.find((a) => a.id === accountFilter)?.name || 'Conta'}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setAccountFilter('all');
              onClearAccountFilter?.();
            }}
            className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer transition shrink-0"
          >
            <X size={12} />
            Remover filtro
          </button>
        </div>
      )}

      {/* Lista de Transações (Grade de 3 Zonas Limpa estilo Minhas Finanças) */}
      <div className="mf-card rounded-2xl overflow-hidden">
        {entries.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-black/20 flex items-center justify-center mx-auto text-slate-400">
              <ListOrdered size={22} />
            </div>
            <div className="text-sm font-bold text-white">
              Nenhuma transação encontrada
            </div>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Não há registros para este mês com os filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {pageEntries.map((entry) => {
              if (entry.kind === 'payment') {
                const { payment } = entry;
                const account = workspace.accounts.find((item) => item.id === payment.accountId);
                return (
                  <div key={payment.id} className="px-4 py-3.5 hover:bg-white/[0.04] transition flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-purple-600 on-vivid">
                        <Landmark size={18} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs sm:text-sm font-bold text-white truncate">{entry.label}</div>
                        <div className="text-[11px] text-slate-400 truncate mt-0.5">
                          {account?.name || 'Conta'} • Fatura {payment.invoiceMonth} • Pagamento
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs sm:text-sm font-extrabold text-[#D94332] whitespace-nowrap">-{formatCurrency(payment.amount)}</div>
                      <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1 mt-0.5">
                        {formatDateBR(payment.paidDate).slice(0, 5)}
                        <CheckCircle2 size={13} className="text-[#109868]" aria-label="Pagamento efetuado" />
                      </div>
                    </div>
                  </div>
                );
              }
              const { tx } = entry;
              const cat = workspace.categories.find((c) => c.id === tx.categoryId);
              const subcat = workspace.categories.find(
                (c) => c.id === tx.subcategoryId
              );
              const acc = workspace.accounts.find((a) => a.id === tx.accountId);
              const card = workspace.cards.find((c) => c.id === tx.cardId);
              const effectiveAmount = getEffectiveTransactionAmount(tx, viewFilter);
              const signedAmount = tx.type === 'expense' ? -effectiveAmount : effectiveAmount;
              const isPrivateToPartner =
                tx.responsibility !== 'split' && tx.responsibility !== sessionRole;

              return (
                <div
                  key={tx.id}
                  className="px-4 py-3.5 hover:bg-white/[0.04] transition flex items-center justify-between gap-3"
                >
                  {/* ZONA 1 (Esquerda): Avatar Circular Sólido da Categoria (40x40px) */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 on-vivid shadow-xs"
                      style={{ backgroundColor: cat?.color || '#1877F2' }}
                    >
                      <DynamicIcon name={cat?.icon || 'Wallet'} size={18} />
                    </span>

                    {/* ZONA 2 (Centro): Linha 1 (Descrição) + Linha 2 (Conta/Cartão + Categoria + Split) */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-white truncate">
                          {tx.description}
                        </span>
                        {tx.recurrenceType === 'installment' && tx.totalInstallments && tx.totalInstallments > 1 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-white/10 text-slate-300 text-[10px] font-bold shrink-0">
                            {tx.installmentNumber}/{tx.totalInstallments}
                          </span>
                        )}
                        {tx.refundedTransactionId && (
                          <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-300 text-[10px] font-bold shrink-0">
                            Estorno
                          </span>
                        )}
                        {tx.isAdvancePayment && (
                          <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">
                            Adiantado
                          </span>
                        )}
                        {tx.responsibility === 'split' && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA] text-[10px] font-bold shrink-0">
                            Casal
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {tx.paymentMethod === 'credit_card'
                          ? `${card?.name || 'Cartão'}${card?.lastFourDigits ? ` (•••• ${card.lastFourDigits})` : ''} • Fatura ${tx.invoiceMonth || ''}`
                          : acc?.name || 'Conta'}{' '}
                        • {cat?.name || 'Transferência'}
                        {subcat ? ` > ${subcat.name}` : ''}
                      </div>
                    </div>
                  </div>

                  {/* ZONA 3 (Direita): Valor + Data/Status + Ações */}
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <div
                        className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                          tx.type === 'transfer'
                            ? 'text-[#1877F2]'
                            : signedAmount >= 0 ? 'text-[#109868]' : 'text-[#D94332]'
                        }`}
                      >
                        {signedAmount < 0 ? '-' : '+'}
                        {formatCurrency(Math.abs(signedAmount))}
                      </div>

                      <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1 mt-0.5">
                        <span>{formatDateBR(tx.dueDate).slice(0, 5)}</span>
                        <button
                          type="button"
                          disabled={isPrivateToPartner || tx.paymentMethod === 'credit_card'}
                          onClick={() => onToggleTxStatus(tx)}
                          title={
                            tx.paymentMethod === 'credit_card'
                              ? 'Situação controlada pelo pagamento da fatura'
                              : tx.status === 'paid'
                              ? 'Efetivada (clique para pendente)'
                              : 'Pendente (clique para efetivar)'
                          }
                          className={`inline-flex items-center ${
                            isPrivateToPartner || tx.paymentMethod === 'credit_card'
                              ? 'opacity-50 cursor-not-allowed'
                              : 'cursor-pointer hover:scale-110 transition'
                          }`}
                        >
                          {tx.status === 'paid' ? (
                            <CheckCircle2 size={13} className="text-[#109868]" />
                          ) : (
                            <Clock size={13} className="text-amber-500" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Ações (Duplicar, Editar, Excluir) */}
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateTx(tx)}
                        title="Duplicar lançamento"
                        className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-[#1877F2] cursor-pointer transition"
                      >
                        <Copy size={14} />
                      </button>

                      {isPrivateToPartner ? (
                        <span
                          className="p-1.5 text-slate-400"
                          title={`Privado de ${
                            tx.responsibility === 'me'
                              ? meMember.name
                              : partnerMember.name
                          }`}
                        >
                          <Lock size={14} />
                        </span>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditTx(tx)}
                            title="Editar"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                          >
                            <Edit3 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTx(tx)}
                            title="Excluir"
                            className="p-1.5 rounded-lg hover:bg-[#D94332]/15 text-slate-500 dark:text-slate-400 hover:text-[#D94332] cursor-pointer transition"
                          >
                            <Trash2 size={14} />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {entries.length > 0 && (
          <div className="px-4 py-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="whitespace-nowrap">
              Exibindo <strong className="text-slate-800 dark:text-slate-200">{(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, entries.length)}</strong> de {entries.length} transações
            </span>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <span>Por página</span>
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 p-0.5" role="group" aria-label="Transações por página">
                {([10, 20, 50] as const).map((size) => (
                  <button key={size} type="button" onClick={() => setPageSize(size)}
                    aria-label={`Exibir ${size} transações por página`}
                    aria-pressed={pageSize === size}
                    className={`min-w-8 px-2 py-1 rounded-md font-semibold transition cursor-pointer ${pageSize === size
                      ? 'bg-slate-200 dark:bg-white/15 text-slate-900 dark:text-white'
                      : 'hover:bg-slate-100 dark:hover:bg-white/10'}`}>
                    {size}
                  </button>
                ))}
              </div>
              <span className="ml-auto sm:ml-2 whitespace-nowrap">Página {currentPage} de {pageCount}</span>
              <div className="inline-flex items-center gap-1">
                <button type="button" onClick={() => setPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1} aria-label="Página anterior"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
                  <ChevronLeft size={15} />
                </button>
                <button type="button" onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
                  disabled={currentPage === pageCount} aria-label="Próxima página"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer">
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Rodapé Resumo Fixo (Fiel ao IMG_2155: Efetivadas, Pendentes e Pílula de Total) */}
        <div className="px-4 py-3 bg-black/25 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-[#109868] shrink-0" />
              <span className="text-slate-400">Efetivadas:</span>
              <strong className="text-white whitespace-nowrap">
                {formatCurrency(Math.abs(paidSum))}
              </strong>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-amber-500 shrink-0" />
              <span className="text-slate-400">Pendentes:</span>
              <strong className="text-white whitespace-nowrap">
                {formatCurrency(Math.abs(pendingSum))}
              </strong>
            </div>
          </div>

          <div
            className="px-3.5 py-1.5 rounded-full text-xs font-extrabold whitespace-nowrap"
            style={{
              backgroundColor: `${activeThemeColor}20`,
              color: activeThemeColor,
            }}
          >
            Total: {formatCurrency(netSum)}
          </div>
        </div>
      </div>
    </div>
  );
}
