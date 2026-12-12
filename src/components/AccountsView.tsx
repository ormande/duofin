import { matchesSearch, transactionMatchesSearch } from '../lib/search';
import { usePresence } from '../lib/motion';
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  AccountType,
  BankAccount,
  OwnerScope,
  PersonRole,
  Transaction,
  TransactionType,
  WorkspaceData,
} from '../types/finance';
import {
  calculateAccountBalance,
  getAccountMonthMetrics,
  getOpenInvoicesDueByAccount,
  summarizeAccountsMonth,
  sumUnattributedInvoices,
  checkAccountMonthDivergence,
  computeCustomInitialForDesiredBalance,
  formatCurrency,
  formatDateBR,
  formatMonthLabel,
  getChildAccounts,
  isAccountArchived,
  sortAccountsByOrder,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { CurrencyInput } from './ui/CurrencyInput';
import { AccountFormModal } from './AccountFormModal';
import { AccountDetailsModal } from './AccountDetailsModal';
import { LegendaModal } from './LegendaModal';
import {
  Plus,
  Edit3,
  Trash2,
  ArrowLeftRight,
  SlidersHorizontal,
  Lock,
  Landmark,
  Archive,
  ArchiveRestore,
  Star,
  EyeOff,
  Sparkles,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Info,
  MoreVertical,
  FileText,
  Clock,
  Search,
  ExternalLink,
  ArrowDownCircle,
  ArrowUpCircle,
  TrendingUp,
  Layers,
  FolderTree,
  AlertCircle,
  X,
  LayoutGrid,
} from 'lucide-react';

interface AccountsViewProps {
  workspace: WorkspaceData;
  selectedMonth: string;
  sessionRole?: PersonRole;
  searchQuery?: string;
  filterInvestmentsOnly?: boolean;
  sortMode?: 'custom' | 'alpha' | 'highest_balance' | 'lowest_balance';
  includeOverdraftInTotals?: boolean;
  activeTabOverride?: 'active' | 'archived';
  openCreateTrigger?: number;
  onResetCreateTrigger?: () => void;
  onClearSearch?: () => void;
  onSaveAccount: (account: BankAccount, isEdit: boolean) => void;
  onDeleteAccount: (accountId: string) => void;
  onOpenTransferModal: () => void;
  onAdjustBalance: (accountId: string, desiredBalance: number, month: string) => void;
  onResetMonthBalance: (accountId: string, month: string) => void;
  onArchiveAccount: (accountId: string, archive: boolean) => void;
  onSetDefaultAccount: (accountId: string) => void;
  onReorderAccounts: (reordered: BankAccount[]) => void;
  onOpenNewTxForAccount?: (accountId: string, type?: TransactionType) => void;
  onEditTx?: (tx: Transaction) => void;
  onToggleTxStatus?: (tx: Transaction) => void;
  onDeleteTx?: (tx: Transaction) => void;
  onNavigateToTransactions?: (accountId: string) => void;
}

export function AccountsView({
  workspace,
  selectedMonth,
  sessionRole = 'me',
  searchQuery = '',
  filterInvestmentsOnly = false,
  sortMode = 'custom',
  includeOverdraftInTotals = false,
  activeTabOverride,
  openCreateTrigger,
  onResetCreateTrigger,
  onClearSearch,
  onSaveAccount,
  onDeleteAccount,
  onOpenTransferModal,
  onAdjustBalance,
  onResetMonthBalance,
  onArchiveAccount,
  onSetDefaultAccount,
  onReorderAccounts,
  onOpenNewTxForAccount,
  onEditTx,
  onToggleTxStatus,
  onDeleteTx,
  onNavigateToTransactions,
}: AccountsViewProps) {
  const myMember =
    workspace.members.find((m) => m.role === sessionRole) || workspace.members[0];
  const partnerMember =
    workspace.members.find((m) => m.role !== sessionRole) || myMember;

  // Tab: 'active' | 'archived'
  const [activeTab, setActiveTab] = useState<'active' | 'archived'>('active');

  // Sincronizar com override vindo da barra superior (ex: menu opções -> "Arquivadas")
  useEffect(() => {
    if (activeTabOverride && activeTabOverride !== activeTab) {
      setActiveTab(activeTabOverride);
    }
  }, [activeTabOverride]);

  // Âncora do menu de opções flutuante (renderizado via React Portal no body)
  const [menuAnchor, setMenuAnchor] = useState<{
    top: number;
    right: number;
    acc: BankAccount;
    bal: { currentBalance: number; monthInitialBalance: number; isCustomInitial: boolean };
    index: number;
    isPartnerPrivate: boolean;
  } | null>(null);
  // Menu flutuante com saída animada: mantém a última posição enquanto some.
  const menuPresence = usePresence(menuAnchor !== null, 150);
  const lastMenuAnchor = React.useRef(menuAnchor);
  if (menuAnchor) lastMenuAnchor.current = menuAnchor;
  const shownAnchor = menuAnchor ?? lastMenuAnchor.current;

  // Fecha o menu flutuante em caso de scroll ou redimensionamento da janela
  useEffect(() => {
    if (!menuAnchor) return;
    const handleClose = () => setMenuAnchor(null);
    window.addEventListener('scroll', handleClose, { passive: true });
    window.addEventListener('resize', handleClose);
    return () => {
      window.removeEventListener('scroll', handleClose);
      window.removeEventListener('resize', handleClose);
    };
  }, [menuAnchor]);

  const lastTriggerRef = useRef(openCreateTrigger ?? 0);

  // Sincronizar trigger do botão + da topbar para abrir modal de nova conta (apenas quando houver incremento ativo)
  useEffect(() => {
    if (!openCreateTrigger) {
      lastTriggerRef.current = 0;
      return;
    }
    if (openCreateTrigger > 0 && openCreateTrigger !== lastTriggerRef.current) {
      lastTriggerRef.current = openCreateTrigger;
      openCreate();
      onResetCreateTrigger?.();
    }
  }, [openCreateTrigger, onResetCreateTrigger]);

  // Modal Detalhes do Saldo (Imagem 3)
  const [isDetailsModalOpen, setIsDetailsModalOpen] = useState(false);

  // Modal Legenda (Imagem 4)
  const [isLegendaOpen, setIsLegendaOpen] = useState(false);

  // Modal Criar/Editar Conta (Imagem 2)
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<BankAccount | null>(null);

  // Reajuste rápido de saldo no mês (Ledger estilo Minhas Finanças)
  const [adjustingAccount, setAdjustingAccount] = useState<{
    account: BankAccount;
    currentBalance: number;
    monthInitialBalance: number;
    isCustomInitial: boolean;
  } | null>(null);
  const [desiredBalance, setDesiredBalance] = useState<number>(0);

  // Modal de Extrato da Conta
  const [statementAccount, setStatementAccount] = useState<BankAccount | null>(null);
  const [statementSearch, setStatementSearch] = useState('');
  const [statementTypeFilter, setStatementTypeFilter] = useState<
    'all' | 'income' | 'expense' | 'transfer'
  >('all');

  // Modal de Diagnóstico de Divergência de Saldo (ALERTA_SALDO_DIVERGENTE)
  const [divergenceModal, setDivergenceModal] = useState<{
    account: BankAccount;
    delta: number;
    prevMonthClosing: number;
    currentMonthInitial: number;
    prevMonthLabel: string;
  } | null>(null);

  // Modal Confirmar Arquivar
  const [accountToArchive, setAccountToArchive] = useState<BankAccount | null>(null);

  // Modal Confirmar Exclusão
  const [accountToDelete, setAccountToDelete] = useState<BankAccount | null>(null);

  const openCreate = () => {
    setEditingAccount(null);
    setIsFormModalOpen(true);
  };

  const openEdit = (acc: BankAccount) => {
    setEditingAccount(acc);
    setIsFormModalOpen(true);
  };

  const handleConfirmBalanceAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingAccount) return;
    onAdjustBalance(adjustingAccount.account.id, desiredBalance, selectedMonth);
    setAdjustingAccount(null);
  };

  const handleResetToAuto = () => {
    if (!adjustingAccount) return;
    onResetMonthBalance(adjustingAccount.account.id, selectedMonth);
    setAdjustingAccount(null);
  };

  // Separação em ativas e arquivadas
  const sortedAccounts = sortAccountsByOrder(workspace.accounts);
  const activeAccounts = sortedAccounts.filter((a) => !isAccountArchived(a));
  const archivedAccounts = sortedAccounts.filter((a) => isAccountArchived(a));

  const handleMoveAccount = (index: number, direction: 'up' | 'down') => {
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= activeAccounts.length) return;

    const reordered = [...activeAccounts];
    const temp = reordered[index];
    reordered[index] = reordered[targetIndex];
    reordered[targetIndex] = temp;

    onReorderAccounts([...reordered, ...archivedAccounts]);
  };

  // Cálculo individual das colunas do layout Minhas Finanças:
  // Saldo inicial, Receitas, Despesas, Transf. cred., Transf. deb., Saldo, Previsto
  // Faturas em aberto que vencem até o mês reduzem o previsto da conta de débito do cartão.
  const invoicesDueByAccount = useMemo(
    () => getOpenInvoicesDueByAccount(
      workspace.cards,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.creditCardMonths || []
    ),
    [workspace.cards, workspace.transactions, workspace.invoicePayments, selectedMonth, workspace.creditCardMonths]
  );

  const accountsWithBalances = useMemo(() => {
    return sortedAccounts.map((acc) => {
      const metrics = getAccountMonthMetrics(acc, workspace, selectedMonth, invoicesDueByAccount.get(acc.id) || 0);
      const divergence = checkAccountMonthDivergence(
        acc,
        selectedMonth,
        workspace.transactions,
        workspace.invoicePayments,
        workspace.accountMonthBalances || [],
        workspace.goals || []
      );
      return { acc, metrics, divergence, ...metrics };
    });
  }, [sortedAccounts, workspace, selectedMonth, invoicesDueByAccount]);

  // Totais consolidados apenas de contas ATIVAS e com includeInTotal=true
  const activeWithBalances = accountsWithBalances.filter(
    (item) => !isAccountArchived(item.acc)
  );

  // Mesma conta usada pelo Resumo: o detalhamento sempre fecha com o saldo e o previsto.
  const summary = summarizeAccountsMonth(
    activeWithBalances,
    // Cartões sem conta de débito ativa: a fatura só entra no total consolidado.
    sumUnattributedInvoices(invoicesDueByAccount, new Set(activeWithBalances.map((item) => item.acc.id))),
    includeOverdraftInTotals
  );
  const totalReceitas = summary.consolidated.effectiveIncome;
  const totalDespesas = summary.consolidated.effectiveExpense;
  const totalTransfCred = summary.consolidated.effectiveTransferCredit;
  const totalTransfDeb = summary.consolidated.effectiveTransferDebit;
  const totalInitial = summary.consolidated.initialBalance;
  const effectiveTotalCurrent = summary.consolidated.currentBalance;
  const effectiveTotalProjected = summary.projected.projectedBalance;
  const ignoredBalance = summary.consolidated.ignoredBalance;
  const totalWithIgnored = summary.consolidated.totalWithIgnored;
  const totalInvoicesDue = summary.projected.pendingInvoices;
  const pendingMetrics = summary.projected;

  const baseItems = accountsWithBalances.filter(({ acc }) =>
    activeTab === 'active' ? !isAccountArchived(acc) : isAccountArchived(acc)
  );

  const displayedItems = useMemo(() => {
    let list = [...baseItems];

    if (searchQuery && searchQuery.trim()) {
      list = list.filter(({ acc }) => {
        const category = workspace.accountCategories?.find((c) => c.id === acc.accountCategoryId)?.name;
        const parent = workspace.accounts.find((a) => a.id === acc.parentAccountId)?.name;
        return matchesSearch(searchQuery, acc.name, category, parent, acc.accountNumber, acc.additionalData);
      });
    }

    if (filterInvestmentsOnly) {
      list = list.filter(({ acc }) => {
        const cat = workspace.accountCategories?.find((c) => c.id === acc.accountCategoryId);
        return Boolean(cat?.isInvestment || acc.type === 'investment');
      });
    }

    if (sortMode === 'alpha') {
      list.sort((a, b) => a.acc.name.localeCompare(b.acc.name, 'pt-BR'));
    } else if (sortMode === 'highest_balance') {
      list.sort((a, b) => b.bal.currentBalance - a.bal.currentBalance);
    } else if (sortMode === 'lowest_balance') {
      list.sort((a, b) => a.bal.currentBalance - b.bal.currentBalance);
    }

    return list;
  }, [baseItems, searchQuery, filterInvestmentsOnly, sortMode, workspace.accountCategories]);

  const previewAdjustInitial = adjustingAccount
    ? computeCustomInitialForDesiredBalance(
        adjustingAccount.account,
        selectedMonth,
        desiredBalance,
        workspace.transactions,
        workspace.invoicePayments,
        workspace.accountMonthBalances || [],
        workspace.goals || []
      )
    : 0;

  const statementTransactions = useMemo(() => {
    if (!statementAccount) return [];
    return workspace.transactions
      .filter((tx) => {
        const txMonth = tx.dueDate.slice(0, 7);
        if (txMonth !== selectedMonth) return false;
        const belongsToAccount =
          tx.paymentMethod === 'account' &&
          (tx.accountId === statementAccount.id ||
            tx.destinationAccountId === statementAccount.id);
        if (!belongsToAccount) return false;

        if (statementTypeFilter !== 'all' && tx.type !== statementTypeFilter) return false;
        if (statementSearch.trim() && !transactionMatchesSearch(statementSearch, tx, workspace)) return false;
        return true;
      })
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  }, [statementAccount, workspace.transactions, selectedMonth, statementTypeFilter, statementSearch]);

  const statementInvoicePayments = useMemo(() => {
    if (!statementAccount) return [];
    return (workspace.invoicePayments || []).filter(
      (p) => p.accountId === statementAccount.id && p.paidDate.slice(0, 7) === selectedMonth
    );
  }, [statementAccount, workspace.invoicePayments, selectedMonth]);

  const statementGoalDeposits = useMemo(() => {
    if (!statementAccount) return [];
    return (workspace.goals || []).flatMap((goal) => (goal.contributions || [])
      .filter((contribution) => contribution.accountId === statementAccount.id &&
        contribution.date.slice(0, 7) === selectedMonth)
      .map((contribution) => ({ goal, contribution })));
  }, [statementAccount, workspace.goals, selectedMonth]);

  const statementMetrics = useMemo(() => {
    if (!statementAccount) return null;
    const accItem = accountsWithBalances.find((i) => i.acc.id === statementAccount.id);
    if (!accItem) return null;

    let totalIncome = 0;
    let totalExpense = 0;

    for (const tx of statementTransactions) {
      if (tx.type === 'income' && tx.accountId === statementAccount.id) {
        totalIncome += tx.amount;
      } else if (tx.type === 'expense' && tx.accountId === statementAccount.id) {
        totalExpense += tx.amount;
      } else if (tx.type === 'transfer') {
        if (tx.destinationAccountId === statementAccount.id) totalIncome += tx.amount;
        if (tx.accountId === statementAccount.id) totalExpense += tx.amount;
      }
    }

    for (const pay of statementInvoicePayments) {
      totalExpense += pay.amount;
    }
    for (const { contribution } of statementGoalDeposits) totalExpense += contribution.amount;

    return {
      initialBalance: accItem.bal.monthInitialBalance,
      currentBalance: accItem.bal.currentBalance,
      projectedBalance: accItem.bal.projectedBalance,
      overdraftLimit: accItem.bal.overdraftLimit,
      availableBalance: accItem.bal.availableBalance,
      isUsingOverdraft: accItem.bal.isUsingOverdraft,
      overdraftUsed: accItem.bal.overdraftUsed,
      totalIncome,
      totalExpense,
    };
  }, [statementAccount, accountsWithBalances, statementTransactions, statementInvoicePayments, statementGoalDeposits]);

  const renderStatusDot = (item: typeof accountsWithBalances[0]) => {
    // Alinhado com a Legenda da Imagem 4
    if (item.bal.currentBalance < 0 || item.divergence.hasDivergence) {
      return (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#D94332] inline-block shrink-0 cursor-pointer hover:scale-125 transition"
          title="Atenção: Saldo negativo ou divergência (clique para ver a legenda)"
          onClick={(e) => {
            e.stopPropagation();
            setIsLegendaOpen(true);
          }}
        />
      );
    }
    if (!item.acc.includeInTotal) {
      return (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#D94332] inline-block shrink-0 cursor-pointer hover:scale-125 transition"
          title="Ignorar nos totais (clique para ver a legenda)"
          onClick={(e) => {
            e.stopPropagation();
            setIsLegendaOpen(true);
          }}
        />
      );
    }
    if (item.acc.type === 'investment' || item.acc.accountCategoryId?.includes('invest')) {
      return (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#854D0E] inline-block shrink-0 cursor-pointer hover:scale-125 transition"
          title="Conta para investimentos (clique para ver a legenda)"
          onClick={(e) => {
            e.stopPropagation();
            setIsLegendaOpen(true);
          }}
        />
      );
    }
    if (item.acc.isDefault) {
      return (
        <span
          className="w-2.5 h-2.5 rounded-full bg-[#109868] inline-block shrink-0 cursor-pointer hover:scale-125 transition"
          title="Conta padrão (clique para ver a legenda)"
          onClick={(e) => {
            e.stopPropagation();
            setIsLegendaOpen(true);
          }}
        />
      );
    }
    return (
      <span
        className="w-2.5 h-2.5 rounded-full bg-[#109868] inline-block shrink-0 cursor-pointer hover:scale-125 transition"
        title="Conta ativa e conciliada (clique para ver a legenda)"
        onClick={(e) => {
          e.stopPropagation();
          setIsLegendaOpen(true);
        }}
      />
    );
  };

  const renderAccountActionMenu = (
    acc: BankAccount,
    bal: { currentBalance: number; monthInitialBalance: number; isCustomInitial: boolean },
    index: number,
    isPartnerPrivate: boolean
  ) => {
    const isMenuOpen = menuAnchor?.acc.id === acc.id;

    if (isPartnerPrivate) {
      return (
        <span
          className="px-2 py-1 rounded-full bg-slate-100 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-[10px] font-semibold text-slate-400 inline-flex items-center gap-1 shrink-0"
          title={`Conta privada de ${partnerMember.name}`}
        >
          <Lock size={11} className="text-[#EC4899]" />
          {partnerMember.name}
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (isMenuOpen) {
            setMenuAnchor(null);
          } else {
            const rect = e.currentTarget.getBoundingClientRect();
            const openUpwards = rect.bottom + 320 > window.innerHeight;
            setMenuAnchor({
              top: openUpwards ? Math.max(10, rect.top - 315) : rect.bottom + 6,
              right: Math.max(12, window.innerWidth - rect.right),
              acc,
              bal,
              index,
              isPartnerPrivate,
            });
          }
        }}
        className={`p-1.5 rounded-full transition cursor-pointer ${
          isMenuOpen
            ? 'bg-[#1877F2] text-white shadow-xs'
            : 'hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 hover:text-slate-600 dark:hover:text-white'
        }`}
        title="Opções da conta"
      >
        <MoreVertical size={16} />
      </button>
    );
  };

  return (
    <div className="space-y-4 pb-20 relative">

      {/* Seletor sutil de abas (Ativas / Arquivadas) quando existirem contas arquivadas */}
      {archivedAccounts.length > 0 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('active')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
              activeTab === 'active'
                ? 'bg-[#1877F2] text-white shadow-xs'
                : 'bg-white dark:bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-50'
            }`}
          >
            Ativas ({activeAccounts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('archived')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
              activeTab === 'archived'
                ? 'bg-[#1877F2] text-white shadow-xs'
                : 'bg-white dark:bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-50'
            }`}
          >
            Arquivadas ({archivedAccounts.length})
          </button>
        </div>
      )}

      {/* =========================================================
          TABELA PRINCIPAL DE CONTAS (Estilo Minhas Finanças Desktop)
         ========================================================= */}
      <div className="w-full bg-white dark:bg-[var(--bg-surface)] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs overflow-hidden flex flex-col">
        {displayedItems.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#1877F2]/10 text-[#1877F2] flex items-center justify-center mx-auto">
              {searchQuery ? <Search size={22} /> : <Landmark size={22} />}
            </div>
            <h3 className="mf-title text-sm font-bold text-slate-800 dark:text-white">
              {searchQuery
                ? `Nenhuma conta encontrada para "${searchQuery}"`
                : activeTab === 'active'
                ? 'Nenhuma conta bancária cadastrada'
                : 'Nenhuma conta arquivada'}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery
                ? 'Verifique o nome pesquisado ou limpe o filtro para ver todas as contas.'
                : 'Adicione suas contas bancárias para acompanhar os saldos e movimentações.'}
            </p>
            {searchQuery && onClearSearch ? (
              <button
                type="button"
                onClick={onClearSearch}
                className="px-4 py-2 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 text-xs font-semibold text-slate-700 dark:text-white inline-flex items-center gap-1.5 cursor-pointer transition"
              >
                <RotateCcw size={13} />
                Limpar pesquisa
              </button>
            ) : (
              activeTab === 'active' && (
                <button
                  type="button"
                  onClick={openCreate}
                  className="px-4 py-2 rounded-full btn-vivid-blue text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus size={14} />
                  Criar primeira conta
                </button>
              )
            )}
          </div>
        ) : (
          <>
            {/* Celular: lista com o saldo atual em destaque (a tabela completa fica para telas largas) */}
            <ul className="lg:hidden divide-y divide-slate-100 dark:divide-white/5">
              {displayedItems.map((item, index) => {
                const { acc, bal } = item;
                const isPartnerPrivate = acc.owner !== 'both' && acc.owner !== sessionRole;
                return (
                  <li key={acc.id} className="flex items-center gap-3 pl-4 pr-2 py-3.5">
                    <button
                      type="button"
                      onClick={() => setStatementAccount(acc)}
                      className="btn-square mf-press flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <span
                        className="mf-icon w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: acc.color || '#1877F2' }}
                      >
                        <DynamicIcon name={acc.icon} size={18} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5">
                          <span className="text-[15px] font-semibold text-slate-900 dark:text-white truncate">{acc.name}</span>
                          {renderStatusDot(item)}
                        </span>
                        <span className="block text-xs text-slate-500 dark:text-slate-400 truncate">
                          Previsto {formatCurrency(bal.projectedBalance)}
                        </span>
                      </span>
                      <span className="text-right shrink-0">
                        <span
                          className={`mf-value block text-[15px] font-bold ${
                            bal.currentBalance < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {formatCurrency(bal.currentBalance)}
                        </span>
                        <span className="block text-[11px] text-slate-400">
                          início {formatCurrency(bal.monthInitialBalance)}
                        </span>
                      </span>
                    </button>
                    <div className="shrink-0">{renderAccountActionMenu(acc, bal, index, isPartnerPrivate)}</div>
                  </li>
                );
              })}
            </ul>

            <div className="hidden lg:block overflow-x-auto min-w-full flex-1">
              <table className="w-full text-left border-collapse min-w-[880px]">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-white/10 text-[12px] font-semibold text-slate-500 dark:text-slate-400 select-none">
                    <th className="py-3.5 px-4 pl-6 font-semibold w-[220px]">Descrição</th>
                    <th className="py-3.5 px-2 w-[32px] text-center">
                      <button
                        type="button"
                        onClick={() => setIsLegendaOpen(true)}
                        className="w-5 h-5 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-400 hover:text-slate-600 dark:hover:text-white transition cursor-pointer"
                        title="Ver Legenda"
                      >
                        <span className="w-2.5 h-2.5 rounded-full bg-slate-400/80 dark:bg-white/40" />
                      </button>
                    </th>
                    <th className="py-3.5 px-3 text-right font-semibold">Saldo inicial</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Receitas</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Despesas</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Transf. cred.</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Transf. deb.</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Saldo</th>
                    <th className="py-3.5 px-3 text-right font-semibold">Previsto</th>
                    <th className="py-3.5 px-4 pr-6 text-right font-semibold w-[70px]">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedItems.map((item, index) => {
                    const { acc, bal, divergence, incomeMonth, totalExpense, transfCred, transfDeb } =
                      item;
                    const isPartnerPrivate = acc.owner !== 'both' && acc.owner !== sessionRole;

                    return (
                      <tr
                        key={acc.id}
                        className="border-b border-slate-100 dark:border-white/5 hover:bg-slate-50/70 dark:hover:bg-white/[0.02] transition-colors group"
                      >
                        {/* Descrição: Ícone circular + Nome */}
                        <td className="py-3.5 px-4 pl-6">
                          <div className="flex items-center gap-3">
                            <div
                              onClick={() => setStatementAccount(acc)}
                              className="mf-icon w-8 h-8 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 transition"
                              style={{ backgroundColor: acc.color || '#1877F2' }}
                              title="Toque para ver o extrato"
                            >
                              <DynamicIcon name={acc.icon} size={16} />
                            </div>
                            <div className="min-w-0">
                              <span
                                onClick={() => setStatementAccount(acc)}
                                className="text-[13px] font-medium text-slate-800 dark:text-slate-100 truncate cursor-pointer hover:text-[#1877F2] transition block"
                                title={acc.name}
                              >
                                {acc.name}
                              </span>
                            </div>
                          </div>
                        </td>

                        {/* Status Dot (Conciliada / Atenção / Neutra) */}
                        <td className="py-3.5 px-2 text-center">{renderStatusDot(item)}</td>

                        {/* Saldo inicial */}
                        <td className={`mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap ${bal.monthInitialBalance < 0 ? 'text-[#D94332]' : 'text-slate-600 dark:text-slate-300'}`}>
                          {formatCurrency(bal.monthInitialBalance)}
                        </td>

                        {/* Receitas */}
                        <td className="mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatCurrency(incomeMonth)}
                        </td>

                        {/* Despesas */}
                        <td className="mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatCurrency(totalExpense)}
                        </td>

                        {/* Transf. cred. */}
                        <td className="mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatCurrency(transfCred)}
                        </td>

                        {/* Transf. deb. */}
                        <td className="mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {formatCurrency(transfDeb)}
                        </td>

                        {/* Saldo (em negrito) */}
                        <td className={`mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap font-bold ${bal.currentBalance < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}>
                          {formatCurrency(bal.currentBalance)}
                        </td>

                        {/* Previsto */}
                        <td className={`mf-value py-3.5 px-3 text-right text-sm whitespace-nowrap ${bal.projectedBalance < 0 ? 'text-[#D94332]' : 'text-slate-600 dark:text-slate-300'}`}>
                          {formatCurrency(bal.projectedBalance)}
                        </td>

                        {/* Ações (⋮) */}
                        <td className="py-3.5 px-4 pr-6 text-right">
                          {renderAccountActionMenu(acc, bal, index, isPartnerPrivate)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* =========================================================
                RODAPÉ RESUMO (Estilo Minhas Finanças Desktop)
               ========================================================= */}
            <div className="p-3.5 sm:px-6 border-t border-slate-100 dark:border-white/5 bg-slate-50/50 dark:bg-black/10 flex flex-wrap items-center justify-end gap-x-6 gap-y-2 text-xs">
              {/* + Receitas */}
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3.5 h-3.5 rounded-full bg-[#109868] text-white flex items-center justify-center text-[10px] font-bold leading-none shrink-0">
                  +
                </span>
                <span>Receitas:</span>
                <span className="mf-value font-semibold text-slate-800 dark:text-slate-200">
                  {formatCurrency(totalReceitas)}
                </span>
              </div>

              {/* - Despesas */}
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3.5 h-3.5 rounded-full bg-[#D94332] text-white flex items-center justify-center text-[10px] font-bold leading-none shrink-0">
                  -
                </span>
                <span>Despesas:</span>
                <span className="mf-value font-semibold text-slate-800 dark:text-slate-200">
                  {formatCurrency(totalDespesas)}
                </span>
              </div>

              {/* Saldo */}
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-3.5 h-3.5 rounded-full bg-[#1877F2] text-white flex items-center justify-center text-[9px] font-bold leading-none shrink-0">
                  $
                </span>
                <span>Saldo:</span>
                <span className={`mf-value font-extrabold ${effectiveTotalCurrent < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}>
                  {formatCurrency(effectiveTotalCurrent)}
                </span>
              </div>

              {/* Previsto */}
              <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <Clock size={13} className="text-[#1877F2] shrink-0" />
                <span>Previsto:</span>
                <span className={`mf-value font-semibold ${effectiveTotalProjected < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-slate-200'}`}>
                  {formatCurrency(effectiveTotalProjected)}
                </span>
              </div>

              {/* Detalhes */}
              <button
                type="button"
                onClick={() => setIsDetailsModalOpen(true)}
                className="px-3.5 py-1 rounded-full border border-[#1877F2]/40 hover:border-[#1877F2] text-[#1877F2] hover:bg-[#1877F2]/10 text-xs font-semibold cursor-pointer transition"
              >
                Detalhes
              </button>
            </div>
          </>
        )}
      </div>

      {/* =========================================================
          MODAL: DETALHES DO SALDO DO MÊS (Estilo Minhas Finanças - Imagem 3)
         ========================================================= */}
      <AccountDetailsModal
        isOpen={isDetailsModalOpen}
        onClose={() => setIsDetailsModalOpen(false)}
        referenceLabel={`${formatMonthLabel(selectedMonth)}`}
        recordCount={activeWithBalances.length}
        consolidated={{
          initialBalance: totalInitial,
          effectiveIncome: totalReceitas,
          effectiveExpense: totalDespesas,
          effectiveTransferCredit: totalTransfCred,
          effectiveTransferDebit: totalTransfDeb,
          currentBalance: effectiveTotalCurrent,
          ignoredBalance,
          totalWithIgnored,
        }}
        projected={{
          pendingIncome: pendingMetrics.pendingIncome,
          pendingExpense: pendingMetrics.pendingExpense,
          pendingTransferCredit: pendingMetrics.pendingTransferCredit,
          pendingTransferDebit: pendingMetrics.pendingTransferDebit,
          pendingInvoices: totalInvoicesDue,
          projectedBalance: effectiveTotalProjected,
        }}
      />

      {/* =========================================================
          MODAL: EXTRATO DA CONTA
         ========================================================= */}
      <AppModal
        isOpen={Boolean(statementAccount)}
        onClose={() => {
          setStatementAccount(null);
          setStatementSearch('');
          setStatementTypeFilter('all');
        }}
        title={`Extrato — ${statementAccount?.name || 'Conta'}`}
        subtitle={`${formatMonthLabel(selectedMonth)} • Movimentações em conta`}
        maxWidth="lg"
        headerColor={statementAccount?.color || '#1877F2'}
      >
        <div className="space-y-4">
          {statementMetrics && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10">
                <div className="mf-label text-[10px] font-bold text-slate-400">
                  Saldo Inicial
                </div>
                <div className={`mf-value text-sm font-extrabold mt-0.5 ${statementMetrics.initialBalance < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-slate-200'}`}>
                  {formatCurrency(statementMetrics.initialBalance)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                <div className="mf-label text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                  Entradas
                </div>
                <div className="mf-value text-sm font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  +{formatCurrency(statementMetrics.totalIncome)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
                <div className="mf-label text-[10px] font-bold text-rose-600 dark:text-rose-400">
                  Saídas
                </div>
                <div className="mf-value text-sm font-extrabold text-rose-700 dark:text-rose-300 mt-0.5">
                  -{formatCurrency(statementMetrics.totalExpense)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-[#1877F2]/10 border border-[#1877F2]/20">
                <div className="mf-label text-[10px] font-bold text-[#1877F2] dark:text-[#60A5FA]">
                  Saldo Atual
                </div>
                <div
                  className={`text-sm font-extrabold mt-0.5 ${
                    statementMetrics.currentBalance >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatCurrency(statementMetrics.currentBalance)}
                </div>
              </div>
            </div>
          )}

          {/* Barra de Filtros Rápidos do Extrato */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <div className="relative flex-1">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                value={statementSearch}
                onChange={(e) => setStatementSearch(e.target.value)}
                placeholder="Pesquisar neste extrato..."
                className="w-full mf-input rounded-full pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-white placeholder-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'income', label: 'Entradas' },
                  { id: 'expense', label: 'Saídas' },
                  { id: 'transfer', label: 'Transf.' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatementTypeFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
                    statementTypeFilter === tab.id
                      ? 'bg-[#1877F2] text-white shadow-xs'
                      : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-400 hover:bg-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Lista de Movimentações */}
          <div
            key={statementTypeFilter}
            className="h-[380px] overflow-y-auto space-y-2 pr-1"
            style={{ animation: 'mfFadeIn 240ms var(--ease-s) both' }}
          >
            {statementTransactions.length === 0 && statementInvoicePayments.length === 0 && statementGoalDeposits.length === 0 ? (
              <div className="p-8 text-center space-y-2 bg-slate-50 dark:bg-black/15 rounded-xl border border-slate-200 dark:border-white/5">
                <FileText size={24} className="mx-auto text-slate-400" />
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Nenhuma movimentação nesta conta em {formatMonthLabel(selectedMonth)}
                </div>
                <p className="text-[11px] text-slate-500 max-w-xs mx-auto">
                  Você pode adicionar receitas, despesas ou transferências para esta conta.
                </p>
                {onOpenNewTxForAccount && statementAccount && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = statementAccount.id;
                      setStatementAccount(null);
                      onOpenNewTxForAccount(id, 'expense');
                    }}
                    className="px-3.5 py-1.5 rounded-full btn-vivid-blue text-xs font-semibold text-white inline-flex items-center gap-1 cursor-pointer mt-2"
                  >
                    <Plus size={13} />
                    Adicionar despesa
                  </button>
                )}
              </div>
            ) : (
              <>
                {statementTransactions.map((tx) => {
                  const isIncome =
                    tx.type === 'income' ||
                    (tx.type === 'transfer' && tx.destinationAccountId === statementAccount?.id);
                  const isPaid = tx.status === 'paid';
                  const cat = workspace.categories.find((c) => c.id === tx.categoryId);

                  return (
                    <div
                      key={tx.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200 dark:border-white/5 flex items-center justify-between gap-3 transition"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => onToggleTxStatus?.(tx)}
                          className={`p-1.5 rounded-full transition cursor-pointer shrink-0 ${
                            isPaid
                              ? 'text-emerald-500 hover:bg-emerald-500/20'
                              : 'text-amber-500 hover:bg-amber-500/20'
                          }`}
                          title={isPaid ? 'Efetivada (clique para alternar)' : 'Pendente (clique para alternar)'}
                        >
                          {isPaid ? <CheckCircle2 size={16} /> : <Clock size={16} />}
                        </button>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                              {tx.description}
                            </span>
                            {tx.type === 'transfer' && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-300 font-bold shrink-0">
                                Transf.
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate flex items-center gap-2">
                            <span>{formatDateBR(tx.dueDate)}</span>
                            <span>•</span>
                            <span className="truncate">
                              {tx.type === 'transfer'
                                ? tx.accountId === statementAccount?.id
                                  ? `Para ${workspace.accounts.find((a) => a.id === tx.destinationAccountId)?.name || 'Conta'}`
                                  : `De ${workspace.accounts.find((a) => a.id === tx.accountId)?.name || 'Conta'}`
                                : cat?.name || 'Geral'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`mf-value text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                            isIncome ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {isIncome ? '+' : '-'} {formatCurrency(tx.amount)}
                        </span>

                        {onEditTx && (
                          <button
                            type="button"
                            onClick={() => {
                              setStatementAccount(null);
                              onEditTx(tx);
                            }}
                            className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                            title="Editar lançamento"
                          >
                            <Edit3 size={13} />
                          </button>
                        )}

                        {onDeleteTx && (
                          <button
                            type="button"
                            onClick={() => onDeleteTx(tx)}
                            className="p-1.5 rounded-full hover:bg-red-500/20 text-slate-400 hover:text-red-500 cursor-pointer"
                            title="Excluir lançamento"
                          >
                            <Trash2 size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {statementInvoicePayments.map((pay) => {
                  const card = workspace.cards.find((c) => c.id === pay.cardId);
                  return (
                    <div
                      key={pay.id}
                      className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="p-1.5 rounded-full bg-purple-500/20 text-purple-500 shrink-0">
                          <CheckCircle2 size={15} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            Pagamento de fatura: {card?.name || 'Cartão de crédito'}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {formatDateBR(pay.paidDate)} • Fatura: {pay.invoiceMonth}
                          </div>
                        </div>
                      </div>
                      <span className="mf-value text-xs sm:text-sm font-extrabold text-rose-500 whitespace-nowrap">
                        - {formatCurrency(pay.amount)}
                      </span>
                    </div>
                  );
                })}

                {statementGoalDeposits.map(({ goal, contribution }) => (
                  <div key={contribution.id} className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-800 dark:text-white truncate">Depósito no objetivo: {goal.name}</div>
                      <div className="text-[11px] text-slate-400">{formatDateBR(contribution.date)} • Transferência para objetivo</div>
                    </div>
                    <span className="mf-value text-xs sm:text-sm font-extrabold text-rose-500 whitespace-nowrap">- {formatCurrency(contribution.amount)}</span>
                  </div>
                ))}
              </>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
            {onNavigateToTransactions && statementAccount && (
              <button
                type="button"
                onClick={() => {
                  const id = statementAccount.id;
                  setStatementAccount(null);
                  onNavigateToTransactions(id);
                }}
                className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-white/10 hover:bg-slate-100 dark:hover:bg-white/5 text-xs font-semibold text-[#1877F2] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ExternalLink size={13} />
                Abrir no Extrato Geral
              </button>
            )}

            <div className="flex items-center justify-end gap-2">
              {onOpenNewTxForAccount && statementAccount && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const id = statementAccount.id;
                      setStatementAccount(null);
                      onOpenNewTxForAccount(id, 'income');
                    }}
                    className="px-3.5 py-2 rounded-full bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                  >
                    <ArrowUpCircle size={13} />
                    + Receita
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const id = statementAccount.id;
                      setStatementAccount(null);
                      onOpenNewTxForAccount(id, 'expense');
                    }}
                    className="px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-600 dark:text-rose-300 text-xs font-semibold flex items-center gap-1 cursor-pointer transition"
                  >
                    <ArrowDownCircle size={13} />
                    + Despesa
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </AppModal>

      {/* =========================================================
          MODAL: REAJUSTAR SALDO NO MÊS
         ========================================================= */}
      <AppModal
        isOpen={Boolean(adjustingAccount)}
        onClose={() => setAdjustingAccount(null)}
        title={`Reajustar saldo — ${adjustingAccount?.account.name}`}
        subtitle={`Calibragem de saldo para ${formatMonthLabel(selectedMonth)}`}
        maxWidth="md"
        headerColor="#1877F2"
      >
        <form onSubmit={handleConfirmBalanceAdjust} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 space-y-2 text-xs">
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Mês de referência:</span>
              <span className="font-bold text-slate-800 dark:text-white">
                {formatMonthLabel(selectedMonth)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Saldo inicial vigente neste mês:</span>
              <span className={`mf-value font-semibold ${(adjustingAccount?.monthInitialBalance ?? 0) < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-slate-200'}`}>
                {formatCurrency(adjustingAccount?.monthInitialBalance ?? 0)}
              </span>
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-300">
              <span>Saldo atual registrado hoje:</span>
              <span className={`mf-value font-bold ${(adjustingAccount?.currentBalance ?? 0) < 0 ? 'text-[#D94332]' : 'text-[#1877F2]'}`}>
                {formatCurrency(adjustingAccount?.currentBalance ?? 0)}
              </span>
            </div>
          </div>

          <CurrencyInput
            label="Novo saldo real hoje (R$)"
            value={desiredBalance}
            onChange={setDesiredBalance}
            allowNegative
            accentTextClass={desiredBalance < 0 ? 'text-[#D94332]' : 'text-[#109868]'}
            autoFocus
          />

          <div className="p-3 rounded-xl bg-[#1877F2]/10 border border-[#1877F2]/25 text-[11px] text-slate-600 dark:text-slate-300 space-y-1">
            <div className="flex items-center gap-1.5 font-bold text-[#1877F2]">
              <Info size={13} />
              Reajuste estilo Minhas Finanças:
            </div>
            <p>
              O sistema calibrará o <strong>Saldo Inicial deste mês</strong> para{' '}
              <strong>{formatCurrency(previewAdjustInitial)}</strong>.
            </p>
          </div>

          {adjustingAccount?.isCustomInitial && (
            <div className="flex items-center justify-between p-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-xs">
              <span className="text-amber-600 dark:text-amber-300 flex items-center gap-1.5">
                <Sparkles size={13} />
                Esta conta já possui ajuste manual neste mês.
              </span>
              <button
                type="button"
                onClick={handleResetToAuto}
                className="px-3 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-700 dark:text-amber-200 font-semibold text-[11px] flex items-center gap-1 cursor-pointer transition"
              >
                <RotateCcw size={11} />
                Restaurar automático
              </button>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setAdjustingAccount(null)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-white/10 hover:bg-slate-100 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full btn-vivid-blue text-xs font-semibold text-white cursor-pointer"
            >
              Aplicar novo saldo
            </button>
          </div>
        </form>
      </AppModal>

      {/* =========================================================
          MODAL: ALERTA DE DIVERGÊNCIA DE SALDO
         ========================================================= */}
      <AppModal
        isOpen={Boolean(divergenceModal)}
        onClose={() => setDivergenceModal(null)}
        title="Alerta de Saldo Divergente"
        subtitle="Diagnóstico de continuidade de saldo entre meses"
        maxWidth="md"
        headerColor="#F59E0B"
      >
        {divergenceModal && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-200 leading-relaxed space-y-1.5">
              <div className="font-bold flex items-center gap-2 text-amber-600 dark:text-amber-300">
                <AlertTriangle size={15} />
                O saldo inicial deste mês não bate com o fechamento anterior
              </div>
              <p className="text-[11px]">
                O saldo final de um mês vira automaticamente o saldo inicial do mês seguinte.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 dark:bg-black/25 border border-slate-200 dark:border-white/10 space-y-2.5 text-xs">
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Saldo final fechado em {divergenceModal.prevMonthLabel}:</span>
                <span className="mf-value font-bold text-slate-800 dark:text-white">
                  {formatCurrency(divergenceModal.prevMonthClosing)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600 dark:text-slate-300">
                <span>Saldo inicial configurado em {formatMonthLabel(selectedMonth)}:</span>
                <span className="mf-value font-bold text-[#1877F2]">
                  {formatCurrency(divergenceModal.currentMonthInitial)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-slate-200 dark:border-white/10 text-xs font-extrabold">
                <span className="text-amber-600 dark:text-amber-400">Divergência detectada:</span>
                <span className="mf-value text-amber-700 dark:text-amber-300">
                  {divergenceModal.delta > 0 ? '+' : ''}
                  {formatCurrency(divergenceModal.delta)}
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
              <button
                type="button"
                onClick={() => setDivergenceModal(null)}
                className="px-4 py-2 rounded-full border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Manter como está
              </button>
              <button
                type="button"
                onClick={() => {
                  onAdjustBalance(
                    divergenceModal.account.id,
                    divergenceModal.prevMonthClosing,
                    selectedMonth
                  );
                  setDivergenceModal(null);
                }}
                className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer transition flex items-center justify-center gap-1.5"
              >
                <Sparkles size={13} />
                Calibrar para {formatCurrency(divergenceModal.prevMonthClosing)}
              </button>
            </div>
          </div>
        )}
      </AppModal>

      {/* =========================================================
          MODAL: CRIAR / EDITAR CONTA (Estilo Minhas Finanças - Imagem 2)
         ========================================================= */}
      <AccountFormModal
        isOpen={isFormModalOpen}
        onClose={() => {
          setIsFormModalOpen(false);
          setEditingAccount(null);
        }}
        editingAccount={editingAccount}
        workspace={workspace}
        sessionRole={sessionRole}
        onSaveAccount={onSaveAccount}
      />

      {/* =========================================================
          MODAL: LEGENDA DAS BOLINHAS (Estilo Minhas Finanças - Imagem 4)
         ========================================================= */}
      <LegendaModal
        isOpen={isLegendaOpen}
        onClose={() => setIsLegendaOpen(false)}
      />

      {/* =========================================================
          MODAL: CONFIRMAR ARQUIVAMENTO
         ========================================================= */}
      <AppModal
        isOpen={Boolean(accountToArchive)}
        onClose={() => setAccountToArchive(null)}
        title="Arquivar conta bancária"
        maxWidth="sm"
        headerColor="#F59E0B"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Deseja arquivar a conta <strong>{accountToArchive?.name}</strong>?
          </p>
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-700 dark:text-amber-200/90 leading-relaxed">
            O histórico continua preservado. Você poderá reativá-la a qualquer momento.
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setAccountToArchive(null)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (accountToArchive) {
                  onArchiveAccount(accountToArchive.id, true);
                }
                setAccountToArchive(null);
              }}
              className="px-4 py-2 rounded-full bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer transition"
            >
              Confirmar arquivamento
            </button>
          </div>
        </div>
      </AppModal>

      {/* =========================================================
          MODAL: CONFIRMAR EXCLUSÃO PERMANENTE
         ========================================================= */}
      <AppModal
        isOpen={Boolean(accountToDelete)}
        onClose={() => setAccountToDelete(null)}
        title="Excluir conta permanentemente"
        maxWidth="sm"
        headerColor="#D94332"
      >
        <div className="space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Deseja realmente excluir permanentemente a conta{' '}
            <strong>{accountToDelete?.name}</strong>?
          </p>

          <div className="p-3 rounded-xl bg-[#D94332]/10 border border-[#D94332]/25 text-xs text-red-600 dark:text-red-200/90 leading-relaxed">
            Todas as transações e transferências vinculadas a esta conta serão excluídas.
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setAccountToDelete(null)}
              className="px-4 py-2 rounded-full border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (accountToDelete) onDeleteAccount(accountToDelete.id);
                setAccountToDelete(null);
              }}
              className="px-4 py-2 rounded-full btn-vivid-crimson text-xs font-semibold text-white cursor-pointer"
            >
              Confirmar exclusão
            </button>
          </div>
        </div>
      </AppModal>

      {/* =========================================================
          MENU DE OPÇÕES FLUTUANTE (PORTAL - IMAGEM 1 FIX)
          Renderizado fora da tabela diretamente no body com z-[99999],
          nunca gera barra de rolagem na lista e nunca é sobreposto pelo resumo.
         ========================================================= */}
      {menuPresence.mounted && shownAnchor &&
        createPortal(
          <div
            className={`fixed inset-0 z-[99999] cursor-default ${menuPresence.closing ? 'pointer-events-none' : ''}`}
            onClick={() => setMenuAnchor(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: shownAnchor.top,
                right: shownAnchor.right,
                transformOrigin: 'top right',
              }}
              className={`w-56 rounded-2xl bg-white dark:bg-[var(--bg-surface)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 space-y-0.5 text-xs text-left pointer-events-auto ${menuPresence.closing ? 'mf-pop-out' : 'mf-pop-in'}`}
            >
              <button
                type="button"
                onClick={() => {
                  const targetAcc = shownAnchor.acc;
                  setMenuAnchor(null);
                  setStatementAccount(targetAcc);
                }}
                className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer font-medium"
              >
                <FileText size={14} className="text-[#1877F2]" />
                <span>Ver extrato da conta</span>
              </button>

              {activeTab === 'active' && (
                <button
                  type="button"
                  onClick={() => {
                    const targetAcc = shownAnchor.acc;
                    const targetBal = shownAnchor.bal;
                    setMenuAnchor(null);
                    setAdjustingAccount({
                      account: targetAcc,
                      currentBalance: targetBal.currentBalance,
                      monthInitialBalance: targetBal.monthInitialBalance,
                      isCustomInitial: targetBal.isCustomInitial,
                    });
                    setDesiredBalance(Number(targetBal.currentBalance.toFixed(2)));
                  }}
                  className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer font-medium"
                >
                  <SlidersHorizontal size={14} className="text-[#109868]" />
                  <span>Reajustar saldo no mês</span>
                </button>
              )}

              {activeTab === 'active' && !shownAnchor.acc.isDefault && (
                <button
                  type="button"
                  onClick={() => {
                    const id = shownAnchor.acc.id;
                    setMenuAnchor(null);
                    onSetDefaultAccount(id);
                  }}
                  className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer font-medium"
                >
                  <Star size={14} className="text-amber-500" />
                  <span>Definir como padrão</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const targetAcc = shownAnchor.acc;
                  setMenuAnchor(null);
                  openEdit(targetAcc);
                }}
                className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer font-medium"
              >
                <Edit3 size={14} className="text-slate-400" />
                <span>Editar dados da conta</span>
              </button>

              {activeTab === 'active' && (
                <>
                  <button
                    type="button"
                    disabled={shownAnchor.index === 0}
                    onClick={() => {
                      const idx = shownAnchor.index;
                      setMenuAnchor(null);
                      handleMoveAccount(idx, 'up');
                    }}
                    className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer font-medium"
                  >
                    <ChevronUp size={14} />
                    <span>Mover para cima</span>
                  </button>
                  <button
                    type="button"
                    disabled={shownAnchor.index === activeAccounts.length - 1}
                    onClick={() => {
                      const idx = shownAnchor.index;
                      setMenuAnchor(null);
                      handleMoveAccount(idx, 'down');
                    }}
                    className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-30 disabled:cursor-not-allowed flex items-center gap-2 cursor-pointer font-medium"
                  >
                    <ChevronDown size={14} />
                    <span>Mover para baixo</span>
                  </button>
                </>
              )}

              <div className="h-px bg-slate-200 dark:bg-white/10 my-1" />

              <button
                type="button"
                onClick={() => {
                  setMenuAnchor(null);
                  setIsLegendaOpen(true);
                }}
                className="w-full px-3 py-2 rounded-full text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2 cursor-pointer font-medium"
              >
                <Info size={14} className="text-[#1877F2]" />
                <span>Ver legenda de cores</span>
              </button>

              {activeTab === 'active' ? (
                <button
                  type="button"
                  onClick={() => {
                    const targetAcc = shownAnchor.acc;
                    setMenuAnchor(null);
                    setAccountToArchive(targetAcc);
                  }}
                  className="w-full px-3 py-2 rounded-full text-amber-600 dark:text-amber-300 hover:text-amber-700 dark:hover:text-amber-200 hover:bg-amber-500/15 flex items-center gap-2 cursor-pointer font-medium"
                >
                  <Archive size={14} />
                  <span>Arquivar conta</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    const targetAcc = shownAnchor.acc;
                    setMenuAnchor(null);
                    onArchiveAccount(targetAcc.id, false);
                  }}
                  className="w-full px-3 py-2 rounded-full text-[#1877F2] dark:text-[#60A5FA] hover:text-[#1565C0] dark:hover:text-white hover:bg-[#1877F2]/15 flex items-center gap-2 cursor-pointer font-medium"
                >
                  <ArchiveRestore size={14} />
                  <span>Desarquivar conta</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  const targetAcc = shownAnchor.acc;
                  setMenuAnchor(null);
                  setAccountToDelete(targetAcc);
                }}
                className="w-full px-3 py-2 rounded-full text-[#D94332] hover:text-red-300 hover:bg-[#D94332]/15 flex items-center gap-2 cursor-pointer font-medium"
              >
                <Trash2 size={14} />
                <span>Excluir permanentemente</span>
              </button>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
