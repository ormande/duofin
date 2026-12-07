import React, { useState, useEffect, useCallback } from 'react';
import { format, addMonths, subMonths, parseISO } from 'date-fns';
import {
  AccountCategory,
  BankAccount,
  Budget,
  Category,
  CoupleMember,
  CreditCard,
  CreditCardMonth,
  FinancialGoal,
  GlobalViewFilter,
  InvoicePayment,
  MovementApproval,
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
} from './lib/financeUtils';
import { AuthScreen } from './components/AuthScreen';
import { LocalBackupButton } from './components/LocalBackupButton';
import { DashboardView } from './components/DashboardView';
import { TransactionsView } from './components/TransactionsView';
import { CreditCardsView, CardDetailActions } from './components/CreditCardsView';
import { CardBrandLogo } from './components/ui/CardBrandLogo';
import { AccountsView } from './components/AccountsView';
import { CategoriesView } from './components/CategoriesView';
import { BudgetsView } from './components/BudgetsView';
import { GoalsView } from './components/GoalsView';
import { CoupleSettingsView } from './components/CoupleSettingsView';
import { ApprovalsView } from './components/ApprovalsView';
import { CalendarView } from './components/CalendarView';
import { TransactionModal } from './components/TransactionModal';
import { DeleteTransactionModal } from './components/DeleteTransactionModal';
import { CalculatorModal } from './components/CalculatorModal';
import { LegendModal } from './components/LegendModal';
import { InvestmentEvolutionModal } from './components/InvestmentEvolutionModal';
import { CategoryEvolutionModal } from './components/CategoryEvolutionModal';
import { ReorderAccountsModal } from './components/ReorderAccountsModal';
import { GroupAccountsModal } from './components/GroupAccountsModal';
import { AppCheckbox } from './components/ui/AppCheckbox';
import { AppSwitch } from './components/ui/AppSwitch';
import { Topbar, TopbarMenuContext } from './components/Topbar';
import { ProfileModal } from './components/ProfileModal';
import { getTopbarConfig, TxSubTab } from './lib/topbarConfig';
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
  KeyRound,
  Copy,
  Check,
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
      setActiveCardDetail(null);
    }
  }, [activeTab, triggerOpenNewAccount, triggerOpenNewCard, triggerOpenRefund]);

  // A busca da topbar pertence à seção atual: limpa ao trocar de aba
  useEffect(() => {
    setAccountSearchQuery('');
  }, [activeTab]);

  // Filtros rápidos e configurações de visualização de Contas (Imagem 2)
  const [filterInvestmentsOnly, setFilterInvestmentsOnly] = useState(false);
  const [includeOverdraftInTotals, setIncludeOverdraftInTotals] = useState(false);
  const [accountSortMode, setAccountSortMode] = useState<
    'custom' | 'alpha' | 'highest_balance' | 'lowest_balance'
  >('custom');

  // Modais acionados pelo Menu de Opções
  const [isGroupModalOpen, setIsGroupModalOpen] = useState(false);
  const [isInvestmentEvolutionModalOpen, setIsInvestmentEvolutionModalOpen] = useState(false);
  const [isCategoryEvolutionModalOpen, setIsCategoryEvolutionModalOpen] = useState(false);
  const [isCalculatorModalOpen, setIsCalculatorModalOpen] = useState(false);
  const [isLegendModalOpen, setIsLegendModalOpen] = useState(false);
  const [isReorderModalOpen, setIsReorderModalOpen] = useState(false);

  // Mobile Left Navigation Drawer & FAB Speed Dial
  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [copiedTokenBadge, setCopiedTokenBadge] = useState(false);

  // Floating Toast Notification
  const [toast, setToast] = useState<{
    message: string;
    type: 'success' | 'info' | 'warning';
  } | null>(null);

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
    setWorkspace(res.data);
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

  const persistWorkspace = useCallback(async (nextData: WorkspaceData) => {
    setWorkspace(nextData);
    const ok = await saveWorkspaceToCloudAndLocal(nextData);
    setCloudConnected(ok);
    if (!ok) setToast({ message: 'Salvo neste navegador, mas a sincronização falhou.', type: 'warning' });
  }, []);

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
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || {
    id: 'member-partner',
    name: 'Membro 2',
    role: 'partner' as const,
    avatarColor: '#EC4899',
    email: '',
    isRegistered: false,
  };

  const isMeRegistered = Boolean(meMember.isRegistered);
  const isPartnerRegistered = false;

  // Garantir que viewFilter nunca fique preso no escopo privado do outro parceiro
  useEffect(() => {
    if (session && viewFilter !== 'all' && viewFilter !== session.role) {
      setViewFilter('all');
    }
  }, [session, viewFilter]);

  // Helper: Checa se uma transação é do casal / compartilhada
  const isCoupleMovement = (tx: Partial<Transaction>) => {
    if (tx.responsibility === 'split') return true;
    if (tx.accountId) {
      const acc = workspace.accounts.find((a) => a.id === tx.accountId);
      if (acc && acc.owner === 'both') return true;
    }
    if (tx.cardId) {
      const card = workspace.cards.find((c) => c.id === tx.cardId);
      if (card && card.owner === 'both') return true;
    }
    return false;
  };

  // =========================================================================
  // CRUD HANDLERS: TRANSACTIONS COM SISTEMA DE APROVAÇÕES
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
    if (!session) return;
    const isShared = newItems.some(isCoupleMovement);

    // Se for movimentação do casal e ambos estiverem cadastrados, envia para aprovação
    if (isShared && isMeRegistered && isPartnerRegistered) {
      const otherRole = session.role === 'me' ? 'partner' : 'me';
      const otherName = otherRole === 'me' ? meMember.name : partnerMember.name;

      const newApproval: MovementApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        action: 'create',
        targetType: 'transaction',
        requestedBy: session.role,
        createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
        status: 'pending',
        description: `${
          newItems[0].type === 'expense' ? 'Despesa' : 'Receita'
        } do Casal: ${newItems[0].description} (${formatCurrency(newItems[0].amount)})`,
        amount: newItems[0].amount,
        payload: newItems,
      };

      persistWorkspace({
        ...workspace,
        approvals: [newApproval, ...(workspace.approvals || [])],
      });

      setToast({
        message: `Movimentação enviada para aprovação de ${otherName} na aba 'Aprovações'!`,
        type: 'info',
      });
      return;
    }

    persistWorkspace({
      ...workspace,
      transactions: [...newItems, ...workspace.transactions],
    });
    setToast({
      message: 'Lançamento salvo com sucesso!',
      type: 'success',
    });
  };

  const handleSaveEditedTransaction = (
    originalTx: Transaction,
    updatedFields: Partial<Transaction>,
    scope: SeriesEditScope
  ) => {
    if (!session) return;
    const isShared = isCoupleMovement(originalTx) || isCoupleMovement(updatedFields);

    if (isShared && isMeRegistered && isPartnerRegistered) {
      const otherRole = session.role === 'me' ? 'partner' : 'me';
      const otherName = otherRole === 'me' ? meMember.name : partnerMember.name;

      const newApproval: MovementApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        action: 'edit',
        targetType: 'transaction',
        requestedBy: session.role,
        createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
        status: 'pending',
        description: `Edição em conta do casal: ${originalTx.description} (${formatCurrency(
          updatedFields.amount ?? originalTx.amount
        )})`,
        amount: updatedFields.amount ?? originalTx.amount,
        payload: { originalTx, updatedFields, scope },
        originalPayload: originalTx,
      };

      persistWorkspace({
        ...workspace,
        approvals: [newApproval, ...(workspace.approvals || [])],
      });

      setToast({
        message: `Alteração compartilhada enviada para aprovação de ${otherName}!`,
        type: 'info',
      });
      return;
    }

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

    persistWorkspace({
      ...workspace,
      transactions: nextTransactions,
    });
    setToast({ message: 'Lançamento atualizado com sucesso!', type: 'success' });
  };

  const handleConfirmDeleteTransaction = (
    targetTx: Transaction,
    scope: SeriesDeleteScope
  ) => {
    if (!session) return;
    const isShared = isCoupleMovement(targetTx);

    if (isShared && isMeRegistered && isPartnerRegistered) {
      const otherRole = session.role === 'me' ? 'partner' : 'me';
      const otherName = otherRole === 'me' ? meMember.name : partnerMember.name;

      const newApproval: MovementApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        action: 'delete',
        targetType: 'transaction',
        requestedBy: session.role,
        createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
        status: 'pending',
        description: `Exclusão de conta do casal: ${targetTx.description} (${formatCurrency(
          targetTx.amount
        )})`,
        amount: targetTx.amount,
        payload: { targetTx, scope },
        originalPayload: targetTx,
      };

      persistWorkspace({
        ...workspace,
        approvals: [newApproval, ...(workspace.approvals || [])],
      });

      setToast({
        message: `Pedido de exclusão enviado para aprovação de ${otherName}!`,
        type: 'info',
      });
      return;
    }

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
  // APPROVAL ACTIONS (Aprovar / Recusar / Cancelar — Inclui Partner Join!)
  // =========================================================================

  const handleApproveMovement = (approval: MovementApproval) => {
    if (!session) return;
    let nextTransactions = [...workspace.transactions];
    let nextAccounts = [...workspace.accounts];
    let nextMembers = [...workspace.members];
    let nextRegisteredUsers = [...(workspace.registeredUsers || [])];

    if (approval.targetType === 'partner_join') {
      // Aprovar entrada do 2º parceiro na sala!
      nextMembers = nextMembers.map((m) =>
        m.role === 'partner'
          ? {
              ...m,
              name: approval.payload?.name || m.name,
              email: approval.payload?.email || m.email,
              avatarColor: approval.payload?.avatarColor || m.avatarColor,
              isRegistered: true,
            }
          : m
      );
      nextRegisteredUsers = nextRegisteredUsers.map((u) =>
        u.role === 'partner' ? { ...u, status: 'approved' as const } : u
      );
    } else if (approval.targetType === 'transaction') {
      if (approval.action === 'create') {
        const payloadList = Array.isArray(approval.payload)
          ? approval.payload
          : [approval.payload];
        nextTransactions = [...payloadList, ...nextTransactions];
      } else if (approval.action === 'edit') {
        const { originalTx, updatedFields } = approval.payload;
        nextTransactions = nextTransactions.map((item) => {
          if (item.id === originalTx.id) {
            return { ...item, ...updatedFields };
          }
          return item;
        });
      } else if (approval.action === 'delete') {
        const { targetTx } = approval.payload;
        nextTransactions = nextTransactions.filter((item) => item.id !== targetTx.id);
      }
    } else if (approval.targetType === 'account') {
      if (approval.action === 'create') {
        nextAccounts = [...nextAccounts, approval.payload];
      } else if (approval.action === 'edit') {
        nextAccounts = nextAccounts.map((a) =>
          a.id === approval.payload.id ? approval.payload : a
        );
      } else if (approval.action === 'delete') {
        nextAccounts = nextAccounts.filter((a) => a.id !== approval.payload.id);
      }
    }

    const updatedApprovals = (workspace.approvals || []).map((a) =>
      a.id === approval.id
        ? {
            ...a,
            status: 'approved' as const,
            reviewedAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
            reviewedBy: session.role,
          }
        : a
    );

    persistWorkspace({
      ...workspace,
      members: nextMembers,
      registeredUsers: nextRegisteredUsers,
      transactions: nextTransactions,
      accounts: nextAccounts,
      approvals: updatedApprovals,
    });

    setToast({
      message:
        approval.targetType === 'partner_join'
          ? 'Acesso do seu par aprovado! Agora vocês compartilham a sala.'
          : 'Movimentação aprovada e lançada no sistema!',
      type: 'success',
    });
  };

  const handleRejectMovement = (approval: MovementApproval) => {
    if (!session) return;
    const updatedApprovals = (workspace.approvals || []).map((a) =>
      a.id === approval.id
        ? {
            ...a,
            status: 'rejected' as const,
            reviewedAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
            reviewedBy: session.role,
          }
        : a
    );

    let nextRegisteredUsers = [...(workspace.registeredUsers || [])];
    if (approval.targetType === 'partner_join') {
      nextRegisteredUsers = nextRegisteredUsers.filter((u) => u.role !== 'partner');
    }

    persistWorkspace({
      ...workspace,
      registeredUsers: nextRegisteredUsers,
      approvals: updatedApprovals,
    });

    setToast({
      message: 'Solicitação recusada.',
      type: 'warning',
    });
  };

  const handleCancelMovement = (approvalId: string) => {
    const updatedApprovals = (workspace.approvals || []).filter(
      (a) => a.id !== approvalId
    );
    persistWorkspace({
      ...workspace,
      approvals: updatedApprovals,
    });
    setToast({
      message: 'Solicitação cancelada.',
      type: 'info',
    });
  };

  // =========================================================================
  // CRUD HANDLERS: ACCOUNTS, CARDS, CATEGORIES, TAGS, BUDGETS, GOALS, MEMBERS
  // =========================================================================

  const handleSaveAccount = (account: BankAccount, isEdit: boolean) => {
    if (account.owner === 'both' && isMeRegistered && isPartnerRegistered && session) {
      const otherRole = session.role === 'me' ? 'partner' : 'me';
      const otherName = otherRole === 'me' ? meMember.name : partnerMember.name;

      const newApproval: MovementApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        action: isEdit ? 'edit' : 'create',
        targetType: 'account',
        requestedBy: session.role,
        createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
        status: 'pending',
        description: `${isEdit ? 'Edição' : 'Criação'} de Conta Conjunta: ${
          account.name
        }`,
        payload: account,
      };

      persistWorkspace({
        ...workspace,
        approvals: [newApproval, ...(workspace.approvals || [])],
      });

      setToast({
        message: `Alteração na conta conjunta enviada para aprovação de ${otherName}!`,
        type: 'info',
      });
      return;
    }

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
      workspace.accountMonthBalances || []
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
    if (
      acc &&
      acc.owner === 'both' &&
      isMeRegistered &&
      isPartnerRegistered &&
      session
    ) {
      const otherRole = session.role === 'me' ? 'partner' : 'me';
      const otherName = otherRole === 'me' ? meMember.name : partnerMember.name;

      const newApproval: MovementApproval = {
        id: `appr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        action: 'delete',
        targetType: 'account',
        requestedBy: session.role,
        createdAt: format(new Date(), 'yyyy-MM-dd HH:mm'),
        status: 'pending',
        description: `Exclusão da Conta Conjunta: ${acc.name}`,
        payload: acc,
      };

      persistWorkspace({
        ...workspace,
        approvals: [newApproval, ...(workspace.approvals || [])],
      });

      setToast({
        message: `Pedido de exclusão de conta conjunta enviado para aprovação de ${otherName}!`,
        type: 'info',
      });
      return;
    }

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

  const handleSaveInvoicePayment = (payment: InvoicePayment, isEdit: boolean) => {
    const next = isEdit
      ? workspace.invoicePayments.map((p) => (p.id === payment.id ? payment : p))
      : [payment, ...workspace.invoicePayments];
    persistWorkspace({ ...workspace, invoicePayments: next });
    setToast({ message: 'Pagamento de fatura registrado!', type: 'success' });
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
    persistWorkspace({ ...workspace, goals: next });
    setToast({ message: 'Objetivo salvo!', type: 'success' });
  };

  const handleDeleteGoal = (goalId: string) => {
    persistWorkspace({
      ...workspace,
      goals: workspace.goals.filter((g) => g.id !== goalId),
    });
    setToast({ message: 'Objetivo removido!', type: 'success' });
  };

  const handleSaveMembers = (members: CoupleMember[]) => {
    persistWorkspace({ ...workspace, members });
    setToast({ message: 'Perfis do casal atualizados!', type: 'success' });
  };

  const handleUpdateRoomToken = (newToken: string) => {
    persistWorkspace({ ...workspace, roomToken: newToken });
    setToast({ message: `Novo Token da Sala gerado: ${newToken}`, type: 'info' });
  };

  const handleResetToClean = () => {
    if (
      window.confirm(
        'Tem certeza que deseja ZERAR todo o banco de dados? Todas as contas, movimentações, cartões, metas e orçamentos serão limpos para você começar do zero.'
      )
    ) {
      const cleanSeed = getInitialSeedData();
      cleanSeed.members = workspace.members;
      cleanSeed.roomToken = workspace.roomToken;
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

  // Tela de Espera para o 2º Parceiro enquanto o Anfitrião não aprova o Token
  if (
    session.role === 'partner' &&
    session.joinStatus === 'pending_approval' &&
    !isPartnerRegistered
  ) {
    return (
      <div className="min-h-screen mf-canvas flex items-center justify-center p-4">
        <div className="mf-card max-w-md w-full p-7 text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center mx-auto">
            <Clock size={30} />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-extrabold text-white">
              Aguardando Aprovação do Anfitrião
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Seu cadastro com o Token da Sala foi enviado! Peça para{' '}
              <strong className="text-white">{meMember.name}</strong> abrir a aba{' '}
              <strong className="text-[#1877F2]">Aprovações</strong> ou{' '}
              <strong className="text-[#1877F2]">Casal & Token</strong> e aprovar sua entrada.
            </p>
          </div>

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={syncFromCloud}
              className="w-full py-3 rounded-xl btn-vivid-blue text-xs font-extrabold text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw size={15} />
              Já foi aprovado? Verificar agora
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut size={14} />
              Sair da conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentMember = session.role === 'partner' ? partnerMember : meMember;

  // Quantidade de aprovações pendentes
  const pendingApprovalsCount = (workspace.approvals || []).filter(
    (a) => a.status === 'pending'
  ).length;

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

  const systemNavItems: { id: string; label: string; icon: typeof Users }[] = [];

  const handleCopySidebarToken = () => {
    if (!workspace.roomToken) return;
    navigator.clipboard?.writeText(workspace.roomToken);
    setCopiedTokenBadge(true);
    setTimeout(() => setCopiedTokenBadge(false), 2000);
  };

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
      case 'group-accounts':
        setIsGroupModalOpen(true);
        break;
      case 'filter-investments':
        setFilterInvestmentsOnly((prev) => !prev);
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
  };

  const handleSwitchRole = () => {
    setIsProfileModalOpen(false);
  };

  return (
    <div className="h-screen overflow-hidden mf-canvas flex flex-col relative">
      <LocalBackupButton />
      <label className="fixed bottom-20 right-4 z-[100] rounded-xl bg-blue-600 px-4 py-3 text-sm font-bold text-white shadow-xl cursor-pointer hover:bg-blue-500">
        Importar backup
        <input type="file" accept=".json,application/json" className="hidden" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try {
            const restored = await importLegacyBackup(file);
            setWorkspace(restored);
            setCloudConnected(true);
            setToast({ message: `Backup importado: ${restored.accounts.length} contas e ${restored.transactions.length} transações.`, type: 'success' });
          } catch (error) {
            setToast({ message: error instanceof Error ? error.message : 'Falha ao importar backup.', type: 'warning' });
          }
          event.target.value = '';
        }} />
      </label>
      {/* Toast Notification Flutuante */}
      {toast && (
        <div className="fixed top-4 right-4 z-50 animate-modal-panel">
          <div
            className={`px-4 py-3 rounded-full shadow-xl flex items-center gap-2.5 text-xs font-bold border ${
              toast.type === 'success'
                ? 'bg-[#109868] text-white border-[#109868]'
                : toast.type === 'warning'
                ? 'bg-[#D94332] text-white border-[#D94332]'
                : 'bg-[#1877F2] text-white border-[#1877F2]'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 size={16} />
            ) : (
              <AlertCircle size={16} />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="ml-2 hover:opacity-75 cursor-pointer"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* =========================================================
          TOPBAR ÚNICA E DINÂMICA (muda conforme a seção — ver lib/topbarConfig.ts)
         ========================================================= */}
      <header className="shrink-0 relative top-0 z-40 mf-topbar px-3 sm:px-6 py-2.5 border-b border-slate-200/80 dark:border-white/10 backdrop-blur-md w-full">
        <Topbar
          config={topbarConfig}
          configKey={topbarKey}
          selectedMonth={selectedMonth}
          onChangeMonth={setSelectedMonth}
          searchQuery={accountSearchQuery}
          onSearchChange={setAccountSearchQuery}
          menu={topbarMenu}
          toggleChecked={topbarConfig.toggle?.id === 'calendar-group-day' ? calendarGroupByDay : false}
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
          brandSubtitle={meMember.name}
        />
      </header>

      {/* =========================================================
          CORPO PRINCIPAL: SIDEBAR + CONTEÚDO
         ========================================================= */}
      <div className="flex-1 flex w-full min-h-0">
        {/* SIDEBAR DESKTOP (totalmente oculta no detalhe do cartão; volta com o botão Voltar) */}
        {!activeCardDetail && (
        <aside
          className={`hidden lg:flex flex-col shrink-0 h-full mf-sidebar transition-all duration-300 z-30 ${
            isSidebarCollapsed ? 'w-20' : 'w-52'
          }`}
        >
        <div
          className={`flex flex-col justify-between h-full overflow-y-auto ${
            isSidebarCollapsed ? 'p-2.5 items-center' : 'p-3'
          }`}
        >
          <div className="space-y-4 w-full">
            {/* Badge Rápido do Token da Sala */}
            {workspace.roomToken &&
              (isSidebarCollapsed ? (
                <div className="relative group flex justify-center w-full">
                  <button
                    type="button"
                    onClick={handleCopySidebarToken}
                    className="w-10 h-10 rounded-full bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 text-[#1877F2] flex items-center justify-center cursor-pointer transition shrink-0"
                    title="Copiar Token da Sala"
                  >
                    {copiedTokenBadge ? (
                      <Check size={14} className="text-[#109868]" />
                    ) : (
                      <KeyRound size={14} />
                    )}
                  </button>
                  <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                    <span className="text-slate-400">Token:</span>
                    <span className="font-mono font-bold text-[#60A5FA]">
                      {workspace.roomToken}
                    </span>
                    <span className="text-[10px] text-slate-500">(Copiar)</span>
                  </div>
                </div>
              ) : (
                <div className="px-3.5 py-2 rounded-full bg-slate-100 dark:bg-black/20 border border-slate-200 dark:border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <KeyRound size={12} className="text-[#1877F2] shrink-0" />
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">Token:</span>
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {workspace.roomToken}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySidebarToken}
                    title="Copiar Token da Sala"
                    className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0 transition"
                  >
                    {copiedTokenBadge ? (
                      <Check size={12} className="text-[#109868]" />
                    ) : (
                      <Copy size={12} />
                    )}
                  </button>
                </div>
              ))}

            {/* Navegação Agrupada */}
            <div className="space-y-5 w-full">
              <nav className="space-y-2 w-full">
                {mainNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <div key={item.id} className="relative group w-full">
                      <button
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`w-full py-2 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                          isSidebarCollapsed
                            ? 'justify-center px-0'
                            : 'justify-between px-3.5'
                        } ${
                          active
                            ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        <div
                          className={`flex items-center ${
                            isSidebarCollapsed ? 'justify-center relative' : 'gap-3'
                          }`}
                        >
                          <Icon
                            size={16}
                            className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                          />
                          {!isSidebarCollapsed && <span>{item.label}</span>}
                          {isSidebarCollapsed && item.badge && (
                            <span className="absolute -top-1 -right-1.5 w-2 h-2 rounded-full bg-[#D94332] animate-pulse" />
                          )}
                        </div>
                        {!isSidebarCollapsed && item.badge && (
                          <span className="px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-[#D94332] on-vivid text-white">
                            {item.badge}
                          </span>
                        )}
                      </button>

                      {/* Floating Tooltip no modo colapsado */}
                      {isSidebarCollapsed && (
                        <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs font-bold text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1.5">
                          <span>{item.label}</span>
                          {item.badge && (
                            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-extrabold bg-[#D94332] text-white">
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </nav>

              <div>
                {isSidebarCollapsed ? (
                  <div className="h-px bg-slate-200 dark:bg-white/10 my-2 w-8 mx-auto" />
                ) : (
                  <div className="px-3.5 pt-3 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Planejar
                  </div>
                )}
                <nav className="space-y-2 w-full">
                  {planNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full py-2 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            isSidebarCollapsed
                              ? 'justify-center px-0'
                              : 'gap-3 px-3.5'
                          } ${
                            active
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon
                            size={16}
                            className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                          />
                          {!isSidebarCollapsed && <span>{item.label}</span>}
                        </button>

                        {/* Floating Tooltip no modo colapsado */}
                        {isSidebarCollapsed && (
                          <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs font-bold text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                            {item.label}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div>
                {isSidebarCollapsed ? (
                  <div className="h-px bg-slate-200 dark:bg-white/10 my-2 w-8 mx-auto" />
                ) : (
                  <div className="px-3.5 pt-3 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Analisar
                  </div>
                )}
                <nav className="space-y-2 w-full">
                  {analysisNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full py-2 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            isSidebarCollapsed
                              ? 'justify-center px-0'
                              : 'gap-3 px-3.5'
                          } ${
                            active
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon
                            size={16}
                            className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                          />
                          {!isSidebarCollapsed && <span>{item.label}</span>}
                        </button>

                        {/* Floating Tooltip no modo colapsado */}
                        {isSidebarCollapsed && (
                          <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs font-bold text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                            {item.label}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>

              <div>
                {isSidebarCollapsed ? (
                  <div className="h-px bg-slate-200 dark:bg-white/10 my-2 w-8 mx-auto" />
                ) : (
                  <div className="px-3.5 pt-3 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Configurar
                  </div>
                )}
                <nav className="space-y-2 w-full">
                  {systemNavItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <div key={item.id} className="relative group w-full">
                        <button
                          type="button"
                          onClick={() => setActiveTab(item.id)}
                          className={`w-full py-2 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer ${
                            isSidebarCollapsed
                              ? 'justify-center px-0'
                              : 'gap-3 px-3.5'
                          } ${
                            active
                              ? 'bg-slate-100 dark:bg-white/10 text-slate-900 dark:text-white'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Icon
                            size={16}
                            className={active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}
                          />
                          {!isSidebarCollapsed && <span>{item.label}</span>}
                        </button>

                        {/* Floating Tooltip no modo colapsado */}
                        {isSidebarCollapsed && (
                          <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs font-bold text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                            {item.label}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </nav>
              </div>

              {/* Seção Tema */}
              <div>
                {isSidebarCollapsed ? (
                  <div className="h-px bg-slate-200 dark:bg-white/10 my-2 w-8 mx-auto" />
                ) : (
                  <div className="px-3.5 pt-3 pb-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    Tema
                  </div>
                )}
                <div className="relative group w-full">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    title="Alternar tema do sistema"
                    className={`w-full py-2 rounded-full text-xs font-semibold flex items-center transition-colors cursor-pointer text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white ${
                      isSidebarCollapsed ? 'justify-center px-0' : 'gap-3 px-3.5'
                    }`}
                  >
                    {theme === 'dark' ? (
                      <Sun size={16} className="text-slate-500 dark:text-slate-400" />
                    ) : (
                      <Moon size={16} className="text-slate-500 dark:text-slate-400" />
                    )}
                    {!isSidebarCollapsed && <span>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>}
                  </button>
                  {isSidebarCollapsed && (
                    <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-full bg-slate-900 border border-white/15 text-xs font-bold text-white shadow-xl whitespace-nowrap z-50 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                      {theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
                    </div>
                  )}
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
                onOpenNewTx={handleOpenNewTx}
                onEditTx={handleOpenEditTx}
                onDuplicateTx={handleOpenDuplicateTx}
                onDeleteTx={setTxToDelete}
                onToggleTxStatus={handleToggleTxStatus}
                onNavigateTab={setActiveTab}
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
                onSaveInvoicePayment={handleSaveInvoicePayment}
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

            {activeTab === 'approvals' && (
              <ApprovalsView
                workspace={workspace}
                sessionRole={session.role}
                onApprove={handleApproveMovement}
                onReject={handleRejectMovement}
                onCancelRequest={handleCancelMovement}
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
              <CoupleSettingsView
                workspace={workspace}
                sessionRole={session.role}
                cloudConnected={cloudConnected}
                onSaveMembers={handleSaveMembers}
                onUpdateRoomToken={handleUpdateRoomToken}
                onApprovePartnerJoin={handleApproveMovement}
                onResetDemoData={handleResetToClean}
                onForceSync={syncFromCloud}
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
            className="w-72 max-w-[82vw] h-full bg-white dark:bg-[#1E293B] border-r border-slate-200 dark:border-slate-700/80 p-4 flex flex-col justify-between overflow-y-auto animate-drawer-right shadow-2xl rounded-r-[24px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4">
              {/* Header do Usuário na Gaveta */}
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-full on-vivid text-white flex items-center justify-center font-extrabold text-sm shrink-0"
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

              {/* Token da Sala na Gaveta Mobile */}
              {workspace.roomToken && (
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-black/20 border border-slate-200 dark:border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <KeyRound size={13} className="text-[#1877F2]" />
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">Token:</span>
                    <span className="font-mono text-xs font-extrabold text-slate-900 dark:text-white">
                      {workspace.roomToken}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopySidebarToken}
                    className="px-2 py-1 rounded-lg bg-[#1877F2] on-vivid text-[10px] font-bold text-white cursor-pointer"
                  >
                    {copiedTokenBadge ? 'Copiado!' : 'Copiar'}
                  </button>
                </div>
              )}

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
        role={session.role}
        meName={meMember.name}
        partnerName={partnerMember.name}
        viewFilter={viewFilter}
        onChangeViewFilter={setViewFilter}
        onSwitchRole={handleSwitchRole}
        roomToken={workspace.roomToken}
        tokenCopied={copiedTokenBadge}
        onCopyToken={handleCopySidebarToken}
        pendingApprovals={pendingApprovalsCount}
        onGoTo={setActiveTab}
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
      <GroupAccountsModal
        isOpen={isGroupModalOpen}
        onClose={() => setIsGroupModalOpen(false)}
        accounts={workspace.accounts}
        onSaveAccount={handleSaveAccount}
      />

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

      <CalculatorModal
        isOpen={isCalculatorModalOpen}
        onClose={() => setIsCalculatorModalOpen(false)}
      />

      <LegendModal
        isOpen={isLegendModalOpen}
        onClose={() => setIsLegendModalOpen(false)}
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
