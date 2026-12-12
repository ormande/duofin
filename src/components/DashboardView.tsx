import React, { useState } from 'react';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import { format, subMonths, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  buildDashboardRows,
  DashboardCardId,
  DashboardLayout,
  DashboardRowCell,
  getDefaultDashboardLayout,
} from '../lib/dashboardLayout';
import { computeMonthBalance, spendingMonth } from '../lib/balanceProjection';
import { BalancePrefs, DEFAULT_BALANCE_PREFS } from '../lib/balancePrefs';
import { budgetsReserve } from '../lib/budgetUtils';
import {
  GlobalViewFilter,
  PaymentMethod,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  calculateAccountBalance,
  calculateCardLimitAndInvoice,
  doesTransactionMatchView,
  formatCurrency,
  getEffectiveTransactionAmount,
  formatMonthLabel,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AccountDetailsModal } from './AccountDetailsModal';
import { DashboardInsights } from './DashboardInsights';
import {
  CreditCard as CardIcon,
  Landmark,
  CheckCircle2,
  Clock,
  Edit3,
  Trash2,
  Plus,
  Minus,
  ArrowLeftRight,
  Eye,
  EyeOff,
  ExternalLink,
  Check,
  CloudOff,
} from 'lucide-react';

interface DashboardViewProps {
  workspace: WorkspaceData;
  selectedMonth: string; // YYYY-MM
  viewFilter: GlobalViewFilter;
  dateFilterMode: 'dueDate' | 'registrationDate';
  sessionRole?: 'me' | 'partner';
  /** Mesmo ajuste da tela de Contas: soma o limite do cheque especial ao saldo e ao previsto. */
  includeOverdraftInTotals?: boolean;
  /** Cards visíveis e ordem ("Configurar resumo"). */
  layout?: DashboardLayout;
  /** Modo privado (valores ocultos), controlado pelo App. */
  privateMode?: boolean;
  onTogglePrivateMode?: () => void;
  /** Muda de valor para abrir o detalhamento do saldo pelo menu. */
  openBalanceDetailTrigger?: number;
  /** Opções do card de Balanço ("Configurar saldo"). */
  balancePrefs?: BalancePrefs;
  onOpenNewTx: (type: 'expense' | 'income', method?: PaymentMethod) => void;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
  onToggleTxStatus: (tx: Transaction) => void;
  /** Aba de destino; 'transactions:<tipo>' abre Transações já filtrada (expense | income | transfer | all). */
  onNavigateTab: (tab: string) => void;
}

export function DashboardView({
  workspace,
  selectedMonth,
  viewFilter,
  dateFilterMode,
  includeOverdraftInTotals = false,
  layout = getDefaultDashboardLayout(),
  privateMode: privateModeProp,
  onTogglePrivateMode,
  openBalanceDetailTrigger = 0,
  balancePrefs = DEFAULT_BALANCE_PREFS,
  onOpenNewTx,
  onEditTx,
  onDeleteTx,
  onToggleTxStatus,
  onNavigateTab,
}: DashboardViewProps) {
  // Modo privado: controlado pelo App (menu ⋮ "Modo privado"); sem App, vale só nesta tela.
  const [localPrivateMode, setLocalPrivateMode] = useState(false);
  const privateMode = privateModeProp ?? localPrivateMode;
  const togglePrivateMode = onTogglePrivateMode ?? (() => setLocalPrivateMode((prev) => !prev));
  const [isBalanceDetailOpen, setIsBalanceDetailOpen] = useState(false);
  // Menu ⋮ "Detalhamento do saldo": abre o mesmo detalhamento do card de Balanço.
  const lastBalanceTrigger = React.useRef(openBalanceDetailTrigger);
  React.useEffect(() => {
    if (openBalanceDetailTrigger !== lastBalanceTrigger.current) {
      lastBalanceTrigger.current = openBalanceDetailTrigger;
      setIsBalanceDetailOpen(true);
    }
  }, [openBalanceDetailTrigger]);

  const meMember = workspace.members.find((m) => m.role === 'me') || {
    name: 'Membro 1',
    avatarColor: '#1877F2',
  };
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || {
    name: 'Membro 2',
    avatarColor: '#E11D48',
  };

  const displayMoney = (val: number) => (privateMode ? 'R$ ••••' : formatCurrency(val));

  // Saldos do mês: mesmo cálculo da tela de Contas e da Projeção de saldo.
  const {
    visibleAccounts,
    openInvoices,
    summary: balanceSummary,
  } = computeMonthBalance(workspace, selectedMonth, viewFilter, includeOverdraftInTotals);
  const totalInitialBalance = balanceSummary.consolidated.initialBalance;
  const totalCurrentBalance = balanceSummary.consolidated.currentBalance;
  const totalProjectedBalance = balanceSummary.projected.projectedBalance;

  // Card de Balanço com as opções do "Configurar saldo" (os demais cards seguem o saldo real).
  const balanceCard = React.useMemo(() => {
    let initial = totalInitialBalance;
    let current = totalCurrentBalance;
    let projected = totalProjectedBalance;
    const thisMonth = format(new Date(), 'yyyy-MM');
    // Mês futuro: o previsto já carrega as pendências dos meses anteriores.
    if (selectedMonth > thisMonth) {
      const prevMonth = format(subMonths(parseISO(`${selectedMonth}-01`), 1), 'yyyy-MM');
      const prevProjected = computeMonthBalance(workspace, prevMonth, viewFilter, includeOverdraftInTotals).summary.projected
        .projectedBalance;
      if (balancePrefs.accumulateFuture) {
        // Acumulando: o mês começa no previsto do mês anterior.
        const shift = prevProjected - initial;
        initial += shift;
        current += shift;
      } else {
        // Sem acumular: parte do saldo de hoje, sem as pendências dos meses anteriores.
        const today = computeMonthBalance(workspace, thisMonth, viewFilter, includeOverdraftInTotals).summary.consolidated
          .currentBalance;
        current += today - initial;
        projected += today - prevProjected;
        initial = today;
      }
    }
    // Orçamentos: o que ainda está reservado no mês sai do previsto (mês atual e futuros).
    let budgetReserve = 0;
    if (balancePrefs.budgetsInProjected && selectedMonth >= thisMonth) {
      budgetReserve = budgetsReserve(workspace.budgets || [], workspace.transactions, selectedMonth, balancePrefs.budgetMode);
      projected -= budgetReserve;
    }
    // Sem saldo inicial: só o movimento do mês.
    if (!balancePrefs.considerInitial) {
      current -= initial;
      projected -= initial;
      initial = 0;
    }
    const round = (v: number) => Number(v.toFixed(2));
    return { initial: round(initial), current: round(current), projected: round(projected), budgetReserve };
  }, [
    balancePrefs,
    totalInitialBalance,
    totalCurrentBalance,
    totalProjectedBalance,
    selectedMonth,
    workspace,
    viewFilter,
    includeOverdraftInTotals,
  ]);

  // Resumo inteligente dos cartões de crédito (CardResumoCartoes)
  const cardsOverview = React.useMemo(() => {
    let totalOpenInvoices = 0;
    let totalCommittedLimit = 0;
    let totalAvailableLimit = 0;
    let totalGlobalLimit = 0;

    const cardsStats = workspace.cards.filter((card) => !card.archivedAt).map((card) => {
      const stats = calculateCardLimitAndInvoice(
        card,
        workspace.transactions,
        workspace.invoicePayments,
        selectedMonth,
        workspace.creditCardMonths || []
      );
      totalOpenInvoices += stats.monthInvoiceRemaining;
      totalCommittedLimit += stats.usedLimit;
      totalAvailableLimit += stats.availableLimit;
      totalGlobalLimit += stats.totalLimit;

      const now = new Date();
      const currentYearMonth = format(now, 'yyyy-MM');
      let alertBadge: { type: 'closing' | 'due' | 'paid'; text: string; color: string } | null = null;

      if (selectedMonth === currentYearMonth) {
        const [y, m] = selectedMonth.split('-').map(Number);
        const closingDate = new Date(y, m - 1, stats.effectiveClosingDay);
        const dueDate = new Date(y, m - 1, stats.effectiveDueDay);
        const daysToClosing = differenceInDays(closingDate, now);
        const daysToDue = differenceInDays(dueDate, now);

        if (stats.invoiceStatus === 'paid') {
          alertBadge = { type: 'paid', text: 'Fatura Paga', color: '#109868' };
        } else if (daysToDue >= 0 && daysToDue <= 4) {
          alertBadge = {
            type: 'due',
            text: daysToDue === 0 ? 'Vence hoje!' : `Vence em ${daysToDue}d`,
            color: '#D94332',
          };
        } else if (daysToClosing >= 0 && daysToClosing <= 4) {
          alertBadge = {
            type: 'closing',
            text: daysToClosing === 0 ? 'Fecha hoje' : `Fecha em ${daysToClosing}d`,
            color: '#EAB308',
          };
        }
      } else if (stats.invoiceStatus === 'paid') {
        alertBadge = { type: 'paid', text: 'Paga', color: '#109868' };
      }

      return { card, stats, alertBadge };
    });

    return {
      totalOpenInvoices,
      totalCommittedLimit,
      totalAvailableLimit,
      totalGlobalLimit,
      cardsStats,
    };
  }, [
    workspace.cards,
    workspace.transactions,
    workspace.invoicePayments,
    workspace.creditCardMonths,
    selectedMonth,
  ]);

  // Gastos no cartão pertencem ao mês da compra; a fatura pertence ao mês de vencimento.
  // Lançamentos marcados como "ignorar nos totais" ficam fora de todas as somas do resumo.
  const monthTransactions = workspace.transactions.filter((tx) => {
    if (tx.isIgnored || !doesTransactionMatchView(tx, viewFilter)) return false;
    return spendingMonth(tx, dateFilterMode) === selectedMonth;
  });

  let monthIncomePaid = 0;
  let monthIncomePending = 0;
  let monthExpensePaid = 0;
  let monthExpensePending = 0;
  let monthTransfersTotal = 0;

  for (const tx of monthTransactions) {
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    if (tx.type === 'income') {
      if (tx.status === 'paid') monthIncomePaid += val;
      else monthIncomePending += val;
    } else if (tx.type === 'expense') {
      if (tx.status === 'paid') monthExpensePaid += val;
      else monthExpensePending += val;
    } else if (tx.type === 'transfer') {
      monthTransfersTotal += val;
    }
  }

  const totalMonthIncome = monthIncomePaid + monthIncomePending;
  const totalMonthExpense = monthExpensePaid + monthExpensePending;

  // Mesmo cálculo para o mês anterior, para a comparação da Visão geral.
  const prevMonth = format(subMonths(parseISO(`${selectedMonth}-01`), 1), 'yyyy-MM');
  const prevMonthLabel = format(parseISO(`${prevMonth}-01`), 'MMM', { locale: ptBR }).replace('.', '');
  let prevMonthIncome = 0;
  let prevMonthExpense = 0;
  for (const tx of workspace.transactions) {
    if (tx.isIgnored || !doesTransactionMatchView(tx, viewFilter)) continue;
    if (spendingMonth(tx, dateFilterMode) !== prevMonth) continue;
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    if (tx.type === 'income') prevMonthIncome += val;
    else if (tx.type === 'expense') prevMonthExpense += val;
  }
  /** Variação % contra o mês anterior; null quando não há base para comparar. */
  const monthDelta = (current: number, previous: number) =>
    previous > 0 ? Math.round(((current - previous) / previous) * 100) : null;
  const incomeDelta = monthDelta(totalMonthIncome, prevMonthIncome);
  const expenseDelta = monthDelta(totalMonthExpense, prevMonthExpense);
  const monthlySavings = totalMonthIncome - totalMonthExpense;
  const savingsPercent =
    totalMonthIncome > 0
      ? Math.max(0, Math.min(100, Math.round((monthlySavings / totalMonthIncome) * 100)))
      : 0;
  // Depósitos em objetivos no mês (saques descontam). Não são despesa: já fazem parte da
  // economia (receitas − despesas). O card só mostra quanto dela foi guardado nos objetivos.
  const goalDeposits = (workspace.goals || [])
    .filter((g) => viewFilter === 'all' || g.owner === 'both' || g.owner === viewFilter)
    .flatMap((g) => g.contributions || [])
    .filter((c) => c.date.slice(0, 7) === selectedMonth)
    .reduce((sum, c) => sum + c.amount, 0);
  const freeSavings = monthlySavings - goalDeposits;
  const hasGoals = (workspace.goals || []).length > 0;
  const toIncomePercent = (v: number) =>
    totalMonthIncome > 0 ? Math.max(0, Math.min(100, (v / totalMonthIncome) * 100)) : 0;
  const goalBarPercent = Math.min(toIncomePercent(goalDeposits), savingsPercent);
  const freeBarPercent = Math.max(0, savingsPercent - goalBarPercent);

  // Gastos por Categoria
  const categoryTotalsMap: Record<
    string,
    { id: string; name: string; color: string; icon: string; amount: number }
  > = {};

  for (const tx of monthTransactions) {
    if (tx.type !== 'expense') continue;
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    if (val <= 0) continue;

    const cat = workspace.categories.find((c) => c.id === tx.categoryId);
    const parentCat = cat?.parentId
      ? workspace.categories.find((p) => p.id === cat.parentId) || cat
      : cat;

    const key = parentCat?.id || 'outros';
    if (!categoryTotalsMap[key]) {
      categoryTotalsMap[key] = {
        id: key,
        name: parentCat?.name || 'Outros',
        color: parentCat?.color || '#1877F2',
        icon: parentCat?.icon || 'Tag',
        amount: 0,
      };
    }
    categoryTotalsMap[key].amount += val;
  }

  const categoryChartData = Object.values(categoryTotalsMap).sort(
    (a, b) => b.amount - a.amount
  );
  const totalCategorizedExpense = categoryChartData.reduce((sum, item) => sum + item.amount, 0);
  const categoryPercentages = categoryChartData.map((item) =>
    totalCategorizedExpense > 0 ? Math.floor((item.amount / totalCategorizedExpense) * 100) : 0
  );
  const percentageRemainder = 100 - categoryPercentages.reduce((sum, pct) => sum + pct, 0);
  categoryChartData
    .map((item, index) => ({
      index,
      remainder: totalCategorizedExpense > 0
        ? (item.amount / totalCategorizedExpense) * 100 - categoryPercentages[index]
        : 0,
    }))
    .sort((a, b) => b.remainder - a.remainder)
    .slice(0, percentageRemainder)
    .forEach(({ index }) => { categoryPercentages[index] += 1; });

  // Fluxo de Caixa (Últimos 6 meses)
  const baseMonthDate = parseISO(`${selectedMonth}-01`);
  const barChartData = Array.from({ length: 6 }).map((_, idx) => {
    const d = subMonths(baseMonthDate, 5 - idx);
    const mStr = format(d, 'yyyy-MM');
    const mLabel = format(d, 'MMM', { locale: ptBR }).toUpperCase();

    let inc = 0;
    let exp = 0;
    for (const tx of workspace.transactions) {
      if (tx.isIgnored || !doesTransactionMatchView(tx, viewFilter)) continue;
      const refM = spendingMonth(tx, dateFilterMode);

      if (refM === mStr) {
        const val = getEffectiveTransactionAmount(tx, viewFilter);
        if (tx.type === 'income') inc += val;
        if (tx.type === 'expense') exp += val;
      }
    }

    return {
      month: mLabel,
      Receitas: Number(inc.toFixed(2)),
      Despesas: Number(exp.toFixed(2)),
    };
  });

  const hasFlowData = barChartData.some((d) => d.Receitas > 0 || d.Despesas > 0);

  // Últimas transações mostram lançamentos individuais, inclusive os do cartão.
  const recentTx = workspace.transactions
    .filter((tx) => doesTransactionMatchView(tx, viewFilter) && spendingMonth(tx, 'dueDate') === selectedMonth)
    .sort((a, b) =>
    (b.paymentMethod === 'credit_card' ? b.purchaseDate || b.registrationDate : b.dueDate)
      .localeCompare(a.paymentMethod === 'credit_card' ? a.purchaseDate || a.registrationDate : a.dueDate)
    );
  // Pendências até o mês selecionado, inclusive as de meses anteriores (atrasadas).
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const pendingItems = [
    ...workspace.transactions
      .filter((tx) =>
        tx.status === 'pending' &&
        tx.paymentMethod !== 'credit_card' &&
        doesTransactionMatchView(tx, viewFilter) &&
        tx.dueDate.slice(0, 7) <= selectedMonth
      )
      .map((tx) => ({ kind: 'transaction' as const, tx, dueDate: tx.dueDate, overdue: tx.dueDate < todayStr })),
    ...openInvoices.map((inv) => ({
      kind: 'invoice' as const,
      card: inv.card,
      amount: inv.amount,
      invoiceMonth: inv.month,
      dueDate: inv.dueDate,
      overdue: inv.dueDate < todayStr,
    })),
  ].sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueDate.localeCompare(b.dueDate));
  const overdueCount = pendingItems.filter((item) => item.overdue).length;
  const pendingTotal = pendingItems.reduce((sum, item) => {
    if (item.kind === 'invoice') return sum + item.amount;
    return item.tx.type === 'expense' ? sum + getEffectiveTransactionAmount(item.tx, viewFilter) : sum;
  }, 0);

  const displayTransactionAmount = (tx: Transaction) => {
    const effectiveAmount = getEffectiveTransactionAmount(tx, viewFilter);
    const signedAmount = tx.type === 'expense' ? -effectiveAmount : effectiveAmount;
    return {
      positive: signedAmount >= 0,
      label: `${signedAmount < 0 ? '-' : '+'}${displayMoney(Math.abs(signedAmount))}`,
    };
  };

  const insightsProps = {
    workspace,
    selectedMonth,
    viewFilter,
    monthTransactions,
    spendingMonthOf: (tx: Transaction) => spendingMonth(tx, dateFilterMode),
    spendingDayOf: (tx: Transaction) =>
      tx.paymentMethod === 'credit_card'
        ? tx.purchaseDate || tx.registrationDate
        : dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate,
    doesMatchView: (tx: Transaction) => doesTransactionMatchView(tx, viewFilter),
    totalMonthIncome,
    totalMonthExpense,
    // Saúde financeira usa o dinheiro de verdade, sem o limite do cheque especial.
    totalCurrentBalance: totalCurrentBalance - (includeOverdraftInTotals ? balanceSummary.overdraftLimit : 0),
    pendingTotal,
    cardsUsedLimit: cardsOverview.totalCommittedLimit,
    cardsTotalLimit: cardsOverview.totalGlobalLimit,
    displayMoney,
    onNavigateTab,
  };

  // Cards do Resumo por id: a ordem e a visibilidade vêm de "Configurar resumo".
  const cardNodes: Record<DashboardCardId, React.ReactNode> = {
    balance: (
      <div
        onClick={() => setIsBalanceDetailOpen(true)}
        className="mf-card rounded-2xl p-5 cursor-pointer hover:border-[#1877F2]/50 transition relative"
        title="Toque para ver o Detalhamento do Saldo"
      >
        <div className="flex items-center justify-between mb-4">
          <span className="mf-title text-slate-900 dark:text-white">
            Balanço consolidado
          </span>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              togglePrivateMode();
            }}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
            title={privateMode ? 'Mostrar valores' : 'Modo privado (ocultar valores)'}
          >
            {privateMode ? <EyeOff size={15} /> : <Eye size={15} />}
          </button>
        </div>

        {/* Stepper Horizontal de 3 Colunas (Fiel ao IMG_2139) */}
        <div className="relative grid grid-cols-3 gap-2 items-start text-center pt-1">
          {/* Linha Conectora Horizontal */}
          <div className="absolute top-3.5 left-[16%] right-[50%] h-0.5 bg-[#1877F2]/40" />
          <div className="absolute top-3.5 left-[50%] right-[16%] h-0.5 border-b border-dashed border-slate-400/50" />

          {/* Nó 1: Inicial */}
          <div className="relative z-10 flex flex-col items-center min-w-0">
            <div className="mf-icon w-6 h-6 rounded-full bg-[#1877F2] on-vivid flex items-center justify-center mb-2 shadow-xs">
              <Check size={13} strokeWidth={3} />
            </div>
            {balancePrefs.display === 'flow' ? (
              <>
                <div className="text-sm font-bold whitespace-nowrap text-[#109868]">{displayMoney(totalMonthIncome)}</div>
                <span className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">Entradas</span>
              </>
            ) : (
              <>
                <div className={`text-sm font-bold whitespace-nowrap ${balanceCard.initial < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-white'}`}>
                  {displayMoney(balanceCard.initial)}
                </div>
                <span className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">
                  {balancePrefs.considerInitial ? 'Inicial' : 'Sem inicial'}
                </span>
              </>
            )}
          </div>

          {/* Nó 2: Saldo Atual (Destaque Principal) */}
          <div className="relative z-10 flex flex-col items-center min-w-0">
            <div className="w-6 h-6 rounded-full bg-[#1877F2]/25 flex items-center justify-center mb-2">
              <div className="w-3 h-3 rounded-full bg-[#1877F2]" />
            </div>
            <div className={`text-sm sm:text-base font-extrabold whitespace-nowrap ${balanceCard.current < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}`}>
              {displayMoney(balanceCard.current)}
            </div>
            <span className="text-xs font-semibold text-slate-300 mt-0.5 whitespace-nowrap">
              {balancePrefs.considerInitial ? 'Saldo atual' : 'Resultado'}
            </span>
          </div>

          {/* Nó 3: Previsto */}
          <div className="relative z-10 flex flex-col items-center min-w-0">
            <div className="w-6 h-6 rounded-full bg-slate-500/20 text-slate-400 flex items-center justify-center mb-2">
              <Clock size={13} />
            </div>
            {balancePrefs.display === 'flow' ? (
              <>
                <div className="text-sm font-bold whitespace-nowrap text-[#D94332]">{displayMoney(totalMonthExpense)}</div>
                <span className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">Saídas</span>
              </>
            ) : (
              <>
                <div className={`text-sm font-bold whitespace-nowrap ${balanceCard.projected < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-white'}`}>
                  {displayMoney(balanceCard.projected)}
                </div>
                <span className="text-xs text-slate-400 mt-0.5 whitespace-nowrap">Previsto</span>
                {balanceCard.budgetReserve > 0 && !privateMode && (
                  <span
                    className="text-[10px] font-semibold text-amber-500 whitespace-nowrap"
                    title="Reservado pelos orçamentos de despesa deste mês"
                  >
                    −{formatCurrency(balanceCard.budgetReserve)} orçamentos
                  </span>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    ),
    overview: (
                  <div className="mf-card rounded-2xl p-5 flex flex-col justify-between @container">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">Visão geral</h3>
                      <span className="text-xs text-slate-400 whitespace-nowrap">Resumo do mês</span>
                    </div>

                    <div className="grid grid-cols-1 @[30rem]:grid-cols-2 gap-3">
                      {/* 1. Contas */}
                      <div
                        onClick={() => onNavigateTab('accounts')}
                        className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="mf-icon w-9 h-9 rounded-full bg-[#1877F2] on-vivid flex items-center justify-center shrink-0">
                            <Landmark size={17} />
                          </div>
                          <span className="text-xs sm:text-sm font-bold leading-normal text-slate-800 dark:text-white whitespace-nowrap">
                            Saldo nas contas
                          </span>
                        </div>
      <div className="flex flex-col items-end shrink-0">
                          <span className={`text-sm font-extrabold leading-normal whitespace-nowrap shrink-0 ${totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}`}>
                            {displayMoney(totalCurrentBalance)}
                          </span>
                          {!privateMode && totalCurrentBalance !== totalInitialBalance && (
                            <span
                              className={`text-[10px] font-bold whitespace-nowrap ${totalCurrentBalance > totalInitialBalance ? 'text-[#109868]' : 'text-[#D94332]'}`}
                              title={`Saldo no fim de ${prevMonthLabel}: ${formatCurrency(totalInitialBalance)}`}
                            >
                              {totalCurrentBalance > totalInitialBalance ? '▲ ' : '▼ '}
                              {formatCurrency(Math.abs(totalCurrentBalance - totalInitialBalance))} no mês
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 2. Receitas */}
                      <div
                        onClick={() => onNavigateTab('transactions:income')}
                        className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="mf-icon w-9 h-9 rounded-full bg-[#109868] on-vivid flex items-center justify-center shrink-0">
                            <Plus size={18} strokeWidth={2.5} />
                          </div>
                          <span className="text-xs sm:text-sm font-bold leading-normal text-slate-800 dark:text-white whitespace-nowrap">
                            Total recebido
                          </span>
                        </div>
                        <div className="flex flex-col items-end shrink-0">
                          <span className="text-sm font-extrabold leading-normal text-[#109868] whitespace-nowrap shrink-0">
                          {displayMoney(totalMonthIncome)}
                        </span>
                          <DeltaHint delta={incomeDelta} upIsGood={true} monthLabel={prevMonthLabel} hidden={privateMode} />
                        </div>
                      </div>

                      {/* 3. Despesas */}
                      <div
                        onClick={() => onNavigateTab('transactions:expense')}
                        className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="mf-icon w-9 h-9 rounded-full bg-[#D94332] on-vivid flex items-center justify-center shrink-0">
                            <Minus size={18} strokeWidth={2.5} />
                          </div>
                          <span className="text-xs sm:text-sm font-bold leading-normal text-slate-800 dark:text-white whitespace-nowrap">
                            Total gasto
                          </span>
                        </div>
                        <div className="flex flex-col items-end shrink-0">
                          <span className="text-sm font-extrabold leading-normal text-[#D94332] whitespace-nowrap shrink-0">
                          {displayMoney(totalMonthExpense)}
                        </span>
                          <DeltaHint delta={expenseDelta} upIsGood={false} monthLabel={prevMonthLabel} hidden={privateMode} />
                        </div>
                      </div>

                      {/* 4. Transferências */}
                      <div
                        onClick={() => onNavigateTab('transactions:transfer')}
                        className="flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="mf-icon w-9 h-9 rounded-full bg-[#F0B400] on-vivid flex items-center justify-center shrink-0">
                            <ArrowLeftRight size={16} />
                          </div>
                          <span className="text-xs sm:text-sm font-bold leading-normal text-slate-800 dark:text-white whitespace-nowrap">
                            Transferências
                          </span>
                        </div>
                        <span className="text-sm font-extrabold leading-normal text-[#D97706] dark:text-[#FBBF24] whitespace-nowrap shrink-0">
                          {displayMoney(monthTransfersTotal)}
                        </span>
                      </div>
                    </div>
                  </div>
    ),
    evolution: <DashboardInsights section="evolution" {...insightsProps} />,
    accounts: (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">Contas</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('accounts')}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer hover:underline whitespace-nowrap shrink-0"
          >
            Gerenciar <ExternalLink size={13} />
          </button>
        </div>

        {visibleAccounts.length === 0 ? (
          <div className="py-8 text-center space-y-2 my-auto">
            <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-black/20 flex items-center justify-center mx-auto text-slate-400">
              <Landmark size={20} />
            </div>
            <p className="text-xs font-semibold text-slate-400">
              Nenhuma conta cadastrada
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('accounts')}
              className="px-3.5 py-1.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA] text-xs font-bold cursor-pointer"
            >
              + Cadastrar conta
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col">
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {visibleAccounts.map((acc) => {
                const bal = calculateAccountBalance(
                  acc,
                  workspace.transactions,
                  workspace.invoicePayments,
                  selectedMonth,
                  workspace.accountMonthBalances || [],
                  workspace.goals || []
                );
                return (
                  <div
                    key={acc.id}
                    onClick={() => onNavigateTab('accounts')}
                    className="py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:opacity-90"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="mf-icon w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid"
                        style={{ backgroundColor: acc.color || '#1877F2' }}
                      >
                        <DynamicIcon name={acc.icon} size={16} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-800 dark:text-white truncate">
                          {acc.name}
                        </div>
                        {bal.isUsingOverdraft && (
                          <div className="text-xs text-[#D94332] font-semibold truncate">
                            Usando limite ({formatCurrency(bal.overdraftUsed)})
                          </div>
                        )}
                      </div>
                    </div>
                    <span
                      className={`text-sm font-extrabold whitespace-nowrap shrink-0 ${
                        bal.currentBalance >= 0
                          ? 'text-slate-900 dark:text-white'
                          : 'text-[#D94332]'
                      }`}
                    >
                      {displayMoney(bal.currentBalance)}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Barra Pílula Total no Rodapé */}
            <div className="mt-auto pt-3">
              <div className="px-4 py-2.5 rounded-xl bg-black/25 flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-slate-300 whitespace-nowrap">Total</span>
                <span className={`text-sm font-extrabold whitespace-nowrap ${totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}>
                  {displayMoney(totalCurrentBalance)}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    ),
    cards: (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">Cartões de crédito</h3>
          <button
            type="button"
            onClick={() => onNavigateTab('cards')}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer hover:underline whitespace-nowrap shrink-0"
          >
            Ver faturas <ExternalLink size={13} />
          </button>
        </div>

        {cardsOverview.cardsStats.length === 0 ? (
          <div className="py-8 text-center space-y-2 my-auto">
            <div className="w-11 h-11 rounded-full bg-slate-100 dark:bg-black/20 flex items-center justify-center mx-auto text-slate-400">
              <CloudOff size={20} />
            </div>
            <p className="text-xs font-semibold text-slate-400">
              Nenhum cartão cadastrado
            </p>
            <button
              type="button"
              onClick={() => onNavigateTab('cards')}
              className="px-3.5 py-1.5 rounded-full bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA] text-xs font-bold cursor-pointer"
            >
              + Adicionar cartão
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col">
            <div className="divide-y divide-slate-200 dark:divide-white/10">
              {cardsOverview.cardsStats.map(({ card, stats, alertBadge }) => {
                const showUrgentBadge = alertBadge && alertBadge.type !== 'paid';
                const fillPercent = Math.min(100, Math.max(0, stats.usagePercent));
                return (
                  <div
                    key={card.id}
                    onClick={() => onNavigateTab('cards')}
                    className="py-3 space-y-2 cursor-pointer hover:opacity-90 transition"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="mf-icon w-9 h-9 rounded-xl flex items-center justify-center shrink-0 on-vivid"
                          style={{ backgroundColor: card.color }}
                        >
                          <DynamicIcon name={card.icon} size={17} />
                        </span>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-bold text-slate-900 dark:text-white truncate">
                            {card.name}
                          </span>
                          {showUrgentBadge && (
                            <span
                              className="text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0"
                              style={{
                                backgroundColor: `${alertBadge.color}20`,
                                color: alertBadge.color,
                              }}
                            >
                              {alertBadge.text}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-sm font-extrabold whitespace-nowrap shrink-0 ${
                          stats.invoiceStatus === 'paid' ? 'text-[#109868]' : 'text-[#D94332]'
                        }`}
                      >
                        {stats.invoiceStatus === 'paid'
                          ? 'Paga'
                          : displayMoney(stats.monthInvoiceRemaining)}
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full progress-track overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${fillPercent}%`,
                          backgroundColor: card.color || '#1877F2',
                        }}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-3 text-xs text-slate-400">
                      <span className="whitespace-nowrap">Vence dia {stats.effectiveDueDay}</span>
                      <span className="whitespace-nowrap">
                        Disponível:{' '}
                        <strong className="text-[#109868] font-semibold">
                          {displayMoney(stats.availableLimit)}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Barra Resumo no Rodapé (alinhada com o Total de Contas) */}
            <div className="mt-auto pt-3">
              <div className="px-4 py-2.5 rounded-xl bg-black/25 flex items-center justify-between gap-3 text-xs">
                <span className="text-slate-300 whitespace-nowrap">
                  Faturas:{' '}
                  <strong className={`text-sm font-extrabold ${cardsOverview.totalOpenInvoices > 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}>
                    {displayMoney(cardsOverview.totalOpenInvoices)}
                  </strong>
                </span>
                <span className="text-slate-300 whitespace-nowrap">
                  Disponível:{' '}
                  <strong className="text-sm font-extrabold text-[#109868]">
                    {displayMoney(cardsOverview.totalAvailableLimit)}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    ),
    categories: (
      <div className="mf-card rounded-2xl p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">
            Despesas por categoria
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab('categories')}
            className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] cursor-pointer hover:underline"
          >
            Categorias
          </button>
        </div>

        {categoryChartData.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="w-28 h-28 rounded-full border-8 border-slate-500/20 flex flex-col items-center justify-center mx-auto">
              <span className="text-xs font-extrabold text-slate-900 dark:text-white">R$ 0,00</span>
              <span className="text-[10px] text-slate-400">Total</span>
            </div>
            <p className="text-xs text-slate-400 pt-2">
              Nenhum registro encontrado neste mês
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="h-44 relative flex items-center justify-center">
              <ResponsiveContainer width="100%" height="100%" className="relative z-10">
                <PieChart>
                  <Pie
                    data={categoryChartData}
                    dataKey="amount"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={74}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {categoryChartData.map((entry) => (
                      <Cell key={entry.id} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    wrapperStyle={{ zIndex: 50 }}
                    formatter={(val: any) => formatCurrency(Number(val))}
                    contentStyle={{
                      backgroundColor: 'var(--bg-elevated)',
                      border: 'none',
                      boxShadow: 'var(--shadow-modal)',
                      borderRadius: '12px',
                      color: 'var(--text-primary)',
                      fontSize: '12px',
                    }}
                    itemStyle={{ color: 'var(--text-primary)' }}
                    labelStyle={{ color: 'var(--text-primary)' }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 z-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-xs font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
                  {displayMoney(totalCategorizedExpense)}
                </span>
                <span className="text-xs text-slate-400">Bruto</span>
              </div>
            </div>

            <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
              {categoryChartData.map((item, index) => {
                const pct = categoryPercentages[index];
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between text-xs gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="mf-icon w-6 h-6 rounded-full flex items-center justify-center shrink-0 on-vivid"
                        style={{ backgroundColor: item.color }}
                      >
                        <DynamicIcon name={item.icon} size={12} />
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-white truncate">
                        {item.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 whitespace-nowrap">
                      <span className="text-xs text-slate-400">{pct}%</span>
                      <span className="font-bold text-slate-800 dark:text-white">
                        {displayMoney(item.amount)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    ),
    cashflow: (
      <div className="mf-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">
            Fluxo de caixa (Receitas x Despesas)
          </h3>
          <div className="flex items-center gap-3 text-xs font-bold shrink-0">
            <span className="flex items-center gap-1 text-[#109868] whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[#109868]" /> Receitas
            </span>
            <span className="flex items-center gap-1 text-[#D94332] whitespace-nowrap">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D94332]" /> Despesas
            </span>
          </div>
        </div>

        {!hasFlowData ? (
          <div className="h-36 flex items-center justify-center text-xs text-slate-400">
            Sem movimentações registradas no período
          </div>
        ) : (
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barChartData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(148, 163, 184, 0.15)"
                  vertical={false}
                />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) =>
                    v >= 1000 ? `R$${(v / 1000).toFixed(0)}k` : `R$${v}`
                  }
                />
                <Tooltip
                  formatter={(val: any) => formatCurrency(Number(val))}
                  contentStyle={{
                    backgroundColor: 'var(--bg-elevated)',
                    border: 'none',
                    boxShadow: 'var(--shadow-modal)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                  }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                  labelStyle={{ color: 'var(--text-primary)' }}
                />
                <Bar dataKey="Receitas" fill="#109868" radius={[6, 6, 0, 0]} />
                <Bar dataKey="Despesas" fill="#D94332" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    ),
    recent: (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
            Últimas transações
          </h3>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onOpenNewTx('expense')}
              className="px-3 py-1.5 rounded-full btn-vivid-blue on-vivid text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Plus size={13} /> Novo
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('transactions:all')}
              className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
            >
              Ver todas
            </button>
          </div>
        </div>

        {recentTx.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Nenhuma transação lançada neste mês.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-[22rem] overflow-y-auto pr-1">
            {recentTx.map((tx) => {
              const cat = workspace.categories.find((c) => c.id === tx.categoryId);
              const acc = workspace.accounts.find((a) => a.id === tx.accountId);
              const card = workspace.cards.find((c) => c.id === tx.cardId);
              const amount = displayTransactionAmount(tx);

              return (
                <div
                  key={tx.id}
                  className="min-h-[4.25rem] py-2.5 shrink-0 flex items-center justify-between gap-3"
                >
                  {/* ZONA 1: Ícone Circular Sólido da Categoria */}
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className="mf-icon w-10 h-10 rounded-full flex items-center justify-center shrink-0 on-vivid"
                      style={{ backgroundColor: cat?.color || '#1877F2' }}
                    >
                      <DynamicIcon name={cat?.icon || 'Wallet'} size={17} />
                    </span>

                    {/* ZONA 2: Bloco Central de 2 Linhas com Truncate */}
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-800 dark:text-white truncate">
                        {tx.description}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {tx.paymentMethod === 'credit_card'
                          ? card?.name || 'Cartão'
                          : acc?.name || 'Conta'}{' '}
                        • {cat?.name || 'Transferência'}
                      </div>
                    </div>
                  </div>

                  {/* ZONA 3: Bloco Direito (Valor sem quebrar linha + Data curta/Status) */}
                  <div className="flex items-center gap-2.5 shrink-0">
                    <div className="text-right">
                      <div
                        className={`text-sm font-extrabold whitespace-nowrap ${
                          tx.type === 'transfer'
                            ? 'text-[#1877F2]'
                            : amount.positive ? 'text-[#109868]' : 'text-[#D94332]'
                        }`}
                      >
                        {amount.label}
                      </div>
                      <div className="text-xs text-slate-400 flex items-center justify-end gap-1 whitespace-nowrap">
                        <span>
                          {(tx.paymentMethod === 'credit_card' ? tx.purchaseDate || tx.registrationDate : tx.dueDate).slice(8, 10)}/{(tx.paymentMethod === 'credit_card' ? tx.purchaseDate || tx.registrationDate : tx.dueDate).slice(5, 7)}
                        </span>
                        {tx.status === 'paid' ? (
                          <CheckCircle2 size={12} className="text-[#109868]" />
                        ) : (
                          <Clock size={12} className="text-amber-500" />
                        )}
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onEditTx(tx)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
                        title="Editar"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTx(tx)}
                        className="p-1.5 rounded-lg hover:bg-[#D94332]/15 text-slate-400 hover:text-[#D94332] cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
    pending: (
      <div className="mf-card rounded-2xl p-5 flex flex-col">
        <div className="flex items-center justify-between mb-3">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">
            Transações pendentes
          </h3>
          <div className="flex items-center gap-1.5">
            {overdueCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#D94332]/15 text-[#D94332] whitespace-nowrap">
                {overdueCount} {overdueCount === 1 ? 'atrasada' : 'atrasadas'}
              </span>
            )}
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-500">
              {pendingItems.length}
            </span>
          </div>
        </div>
        {pendingItems.length > 0 && (
          <div className="mb-2 rounded-xl bg-slate-100 dark:bg-black/20 px-3 py-2.5 text-center">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Você tem{' '}
              <strong className="text-[#D94332]">
                {pendingItems.length} {pendingItems.length === 1 ? 'pendência' : 'pendências'}
              </strong>{' '}
              {overdueCount > 0 && (
                <>
                  {' '}({overdueCount} {overdueCount === 1 ? 'atrasada' : 'atrasadas'})
                </>
              )}{' '}
              no total de
            </p>
            <p className="text-lg font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
              {displayMoney(pendingTotal)}
            </p>
          </div>
        )}

        {pendingItems.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">
            Nenhuma pendência até este mês!
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-[17rem] overflow-y-auto pr-1">
            {pendingItems.map((item) => {
              if (item.kind === 'invoice') {
                return (
                  <div key={`invoice-${item.card.id}-${item.invoiceMonth}`} className="min-h-[3.5rem] py-2 shrink-0 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button type="button" onClick={() => onNavigateTab('cards')}
                        title={`Ver fatura de ${item.card.name}`}
                        className="mf-icon w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid cursor-pointer"
                        style={{ backgroundColor: item.card.color }}>
                        <CardIcon size={16} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-slate-800 dark:text-white truncate">
                          Fatura {item.card.name}
                        </div>
                        <div className={`text-xs truncate ${item.overdue ? 'text-[#D94332] font-semibold' : 'text-slate-400'}`}>
                          {item.overdue ? 'Venceu' : 'Vence'} dia {item.dueDate.slice(8, 10)}/{item.dueDate.slice(5, 7)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-extrabold whitespace-nowrap text-[#D94332]">
                        -{displayMoney(item.amount)}
                      </div>
                      <button type="button" onClick={() => onNavigateTab('cards')}
                        className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap">
                        Ver fatura
                      </button>
                    </div>
                  </div>
                );
              }
              const tx = item.tx;
              const cat = workspace.categories.find((c) => c.id === tx.categoryId);
              const amount = displayTransactionAmount(tx);
              return (
                <div
                  key={tx.id}
                  className="min-h-[3.5rem] py-2 shrink-0 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onToggleTxStatus(tx)}
                      title="Dar baixa / Efetivar"
                      className="mf-icon w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid cursor-pointer"
                      style={{ backgroundColor: cat?.color || '#1877F2' }}
                    >
                      <DynamicIcon name={cat?.icon || 'Tag'} size={16} />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-slate-800 dark:text-white truncate">
                        {tx.description}
                      </div>
                      <div className={`text-xs truncate ${item.overdue ? 'text-[#D94332] font-semibold' : 'text-slate-400'}`}>
                        {item.overdue ? 'Venceu' : 'Vence'} dia {tx.dueDate.slice(8, 10)}/{tx.dueDate.slice(5, 7)} •{' '}
                        {cat?.name || 'Geral'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`text-sm font-extrabold whitespace-nowrap ${
                        amount.positive ? 'text-[#109868]' : 'text-[#D94332]'
                      }`}
                    >
                      {amount.label}
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleTxStatus(tx)}
                      className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      ✓ Efetivar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
    savings: (
      <div className="mf-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="mf-title text-sm font-extrabold text-slate-900 dark:text-white">Economia mensal</h3>
          <span className="text-xs font-bold text-slate-400">
            {savingsPercent}% economizado
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block">Receitas</span>
            <span className="text-sm font-extrabold text-[#109868]">
              {displayMoney(totalMonthIncome)}
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-400 block">Despesas</span>
            <span className="text-sm font-extrabold text-[#D94332]">
              {displayMoney(totalMonthExpense)}
            </span>
          </div>
        </div>

        <div className="w-full h-3.5 rounded-full progress-track overflow-hidden flex">
          {goalBarPercent > 0 && (
            <div
              className="h-full transition-all"
              title="Guardado em objetivos"
              style={{ width: `${goalBarPercent}%`, backgroundColor: '#1877F2' }}
            />
          )}
          <div
            className="h-full transition-all"
            style={{
              width: `${goalBarPercent > 0 ? freeBarPercent : savingsPercent}%`,
              backgroundColor: monthlySavings >= 0 ? '#109868' : '#D94332',
            }}
          />
        </div>

        {hasGoals && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0 bg-[#1877F2]" />
              <span className="min-w-0">
                <span className="text-slate-400 block">Em objetivos</span>
                <span className="font-bold text-slate-800 dark:text-white">{displayMoney(goalDeposits)}</span>
              </span>
            </div>
            <div className="flex items-center gap-2 justify-end min-w-0 text-right">
              <span className="min-w-0">
                <span className="text-slate-400 block">Livre nas contas</span>
                <span className={`font-bold ${freeSavings < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-white'}`}>
                  {displayMoney(freeSavings)}
                </span>
              </span>
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${freeSavings < 0 ? 'bg-[#D94332]' : 'bg-[#109868]'}`} />
            </div>
          </div>
        )}

        <div className="text-center text-xs text-slate-300">
          Sua economia no mês está em{' '}
          <strong
            className={
              monthlySavings >= 0 ? 'text-[#109868]' : 'text-[#D94332]'
            }
          >
            {displayMoney(monthlySavings)}
          </strong>
        </div>
      </div>
    ),
    recurrence: <DashboardInsights section="recurrence" {...insightsProps} />,
    health: <DashboardInsights section="health" {...insightsProps} />,
  };

  const mainIds = layout.main.filter((c) => c.visible).map((c) => c.id);
  const sideIds = layout.side.filter((c) => c.visible).map((c) => c.id);
  const mainRows = buildDashboardRows(mainIds);

  return (
    <div className="space-y-5 animate-screen-slide">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* ===================== COLUNA PRINCIPAL ===================== */}
        {mainRows.length > 0 && (
          <div className={`${sideIds.length ? 'xl:col-span-8' : 'xl:col-span-12'} space-y-5 min-w-0`}>
            {mainRows.map((row) =>
              row.length === 1 ? (
                <React.Fragment key={row[0].id}>{cardNodes[row[0].id]}</React.Fragment>
              ) : (
                <div key={row.map((c) => c.id).join('+')} className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {row.map((cell) => (
                    <div key={cell.id} className={`${ROW_SPAN_CLASS[cell.span]} min-w-0 flex flex-col [&>*]:flex-1`}>
                      {cardNodes[cell.id]}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        )}

        {/* ===================== COLUNA LATERAL (CARDS ENXUTOS) ===================== */}
        {sideIds.length > 0 && (
          <aside className={`${mainRows.length ? 'xl:col-span-4' : 'xl:col-span-12'} space-y-5 min-w-0`}>
            {sideIds.map((id) => (
              <React.Fragment key={id}>{cardNodes[id]}</React.Fragment>
            ))}
          </aside>
        )}

        {mainRows.length === 0 && sideIds.length === 0 && (
          <div className="xl:col-span-12 mf-card rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Todos os cards do resumo estão ocultos. Use <strong>Configurar resumo</strong> no menu de opções para escolher o que aparece.
          </div>
        )}
      </div>

      {/* MODAL: DETALHAMENTO DO SALDO (o mesmo da tela de Contas) */}
      <AccountDetailsModal
        isOpen={isBalanceDetailOpen}
        onClose={() => setIsBalanceDetailOpen(false)}
        referenceLabel={formatMonthLabel(selectedMonth)}
        recordCount={visibleAccounts.length}
        consolidated={balanceSummary.consolidated}
        projected={balanceSummary.projected}
      />
    </div>
  );
}

/** Classes estáticas (o Tailwind precisa enxergar o nome completo). */
const ROW_SPAN_CLASS: Record<DashboardRowCell['span'], string> = {
  5: 'lg:col-span-5',
  6: 'lg:col-span-6',
  7: 'lg:col-span-7',
  12: 'lg:col-span-12',
};

/** Linha pequena "▲ 12% vs nov" embaixo de um valor da Visão geral. */
function DeltaHint({
  delta,
  upIsGood,
  monthLabel,
  hidden,
}: {
  delta: number | null;
  upIsGood: boolean;
  monthLabel: string;
  hidden?: boolean;
}) {
  if (delta === null || hidden) return null;
  if (delta === 0) {
    return <span className="text-[10px] font-semibold text-slate-400 whitespace-nowrap">= {monthLabel}</span>;
  }
  const good = delta > 0 === upIsGood;
  return (
    <span
      className={`text-[10px] font-bold whitespace-nowrap ${good ? 'text-[#109868]' : 'text-[#D94332]'}`}
      title={`Comparado ao mês anterior (${monthLabel})`}
    >
      {delta > 0 ? '▲' : '▼'} {Math.abs(delta)}% vs {monthLabel}
    </span>
  );
}
