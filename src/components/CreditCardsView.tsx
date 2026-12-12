import React, { useState, useEffect } from 'react';
import { format } from 'date-fns';
import {
  CreditCard,
  CreditCardMonth,
  InvoicePayment,
  PersonRole,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  applyInvoiceAdjustmentOperation,
  applyInvoiceInstallmentOperation,
  applyInvoicePaymentOperation,
  calculateCardLimitAndInvoice,
  computeCardInvoiceAndDueDate,
  computeInvoiceDueDateFromMonth,
  formatCurrency,
  formatMonthLabel,
  reopenInvoiceOperation,
} from '../lib/financeUtils';
import { CardTile } from './CardTile';
import { CardFormModal } from './CardFormModal';
import { RefundModal } from './RefundModal';
import { CardDetailsPage } from './CardDetailsPage';
import { PayInvoiceModal } from './PayInvoiceModal';
import { InstallmentInvoiceModal } from './InstallmentInvoiceModal';
import { AdjustInvoiceModal } from './AdjustInvoiceModal';
import { InvoiceHistoryModal } from './InvoiceHistoryModal';
import { CardEvolutionModal } from './CardEvolutionModal';
import { CardExpensesModal } from './CardExpensesModal';
import { CardIssuerLogo } from './ui/CardPicker';
import { sortCardItems } from '../lib/cardOrder';
import { AppModal } from './ui/AppModal';
import { Archive, ArrowLeft, ArrowRight, ChevronRight, Plus, CreditCard as CreditCardIcon } from 'lucide-react';

export interface CardDetailActions {
  onBack: () => void;
  onAddExpense: () => void;
  onEditCard: () => void;
  onAddRefund: () => void;
  onPay: () => void;
  onAdjustInvoice: () => void;
  onInstallmentInvoice: () => void;
  onViewInvoices: () => void;
  onMoveNextDue: () => void;
  onAssociatedExpenses: () => void;
  /** Usuário pode editar o cartão (não é cartão privado do parceiro) */
  canEdit: boolean;
}

interface CreditCardsViewProps {
  workspace: WorkspaceData;
  selectedMonth: string;
  sessionRole?: PersonRole;
  onSaveCard: (card: CreditCard, isEdit: boolean, openingInvoice?: number) => void;
  onDeleteCard: (cardId: string) => void;
  onRecordInvoicePayment: (payment: InvoicePayment, months: CreditCardMonth[]) => boolean | void;
  onDeleteInvoicePayment: (paymentId: string) => void;
  onOpenNewCardExpense: (cardId?: string) => void;
  onEditTx: (tx: Transaction) => void;
  onDuplicateTx: (tx: Transaction) => void;
  onDeleteTx: (tx: Transaction) => void;
  onSaveNewTransactions?: (txs: Transaction[]) => void;
  onChangeMonth?: (month: string) => void;
  onUpdateCreditCardMonths?: (months: CreditCardMonth[]) => void;
  onActiveCardDetailChange?: (card: CreditCard | null, actions?: CardDetailActions | null) => void;
  openNewCardTrigger?: number;
  openRefundTrigger?: number;
  /** Menu ⋮ → "Arquivados": abre a lista de cartões arquivados. */
  showArchivedTrigger?: number;
  /** Botões da barra superior: abrem histórico / evolução do primeiro cartão ativo. */
  openHistoryTrigger?: number;
  openEvolutionTrigger?: number;
  /** Menu ⋮ "Lista simples": linhas compactas no lugar dos cards. */
  simpleList?: boolean;
  /** Pílula "Faturas atuais": cada cartão mostra a fatura que ainda não fechou, sem depender do mês. */
  currentInvoices?: boolean;
  /** Atualiza lançamentos existentes (por id). */
  onUpdateTransactions?: (txs: Transaction[]) => boolean | void | Promise<boolean>;
}

export function CreditCardsView({
  workspace,
  selectedMonth,
  sessionRole = 'me',
  onSaveCard,
  onDeleteCard,
  onRecordInvoicePayment,
  onDeleteInvoicePayment,
  onOpenNewCardExpense,
  onEditTx,
  onDuplicateTx,
  onDeleteTx,
  onSaveNewTransactions,
  onChangeMonth,
  onUpdateCreditCardMonths,
  onActiveCardDetailChange,
  openNewCardTrigger,
  openRefundTrigger,
  showArchivedTrigger,
  openHistoryTrigger,
  openEvolutionTrigger,
  simpleList = false,
  currentInvoices = false,
  onUpdateTransactions,
}: CreditCardsViewProps) {
  // Controle de exibição da página de detalhes do cartão
  const [activeDetailCardId, setActiveDetailCardId] = useState<string | null>(null);

  const allowedAccounts = workspace.accounts.filter(
    (a) => !a.archivedAt && (a.owner === 'both' || a.owner === sessionRole)
  );

  // Modais de Cartão
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<CreditCard | null>(null);

  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundDefaultCardId, setRefundDefaultCardId] = useState<string | undefined>(undefined);

  const [cardToDelete, setCardToDelete] = useState<CreditCard | null>(null);
  // Aviso quando arquivar/excluir não é permitido (padrão Minhas Finanças: "Atenção").
  const [blockedNotice, setBlockedNotice] = useState<{ title: string; message: string; archiveCard?: CreditCard } | null>(null);
  const [listTab, setListTab] = useState<'active' | 'archived'>('active');

  // Modais de Ação de Fatura
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [payingCard, setPayingCard] = useState<CreditCard | null>(null);

  const [isInstallmentModalOpen, setIsInstallmentModalOpen] = useState(false);
  const [installmentCard, setInstallmentCard] = useState<CreditCard | null>(null);

  const [isAdjustModalOpen, setIsAdjustModalOpen] = useState(false);
  const [adjustCard, setAdjustCard] = useState<CreditCard | null>(null);

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyCard, setHistoryCard] = useState<CreditCard | null>(null);

  const [isEvolutionModalOpen, setIsEvolutionModalOpen] = useState(false);
  // Página do cartão: "Despesas associadas" e "Mover para o próximo vencimento".
  const [expensesCard, setExpensesCard] = useState<CreditCard | null>(null);
  const [isExpensesOpen, setIsExpensesOpen] = useState(false);
  const [moveNextCard, setMoveNextCard] = useState<CreditCard | null>(null);
  const [evolutionCard, setEvolutionCard] = useState<CreditCard | null>(null);

  // Triggers vindos do botão + da topbar
  useEffect(() => {
    if (openNewCardTrigger && openNewCardTrigger > 0) {
      setEditingCard(null);
      setIsCardModalOpen(true);
    }
  }, [openNewCardTrigger]);

  useEffect(() => {
    if (showArchivedTrigger && showArchivedTrigger > 0) {
      setActiveDetailCardId(null);
      setListTab('archived');
    }
  }, [showArchivedTrigger]);

  // Histórico / evolução pela barra superior: abrem em "Todos os cartões" (dá para trocar no modal).
  useEffect(() => {
    if (openHistoryTrigger && openHistoryTrigger > 0) {
      setHistoryCard(null);
      setIsHistoryModalOpen(true);
    }
  }, [openHistoryTrigger]);
  useEffect(() => {
    if (openEvolutionTrigger && openEvolutionTrigger > 0) {
      setEvolutionCard(null);
      setIsEvolutionModalOpen(true);
    }
  }, [openEvolutionTrigger]);

  useEffect(() => {
    if (openRefundTrigger && openRefundTrigger > 0) {
      setRefundDefaultCardId(activeDetailCardId || workspace.cards[0]?.id);
      setIsRefundModalOpen(true);
    }
  }, [openRefundTrigger, activeDetailCardId, workspace.cards]);

  const partnerMember =
    workspace.members.find((m) => m.role !== sessionRole) || workspace.members[0];

  // Cálculo de dados para cada cartão
  const cardsWithStats = workspace.cards.map((card) => {
    const stats = calculateCardLimitAndInvoice(
      card,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.creditCardMonths || []
    );
    const account = workspace.accounts.find((a) => a.id === card.defaultAccountId);
    const isPartnerPrivate = card.owner !== 'both' && card.owner !== sessionRole;
    return {
      card,
      stats,
      accountName: account?.name,
      lockedByName: isPartnerPrivate ? partnerMember?.name : undefined,
    };
  });

  const archivedCount = workspace.cards.filter((c) => c.archivedAt).length;
  // Lista na ordem salva ("Ordenar"); com "Faturas atuais", cada cartão no mês da fatura que ainda não fechou.
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const listedCards = sortCardItems(
    cardsWithStats.filter(({ card }) => (listTab === 'archived' ? Boolean(card.archivedAt) : !card.archivedAt))
  ).map((item) => {
    if (!currentInvoices || listTab === 'archived') return { ...item, month: selectedMonth };
    const month = computeCardInvoiceAndDueDate(todayStr, item.card, undefined, 0, workspace.creditCardMonths || []).invoiceMonth;
    if (month === selectedMonth) return { ...item, month };
    const stats = calculateCardLimitAndInvoice(
      item.card,
      workspace.transactions,
      workspace.invoicePayments,
      month,
      workspace.creditCardMonths || []
    );
    return { ...item, stats, month };
  });
  const openCardFromList = (cardId: string, month: string) => {
    if (month !== selectedMonth) onChangeMonth?.(month);
    setActiveDetailCardId(cardId);
  };

  const openPayInvoice = (card: CreditCard) => {
    setPayingCard(card);
    setIsPayModalOpen(true);
  };

  const handleConfirmPayInvoice = ({
    amount,
    paidDate,
    accountId,
    paymentType,
    notes,
  }: {
    amount: number;
    paidDate: string;
    accountId: string;
    paymentType: 'full' | 'partial' | 'advance';
    notes?: string;
  }) => {
    if (!payingCard) return;
    const res = applyInvoicePaymentOperation({
      card: payingCard,
      invoiceMonth: selectedMonth,
      amount,
      paidDate,
      accountId,
      paidBy: sessionRole,
      paymentType,
      existingCardMonths: workspace.creditCardMonths || [],
      existingPayments: workspace.invoicePayments,
      notes,
    });

    if (onRecordInvoicePayment(res.payment, res.updatedCardMonths) === false) return false;
    setIsPayModalOpen(false);
    return true;
  };

  const handleConfirmInstallment = ({
    totalToParcel,
    installmentCount,
    interestRateMonthlyPct,
  }: {
    totalToParcel: number;
    installmentCount: number;
    interestRateMonthlyPct: number;
  }) => {
    if (!installmentCard) return;
    const res = applyInvoiceInstallmentOperation(
      installmentCard,
      selectedMonth,
      totalToParcel,
      installmentCount,
      interestRateMonthlyPct,
      sessionRole,
      workspace.creditCardMonths || []
    );

    if (onSaveNewTransactions && res.newTransactions.length > 0) {
      onSaveNewTransactions(res.newTransactions);
    }
    if (onUpdateCreditCardMonths) {
      onUpdateCreditCardMonths(res.updatedCardMonths);
    }
    setIsInstallmentModalOpen(false);
  };

  const handleConfirmAdjustment = ({
    realAmount,
  }: {
    realAmount: number;
    difference: number;
  }) => {
    if (!adjustCard) return;
    const stats = calculateCardLimitAndInvoice(
      adjustCard,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.creditCardMonths || []
    );
    const tx = applyInvoiceAdjustmentOperation(
      adjustCard,
      selectedMonth,
      realAmount,
      stats.monthInvoiceTotal,
      sessionRole
    );
    if (tx && onSaveNewTransactions) {
      onSaveNewTransactions([tx]);
    }
    setIsAdjustModalOpen(false);
  };

  const handleReopenInvoice = (month: string) => {
    const cardId = historyCard?.id || activeDetailCardId;
    if (!cardId) return;
    const updated = reopenInvoiceOperation(
      cardId,
      month,
      workspace.creditCardMonths || []
    );
    if (onUpdateCreditCardMonths) {
      onUpdateCreditCardMonths(updated);
    }
  };

  /** Despesas do cartão ainda não quitadas (faturas em aberto e parcelas futuras). */
  const pendingCardExpenses = (card: CreditCard) =>
    workspace.transactions.filter((tx) => tx.cardId === card.id && tx.status !== 'paid');

  const handleArchiveCard = (card: CreditCard) => {
    if (!card.archivedAt) {
      const pending = pendingCardExpenses(card);
      if (pending.length > 0) {
        setBlockedNotice({
          title: 'Atenção',
          message: `Este cartão ainda tem ${pending.length} ${
            pending.length === 1 ? 'despesa' : 'despesas'
          } em faturas não pagas. Pague as faturas em aberto ou mova as despesas para outro cartão antes de arquivar.`,
        });
        return;
      }
    }
    const updated: CreditCard = {
      ...card,
      archivedAt: card.archivedAt ? null : new Date().toISOString(),
    };
    onSaveCard(updated, true);
  };

  // Excluir apaga o histórico junto; com lançamentos vinculados, o caminho é arquivar.
  const handleRequestDeleteCard = (card: CreditCard) => {
    const linked = workspace.transactions.filter((tx) => tx.cardId === card.id).length;
    if (linked > 0) {
      const canArchive = !card.archivedAt && pendingCardExpenses(card).length === 0;
      setBlockedNotice({
        title: 'Atenção',
        message: `Este cartão tem ${linked} ${linked === 1 ? 'lançamento vinculado' : 'lançamentos vinculados'}. ${
          canArchive
            ? 'Para não perder o histórico, arquive o cartão: ele sai da lista e dos totais, e as faturas antigas continuam guardadas.'
            : 'Pague as faturas em aberto ou mova as despesas para outro cartão antes de excluir.'
        }`,
        archiveCard: canArchive ? card : undefined,
      });
      return;
    }
    setCardToDelete(card);
  };

  const handleSaveCardWithInitialInvoice = (
    card: CreditCard,
    isEdit: boolean,
    openingInvoice: number
  ) => {
    onSaveCard(card, isEdit, openingInvoice);

    // Se informou uma fatura atual ao cadastrar novo cartão, cria o lançamento inicial
    if (!isEdit && openingInvoice > 0 && onSaveNewTransactions) {
      const isShared = card.owner === 'both';
      const myPct = isShared ? 50 : sessionRole === 'me' ? 100 : 0;
      const myAmount = Number(((openingInvoice * myPct) / 100).toFixed(2));
      const partnerAmount = Number((openingInvoice - myAmount).toFixed(2));
      const { dueDate } = computeInvoiceDueDateFromMonth(selectedMonth, card.dueDay, 0);

      const initTx: Transaction = {
        id: `tx-init-${Date.now()}`,
        description: 'Fatura anterior',
        amount: openingInvoice,
        type: 'expense',
        registrationDate: format(new Date(), 'yyyy-MM-dd'),
        dueDate,
        status: 'pending',
        paymentMethod: 'credit_card',
        cardId: card.id,
        invoiceMonth: selectedMonth,
        categoryId: workspace.categories.find((c) => c.type === 'expense')?.id || 'cat-moradia',
        tags: [],
        responsibility: isShared ? 'split' : sessionRole,
        paidBy: sessionRole,
        splitMode: 'percentage',
        mySharePercent: myPct,
        partnerSharePercent: 100 - myPct,
        myShareAmount: myAmount,
        partnerShareAmount: partnerAmount,
        recurrenceType: 'single',
      };
      onSaveNewTransactions([initTx]);
    }
  };

  // Se um cartão foi clicado, exibe a página de detalhes
  const detailItem = activeDetailCardId
    ? cardsWithStats.find((item) => item.card.id === activeDetailCardId)
    : null;

  useEffect(() => {
    if (detailItem) {
      onActiveCardDetailChange?.(detailItem.card, {
        onBack: () => setActiveDetailCardId(null),
        onAddExpense: () => onOpenNewCardExpense(detailItem.card.id),
        onEditCard: () => {
          setEditingCard(detailItem.card);
          setIsCardModalOpen(true);
        },
        onAddRefund: () => {
          setRefundDefaultCardId(detailItem.card.id);
          setIsRefundModalOpen(true);
        },
        onPay: () => openPayInvoice(detailItem.card),
        onAdjustInvoice: () => {
          setAdjustCard(detailItem.card);
          setIsAdjustModalOpen(true);
        },
        onInstallmentInvoice: () => {
          setInstallmentCard(detailItem.card);
          setIsInstallmentModalOpen(true);
        },
        onViewInvoices: () => {
          setHistoryCard(detailItem.card);
          setIsHistoryModalOpen(true);
        },
        onMoveNextDue: () => setMoveNextCard(detailItem.card),
        onAssociatedExpenses: () => {
          setExpensesCard(detailItem.card);
          setIsExpensesOpen(true);
        },
        canEdit: !detailItem.lockedByName,
      });
    } else {
      onActiveCardDetailChange?.(null, null);
    }
  }, [detailItem?.card?.id]);

  const payingCardStats = payingCard
    ? cardsWithStats.find((c) => c.card.id === payingCard.id)?.stats
    : null;

  // "Mover para o próximo vencimento": as compras da fatura do mês passam para a fatura seguinte.
  const moveNextInfo = (() => {
    if (!moveNextCard) return null;
    const stats = calculateCardLimitAndInvoice(
      moveNextCard,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.creditCardMonths || []
    );
    const txs = stats.invoiceTransactions.filter((tx) => (tx.invoiceMonth || tx.dueDate.slice(0, 7)) === selectedMonth);
    const hasPayment = workspace.invoicePayments.some((p) => p.cardId === moveNextCard.id && p.invoiceMonth === selectedMonth);
    const next = computeInvoiceDueDateFromMonth(selectedMonth, moveNextCard, 1, workspace.creditCardMonths || []);
    const total = txs.reduce((sum, tx) => sum + (tx.isRefund ? -tx.amount : tx.amount), 0);
    return { txs, hasPayment, next, total };
  })();

  const modalsNode = (
    <>
      <CardExpensesModal
        isOpen={isExpensesOpen}
        onClose={() => setIsExpensesOpen(false)}
        card={expensesCard}
        workspace={workspace}
        onEditTx={onEditTx}
      />

      <AppModal
        isOpen={Boolean(moveNextCard)}
        onClose={() => setMoveNextCard(null)}
        title="Mover para o próximo vencimento"
        subtitle={moveNextCard?.name}
        maxWidth="sm"
      >
        {moveNextInfo && (
          <div className="space-y-4">
            {moveNextInfo.hasPayment ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                A fatura de <strong>{formatMonthLabel(selectedMonth)}</strong> já tem pagamento registrado. Exclua o
                pagamento antes de mover as compras.
              </p>
            ) : moveNextInfo.txs.length === 0 ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                A fatura de <strong>{formatMonthLabel(selectedMonth)}</strong> não tem compras para mover.
              </p>
            ) : (
              <>
                <div className="flex items-center justify-center gap-3 text-sm font-bold text-slate-900 dark:text-white">
                  <span className="capitalize">{formatMonthLabel(selectedMonth)}</span>
                  <ArrowRight size={16} className="text-[#1877F2]" />
                  <span className="capitalize">{formatMonthLabel(moveNextInfo.next.invoiceMonth)}</span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 text-center">
                  {moveNextInfo.txs.length} {moveNextInfo.txs.length === 1 ? 'lançamento' : 'lançamentos'} (
                  {formatCurrency(moveNextInfo.total)}) passam a vencer em{' '}
                  <strong>{moveNextInfo.next.dueDate.split('-').reverse().join('/')}</strong>.
                </p>
              </>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMoveNextCard(null)}
                className="px-4 py-2 rounded-full text-sm font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                {moveNextInfo.hasPayment || moveNextInfo.txs.length === 0 ? 'Fechar' : 'Cancelar'}
              </button>
              {!moveNextInfo.hasPayment && moveNextInfo.txs.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const { next } = moveNextInfo;
                    onUpdateTransactions?.(
                      moveNextInfo.txs.map((tx) => ({ ...tx, invoiceMonth: next.invoiceMonth, dueDate: next.dueDate }))
                    );
                    setMoveNextCard(null);
                  }}
                  className="px-4 py-2 rounded-full text-sm font-bold text-white bg-[#1877F2] hover:bg-[#1466d8] cursor-pointer"
                >
                  Mover
                </button>
              )}
            </div>
          </div>
        )}
      </AppModal>
      {/* Modal Criar / Editar Cartão */}
      <CardFormModal
        isOpen={isCardModalOpen}
        onClose={() => setIsCardModalOpen(false)}
        editingCard={editingCard}
        workspace={workspace}
        sessionRole={sessionRole}
        onSave={handleSaveCardWithInitialInvoice}
      />

      {/* Modal Estorno */}
      <RefundModal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        workspace={workspace}
        sessionRole={sessionRole}
        selectedMonth={selectedMonth}
        defaultCardId={refundDefaultCardId}
        onSave={(txs) => onSaveNewTransactions?.(txs)}
      />

      {/* Modal Confirmar Exclusão de Cartão */}
      <AppModal
        isOpen={Boolean(cardToDelete)}
        onClose={() => setCardToDelete(null)}
        title="Excluir cartão de crédito"
        maxWidth="sm"
        headerColor="#D94332"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300">
            Deseja excluir o cartão <strong>{cardToDelete?.name}</strong>? Essa ação não pode ser desfeita.
          </p>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCardToDelete(null)}
              className="px-4 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                if (cardToDelete) onDeleteCard(cardToDelete.id);
                setCardToDelete(null);
              }}
              className="px-5 py-2 rounded-full text-xs font-bold text-white bg-[#D94332] hover:bg-[#b83223] cursor-pointer shadow-sm"
            >
              Excluir cartão
            </button>
          </div>
        </div>
      </AppModal>

      {/* Aviso: arquivar/excluir bloqueado */}
      <AppModal
        isOpen={Boolean(blockedNotice)}
        onClose={() => setBlockedNotice(null)}
        title={blockedNotice?.title || 'Atenção'}
        maxWidth="sm"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-700 dark:text-slate-300">{blockedNotice?.message}</p>
          <div className="flex justify-end gap-2">
            {blockedNotice?.archiveCard && (
              <button
                type="button"
                onClick={() => {
                  if (blockedNotice.archiveCard) handleArchiveCard(blockedNotice.archiveCard);
                  setBlockedNotice(null);
                }}
                className="px-4 py-2 rounded-full text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                Arquivar cartão
              </button>
            )}
            <button
              type="button"
              onClick={() => setBlockedNotice(null)}
              className="px-5 py-2 rounded-full text-xs font-bold text-white bg-[#1877F2] hover:bg-[#1565C0] cursor-pointer shadow-sm"
            >
              Ok
            </button>
          </div>
        </div>
      </AppModal>

      {/* Modal Pagar Fatura */}
      {payingCard && payingCardStats && (
        <PayInvoiceModal
          isOpen={isPayModalOpen}
          onClose={() => {
            setIsPayModalOpen(false);
          }}
          card={payingCard}
          invoiceMonth={selectedMonth}
          invoiceTotal={payingCardStats.monthInvoiceTotal}
          invoicePaid={payingCardStats.monthInvoicePaid}
          invoiceRemaining={payingCardStats.monthInvoiceRemaining}
          workspace={workspace}
          sessionRole={sessionRole}
          onConfirmPayment={handleConfirmPayInvoice}
        />
      )}

      {/* Modal Parcelar Fatura */}
      {installmentCard && (
        <InstallmentInvoiceModal
          isOpen={isInstallmentModalOpen}
          onClose={() => {
            setIsInstallmentModalOpen(false);
          }}
          card={installmentCard}
          invoiceMonth={selectedMonth}
          invoiceRemaining={
            cardsWithStats.find((c) => c.card.id === installmentCard.id)?.stats
              .monthInvoiceRemaining || 0
          }
          sessionRole={sessionRole}
          onConfirmInstallment={handleConfirmInstallment}
        />
      )}

      {/* Modal Reajustar Fatura */}
      {adjustCard && (
        <AdjustInvoiceModal
          isOpen={isAdjustModalOpen}
          onClose={() => {
            setIsAdjustModalOpen(false);
          }}
          card={adjustCard}
          invoiceMonth={selectedMonth}
          calculatedTotal={
            cardsWithStats.find((c) => c.card.id === adjustCard.id)?.stats
              .monthInvoiceTotal || 0
          }
          sessionRole={sessionRole}
          onConfirmAdjustment={handleConfirmAdjustment}
        />
      )}

      {/* Modal Histórico de Faturas */}
      {/* Sempre montado (o cartão não é zerado ao fechar), para a animação de saída rodar. */}
      <InvoiceHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        card={historyCard}
        onChangeCard={setHistoryCard}
        selectedMonth={selectedMonth}
        workspace={workspace}
        onSelectMonth={(m) => {
          // "Todos os cartões": lista de cartões no mês clicado.
          onChangeMonth?.(m);
          setActiveDetailCardId(null);
          setListTab('active');
        }}
        onOpenStatement={(m) => {
          // Cartão específico: página detalhada do cartão no mês clicado.
          onChangeMonth?.(m);
          if (historyCard) setActiveDetailCardId(historyCard.id);
        }}
        onAdjustInvoice={(m) => {
          if (!historyCard) return;
          onChangeMonth?.(m);
          setAdjustCard(historyCard);
          setIsAdjustModalOpen(true);
        }}
        onReopenInvoice={handleReopenInvoice}
        onOpenEvolution={() => {
          setEvolutionCard(historyCard);
          setIsEvolutionModalOpen(true);
        }}
      />

      {/* Modal Evolução Anual */}
      <CardEvolutionModal
        isOpen={isEvolutionModalOpen}
        onClose={() => setIsEvolutionModalOpen(false)}
        card={evolutionCard}
        onChangeCard={setEvolutionCard}
        selectedMonth={selectedMonth}
        workspace={workspace}
      />

    </>
  );

  // Os modais ficam sempre no mesmo lugar da árvore: trocar entre lista e detalhe
  // não os desmonta no meio da animação de saída.
  return (
    <>
      {detailItem ? (
          <CardDetailsPage
            card={detailItem.card}
            stats={detailItem.stats}
            workspace={workspace}
            selectedMonth={selectedMonth}
            accountName={detailItem.accountName}
            canEdit={!detailItem.lockedByName}
            onBack={() => setActiveDetailCardId(null)}
            onChangeMonth={(m) => onChangeMonth?.(m)}
            onAddExpense={() => onOpenNewCardExpense(detailItem.card.id)}
            onAddRefund={() => {
              setRefundDefaultCardId(detailItem.card.id);
              setIsRefundModalOpen(true);
            }}
            onEditCard={() => {
              setEditingCard(detailItem.card);
              setIsCardModalOpen(true);
            }}
            onPay={() => openPayInvoice(detailItem.card)}
            onEditTx={onEditTx}
            onViewInvoices={() => {
              setHistoryCard(detailItem.card);
              setIsHistoryModalOpen(true);
            }}
            onViewEvolution={() => {
              setEvolutionCard(detailItem.card);
              setIsEvolutionModalOpen(true);
            }}
            onAdjustInvoice={() => {
              setAdjustCard(detailItem.card);
              setIsAdjustModalOpen(true);
            }}
            onInstallmentInvoice={() => {
              setInstallmentCard(detailItem.card);
              setIsInstallmentModalOpen(true);
            }}
          />

      ) : (
      <div className="space-y-6 animate-screen-slide">
        {workspace.cards.length === 0 && listTab === 'active' ? (
          <div className="rounded-[28px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] p-12 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center mx-auto">
              <CreditCardIcon size={28} />
            </div>
            <h3 className="mf-title text-base font-bold text-slate-900 dark:text-white">
              Nenhum cartão de crédito cadastrado
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Cadastre seus cartões para acompanhar faturas e limites em tempo real.
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingCard(null);
                setIsCardModalOpen(true);
              }}
              className="px-6 py-2.5 rounded-full text-xs font-bold text-white bg-[#1877F2] hover:bg-[#1565C0] inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition"
            >
              <Plus size={15} />
              Cadastrar primeiro cartão
            </button>
          </div>
        ) : (
          <>
          {listTab === 'archived' ? (
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setListTab('active')}
                title="Voltar para os cartões"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer transition"
              >
                <ArrowLeft size={18} />
              </button>
              <h2 className="mf-title text-base font-extrabold text-slate-900 dark:text-white">
                Cartões arquivados {archivedCount > 0 && <span className="text-slate-400 font-semibold">({archivedCount})</span>}
              </h2>
            </div>
          ) : archivedCount > 0 && (
            <div className="flex items-center gap-2">
              {(['active', 'archived'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setListTab(tab)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold cursor-pointer transition ${
                    listTab === tab
                      ? 'bg-[#1877F2] text-white shadow-xs'
                      : 'bg-white dark:bg-[var(--bg-surface)] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-50'
                  }`}
                >
                  {tab === 'active' ? `Ativos (${workspace.cards.length - archivedCount})` : `Arquivados (${archivedCount})`}
                </button>
              ))}
            </div>
          )}
          {listedCards.length === 0 && (
            <div className="rounded-[28px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] p-12 text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-slate-100 dark:bg-white/10 text-slate-400 flex items-center justify-center mx-auto">
                <Archive size={24} />
              </div>
              <h3 className="mf-title text-base font-bold text-slate-900 dark:text-white">
                {listTab === 'archived' ? 'Nenhum cartão arquivado' : 'Todos os cartões estão arquivados'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                {listTab === 'archived'
                  ? 'Cartões que você arquivar aparecem aqui, com o histórico de faturas guardado.'
                  : 'Desarquive um cartão em "Arquivados" ou cadastre um novo.'}
              </p>
              <button
                type="button"
                onClick={() => setListTab(listTab === 'archived' ? 'active' : 'archived')}
                className="px-5 py-2 rounded-full text-xs font-bold text-white bg-[#1877F2] hover:bg-[#1565C0] inline-flex items-center gap-1.5 cursor-pointer shadow-sm transition"
              >
                {listTab === 'archived' ? (
                  <>
                    <ArrowLeft size={14} /> Voltar para os cartões
                  </>
                ) : (
                  'Ver arquivados'
                )}
              </button>
            </div>
          )}
          {currentInvoices && listTab === 'active' && listedCards.length > 0 && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Faturas atuais: cada cartão mostra a fatura que ainda não fechou, sem depender do mês escolhido.
            </p>
          )}
          {simpleList && listedCards.length > 0 ? (
            <div className="mf-card rounded-2xl overflow-hidden divide-y divide-slate-100 dark:divide-white/5">
              {listedCards.map(({ card, stats, month }) => {
                const status = stats.isPaid
                  ? { text: 'Paga', cls: 'bg-[#109868]/15 text-[#109868]' }
                  : stats.invoiceStatus === 'closed'
                    ? { text: 'Fechada', cls: 'bg-[#D94332]/15 text-[#D94332]' }
                    : { text: 'Aberta', cls: 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]' };
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => openCardFromList(card.id, month)}
                    className="w-full flex items-center gap-3 px-4 py-3 hover:bg-slate-100/70 dark:hover:bg-white/[0.04] cursor-pointer text-left transition"
                  >
                    <CardIssuerLogo card={card} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-bold text-slate-900 dark:text-white truncate">{card.name}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${status.cls}`}>{status.text}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        Vence {stats.dueDateStr.split('-').reverse().slice(0, 2).join('/')} · Disponível {formatCurrency(stats.availableLimit)}
                        {month !== selectedMonth && <span className="capitalize"> · {formatMonthLabel(month)}</span>}
                      </div>
                    </div>
                    <span className="text-sm font-extrabold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {formatCurrency(stats.monthInvoiceTotal)}
                    </span>
                    <ChevronRight size={16} className="text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-[repeat(auto-fill,minmax(min(100%,23rem),1fr))] gap-5">
            {listedCards.map(({ card, stats, accountName, lockedByName, month }) => (
              <CardTile
                key={card.id}
                card={card}
                stats={stats}
                selectedMonth={month}
                accountName={accountName}
                lockedByName={lockedByName}
                onOpen={() => openCardFromList(card.id, month)}
                onAddExpense={() => onOpenNewCardExpense(card.id)}
                onEdit={() => {
                  setEditingCard(card);
                  setIsCardModalOpen(true);
                }}
                onDelete={() => handleRequestDeleteCard(card)}
                onPay={() => openPayInvoice(card)}
                onAdjustInvoice={() => {
                  setAdjustCard(card);
                  setIsAdjustModalOpen(true);
                }}
                onInstallmentInvoice={() => {
                  setInstallmentCard(card);
                  setIsInstallmentModalOpen(true);
                }}
                onViewInvoiceHistory={() => {
                  setHistoryCard(card);
                  setIsHistoryModalOpen(true);
                }}
                onArchive={() => handleArchiveCard(card)}
              />
            ))}
          </div>
          )}
          </>
        )}

      </div>
      )}
      {modalsNode}
    </>
  );
}
