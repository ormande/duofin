import React from 'react';
import { AppModal } from './ui/AppModal';
import { formatCurrency } from '../lib/financeUtils';

interface AccountDetailsModalProps {
  isOpen: boolean;
  onClose: () => void;
  referenceLabel: string;
  recordCount: number;
  consolidated: {
    initialBalance: number;
    effectiveIncome: number;
    effectiveExpense: number;
    effectiveTransferCredit: number;
    effectiveTransferDebit: number;
    currentBalance: number;
    ignoredBalance: number;
    totalWithIgnored: number;
  };
  projected: {
    pendingIncome: number;
    pendingExpense: number;
    pendingTransferCredit: number;
    pendingTransferDebit: number;
    /** Faturas de cartão em aberto que vencem no mês. */
    pendingInvoices: number;
    projectedBalance: number;
  };
}

export function AccountDetailsModal({
  isOpen,
  onClose,
  referenceLabel,
  recordCount,
  consolidated,
  projected,
}: AccountDetailsModalProps) {
  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Detalhamento das contas"
      maxWidth="md"
      headerColor="#1877F2"
    >
      <div className="space-y-6">
        {/* Metadados: Referência e Registros */}
        <div className="space-y-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="flex items-center justify-between">
            <span>Referência</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {referenceLabel}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span>Registros</span>
            <span className="font-medium text-slate-800 dark:text-slate-200">
              {recordCount}
            </span>
          </div>
        </div>

        {/* Seção: Consolidado */}
        <div className="space-y-2">
          <div className="mf-label text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Consolidado
          </div>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Saldo inicial</span>
              <span className={`mf-value font-medium ${consolidated.initialBalance < 0 ? 'text-[#D94332]' : 'text-slate-800 dark:text-slate-200'}`}>
                {formatCurrency(consolidated.initialBalance)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Receitas efetivadas</span>
              <span className="mf-value font-semibold text-[#109868]">
                {formatCurrency(consolidated.effectiveIncome)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Despesas efetivadas</span>
              <span className="mf-value font-semibold text-[#D94332]">
                {formatCurrency(consolidated.effectiveExpense)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Transf. creditadas efetivadas</span>
              <span className="mf-value font-semibold text-[#109868]">
                {formatCurrency(consolidated.effectiveTransferCredit)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Transf. debitadas efetivadas</span>
              <span className="mf-value font-semibold text-[#D94332]">
                {formatCurrency(consolidated.effectiveTransferDebit)}
              </span>
            </div>

            <div className="h-px bg-slate-200 dark:bg-white/10 my-2" />

            <div className="flex items-center justify-between text-slate-900 dark:text-white font-bold text-sm sm:text-base">
              <span>Saldo atual</span>
              <span className={`mf-value ${consolidated.currentBalance < 0 ? 'text-[#D94332]' : ''}`}>{formatCurrency(consolidated.currentBalance)}</span>
            </div>

            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 text-xs sm:text-sm">
              <span>Ignoradas nos totais</span>
              <span className={`mf-value ${consolidated.ignoredBalance < 0 ? 'text-[#D94332]' : ''}`}>{formatCurrency(consolidated.ignoredBalance)}</span>
            </div>

            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400 text-xs sm:text-sm">
              <span>Total com ignoradas</span>
              <span className={`mf-value ${consolidated.totalWithIgnored < 0 ? 'text-[#D94332]' : ''}`}>{formatCurrency(consolidated.totalWithIgnored)}</span>
            </div>
          </div>
        </div>

        {/* Seção: Previsto */}
        <div className="space-y-2">
          <div className="mf-label text-[11px] font-semibold text-slate-400 dark:text-slate-500">
            Previsto
          </div>
          <div className="space-y-2 text-xs sm:text-sm">
            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Receitas pendentes</span>
              <span className="mf-value font-semibold text-slate-800 dark:text-slate-200">
                {formatCurrency(projected.pendingIncome)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Despesas pendentes</span>
              <span className="mf-value font-semibold text-[#D94332]">
                {formatCurrency(projected.pendingExpense)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Transf. creditadas pendentes</span>
              <span className="mf-value font-semibold text-[#109868]">
                {formatCurrency(projected.pendingTransferCredit)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Transf. debitadas pendentes</span>
              <span className="mf-value font-semibold text-[#D94332]">
                {formatCurrency(projected.pendingTransferDebit)}
              </span>
            </div>

            <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
              <span>Faturas a pagar</span>
              <span className="mf-value font-semibold text-[#D94332]">
                {formatCurrency(projected.pendingInvoices)}
              </span>
            </div>

            <div className="h-px bg-slate-200 dark:bg-white/10 my-2" />

            <div className="flex items-center justify-between text-slate-900 dark:text-white font-bold text-sm sm:text-base">
              <span>Saldo previsto</span>
              <span className={`mf-value ${projected.projectedBalance < 0 ? 'text-[#D94332]' : ''}`}>{formatCurrency(projected.projectedBalance)}</span>
            </div>
          </div>
        </div>
      </div>
    </AppModal>
  );
}
