import { Pop } from './lib/motion';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { format, addMonths, subMonths, parseISO } from 'date-fns';
import {
  AccountCategory,
  BankAccount,
  Budget,
  Category,
  CreditCard,
  CreditCardMonth,
  FinancialGoal,
  GlobalViewFilter,
  InvoicePayment,
  PaymentMethod,
  PersonRole,
  SeriesDeleteScope,
  SeriesEditScope,
  TagItem,
  Transaction,
  TransactionType,
  WorkspaceData,
} from './types/finance';
import {
  AppUserSession,
  loadWorkspaceFromCloudOrLocal,
  saveWorkspaceToCloudAndLocal,
  importLegacyBackup,
  sessionFromUser,
  supabase,
} from './lib/supabase';
import { getInitialSeedData } from './lib/seedData';
import {
  formatCurrency,
  formatMonthLabel,
  formatMonthNameOnly,
  computeCustomInitialForDesiredBalance,
  upsertAccountMonthBalance,
  reconcileInvoiceTransactionStatuses,
  findAccountLimitViolation,
} from './lib/financeUtils';
import { AuthScreen } from './components/AuthScreen';
import { SettingsView } from './components/SettingsView';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { CreditCardsView, CardDetailActions } from './components/CreditCardsView';
import { CardBrandLogo } from './components/ui/CardBrandLogo';
import { AccountsView } from './components/AccountsView';
import { CategoriesView } from './components/CategoriesView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { CalendarView } from './components/CalendarView';
import { TransactionModal } from './components/TransactionModal';
import { DeleteTransactionModal } from './components/DeleteTransactionModal';
import { CalculatorModal } from './components/CalculatorModal';
import { LegendModal } from './components/LegendModal';
import { InvestmentEvolutionModal } from './components/InvestmentEvolutionModal';
import { CategoryEvolutionModal } from './components/CategoryEvolutionModal';
import { ReorderAccountsModal } from './components/ReorderAccountsModal';
import { AppCheckbox } from './components/ui/AppCheckbox';
import { AppSwitch } from './components/ui/AppSwitch';
import { Topbar, TopbarMenuContext } from './components/Topbar';
import { ProfileModal } from './components/ProfileModal';
import { DashboardLayoutModal } from './components/DashboardLayoutModal';
import { BalanceProjectionModal } from './components/BalanceProjectionModal';
import { ChangeCategoriesModal } from './components/ChangeCategoriesModal';
import { StatisticsModal } from './components/StatisticsModal';
import { StatementSettingsModal } from './components/StatementSettingsModal';
import { BalanceSettingsModal } from './components/BalanceSettingsModal';
import { ReorderCardsModal } from './components/ReorderCardsModal';
import { loadBalancePrefs, saveBalancePrefs } from './lib/balancePrefs';
import { loadStatementPrefs, saveStatementPrefs } from './lib/statementPrefs';
import { DashboardLayout, loadDashboardLayout, saveDashboardLayout } from './lib/dashboardLayout';
import { getTopbarConfig, TxSubTab } from './lib/topbarConfig';
import { withIssuerColors } from './lib/bankLogos';
import {
  LayoutDashboard,
  ListOrdered,
  CreditCard as CardIcon,
  Landmark,
  Flame,
  Target,
  Tags,
  Users,
  Plus,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Cloud,
  Sun,
  Moon,
  User,
  ShieldCheck,
  X,
  CheckCircle2,
  AlertCircle,
  Menu,
  Copy,
  TrendingDown,
  TrendingUp,
  ArrowLeftRight,
  Clock,
  RefreshCw,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  ArrowUpDown,
  PieChart,
  Calculator,
  HelpCircle,
  Settings,
  FolderTree,
  Archive,
  MoreVertical,
  CalendarDays,
  RotateCcw,
  ArrowLeft,
  Pencil,
} from 'lucide-react';

const THEME_STORAGE_KEY = 'financas_pro_casal_theme';
const OVERDRAFT_STORAGE_KEY = 'kofre_include_overdraft_in_totals';
const SIDEBAR_COLLAPSED_KEY = 'duofin_sidebar_collapsed';

export function App() {
  const [session, setSession] = useState<AppUserSession | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(next));
      } catch {}
      return next;
    });
  };

  const [workspace, setWorkspace] = useState<WorkspaceData>(() => getInitialSeedData());
  const [cloudConnected, setCloudConnected] = useState(false);
  const [activeTab, setActiveTab] = useState<string>('dashboard');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    format(new Date(), 'yyyy-MM')
  );
  const [viewFilter, setViewFilter] = useState<GlobalViewFilter>('all');
  const dateFilterMode: 'dueDate' = 'dueDate';
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  // Topbar e Opções (Arte do Canva / Minhas Finanças)
  const [accountSearchQuery, setAccountSearchQuery] = useState('');
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  // Transações: sub-aba (Despesas/Receitas/Transferências/Extrato), ordenação e gatilhos vindos da topbar
  const [txSubTab, setTxSubTab] = useState<TxSubTab>('expense');
  const [txSortMode, setTxSortMode] = useState<
    'date-desc' | 'date-asc' | 'amount-desc' | 'alpha'
  >('date-desc');
  const [txFiltersTrigger, setTxFiltersTrigger] = useState(0);
  const [txExportTrigger, setTxExportTrigger] = useState(0);
  const [accountsTabOverride, setAccountsTabOverride] = useState<'active' | 'archived'>('active');
  const [triggerOpenNewAccount, setTriggerOpenNewAccount] = useState(0);

  // Triggers para criação rápida na aba de cartões
  const [triggerOpenNewCard, setTriggerOpenNewCard] = useState(0);
  const [triggerOpenRefund, setTriggerOpenRefund] = useState(0);
  const [triggerArchivedCards, setTriggerArchivedCards] = useState(0);
  const [triggerCardHistory, setTriggerCardHistory] = useState(0);
  const [triggerCardEvolution, setTriggerCardEvolution] = useState(0);

  // Estado para transformação da Topbar no Desktop (DetailsHeader - Minhas Finanças)
  const [activeCardDetail, setActiveCardDetail] = useState<{
    card: CreditCard;
    actions: CardDetailActions;
  } | null>(null);

  // Garante que o trigger de nova conta e cartões sejam sempre zerados ao sair da aba
  useEffect(() => {
    if (activeTab !== 'accounts' && triggerOpenNewAccount !== 0) {
      setTriggerOpenNewAccount(0);
    }
    if (activeTab !== 'cards') {
      if (triggerOpenNewCard !== 0) setTriggerOpenNewCard(0);
      if (triggerOpenRefund !== 0) setTriggerOpenRefund(0);
      if (triggerArchivedCards !== 0) setTriggerArchivedCards(0);
      if (triggerCardHistory !== 0) setTriggerCardHistory(0);
      if (triggerCardEvolution !== 0) setTriggerCardEvolution(0);
      setActiveCardDetail(null);
    }
  }, [activeTab, triggerOpenNewAccount, triggerOpenNewCard, triggerOpenRefund, triggerArchivedCards, triggerCardHistory, triggerCardEvolution]);

  // A busca da topbar pertence à seção atual: limpa ao trocar de aba
  useEffect(() => {
    setAccountSearchQuery('');
  }, [activeTab]);

  // Filtros rápidos e configurações de visualização de Contas (Imagem 2)
  const [filterInvestmentsOnly, setFilterInvestmentsOnly] = useState(false);
  const [includeOverdraftInTotals, setIncludeOverdraftInTotals] = useState(() => {
    try {
      return localStorage.getItem(OVERDRAFT_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(OVERDRAFT_STORAGE_KEY, includeOverdraftInTotals ? '1' : '0');
    } catch {
      // ignore
    }
  }, [includeOverdraftInTotals]);
  const [accountSortMode, setAccountSortMode] = useState<
    'custom' | 'alpha' | 'highest_balance' | 'lowest_balance'
  >('custom');

  // Modais acionados pelo Menu de Opções
  const [isInvestmentEvolutionModalOpen, setIsInvestmentEvolutionModalOpen] = useState(false);
  const [isCategoryEvolutionModalOpen, setIsCategoryEvolutionModalOpen] = useState(false);
  const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState(false);
  // Resumo configurável (cards visíveis e ordem), salvo neste navegador.
  const [dashboardLayout, setDashboardLayout] = useState<DashboardLayout>(loadDashboardLayout);
  const [isDashboardLayoutOpen, setIsDashboardLayoutOpen] = useState(false);
  // Modo privado do Resumo (valores ocultos), lembrado neste navegador.
  const [privateMode, setPrivateMode] = useState(() => {
    try {
      return localStorage.getItem('kofre_private_mode') === '1';
    } catch {
      return false;
    }
  });
  const togglePrivateMode = () =>
    setPrivateMode((prev) => {
      try {
        localStorage.setItem('kofre_private_mode', prev ? '0' : '1');
      } catch {
        // sem armazenamento: vale só nesta sessão
      }
      return !prev;
    });
  const [balanceDetailTrigger, setBalanceDetailTrigger] = useState(0);
  const [isProjectionOpen, setIsProjectionOpen] = useState(false);
  const [isChangeCategoriesOpen, setIsChangeCategoriesOpen] = useState(false);
  const [isStatisticsOpen, setIsStatisticsOpen] = useState(false);
  const [statementPrefs, setStatementPrefs] = useState(loadStatementPrefs);
  const [isStatementSettingsOpen, setIsStatementSettingsOpen] = useState(false);
  const [balancePrefs, setBalancePrefs] = useState(loadBalancePrefs);
  const [isBalanceSettingsOpen, setIsBalanceSettingsOpen] = useState(false);
  // Cartões: lista simples (lembrada), faturas atuais e ordem.
  const [cardsSimpleList, setCardsSimpleList] = useState(() => {
    try {
      return localStorage.getItem('kofre_cards_simple_list') === '1';
    } catch {
      return false;
    }
  });
  const [cardsCurrentInvoices, setCardsCurrentInvoices] = useState(false);
  const [isReorderCardsOpen, setIsReorderCardsOpen] = useState(false);
  const [showStatementEvolution, setShowStatementEvolution] = useState(() => {
    try {
      return localStorage.getItem('kofre_statement_evolution') === '1';
    } catch {
      return false;
    }
  });
  const [isLegendModalOpen, setIsLegendModalOpen] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);

  // Mobile Left Navigation Drawer & FAB Speed Dial
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  // Floating Toast Notification
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'warning';
  } | null>(null);
  // Aviso flutuante com saída animada: mantém o último conteúdo enquanto some.
  const lastToast = useRef(toast);
  if (toast) lastToast.current = toast;
  const shownToast = toast ?? lastToast.current;

  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 4500);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
    } else {
      root.classList.remove('light');
      root.classList.add('dark');
    }
    // Favicon e cor da barra do navegador acompanham o tema do app.
    // (O ícone do app instalado é fixo: o sistema não troca por tema.)
    document.getElementById('app-favicon')?.setAttribute('href', theme === 'light' ? '/icon.svg' : '/favicon-dark.svg');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#F5F7FA' : '#0C0E11');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  // Transaction Modal States
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [txModalInitialType, setTxModalInitialType] =
    useState<TransactionType>('expense');
  const [txModalInitialPaymentMethod, setTxModalInitialPaymentMethod] =
    useState<PaymentMethod | undefined>(undefined);
  const [txModalInitialAccountId, setTxModalInitialAccountId] = useState<
    string | undefined
  >(undefined);
  const [txModalInitialCardId, setTxModalInitialCardId] = useState<
    string | undefined
  >(undefined);
  const [txModalInitialDate, setTxModalInitialDate] = useState<
    string | undefined
  >(undefined);

  // Configurações e Filtros da Aba Calendário (Minhas Finanças)
  const [calendarGroupByDay, setCalendarGroupByDay] = useState(false);
  const [calendarDateReference, setCalendarDateReference] = useState<'dueDate' | 'registrationDate'>('dueDate');
  const [calendarConsiderIgnoredInTotals, setCalendarConsiderIgnoredInTotals] = useState(true);
  const [calendarGroupCardExpenses, setCalendarGroupCardExpenses] = useState(true);

  const [selectedAccountFilterForTx, setSelectedAccountFilterForTx] = useState<
    string
  >('all');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [duplicatingTx, setDuplicatingTx] = useState<Transaction | null>(null);

  // Delete Transaction Modal State
  const [txToDelete, setTxToDelete] = useState<Transaction | null>(null);

  const syncFromCloud = useCallback(async () => {
    const res = await loadWorkspaceFromCloudOrLocal();
    setWorkspace(withIssuerColors(res.data));
    setCloudConnected(res.cloudConnected);
  }, []);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setSession(data.user ? sessionFromUser(data.user) : null);
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession?.user ? sessionFromUser(nextSession.user) : null);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) syncFromCloud();
    else setWorkspace(getInitialSeedData());
  }, [session?.id, syncFromCloud]);

  const persistWorkspace = useCallback((nextData: WorkspaceData): boolean | Promise<boolean> => {
    const reconciled = {
      ...withIssuerColors(nextData),
      transactions: reconcileInvoiceTransactionStatuses(
        nextData.transactions, nextData.invoicePayments, nextData.creditCardMonths || []
      ),
    };
    const violation = findAccountLimitViolation(workspace, reconciled);
    if (violation) {
      setToast({ message: violation, type: 'warning' });
      return false;
    }
    setWorkspace(reconciled);
    return saveWorkspaceToCloudAndLocal(reconciled).then((ok) => {
      setCloudConnected(ok);
      if (!ok) setToast({ message: 'Salvo neste navegador, mas a sincronização falhou.', type: 'warning' });
      return ok;
    });
  }, [workspace]);

  const handleLoginSuccess = (
    newSession: AppUserSession,
    updatedWorkspace?: WorkspaceData
  ) => {
    setSession(newSession);
    setViewFilter('all');
    if (updatedWorkspace) {
      persistWorkspace(updatedWorkspace);
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // ignore
    }
    setSession(null);
  };

  const storedMeMember = workspace.members.find((m) => m.role === 'me') || {
    id: 'member-me',
    name: 'Eu',
    role: 'me' as const,
    avatarColor: '#1877F2',
    email: '',
    isRegistered: false,
  };
  const meMember = {
    ...storedMeMember,
    name: storedMeMember.name === 'Eu' || storedMeMember.name === 'Membro 1'
      ? session?.name || 'Eu'
      : storedMeMember.name,
  };


  // Garantir que viewFilter nunca fique preso no escopo privado do outro parceiro
  useEffect(() => {
    if (session && viewFilter !== 'all' && viewFilter !== session.role) {
      setViewFilter('all');
    }
  }, [session, viewFilter]);


  // =========================================================================
  // CRUD HANDLERS: TRANSACTIONS
  // =========================================================================

  const handleOpenNewTx = (
    type: TransactionType = 'expense',
    paymentMethod?: PaymentMethod,
    accountId?: string,
    customDate?: string,
    cardId?: string
  ) => {
    setEditingTx(null);
    setDuplicatingTx(null);
    setTxModalInitialType(type);
    setTxModalInitialPaymentMethod(paymentMethod);
    setTxModalInitialAccountId(accountId);
    setTxModalInitialCardId(cardId);
    setTxModalInitialDate(customDate);
    setIsTxModalOpen(true);
  };

  const handleOpenEditTx = (tx: Transaction) => {
    setDuplicatingTx(null);
    setEditingTx(tx);
    setIsTxModalOpen(true);
  };

  const handleOpenDuplicateTx = (tx: Transaction) => {
    setEditingTx(null);
    setDuplicatingTx(tx);
    setIsTxModalOpen(true);
  };

  const handleSaveNewTransactions = (newItems: Transaction[]) => {
    if (!session) return false;

    if (persistWorkspace({
      ...workspace,
      transactions: [...newItems, ...workspace.transactions],
    }) === false) return false;
    setToast({
      message: 'Lançamento salvo com sucesso!',
      type: 'success',
    });
    return true;
  };

  const handleSaveEditedTransaction = (
    originalTx: Transaction,
    updatedFields: Partial<Transaction>,
    scope: SeriesEditScope
  ) => {
    if (!session) return false;

    const nextTransactions = workspace.transactions.map((item) => {
      if (item.id === originalTx.id) {
        return { ...item, ...updatedFields };
      }

      if (
        scope === 'this_and_future' &&
        originalTx.seriesId &&
        item.seriesId === originalTx.seriesId
      ) {
        const isFutureByInstallment =
          originalTx.installmentNumber !== undefined &&
          item.installmentNumber !== undefined &&
          item.installmentNumber > originalTx.installmentNumber;

        const isFutureByDate = item.dueDate > originalTx.dueDate;

        if (isFutureByInstallment || isFutureByDate) {
          const baseName = (updatedFields.description || item.description).replace(
            /\s*\(\d+\/\d+\)$/,
            ''
          );
          const nextDesc =
            item.recurrenceType === 'installment' &&
            item.installmentNumber &&
            item.totalInstallments
              ? `${baseName} (${item.installmentNumber}/${item.totalInstallments})`
              : baseName;

          return {
            ...item,
            description: nextDesc,
            amount: updatedFields.amount ?? item.amount,
            categoryId: updatedFields.categoryId ?? item.categoryId,
            subcategoryId: updatedFields.subcategoryId,
            paymentMethod: updatedFields.paymentMethod ?? item.paymentMethod,
            accountId: updatedFields.accountId,
            cardId: updatedFields.cardId,
            responsibility: updatedFields.responsibility ?? item.responsibility,
            paidBy: updatedFields.paidBy ?? item.paidBy,
            splitMode: updatedFields.splitMode ?? item.splitMode,
            mySharePercent: updatedFields.mySharePercent ?? item.mySharePercent,
            partnerSharePercent:
              updatedFields.partnerSharePercent ?? item.partnerSharePercent,
            myShareAmount: updatedFields.myShareAmount ?? item.myShareAmount,
            partnerShareAmount:
              updatedFields.partnerShareAmount ?? item.partnerShareAmount,
            tags: updatedFields.tags ?? item.tags,
          };
        }
      }

      return item;
    });

    if (persistWorkspace({
      ...workspace,
      transactions: nextTransactions,
    }) === false) return false;
    setToast({ message: 'Lançamento atualizado com sucesso!', type: 'success' });
    return true;
  };

  const handleConfirmDeleteTransaction = (
    targetTx: Transaction,
    scope: SeriesDeleteScope
  ) => {
    if (!session) return;

    const nextTransactions = workspace.transactions.filter((item) => {
      if (scope === 'only_this' || !targetTx.seriesId) {
        return item.id !== targetTx.id;
      }

      if (item.seriesId !== targetTx.seriesId) {
        return true;
      }

      if (scope === 'all_including_paid') {
        return false;
      }

      if (scope === 'this_and_future') {
        if (item.id === targetTx.id) return false;
        if (
          targetTx.installmentNumber !== undefined &&
          item.installmentNumber !== undefined
        ) {
          return item.installmentNumber < targetTx.installmentNumber;
        }
        return item.dueDate < targetTx.dueDate;
      }

      return true;
    });

    persistWorkspace({
      ...workspace,
      transactions: nextTransactions,
    });
    setToast({ message: 'Lançamento excluído!', type: 'success' });
  };

  const handleToggleTxStatus = (tx: Transaction) => {
    if (tx.paymentMethod === 'credit_card') return;
    const nextStatus = tx.status === 'paid' ? 'pending' : 'paid';
    const nextTransactions = workspace.transactions.map((item) =>
      item.id === tx.id
        ? {
            ...item,
            status: nextStatus as 'paid' | 'pending',
            paidDate: nextStatus === 'paid' ? format(new Date(), 'yyyy-MM-dd') : undefined,
          }
        : item
    );
    persistWorkspace({ ...workspace, transactions: nextTransactions });
  };

  // =========================================================================
  // CRUD HANDLERS: ACCOUNTS, CARDS, CATEGORIES, TAGS, BUDGETS, GOALS, MEMBERS
  // =========================================================================

  const handleSaveAccount = (account: BankAccount, isEdit: boolean) => {
    let next = isEdit
      ? workspace.accounts.map((a) => (a.id === account.id ? account : a))
      : [...workspace.accounts, account];

    // Se marcou como conta padrão, remove a marcação padrão das outras
    if (account.isDefault) {
      next = next.map((a) => (a.id === account.id ? a : { ...a, isDefault: false }));
    }

    persistWorkspace({ ...workspace, accounts: next });
    setToast({ message: 'Conta salva!', type: 'success' });
  };

  const handleAdjustAccountBalance = (
    accountId: string,
    desiredBalance: number,
    month: string
  ) => {
    const acc = workspace.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const customSi = computeCustomInitialForDesiredBalance(
      acc,
      month,
      desiredBalance,
      workspace.transactions,
      workspace.invoicePayments,
      workspace.accountMonthBalances || [],
      workspace.goals || []
    );
    const nextBalances = upsertAccountMonthBalance(
      workspace.accountMonthBalances || [],
      { accountId, month, initialBalance: customSi, isCustom: true }
    );
    persistWorkspace({
      ...workspace,
      accountMonthBalances: nextBalances,
    });
    setToast({
      message: `Saldo de "${acc.name}" calibrado com sucesso para ${month}!`,
      type: 'success',
    });
  };

  const handleResetAccountMonthBalance = (accountId: string, month: string) => {
    const acc = workspace.accounts.find((a) => a.id === accountId);
    const nextBalances = (workspace.accountMonthBalances || []).filter(
      (b) => !(b.accountId === accountId && b.month === month)
    );
    persistWorkspace({
      ...workspace,
      accountMonthBalances: nextBalances,
    });
    setToast({
      message: `Cálculo automático de saldo restaurado para "${acc?.name || 'conta'}"!`,
      type: 'info',
    });
  };

  const handleArchiveAccount = (accountId: string, archive: boolean) => {
    const acc = workspace.accounts.find((a) => a.id === accountId);
    if (!acc) return;
    const updatedAcc: BankAccount = {
      ...acc,
      archivedAt: archive ? new Date().toISOString() : null,
      isDefault: archive ? false : acc.isDefault,
    };
    handleSaveAccount(updatedAcc, true);
    setToast({
      message: archive
        ? `Conta "${acc.name}" arquivada!`
        : `Conta "${acc.name}" reativada!`,
      type: 'success',
    });
  };

  const handleSetDefaultAccount = (accountId: string) => {
    const target = workspace.accounts.find((a) => a.id === accountId);
    if (!target) return;
    const nextAccounts = workspace.accounts.map((a) => ({
      ...a,
      isDefault: a.id === accountId,
    }));
    persistWorkspace({
      ...workspace,
      accounts: nextAccounts,
    });
    setToast({
      message: `"${target.name}" definida como conta padrão!`,
      type: 'success',
    });
  };

  const handleReorderAccounts = (reordered: BankAccount[]) => {
    const nextAccounts = reordered.map((a, idx) => ({
      ...a,
      sortOrder: (idx + 1) * 1000,
    }));
    persistWorkspace({
      ...workspace,
      accounts: nextAccounts,
    });
  };

  const handleDeleteAccount = (accountId: string) => {
    const acc = workspace.accounts.find((a) => a.id === accountId);
    persistWorkspace({
      ...workspace,
      accounts: workspace.accounts.filter((a) => a.id !== accountId),
      accountMonthBalances: (workspace.accountMonthBalances || []).filter(
        (b) => b.accountId !== accountId
      ),
      transactions: workspace.transactions.filter(
        (t) => t.accountId !== accountId && t.destinationAccountId !== accountId
      ),
    });
    setToast({ message: 'Conta excluída!', type: 'success' });
  };

  const handleSaveCard = (card: CreditCard, isEdit: boolean) => {
    const next = isEdit
      ? workspace.cards.map((c) => (c.id === card.id ? card : c))
      : [...workspace.cards, card];
    persistWorkspace({ ...workspace, cards: next });
    setToast({ message: 'Cartão salvo!', type: 'success' });
  };

  const handleDeleteCard = (cardId: string) => {
    persistWorkspace({
      ...workspace,
      cards: workspace.cards.filter((c) => c.id !== cardId),
      transactions: workspace.transactions.filter((t) => t.cardId !== cardId),
      invoicePayments: workspace.invoicePayments.filter((p) => p.cardId !== cardId),
    });
    setToast({ message: 'Cartão excluído!', type: 'success' });
  };

  const handleRecordInvoicePayment = (
    payment: InvoicePayment,
    months: CreditCardMonth[]
  ) => {
    const nextPayments = [payment, ...workspace.invoicePayments];
    if (persistWorkspace({
      ...workspace,
      invoicePayments: nextPayments,
      creditCardMonths: months,
    }) === false) return false;
    setToast({ message: 'Pagamento de fatura registrado!', type: 'success' });
    return true;
  };

  const handleDeleteInvoicePayment = (paymentId: string) => {
    persistWorkspace({
      ...workspace,
      invoicePayments: workspace.invoicePayments.filter((p) => p.id !== paymentId),
    });
    setToast({ message: 'Pagamento de fatura removido!', type: 'success' });
  };

  const handleUpdateCreditCardMonths = (months: CreditCardMonth[]) => {
    persistWorkspace({ ...workspace, creditCardMonths: months });
  };

  const handleSaveCategory = (cat: Category, isEdit: boolean) => {
    const next = isEdit
      ? workspace.categories.map((c) => (c.id === cat.id ? cat : c))
      : [...workspace.categories, cat];
    persistWorkspace({ ...workspace, categories: next });
    setToast({ message: 'Categoria salva!', type: 'success' });
  };

  const handleDeleteCategory = (catId: string, reassignToId?: string) => {
    const fallbackId =
      reassignToId ||
      workspace.categories.find((c) => !c.parentId && c.id !== catId)?.id ||
      'cat-moradia';

    const nextCategories = workspace.categories.filter(
      (c) => c.id !== catId && c.parentId !== catId
    );
    const nextTransactions = workspace.transactions.map((t) => {
      if (t.categoryId === catId) {
        return { ...t, categoryId: fallbackId, subcategoryId: undefined };
      }
      if (t.subcategoryId === catId) {
        return { ...t, subcategoryId: undefined };
      }
      return t;
    });
    persistWorkspace({
      ...workspace,
      categories: nextCategories,
      transactions: nextTransactions,
    });
    setToast({ message: 'Categoria removida!', type: 'success' });
  };

  const handleSaveTag = (tag: TagItem, isEdit: boolean) => {
    const next = isEdit
      ? workspace.tags.map((t) => (t.id === tag.id ? tag : t))
      : [...workspace.tags, tag];
    persistWorkspace({ ...workspace, tags: next });
    setToast({ message: 'Tag salva!', type: 'success' });
  };

  const handleDeleteTag = (tagId: string) => {
    persistWorkspace({
      ...workspace,
      tags: workspace.tags.filter((t) => t.id !== tagId),
      transactions: workspace.transactions.map((tx) => ({
        ...tx,
        tags: tx.tags.filter((id) => id !== tagId),
      })),
    });
    setToast({ message: 'Tag removida!', type: 'success' });
  };

  const handleSaveAccountCategory = (
    accountCat: AccountCategory,
    isEdit: boolean
  ) => {
    const list = workspace.accountCategories || [];
    const next = isEdit
      ? list.map((c) => (c.id === accountCat.id ? accountCat : c))
      : [...list, accountCat];
    persistWorkspace({
      ...workspace,
      accountCategories: next,
    });
    setToast({ message: 'Categoria de conta salva!', type: 'success' });
  };

  const handleDeleteAccountCategory = (
    catId: string,
    reassignToId?: string
  ) => {
    const fallbackId =
      reassignToId ||
      workspace.accountCategories?.find((c) => c.id !== catId)?.id ||
      'cat-acc-checking';

    const nextCategories = (workspace.accountCategories || []).filter(
      (c) => c.id !== catId
    );
    const nextAccounts = workspace.accounts.map((acc) => {
      if (acc.accountCategoryId === catId) {
        return { ...acc, accountCategoryId: fallbackId };
      }
      return acc;
    });

    persistWorkspace({
      ...workspace,
      accountCategories: nextCategories,
      accounts: nextAccounts,
    });
    setToast({ message: 'Categoria de conta excluída!', type: 'success' });
  };

  const handleSaveBudget = (budget: Budget, isEdit: boolean) => {
    const next = isEdit
      ? workspace.budgets.map((b) => (b.id === budget.id ? budget : b))
      : [...workspace.budgets, budget];
    persistWorkspace({ ...workspace, budgets: next });
    setToast({ message: 'Orçamento salvo!', type: 'success' });
  };

  const handleDeleteBudget = (budgetId: string) => {
    persistWorkspace({
      ...workspace,
      budgets: workspace.budgets.filter((b) => b.id !== budgetId),
    });
    setToast({ message: 'Orçamento removido!', type: 'success' });
  };

  const handleSaveGoal = (goal: FinancialGoal, isEdit: boolean) => {
    const next = isEdit
      ? workspace.goals.map((g) => (g.id === goal.id ? goal : g))
      : [...workspace.goals, goal];
    if (persistWorkspace({ ...workspace, goals: next }) === false) return false;
    setToast({ message: 'Objetivo salvo!', type: 'success' });
    return true;
  };

  const handleDeleteGoal = (goalId: string) => {
    persistWorkspace({
      ...workspace,
      goals: workspace.goals.filter((g) => g.id !== goalId),
    });
    setToast({ message: 'Objetivo removido!', type: 'success' });
  };

  const handleResetToClean = () => {
    if (
      window.confirm(
        'Tem certeza que deseja ZERAR todo o banco de dados? Todas as contas, movimentações, cartões, metas e orçamentos serão limpos para você começar do zero.'
      )
    ) {
      const cleanSeed = getInitialSeedData();
      cleanSeed.members = workspace.members;
      cleanSeed.registeredUsers = workspace.registeredUsers;
      persistWorkspace(cleanSeed);
      setToast({
        message: 'Banco de dados zerado com sucesso! Comece do zero.',
        type: 'success',
      });
    }
  };

  if (!authReady) {
    return <div className="min-h-screen mf-canvas flex items-center justify-center text-white">Carregando...</div>;
  }

  // Tela de Login / Cadastro
  if (!session) {
    return (
      <AuthScreen onSuccess={handleLoginSuccess} />
    );
  }

  const currentMember = meMember;


  const mainNavItems: { id: string; label: string; icon: typeof Users; badge?: number }[] = [
    { id: 'dashboard', label: 'Resumo', icon: LayoutDashboard },
    { id: 'accounts', label: 'Contas', icon: Landmark },
    { id: 'transactions', label: 'Transações', icon: ListOrdered },
    { id: 'cards', label: 'Cartões de crédito', icon: CardIcon },
  ];

  const planNavItems = [
    { id: 'budgets', label: 'Orçamentos', icon: Flame },
    { id: 'goals', label: 'Objetivos', icon: Target },
  ];

  const analysisNavItems = [
    { id: 'categories', label: 'Categorias & Tags', icon: Tags },
    { id: 'calendar', label: 'Calendário', icon: CalendarDays },
  ];

  const systemNavItems: { id: string; label: string; icon: typeof Users }[] = [
    { id: 'settings', label: 'Configurações', icon: Settings },
  ];

  // =========================================================================
  // TOPBAR: configuração por seção + execução das ações dos menus
  // =========================================================================
  const topbarTab = activeTab === 'cards' && activeCardDetail ? 'card-detail' : activeTab;
  const topbarConfig = getTopbarConfig({
    tab: topbarTab,
    txSubTab,
    cardColor: activeCardDetail?.card.color,
  });
  const topbarKey = `${topbarTab}:${topbarTab === 'transactions' ? txSubTab : ''}`;

  const runTopbarAction = (id: string) => {
    switch (id) {
      // --- Novos lançamentos (todos usam o mesmo modal, só muda a operação) ---
      case 'new-expense':
        handleOpenNewTx('expense', 'account');
        break;
      case 'new-card-expense':
        if (activeCardDetail) activeCardDetail.actions.onAddExpense();
        else handleOpenNewTx('expense', 'credit_card');
        break;
      case 'new-income':
        handleOpenNewTx('income', 'account');
        break;
      case 'new-transfer':
        handleOpenNewTx('transfer');
        break;
      case 'new-account':
        setTriggerOpenNewAccount((prev) => prev + 1);
        break;
      case 'new-card':
        setTriggerOpenNewCard((prev) => prev + 1);
        break;
      case 'new-refund':
        if (activeCardDetail) activeCardDetail.actions.onAddRefund();
        else setTriggerOpenRefund((prev) => prev + 1);
        break;

      // --- Utilitários comuns ---
      case 'calculator':
        setIsCalculatorModalOpen(true);
        break;
      case 'configure-summary':
        setIsDashboardLayoutOpen(true);
        break;
      case 'privacy-mode':
        togglePrivateMode();
        break;
      case 'balance-details':
        setBalanceDetailTrigger((prev) => prev + 1);
        break;
      case 'balance-projection':
        setIsProjectionOpen(true);
        break;
      case 'change-categories':
        setIsChangeCategoriesOpen(true);
        break;
      case 'statistics':
        setIsStatisticsOpen(true);
        break;
      case 'configure-statement':
        setIsStatementSettingsOpen(true);
        break;
      case 'configure-balance':
        setIsBalanceSettingsOpen(true);
        break;
      case 'simple-list':
        setCardsSimpleList((prev) => {
          try {
            localStorage.setItem('kofre_cards_simple_list', prev ? '0' : '1');
          } catch {
            // sem armazenamento: vale só nesta sessão
          }
          return !prev;
        });
        break;
      case 'cards-sort':
        setIsReorderCardsOpen(true);
        break;
      case 'statement-evolution':
        setShowStatementEvolution((prev) => {
          try {
            localStorage.setItem('kofre_statement_evolution', prev ? '0' : '1');
          } catch {
            // sem armazenamento: vale só nesta sessão
          }
          return !prev;
        });
        break;
      case 'move-next-due':
        activeCardDetail?.actions.onMoveNextDue();
        break;
      case 'associated-expenses':
        activeCardDetail?.actions.onAssociatedExpenses();
        break;
      case 'legend':
        setIsLegendModalOpen(true);
        break;
      case 'settings':
        setActiveTab('categories');
        break;
      case 'sync-status':
        setToast(
          cloudConnected
            ? { message: 'Sincronizado com a nuvem.', type: 'success' }
            : {
                message: 'Sem conexão com a nuvem: os dados estão salvos só neste dispositivo.',
                type: 'warning',
              }
        );
        break;

      // --- Contas ---
      case 'filter-investments':
        setFilterInvestmentsOnly((prev) => !prev);
        break;
      // --- Cartões ---
      case 'archived-cards':
        setActiveTab('cards');
        setTriggerArchivedCards((prev) => prev + 1);
        break;
      case 'cards-invoice-history':
        setTriggerCardHistory((prev) => prev + 1);
        break;
      case 'cards-evolution':
        setTriggerCardEvolution((prev) => prev + 1);
        break;
      case 'archived-accounts':
        setActiveTab('accounts');
        setAccountsTabOverride('archived');
        break;
      case 'sort-custom':
        setAccountSortMode('custom');
        break;
      case 'sort-alpha':
        setAccountSortMode('alpha');
        break;
      case 'sort-highest':
        setAccountSortMode('highest_balance');
        break;
      case 'sort-config':
        setIsReorderModalOpen(true);
        break;
      case 'investment-evolution':
        setIsInvestmentEvolutionModalOpen(true);
        break;
      case 'category-evolution':
        setIsCategoryEvolutionModalOpen(true);
        break;
      case 'overdraft':
        setIncludeOverdraftInTotals((prev) => !prev);
        break;

      // --- Transações ---
      case 'tx-filter':
        setTxFiltersTrigger((prev) => prev + 1);
        break;
      case 'export-csv':
        setTxExportTrigger((prev) => prev + 1);
        break;
      case 'tx-sort-date-desc':
        setTxSortMode('date-desc');
        break;
      case 'tx-sort-date-asc':
        setTxSortMode('date-asc');
        break;
      case 'tx-sort-amount-desc':
        setTxSortMode('amount-desc');
        break;
      case 'tx-sort-alpha':
        setTxSortMode('alpha');
        break;

      // --- Detalhe do cartão (reaproveita os modais da lista, dedicados ao cartão aberto) ---
      case 'adjust-invoice':
        activeCardDetail?.actions.onAdjustInvoice();
        break;
      case 'installment-invoice':
        activeCardDetail?.actions.onInstallmentInvoice();
        break;
      case 'invoice-history':
        activeCardDetail?.actions.onViewInvoices();
        break;

      // --- Calendário ---
      case 'calendar-reference':
        setCalendarDateReference((prev) => (prev === 'dueDate' ? 'registrationDate' : 'dueDate'));
        break;
      case 'calendar-ignored':
        setCalendarConsiderIgnoredInTotals((prev) => !prev);
        break;
      case 'calendar-group-cards':
        setCalendarGroupCardExpenses((prev) => !prev);
        break;
      default:
        break;
    }
  };

  const isTopbarChecked = (id: string): boolean => {
    switch (id) {
      case 'filter-investments':
        return filterInvestmentsOnly;
      case 'overdraft':
        return includeOverdraftInTotals;
      case 'sort-custom':
        return accountSortMode === 'custom';
      case 'sort-alpha':
        return accountSortMode === 'alpha';
      case 'sort-highest':
        return accountSortMode === 'highest_balance';
      case 'tx-sort-date-desc':
        return txSortMode === 'date-desc';
      case 'tx-sort-date-asc':
        return txSortMode === 'date-asc';
      case 'tx-sort-amount-desc':
        return txSortMode === 'amount-desc';
      case 'tx-sort-alpha':
        return txSortMode === 'alpha';
      case 'calendar-ignored':
        return calendarConsiderIgnoredInTotals;
      case 'privacy-mode':
        return privateMode;
      case 'simple-list':
        return cardsSimpleList;
      case 'statement-evolution':
        return showStatementEvolution;
      case 'calendar-group-cards':
        return calendarGroupCardExpenses;
      default:
        return false;
    }
  };

  const topbarMenu: TopbarMenuContext = {
    run: runTopbarAction,
    checked: isTopbarChecked,
    detail: (id) =>
      id === 'calendar-reference'
        ? calendarDateReference === 'dueDate'
          ? 'Vencimento'
          : 'Lançamento'
        : undefined,
  };

  const handleTopbarToggle = (id: string, value: boolean) => {
    if (id === 'calendar-group-day') setCalendarGroupByDay(value);
    if (id === 'current-invoices') setCardsCurrentInvoices(value);
  };

  return (
    <div className="h-screen overflow-hidden mf-canvas flex flex-col relative">
      {/* Toast Notification Flutuante */}
      {shownToast && (
        <Pop open={Boolean(toast)} origin="top right" className="fixed top-4 right-4 z-50">
          <div
            className={`px-4 py-3 rounded-full shadow-xl flex items-center gap-2.5 text-xs font-bold border ${
              shownToast.type === 'success'
                ? 'bg-[#109868] text-white border-[#109868]'
                : shownToast.type === 'warning'
                ? 'bg-[#D94332] text-white border-[#D94332]'
                : 'bg-[#1877F2] text-white border-[#1877F2]'
            }`}
          >
            {shownToast.type === 'success' ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertCircle size={16} />
            )}
            <span>{shownToast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 hover:opacity-75 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </Pop>
      )}

      {/* =========================================================
          TOPBAR ÚNICA E DINÂMICA (muda conforme a seção — ver lib/topbarConfig.ts)
         ========================================================= */}
      <header className="shrink-0 relative top-0 z-40 mf-topbar px-3 sm:px-6 py-2.5 w-full">
        <Topbar
          config={topbarConfig}
          configKey={topbarKey}
          selectedMonth={selectedMonth}
          onChangeMonth={setSelectedMonth}
          searchQuery={accountSearchQuery}
          onSearchChange={setAccountSearchQuery}
          menu={topbarMenu}
          toggleChecked={
            topbarConfig.toggle?.id === 'calendar-group-day'
              ? calendarGroupByDay
              : topbarConfig.toggle?.id === 'current-invoices'
                ? cardsCurrentInvoices
                : false
          }
          onToggleChange={handleTopbarToggle}
          onOpenSidebar={() => {
            if (window.innerWidth < 1024) {
              setIsMobileDrawerOpen(true);
            } else {
              toggleSidebarCollapsed();
            }
          }}
          onOpenProfile={() => setIsProfileModalOpen(true)}
          onEdit={
            activeCardDetail?.actions.canEdit ? activeCardDetail.actions.onEditCard : undefined
          }
          onBack={activeCardDetail?.actions.onBack}
          isSidebarCollapsed={isSidebarCollapsed}
          member={currentMember}
        />
      </header>

      {/* =========================================================
          CORPO PRINCIPAL: SIDEBAR + CONTEÚDO
         ========================================================= */}
      <div className="flex-1 flex w-full min-h-0">
        {/* SIDEBAR DESKTOP (totalmente oculta no detalhe do cartão; volta com o botão Voltar) */}
        {!activeCardDetail && (
        <aside
          data-collapsed={isSidebarCollapsed ? 'true' : 'false'}
          className={`hidden lg:flex flex-col shrink-0 h-full mf-sidebar mf-sidebar-shell z-30 ${
            isSidebarCollapsed ? 'w-[4rem]' : 'w-52'
          }`}
        >
        <div className="flex flex-col justify-between h-full overflow-y-auto overflow-x-hidden p-2">
          <div className="space-y-4 w-full">

            {/* Navegação Agrupada */}
            <div className="space-y-4 w-full">
              <nav className="space-y-1.5 w-full">
                {mainNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <div key={item.id} className="relative group w-full">
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        title={isSidebarCollapsed ? item.label : undefined}
                        className={`w-full py-2 pl-[14px] pr-3 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                          active
                            ? 'bg-slate-200/70 dark:bg-white/10 text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <span className="w-5 h-5 flex items-center justify-center shrink-0 relative">
                          <Icon
                            size={16}
                            className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                          />
                          {isSidebarCollapsed && item.badge && (
                            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#D94332] animate-pulse" />
                          )}
                        </span>
                        <span className="mf-sidebar-label flex-1 text-left">
                          <span>{item.label}</span>
                        </span>
                        {!isSidebarCollapsed && item.badge && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D94332] on-vivid text-white shrink-0">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </div>
                  );
                })}
              </nav>

              <div>
                <div className="h-6 flex items-center px-[14px] relative">
                  <div
                    className={`absolute left-[14px] top-1/2 -translate-y-1/2 h-px bg-slate-300/60 dark:bg-white/10 w-5 transition-opacity duration-200 pointer-events-none ${
                      isSidebarCollapsed ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap transition-opacity duration-200 ${
                      isSidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    Planejar
                  </span>
                </div>
                <nav className="space-y-1.5 w-full">
                  {planNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          title={isSidebarCollapsed ? item.label : undefined}
                          className={`w-full py-2 pl-[14px] pr-3 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-200/70 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="w-5 h-5 flex items-center justify-center shrink-0">
                            <Icon
                              size={16}
                              className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                            />
                          </span>
                          <span className="mf-sidebar-label text-left">
                            <span>{item.label}</span>
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div>
                <div className="h-6 flex items-center px-[14px] relative">
                  <div
                    className={`absolute left-[14px] top-1/2 -translate-y-1/2 h-px bg-slate-300/60 dark:bg-white/10 w-5 transition-opacity duration-200 pointer-events-none ${
                      isSidebarCollapsed ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap transition-opacity duration-200 ${
                      isSidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    Analisar
                  </span>
                </div>
                <nav className="space-y-1.5 w-full">
                  {analysisNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          title={isSidebarCollapsed ? item.label : undefined}
                          className={`w-full py-2 pl-[14px] pr-3 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-200/70 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="w-5 h-5 flex items-center justify-center shrink-0">
                            <Icon
                              size={16}
                              className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                            />
                          </span>
                          <span className="mf-sidebar-label text-left">
                            <span>{item.label}</span>
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </nav>
              </div>

              {systemNavItems.length > 0 && <div>
                <div className="h-6 flex items-center px-[14px] relative">
                  <div
                    className={`absolute left-[14px] top-1/2 -translate-y-1/2 h-px bg-slate-300/60 dark:bg-white/10 w-5 transition-opacity duration-200 pointer-events-none ${
                      isSidebarCollapsed ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap transition-opacity duration-200 ${
                      isSidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    Configurar
                  </span>
                </div>
                <nav className="space-y-1.5 w-full">
                  {systemNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          title={isSidebarCollapsed ? item.label : undefined}
                          className={`w-full py-2 pl-[14px] pr-3 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            active
                              ? 'bg-slate-200/70 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <span className="w-5 h-5 flex items-center justify-center shrink-0">
                            <Icon
                              size={16}
                              className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                            />
                          </span>
                          <span className="mf-sidebar-label text-left">
                            <span>{item.label}</span>
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </nav>
              </div>}

              {/* Seção Tema */}
              <div>
                <div className="h-6 flex items-center px-[14px] relative">
                  <div
                    className={`absolute left-[14px] top-1/2 -translate-y-1/2 h-px bg-slate-300/60 dark:bg-white/10 w-5 transition-opacity duration-200 pointer-events-none ${
                      isSidebarCollapsed ? 'opacity-100' : 'opacity-0'
                    }`}
                  />
                  <span
                    className={`text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap transition-opacity duration-200 ${
                      isSidebarCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100'
                    }`}
                  >
                    Tema
                  </span>
                </div>
                <div className="relative group w-full">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    title={isSidebarCollapsed ? (theme === 'dark' ? 'Modo claro' : 'Modo escuro') : 'Alternar tema do sistema'}
                    className="w-full py-2 pl-[14px] pr-3 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer text-slate-600 dark:text-slate-400 hover:bg-slate-200/50 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                  >
                    <span className="w-5 h-5 flex items-center justify-center shrink-0">
                      {theme === 'dark' ? (
                        <Sun size={16} className="text-slate-500 dark:text-slate-400" />
                      ) : (
                        <Moon size={16} className="text-slate-500 dark:text-slate-400" />
                      )}
                    </span>
                    <span className="mf-sidebar-label text-left">
                      <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

        </div>
      </aside>
        )}

      {/* =========================================================
          CONTEÚDO PRINCIPAL
         ========================================================= */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 max-w-full overflow-x-hidden overflow-y-auto pb-20 lg:pb-8">

        {/* Área Principal com Transição Suave de Slide (.animate-screen-slide) */}
        <main className="px-3 sm:px-6 pt-4 flex-1 w-full min-w-0">
          <div key={activeTab} className="animate-screen-slide">
            {activeTab === 'dashboard' && (
              <DashboardView
                workspace={workspace}
                selectedMonth={selectedMonth}
                viewFilter={viewFilter}
                dateFilterMode={dateFilterMode}
                sessionRole={session.role}
                includeOverdraftInTotals={includeOverdraftInTotals}
                layout={dashboardLayout}
                privateMode={privateMode}
                onTogglePrivateMode={togglePrivateMode}
                openBalanceDetailTrigger={balanceDetailTrigger}
                balancePrefs={balancePrefs}
                onOpenNewTx={handleOpenNewTx}
                onEditTx={handleOpenEditTx}
                onDuplicateTx={handleOpenDuplicateTx}
                onDeleteTx={setTxToDelete}
                onToggleTxStatus={handleToggleTxStatus}
                onNavigateTab={(tab) => {
                  const [target, subTab] = tab.split(':');
                  if (target === 'transactions' && subTab) setTxSubTab(subTab as TxSubTab);
                  setActiveTab(target);
                }}
              />
            )}

            {activeTab === 'transactions' && (
              <TransactionsView
                workspace={workspace}
                selectedMonth={selectedMonth}
                viewFilter={viewFilter}
                dateFilterMode={dateFilterMode}
                sessionRole={session.role}
                initialAccountFilter={selectedAccountFilterForTx}
                onClearAccountFilter={() => setSelectedAccountFilterForTx('all')}
                typeFilter={txSubTab}
                statementPrefs={statementPrefs}
                showStatementEvolution={showStatementEvolution}
                onTypeFilterChange={setTxSubTab}
                searchQuery={accountSearchQuery}
                sortMode={txSortMode}
                toggleFiltersTrigger={txFiltersTrigger}
                exportTrigger={txExportTrigger}
                onOpenNewTx={handleOpenNewTx}
                onEditTx={handleOpenEditTx}
                onDuplicateTx={handleOpenDuplicateTx}
                onDeleteTx={setTxToDelete}
                onToggleTxStatus={handleToggleTxStatus}
              />
            )}

            {activeTab === 'cards' && (
              <CreditCardsView
                workspace={workspace}
                selectedMonth={selectedMonth}
                sessionRole={session.role}
                onSaveCard={handleSaveCard}
                onDeleteCard={handleDeleteCard}
                onRecordInvoicePayment={handleRecordInvoicePayment}
                onDeleteInvoicePayment={handleDeleteInvoicePayment}
                onOpenNewCardExpense={(cardId) =>
                  handleOpenNewTx('expense', 'credit_card', undefined, undefined, cardId)
                }
                onEditTx={handleOpenEditTx}
                onDuplicateTx={handleOpenDuplicateTx}
                onDeleteTx={setTxToDelete}
                onSaveNewTransactions={handleSaveNewTransactions}
                onChangeMonth={setSelectedMonth}
                onUpdateCreditCardMonths={handleUpdateCreditCardMonths}
                openNewCardTrigger={triggerOpenNewCard}
                openRefundTrigger={triggerOpenRefund}
                showArchivedTrigger={triggerArchivedCards}
                openHistoryTrigger={triggerCardHistory}
                openEvolutionTrigger={triggerCardEvolution}
                simpleList={cardsSimpleList}
                currentInvoices={cardsCurrentInvoices}
                onUpdateTransactions={(updated) => {
                  const byId = new Map(updated.map((tx) => [tx.id, tx]));
                  const ok = persistWorkspace({
                    ...workspace,
                    transactions: workspace.transactions.map((tx) => byId.get(tx.id) || tx),
                  });
                  if (ok !== false) {
                    setToast({
                      message: `${updated.length} ${updated.length === 1 ? 'lançamento movido' : 'lançamentos movidos'} para a próxima fatura.`,
                      type: 'success',
                    });
                  }
                  return ok;
                }}
                onActiveCardDetailChange={(card, actions) => {
                  if (card && actions) {
                    setActiveCardDetail({ card, actions });
                  } else {
                    setActiveCardDetail(null);
                  }
                }}
              />
            )}

            {activeTab === 'accounts' && (
              <AccountsView
                workspace={workspace}
                selectedMonth={selectedMonth}
                openCreateTrigger={triggerOpenNewAccount}
                onResetCreateTrigger={() => setTriggerOpenNewAccount(0)}
                sessionRole={session.role}
                searchQuery={accountSearchQuery}
                filterInvestmentsOnly={filterInvestmentsOnly}
                sortMode={accountSortMode}
                includeOverdraftInTotals={includeOverdraftInTotals}
                activeTabOverride={accountsTabOverride}
                onClearSearch={() => setAccountSearchQuery('')}
                onSaveAccount={handleSaveAccount}
                onDeleteAccount={handleDeleteAccount}
                onOpenTransferModal={() => handleOpenNewTx('transfer')}
                onAdjustBalance={handleAdjustAccountBalance}
                onResetMonthBalance={handleResetAccountMonthBalance}
                onArchiveAccount={handleArchiveAccount}
                onSetDefaultAccount={handleSetDefaultAccount}
                onReorderAccounts={handleReorderAccounts}
                onOpenNewTxForAccount={(accId, type) =>
                  handleOpenNewTx(type || 'expense', 'account', accId)
                }
                onEditTx={handleOpenEditTx}
                onToggleTxStatus={handleToggleTxStatus}
                onDeleteTx={setTxToDelete}
                onNavigateToTransactions={(accId) => {
                  setSelectedAccountFilterForTx(accId);
                  setActiveTab('transactions');
                }}
              />
            )}

            {activeTab === 'budgets' && (
              <BudgetsView
                workspace={workspace}
                selectedMonth={selectedMonth}
                dateFilterMode={dateFilterMode}
                sessionRole={session.role}
                onSaveBudget={handleSaveBudget}
                onDeleteBudget={handleDeleteBudget}
                onEditTx={handleOpenEditTx}
              />
            )}

            {activeTab === 'goals' && (
              <GoalsView
                workspace={workspace}
                sessionRole={session.role}
                onSaveGoal={handleSaveGoal}
                onDeleteGoal={handleDeleteGoal}
              />
            )}

            {activeTab === 'calendar' && (
              <CalendarView
                workspace={workspace}
                selectedMonth={selectedMonth}
                sessionRole={session.role}
                viewFilter={viewFilter}
                dateReference={calendarDateReference}
                groupByDay={calendarGroupByDay}
                considerIgnoredInTotals={calendarConsiderIgnoredInTotals}
                groupCardExpenses={calendarGroupCardExpenses}
                onOpenNewTx={handleOpenNewTx}
                onEditTx={handleOpenEditTx}
              />
            )}

            {activeTab === 'categories' && (
              <CategoriesView
                workspace={workspace}
                onSaveCategory={handleSaveCategory}
                onDeleteCategory={handleDeleteCategory}
                onSaveTag={handleSaveTag}
                onDeleteTag={handleDeleteTag}
                onSaveAccountCategory={handleSaveAccountCategory}
                onDeleteAccountCategory={handleDeleteAccountCategory}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                cloudConnected={cloudConnected}
                workspace={workspace}
                userName={meMember.name}
                onSaveName={async (name) => {
                  const { error } = await supabase.auth.updateUser({ data: { name } });
                  if (error) throw error;
                  const synchronized = await persistWorkspace({
                    ...workspace,
                    members: [{ ...meMember, name, role: 'me' }],
                  });
                  setSession((current) => current ? { ...current, name } : current);
                  if (!synchronized) throw new Error('Nome salvo neste navegador, mas a sincronização falhou. Tente novamente.');
                }}
                onImport={async (file) => {
                  const restored = await importLegacyBackup(file);
                  setWorkspace(withIssuerColors(restored));
                  setCloudConnected(true);
                  return restored;
                }}
              />
            )}

          </div>
        </main>
      </div>
    </div>

      {/* =========================================================
          GAVETA LATERAL ESQUERDA MOBILE (Navigation Drawer)
         ========================================================= */}
      {isMobileDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 modal-backdrop flex"
          onClick={() => setIsMobileDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[82vw] h-full bg-white dark:bg-[var(--bg-elevated)] border-r border-slate-200 dark:border-slate-700/80 p-4 flex flex-col justify-between overflow-y-auto animate-drawer-right shadow-2xl rounded-r-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              {/* Header do Usuário na Gaveta */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="mf-icon w-10 h-10 rounded-full on-vivid text-white flex items-center justify-center font-extrabold text-sm shrink-0"
                    style={{ backgroundColor: currentMember.avatarColor }}
                  >
                    {currentMember.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {currentMember.name}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {session.email}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg bg-slate-100 dark:bg-white/5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>


              {/* Links de Navegação */}
              <nav className="space-y-1">
                {[...mainNavItems, ...planNavItems, ...analysisNavItems, ...systemNavItems].map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setIsMobileDrawerOpen(false);
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#1877F2] on-vivid text-white shadow-sm'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <Icon
                          size={17}
                          className={active ? 'on-vivid text-white' : 'text-slate-500 dark:text-slate-400'}
                        />
                        <span>{item.label}</span>
                      </div>
                      {'badge' in item && typeof item.badge === 'number' && item.badge > 0 ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D94332] on-vivid text-white">
                          {item.badge}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </nav>
            </div>

            {/* Rodapé Gaveta Mobile: Tema Dark/Light + Sair */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  {theme === 'dark' ? (
                    <Sun size={15} className="text-[#F0B400]" />
                  ) : (
                    <Moon size={15} className="text-[#1877F2]" />
                  )}
                  <span>Tema do sistema:</span>
                </span>
                <span className="text-slate-900 dark:text-white font-extrabold">
                  {theme === 'dark' ? 'Modo Escuro' : 'Modo Claro'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#D94332]/15 text-[#D94332] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut size={15} />
                <span>Sair da conta</span>
              </button>
            </div>
          </div>
        </div>
      )}



      {/* Modal "Meu perfil" (o mesmo em todas as seções) */}
      <ProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
        member={currentMember}
        email={session.email}
        theme={theme}
        onToggleTheme={toggleTheme}
        onLogout={handleLogout}
      />

      {/* Modal Principal de Criação / Edição / Duplicação de Lançamento */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setEditingTx(null);
          setDuplicatingTx(null);
          setTxModalInitialAccountId(undefined);
          setTxModalInitialDate(undefined);
        }}
        initialType={txModalInitialType}
        initialPaymentMethod={txModalInitialPaymentMethod}
        initialAccountId={txModalInitialAccountId}
        initialCardId={txModalInitialCardId}
        initialDate={txModalInitialDate}
        editingTransaction={editingTx}
        duplicatingTransaction={duplicatingTx}
        accounts={workspace.accounts}
        cards={workspace.cards}
        cardMonths={workspace.creditCardMonths || []}
        categories={workspace.categories}
        tags={workspace.tags}
        members={workspace.members}
        sessionRole={session.role}
        onSaveNew={handleSaveNewTransactions}
        onSaveEdit={handleSaveEditedTransaction}
        onSaveCategory={handleSaveCategory}
      />

      {/* Modal de Exclusão de Lançamento (com as 3 opções de série/parcela) */}
      <DeleteTransactionModal
        isOpen={Boolean(txToDelete)}
        onClose={() => setTxToDelete(null)}
        transaction={txToDelete}
        onConfirmDelete={handleConfirmDeleteTransaction}
      />

      {/* Modais das Opções do Topbar (Canva Imagem 2 / Minhas Finanças) */}
      <InvestmentEvolutionModal
        isOpen={isInvestmentEvolutionModalOpen}
        onClose={() => setIsInvestmentEvolutionModalOpen(false)}
        workspace={workspace}
        selectedMonth={selectedMonth}
      />

      <CategoryEvolutionModal
        isOpen={isCategoryEvolutionModalOpen}
        onClose={() => setIsCategoryEvolutionModalOpen(false)}
        workspace={workspace}
        selectedMonth={selectedMonth}
      />

      <BalanceSettingsModal
        isOpen={isBalanceSettingsOpen}
        onClose={() => setIsBalanceSettingsOpen(false)}
        prefs={balancePrefs}
        hasBudgets={(workspace.budgets || []).length > 0}
        onSave={(next) => {
          setBalancePrefs(next);
          saveBalancePrefs(next);
          setToast({ message: 'Saldo configurado.', type: 'success' });
        }}
      />

      <StatementSettingsModal
        isOpen={isStatementSettingsOpen}
        onClose={() => setIsStatementSettingsOpen(false)}
        prefs={statementPrefs}
        onSave={(next) => {
          setStatementPrefs(next);
          saveStatementPrefs(next);
          setToast({ message: 'Extrato configurado.', type: 'success' });
        }}
      />

      <StatisticsModal
        isOpen={isStatisticsOpen}
        onClose={() => setIsStatisticsOpen(false)}
        workspace={workspace}
        viewFilter={viewFilter}
        selectedMonth={selectedMonth}
      />

      <ChangeCategoriesModal
        isOpen={isChangeCategoriesOpen}
        onClose={() => setIsChangeCategoriesOpen(false)}
        workspace={workspace}
        type={txSubTab === 'income' ? 'income' : 'expense'}
        selectedMonth={selectedMonth}
        dateFilterMode={dateFilterMode}
        onApply={(ids, categoryId, subcategoryId) => {
          const idSet = new Set(ids);
          const ok = persistWorkspace({
            ...workspace,
            transactions: workspace.transactions.map((tx) =>
              idSet.has(tx.id) ? { ...tx, categoryId, subcategoryId } : tx
            ),
          });
          if (ok !== false) {
            setToast({
              message: `${ids.length} ${ids.length === 1 ? 'lançamento alterado' : 'lançamentos alterados'}.`,
              type: 'success',
            });
          }
        }}
      />

      <BalanceProjectionModal
        isOpen={isProjectionOpen}
        onClose={() => setIsProjectionOpen(false)}
        workspace={workspace}
        selectedMonth={selectedMonth}
        viewFilter={viewFilter}
        dateFilterMode={dateFilterMode}
        includeOverdraftInTotals={includeOverdraftInTotals}
      />

      <DashboardLayoutModal
        isOpen={isDashboardLayoutOpen}
        onClose={() => setIsDashboardLayoutOpen(false)}
        layout={dashboardLayout}
        onSave={(next) => {
          setDashboardLayout(next);
          saveDashboardLayout(next);
          setToast({ message: 'Resumo atualizado!', type: 'success' });
        }}
      />

      <CalculatorModal
        isOpen={isCalculatorModalOpen}
        onClose={() => setIsCalculatorModalOpen(false)}
      />

      <LegendModal
        isOpen={isLegendModalOpen}
        onClose={() => setIsLegendModalOpen(false)}
      />

      <ReorderCardsModal
        isOpen={isReorderCardsOpen}
        onClose={() => setIsReorderCardsOpen(false)}
        cards={workspace.cards}
        onSave={(cards) => {
          if (persistWorkspace({ ...workspace, cards }) !== false) {
            setToast({ message: 'Ordem dos cartões salva.', type: 'success' });
          }
        }}
      />

      <ReorderAccountsModal
        isOpen={isReorderModalOpen}
        onClose={() => setIsReorderModalOpen(false)}
        accounts={workspace.accounts}
        onSaveOrder={handleReorderAccounts}
      />
    </div>
  );
}

export default App;
