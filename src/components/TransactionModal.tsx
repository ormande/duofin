import React, { useState, useEffect, useMemo } from 'react';
import { format, addMonths, subMonths, parseISO } from 'date-fns';
import {
  BankAccount,
  Category,
  CreditCard,
  CreditCardMonth,
  CoupleMember,
  PaymentMethod,
  PersonRole,
  RecurrenceType,
  ResponsibilityType,
  SeriesEditScope,
  SplitMode,
  TagItem,
  Transaction,
  TransactionStatus,
  TransactionType,
} from '../types/finance';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { AppDatePicker } from './ui/AppDatePicker';
import { CurrencyInput } from './ui/CurrencyInput';
import {
  computeCardInvoiceAndDueDate,
  computeInvoiceDueDateFromMonth,
  formatCurrency,
  formatMonthLabel,
  getCardEffectiveCycleDates,
} from '../lib/financeUtils';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ArrowLeftRight,
  CreditCard as CardIcon,
  Landmark,
  Users,
  User,
  Repeat,
  CheckCircle2,
  Tag as TagIcon,
  RotateCcw,
  AlertTriangle,
  Plus,
  Check,
  AlignLeft,
  CircleDollarSign,
  CalendarDays,
  CalendarClock,
  FileText,
  Calculator,
  Zap,
} from 'lucide-react';

type RowIcon = React.ComponentType<{
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}>;

function FormRow({
  icon: Icon,
  children,
  borderClass,
  iconColor,
  rightAction,
}: {
  icon: RowIcon;
  children: React.ReactNode;
  borderClass: string;
  iconColor?: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3.5 py-3.5 min-h-[56px] ${borderClass}`}>
      <Icon
        size={19}
        className={iconColor ? 'shrink-0' : 'text-slate-400 shrink-0'}
        style={iconColor ? { color: iconColor } : undefined}
      />
      <div className="flex-1 min-w-0">{children}</div>
      {rightAction && <div className="shrink-0">{rightAction}</div>}
    </div>
  );
}

function ToggleRow({
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
  color,
  borderClass,
}: {
  icon: RowIcon;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  color: string;
  borderClass: string;
}) {
  return (
    <div className={`flex items-center gap-3 py-3 min-h-[56px] ${borderClass}`}>
      <Icon
        size={18}
        className="shrink-0"
        style={{ color: checked ? color : '#94A3B8' }}
      />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</div>
        {hint && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
          checked ? '' : 'bg-slate-300 dark:bg-slate-600'
        }`}
        style={checked ? { backgroundColor: color } : undefined}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

const NO_CARD_MONTHS: CreditCardMonth[] = [];

interface TransactionModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialType?: TransactionType;
  initialPaymentMethod?: PaymentMethod;
  initialAccountId?: string;
  initialCardId?: string;
  initialDate?: string;
  editingTransaction?: Transaction | null;
  duplicatingTransaction?: Transaction | null;
  sessionRole?: PersonRole;
  accounts: BankAccount[];
  cards: CreditCard[];
  cardMonths?: CreditCardMonth[];
  categories: Category[];
  tags: TagItem[];
  members: CoupleMember[];
  onSaveNew: (transactionsToCreate: Transaction[]) => void;
  onSaveEdit: (
    originalTx: Transaction,
    updatedFields: Partial<Transaction>,
    scope: SeriesEditScope
  ) => void;
  onSaveCategory?: (cat: Category, isEdit: boolean) => void;
}

export function TransactionModal({
  isOpen,
  onClose,
  initialType = 'expense',
  initialPaymentMethod = 'account',
  initialAccountId,
  initialCardId,
  initialDate,
  editingTransaction,
  duplicatingTransaction,
  sessionRole = 'me',
  accounts,
  cards,
  cardMonths = NO_CARD_MONTHS,
  categories,
  tags,
  members,
  onSaveNew,
  onSaveEdit,
  onSaveCategory,
}: TransactionModalProps) {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
  const meMember = members.find((m) => m.role === 'me') || {
    name: 'Membro 1',
    avatarColor: '#1877F2',
  };
  const partnerMember = members.find((m) => m.role === 'partner') || {
    name: 'Membro 2',
    avatarColor: '#E11D48',
  };

  const currentMember = sessionRole === 'me' ? meMember : partnerMember;

  // Regra estrita: Apenas contas ativas e cartões do usuário logado ou do casal (NUNCA privados do parceiro)
  const availableAccounts = useMemo(
    () =>
      accounts
        .filter((a) => !a.archivedAt && (a.owner === sessionRole || a.owner === 'both'))
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [accounts, sessionRole]
  );

  const defaultAccount = useMemo(
    () => availableAccounts.find((a) => a.isDefault) || availableAccounts[0],
    [availableAccounts]
  );

  const accountSelectOptions = useMemo(() => {
    return availableAccounts.map((a) => {
      const parent = a.parentAccountId ? accounts.find((p) => p.id === a.parentAccountId) : null;
      return {
        value: a.id,
        label: parent ? `${parent.name} › ${a.name}` : a.name,
        icon: a.icon,
        color: a.color,
      };
    });
  }, [availableAccounts, accounts]);

  const availableCards = useMemo(
    () => cards.filter((c) => c.owner === sessionRole || c.owner === 'both'),
    [cards, sessionRole]
  );

  const [type, setType] = useState<TransactionType>(initialType);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [registrationDate, setRegistrationDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(todayStr);
  const [status, setStatus] = useState<TransactionStatus>('paid');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(initialPaymentMethod);
  const [accountId, setAccountId] = useState(defaultAccount?.id || '');
  const [destinationAccountId, setDestinationAccountId] = useState(
    availableAccounts.find((a) => a.id !== defaultAccount?.id)?.id ||
      availableAccounts[1]?.id ||
      availableAccounts[0]?.id ||
      ''
  );
  const [cardId, setCardId] = useState(availableCards[0]?.id || '');
  const currentCard = availableCards.find((c) => c.id === cardId);
  const [invoiceMonth, setInvoiceMonth] = useState(format(new Date(), 'yyyy-MM'));
  const [invoiceManuallyChanged, setInvoiceManuallyChanged] = useState(false);
  const [categoryId, setCategoryId] = useState('');
  const [subcategoryId, setSubcategoryId] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);

  // Regra estrita de perfil: Apenas 'me'/'partner' (usuário logado) OU 'split' (Casal)
  const [responsibility, setResponsibility] = useState<ResponsibilityType>(sessionRole);
  const [splitMode, setSplitMode] = useState<SplitMode>('percentage');
  const [mySharePercent, setMySharePercent] = useState<number>(50);
  const [myShareAmount, setMyShareAmount] = useState<number>(0);
  const [partnerShareAmount, setPartnerShareAmount] = useState<number>(0);

  // Recurrence / Installment
  const [recurrenceType, setRecurrenceType] = useState<RecurrenceType>('single');
  const [totalInstallments, setTotalInstallments] = useState('2');
  const [installmentValueMode, setInstallmentValueMode] = useState<'parcel' | 'total'>('parcel');
  const [fixedMonthsCount, setFixedMonthsCount] = useState<number>(12);
  const [isRefund, setIsRefund] = useState(false);
  const [isAdvancePayment, setIsAdvancePayment] = useState(false);
  const [consumesLimit, setConsumesLimit] = useState(true);
  const [notes, setNotes] = useState('');

  // "Salvar e continuar" (estilo Minhas Finanças)
  const [saveAndContinue, setSaveAndContinue] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  // Criação rápida inline de Categoria / Subcategoria (+)
  const [inlineCatMode, setInlineCatMode] = useState<'category' | 'subcategory' | null>(null);
  const [inlineCatName, setInlineCatName] = useState('');

  // Escopo de edição para séries
  const [seriesEditScope, setSeriesEditScope] = useState<SeriesEditScope>('only_this');

  const parentCategories = categories.filter(
    (c) => c.type === (type === 'income' ? 'income' : 'expense') && !c.parentId
  );
  const subcategories = categories.filter((c) => c.parentId === categoryId);

  // Lista de faturas disponíveis (-6 meses a +24 meses)
  const invoiceOptions = useMemo(() => {
    const base = new Date();
    const list: { value: string; label: string; icon: string; color: string }[] = [];
    for (let offset = -6; offset <= 24; offset++) {
      const mStr = format(addMonths(base, offset), 'yyyy-MM');
      list.push({
        value: mStr,
        label: `Fatura ${formatMonthLabel(mStr)}`,
        icon: 'Calendar',
        color: '#1877F2',
      });
    }
    return list;
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setSavedFeedback(false);
    setInlineCatMode(null);

    const sourceTx = editingTransaction || duplicatingTransaction;
    if (sourceTx) {
      setType(sourceTx.type);
      setDescription(
        sourceTx.description.replace(/\s*\(\d+\/\d+\)$/, '')
      );
      setAmount(sourceTx.amount);
      setRegistrationDate(duplicatingTransaction ? todayStr : sourceTx.registrationDate);
      setDueDate(duplicatingTransaction ? todayStr : sourceTx.dueDate);
      setStatus(sourceTx.status);
      setPaymentMethod(sourceTx.paymentMethod);
      setAccountId(sourceTx.accountId || availableAccounts[0]?.id || '');
      setDestinationAccountId(
        sourceTx.destinationAccountId ||
          availableAccounts[1]?.id ||
          availableAccounts[0]?.id ||
          ''
      );
      setCardId(sourceTx.cardId || availableCards[0]?.id || '');
      setInvoiceMonth(sourceTx.invoiceMonth || format(new Date(), 'yyyy-MM'));
      setInvoiceManuallyChanged(true);
      setCategoryId(sourceTx.categoryId);
      setSubcategoryId(sourceTx.subcategoryId || '');
      setSelectedTags(sourceTx.tags || []);
      setResponsibility(
        'me'
      );
      setSplitMode(sourceTx.splitMode || 'percentage');
      setMySharePercent(sourceTx.mySharePercent ?? 50);
      setMyShareAmount(sourceTx.myShareAmount ?? sourceTx.amount / 2);
      setPartnerShareAmount(sourceTx.partnerShareAmount ?? sourceTx.amount / 2);
      setRecurrenceType(duplicatingTransaction ? 'single' : sourceTx.recurrenceType);
      setTotalInstallments(String(sourceTx.totalInstallments || 2));
      setInstallmentValueMode('parcel');
      setIsRefund(Boolean(sourceTx.isRefund));
      setIsAdvancePayment(Boolean(sourceTx.isAdvancePayment));
      setConsumesLimit(sourceTx.consumesLimit ?? true);
      setNotes(sourceTx.notes || '');
      setSeriesEditScope('only_this');
    } else {
      setType(initialType);
      setDescription('');
      setAmount(0);
      setRegistrationDate(initialDate || todayStr);
      setDueDate(initialDate || todayStr);
      setStatus('paid');
      const method =
        initialType === 'expense' ? initialPaymentMethod : 'account';
      setPaymentMethod(method);
      const def =
        (initialAccountId && availableAccounts.find((a) => a.id === initialAccountId)) ||
        availableAccounts.find((a) => a.isDefault) ||
        availableAccounts[0];
      setAccountId(def?.id || '');
      setDestinationAccountId(
        availableAccounts.find((a) => a.id !== def?.id)?.id || def?.id || ''
      );
      const chosenCard = (initialCardId ? availableCards.find((c) => c.id === initialCardId) : undefined) || availableCards[0];
      setCardId(chosenCard?.id || '');
      setInvoiceManuallyChanged(false);
      if (chosenCard) {
        const calc = computeCardInvoiceAndDueDate(
          initialDate || todayStr,
          chosenCard,
          undefined,
          0,
          cardMonths
        );
        setInvoiceMonth(calc.invoiceMonth);
      } else {
        setInvoiceMonth(format(new Date(), 'yyyy-MM'));
      }
      const firstCat = categories.find(
        (c) =>
          c.type === (initialType === 'income' ? 'income' : 'expense') &&
          !c.parentId
      );
      setCategoryId(firstCat?.id || '');
      setSubcategoryId('');
      setSelectedTags([]);
      setResponsibility(sessionRole);
      setSplitMode('percentage');
      setMySharePercent(50);
      setMyShareAmount(0);
      setPartnerShareAmount(0);
      setRecurrenceType('single');
      setTotalInstallments('2');
      setInstallmentValueMode('parcel');
      setFixedMonthsCount(12);
      setIsRefund(false);
      setIsAdvancePayment(false);
      setConsumesLimit(true);
      setNotes('');
    }
  }, [
    isOpen,
    editingTransaction,
    duplicatingTransaction,
    initialType,
    initialPaymentMethod,
    sessionRole,
  ]);

  // Sugere a fatura inicial automaticamente quando muda o cartão ou a data da compra (se o usuário ainda não escolheu a fatura manualmente)
  useEffect(() => {
    if (
      paymentMethod === 'credit_card' &&
      type === 'expense' &&
      !editingTransaction &&
      !invoiceManuallyChanged
    ) {
      const selectedCard = availableCards.find((c) => c.id === cardId);
      if (selectedCard && registrationDate) {
        const calc = computeCardInvoiceAndDueDate(
          registrationDate,
          selectedCard,
          undefined,
          0,
          cardMonths
        );
        setInvoiceMonth(calc.invoiceMonth);
      }
    }
  }, [paymentMethod, cardId, registrationDate, type, availableCards, cardMonths, editingTransaction, invoiceManuallyChanged]);

  //Valor efetivo de cada parcela quando parcelado
  const count =
    recurrenceType === 'installment'
      ? Math.max(2, Math.min(420, Number(totalInstallments) || 2))
      : recurrenceType === 'fixed'
      ? Math.max(2, fixedMonthsCount)
      : 1;

  const perItemAmount = useMemo(() => {
    if (
      !editingTransaction &&
      recurrenceType === 'installment' &&
      installmentValueMode === 'total' &&
      count > 1
    ) {
      return Number((amount / count).toFixed(2));
    }
    return amount;
  }, [amount, editingTransaction, recurrenceType, installmentValueMode, count]);

  // Recalcula o Split automaticamente
  useEffect(() => {
    const baseAmt = perItemAmount;
    if (responsibility === 'me') {
      setMySharePercent(100);
      setMyShareAmount(baseAmt);
      setPartnerShareAmount(0);
    } else if (responsibility === 'partner') {
      setMySharePercent(0);
      setMyShareAmount(0);
      setPartnerShareAmount(baseAmt);
    } else {
      if (splitMode === 'percentage') {
        const myVal = Number(((baseAmt * mySharePercent) / 100).toFixed(2));
        setMyShareAmount(myVal);
        setPartnerShareAmount(Number((baseAmt - myVal).toFixed(2)));
      }
    }
  }, [perItemAmount, responsibility, splitMode, mySharePercent]);

  const handleManualMyAmountChange = (val: number) => {
    const clamped = Math.min(Math.max(0, val), perItemAmount);
    setMyShareAmount(clamped);
    setPartnerShareAmount(Number((perItemAmount - clamped).toFixed(2)));
    if (perItemAmount > 0) {
      setMySharePercent(Math.round((clamped / perItemAmount) * 100));
    }
  };

  const handleManualPartnerAmountChange = (val: number) => {
    const clamped = Math.min(Math.max(0, val), perItemAmount);
    setPartnerShareAmount(clamped);
    const myVal = Number((perItemAmount - clamped).toFixed(2));
    setMyShareAmount(myVal);
    if (perItemAmount > 0) {
      setMySharePercent(Math.round((myVal / perItemAmount) * 100));
    }
  };

  const toggleTag = (tagId: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  };

  const handleCreateInlineCategory = () => {
    if (!inlineCatName.trim() || !onSaveCategory) return;
    const isSub = inlineCatMode === 'subcategory' && categoryId;
    const parentCat = categories.find((c) => c.id === categoryId);
    const newCat: Category = {
      id: `${isSub ? 'sub' : 'cat'}-${Date.now()}`,
      name: inlineCatName.trim(),
      type: type === 'income' ? 'income' : 'expense',
      icon: isSub ? parentCat?.icon || 'Tag' : type === 'income' ? 'HandCoins' : 'ShoppingBag',
      color: isSub ? parentCat?.color || '#1877F2' : type === 'income' ? '#109868' : '#D94332',
      parentId: isSub ? categoryId : null,
    };
    onSaveCategory(newCat, false);
    if (isSub) {
      setSubcategoryId(newCat.id);
    } else {
      setCategoryId(newCat.id);
      setSubcategoryId('');
    }
    setInlineCatName('');
    setInlineCatMode(null);
  };

  const executeSave = (forceKeepOpen = false) => {
    if (!description.trim() || amount <= 0) return;

    const selectedCard = availableCards.find((c) => c.id === cardId);
    const isCardExpense = type === 'expense' && paymentMethod === 'credit_card';

    if (editingTransaction) {
      // No cartão de crédito, a data de vencimento vem diretamente da fatura selecionada!
      let finalDueDate = dueDate;
      let finalInvoiceMonth = isCardExpense ? invoiceMonth : undefined;
      if (isCardExpense && selectedCard) {
        const calc = computeInvoiceDueDateFromMonth(
          invoiceMonth,
          selectedCard,
          0,
          cardMonths
        );
        finalDueDate = calc.dueDate;
        finalInvoiceMonth = calc.invoiceMonth;
      }

      const updatedFields: Partial<Transaction> = {
        type,
        description:
          editingTransaction.recurrenceType === 'installment' &&
          editingTransaction.installmentNumber &&
          editingTransaction.totalInstallments
            ? `${description.trim()} (${editingTransaction.installmentNumber}/${editingTransaction.totalInstallments})`
            : description.trim(),
        amount: perItemAmount,
        registrationDate,
        dueDate: finalDueDate,
        paidDate: !isCardExpense && status === 'paid' ? finalDueDate : undefined,
        status: isCardExpense ? 'pending' : status,
        paymentMethod: type === 'transfer' ? 'account' : paymentMethod,
        accountId:
          paymentMethod === 'account' || type === 'transfer' ? accountId : undefined,
        destinationAccountId: type === 'transfer' ? destinationAccountId : undefined,
        cardId: isCardExpense ? cardId : undefined,
        invoiceMonth: finalInvoiceMonth,
        categoryId:
          type === 'transfer'
            ? 'cat-transfer'
            : categoryId || parentCategories[0]?.id || 'cat-moradia',
        subcategoryId: subcategoryId || undefined,
        tags: selectedTags,
        responsibility,
        paidBy: sessionRole,
        splitMode,
        mySharePercent,
        partnerSharePercent: 100 - mySharePercent,
        myShareAmount,
        partnerShareAmount,
        isRefund,
        isAdvancePayment: isCardExpense ? isAdvancePayment : undefined,
        consumesLimit: isCardExpense ? consumesLimit : undefined,
        purchaseDate: isCardExpense ? registrationDate : undefined,
        notes,
      };

      onSaveEdit(editingTransaction, updatedFields, seriesEditScope);
      onClose();
      return;
    }

    const baseId = `tx-${Date.now()}`;
    const seriesId = recurrenceType !== 'single' ? `series-${Date.now()}` : undefined;
    const createdList: Transaction[] = [];

    for (let i = 0; i < count; i++) {
      let itemDueDate = dueDate;
      let itemInvoiceMonth: string | undefined = undefined;
      let itemStatus: TransactionStatus = i === 0 ? status : 'pending';

      if (isCardExpense) {
        // CORREÇÃO DEFINITIVA: Usa a Fatura Inicial escolhida (invoiceMonth) e soma +i meses sequenciais (0, 1, 2...)
        const calc = computeInvoiceDueDateFromMonth(
          invoiceMonth,
          selectedCard || 10,
          i,
          cardMonths
        );
        itemInvoiceMonth = calc.invoiceMonth;
        itemDueDate = calc.dueDate;
        itemStatus = 'pending'; // No cartão de crédito, quem é paga é a fatura
      } else if (i > 0) {
        itemDueDate = format(addMonths(parseISO(dueDate), i), 'yyyy-MM-dd');
      }

      const itemDesc =
        recurrenceType === 'installment'
          ? `${description.trim()} (${i + 1}/${count})`
          : description.trim();

      createdList.push({
        id: `${baseId}-${i + 1}`,
        description: itemDesc || 'Lançamento',
        amount: perItemAmount,
        type,
        registrationDate,
        dueDate: itemDueDate,
        paidDate: itemStatus === 'paid' ? itemDueDate : undefined,
        status: itemStatus,
        paymentMethod: type === 'transfer' ? 'account' : paymentMethod,
        accountId:
          paymentMethod === 'account' || type === 'transfer' ? accountId : undefined,
        destinationAccountId: type === 'transfer' ? destinationAccountId : undefined,
        cardId: isCardExpense ? cardId : undefined,
        invoiceMonth: itemInvoiceMonth,
        categoryId:
          type === 'transfer'
            ? 'cat-transfer'
            : categoryId || parentCategories[0]?.id || 'cat-moradia',
        subcategoryId: subcategoryId || undefined,
        tags: selectedTags,
        responsibility,
        paidBy: sessionRole,
        splitMode,
        mySharePercent:
          perItemAmount > 0
            ? Math.round((myShareAmount / perItemAmount) * 100)
            : mySharePercent,
        partnerSharePercent:
          perItemAmount > 0
            ? Math.round((partnerShareAmount / perItemAmount) * 100)
            : 100 - mySharePercent,
        myShareAmount,
        partnerShareAmount,
        recurrenceType,
        seriesId,
        installmentNumber: recurrenceType !== 'single' ? i + 1 : undefined,
        totalInstallments: recurrenceType !== 'single' ? count : undefined,
        isRefund,
        isAdvancePayment: isCardExpense ? isAdvancePayment : undefined,
        consumesLimit: isCardExpense ? consumesLimit : undefined,
        purchaseDate: isCardExpense ? registrationDate : undefined,
        notes,
      });
    }

    onSaveNew(createdList);

    if (saveAndContinue || forceKeepOpen) {
      // Mantém o modal aberto com data, conta/cartão e categoria; limpa apenas descrição e valor
      setDescription('');
      setAmount(0);
      setNotes('');
      setSavedFeedback(true);
      setTimeout(() => setSavedFeedback(false), 2500);
    } else {
      onClose();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeSave(false);
  };

  const isCardExpense = type === 'expense' && paymentMethod === 'credit_card';

  // Cor semântica dinâmica (igual ao Minhas Finanças)
  const accentColor = isCardExpense
    ? '#1877F2' // Azul para Despesa de Cartão
    : type === 'expense'
    ? '#D94332' // Vermelho para Despesa Conta
    : type === 'income'
    ? '#109868' // Verde para Receita
    : '#F0B400'; // Âmbar para Transferência

  const modalTitle = editingTransaction
    ? 'Editar Lançamento'
    : duplicatingTransaction
    ? 'Duplicar Lançamento'
    : isCardExpense
    ? 'Nova Despesa'
    : type === 'expense'
    ? 'Nova Despesa'
    : type === 'income'
    ? 'Nova Receita'
    : 'Nova Transferência';

  const modalSubtitle = isCardExpense ? 'Cartão de Crédito' : undefined;

  const rowBorder = 'border-b border-slate-200 dark:border-slate-700/70';

  const typePill = (active: boolean, activeClass: string) =>
    `flex-1 py-2 px-3 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
      active
        ? activeClass
        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/60'
    }`;

  const chip = (active: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
      active
        ? 'text-white border-transparent'
        : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
    }`;

  const selectType = (
    nextType: TransactionType,
    method: PaymentMethod
  ) => {
    setType(nextType);
    setPaymentMethod(method);
    if (nextType !== 'transfer') {
      const firstCat = categories.find(
        (c) => c.type === nextType && !c.parentId
      );
      if (firstCat) setCategoryId(firstCat.id);
      setSubcategoryId('');
    }
  };

  const canSave = description.trim().length > 0 && amount > 0;

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidth="3xl"
      headerColor={accentColor}
      headerRight={
        <button
          type="button"
          onClick={() => executeSave(false)}
          disabled={!canSave}
          className="px-6 py-2 rounded-full text-sm font-bold text-white shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
          style={{ backgroundColor: accentColor }}
        >
          Salvar
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {savedFeedback && (
          <div className="p-3 rounded-2xl bg-[#109868]/10 border border-[#109868]/30 text-xs font-bold text-[#109868] flex items-center gap-2">
            <CheckCircle2 size={15} />
            Salvo com sucesso! Preencha a próxima descrição e valor.
          </div>
        )}

        {/* Seletor de operação (pílula única, sem sobreposição) */}
        {!editingTransaction && (
          <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-900/60 overflow-x-auto">
            <button
              type="button"
              onClick={() => selectType('expense', 'account')}
              className={typePill(
                type === 'expense' && paymentMethod === 'account',
                'bg-[#D94332] text-white shadow-sm'
              )}
            >
              <ArrowDownCircle size={14} /> Despesa
            </button>
            <button
              type="button"
              onClick={() => selectType('expense', 'credit_card')}
              className={typePill(
                type === 'expense' && paymentMethod === 'credit_card',
                'bg-[#1877F2] text-white shadow-sm'
              )}
            >
              <CardIcon size={14} /> Cartão
            </button>
            <button
              type="button"
              onClick={() => selectType('income', 'account')}
              className={typePill(
                type === 'income',
                'bg-[#109868] text-white shadow-sm'
              )}
            >
              <ArrowUpCircle size={14} /> Receita
            </button>
            <button
              type="button"
              onClick={() => selectType('transfer', 'account')}
              className={typePill(
                type === 'transfer',
                'bg-[#F0B400] text-white shadow-sm'
              )}
            >
              <ArrowLeftRight size={14} /> Transferir
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 md:gap-x-10">
          {/* ============ COLUNA ESQUERDA ============ */}
          <div>
            {/* Descrição */}
            <FormRow icon={AlignLeft} borderClass={rowBorder}>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={
                  isCardExpense
                    ? 'Descrição (Ex: Compra Amazon, Uber...)'
                    : type === 'expense'
                    ? 'Descrição (Ex: Aluguel, Mercado...)'
                    : type === 'income'
                    ? 'Descrição (Ex: Salário, Freelance...)'
                    : 'Descrição (Ex: Transferência para Reserva)'
                }
                className="w-full bg-transparent outline-none text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 py-1"
              />
            </FormRow>

            {/* Valor */}
            <FormRow icon={CircleDollarSign} borderClass={rowBorder} iconColor={accentColor}>
              {!editingTransaction &&
                recurrenceType === 'installment' &&
                installmentValueMode === 'parcel' && (
                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                    Valor de cada parcela
                  </div>
                )}
              <CurrencyInput
                plain
                value={amount}
                onChange={setAmount}
                required
                accentTextClass="text-slate-900 dark:text-white"
              />
            </FormRow>

            {/* Recorrência / Parcelamento */}
            {!editingTransaction && (
              <div className={rowBorder}>
                <FormRow icon={Repeat} borderClass="">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setRecurrenceType('single')}
                      className={chip(recurrenceType === 'single')}
                      style={recurrenceType === 'single' ? { backgroundColor: accentColor } : undefined}
                    >
                      Não recorrente
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecurrenceType('installment')}
                      className={chip(recurrenceType === 'installment')}
                      style={recurrenceType === 'installment' ? { backgroundColor: accentColor } : undefined}
                    >
                      Parcelada
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecurrenceType('fixed')}
                      className={chip(recurrenceType === 'fixed')}
                      style={recurrenceType === 'fixed' ? { backgroundColor: accentColor } : undefined}
                    >
                      Fixa mensal
                    </button>
                  </div>
                </FormRow>

                {recurrenceType === 'installment' && (
                  <div className="pl-8 pb-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                        Nº de parcelas
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={3}
                        aria-label="Número de parcelas"
                        value={totalInstallments}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '');
                          setTotalInstallments(digits === '' ? '' : String(Math.min(420, Number(digits))));
                        }}
                        onBlur={() => setTotalInstallments(String(Math.max(2, Math.min(420, Number(totalInstallments) || 2))))}
                        className="w-20 mf-input rounded-full px-3 py-1.5 text-sm font-bold text-center text-slate-900 dark:text-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInstallmentValueMode('parcel')}
                        className={`py-1.5 px-2 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                          installmentValueMode === 'parcel'
                            ? 'bg-[#1877F2]/15 border-[#1877F2] text-[#1877F2] dark:text-[#60A5FA]'
                            : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Valor da parcela
                      </button>
                      <button
                        type="button"
                        onClick={() => setInstallmentValueMode('total')}
                        className={`py-1.5 px-2 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                          installmentValueMode === 'total'
                            ? 'bg-[#1877F2]/15 border-[#1877F2] text-[#1877F2] dark:text-[#60A5FA]'
                            : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        Dividir o total
                      </button>
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {count}x de {formatCurrency(perItemAmount)}
                    </div>
                  </div>
                )}

                {recurrenceType === 'fixed' && (
                  <div className="pl-8 pb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Projetar por quantos meses
                    </span>
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={fixedMonthsCount}
                      onChange={(e) =>
                        setFixedMonthsCount(Math.max(2, Number(e.target.value)))
                      }
                      className="w-20 mf-input rounded-full px-3 py-1.5 text-sm font-bold text-center text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>
            )}

            {isCardExpense ? (
              <>
                {/* Cartão (sem data de vencimento: o vencimento é o da fatura) */}
                <FormRow icon={CardIcon} borderClass={rowBorder}>
                  <AppSelect
                    plain
                    label="Cartão de crédito"
                    value={cardId}
                    onChange={(val) => {
                      setCardId(val);
                      setInvoiceManuallyChanged(false);
                    }}
                    options={availableCards.map((c) => ({
                      value: c.id,
                      label: c.name,
                      icon: c.icon,
                      color: c.color,
                    }))}
                  />
                </FormRow>

                <FormRow icon={CalendarDays} borderClass={rowBorder}>
                  <AppSelect
                    plain
                    label="Fatura"
                    value={invoiceMonth}
                    onChange={(val) => {
                      setInvoiceMonth(val);
                      setInvoiceManuallyChanged(true);
                    }}
                    options={invoiceOptions}
                  />
                </FormRow>

                <FormRow icon={CalendarClock} borderClass={rowBorder}>
                  <AppDatePicker
                    plain
                    label="Data da compra"
                    value={registrationDate}
                    onChange={setRegistrationDate}
                    accentColor={accentColor}
                  />
                </FormRow>

                {currentCard && (
                  <div className="py-2 px-1 text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between border-b border-slate-100 dark:border-white/5">
                    <span>Ciclo da fatura {formatMonthLabel(invoiceMonth)}:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Fecha dia {currentCard.closingDay} · Vence dia {currentCard.dueDay}
                    </span>
                  </div>
                )}

                <ToggleRow
                  icon={Zap}
                  label="Adiantamento de fatura"
                  checked={isAdvancePayment}
                  onChange={setIsAdvancePayment}
                  color="#1877F2"
                  borderClass={rowBorder}
                />

                <ToggleRow
                  icon={CardIcon}
                  label="Consome limite do cartão"
                  checked={consumesLimit}
                  onChange={setConsumesLimit}
                  color="#1877F2"
                  borderClass={rowBorder}
                />
              </>
            ) : (
              <>
                <FormRow icon={CalendarDays} borderClass={rowBorder}>
                  <AppDatePicker
                    plain
                    label="Data de vencimento"
                    value={dueDate}
                    onChange={setDueDate}
                    accentColor={accentColor}
                  />
                </FormRow>

                <ToggleRow
                  icon={CheckCircle2}
                  label={type === 'income' ? 'Recebida (efetivada)' : 'Paga (efetivada)'}
                  checked={status === 'paid'}
                  onChange={(v) => setStatus(v ? 'paid' : 'pending')}
                  color={accentColor}
                  borderClass={rowBorder}
                />
              </>
            )}

            {/* Categoria / Subcategoria */}
            {false && type !== 'transfer' && (
              <>
                <div className={`flex items-center gap-2 py-2 ${rowBorder}`}>
                  <div className="flex-1 min-w-0 pl-1">
                    <AppSelect
                      plain
                      label="Categoria"
                      value={categoryId}
                      onChange={(val) => {
                        setCategoryId(val);
                        setSubcategoryId('');
                      }}
                      options={parentCategories.map((c) => ({
                        value: c.id,
                        label: c.name,
                        icon: c.icon,
                        color: c.color,
                      }))}
                    />
                  </div>
                  {onSaveCategory && (
                    <button
                      type="button"
                      onClick={() =>
                        setInlineCatMode((prev) => (prev === 'category' ? null : 'category'))
                      }
                      title="Criar nova categoria"
                      className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer transition"
                    >
                      <Plus size={18} />
                    </button>
                  )}
                </div>

                <div className={`flex items-center gap-2 py-2 ${rowBorder}`}>
                  <div className="flex-1 min-w-0 pl-1">
                    <AppSelect
                      plain
                      label="Subcategoria"
                      value={subcategoryId}
                      onChange={setSubcategoryId}
                      options={[
                        { value: '', label: 'Nenhuma / Geral', icon: 'Tag', color: '#64748B' },
                        ...subcategories.map((sub) => ({
                          value: sub.id,
                          label: sub.name,
                          icon: sub.icon,
                          color: sub.color,
                        })),
                      ]}
                    />
                  </div>
                  {onSaveCategory && categoryId && (
                    <button
                      type="button"
                      onClick={() =>
                        setInlineCatMode((prev) =>
                          prev === 'subcategory' ? null : 'subcategory'
                        )
                      }
                      title="Criar nova subcategoria"
                      className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer transition"
                    >
                      <Plus size={18} />
                    </button>
                  )}
                </div>

                {inlineCatMode && (
                  <div className={`py-3 flex items-center gap-2 ${rowBorder}`}>
                    <input
                      type="text"
                      value={inlineCatName}
                      onChange={(e) => setInlineCatName(e.target.value)}
                      placeholder={
                        inlineCatMode === 'category'
                          ? 'Nome da nova categoria...'
                          : 'Nome da nova subcategoria...'
                      }
                      className="flex-1 mf-input rounded-full px-4 py-2 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleCreateInlineCategory}
                      className="px-4 py-2 rounded-full bg-[#1877F2] text-white text-xs font-bold cursor-pointer flex items-center gap-1"
                    >
                      <Check size={13} /> Criar
                    </button>
                  </div>
                )}
              </>
            )}

            {/* Conta */}
            {!isCardExpense && type === 'transfer' && (
              <>
                <FormRow icon={Landmark} borderClass={rowBorder}>
                  <AppSelect
                    plain
                    label="Conta de origem (sai de)"
                    value={accountId}
                    onChange={setAccountId}
                    options={accountSelectOptions}
                  />
                </FormRow>
                <FormRow icon={Landmark} borderClass={rowBorder}>
                  <AppSelect
                    plain
                    label="Conta de destino (entra em)"
                    value={destinationAccountId}
                    onChange={setDestinationAccountId}
                    options={accountSelectOptions}
                  />
                </FormRow>
              </>
            )}
            {!isCardExpense && type !== 'transfer' && (
              <FormRow icon={Landmark} borderClass={rowBorder}>
                <AppSelect
                  plain
                  label={type === 'income' ? 'Conta de destino' : 'Conta'}
                  value={accountId}
                  onChange={setAccountId}
                  options={accountSelectOptions}
                />
              </FormRow>
            )}
          </div>

          {/* ============ COLUNA DIREITA ============ */}
          <div>
            {/* Para quem é o lançamento: apenas "Para mim" ou "Casal" */}
            {type !== 'transfer' && (
              <div className={`py-3 ${rowBorder}`}>
                <div className="flex items-center gap-3 mb-2.5">
                  <Users size={18} className="text-slate-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Lançamento para
                  </span>
                </div>
                <div className="pl-8">
                  <div className="flex items-center gap-1 p-1 rounded-full bg-slate-100 dark:bg-slate-900/60">
                    <button
                      type="button"
                      onClick={() => setResponsibility(sessionRole)}
                      className={typePill(
                        responsibility === sessionRole,
                        'bg-[#1877F2] text-white shadow-sm'
                      )}
                    >
                      <User size={13} />
                      <span className="truncate max-w-[110px]">{currentMember.name}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setResponsibility('split')}
                      className={typePill(
                        responsibility === 'split',
                        'bg-[#1877F2] text-white shadow-sm'
                      )}
                    >
                      <Users size={13} /> Casal
                    </button>
                  </div>

                  {responsibility === 'split' && (
                    <div className="pt-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Divisão
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => setSplitMode('percentage')}
                            className={chip(splitMode === 'percentage')}
                            style={splitMode === 'percentage' ? { backgroundColor: '#1877F2' } : undefined}
                          >
                            %
                          </button>
                          <button
                            type="button"
                            onClick={() => setSplitMode('manual')}
                            className={chip(splitMode === 'manual')}
                            style={splitMode === 'manual' ? { backgroundColor: '#1877F2' } : undefined}
                          >
                            R$
                          </button>
                        </div>
                      </div>

                      {splitMode === 'percentage' ? (
                        <div className="space-y-1.5">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={mySharePercent}
                            onChange={(e) => setMySharePercent(Number(e.target.value))}
                            className="w-full accent-[#1877F2] cursor-pointer"
                          />
                          <div className="flex justify-between gap-2 text-[11px] font-bold">
                            <span className="text-[#1877F2] truncate">
                              {meMember.name}: {mySharePercent}% ({formatCurrency(myShareAmount)})
                            </span>
                            <span className="text-[#E11D48] truncate text-right">
                              {partnerMember.name}: {100 - mySharePercent}% (
                              {formatCurrency(partnerShareAmount)})
                            </span>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <CurrencyInput
                            label={meMember.name}
                            value={myShareAmount}
                            onChange={handleManualMyAmountChange}
                          />
                          <CurrencyInput
                            label={partnerMember.name}
                            value={partnerShareAmount}
                            onChange={handleManualPartnerAmountChange}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Tags */}
            {tags.length > 0 && (
              <div className={`py-3 ${rowBorder}`}>
                <div className="flex items-center gap-3 mb-2">
                  <TagIcon size={18} className="text-slate-400 shrink-0" />
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Tags
                  </span>
                </div>
                <div className="pl-8 flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = selectedTags.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTag(t.id)}
                        className={`px-3 py-1 rounded-full text-xs font-bold transition cursor-pointer border ${
                          active
                            ? 'text-white border-transparent'
                            : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                        }`}
                        style={active ? { backgroundColor: t.color } : undefined}
                      >
                        #{t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Data de lançamento (somente fora do cartão) */}
            {!isCardExpense && (
              <FormRow icon={CalendarClock} borderClass={rowBorder}>
                <AppDatePicker
                  plain
                  label="Data de lançamento"
                  value={registrationDate}
                  onChange={setRegistrationDate}
                  accentColor={accentColor}
                />
              </FormRow>
            )}

            {/* Observações */}
            <FormRow icon={FileText} borderClass={rowBorder}>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações e hashtags"
                className="w-full bg-transparent outline-none text-sm text-slate-900 dark:text-white placeholder-slate-400 py-1"
              />
            </FormRow>

            {isCardExpense && (
              <ToggleRow
                icon={RotateCcw}
                label="Estorno / crédito na fatura"
                checked={isRefund}
                onChange={setIsRefund}
                color="#109868"
                borderClass={rowBorder}
              />
            )}

            {!editingTransaction && (
              <ToggleRow
                icon={Repeat}
                label="Salvar e continuar"
                hint="Mantém o formulário aberto para o próximo lançamento"
                checked={saveAndContinue}
                onChange={setSaveAndContinue}
                color={accentColor}
                borderClass=""
              />
            )}
          </div>
        </div>

        {/* Escopo de edição quando é parcela / conta fixa */}
        {editingTransaction &&
          editingTransaction.recurrenceType !== 'single' &&
          editingTransaction.seriesId && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-600 dark:text-amber-400">
                <AlertTriangle size={15} />
                Aplicar alteração nas parcelas/recorrências:
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSeriesEditScope('only_this')}
                  className={`p-3 rounded-2xl text-xs font-bold border text-left cursor-pointer transition ${
                    seriesEditScope === 'only_this'
                      ? 'bg-amber-500/20 border-amber-500 text-slate-900 dark:text-white'
                      : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Somente esta parcela
                </button>
                <button
                  type="button"
                  onClick={() => setSeriesEditScope('this_and_future')}
                  className={`p-3 rounded-2xl text-xs font-bold border text-left cursor-pointer transition ${
                    seriesEditScope === 'this_and_future'
                      ? 'bg-amber-500/20 border-amber-500 text-slate-900 dark:text-white'
                      : 'border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Desta parcela em diante
                </button>
              </div>
            </div>
          )}

        {/* Espaço inferior para os menus suspensos nunca ficarem cortados */}
        <div className="h-24 md:h-32" aria-hidden />
      </form>
    </AppModal>
  );
}
