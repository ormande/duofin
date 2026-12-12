import React, { useState } from 'react';
import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  isSameMonth,
  isToday,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  GlobalViewFilter,
  PaymentMethod,
  PersonRole,
  Transaction,
  TransactionType,
  WorkspaceData,
} from '../types/finance';
import { calculateCardLimitAndInvoice, formatCurrency } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import {
  TrendingDown,
  TrendingUp,
  ArrowLeftRight,
  CreditCard as CardIcon,
  Plus,
  Clock,
  ChevronRight,
  CalendarDays,
} from 'lucide-react';

interface CalendarViewProps {
  workspace: WorkspaceData;
  selectedMonth: string; // 'yyyy-MM'
  sessionRole?: PersonRole;
  viewFilter?: GlobalViewFilter;
  dateReference?: 'dueDate' | 'registrationDate';
  groupByDay?: boolean;
  considerIgnoredInTotals?: boolean;
  groupCardExpenses?: boolean;
  onOpenNewTx: (
    type: TransactionType,
    paymentMethod?: PaymentMethod,
    accountId?: string,
    customDate?: string
  ) => void;
  onEditTx: (tx: Transaction) => void;
}

const WEEKDAY_NAMES = ['DOM.', 'SEG.', 'TER.', 'QUA.', 'QUI.', 'SEX.', 'SÁB.'];

export function CalendarView({
  workspace,
  selectedMonth,
  sessionRole = 'me',
  viewFilter = 'all',
  dateReference = 'dueDate',
  groupByDay = false,
  considerIgnoredInTotals = true,
  groupCardExpenses = true,
  onOpenNewTx,
  onEditTx,
}: CalendarViewProps) {
  // Controle do modo de agrupamento de cartão (Padrão AGRUPAR_CARTAO_CALENDARIO do Minhas Finanças)
  const [groupCardMode, setGroupCardMode] = useState<boolean>(groupCardExpenses);

  // Modal de Adição Rápida aberto ao clicar no número do dia
  const [selectedDayForAdd, setSelectedDayForAdd] = useState<string | null>(null);

  // Modal para ver todas as transações de um dia (se houver muitas)
  const [dayDetailsModal, setDayDetailsModal] = useState<{
    dateStr: string;
    transactions: Transaction[];
  } | null>(null);

  // Cálculo da grade de dias do mês selecionado
  const currentMonthDate = parseISO(`${selectedMonth}-01`);
  const monthStart = startOfMonth(currentMonthDate);
  const monthEnd = endOfMonth(monthStart);
  const calendarStart = startOfWeek(monthStart, { weekStartsOn: 0 }); // Domingo
  const calendarEnd = endOfWeek(monthEnd, { weekStartsOn: 0 }); // Sábado
  const calendarDays = eachDayOfInterval({ start: calendarStart, end: calendarEnd });

  // Filtra transações pelo escopo do usuário / casal
  const visibleTransactions = workspace.transactions.filter((tx) => {
    if (viewFilter === 'all') return true;
    if (viewFilter === 'me') {
      return tx.responsibility === 'me' || tx.responsibility === 'split';
    }
    if (viewFilter === 'partner') {
      return tx.responsibility === 'partner' || tx.responsibility === 'split';
    }
    return true;
  });

  // Mapeia transações por dia (YYYY-MM-DD)
  const transactionsByDay = React.useMemo(() => {
    const map = new Map<string, Transaction[]>();

    visibleTransactions.forEach((tx) => {
      // Ignora se opção de ignorar nos totais estiver ativa
      if (!considerIgnoredInTotals && tx.isIgnored) return;

      // Se o modo de faturas agrupadas estiver ativo, compras de cartão não poluem os dias individuais
      if (groupCardMode && tx.paymentMethod === 'credit_card') {
        return;
      }

      const dateKey = dateReference === 'dueDate' ? tx.dueDate : tx.registrationDate;
      if (!dateKey) return;

      const existing = map.get(dateKey) || [];
      existing.push(tx);
      map.set(dateKey, existing);
    });

    // Se o modo agrupado estiver ativo, insere um item consolidado no dia de vencimento de cada cartão
    if (groupCardMode) {
      workspace.cards.forEach((card) => {
        const stats = calculateCardLimitAndInvoice(
          card,
          workspace.transactions,
          workspace.invoicePayments,
          selectedMonth,
          workspace.creditCardMonths || []
        );

        if (stats.monthInvoiceTotal > 0) {
          const dueDayKey = stats.dueDateStr;
          const invoiceVirtualTx: Transaction = {
            id: `cal-inv-${card.id}-${selectedMonth}`,
            description: `Fatura ${card.name}`,
            amount: stats.monthInvoiceTotal,
            type: 'expense',
            registrationDate: stats.dueDateStr,
            dueDate: stats.dueDateStr,
            status: stats.isPaid ? 'paid' : 'pending',
            paymentMethod: 'credit_card',
            cardId: card.id,
            invoiceMonth: selectedMonth,
            categoryId: '',
            tags: [],
            responsibility: card.owner === 'both' ? 'split' : sessionRole,
            paidBy: sessionRole,
            splitMode: 'percentage',
            mySharePercent: card.owner === 'both' ? 50 : 100,
            partnerSharePercent: card.owner === 'both' ? 50 : 0,
            myShareAmount: stats.monthInvoiceTotal,
            partnerShareAmount: 0,
            recurrenceType: 'single',
          };

          const existing = map.get(dueDayKey) || [];
          existing.push(invoiceVirtualTx);
          map.set(dueDayKey, existing);
        }
      });
    }

    return map;
  }, [
    visibleTransactions,
    dateReference,
    considerIgnoredInTotals,
    groupCardMode,
    workspace.cards,
    workspace.transactions,
    workspace.invoicePayments,
    workspace.creditCardMonths,
    selectedMonth,
    sessionRole,
  ]);

  // Handler de seleção de tipo no modal de criação rápida
  const handleSelectType = (type: TransactionType, paymentMethod?: PaymentMethod) => {
    if (!selectedDayForAdd) return;
    const day = selectedDayForAdd;
    setSelectedDayForAdd(null);
    onOpenNewTx(type, paymentMethod, undefined, day);
  };

  return (
    <div className="w-full h-[calc(100vh-130px)] min-h-[600px] flex flex-col bg-white dark:bg-[var(--bg-surface)] rounded-2xl border border-slate-200/80 dark:border-white/10 shadow-xs overflow-hidden select-none">
      {/* Barra de Configuração do Modo do Calendário (Padrão Minhas Finanças) */}
      <div className="px-4 py-2 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-white/5">
        <div className="flex items-center gap-1.5 font-medium">
          <CalendarDays size={14} className="text-[#1877F2]" />
          <span>Visão Mensal</span>
        </div>
        <button
          type="button"
          onClick={() => setGroupCardMode((v) => !v)}
          className={`px-3 py-1 rounded-full text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
            groupCardMode
              ? 'bg-[#1877F2] text-white shadow-xs'
              : 'bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-300/70'
          }`}
          title="Alternar entre ver cada compra no dia exato ou a fatura consolidada no vencimento (Padrão AGRUPAR_CARTAO_CALENDARIO do Minhas Finanças)"
        >
          <CardIcon size={13} />
          <span>{groupCardMode ? 'Faturas agrupadas no vencimento' : 'Compras nos dias individuais'}</span>
        </button>
      </div>

      {/* 1. CABEÇALHO DOS DIAS DA SEMANA (DOM., SEG., TER., QUA., QUI., SEX., SÁB.) */}
      <div className="mf-label grid grid-cols-7 border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-[var(--bg-surface)]/80 text-[11px] font-bold text-slate-500 dark:text-slate-400 text-center shrink-0">
        {WEEKDAY_NAMES.map((weekday, idx) => (
          <div
            key={weekday}
            className={`py-2.5 ${
              idx < 6 ? 'border-r border-slate-200/80 dark:border-white/10' : ''
            }`}
          >
            {weekday}
          </div>
        ))}
      </div>

      {/* 2. GRADE DE DIAS DO CALENDÁRIO */}
      <div className="grid grid-cols-7 flex-1 auto-rows-fr min-h-0 overflow-y-auto">
        {calendarDays.map((day, idx) => {
          const dayStr = format(day, 'yyyy-MM-dd');
          const isCurrentMonth = isSameMonth(day, currentMonthDate);
          const isDayToday = isToday(day);
          const dayFormatted = format(day, 'dd');
          const colIndex = idx % 7;
          const dayTxs = transactionsByDay.get(dayStr) || [];

          // Cálculos do dia caso "Agrupar por dia" esteja ativo
          const dayExpenses = dayTxs
            .filter((t) => t.type === 'expense')
            .reduce((sum, t) => sum + t.amount, 0);

          const dayIncome = dayTxs
            .filter((t) => t.type === 'income')
            .reduce((sum, t) => sum + t.amount, 0);

          return (
            <div
              key={dayStr}
              className={`flex flex-col p-1.5 sm:p-2 border-b border-slate-200/70 dark:border-white/5 relative group transition-colors min-h-[90px] overflow-hidden ${
                colIndex < 6 ? 'border-r border-slate-200/70 dark:border-white/5' : ''
              } ${
                isCurrentMonth
                  ? 'bg-white dark:bg-[var(--bg-surface)]'
                  : 'bg-slate-50/50 dark:bg-black/15'
              }`}
            >
              {/* TOPO DA CÉLULA: NÚMERO DO DIA CENTRALIZADO */}
              <div className="flex items-center justify-center pt-0.5 pb-1 relative shrink-0">
                {isDayToday ? (
                  /* HOJE: Círculo Azul #1877F2 (img 5) com hover que vira retângulo sutilmente mais largo */
                  <button
                    type="button"
                    onClick={() => setSelectedDayForAdd(dayStr)}
                    className="w-5 h-5 rounded-full bg-[#1877F2] text-white flex items-center justify-center font-bold text-[11px] shadow-xs cursor-pointer hover:w-auto hover:px-2 hover:rounded-[4px] hover:bg-[#1565C0] transition-all"
                    title={`Hoje (${dayFormatted}) - Clique para novo lançamento`}
                  >
                    {dayFormatted}
                  </button>
                ) : (
                  /* OUTROS DIAS: Número normal que ao passar o mouse ganha o retângulo cinza pouco mais largo */
                  <button
                    type="button"
                    onClick={() => setSelectedDayForAdd(dayStr)}
                    className={`font-semibold text-xs rounded-[4px] px-1.5 py-0.5 transition-all cursor-pointer ${
                      isCurrentMonth
                        ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-200 hover:text-slate-900 dark:hover:bg-slate-700/80 dark:hover:text-white hover:px-2.5'
                        : 'text-slate-400 dark:text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800/80 hover:text-slate-800 dark:hover:text-slate-200 hover:px-2.5'
                    }`}
                    title={`Dia ${dayFormatted} - Clique para novo lançamento`}
                  >
                    {dayFormatted}
                  </button>
                )}
              </div>

              {/* CORPO DA CÉLULA: TRANSAÇÕES OU AGRUPAMENTO */}
              <div className="flex-1 flex flex-col gap-1 overflow-hidden mt-0.5">
                {groupByDay ? (
                  /* MODO AGRUPAR POR DIA (Ativado no switch da topbar) */
                  dayTxs.length > 0 && (
                    <div className="flex flex-col gap-0.5 text-[10px] mt-0.5">
                      {dayExpenses > 0 && (
                        <div className="font-bold text-[#D94332] dark:text-rose-400 truncate flex items-center justify-between px-1 py-0.5 rounded bg-rose-50/60 dark:bg-rose-950/20">
                          <span className="truncate">Desp:</span>
                          <span>-{formatCurrency(dayExpenses)}</span>
                        </div>
                      )}
                      {dayIncome > 0 && (
                        <div className="font-bold text-[#109868] dark:text-emerald-400 truncate flex items-center justify-between px-1 py-0.5 rounded bg-emerald-50/60 dark:bg-emerald-950/20">
                          <span className="truncate">Rec:</span>
                          <span>+{formatCurrency(dayIncome)}</span>
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  /* MODO PADRÃO: LISTAGEM DE LANÇAMENTOS DO DIA */
                  <>
                    {dayTxs.slice(0, 3).map((tx) => {
                      const isExpense = tx.type === 'expense';
                      const isIncome = tx.type === 'income';
                      const isTransfer = tx.type === 'transfer';
                      const isCardExpense = isExpense && tx.paymentMethod === 'credit_card';

                      let badgeBg = 'bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300';
                      let dotColor = 'bg-slate-400';

                      if (isCardExpense) {
                        badgeBg = 'bg-blue-50 hover:bg-blue-100 text-blue-700 dark:bg-blue-950/30 dark:hover:bg-blue-950/50 dark:text-blue-300';
                        dotColor = 'bg-[#1877F2]';
                      } else if (isExpense) {
                        badgeBg = 'bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/30 dark:hover:bg-rose-950/50 dark:text-rose-300';
                        dotColor = 'bg-[#D94332]';
                      } else if (isIncome) {
                        badgeBg = 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-950/30 dark:hover:bg-emerald-950/50 dark:text-emerald-300';
                        dotColor = 'bg-[#109868]';
                      } else if (isTransfer) {
                        badgeBg = 'bg-amber-50 hover:bg-amber-100 text-amber-700 dark:bg-amber-950/30 dark:hover:bg-amber-950/50 dark:text-amber-300';
                        dotColor = 'bg-[#F0B400]';
                      }

                      return (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => onEditTx(tx)}
                          className={`w-full text-left px-1.5 py-0.5 rounded text-[10px] flex items-center justify-between gap-1 transition-all cursor-pointer font-medium ${badgeBg}`}
                          title={`${tx.description} - ${formatCurrency(tx.amount)}`}
                        >
                          <div className="flex items-center gap-1 min-w-0">
                            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColor}`} />
                            <span className="truncate">{tx.description}</span>
                          </div>
                          <span className="mf-value font-bold shrink-0">{formatCurrency(tx.amount)}</span>
                        </button>
                      );
                    })}

                    {dayTxs.length > 3 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDayDetailsModal({
                            dateStr: dayStr,
                            transactions: dayTxs,
                          })
                        }
                        className="text-[9px] font-extrabold text-[#1877F2] dark:text-[#60A5FA] hover:underline text-center w-full py-0.5 cursor-pointer"
                      >
                        +{dayTxs.length - 3} mais
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 3. MODAL DE ADIÇÃO RÁPIDA: ABERTO AO CLICAR NO NÚMERO DO DIA */}
      {selectedDayForAdd && (
        <AppModal
          isOpen={Boolean(selectedDayForAdd)}
          onClose={() => setSelectedDayForAdd(null)}
          title="Novo lançamento"
          subtitle={format(parseISO(selectedDayForAdd), "EEEE, dd 'de' MMMM", {
            locale: ptBR,
          })}
          maxWidth="md"
        >
          <div className="space-y-2 py-1">
            {/* Opção 1: Despesa */}
            <button
              type="button"
              onClick={() => handleSelectType('expense', 'account')}
              className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-between group cursor-pointer transition text-left"
            >
              <div className="flex items-center gap-3">
                <span className="mf-icon w-10 h-10 rounded-full bg-[#D94332] on-vivid text-white flex items-center justify-center shrink-0 shadow-sm">
                  <TrendingDown size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Despesa
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Conta bancária à vista ou a prazo
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Opção 2: Despesa cartão */}
            <button
              type="button"
              onClick={() => handleSelectType('expense', 'credit_card')}
              className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-between group cursor-pointer transition text-left"
            >
              <div className="flex items-center gap-3">
                <span className="mf-icon w-10 h-10 rounded-full bg-[#1877F2] on-vivid text-white flex items-center justify-center shrink-0 shadow-sm">
                  <CardIcon size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Despesa cartão
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Lançamento em fatura de cartão de crédito
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Opção 3: Receita */}
            <button
              type="button"
              onClick={() => handleSelectType('income', 'account')}
              className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-between group cursor-pointer transition text-left"
            >
              <div className="flex items-center gap-3">
                <span className="mf-icon w-10 h-10 rounded-full bg-[#109868] on-vivid text-white flex items-center justify-center shrink-0 shadow-sm">
                  <TrendingUp size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Receita
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Entrada ou rendimento financeiro
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>

            {/* Opção 4: Transferência */}
            <button
              type="button"
              onClick={() => handleSelectType('transfer')}
              className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-between group cursor-pointer transition text-left"
            >
              <div className="flex items-center gap-3">
                <span className="mf-icon w-10 h-10 rounded-full bg-[#F0B400] on-vivid text-white flex items-center justify-center shrink-0 shadow-sm">
                  <ArrowLeftRight size={18} />
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    Transferência
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Entre contas bancárias
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </AppModal>
      )}

      {/* 4. MODAL DETALHES DE TRANSAÇÕES DO DIA (SE HOUVER MAIS DE 3) */}
      {dayDetailsModal && (
        <AppModal
          isOpen={Boolean(dayDetailsModal)}
          onClose={() => setDayDetailsModal(null)}
          title={`Lançamentos de ${format(parseISO(dayDetailsModal.dateStr), 'dd/MM/yyyy')}`}
          subtitle={`${dayDetailsModal.transactions.length} registros`}
          maxWidth="lg"
        >
          <div className="space-y-1.5 max-h-80 overflow-y-auto py-1">
            {dayDetailsModal.transactions.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => {
                  setDayDetailsModal(null);
                  onEditTx(tx);
                }}
                className="w-full p-3 rounded-2xl bg-slate-50 dark:bg-white/5 hover:bg-slate-100 dark:hover:bg-white/10 border border-slate-200/80 dark:border-white/10 flex items-center justify-between cursor-pointer transition text-left"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {tx.description}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                    {tx.type === 'expense'
                      ? tx.paymentMethod === 'credit_card'
                        ? 'Despesa cartão'
                        : 'Despesa'
                      : tx.type === 'income'
                      ? 'Receita'
                      : 'Transferência'}
                  </div>
                </div>
                <div
                  className={`text-xs font-extrabold shrink-0 ${
                    tx.type === 'expense'
                      ? 'text-[#D94332]'
                      : tx.type === 'income'
                      ? 'text-[#109868]'
                      : 'text-[#F0B400]'
                  }`}
                >
                  {formatCurrency(tx.amount)}
                </div>
              </button>
            ))}
          </div>
        </AppModal>
      )}
    </div>
  );
}
