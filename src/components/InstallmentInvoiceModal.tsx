import React, { useState } from 'react';
import { addMonths, format, parseISO } from 'date-fns';
import {
  CalendarClock,
  CircleDollarSign,
  Layers,
  Percent,
} from 'lucide-react';
import { CreditCard, PersonRole } from '../types/finance';
import { formatCurrency, formatMonthLabel } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { CurrencyInput } from './ui/CurrencyInput';

interface InstallmentInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  invoiceMonth: string;
  invoiceRemaining: number;
  sessionRole?: PersonRole;
  onConfirmInstallment: (params: {
    totalToParcel: number;
    installmentCount: number;
    interestRateMonthlyPct: number;
  }) => void;
}

export function InstallmentInvoiceModal({
  isOpen,
  onClose,
  card,
  invoiceMonth,
  invoiceRemaining,
  sessionRole = 'me',
  onConfirmInstallment,
}: InstallmentInvoiceModalProps) {
  const [totalToParcel, setTotalToParcel] = useState<number>(invoiceRemaining);
  const [installmentCount, setInstallmentCount] = useState<number>(6);
  const [interestRate, setInterestRate] = useState<number>(2.5);

  React.useEffect(() => {
    if (isOpen) {
      setTotalToParcel(invoiceRemaining);
      setInstallmentCount(6);
      setInterestRate(2.5);
    }
  }, [isOpen, invoiceRemaining]);

  const totalWithInterest = Number(
    (totalToParcel * (1 + (interestRate / 100) * installmentCount)).toFixed(2)
  );
  const installmentAmount = Number((totalWithInterest / installmentCount).toFixed(2));

  // Simulação das parcelas futuras
  const baseDate = parseISO(`${invoiceMonth}-01`);
  const simulationList = Array.from({ length: installmentCount }, (_, i) => {
    const d = addMonths(baseDate, i + 1);
    const mStr = format(d, 'yyyy-MM');
    return {
      num: i + 1,
      month: formatMonthLabel(mStr),
      amount: installmentAmount,
    };
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (totalToParcel <= 0 || installmentCount < 2) return;
    onConfirmInstallment({
      totalToParcel,
      installmentCount,
      interestRateMonthlyPct: interestRate,
    });
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Parcelamento de Fatura"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={handleSubmit}
          className="px-6 py-2 rounded-full text-sm font-bold text-white bg-[#7C3AED] shadow-sm cursor-pointer hover:brightness-110 transition"
        >
          Confirmar
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Cabeçalho */}
        <div className="rounded-2xl bg-purple-50 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/40 p-4">
          <div className="text-xs text-purple-700 dark:purple-300">
            Parcelar saldo da fatura de {formatMonthLabel(invoiceMonth)}
          </div>
          <div className="text-lg font-bold text-purple-900 dark:text-purple-100">
            {card.name}
          </div>
          <div className="mt-2 text-xs text-slate-600 dark:text-slate-300">
            Ao confirmar, a fatura atual será liquidada e {installmentCount} despesas mensais serão
            geradas automaticamente nos meses subsequentes.
          </div>
        </div>

        {/* Valor a parcelar */}
        <div className="py-2 border-b border-slate-200 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Valor a parcelar
          </div>
          <div className="flex items-center gap-3">
            <CircleDollarSign size={20} className="text-slate-400 shrink-0" />
            <div className="flex-1">
              <CurrencyInput
                value={totalToParcel}
                onChange={setTotalToParcel}
                accentTextClass="text-slate-800 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Quantidade de parcelas e taxa */}
        <div className="grid grid-cols-2 gap-3">
          <div className="py-2 border-b border-slate-200 dark:border-white/10">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
              Parcelas
            </div>
            <div className="flex items-center gap-2">
              <Layers size={18} className="text-slate-400 shrink-0" />
              <select
                value={installmentCount}
                onChange={(e) => setInstallmentCount(Number(e.target.value))}
                className="w-full appearance-none bg-transparent text-base font-semibold text-[#7C3AED] cursor-pointer focus:outline-hidden"
              >
                {Array.from({ length: 23 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n} className="text-slate-900">
                    {n}x de {formatCurrency(Number(((totalToParcel * (1 + (interestRate / 100) * n)) / n).toFixed(2)))}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="py-2 border-b border-slate-200 dark:border-white/10">
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
              Juros ao mês (%)
            </div>
            <div className="flex items-center gap-2">
              <Percent size={18} className="text-slate-400 shrink-0" />
              <input
                type="number"
                step="0.1"
                min="0"
                max="30"
                value={interestRate}
                onChange={(e) => setInterestRate(Number(e.target.value))}
                className="w-full bg-transparent text-base font-semibold text-slate-800 dark:text-white focus:outline-hidden"
              />
            </div>
          </div>
        </div>

        {/* Resumo do Refinanciamento */}
        <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 space-y-2 text-xs">
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Valor original:</span>
            <span className="mf-value font-semibold">{formatCurrency(totalToParcel)}</span>
          </div>
          <div className="flex justify-between text-slate-600 dark:text-slate-300">
            <span>Total com juros ({interestRate}% a.m.):</span>
            <span className="mf-value font-semibold">{formatCurrency(totalWithInterest)}</span>
          </div>
          <div className="flex justify-between text-sm font-bold text-slate-800 dark:text-white pt-1 border-t border-slate-200 dark:border-white/10">
            <span>{installmentCount} parcelas de:</span>
            <span className="mf-value text-[#7C3AED]">{formatCurrency(installmentAmount)}</span>
          </div>
        </div>

        {/* Linha do tempo das parcelas geradas */}
        <div>
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
            Previsão das parcelas futuras
          </div>
          <div className="max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-white/10 divide-y divide-slate-100 dark:divide-white/5">
            {simulationList.map((item) => (
              <div key={item.num} className="px-3 py-2 flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300 flex items-center gap-2">
                  <CalendarClock size={13} className="text-slate-400" />
                  {item.num}ª parcela · {item.month}
                </span>
                <span className="mf-value font-semibold text-slate-800 dark:text-white">
                  {formatCurrency(item.amount)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </form>
    </AppModal>
  );
}