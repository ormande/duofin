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
import { AppModal } from './ui/AppModal';
import { Plus, CreditCard as CreditCardIcon } from 'lucide-react';

export interface CardDetailActions {
  onBack: () => void;
  onAddExpense: () => void;
  onEditCard: () => void;
  onAddRefund: () => void;
  onPay: () => void;
  onAdjustInvoice: () => void;
  onInstallmentInvoice: () => void;
  onViewInvoices: () => void;
  /** Usuário pode editar o cartão (não é cartão privado do parceiro) */
  canEdit: boolean;
}

interface CreditCardsViewProps {
  workspace: WorkspaceData;
  selectedMonth: string;
  sessionRole?: PersonRole;
  onSaveCard: (card: CreditCard, isEdit: boolean, openingInvoice?: number) => void;
  onDeleteCard: (cardId: string) => void;
  onSaveInvoicePayment: (payment: InvoicePayment, isEdit: boolean) => void;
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
}

export function CreditCardsView({
  workspace,
  selectedMonth,
  sessionRole = 'me',
  onSaveCard,
  onDeleteCard,
  onSaveInvoicePayment,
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
  const [evolutionCard, setEvolutionCard] = useState<CreditCard | null>(null);

  // Triggers vindos do botão + da topbar
  useEffect(() => {
    if (openNewCardTrigger && openNewCardTrigger > 0) {
      setEditingCard(null);
      setIsCardModalOpen(true);
    }
  }, [openNewCardTrigger]);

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

    onSaveInvoicePayment(res.payment, false);
    if (onSaveNewTransactions) {
      onSaveNewTransactions([res.accountDebitTx]);
    }
    if (onUpdateCreditCardMonths) {
      onUpdateCreditCardMonths(res.updatedCardMonths);
    }
    setIsPayModalOpen(false);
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

  const handleArchiveCard = (card: CreditCard) => {
    const updated: CreditCard = {
      ...card,
      archivedAt: card.archivedAt ? null : new Date().toISOString(),
    };
    onSaveCard(updated, true);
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
        canEdit: !detailItem.lockedByName,
      });
    } else {
      onActiveCardDetailChange?.(null, null);
    }
  }, [detailItem?.card?.id]);

  const payingCardStats = payingCard
    ? cardsWithStats.find((c) => c.card.id === payingCard.id)?.stats
    : null;

  const modalsNode = (
    <>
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
            Deseja excluir o cartão <strong>{cardToDelete?.name}</strong> e todos os lançamentos vinculados a ele?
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

      {/* Modal Pagar Fatura */}
      {payingCard && payingCardStats && (
        <PayInvoiceModal
          isOpen={isPayModalOpen}
          onClose={() => {
            setIsPayModalOpen(false);
            setPayingCard(null);
          }}
          card={payingCard}
          invoiceMonth={selectedMonth}
          invoiceTotal={payingCardStats.monthInvoiceTotal}
          invoicePaid={payingCardStats.monthInvoicePaid}
          invoiceRemaining={payingCardStats.monthInvoiceRemaining}
          isClosed={payingCardStats.isClosed}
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
            setInstallmentCard(null);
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
            setAdjustCard(null);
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
      {historyCard && (
        <InvoiceHistoryModal
          isOpen={isHistoryModalOpen}
          onClose={() => {
            setIsHistoryModalOpen(false);
            setHistoryCard(null);
          }}
          card={historyCard}
          selectedMonth={selectedMonth}
          workspace={workspace}
          onSelectMonth={(m) => onChangeMonth?.(m)}
          onReopenInvoice={handleReopenInvoice}
        />
      )}

      {/* Modal Evolução Anual */}
      {evolutionCard && (
        <CardEvolutionModal
          isOpen={isEvolutionModalOpen}
          onClose={() => {
            setIsEvolutionModalOpen(false);
            setEvolutionCard(null);
          }}
          card={evolutionCard}
          selectedMonth={selectedMonth}
          workspace={workspace}
        />
      )}

    </>
  );

  if (detailItem) {
    return (
      <>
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

        {modalsNode}
      </>
    );
  }

  return (
    <div className="space-y-6 animate-screen-slide">
      {workspace.cards.length === 0 ? (
        <div className="rounded-[28px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1E2536] p-12 text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center mx-auto">
            <CreditCardIcon size={28} />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {cardsWithStats.map(({ card, stats, accountName, lockedByName }) => (
            <CardTile
              key={card.id}
              card={card}
              stats={stats}
              selectedMonth={selectedMonth}
              accountName={accountName}
              lockedByName={lockedByName}
              onOpen={() => setActiveDetailCardId(card.id)}
              onAddExpense={() => onOpenNewCardExpense(card.id)}
              onEdit={() => {
                setEditingCard(card);
                setIsCardModalOpen(true);
              }}
              onDelete={() => setCardToDelete(card)}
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

      {modalsNode}
    </div>
  );
}
