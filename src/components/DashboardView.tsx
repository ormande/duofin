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
import { addMonths, format, subMonths, parseISO, differenceInDays } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  GlobalViewFilter,
  PaymentMethod,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  calculateAccountBalance,
  calculateCardLimitAndInvoice,
  calculateCoupleSettlement,
  doesTransactionMatchView,
  formatCurrency,
  getEffectiveTransactionAmount,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { UsageBar } from './ui/UsageBar';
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
  Users,
} from 'lucide-react';

interface DashboardViewProps {
  workspace: WorkspaceData;
  selectedMonth: string; // YYYY-MM
  viewFilter: GlobalViewFilter;
  dateFilterMode: 'dueDate' | 'registrationDate';
  sessionRole?: 'me' | 'partner';
  onOpenNewTx: (type: 'expense' | 'income', method?: PaymentMethod) => void;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
  onToggleTxStatus: (tx: Transaction) => void;
  onNavigateTab: (tab: string) => void;
}

function spendingMonth(tx: Transaction, dateFilterMode: 'dueDate' | 'registrationDate'): string {
  if (tx.paymentMethod === 'credit_card') {
    if (tx.recurrenceType === 'fixed') {
      return tx.invoiceMonth || tx.dueDate.slice(0, 7);
    }
    const purchaseMonth = (tx.purchaseDate || tx.registrationDate).slice(0, 7);
    // Cada parcela conta uma vez por mês, começando no mês da compra.
    if (tx.recurrenceType === 'installment' && tx.installmentNumber) {
      return format(addMonths(parseISO(`${purchaseMonth}-01`), tx.installmentNumber - 1), 'yyyy-MM');
    }
    return purchaseMonth;
  }
  return (dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate).slice(0, 7);
}

export function DashboardView({
  workspace,
  selectedMonth,
  viewFilter,
  dateFilterMode,
  onOpenNewTx,
  onEditTx,
  onDeleteTx,
  onToggleTxStatus,
  onNavigateTab,
}: DashboardViewProps) {
  const [privateMode, setPrivateMode] = useState(false);
  const [isBalanceDetailOpen, setIsBalanceDetailOpen] = useState(false);

  const meMember = workspace.members.find((m) => m.role === 'me') || {
    name: 'Membro 1',
    avatarColor: '#1877F2',
  };
  const partnerMember = workspace.members.find((m) => m.role === 'partner') || {
    name: 'Membro 2',
    avatarColor: '#E11D48',
  };

  const displayMoney = (val: number) => (privateMode ? 'R$ ••••' : formatCurrency(val));

  // Contas visíveis no filtro (ativas e não arquivadas)
  const visibleAccounts = workspace.accounts.filter((acc) => {
    if (acc.archivedAt) return false;
    if (viewFilter === 'all') return true;
    return acc.owner === viewFilter || acc.owner === 'both';
  });

  let totalInitialBalance = 0;
  let totalCurrentBalance = 0;
  let totalProjectedBalance = 0;

  for (const acc of visibleAccounts) {
    if (!acc.includeInTotal) continue;
    const bal = calculateAccountBalance(
      acc,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.accountMonthBalances || [],
      workspace.goals || []
    );
    totalInitialBalance += bal.monthInitialBalance;
    totalCurrentBalance += bal.currentBalance;
    totalProjectedBalance += bal.projectedBalance;
  }

  // Resumo inteligente dos cartões de crédito (CardResumoCartoes)
  const cardsOverview = React.useMemo(() => {
    let totalOpenInvoices = 0;
    let totalCommittedLimit = 0;
    let totalAvailableLimit = 0;
    let totalGlobalLimit = 0;

    const cardsStats = workspace.cards.map((card) => {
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
  const monthTransactions = workspace.transactions.filter((tx) => {
    if (!doesTransactionMatchView(tx, viewFilter)) return false;
    return spendingMonth(tx, dateFilterMode) === selectedMonth;
  });
  const dueMonthTransactions = workspace.transactions.filter((tx) => {
    if (!doesTransactionMatchView(tx, viewFilter)) return false;
    const month = tx.paymentMethod === 'credit_card' && tx.invoiceMonth
      ? tx.invoiceMonth
      : tx.dueDate.slice(0, 7);
    return month === selectedMonth;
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
  const monthlySavings = totalMonthIncome - totalMonthExpense;
  const savingsPercent =
    totalMonthIncome > 0
      ? Math.max(0, Math.min(100, Math.round((monthlySavings / totalMonthIncome) * 100)))
      : 0;

  // Acerto de Contas do Casal (Split)
  const settlement = calculateCoupleSettlement(
    workspace.transactions,
    selectedMonth,
    dateFilterMode
  );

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
      if (!doesTransactionMatchView(tx, viewFilter)) continue;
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
  const pendingItems = [
    ...dueMonthTransactions
      .filter((tx) => tx.status === 'pending' && tx.paymentMethod !== 'credit_card')
      .map((tx) => ({ kind: 'transaction' as const, tx, dueDate: tx.dueDate })),
    ...cardsOverview.cardsStats
      .filter(({ stats }) => stats.monthInvoiceRemaining > 0 && !stats.isPaid)
      .map(({ card, stats }) => ({ kind: 'invoice' as const, card, stats, dueDate: stats.dueDateStr })),
  ].sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const displayTransactionAmount = (tx: Transaction) => {
    const effectiveAmount = getEffectiveTransactionAmount(tx, viewFilter);
    const signedAmount = tx.type === 'expense' ? -effectiveAmount : effectiveAmount;
    return {
      positive: signedAmount >= 0,
      label: `${signedAmount < 0 ? '-' : '+'}${displayMoney(Math.abs(signedAmount))}`,
    };
  };

  return (
    <div className="space-y-5 animate-screen-slide">
      {/* ===================================================================
          LINHA 1: CARD DE SALDO (STEPPER DE 3 NÓS ESTILO MINHAS FINANÇAS)
          =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card Stepper de Saldo (Inicial -> Saldo Atual -> Previsto) */}
        <div
          onClick={() => setIsBalanceDetailOpen(true)}
          className="lg:col-span-5 mf-card rounded-2xl p-5 cursor-pointer hover:border-[#1877F2]/50 transition relative"
          title="Toque para ver o Detalhamento do Saldo"
        >
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Balanço Consolidado
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setPrivateMode((prev) => !prev);
              }}
              className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer"
              title={privateMode ? 'Mostrar valores' : 'Modo privado (ocultar valores)'}
            >
              {privateMode ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
          </div>

          {/* Stepper Horizontal de 3 Colunas (Fiel ao IMG_2139) */}
          <div className="relative grid grid-cols-3 items-start text-center pt-1">
            {/* Linha Conectora Horizontal */}
            <div className="absolute top-3.5 left-[16%] right-[50%] h-0.5 bg-[#1877F2]/40" />
            <div className="absolute top-3.5 left-[50%] right-[16%] h-0.5 border-b border-dashed border-slate-400/50" />

            {/* Nó 1: Inicial */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-6 h-6 rounded-full bg-[#1877F2] on-vivid flex items-center justify-center mb-2 shadow-xs">
                <Check size={13} strokeWidth={3} />
              </div>
              <div className={`text-xs sm:text-sm font-bold whitespace-nowrap ${totalInitialBalance < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-white'}`}>
                {displayMoney(totalInitialBalance)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">Inicial</span>
            </div>

            {/* Nó 2: Saldo Atual (Destaque Principal) */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-6 h-6 rounded-full bg-[#1877F2]/25 flex items-center justify-center mb-2">
                <div className="w-3 h-3 rounded-full bg-[#1877F2]" />
              </div>
              <div className={`text-sm sm:text-base font-extrabold whitespace-nowrap ${totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}`}>
                {displayMoney(totalCurrentBalance)}
              </div>
              <span className="text-[11px] font-semibold text-slate-300 mt-0.5">
                Saldo atual
              </span>
            </div>

            {/* Nó 3: Previsto */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="w-6 h-6 rounded-full bg-slate-500/20 text-slate-400 flex items-center justify-center mb-2">
                <Clock size={13} />
              </div>
              <div className={`text-xs sm:text-sm font-bold whitespace-nowrap ${totalProjectedBalance < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-white'}`}>
                {displayMoney(totalProjectedBalance)}
              </div>
              <span className="text-[11px] text-slate-400 mt-0.5">Previsto</span>
            </div>
          </div>
        </div>

        {/* Card Visão Geral (Fiel ao IMG_2139 Mobile e Desktop (4).jpeg) */}
        <div className="lg:col-span-7 mf-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Visão geral</h3>
            <span className="text-[11px] text-slate-400">Resumo do mês</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* 1. Contas */}
            <div
              onClick={() => onNavigateTab('accounts')}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#1877F2] on-vivid flex items-center justify-center shrink-0">
                  <Landmark size={17} />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                  Saldo nas contas
                </span>
              </div>
              <span className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ml-2 ${totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}`}>
                {displayMoney(totalCurrentBalance)}
              </span>
            </div>

            {/* 2. Receitas */}
            <div
              onClick={() => onNavigateTab('transactions')}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#109868] on-vivid flex items-center justify-center shrink-0">
                  <Plus size={18} strokeWidth={2.5} />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                  Total recebido
                </span>
              </div>
              <span className="text-xs sm:text-sm font-extrabold text-[#109868] whitespace-nowrap ml-2">
                {displayMoney(totalMonthIncome)}
              </span>
            </div>

            {/* 3. Despesas */}
            <div
              onClick={() => onNavigateTab('transactions')}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#D94332] on-vivid flex items-center justify-center shrink-0">
                  <Minus size={18} strokeWidth={2.5} />
                </div>
                <span className="text-xs font-bold text-slate-800 dark:text-white truncate">
                  Total gasto
                </span>
              </div>
              <span className="text-xs sm:text-sm font-extrabold text-[#D94332] whitespace-nowrap ml-2">
                {displayMoney(totalMonthExpense)}
              </span>
            </div>

            {/* 4. Balanço Casal / Transferências */}
            <div
              onClick={() => onNavigateTab('approvals')}
              className="flex items-center justify-between p-2.5 rounded-xl bg-slate-100 dark:bg-black/20 hover:bg-slate-200 dark:hover:bg-black/30 transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-[#F0B400] on-vivid flex items-center justify-center shrink-0">
                  {settlement.splitCount > 0 ? (
                    <Users size={16} />
                  ) : (
                    <ArrowLeftRight size={16} />
                  )}
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-bold text-slate-800 dark:text-white block truncate">
                    {settlement.splitCount > 0 ? 'Acerto do Casal' : 'Transferências'}
                  </span>
                  {settlement.splitCount > 0 && Math.abs(settlement.netBalance) > 0.01 && (
                    <span className="text-[10px] text-slate-400 block truncate">
                      {settlement.netBalance > 0
                        ? `${partnerMember.name} → ${meMember.name}`
                        : `${meMember.name} → ${partnerMember.name}`}
                    </span>
                  )}
                </div>
              </div>
              <span className="text-xs sm:text-sm font-extrabold text-[#D97706] dark:text-[#FBBF24] whitespace-nowrap ml-2">
                {displayMoney(
                  settlement.splitCount > 0
                    ? Math.abs(settlement.netBalance)
                    : monthTransfersTotal
                )}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ===================================================================
          LINHA 2: CONTAS + CARTÕES DE CRÉDITO (ESTILO IMG_2140 & DESKTOP)
          =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card Contas */}
        <div className="lg:col-span-6 mf-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Contas</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('accounts')}
              className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer hover:underline"
            >
              Gerenciar <ExternalLink size={13} />
            </button>
          </div>

          {visibleAccounts.length === 0 ? (
            <div className="py-8 text-center space-y-2">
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
            <div className="space-y-3">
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
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid"
                          style={{ backgroundColor: acc.color || '#1877F2' }}
                        >
                          <DynamicIcon name={acc.icon} size={16} />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                            {acc.name}
                          </div>
                          <div className="text-[11px] text-slate-400 flex items-center gap-1.5 truncate">
                            <span>
                              {acc.owner === 'both'
                                ? 'Conjunta Casal'
                                : acc.owner === 'me'
                                ? meMember.name
                                : partnerMember.name}
                            </span>
                            {acc.parentAccountId && (
                              <>
                                <span>•</span>
                                <span className="text-indigo-300">
                                  Subconta de {workspace.accounts.find((p) => p.id === acc.parentAccountId)?.name || 'Conta'}
                                </span>
                              </>
                            )}
                            {bal.isUsingOverdraft && (
                              <>
                                <span>•</span>
                                <span className="text-rose-400 font-bold">
                                  Usando limite ({formatCurrency(bal.overdraftUsed)})
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                          bal.currentBalance >= 0
                            ? 'text-white'
                            : 'text-[#D94332]'
                        }`}
                      >
                        {displayMoney(bal.currentBalance)}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Barra Pílula Total no Rodapé (Fiel ao IMG_2140) */}
              <div className="px-4 py-2.5 rounded-xl bg-black/25 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-300">Total</span>
                <span className={`text-sm font-extrabold whitespace-nowrap ${totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}>
                  {displayMoney(totalCurrentBalance)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Card Cartões de Crédito */}
        <div className="lg:col-span-6 mf-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Cartões de crédito</h3>
            <button
              type="button"
              onClick={() => onNavigateTab('cards')}
              className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] flex items-center gap-1 cursor-pointer hover:underline"
            >
              Ver faturas <ExternalLink size={13} />
            </button>
          </div>

          {workspace.cards.length === 0 ? (
            <div className="py-8 text-center space-y-2">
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
            <div className="space-y-3">
              {/* Resumo Global de Cartões (CardResumoCartoes do REA) */}
              <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-200/50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-400">Total faturas abertas</div>
                  <div className="text-sm font-extrabold text-[#D94332]">
                    {displayMoney(cardsOverview.totalOpenInvoices)}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase font-bold text-slate-400">Limite global disponível</div>
                  <div className="text-sm font-extrabold text-[#109868]">
                    {displayMoney(cardsOverview.totalAvailableLimit)}
                  </div>
                </div>
              </div>

              {cardsOverview.cardsStats.map(({ card, stats, alertBadge }) => {
                return (
                  <div
                    key={card.id}
                    onClick={() => onNavigateTab('cards')}
                    className="p-3.5 rounded-xl bg-slate-100 dark:bg-black/20 border border-slate-200 dark:border-white/10 space-y-2.5 cursor-pointer hover:border-[#1877F2]/40 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 on-vivid"
                          style={{ backgroundColor: card.color }}
                        >
                          <DynamicIcon name={card.icon} size={17} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                              {card.name}
                            </span>
                            {card.lastFourDigits && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-white/10 text-slate-500 dark:text-slate-400">
                                •••• {card.lastFourDigits}
                              </span>
                            )}
                            {alertBadge && (
                              <span
                                className="text-[10px] font-bold px-1.5 py-0.5 rounded-full"
                                style={{
                                  backgroundColor: `${alertBadge.color}20`,
                                  color: alertBadge.color,
                                }}
                              >
                                {alertBadge.text}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {card.brand} • Fecha dia {stats.effectiveClosingDay} • Vence dia{' '}
                            {stats.effectiveDueDay}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[10px] text-slate-400">Fatura atual</div>
                        <div
                          className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                            stats.invoiceStatus === 'paid' ? 'text-[#109868]' : 'text-[#D94332]'
                          }`}
                        >
                          {stats.invoiceStatus === 'paid'
                            ? 'Paga'
                            : displayMoney(stats.monthInvoiceRemaining)}
                        </div>
                      </div>
                    </div>

                    {/* Barra de Uso do Limite com % */}
                    <div className="space-y-1">
                      <UsageBar variant="dashboard" percent={stats.usagePercent}
                        color={stats.usagePercent > 85 ? '#D94332' : '#1877F2'} />
                      <div className="flex justify-between text-[11px] text-slate-400">
                        <span>Limite: {displayMoney(stats.totalLimit)}</span>
                        <span>
                          Disponível:{' '}
                          <strong className="text-[#109868]">
                            {displayMoney(stats.availableLimit)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ===================================================================
          LINHA 3: DESPESAS POR CATEGORIA (DONUT) + ECONOMIA MENSAL & FLUXO
          =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card Despesas por Categoria (Donut com Total no centro estilo IMG_2141) */}
        <div className="lg:col-span-5 mf-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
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
                        border: '1px solid var(--border-elevated)',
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
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {displayMoney(totalCategorizedExpense)}
                  </span>
                  <span className="text-[10px] text-slate-400">Bruto</span>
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
                          className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 on-vivid"
                          style={{ backgroundColor: item.color }}
                        >
                          <DynamicIcon name={item.icon} size={12} />
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-white truncate">
                          {item.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] text-slate-400">{pct}%</span>
                        <span className="font-bold text-slate-800 dark:text-white whitespace-nowrap">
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

        {/* Coluna Direita: Economia Mensal (IMG_2141) + Fluxo de Caixa */}
        <div className="lg:col-span-7 space-y-5">
          {/* Card Economia Mensal */}
          <div className="mf-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Economia mensal</h3>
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

            <div className="w-full h-3.5 rounded-full progress-track overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${savingsPercent}%`,
                  backgroundColor: monthlySavings >= 0 ? '#109868' : '#D94332',
                }}
              />
            </div>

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

          {/* Card Fluxo de Caixa Semestral */}
          <div className="mf-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Fluxo de caixa (Receitas x Despesas)
              </h3>
              <div className="flex items-center gap-3 text-[11px] font-bold">
                <span className="flex items-center gap-1 text-[#109868]">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#109868]" /> Receitas
                </span>
                <span className="flex items-center gap-1 text-[#D94332]">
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
                        border: '1px solid var(--border-elevated)',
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
        </div>
      </div>

      {/* ===================================================================
          LINHA 4: TRANSAÇÕES PENDENTES & ÚLTIMAS TRANSAÇÕES (LAYOUT 3 ZONAS SEM ENCAVALAR!)
          =================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Card Transações Pendentes */}
        <div className="lg:col-span-5 mf-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Transações pendentes
            </h3>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-500">
              {pendingItems.length}
            </span>
          </div>

          {pendingItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              Nenhuma conta pendente neste mês!
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-[344px] overflow-y-auto pr-1">
              {pendingItems.map((item) => {
                if (item.kind === 'invoice') {
                  return (
                    <div key={`invoice-${item.card.id}`} className="h-[68px] shrink-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <button type="button" onClick={() => onNavigateTab('cards')}
                          title={`Ver fatura de ${item.card.name}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid cursor-pointer"
                          style={{ backgroundColor: item.card.color }}>
                          <CardIcon size={16} />
                        </button>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                            Fatura {item.card.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            Vence dia {item.dueDate.slice(8, 10)}/{item.dueDate.slice(5, 7)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs sm:text-sm font-extrabold whitespace-nowrap text-[#D94332]">
                          -{displayMoney(item.stats.monthInvoiceRemaining)}
                        </div>
                        <button type="button" onClick={() => onNavigateTab('cards')}
                          className="text-[10px] font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer">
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
                    className="h-[68px] shrink-0 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleTxStatus(tx)}
                        title="Dar baixa / Efetivar"
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 on-vivid cursor-pointer"
                        style={{ backgroundColor: cat?.color || '#1877F2' }}
                      >
                        <DynamicIcon name={cat?.icon || 'Tag'} size={16} />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                          {tx.description}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          Vence dia {tx.dueDate.slice(8, 10)}/{tx.dueDate.slice(5, 7)} •{' '}
                          {cat?.name || 'Geral'}
                        </div>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                          amount.positive ? 'text-[#109868]' : 'text-[#D94332]'
                        }`}
                      >
                        {amount.label}
                      </div>
                      <button
                        type="button"
                        onClick={() => onToggleTxStatus(tx)}
                        className="text-[10px] font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer"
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

        {/* Card Últimas Transações (Grade de 3 Zonas Limpa - Zero Colisão!) */}
        <div className="lg:col-span-7 mf-card rounded-2xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Últimas transações
            </h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenNewTx('expense')}
                className="px-3 py-1.5 rounded-full btn-vivid-blue on-vivid text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus size={13} /> Novo
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('transactions')}
                className="text-xs font-bold text-[#1877F2] dark:text-[#60A5FA] hover:underline cursor-pointer"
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
            <div className="divide-y divide-slate-200 dark:divide-white/10 max-h-[344px] overflow-y-auto pr-1">
              {recentTx.map((tx) => {
                const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                const acc = workspace.accounts.find((a) => a.id === tx.accountId);
                const card = workspace.cards.find((c) => c.id === tx.cardId);
                const amount = displayTransactionAmount(tx);

                return (
                  <div
                    key={tx.id}
                    className="h-[68px] shrink-0 flex items-center justify-between gap-3"
                  >
                    {/* ZONA 1: Ícone Circular Sólido da Categoria (40x40px) */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 on-vivid"
                        style={{ backgroundColor: cat?.color || '#1877F2' }}
                      >
                        <DynamicIcon name={cat?.icon || 'Wallet'} size={17} />
                      </span>

                      {/* ZONA 2: Bloco Central de 2 Linhas com Truncate */}
                      <div className="min-w-0 flex-1">
                        <div className="text-xs sm:text-sm font-bold text-slate-800 dark:text-white truncate">
                          {tx.description}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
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
                          className={`text-xs sm:text-sm font-extrabold whitespace-nowrap ${
                            tx.type === 'transfer'
                              ? 'text-[#1877F2]'
                              : amount.positive ? 'text-[#109868]' : 'text-[#D94332]'
                          }`}
                        >
                          {amount.label}
                        </div>
                        <div className="text-[11px] text-slate-400 flex items-center justify-end gap-1">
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
      </div>

      {/* ===================================================================
          MODAL: DETALHAMENTO DO SALDO (Fiel ao IMG_2147 do Minhas Finanças)
          =================================================================== */}
      <AppModal
        isOpen={isBalanceDetailOpen}
        onClose={() => setIsBalanceDetailOpen(false)}
        title="Detalhamento do saldo"
        maxWidth="sm"
        headerColor="#1877F2"
      >
        <div className="space-y-4">
          {/* Bloco 1: Consolidado */}
          <fieldset className="border border-white/15 rounded-xl p-4 space-y-2">
            <legend className="px-2 text-xs font-bold text-[#1877F2] dark:text-[#60A5FA]">
              Consolidado (Efetivado)
            </legend>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Saldo inicial das contas</span>
              <span className={`font-semibold ${totalInitialBalance < 0 ? 'text-[#D94332]' : ''}`}>{formatCurrency(totalInitialBalance)}</span>
            </div>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Receitas efetivadas no mês</span>
              <span className="font-semibold text-[#109868]">
                +{formatCurrency(monthIncomePaid)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Despesas efetivadas no mês</span>
              <span className="font-semibold text-[#D94332]">
                -{formatCurrency(monthExpensePaid)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-between text-sm font-extrabold text-slate-900 dark:text-white">
              <span>Saldo atual</span>
              <span className={totalCurrentBalance < 0 ? 'text-[#D94332]' : 'text-[#1877F2] dark:text-[#60A5FA]'}>
                {formatCurrency(totalCurrentBalance)}
              </span>
            </div>
          </fieldset>

          {/* Bloco 2: Previsto */}
          <fieldset className="border border-white/15 rounded-xl p-4 space-y-2">
            <legend className="px-2 text-xs font-bold text-slate-300">
              Previsto até o fim do mês
            </legend>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Receitas pendentes</span>
              <span className="font-semibold text-[#109868]">
                +{formatCurrency(monthIncomePending)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-slate-300">
              <span>Despesas pendentes</span>
              <span className="font-semibold text-[#D94332]">
                -{formatCurrency(monthExpensePending)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-200 dark:border-white/10 flex justify-between text-sm font-extrabold text-slate-900 dark:text-white">
              <span>Saldo previsto</span>
              <span className={totalProjectedBalance < 0 ? 'text-[#D94332]' : ''}>{formatCurrency(totalProjectedBalance)}</span>
            </div>
          </fieldset>
        </div>
      </AppModal>
    </div>
  );
}
