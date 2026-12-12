import { matchesSearch, transactionMatchesSearch } from '../lib/search';
import { Collapse, DUR_IN, usePresence } from '../lib/motion';
import React, { useMemo, useState } from 'react';
import { differenceInCalendarDays, format, parseISO, startOfDay } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  CreditCard,
  GlobalViewFilter,
  InvoicePayment,
  PaymentMethod,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  calculateCardLimitAndInvoice,
  doesTransactionMatchView,
  formatCurrency,
  formatDateBR,
  getEffectiveTransactionAmount,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { getBankLogoByIcon } from '../lib/bankLogos';
import { AppSelect } from './ui/AppSelect';
import { AppModal } from './ui/AppModal';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { buildStatementDays, StatementItem, StatementList } from './StatementList';
import { StatementEvolution } from './StatementEvolution';
import { CardIssuerLogo } from './ui/CardPicker';
import { DEFAULT_STATEMENT_PREFS, StatementPrefs } from '../lib/statementPrefs';
import { statementInitialBalance } from '../lib/balanceProjection';
import {
  Plus,
  Copy,
  Edit3,
  Trash2,
  Check,
  CheckCircle2,
  Clock,
  CalendarX2,
  Lock,
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowLeftRight,
  ListOrdered,
  Landmark,
  X,
  ChevronLeft,
  ChevronRight,
  Receipt,
  EyeOff,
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
  /** Opções do Extrato ("Configurar extrato"). */
  statementPrefs?: StatementPrefs;
  /** Botão "Evolução" do Extrato: gráficos de saldo, entradas e saídas ao lado da lista. */
  showStatementEvolution?: boolean;
  /** Contadores incrementados pela Topbar para abrir filtros / exportar CSV */
  toggleFiltersTrigger: number;
  exportTrigger: number;
  onOpenNewTx: (type: 'expense' | 'income', method?: PaymentMethod, accountId?: string, customDate?: string, cardId?: string) => void;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
  onToggleTxStatus: (tx: Transaction) => void;
}

type DueVisualState = 'paid' | 'overdue' | 'due_soon' | 'upcoming';

function getDueVisualState(status: 'paid' | 'pending', dueDateStr: string): {
  state: DueVisualState;
  daysDiff: number;
  tooltip: string;
} {
  if (status === 'paid') {
    return { state: 'paid', daysDiff: 0, tooltip: 'Pago' };
  }
  const today = startOfDay(new Date());
  const due = startOfDay(parseISO(dueDateStr));
  const daysDiff = differenceInCalendarDays(due, today);

  if (daysDiff < 0) {
    const abs = Math.abs(daysDiff);
    return {
      state: 'overdue',
      daysDiff,
      tooltip: `Vencido há ${abs} ${abs === 1 ? 'dia' : 'dias'}`,
    };
  }
  if (daysDiff <= 3) {
    return {
      state: 'due_soon',
      daysDiff,
      tooltip: daysDiff === 0 ? 'Vence hoje' : `Vence em ${daysDiff} ${daysDiff === 1 ? 'dia' : 'dias'}`,
    };
  }
  return {
    state: 'upcoming',
    daysDiff,
    tooltip: `A vencer em ${daysDiff} dias`,
  };
}

function StatusBadgeIcon({
  state,
  isInvoice = false,
}: {
  state: DueVisualState;
  isInvoice?: boolean;
}) {
  if (state === 'paid') {
    return (
      <span className="w-8 h-8 rounded-full bg-[#109868]/15 text-[#109868] inline-flex items-center justify-center shrink-0">
        <Check size={15} strokeWidth={2.5} />
      </span>
    );
  }
  if (state === 'overdue') {
    return (
      <span className="w-8 h-8 rounded-full bg-[#D94332]/15 text-[#D94332] inline-flex items-center justify-center shrink-0">
        <CalendarX2 size={15} />
      </span>
    );
  }
  if (state === 'due_soon') {
    return (
      <span className="w-8 h-8 rounded-full bg-amber-500/18 text-amber-600 dark:text-amber-400 inline-flex items-center justify-center shrink-0">
        <Clock size={15} />
      </span>
    );
  }
  return (
    <span
      className={`w-8 h-8 rounded-full inline-flex items-center justify-center shrink-0 ${
        isInvoice
          ? 'bg-slate-200/80 text-slate-700 dark:bg-white/10 dark:text-slate-300'
          : 'bg-slate-200/80 text-slate-800 dark:bg-white/10 dark:text-slate-300'
      }`}
    >
      <Clock size={15} />
    </span>
  );
}

interface InvoiceEntry {
  kind: 'invoice';
  card: CreditCard;
  date: string;
  closingDateStr: string;
  amount: number;
  remaining: number;
  isPaid: boolean;
  invoiceStatus: 'paid' | 'closed' | 'open';
  label: string;
  transactions: Transaction[];
}

type TableEntry =
  | {
      kind: 'transaction';
      tx: Transaction;
      date: string;
      amount: number;
      label: string;
    }
  | {
      kind: 'payment';
      payment: InvoicePayment;
      date: string;
      amount: number;
      label: string;
    }
  | InvoiceEntry;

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
  statementPrefs = DEFAULT_STATEMENT_PREFS,
  showStatementEvolution = false,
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
  const [pageSize, setPageSize] = useState<10 | 20 | 50>(20);
  const [page, setPage] = useState(1);
  const [activeInvoiceCardId, setActiveInvoiceCardId] = useState<string | null>(null);

  React.useEffect(() => {
    setPage(1);
  }, [selectedMonth, typeFilter, statusFilter, categoryFilter, accountFilter, search, sortMode, dateFilterMode, pageSize]);

  React.useEffect(() => {
    if (initialAccountFilter) {
      setAccountFilter(initialAccountFilter);
    }
  }, [initialAccountFilter]);

  const meMember = workspace.members.find((m) => m.role === 'me') || { name: 'Membro 1' };
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || { name: 'Membro 2' };

  // Transações do mês que batem com o filtro de visualização
  const monthTransactions = useMemo(() => {
    return workspace.transactions.filter((tx) => {
      if (!doesTransactionMatchView(tx, viewFilter)) return false;
      const refMonth =
        tx.paymentMethod === 'credit_card' &&
        tx.invoiceMonth &&
        dateFilterMode === 'dueDate'
          ? tx.invoiceMonth
          : (dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate).slice(0, 7);
      return refMonth === selectedMonth;
    });
  }, [workspace.transactions, viewFilter, dateFilterMode, selectedMonth]);

  // Transações filtradas completas (para somatórios e exportação CSV)
  const filtered = useMemo(() => {
    return monthTransactions.filter((tx) => {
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
        const card = tx.cardId ? workspace.cards.find((c) => c.id === tx.cardId) : undefined;
        const matchesAcc =
          tx.accountId === accountFilter ||
          tx.destinationAccountId === accountFilter ||
          card?.defaultAccountId === accountFilter;
        if (!matchesAcc) return false;
      }
      if (search.trim() && !transactionMatchesSearch(search, tx, workspace)) return false;
      return true;
    });
  }, [monthTransactions, typeFilter, statusFilter, categoryFilter, accountFilter, search, workspace]);

  // Consolida despesas de cartão em 1 única linha por cartão (exceto quando filtrando por texto/categoria específica)
  const isStatement = typeFilter === 'all';
  const shouldGroupCardInvoices =
    (typeFilter === 'expense' || (isStatement && statementPrefs.groupCards)) &&
    categoryFilter === 'all' &&
    !search.trim();

  const invoiceEntries = useMemo<InvoiceEntry[]>(() => {
    if (!shouldGroupCardInvoices) return [];
    const results: InvoiceEntry[] = [];

    for (const card of workspace.cards) {
      if (accountFilter !== 'all' && card.defaultAccountId !== accountFilter) continue;

      const cardTxs = monthTransactions.filter(
        (tx) =>
          tx.paymentMethod === 'credit_card' &&
          tx.cardId === card.id &&
          (tx.type === 'expense' || tx.isRefund)
      );
      if (cardTxs.length === 0) continue;

      const stats = calculateCardLimitAndInvoice(
        card,
        workspace.transactions,
        workspace.invoicePayments,
        selectedMonth,
        workspace.creditCardMonths || []
      );
      if (stats.monthInvoiceTotal <= 0) continue;

      const invStatus: 'paid' | 'pending' = stats.isPaid ? 'paid' : 'pending';
      if (statusFilter !== 'all' && invStatus !== statusFilter) continue;

      results.push({
        kind: 'invoice',
        card,
        date: stats.dueDateStr,
        closingDateStr: stats.closingDateStr,
        amount: stats.monthInvoiceTotal,
        remaining: stats.monthInvoiceRemaining,
        isPaid: stats.isPaid,
        invoiceStatus: stats.invoiceStatus,
        label: card.name,
        transactions: cardTxs.sort((a, b) =>
          (b.purchaseDate || b.registrationDate).localeCompare(a.purchaseDate || a.registrationDate)
        ),
      });
    }

    return results;
  }, [
    shouldGroupCardInvoices,
    workspace.cards,
    workspace.transactions,
    workspace.invoicePayments,
    workspace.creditCardMonths,
    monthTransactions,
    selectedMonth,
    accountFilter,
    statusFilter,
  ]);

  // Pagamentos de fatura aparecem apenas no Extrato quando não agrupados
  const filteredPayments = useMemo(() => {
    if (typeFilter !== 'all' || categoryFilter !== 'all' || statusFilter === 'pending' || shouldGroupCardInvoices) {
      return [];
    }
    return (workspace.invoicePayments || []).filter((payment) => {
      if (payment.paidDate.slice(0, 7) !== selectedMonth) return false;
      if (accountFilter !== 'all' && payment.accountId !== accountFilter) return false;
      const cardName = workspace.cards.find((card) => card.id === payment.cardId)?.name || '';
      const accountName = workspace.accounts.find((a) => a.id === payment.accountId)?.name;
      return matchesSearch(search, `Pagamento de fatura ${cardName}`, accountName, payment.notes, payment.amount);
    });
  }, [typeFilter, categoryFilter, statusFilter, shouldGroupCardInvoices, workspace.invoicePayments, workspace.cards, workspace.accounts, selectedMonth, accountFilter, search]);

  const entries = useMemo<TableEntry[]>(() => {
    const nonCardTransactions = shouldGroupCardInvoices
      ? filtered.filter((tx) => tx.paymentMethod !== 'credit_card')
      : filtered;

    const list: TableEntry[] = [
      ...nonCardTransactions.map((tx) => ({
        kind: 'transaction' as const,
        tx,
        date: tx.dueDate,
        amount: getEffectiveTransactionAmount(tx, viewFilter),
        label: tx.description,
      })),
      ...invoiceEntries,
      ...filteredPayments.map((payment) => ({
        kind: 'payment' as const,
        payment,
        date: payment.paidDate,
        amount: payment.amount,
        label: `Pagamento de fatura: ${workspace.cards.find((card) => card.id === payment.cardId)?.name || 'Cartão de crédito'}`,
      })),
    ];

    return list.sort((a, b) => {
      if (sortMode === 'amount-desc') return b.amount - a.amount;
      if (sortMode === 'alpha') return a.label.localeCompare(b.label, 'pt-BR');
      return sortMode === 'date-asc' ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date);
    });
  }, [shouldGroupCardInvoices, filtered, invoiceEntries, filteredPayments, viewFilter, sortMode, workspace.cards]);

  // Extrato: contas consideradas no saldo e itens agrupados por dia.
  const statementAccountIds = useMemo(
    () =>
      new Set(
        workspace.accounts
          .filter((a) => !a.archivedAt && (!statementPrefs.onlyTotalAccounts || a.includeInTotal))
          .map((a) => a.id)
      ),
    [workspace.accounts, statementPrefs.onlyTotalAccounts]
  );
  const statementItems = useMemo<StatementItem[]>(() => {
    if (!isStatement) return [];
    const counts = (accountId?: string | null) => !accountId || statementAccountIds.has(accountId);
    const accountName = (id?: string | null) => workspace.accounts.find((a) => a.id === id)?.name;
    const out: StatementItem[] = [];
    for (const entry of entries) {
      if (entry.kind === 'invoice') {
        const pending = !entry.isPaid;
        if (pending ? !statementPrefs.showPending : !statementPrefs.showPaid) continue;
        if (!counts(entry.card.defaultAccountId)) continue;
        out.push({
          key: `inv-${entry.card.id}`,
          date: entry.date,
          label: `Fatura ${entry.card.name}`,
          sublabel: `${entry.transactions.length} ${entry.transactions.length === 1 ? 'compra' : 'compras'}${
            accountName(entry.card.defaultAccountId) ? ` · ${accountName(entry.card.defaultAccountId)}` : ''
          }`,
          amount: -entry.amount,
          effect: -entry.amount,
          pending,
          avatar: <CardIssuerLogo card={entry.card} size={32} />,
          onClick: () => setActiveInvoiceCardId(entry.card.id),
        });
        continue;
      }
      if (entry.kind === 'payment') {
        if (!statementPrefs.showPaid || !counts(entry.payment.accountId)) continue;
        out.push({
          key: entry.payment.id,
          date: entry.date,
          label: entry.label,
          sublabel: accountName(entry.payment.accountId),
          amount: -entry.amount,
          // As compras do cartão já entram no saldo quando não agrupadas.
          effect: 0,
          pending: false,
          avatar: (
            <span className="w-8 h-8 rounded-full bg-purple-500/15 text-purple-500 flex items-center justify-center">
              <Receipt size={15} />
            </span>
          ),
        });
        continue;
      }
      const { tx } = entry;
      const pending = tx.status !== 'paid';
      if (pending ? !statementPrefs.showPending : !statementPrefs.showPaid) continue;
      const val = entry.amount;
      const card = tx.cardId ? workspace.cards.find((c) => c.id === tx.cardId) : undefined;
      let amount: number;
      let effect: number;
      let sublabel: string | undefined;
      let neutral = false;
      if (tx.type === 'transfer') {
        const fromIn = counts(tx.accountId);
        const toIn = counts(tx.destinationAccountId);
        if (!fromIn && !toIn) continue;
        effect = (toIn ? val : 0) - (fromIn ? val : 0);
        neutral = fromIn && toIn;
        amount = neutral ? val : effect;
        sublabel = `${accountName(tx.accountId) || '—'} → ${accountName(tx.destinationAccountId) || '—'}`;
      } else {
        const accId = card ? card.defaultAccountId : tx.accountId;
        if (!counts(accId)) continue;
        const isIn = tx.type === 'income' || (tx.type === 'expense' && tx.isRefund);
        amount = isIn ? val : -val;
        effect = amount;
        sublabel = card ? card.name : accountName(tx.accountId);
      }
      if (tx.isIgnored) effect = 0;
      const cat = workspace.categories.find((c) => c.id === tx.categoryId);
      const subcat = workspace.categories.find((c) => c.id === tx.subcategoryId);
      const color = tx.type === 'transfer' ? '#F0B400' : cat?.color || '#1877F2';
      out.push({
        key: tx.id,
        date: entry.date,
        label: tx.description,
        sublabel,
        amount,
        effect,
        neutral,
        pending,
        ignored: tx.isIgnored,
        category: cat ? { label: subcat ? `${cat.name} › ${subcat.name}` : cat.name, color: cat.color } : undefined,
        // Compra no cartão (sem agrupar): logo do cartão; demais: ícone da categoria em branco.
        avatar: card ? (
          <CardIssuerLogo card={card} size={32} />
        ) : (
          <span className="w-8 h-8 rounded-full flex items-center justify-center text-white" style={{ backgroundColor: color }}>
            <DynamicIcon name={tx.type === 'transfer' ? 'ArrowLeftRight' : cat?.icon || 'Tag'} size={15} />
          </span>
        ),
        onClick: () => onEditTx(tx),
      });
    }
    return out;
  }, [isStatement, entries, statementPrefs, statementAccountIds, workspace.accounts, workspace.cards, workspace.categories, onEditTx]);
  const statementStartBalance = useMemo(
    () =>
      isStatement && statementPrefs.includeInitialBalance
        ? statementInitialBalance(workspace, selectedMonth, viewFilter, statementPrefs.onlyTotalAccounts)
        : 0,
    [isStatement, statementPrefs.includeInitialBalance, statementPrefs.onlyTotalAccounts, workspace, selectedMonth, viewFilter]
  );

  // Painel "Evolução": abre/fecha animado (a coluna encolhe e o painel some antes de desmontar).
  const evolutionOpen = isStatement && showStatementEvolution;
  const evolutionPresence = usePresence(evolutionOpen, DUR_IN);
  const statementDays = useMemo(
    () => (isStatement && evolutionPresence.mounted ? buildStatementDays(statementItems, statementStartBalance, statementPrefs) : []),
    [isStatement, evolutionPresence.mounted, statementItems, statementStartBalance, statementPrefs]
  );

  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageEntries = entries.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Somatórios do rodapé
  let paidSum = 0;
  let pendingSum = 0;
  let incomeSum = 0;
  let expenseSum = 0;

  for (const tx of filtered) {
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    // Ignorados nos totais continuam na lista, mas fora dos somatórios.
    if (tx.type === 'transfer' || tx.isIgnored) continue;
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
    const csv = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `transacoes_${selectedMonth}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleExportRef = React.useRef(handleExportCSV);
  handleExportRef.current = handleExportCSV;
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

  // Fatura selecionada para o modal de extrato
  const activeInvoice = useMemo(() => {
    if (!activeInvoiceCardId) return null;
    return invoiceEntries.find((inv) => inv.card.id === activeInvoiceCardId) || null;
  }, [activeInvoiceCardId, invoiceEntries]);

  const groupedInvoiceTransactions = useMemo(() => {
    if (!activeInvoice) return [];
    const groups = new Map<string, Transaction[]>();
    for (const tx of activeInvoice.transactions) {
      const dateKey = (tx.purchaseDate || tx.registrationDate).slice(0, 10);
      const list = groups.get(dateKey) || [];
      list.push(tx);
      groups.set(dateKey, list);
    }
    return Array.from(groups.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [activeInvoice]);

  const renderAccountCell = (accountId?: string | null) => {
    const acc = accountId ? workspace.accounts.find((a) => a.id === accountId) : undefined;
    if (!acc) {
      return (
        <span className="text-xs text-slate-400 truncate block" title="Sem conta vinculada">
          Sem conta vinculada
        </span>
      );
    }
    const bank = getBankLogoByIcon(acc.icon);
    return (
      <div className="flex items-center gap-2.5 min-w-0" title={acc.name}>
        <span
          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 overflow-hidden shadow-xs"
          style={{ backgroundColor: bank ? bank.badgeBg : acc.color || '#1877F2' }}
        >
          <DynamicIcon name={acc.icon || 'Landmark'} size={14} className={bank ? '' : 'text-white'} />
        </span>
        <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
          {acc.name}
        </span>
      </div>
    );
  };

  return (
    <div className="space-y-4 animate-screen-slide">
      {/* Sub-abas: Despesas | Receitas | Transferências | Extrato */}
      <div className="mf-card rounded-2xl p-2">
        <div className="grid grid-cols-4 gap-1 bg-slate-100 dark:bg-black/20 p-1 rounded-xl">
          {(
            [
              { id: 'expense', label: 'Despesas', short: 'Despesas', icon: ArrowDownCircle, vivid: 'btn-vivid-crimson' },
              { id: 'income', label: 'Receitas', short: 'Receitas', icon: ArrowUpCircle, vivid: 'btn-vivid-emerald' },
              { id: 'transfer', label: 'Transferências', short: 'Transf.', icon: ArrowLeftRight, vivid: 'btn-vivid-amber' },
              { id: 'all', label: 'Extrato', short: 'Extrato', icon: ListOrdered, vivid: 'btn-vivid-blue' },
            ] as const
          ).map(({ id, label, short, icon: Icon, vivid }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTypeFilter(id)}
              className={`py-2 px-1 sm:px-2.5 rounded-lg text-[13px] sm:text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                typeFilter === id
                  ? `${vivid} on-vivid`
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon size={14} className="hidden sm:block shrink-0" />
              <span className="truncate sm:hidden">{short}</span>
              <span className="truncate hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Painel Expansível de Filtros */}
      <Collapse open={showFilters}>
        <div className="mf-card rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <AppSelect
            label="Conta Bancária / Carteira"
            value={accountFilter}
            onChange={(v) => {
              setAccountFilter(v);
              if (v === 'all') onClearAccountFilter?.();
            }}
            options={[
              { value: 'all', label: 'Todas as Contas', icon: 'Layers', color: '#1877F2' },
              ...workspace.accounts.map((a) => ({
                value: a.id,
                label: a.name,
                icon: a.icon,
                color: a.color,
              })),
            ]}
          />

          <AppSelect
            label="Categoria"
            value={categoryFilter}
            onChange={setCategoryFilter}
            options={[
              { value: 'all', label: 'Todas as Categorias', icon: 'Layers', color: '#1877F2' },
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
            onChange={(v) => setStatusFilter(v as 'all' | 'paid' | 'pending')}
            options={[
              { value: 'all', label: 'Todas (Efetivadas e Pendentes)', icon: 'Filter', color: '#1877F2' },
              { value: 'paid', label: 'Somente Efetivadas', icon: 'CheckCircle2', color: '#109868' },
              { value: 'pending', label: 'Somente Pendentes', icon: 'Clock', color: '#F0B400' },
            ]}
          />
        </div>
      </Collapse>

      {/* Pill Indicando Filtro de Conta Ativo */}
      {accountFilter !== 'all' && (
        <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-xl bg-[#1877F2]/15 border border-[#1877F2]/30 text-xs text-[#60A5FA]">
          <div className="flex items-center gap-2 min-w-0">
            <Landmark size={14} className="shrink-0" />
            <span className="truncate">
              Exibindo extrato da conta:{' '}
              <strong className="text-slate-900 dark:text-white">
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
            className="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-800 dark:text-white font-bold text-xs flex items-center gap-1 cursor-pointer transition shrink-0"
          >
            <X size={12} />
            Remover filtro
          </button>
        </div>
      )}

      <div className={isStatement ? 'mf-stmt-layout' : ''} data-open={evolutionOpen}>
      {/* Tabela de Transações com colunas fixas, títulos claros e respiro entre elementos */}
      <div className="mf-card rounded-2xl overflow-hidden">
        {(isStatement ? statementItems.length === 0 : entries.length === 0) ? (
          <div className="p-12 text-center space-y-2">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-black/20 flex items-center justify-center mx-auto text-slate-400">
              <ListOrdered size={22} />
            </div>
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              {search.trim() ? `Nada encontrado para "${search.trim()}"` : 'Nenhuma transação encontrada'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
              {search.trim()
                ? 'A busca olha descrição, categoria, conta, cartão, tags, observações e valor deste mês.'
                : 'Não há registros para este mês com os filtros selecionados.'}
            </p>
          </div>
        ) : isStatement ? (
          <StatementList items={statementItems} initialBalance={statementStartBalance} prefs={statementPrefs} hideBalances={Boolean(search.trim())} />
        ) : (
          <>
            {/* Versão Desktop: Tabela semântica com larguras fixas */}
            <div
              role="region"
              aria-label="Lista de transações"
              tabIndex={0}
              className="hidden md:block overflow-x-auto focus:outline-none"
            >
              <table className="w-full table-fixed min-w-[54rem] border-collapse">
                <colgroup>
                  <col className="w-[4.75rem]" />
                  <col className="w-[29%]" />
                  <col className="w-[23%]" />
                  <col className="w-[19%]" />
                  <col className="w-[6.75rem]" />
                  <col className="w-[7.75rem]" />
                  <col className="w-[6.5rem]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-white/[0.02]">
                    <th scope="col" className="py-3.5 px-4 text-center whitespace-nowrap">
                      Situação
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-left whitespace-nowrap">
                      Descrição
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-left whitespace-nowrap">
                      Categoria
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-left whitespace-nowrap">
                      Conta
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-left whitespace-nowrap">
                      Data
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">
                      Valor
                    </th>
                    <th scope="col" className="py-3.5 px-4 text-right whitespace-nowrap">
                      Ações
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-white/8">
                  {pageEntries.map((entry) => {
                    if (entry.kind === 'invoice') {
                      const dueInfo = getDueVisualState(entry.isPaid ? 'paid' : 'pending', entry.date);
                      const statusPill = entry.isPaid
                        ? { text: 'Fatura paga', cls: 'bg-[#109868]/15 text-[#109868]' }
                        : entry.invoiceStatus === 'closed'
                        ? { text: 'Fatura fechada', cls: 'bg-[#D94332]/15 text-[#D94332]' }
                        : { text: 'Fatura aberta', cls: 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]' };

                      return (
                        <tr
                          key={`inv-${entry.card.id}`}
                          onClick={() => setActiveInvoiceCardId(entry.card.id)}
                          className="hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition cursor-pointer"
                        >
                          <td className="py-3.5 px-4 text-center">
                            <span title={dueInfo.tooltip} className="inline-flex">
                              <StatusBadgeIcon state={dueInfo.state} isInvoice />
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="text-sm font-bold text-slate-900 dark:text-white truncate"
                                title={`Fatura ${entry.card.name} (${entry.transactions.length} compras)`}
                              >
                                {entry.card.name}
                              </span>
                              <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
                                ({entry.transactions.length})
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="shrink-0">
                                <CardBrandLogo brand={entry.card.brand} size={20} />
                              </span>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold truncate ${statusPill.cls}`}
                                title={statusPill.text}
                              >
                                {statusPill.text}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            {renderAccountCell(entry.card.defaultAccountId)}
                          </td>
                          <td className="py-3.5 px-4 text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {formatDateBR(entry.date)}
                          </td>
                          <td className="py-3.5 px-4 text-right text-sm font-extrabold text-[#D94332] whitespace-nowrap tabular-nums">
                            {formatCurrency(entry.amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setActiveInvoiceCardId(entry.card.id);
                              }}
                              title="Ver compras da fatura"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-[#1877F2]/15 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-[#1877F2] dark:hover:text-[#60A5FA] cursor-pointer transition whitespace-nowrap"
                            >
                              <Receipt size={13} />
                              Extrato
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    if (entry.kind === 'payment') {
                      const { payment } = entry;
                      return (
                        <tr key={payment.id} className="hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition">
                          <td className="py-3.5 px-4 text-center">
                            <span title="Pagamento efetuado" className="inline-flex">
                              <StatusBadgeIcon state="paid" />
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate block" title={entry.label}>
                              {entry.label}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-600 dark:text-purple-300 truncate max-w-full">
                              Pagamento de fatura
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {renderAccountCell(payment.accountId)}
                          </td>
                          <td className="py-3.5 px-4 text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                            {formatDateBR(payment.paidDate)}
                          </td>
                          <td className="py-3.5 px-4 text-right text-sm font-extrabold text-[#D94332] whitespace-nowrap tabular-nums">
                            -{formatCurrency(payment.amount)}
                          </td>
                          <td className="py-3.5 px-4 text-right text-xs text-slate-400">—</td>
                        </tr>
                      );
                    }

                    const { tx } = entry;
                    const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                    const subcat = workspace.categories.find((c) => c.id === tx.subcategoryId);
                    const card = tx.cardId ? workspace.cards.find((c) => c.id === tx.cardId) : undefined;
                    const effectiveAmount = getEffectiveTransactionAmount(tx, viewFilter);
                    const signedAmount = tx.type === 'expense' ? -effectiveAmount : effectiveAmount;
                    const isPrivateToPartner =
                      tx.responsibility !== 'split' && tx.responsibility !== sessionRole;
                    const dueInfo = getDueVisualState(tx.status, tx.dueDate);
                    const catColor = cat?.color || '#1877F2';
                    const catFullLabel = subcat ? `${cat?.name || 'Geral'} › ${subcat.name}` : cat?.name || (tx.type === 'transfer' ? 'Transferência' : 'Geral');

                    return (
                      <tr
                        key={tx.id}
                        className="hover:bg-slate-100/70 dark:hover:bg-white/[0.04] transition"
                      >
                        {/* Situação */}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            disabled={isPrivateToPartner || tx.paymentMethod === 'credit_card'}
                            onClick={() => onToggleTxStatus(tx)}
                            title={
                              tx.paymentMethod === 'credit_card'
                                ? 'Situação controlada pelo pagamento da fatura'
                                : `${dueInfo.tooltip} (clique para alterar)`
                            }
                            className={`inline-flex items-center justify-center rounded-full ${
                              isPrivateToPartner || tx.paymentMethod === 'credit_card'
                                ? 'opacity-60 cursor-not-allowed'
                                : 'cursor-pointer hover:scale-105 transition'
                            }`}
                          >
                            <StatusBadgeIcon state={dueInfo.state} />
                          </button>
                        </td>

                        {/* Descrição */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="text-sm font-semibold text-slate-900 dark:text-white truncate"
                              title={tx.description}
                            >
                              {tx.description}
                            </span>
                            {tx.isIgnored && (
                              <span title="Ignorado nos totais" className="text-slate-400 shrink-0">
                                <EyeOff size={13} />
                              </span>
                            )}
                            {tx.recurrenceType === 'installment' &&
                              tx.totalInstallments &&
                              tx.totalInstallments > 1 &&
                              !tx.description.includes(`(${tx.installmentNumber}/${tx.totalInstallments})`) && (
                              <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-semibold shrink-0 whitespace-nowrap">
                                {tx.installmentNumber}/{tx.totalInstallments}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Categoria */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5 min-w-0" title={catFullLabel}>
                            <span
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold truncate max-w-full"
                              style={{
                                backgroundColor: `${catColor}22`,
                                color: catColor,
                              }}
                            >
                              <span className="truncate">{cat?.name || (tx.type === 'transfer' ? 'Transferência' : 'Geral')}</span>
                              {subcat && (
                                <span className="opacity-75 truncate">› {subcat.name}</span>
                              )}
                            </span>
                          </div>
                        </td>

                        {/* Conta */}
                        <td className="py-3.5 px-4">
                          {tx.paymentMethod === 'credit_card' && card ? (
                            <div className="flex items-center gap-2 min-w-0" title={`Cartão ${card.name}`}>
                              <CardBrandLogo brand={card.brand} size={20} />
                              <span className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                                {card.name}
                              </span>
                            </div>
                          ) : (
                            renderAccountCell(tx.accountId)
                          )}
                        </td>

                        {/* Data */}
                        <td className="py-3.5 px-4 text-sm text-slate-600 dark:text-slate-300 whitespace-nowrap tabular-nums">
                          {formatDateBR(tx.dueDate)}
                        </td>

                        {/* Valor */}
                        <td
                          className={`py-3.5 px-4 text-right text-sm font-extrabold whitespace-nowrap tabular-nums ${
                            tx.type === 'transfer'
                              ? 'text-[#1877F2] dark:text-[#60A5FA]'
                              : signedAmount >= 0
                              ? 'text-[#109868]'
                              : 'text-[#D94332]'
                          }`}
                        >
                          {typeFilter === 'expense' || typeFilter === 'income'
                            ? formatCurrency(Math.abs(signedAmount))
                            : `${signedAmount < 0 ? '-' : '+'}${formatCurrency(Math.abs(signedAmount))}`}
                        </td>

                        {/* Ações */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center justify-end gap-0.5">
                            <button
                              type="button"
                              onClick={() => onDuplicateTx(tx)}
                              title="Duplicar lançamento"
                              className="p-1.5 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-[#1877F2] cursor-pointer transition"
                            >
                              <Copy size={14} />
                            </button>
                            {isPrivateToPartner ? (
                              <span
                                className="p-1.5 text-slate-400"
                                title={`Privado de ${tx.responsibility === 'me' ? meMember.name : partnerMember.name}`}
                              >
                                <Lock size={14} />
                              </span>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => onEditTx(tx)}
                                  title="Editar"
                                  className="p-1.5 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                                >
                                  <Edit3 size={14} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onDeleteTx(tx)}
                                  title="Excluir"
                                  className="p-1.5 rounded-full hover:bg-[#D94332]/15 text-slate-500 dark:text-slate-400 hover:text-[#D94332] cursor-pointer transition"
                                >
                                  <Trash2 size={14} />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Versão Mobile: Cards empilhados limpos */}
            <div className="md:hidden divide-y divide-slate-200/70 dark:divide-white/10">
              {pageEntries.map((entry) => {
                if (entry.kind === 'invoice') {
                  const dueInfo = getDueVisualState(entry.isPaid ? 'paid' : 'pending', entry.date);
                  return (
                    <div
                      key={`mob-inv-${entry.card.id}`}
                      onClick={() => setActiveInvoiceCardId(entry.card.id)}
                      className="p-4 flex items-center justify-between gap-3 cursor-pointer hover:bg-white/[0.04]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StatusBadgeIcon state={dueInfo.state} isInvoice />
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {entry.card.name} ({entry.transactions.length})
                          </div>
                          <div className="text-xs text-slate-400 truncate">
                            Fatura • Vence {formatDateBR(entry.date)}
                          </div>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-[#D94332] whitespace-nowrap shrink-0">
                        {formatCurrency(entry.amount)}
                      </span>
                    </div>
                  );
                }
                if (entry.kind === 'payment') {
                  return (
                    <div key={`mob-pay-${entry.payment.id}`} className="p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <StatusBadgeIcon state="paid" />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">{entry.label}</div>
                          <div className="text-xs text-slate-400">{formatDateBR(entry.payment.paidDate)}</div>
                        </div>
                      </div>
                      <span className="text-sm font-extrabold text-[#D94332] whitespace-nowrap">
                        -{formatCurrency(entry.payment.amount)}
                      </span>
                    </div>
                  );
                }
                const { tx } = entry;
                const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                const acc = workspace.accounts.find((a) => a.id === tx.accountId);
                const effectiveAmount = getEffectiveTransactionAmount(tx, viewFilter);
                const signedAmount = tx.type === 'expense' ? -effectiveAmount : effectiveAmount;
                const dueInfo = getDueVisualState(tx.status, tx.dueDate);
                return (
                  <div key={`mob-tx-${tx.id}`} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button type="button" onClick={() => onToggleTxStatus(tx)} className="shrink-0">
                        <StatusBadgeIcon state={dueInfo.state} />
                      </button>
                      <div className="min-w-0 flex-1" onClick={() => onEditTx(tx)}>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white truncate flex items-center gap-1.5">
                          <span className="truncate">{tx.description}</span>
                          {tx.isIgnored && (
                            <span title="Ignorado nos totais" className="text-slate-400 shrink-0">
                              <EyeOff size={12} />
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-400 truncate">
                          {acc?.name || 'Conta'} • {cat?.name || 'Geral'} • {formatDateBR(tx.dueDate).slice(0, 5)}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-extrabold whitespace-nowrap shrink-0 ${
                        tx.type === 'transfer'
                          ? 'text-[#1877F2]'
                          : signedAmount >= 0
                          ? 'text-[#109868]'
                          : 'text-[#D94332]'
                      }`}
                    >
                      {formatCurrency(Math.abs(signedAmount))}
                    </span>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Paginação (o Extrato mostra o mês inteiro, agrupado por dia) */}
        {entries.length > 0 && !isStatement && (
          <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="whitespace-nowrap">
              Exibindo{' '}
              <strong className="text-slate-800 dark:text-slate-200">
                {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, entries.length)}
              </strong>{' '}
              de {entries.length} registros
            </span>
            <div className="flex flex-wrap items-center gap-2 sm:justify-end">
              <span>Por página</span>
              <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-white/10 p-0.5" role="group" aria-label="Registros por página">
                {([10, 20, 50] as const).map((size) => (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setPageSize(size)}
                    aria-pressed={pageSize === size}
                    className={`min-w-8 px-2 py-1 rounded-md font-semibold transition cursor-pointer ${
                      pageSize === size
                        ? 'bg-slate-200 dark:bg-white/15 text-slate-900 dark:text-white'
                        : 'hover:bg-slate-100 dark:hover:bg-white/10'
                    }`}
                  >
                    {size}
                  </button>
                ))}
              </div>
              <span className="ml-auto sm:ml-2 whitespace-nowrap">
                Página {currentPage} de {pageCount}
              </span>
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage === 1}
                  aria-label="Página anterior"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
                  disabled={currentPage === pageCount}
                  aria-label="Próxima página"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Rodapé Resumo Fixo */}
        <div className="px-4 py-3 bg-slate-100/70 dark:bg-black/25 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-5 text-xs">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 size={14} className="text-[#109868] shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">Efetivadas:</span>
              <strong className="mf-value text-slate-900 dark:text-white whitespace-nowrap">
                {formatCurrency(Math.abs(paidSum))}
              </strong>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock size={14} className="text-amber-500 shrink-0" />
              <span className="text-slate-500 dark:text-slate-400">Pendentes:</span>
              <strong className="mf-value text-slate-900 dark:text-white whitespace-nowrap">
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
      {isStatement && evolutionPresence.mounted && (
        <div className="min-w-0 overflow-hidden xl:sticky xl:top-4">
          <div
            className={`xl:w-[28rem] ${evolutionPresence.closing ? 'mf-pop-out' : 'mf-pop-in'}`}
            style={{ transformOrigin: 'top right' }}
          >
            <StatementEvolution days={statementDays} />
          </div>
        </div>
      )}
      </div>

      {/* Modal de Extrato da Fatura do Cartão */}
      <AppModal
        isOpen={Boolean(activeInvoice)}
        onClose={() => setActiveInvoiceCardId(null)}
        title={activeInvoice ? `Fatura ${activeInvoice.card.name}` : 'Extrato da Fatura'}
        subtitle={
          activeInvoice
            ? `${activeInvoice.transactions.length} ${activeInvoice.transactions.length === 1 ? 'lançamento' : 'lançamentos'} em ${format(parseISO(`${selectedMonth}-01`), "MMMM 'de' yyyy", { locale: ptBR })}`
            : undefined
        }
        maxWidth="lg"
        headerRight={
          activeInvoice ? (
            <button
              type="button"
              onClick={() => {
                const cardId = activeInvoice.card.id;
                setActiveInvoiceCardId(null);
                onOpenNewTx('expense', 'credit_card', undefined, undefined, cardId);
              }}
              className="px-3.5 py-1.5 rounded-full btn-vivid-blue text-xs font-bold text-white inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus size={14} />
              Nova compra
            </button>
          ) : undefined
        }
      >
        {activeInvoice && (
          <div className="space-y-4">
            {/* Cabeçalho da Fatura */}
            <div className="p-4 rounded-2xl bg-slate-100/80 dark:bg-black/25 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className="mf-icon w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 on-vivid"
                  style={{ backgroundColor: activeInvoice.card.color }}
                >
                  <DynamicIcon name={activeInvoice.card.icon} size={20} />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {activeInvoice.card.name}
                    </span>
                    <CardBrandLogo brand={activeInvoice.card.brand} size={20} />
                  </div>
                  <div className="text-sm font-extrabold text-[#D94332] tabular-nums">
                    {formatCurrency(activeInvoice.amount)}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-5 text-xs">
                <div>
                  <div className="text-slate-400">Fechamento</div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {formatDateBR(activeInvoice.closingDateStr).slice(0, 5)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Vencimento</div>
                  <div className="font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap">
                    {formatDateBR(activeInvoice.date).slice(0, 5)}
                  </div>
                </div>
              </div>
            </div>

            {/* Compras agrupadas por dia */}
            <div className="space-y-4">
              {groupedInvoiceTransactions.map(([dateKey, items]) => {
                const parsed = parseISO(dateKey);
                const dayLabel = format(parsed, "dd/MM/yyyy '•' EEEE", { locale: ptBR });
                return (
                  <div key={dateKey} className="space-y-1.5">
                    <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/[0.04] text-xs font-semibold text-slate-500 dark:text-slate-400 capitalize">
                      {dayLabel}
                    </div>
                    <div className="divide-y divide-slate-200/70 dark:divide-white/8">
                      {items.map((tx) => {
                        const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                        const subcat = workspace.categories.find((c) => c.id === tx.subcategoryId);
                        const val = getEffectiveTransactionAmount(tx, viewFilter);
                        return (
                          <div
                            key={tx.id}
                            className="py-3 px-2 flex items-center justify-between gap-3 hover:bg-slate-100/50 dark:hover:bg-white/[0.03] rounded-xl transition"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                className="mf-icon w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid"
                                style={{ backgroundColor: cat?.color || '#1877F2' }}
                              >
                                <DynamicIcon name={cat?.icon || 'Wallet'} size={15} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {tx.description}
                                  </span>
                                  {tx.recurrenceType === 'installment' && tx.totalInstallments && tx.totalInstallments > 1 && (
                                    <span className="px-1.5 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300 text-xs font-semibold shrink-0">
                                      {tx.installmentNumber}/{tx.totalInstallments}
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-slate-400 truncate">
                                  {cat?.name || 'Geral'}
                                  {subcat ? ` › ${subcat.name}` : ''}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span
                                className={`text-sm font-extrabold whitespace-nowrap tabular-nums ${
                                  tx.isRefund ? 'text-[#109868]' : 'text-[#D94332]'
                                }`}
                              >
                                {tx.isRefund ? '+' : '-'}
                                {formatCurrency(val)}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveInvoiceCardId(null);
                                  onEditTx(tx);
                                }}
                                title="Editar compra"
                                className="p-1.5 rounded-full hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer transition"
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteTx(tx)}
                                title="Excluir compra"
                                className="p-1.5 rounded-full hover:bg-[#D94332]/15 text-slate-400 hover:text-[#D94332] cursor-pointer transition"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
}
