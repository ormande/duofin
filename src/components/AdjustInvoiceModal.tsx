import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CircleDollarSign,
  Info,
} from 'lucide-react';
import { CreditCard, PersonRole } from '../types/finance';
import { formatCurrency, formatMonthLabel } from '../lib/financeUtils';
import { AppModal } from './ui/AppModal';
import { CurrencyInput } from './ui/CurrencyInput';

interface AdjustInvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  card: CreditCard;
  invoiceMonth: string;
  calculatedTotal: number;
  sessionRole?: PersonRole;
  onConfirmAdjustment: (params: {
    realAmount: number;
    difference: number;
  }) => void;
}

export function AdjustInvoiceModal({
  isOpen,
  onClose,
  card,
  invoiceMonth,
  calculatedTotal,
  sessionRole = 'me',
  onConfirmAdjustment,
}: AdjustInvoiceModalProps) {
  const [realAmount, setRealAmount] = useState<number>(calculatedTotal);

  React.useEffect(() => {
    if (isOpen) {
      setRealAmount(calculatedTotal);
    }
  }, [isOpen, calculatedTotal]);

  const diff = Number((realAmount - calculatedTotal).toFixed(2));
  const isSurcharge = diff > 0;
  const isDiscount = diff < 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (Math.abs(diff) < 0.01) return;
    onConfirmAdjustment({
      realAmount,
      difference: diff,
    });
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Reajustar Fatura"
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={handleSubmit}
          disabled={Math.abs(diff) < 0.01}
          className="px-6 py-2 rounded-full text-sm font-bold text-white bg-[#1877F2] shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed hover:brightness-110 transition"
        >
          Salvar Ajuste
        </button>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        <div className="rounded-2xl bg-slate-100 dark:bg-white/5 p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Fatura {formatMonthLabel(invoiceMonth)}
            </div>
            <div className="text-base font-bold text-slate-800 dark:text-white">
              {card.name}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Valor Calculado Atual
            </div>
            <div className="mf-value text-base font-bold text-slate-800 dark:text-white">
              {formatCurrency(calculatedTotal)}
            </div>
          </div>
        </div>

        {/* Valor real */}
        <div className="py-2 border-b border-slate-200 dark:border-white/10">
          <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">
            Valor real informado pelo banco
          </div>
          <div className="flex items-center gap-3">
            <CircleDollarSign size={20} className="text-slate-400 shrink-0" />
            <div className="flex-1">
              <CurrencyInput
                value={realAmount}
                onChange={setRealAmount}
                autoFocus
                accentTextClass="text-slate-800 dark:text-white"
              />
            </div>
          </div>
        </div>

        {/* Card de Divergência */}
        {Math.abs(diff) >= 0.01 && (
          <div
            className={`rounded-2xl p-4 border flex items-start gap-3 text-xs ${
              isSurcharge
                ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/40 text-red-800 dark:text-red-200'
                : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/40 text-emerald-800 dark:text-emerald-200'
            }`}
          >
            {isSurcharge ? (
              <ArrowUpRight size={18} className="text-red-600 shrink-0 mt-0.5" />
            ) : (
              <ArrowDownRight size={18} className="text-emerald-600 shrink-0 mt-0.5" />
            )}
            <div>
              <div className="font-bold text-sm">
                Divergência: {isSurcharge ? '+' : '-'} {formatCurrency(Math.abs(diff))}
              </div>
              <div className="mt-1">
                {isSurcharge
                  ? 'O valor bancário é maior. Um lançamento de ajuste (IOF/encargos) será adicionado à fatura.'
                  : 'O valor bancário é menor. Um crédito de estorno compensatório será gerado nesta fatura.'}
              </div>
            </div>
          </div>
        )}

        <div className="rounded-xl bg-slate-100 dark:bg-white/5 p-3 flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <Info size={16} className="text-[#1877F2] shrink-0 mt-0.5" />
          <span>
            Use este recurso quando houver variação cambial em compras internacionais, juros de
            atraso ou pequenas diferenças de arredondamento bancário.
          </span>
        </div>
      </form>
    </AppModal>
  );
}