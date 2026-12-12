import React, { useEffect, useMemo, useState } from 'react';
import { addMonths, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AlignLeft,
  CalendarDays,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Landmark,
  RotateCcw,
} from 'lucide-react';
import { CreditCard, PersonRole, Transaction, WorkspaceData } from '../types/finance';
import {
  computeCardInvoiceAndDueDate,
  computeInvoiceDueDateFromMonth,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { AppDatePicker } from './ui/AppDatePicker';
import { CurrencyInput } from './ui/CurrencyInput';
import { CardBrandLogo } from './ui/CardBrandLogo';

type RowIcon = React.ComponentType<{ size?: number; className?: string }>;

const ROW_BORDER = 'border-b border-slate-200 dark:border-white/10';

function Row({ icon: Icon, children }: { icon: RowIcon; children: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-4 py-3.5 min-h-[56px] ${ROW_BORDER}`}>
      <Icon size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function CategoryField({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; icon: string; color: string }[];
}) {
  const current = options.find((o) => o.value === value) || options[0];
  return (
    <div className={`py-2.5 ${ROW_BORDER}`}>
      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">{label}</div>
      <div className="relative flex items-center gap-3">
        <span
          className="mf-icon w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
          style={{ backgroundColor: current?.color || '#5C6BC0' }}
        >
          <DynamicIcon name={current?.icon || 'Shapes'} size={18} />
        </span>
        <select
          value={current?.value ?? ''}
          onChange={(e) => onChange(e.target.value)}
          className="flex-1 min-w-0 appearance-none bg-transparent text-base cursor-pointer focus:outline-hidden"
        >
          {options.map((o) => (
            <option key={o.value} value={o.value} className="text-slate-900">
              {o.label}
            </option>
          ))}
        </select>
        <ChevronDown size={16} className="text-slate-500 shrink-0 pointer-events-none" />
      </div>
    </div>
  );
}

interface RefundModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  selectedMonth: string;
  /** Cartão pré-selecionado (ex.: vindo da página de detalhes). */
  defaultCardId?: string;
  onSave: (items: Transaction[]) => void;
}

/** Modal "Novo estorno" no padrão da referência. */
export function RefundModal({
  isOpen,
  onClose,
  workspace,
  sessionRole = 'me',
  selectedMonth,
  defaultCardId,
  onSave,
}: RefundModalProps) {
  const cards = useMemo(
    () => workspace.cards.filter((c) => !c.archivedAt && (c.owner === 'both' || c.owner === sessionRole)),
    [workspace.cards, sessionRole]
  );
  const accounts = useMemo(
    () =>
      workspace.accounts.filter(
        (a) => !a.archivedAt && (a.owner === 'both' || a.owner === sessionRole)
      ),
    [workspace.accounts, sessionRole]
  );

  const parentCategories = useMemo(
    () => workspace.categories.filter((c) => c.type === 'expense' && !c.parentId),
    [workspace.categories]
  );

  const [cardId, setCardId] = useState('');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [invoiceMonth, setInvoiceMonth] = useState(selectedMonth);
  const [invoiceTouched, setInvoiceTouched] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [linkedExpenseId, setLinkedExpenseId] = useState('');

  // Transações de cartão disponíveis para vincular estorno
  const availableCardExpenses = useMemo(() => {
    return workspace.transactions
      .filter(
        (t) =>
          t.paymentMethod === 'credit_card' &&
          t.cardId === cardId &&
          !t.isRefund &&
          t.type === 'expense'
      )
      .slice(-30)
      .reverse();
  }, [workspace.transactions, cardId]);

  useEffect(() => {
    if (!isOpen) return;
    const today = format(new Date(), 'yyyy-MM-dd');
    const initialCard =
      cards.find((c) => c.id === defaultCardId) ||
      cards.find((c) => c.isMain) ||
      cards[0];
    setCardId(initialCard?.id || '');
    setDescription('');
    setAmount(0);
    setDate(today);
    setInvoiceTouched(false);
    setInvoiceMonth(
      initialCard
        ? computeCardInvoiceAndDueDate(today, initialCard).invoiceMonth
        : selectedMonth
    );
    setCategoryId(parentCategories[0]?.id || '');
    setSubcategoryId('');
    setAccountId('');
    setLinkedExpenseId('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleSelectLinkedExpense = (txId: string) => {
    setLinkedExpenseId(txId);
    if (!txId) return;
    const original = availableCardExpenses.find((t) => t.id === txId);
    if (original) {
      setDescription(`Estorno: ${original.description}`);
      setAmount(original.amount);
      setCategoryId(original.categoryId);
      setSubcategoryId(original.subcategoryId || '');
      if (original.invoiceMonth) {
        setInvoiceMonth(original.invoiceMonth);
        setInvoiceTouched(true);
      }
    }
  };

  const selectedCard: CreditCard | undefined = cards.find((c) => c.id === cardId);

  // Fatura acompanha data + cartão enquanto o usuário não ajustar manualmente
  useEffect(() => {
    if (!isOpen || invoiceTouched || !selectedCard) return;
    setInvoiceMonth(
      computeCardInvoiceAndDueDate(date, selectedCard).invoiceMonth
    );
  }, [date, selectedCard, invoiceTouched, isOpen]);

  const subcategories = useMemo(
    () => workspace.categories.filter((c) => c.parentId === categoryId),
    [workspace.categories, categoryId]
  );

  const catOptions = parentCategories.map((c) => ({
    value: c.id,
    label: c.name,
    icon: c.icon,
    color: c.color,
  }));
  const parentColor = parentCategories.find((c) => c.id === categoryId)?.color || '#5C6BC0';
  const subOptions = [
    { value: '', label: 'Outros', icon: 'Shapes', color: parentColor },
    ...subcategories.map((c) => ({
      value: c.id,
      label: c.name,
      icon: c.icon,
      color: c.color,
    })),
  ];

  const stepInvoice = (delta: number) => {
    setInvoiceTouched(true);
    setInvoiceMonth(format(addMonths(parseISO(`${invoiceMonth}-01`), delta), 'yyyy-MM'));
  };

  const invoiceLabel = (() => {
    const label = format(parseISO(`${invoiceMonth}-01`), 'MMMM, yyyy', { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  })();

  const canSave = Boolean(selectedCard) && amount > 0;

  const handleSave = () => {
    if (!selectedCard || amount <= 0) return;

    const isShared = selectedCard.owner === 'both';
    const myPct = isShared ? 50 : sessionRole === 'me' ? 100 : 0;
    const myAmount = Number(((amount * myPct) / 100).toFixed(2));
    const partnerAmount = Number((amount - myAmount).toFixed(2));
    const { dueDate } = computeInvoiceDueDateFromMonth(invoiceMonth, selectedCard.dueDay, 0);

    const tx: Transaction = {
      id: `tx-${Date.now()}`,
      description: description.trim() || 'Estorno',
      amount,
      type: 'expense',
      registrationDate: date,
      dueDate,
      status: 'pending',
      paymentMethod: 'credit_card',
      accountId: accountId || undefined,
      cardId: selectedCard.id,
      invoiceMonth,
      categoryId: categoryId || parentCategories[0]?.id || 'cat-moradia',
      subcategoryId: subcategoryId || undefined,
      tags: [],
      responsibility: isShared ? 'split' : sessionRole,
      paidBy: sessionRole,
      splitMode: 'percentage',
      mySharePercent: myPct,
      partnerSharePercent: 100 - myPct,
      myShareAmount: myAmount,
      partnerShareAmount: partnerAmount,
      recurrenceType: 'single',
      isRefund: true,
      refundedTransactionId: linkedExpenseId || undefined,
    };

    onSave([tx]);
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Novo estorno"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="px-6 py-2 rounded-full text-sm font-bold text-white bg-[#2F6FDE] shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
        >
          Salvar
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="text-slate-800 dark:text-slate-100"
      >
        {/* Cartão */}
        <div className={`flex items-center gap-4 py-3 min-h-[56px] ${ROW_BORDER}`}>
          <span className="w-10 h-10 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0">
            {selectedCard ? (
              <CardBrandLogo brand={selectedCard.brand} size={22} />
            ) : (
              <Landmark size={18} className="text-slate-500" />
            )}
          </span>
          <select
            value={cardId}
            onChange={(e) => {
              setCardId(e.target.value);
              setInvoiceTouched(false);
            }}
            className="flex-1 min-w-0 appearance-none bg-transparent text-base cursor-pointer focus:outline-hidden"
          >
            {cards.length === 0 && (
              <option value="" className="text-slate-900">
                Nenhum cartão cadastrado
              </option>
            )}
            {cards.map((c) => (
              <option key={c.id} value={c.id} className="text-slate-900">
                {c.name}
              </option>
            ))}
          </select>
          {selectedCard && <CardBrandLogo brand={selectedCard.brand} size={26} />}
          <ChevronDown size={16} className="text-slate-500 shrink-0 pointer-events-none" />
        </div>

        {/* Vincular a uma compra existente */}
        {availableCardExpenses.length > 0 && (
          <div className={`py-2.5 ${ROW_BORDER}`}>
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
              Vincular a uma compra existente (opcional)
            </div>
            <div className="relative flex items-center gap-3">
              <RotateCcw size={18} className="text-[#109868] shrink-0" />
              <select
                value={linkedExpenseId}
                onChange={(e) => handleSelectLinkedExpense(e.target.value)}
                className="flex-1 min-w-0 appearance-none bg-transparent text-sm cursor-pointer focus:outline-hidden"
              >
                <option value="" className="text-slate-900">
                  Estorno avulso (sem vínculo)
                </option>
                {availableCardExpenses.map((t) => (
                  <option key={t.id} value={t.id} className="text-slate-900">
                    {t.description} ({format(parseISO(t.registrationDate), 'dd/MM')} · R$ {t.amount.toFixed(2)})
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="text-slate-400 shrink-0 pointer-events-none" />
            </div>
          </div>
        )}

        {/* Descrição */}
        <Row icon={AlignLeft}>
          <input
            type="text"
            autoFocus
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Descrição"
            className="w-full bg-transparent text-base placeholder-slate-400 focus:outline-hidden"
          />
        </Row>

        {/* Valor */}
        <Row icon={CircleDollarSign}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-base">Valor</span>
            <div className="w-40">
              <CurrencyInput
                value={amount}
                onChange={setAmount}
                bare
                accentTextClass="text-slate-500 dark:text-slate-300"
              />
            </div>
          </div>
        </Row>

        {/* Data de lançamento */}
        <Row icon={CalendarClock}>
          <AppDatePicker label="Data de Lançamento" value={date} onChange={setDate} plain />
        </Row>

        {/* Fatura */}
        <Row icon={CalendarDays}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-base">Fatura</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => stepInvoice(-1)}
                className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Fatura anterior"
              >
                <ChevronLeft size={18} />
              </button>
              <span className="text-base min-w-[116px] text-center">{invoiceLabel}</span>
              <button
                type="button"
                onClick={() => stepInvoice(1)}
                className="w-7 h-7 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                aria-label="Próxima fatura"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        </Row>

        {/* Categoria */}
        <CategoryField
          label="Categoria"
          value={categoryId}
          onChange={(v) => {
            setCategoryId(v);
            setSubcategoryId('');
          }}
          options={catOptions.length ? catOptions : [{ value: '', label: 'Outros', icon: 'Shapes', color: '#5C6BC0' }]}
        />

        {/* Subcategoria */}
        <CategoryField
          label="Subcategoria"
          value={subcategoryId}
          onChange={setSubcategoryId}
          options={subOptions}
        />

        {/* Conta */}
        <div className="py-2.5">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1.5">Conta</div>
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0">
              <Landmark size={19} className="text-slate-600 dark:text-slate-300" />
            </span>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="flex-1 min-w-0 appearance-none bg-transparent text-base cursor-pointer focus:outline-hidden"
            >
              <option value="" className="text-slate-900">
                Nenhuma
              </option>
              {accounts.map((a) => (
                <option key={a.id} value={a.id} className="text-slate-900">
                  {a.name}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="text-slate-500 shrink-0 pointer-events-none" />
          </div>
        </div>
      </form>
    </AppModal>
  );
}
