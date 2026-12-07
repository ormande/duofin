import React from 'react';
import { AppModal } from './ui/AppModal';
import { BankAccount, WorkspaceData } from '../types/finance';
import {
  calculateAccountBalance,
  formatCurrency,
  formatMonthLabel,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { TrendingUp, Landmark, ShieldCheck, ArrowUpRight } from 'lucide-react';

interface InvestmentEvolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  selectedMonth: string;
}

export function InvestmentEvolutionModal({
  isOpen,
  onClose,
  workspace,
  selectedMonth,
}: InvestmentEvolutionModalProps) {
  // Contas de investimento ativas
  const investmentAccounts = workspace.accounts.filter((a) => {
    if (a.archivedAt) return false;
    const cat = workspace.accountCategories?.find((c) => c.id === a.accountCategoryId);
    return Boolean(cat?.isInvestment || a.type === 'investment');
  });

  const accountBalances = investmentAccounts.map((acc) => {
    const bal = calculateAccountBalance(
      acc,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.accountMonthBalances || [],
      workspace.goals || []
    );
    return { acc, bal };
  });

  const totalInvested = accountBalances.reduce(
    (sum, item) => sum + item.bal.currentBalance,
    0
  );

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Evolução Mensal de Investimentos"
      subtitle={`${formatMonthLabel(selectedMonth)} • Patrimônio em aplicações e corretoras`}
      maxWidth="lg"
      headerColor="#06B6D4"
    >
      <div className="space-y-4">
        {/* Card Destaque de Patrimônio Investido */}
        <div className="p-4 rounded-2xl bg-gradient-to-r from-[#06B6D4]/20 via-[#1877F2]/15 to-transparent border border-[#06B6D4]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[10px] uppercase font-bold tracking-wider text-[#06B6D4] flex items-center gap-1.5">
              <TrendingUp size={14} />
              Total Aplicado em {formatMonthLabel(selectedMonth)}
            </div>
            <div className="text-2xl font-extrabold text-white mt-1">
              {formatCurrency(totalInvested)}
            </div>
            <div className="text-xs text-slate-400 mt-0.5">
              Distribuído em {investmentAccounts.length}{' '}
              {investmentAccounts.length === 1 ? 'conta de investimento' : 'contas de investimento'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <ShieldCheck size={14} className="text-emerald-400" />
              Reserva & Futuro
            </span>
          </div>
        </div>

        {/* Lista de Contas de Investimento */}
        {investmentAccounts.length === 0 ? (
          <div className="p-8 text-center rounded-2xl bg-black/20 border border-white/5 space-y-2">
            <TrendingUp size={28} className="mx-auto text-slate-500" />
            <div className="text-sm font-bold text-white">
              Nenhuma conta de investimento cadastrada
            </div>
            <p className="text-xs text-slate-400 max-w-sm mx-auto">
              Ao cadastrar uma conta, marque a categoria como Investimento ou crie uma categoria com a flag de Investimento ativa.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
              Composição das Aplicações
            </div>
            {accountBalances.map(({ acc, bal }) => {
              const cat = workspace.accountCategories?.find(
                (c) => c.id === acc.accountCategoryId
              );
              const percent = totalInvested > 0 ? (bal.currentBalance / totalInvested) * 100 : 0;

              return (
                <div
                  key={acc.id}
                  className="p-3.5 rounded-xl bg-black/20 border border-white/5 flex items-center justify-between gap-3 hover:border-white/15 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: acc.color }}
                    >
                      <DynamicIcon name={acc.icon} size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">
                        {acc.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {cat?.name || 'Investimentos'} • {acc.owner === 'both' ? 'Casal' : 'Individual'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm font-extrabold text-white">
                      {formatCurrency(bal.currentBalance)}
                    </div>
                    <div className="text-[10px] font-bold text-[#06B6D4]">
                      {percent.toFixed(1)}% do total
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppModal>
  );
}
