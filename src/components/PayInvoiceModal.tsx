import React, { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import {
  AlertTriangle,
  Banknote,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Landmark,
  Zap,
} from 'lucide-react';
import { CreditCard, PersonRole, WorkspaceData } from '../types/finance';
import { computeInvoiceDueDateFromMonth, formatCurrency, formatMonthLabel } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { AppDatePicker } from './ui/AppDatePicker';
import { CurrencyInput } from './ui/CurrencyInput';
import { AppSelect } from './ui/AppSelect';

interface PayInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  invoiceMonth: string;
  invoiceTotal: number;
  invoicePaid: number;
  invoiceRemaining: number;
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  onConfirmPayment: (params: {
    amount: number;
    paidDate: string;
    accountId: string;
    paymentType: 'full' | 'partial' | 'advance';
    notes?: string;
  }) => boolean | void;
}

export function PayInvoiceModal({
  isOpen,
  onClose,
  card,
  invoiceMonth,
  invoiceTotal,
  invoicePaid,
  invoiceRemaining,
  workspace,
  sessionRole = 'me',
  onConfirmPayment,
}: PayInvoiceModalProps) {
  const allowedAccounts = useMemo(() => workspace.accounts.filter(
    (a) => !a.archivedAt && (a.owner === 'both' || a.owner === sessionRole)
  ), [workspace.accounts, sessionRole]);
  const invoiceDueDate = computeInvoiceDueDateFromMonth(
    invoiceMonth, card, 0, workspace.creditCardMonths || []
  ).dueDate;

  const [paymentType, setPaymentType] = useState<'full' | 'partial' | 'advance'>('full');
  const [amount, setAmount] = useState<number>(0);
  const [paidDate, setPaidDate] = useState<string>(format(new Date(), 'yyyy-MM-dd'));
  const [accountId, setAccountId] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const canAdvance = paidDate < invoiceDueDate;

  useEffect(() => {
    if (!isOpen) return;
    const defaultAcc =
      (card.defaultAccountId && allowedAccounts.find((a) => a.id === card.defaultAccountId)) ||
      allowedAccounts.find((a) => a.isDefault) ||
      allowedAccounts[0];

    setAccountId(defaultAcc?.id || '');
    const today = format(new Date(), 'yyyy-MM-dd');
    setPaidDate(today);
    setNotes('');
    setPaymentType('full');
    setAmount(Math.max(0, invoiceRemaining));
  }, [isOpen, card, invoiceRemaining, invoiceDueDate, allowedAccounts]);

  useEffect(() => {
    if (!canAdvance && paymentType === 'advance') {
      setPaymentType(amount < invoiceRemaining ? 'partial' : 'full');
    }
  }, [canAdvance, paymentType, amount, invoiceRemaining]);

  const handleTypeChange = (type: 'full' | 'partial' | 'advance') => {
    if (type === 'advance' && !canAdvance) return;
    setPaymentType(type);
    if (type === 'full') {
      setAmount(invoiceRemaining);
    } else if (type === 'partial') {
      setAmount(Number((invoiceRemaining / 2).toFixed(2)));
    }
  };

  const remainingAfterPayment = Math.max(0, Number((invoiceRemaining - amount).toFixed(2)));
  const canSubmit = amount > 0 && amount <= invoiceRemaining && accountId.length > 0 &&
    (paymentType !== 'full' || amount === invoiceRemaining) &&
    (paymentType !== 'advance' || canAdvance);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    if (onConfirmPayment({
      amount,
      paidDate,
      accountId,
      paymentType,
      notes,
    }) === false) return;
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Pagamento da Fatura"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="px-6 py-2 rounded-full text-sm font-bold text-white bg-[#109868] shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
        >
          Confirmar
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Resumo da Fatura */}
        <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Fatura de {formatMonthLabel(invoiceMonth)}
            </div>
            <div className="text-lg font-bold text-slate-800 dark:text-white">
              {card.name}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              {invoicePaid > 0 ? 'Saldo Restante' : 'Total da Fatura'}
            </div>
            <div className="mf-value text-lg font-bold text-[#D94332]">
              {formatCurrency(invoiceRemaining)}
            </div>
          </div>
        </div>

        {/* Modalidades de Pagamento */}
        <div className={`grid ${canAdvance ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
          <button
            type="button"
            onClick={() => handleTypeChange('full')}
            className={`py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1 border text-xs font-semibold cursor-pointer transition ${
              paymentType === 'full'
                ? 'border-[#109868] bg-[#109868]/10 text-[#109868]'
                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            <CheckCircle2 size={16} />
            <span>Total</span>
          </button>

          <button
            type="button"
            onClick={() => handleTypeChange('partial')}
            className={`py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1 border text-xs font-semibold cursor-pointer transition ${
              paymentType === 'partial'
                ? 'border-[#F59E0B] bg-[#F59E0B]/10 text-[#F59E0B]'
                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            <Banknote size={16} />
            <span>Parcial</span>
          </button>

          {canAdvance && <button
            type="button"
            onClick={() => handleTypeChange('advance')}
            className={`py-2.5 px-2 rounded-2xl flex flex-col items-center justify-center gap-1 border text-xs font-semibold cursor-pointer transition ${
              paymentType === 'advance'
                ? 'border-[#1877F2] bg-[#1877F2]/10 text-[#1877F2]'
                : 'border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-white/5'
            }`}
          >
            <Zap size={16} />
            <span>Adiantado</span>
          </button>}
        </div>

        {/* Valor a pagar */}
        <div className="py-2 border-b border-slate-200 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Valor do pagamento
          </div>
          <div className="flex items-center gap-3">
            <CircleDollarSign size={20} className="text-slate-400 shrink-0" />
            <div className="flex-1">
              <CurrencyInput
                value={amount}
                allowSelection
                onChange={(nextAmount) => {
                  setAmount(nextAmount);
                  if (paymentType === 'full' && nextAmount < invoiceRemaining) setPaymentType('partial');
                }}
                autoFocus
                accentTextClass="text-slate-800 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Alerta de Saldo Remanescente se Parcial */}
        {paymentType === 'partial' && remainingAfterPayment > 0 && (
          <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-3 flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">Saldo devedor remanescente</div>
              <div>
                Ainda faltará <strong>{formatCurrency(remainingAfterPayment)}</strong> para quitar
                esta fatura. O saldo pendente será repassado para o próximo ciclo de fatura.
              </div>
            </div>
          </div>
        )}

        {/* Conta para Débito */}
        <div className="py-2 border-b border-slate-200 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Debitar da conta
          </div>
          <div className="flex items-center gap-3">
            <Landmark size={20} className="text-slate-400 shrink-0" />
            <AppSelect
              plain
              value={accountId}
              onChange={setAccountId}
              options={allowedAccounts.map((account) => ({
                value: account.id,
                label: account.name,
                icon: account.icon || 'Landmark',
                color: account.color,
              }))}
              className="flex-1 min-w-0"
            />
          </div>
        </div>

        {/* Data do Pagamento */}
        <div className="py-2 border-b border-slate-200 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Data do pagamento
          </div>
          <div className="flex items-center gap-3">
            <CalendarDays size={20} className="text-slate-400 shrink-0" />
            <div className="flex-1">
              <AppDatePicker value={paidDate} onChange={setPaidDate} portal />
            </div>
          </div>
        </div>

        {/* Observações */}
        <div className="pt-1">
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Observações do pagamento (opcional)"
            className="w-full rounded-xl bg-slate-100 dark:bg-white/5 px-3 py-2 text-sm placeholder-slate-400 focus:outline-hidden"
          />
        </div>
      </form>
    </AppModal>
  );
}
