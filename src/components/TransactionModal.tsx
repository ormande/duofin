import React, { useState, useEffect, useMemo, useRef } from 'react';
import { format, addMonths, subMonths, parseISO, getDaysInMonth, setDate } from 'date-fns';
import { CopyField, CopyPreviousTxModal } from './CopyPreviousTxModal';
import { matchesSearch, normalizeSearch } from '../lib/search';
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
import { IconPickerDialog } from './ui/IconPickerDialog';
import { ColorPickerDialog } from './ui/ColorPickerDialog';
import { DynamicIcon } from '../lib/icons';
import { Collapse, useHeightMorph } from '../lib/motion';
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
  Repeat,
  CheckCircle2,
  Tag as TagIcon,
  RotateCcw,
  AlertTriangle,
  Plus,
  Check,
  Palette,
  Shapes,
  CornerDownRight,
  AlignLeft,
  CircleDollarSign,
  CalendarDays,
  CalendarClock,
  FileText,
  Calculator,
  EyeOff,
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
  onSaveNew: (transactionsToCreate: Transaction[]) => boolean | void;
  onSaveEdit: (
    originalTx: Transaction,
    updatedFields: Partial<Transaction>,
    scope: SeriesEditScope
  ) => boolean | void;
  onSaveCategory?: (cat: Category, isEdit: boolean) => void;
  /** Lançamentos já existentes: viram sugestões ao digitar a descrição de um lançamento novo. */
  history?: Transaction[];
}

const NO_HISTORY: Transaction[] = [];
/** Descrição sem o sufixo de parcela, ex.: "Celular (3/10)" → "Celular". */
const baseDescription = (d: string) => d.replace(/\s*\(\d+\/\d+\)$/, '').trim();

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
  history = NO_HISTORY,
}: TransactionModalProps) {
  const todayStr = format(new Date(), 'yyyy-MM-dd');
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
    return availableAccounts.map((a) => ({
      value: a.id,
      label: a.name,
      icon: a.icon,
      color: a.color,
    }));
  }, [availableAccounts]);

  const availableCards = useMemo(
    () =>
      cards.filter(
        (c) =>
          (c.owner === sessionRole || c.owner === 'both') &&
          // Arquivado só aparece se for o cartão do lançamento que está sendo editado.
          (!c.archivedAt || c.id === editingTransaction?.cardId || c.id === duplicatingTransaction?.cardId)
      ),
    [cards, sessionRole, editingTransaction, duplicatingTransaction]
  );

  const [type, setType] = useState<TransactionType>(initialType);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState<number>(0);
  const [registrationDate, setRegistrationDate] = useState(todayStr);
  const [dueDate, setDueDate] = useState(todayStr);
  const [status, setStatus] = useState<TransactionStatus>('pending');
  // Mexeu no toggle "Paga" na mão: a data para de mudá-lo até o próximo salvar
  const [statusTouched, setStatusTouched] = useState(false);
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
  const [fixedMonthsCount, setFixedMonthsCount] = useState('12');
  const [isRefund, setIsRefund] = useState(false);
  // Adiantamento de fatura é feito em "Pagar fatura". Aqui só preserva a marca de lançamentos antigos.
  const [isAdvancePayment, setIsAdvancePayment] = useState(false);
  const [consumesLimit, setConsumesLimit] = useState(true);
  // Ignorado nos totais: continua mexendo no saldo da conta, mas sai de relatórios e somas.
  const [isIgnored, setIsIgnored] = useState(false);
  const [notes, setNotes] = useState('');

  // "Salvar e continuar" (estilo Minhas Finanças)
  const [saveAndContinue, setSaveAndContinue] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);

  // Criação rápida inline de Categoria / Subcategoria (+)
  const [inlineCatMode, setInlineCatMode] = useState<'category' | 'subcategory' | null>(null);
  const [inlineCatName, setInlineCatName] = useState('');
  const [inlineCatIcon, setInlineCatIcon] = useState('Tag');
  const [inlineCatColor, setInlineCatColor] = useState('#1877F2');
  const [iconPickerOpen, setIconPickerOpen] = useState(false);
  const [colorPickerOpen, setColorPickerOpen] = useState(false);
  const inlineInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  // Escopo de edição para séries
  const [seriesEditScope, setSeriesEditScope] = useState<SeriesEditScope>('only_this');

  // Sugestões de lançamentos anteriores (só em lançamento novo)
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [suggestIndex, setSuggestIndex] = useState(-1);
  const [copySource, setCopySource] = useState<Transaction | null>(null);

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
    setStatusTouched(false);
    setSuggestOpen(false);
    setCopySource(null);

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
      setIsIgnored(Boolean(sourceTx.isIgnored));
      setNotes(sourceTx.notes || '');
      setSeriesEditScope('only_this');
    } else {
      setType(initialType);
      setDescription('');
      setAmount(0);
      setRegistrationDate(initialDate || todayStr);
      setDueDate(initialDate || todayStr);
      setStatus((initialDate || todayStr) < todayStr ? 'paid' : 'pending');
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
      setFixedMonthsCount('12');
      setIsRefund(false);
      setIsAdvancePayment(false);
      setConsumesLimit(true);
      setIsIgnored(false);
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

  // Paga/efetivada automática: vencimento antes de hoje → já efetivada;
  // hoje ou depois → pendente. Não mexe ao editar nem depois de ajuste manual.
  useEffect(() => {
    if (!isOpen || editingTransaction || statusTouched) return;
    setStatus(dueDate < todayStr ? 'paid' : 'pending');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dueDate, isOpen, statusTouched, editingTransaction]);

  //Valor efetivo de cada parcela quando parcelado
  const count =
    recurrenceType === 'installment'
      ? Math.max(2, Math.min(420, Number(totalInstallments) || 2))
      : recurrenceType === 'fixed'
      ? Math.max(2, Math.min(60, Number(fixedMonthsCount) || 2))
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

  const parentCategory = categories.find((c) => c.id === categoryId);

  // Abre/fecha a criação rápida. Subcategoria sempre herda a cor da categoria.
  const toggleInlineCat = (mode: 'category' | 'subcategory') => {
    if (inlineCatMode === mode) {
      setInlineCatMode(null);
      setInlineCatName('');
      return;
    }
    setInlineCatMode(mode);
    setInlineCatName('');
    if (mode === 'subcategory') {
      setInlineCatIcon(parentCategory?.icon || 'Tag');
      setInlineCatColor(parentCategory?.color || '#1877F2');
    } else {
      setInlineCatIcon(type === 'income' ? 'HandCoins' : 'ShoppingBag');
      setInlineCatColor(type === 'income' ? '#109868' : '#1877F2');
    }
  };

  const inlineColor =
    inlineCatMode === 'subcategory' ? parentCategory?.color || '#1877F2' : inlineCatColor;

  const handleCreateInlineCategory = () => {
    if (!inlineCatName.trim() || !onSaveCategory) return;
    const isSub = inlineCatMode === 'subcategory' && !!categoryId;
    const newCat: Category = {
      id: `${isSub ? 'sub' : 'cat'}-${Date.now()}`,
      name: inlineCatName.trim(),
      type: type === 'income' ? 'income' : 'expense',
      icon: inlineCatIcon,
      color: isSub ? parentCategory?.color || '#1877F2' : inlineCatColor,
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

  const renderInlineCreator = (mode: 'category' | 'subcategory') => (
    <Collapse
      open={inlineCatMode === mode}
      onOpened={() => inlineInputRefs.current[mode]?.focus()}
    >
      <div className={`py-3 pl-[33px] flex items-center gap-2 ${rowBorder}`}>
        <button
          type="button"
          onClick={() => setIconPickerOpen(true)}
          title="Escolher ícone"
          aria-label="Escolher ícone"
          className="mf-icon w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer hover:brightness-110 transition"
          style={{ backgroundColor: inlineColor }}
        >
          <DynamicIcon name={inlineCatIcon} size={16} />
        </button>
        <input
          ref={(el) => {
            inlineInputRefs.current[mode] = el;
          }}
          type="text"
          value={inlineCatName}
          onChange={(e) => setInlineCatName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleCreateInlineCategory();
            }
          }}
          placeholder={mode === 'category' ? 'Nome da nova categoria' : 'Nome da nova subcategoria'}
          className="flex-1 min-w-0 mf-input rounded-full px-4 py-2 text-sm text-slate-900 dark:text-white"
        />
        {mode === 'category' && (
          <button
            type="button"
            onClick={() => setColorPickerOpen(true)}
            title="Escolher cor"
            aria-label="Escolher cor"
            className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 cursor-pointer bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15 transition"
          >
            <Palette size={16} style={{ color: inlineCatColor }} />
          </button>
        )}
        <button
          type="button"
          onClick={handleCreateInlineCategory}
          disabled={!inlineCatName.trim()}
          className="px-4 py-2 rounded-full bg-[#1877F2] text-white text-xs font-bold cursor-pointer flex items-center gap-1 shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <Check size={13} /> Criar
        </button>
      </div>
    </Collapse>
  );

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
        isIgnored: type !== 'transfer' && isIgnored ? true : undefined,
        purchaseDate: isCardExpense ? registrationDate : undefined,
        notes,
      };

      if (onSaveEdit(editingTransaction, updatedFields, seriesEditScope) === false) return;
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
        isIgnored: type !== 'transfer' && isIgnored ? true : undefined,
        purchaseDate: isCardExpense ? registrationDate : undefined,
        notes,
      });
    }

    if (onSaveNew(createdList) === false) return;

    if (saveAndContinue || forceKeepOpen) {
      // Mantém os dados de contexto, mas cada novo lançamento começa sem recorrência.
      // Evita repetir parcelas sem que o usuário escolha essa opção novamente.
      setDescription('');
      setAmount(0);
      setNotes('');
      setRecurrenceType('single');
      setTotalInstallments('2');
      setInstallmentValueMode('parcel');
      setFixedMonthsCount('12');
      setStatusTouched(false);
      setStatus(dueDate < todayStr ? 'paid' : 'pending');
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
  const fieldsRef = useHeightMorph<HTMLDivElement>(`${type}-${paymentMethod}`);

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

  const isNewTx = !editingTransaction && !duplicatingTransaction;
  // Um item por nome (o mais recente), do mesmo tipo do lançamento, que combine com o que foi digitado
  const suggestions = useMemo(() => {
    const q = description.trim();
    if (!isNewTx || normalizeSearch(q).length < 2) return [];
    const seen = new Set<string>();
    const out: Transaction[] = [];
    const sorted = [...history]
      .filter((t) => t.type === type && !t.isRefund)
      .sort((a, b) => (b.registrationDate || b.dueDate).localeCompare(a.registrationDate || a.dueDate));
    for (const t of sorted) {
      const name = baseDescription(t.description);
      const key = normalizeSearch(name);
      if (!key || seen.has(key) || !matchesSearch(q, name)) continue;
      if (key === normalizeSearch(q)) continue; // já digitou o nome inteiro
      seen.add(key);
      out.push(t);
      if (out.length >= 6) break;
    }
    return out;
  }, [description, history, type, isNewTx]);
  const showSuggestions = suggestOpen && suggestions.length > 0;

  const pickSuggestion = (tx: Transaction) => {
    setDescription(baseDescription(tx.description));
    setSuggestOpen(false);
    setSuggestIndex(-1);
    setCopySource(tx);
  };

  const applyCopy = (tx: Transaction, fields: CopyField[]) => {
    const has = (f: CopyField) => fields.includes(f);
    if (has('amount')) setAmount(tx.amount);
    if (has('category')) {
      setCategoryId(tx.categoryId);
      setSubcategoryId(tx.subcategoryId || '');
    }
    if (has('payment')) {
      if (tx.paymentMethod === 'credit_card') {
        if (availableCards.some((c) => c.id === tx.cardId)) {
          setPaymentMethod('credit_card');
          setCardId(tx.cardId!);
        }
      } else if (availableAccounts.some((a) => a.id === tx.accountId)) {
        setPaymentMethod(tx.paymentMethod);
        setAccountId(tx.accountId!);
        if (tx.destinationAccountId && availableAccounts.some((a) => a.id === tx.destinationAccountId)) {
          setDestinationAccountId(tx.destinationAccountId);
        }
      }
    }
    if (has('tags')) setSelectedTags((tx.tags || []).filter((id) => tags.some((t) => t.id === id)));
    if (has('notes')) setNotes(tx.notes || '');
    if (has('recurrence')) {
      setRecurrenceType(tx.recurrenceType);
      if (tx.recurrenceType === 'installment') setTotalInstallments(String(tx.totalInstallments || 2));
    }
    if (has('dueDay')) {
      const base = parseISO(dueDate);
      const day = Math.min(parseISO(tx.dueDate).getDate(), getDaysInMonth(base));
      setDueDate(format(setDate(base, day), 'yyyy-MM-dd'));
    }
    setCopySource(null);
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidth="3xl"
      headerColor={accentColor}
      headerRight={
        <div className="flex items-center gap-2 sm:gap-4">
          {/* "Salvar e continuar" mora junto do Salvar: é uma opção de como salvar */}
          {!editingTransaction && (
            <button
              type="button"
              role="switch"
              aria-checked={saveAndContinue}
              onClick={() => setSaveAndContinue((v) => !v)}
              title="Salvar e continuar: mantém o formulário aberto para o próximo lançamento"
              aria-label="Salvar e continuar"
              className="btn-square flex items-center gap-2 cursor-pointer select-none"
            >
              <Repeat size={15} className="sm:hidden text-slate-500 dark:text-slate-400" aria-hidden />
              <span className="hidden sm:inline text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap">
                Salvar e continuar
              </span>
              <span
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${
                  saveAndContinue ? '' : 'bg-slate-300 dark:bg-slate-600'
                }`}
                style={saveAndContinue ? { backgroundColor: accentColor } : undefined}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${
                    saveAndContinue ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => executeSave(false)}
            disabled={!canSave}
            className="px-4 sm:px-6 py-2 rounded-full text-sm font-bold text-white shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
            style={{ backgroundColor: accentColor }}
          >
            Salvar
          </button>
        </div>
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

        {/* Ordem por importância: quanto e o quê → classificação → de onde sai o dinheiro
            → quando → como se repete → detalhes. As duas colunas ficam com alturas parecidas. */}
        <div ref={fieldsRef} className="grid grid-cols-1 md:grid-cols-2 md:gap-x-10">
          {/* ============ COLUNA ESQUERDA: quanto, o quê e onde ============ */}
          <div>
            {/* Valor */}
            <FormRow icon={CircleDollarSign} borderClass={rowBorder} iconColor={accentColor}>
              <Collapse
                open={
                  !editingTransaction &&
                  recurrenceType === 'installment' &&
                  installmentValueMode === 'parcel'
                }
              >
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Valor de cada parcela
                </div>
              </Collapse>
              <CurrencyInput
                plain
                value={amount}
                onChange={setAmount}
                required
                accentTextClass="text-slate-900 dark:text-white"
              />
            </FormRow>


            {/* Descrição */}
            <FormRow icon={AlignLeft} borderClass={rowBorder}>
              <input
                type="text"
                required
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setSuggestOpen(true);
                  setSuggestIndex(-1);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => setSuggestOpen(false)}
                onKeyDown={(e) => {
                  if (!showSuggestions) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSuggestIndex((i) => (i + 1) % suggestions.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSuggestIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
                  } else if (e.key === 'Enter' && suggestIndex >= 0) {
                    e.preventDefault();
                    pickSuggestion(suggestions[suggestIndex]);
                  } else if (e.key === 'Escape') {
                    e.stopPropagation();
                    setSuggestOpen(false);
                  }
                }}
                autoComplete="off"
                placeholder={
                  isCardExpense
                    ? 'Descrição (Ex: Compra Amazon, Uber...)'
                    : type === 'expense'
                    ? 'Descrição (Ex: Aluguel, Mercado...)'
                    : type === 'income'
                    ? 'Descrição (Ex: Salário, Freelance...)'
                    : 'Descrição (Ex: Transferência para Reserva)'
                }
                className="w-full bg-transparent outline-none text-sm font-semibold text-slate-900 dark:text-white placeholder-slate-400 py-1 pl-0.5"
              />
            </FormRow>
            <Collapse open={showSuggestions}>
              <div role="listbox" aria-label="Lançamentos anteriores" className={`pb-2 ${rowBorder}`}>
                <div className="px-1 pb-1 text-[11px] font-semibold text-slate-400">Lançamentos anteriores</div>
                {suggestions.map((tx, i) => {
                  const cat = categories.find((c) => c.id === (tx.subcategoryId || tx.categoryId));
                  const where =
                    tx.paymentMethod === 'credit_card'
                      ? cards.find((c) => c.id === tx.cardId)?.name
                      : accounts.find((a) => a.id === tx.accountId)?.name;
                  return (
                    <button
                      key={tx.id}
                      type="button"
                      role="option"
                      aria-selected={i === suggestIndex}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => pickSuggestion(tx)}
                      className={`w-full flex items-center gap-3 px-2 py-2 rounded-xl text-left cursor-pointer transition ${
                        i === suggestIndex ? 'bg-slate-100 dark:bg-white/10' : 'hover:bg-slate-100 dark:hover:bg-white/5'
                      }`}
                    >
                      <span
                        className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-white"
                        style={{ backgroundColor: cat?.color || '#94A3B8' }}
                      >
                        <DynamicIcon name={cat?.icon || 'Tag'} size={15} />
                      </span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {baseDescription(tx.description)}
                        </span>
                        <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {[cat?.name, where, format(parseISO(tx.dueDate), 'dd/MM/yyyy')].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums shrink-0">
                        {formatCurrency(tx.amount)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Collapse>


            {/* Categoria / Subcategoria */}
            {type !== 'transfer' && (
              <>
                <div className={`flex items-center gap-3.5 py-2 ${rowBorder}`}>
                  <Shapes size={19} className="text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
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
                      onClick={() => toggleInlineCat('category')}
                      data-open={inlineCatMode === 'category'}
                      title={inlineCatMode === 'category' ? 'Cancelar nova categoria' : 'Criar nova categoria'}
                      aria-label={inlineCatMode === 'category' ? 'Cancelar nova categoria' : 'Criar nova categoria'}
                      className="mf-plus-toggle w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
                    >
                      <Plus size={18} />
                    </button>
                  )}
                </div>
                {renderInlineCreator('category')}

                <div className={`flex items-center gap-3.5 py-2 ${rowBorder}`}>
                  <CornerDownRight size={19} className="text-slate-400 shrink-0" />
                  <div className="flex-1 min-w-0">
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
                      onClick={() => toggleInlineCat('subcategory')}
                      data-open={inlineCatMode === 'subcategory'}
                      title={inlineCatMode === 'subcategory' ? 'Cancelar nova subcategoria' : 'Criar nova subcategoria'}
                      aria-label={inlineCatMode === 'subcategory' ? 'Cancelar nova subcategoria' : 'Criar nova subcategoria'}
                      className="mf-plus-toggle w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0 cursor-pointer"
                    >
                      <Plus size={18} />
                    </button>
                  )}
                </div>

                {renderInlineCreator('subcategory')}
              </>
            )}

            {isCardExpense && (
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

                {currentCard && (
                  <div className="py-2 pr-1 pl-[33px] text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between border-b border-slate-100 dark:border-white/5">
                    <span>Ciclo da fatura {formatMonthLabel(invoiceMonth)}:</span>
                    <span className="font-semibold text-slate-700 dark:text-slate-300">
                      Fecha dia {currentCard.closingDay} · Vence dia {currentCard.dueDay}
                    </span>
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

            {type === 'transfer' && (
              <>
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
              </>
            )}
          </div>

          {/* ============ COLUNA DIREITA: quando, repetição e detalhes ============ */}
          <div>
            {isCardExpense ? (
              <>
                <FormRow icon={CalendarClock} borderClass={rowBorder}>
                  <AppDatePicker
                    plain
                    label="Data da compra"
                    value={registrationDate}
                    onChange={setRegistrationDate}
                    accentColor={accentColor}
                  />
                </FormRow>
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
                  onChange={(v) => {
                    setStatus(v ? 'paid' : 'pending');
                    setStatusTouched(true);
                  }}
                  color={accentColor}
                  borderClass={rowBorder}
                />
              </>
            )}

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

                <Collapse open={recurrenceType === 'installment'}>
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
                    <div className="mf-value text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {count}x de {formatCurrency(perItemAmount)}
                    </div>
                  </div>
                </Collapse>

                <Collapse open={recurrenceType === 'fixed'}>
                  <div className="pl-8 pb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Nº de meses
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={2}
                      aria-label="Número de meses da conta fixa"
                      value={fixedMonthsCount}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '');
                        setFixedMonthsCount(digits === '' ? '' : String(Math.min(60, Number(digits))));
                      }}
                      onBlur={() => setFixedMonthsCount(String(Math.max(2, Math.min(60, Number(fixedMonthsCount) || 2))))}
                      className="w-20 mf-input rounded-full px-3 py-1.5 text-sm font-bold text-center text-slate-900 dark:text-white"
                    />
                  </div>
                </Collapse>
              </div>
            )}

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

            {type !== 'transfer' && (
              <>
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
              </>
            )}

            {/* Observações */}
            <FormRow icon={FileText} borderClass={rowBorder}>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Observações e hashtags"
                className="w-full bg-transparent outline-none text-sm text-slate-900 dark:text-white placeholder-slate-400 py-1 pl-0.5"
              />
            </FormRow>

            {type !== 'transfer' && (
              <ToggleRow
                icon={EyeOff}
                label="Ignorar nos totais"
                hint="Continua no saldo da conta, mas fica fora das somas, gráficos e orçamentos"
                checked={isIgnored}
                onChange={setIsIgnored}
                color={accentColor}
                borderClass={rowBorder}
              />
            )}

            {isCardExpense && (
              <>
                <ToggleRow
                  icon={CardIcon}
                  label="Consome limite do cartão"
                  checked={consumesLimit}
                  onChange={setConsumesLimit}
                  color="#1877F2"
                  borderClass={rowBorder}
                />
              </>
            )}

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

      </form>

      <CopyPreviousTxModal
        source={copySource}
        onClose={() => setCopySource(null)}
        onApply={applyCopy}
        categories={categories}
        accounts={accounts}
        cards={cards}
        tags={tags}
      />
      <IconPickerDialog
        isOpen={iconPickerOpen}
        onClose={() => setIconPickerOpen(false)}
        currentIcon={inlineCatIcon}
        color={inlineColor}
        onSelectIcon={setInlineCatIcon}
        title={inlineCatMode === 'subcategory' ? 'Ícone da subcategoria' : 'Ícone da categoria'}
      />
      <ColorPickerDialog
        isOpen={colorPickerOpen}
        onClose={() => setColorPickerOpen(false)}
        currentColor={inlineCatColor}
        onSelectColor={setInlineCatColor}
        title="Cor da categoria"
        previewIcon={inlineCatIcon}
      />
    </AppModal>
  );
}
