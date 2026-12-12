import React from 'react';
import { AppModal } from './ui/AppModal';
import { WorkspaceData } from '../types/finance';
import {
  calculateAccountBalance,
  formatCurrency,
  formatMonthLabel,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { PieChart, Landmark } from 'lucide-react';

interface CategoryEvolutionModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspace: WorkspaceData;
  selectedMonth: string;
}

export function CategoryEvolutionModal({
  isOpen,
  onClose,
  workspace,
  selectedMonth,
}: CategoryEvolutionModalProps) {
  const activeAccounts = workspace.accounts.filter((a) => !a.archivedAt);

  // Mapear saldos por conta
  const balancesByAccount = new Map<string, number>();
  let grandTotal = 0;

  for (const acc of activeAccounts) {
    const bal = calculateAccountBalance(
      acc,
      workspace.transactions,
      workspace.invoicePayments,
      selectedMonth,
      workspace.accountMonthBalances || [],
      workspace.goals || []
    );
    balancesByAccount.set(acc.id, bal.currentBalance);
    if (acc.includeInTotal) {
      grandTotal += bal.currentBalance;
    }
  }

  // Agrupar por categoria de conta
  const categories = workspace.accountCategories || [];
  const categoryGroups = categories.map((cat) => {
    const accounts = activeAccounts.filter((a) => a.accountCategoryId === cat.id);
    const total = accounts.reduce(
      (sum, a) => sum + (balancesByAccount.get(a.id) || 0),
      0
    );
    return { cat, accounts, total };
  }).filter((g) => g.accounts.length > 0 || g.total !== 0);

  // Contas sem categoria explícita (fallback)
  const uncategorized = activeAccounts.filter(
    (a) => !a.accountCategoryId || !categories.some((c) => c.id === a.accountCategoryId)
  );
  if (uncategorized.length > 0) {
    const total = uncategorized.reduce(
      (sum, a) => sum + (balancesByAccount.get(a.id) || 0),
      0
    );
    categoryGroups.push({
      cat: {
        id: 'fallback',
        name: 'Geral / Outras',
        icon: 'Landmark',
        color: '#64748B',
      },
      accounts: uncategorized,
      total,
    });
  }

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title="Evolução Mensal por Categoria de Conta"
      subtitle={`${formatMonthLabel(selectedMonth)} • Distribuição do patrimônio por tipo`}
      maxWidth="lg"
      headerColor="#8B5CF6"
    >
      <div className="space-y-4">
        {/* Total Consolidado */}
        <div className="p-4 rounded-2xl bg-black/30 border border-white/10 flex items-center justify-between">
          <div>
            <div className="mf-label text-[10px] font-bold text-slate-400">
              Patrimônio Total Somado
            </div>
            <div className="mf-value text-xl sm:text-2xl font-extrabold text-white mt-0.5">
              {formatCurrency(grandTotal)}
            </div>
          </div>
          <div className="text-right text-xs text-slate-400">
            {activeAccounts.length} {activeAccounts.length === 1 ? 'conta ativa' : 'contas ativas'}
          </div>
        </div>

        {/* Grupos por Categoria */}
        <div className="space-y-3">
          {categoryGroups.map(({ cat, accounts, total }) => {
            const percent = grandTotal > 0 ? (total / grandTotal) * 100 : 0;

            return (
              <div
                key={cat.id}
                className="p-4 rounded-2xl bg-black/20 border border-white/10 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div
                      className="mf-icon w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: cat.color }}
                    >
                      <DynamicIcon name={cat.icon} size={16} />
                    </div>
                    <div>
                      <div className="text-sm font-extrabold text-white">
                        {cat.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {accounts.length} {accounts.length === 1 ? 'conta' : 'contas'}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`mf-value text-base font-extrabold ${
                        total >= 0 ? 'text-[#109868]' : 'text-[#D94332]'
                      }`}
                    >
                      {formatCurrency(total)}
                    </div>
                    {grandTotal > 0 && (
                      <div className="text-[10px] font-bold text-slate-400">
                        {percent.toFixed(1)}% do patrimônio
                      </div>
                    )}
                  </div>
                </div>

                {/* Subcontas desta categoria */}
                <div className="pl-3 border-l-2 border-white/10 space-y-1.5 pt-1">
                  {accounts.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between text-xs text-slate-300 py-1"
                    >
                      <span className="truncate pr-2">{a.name}</span>
                      <span className="mf-value font-semibold whitespace-nowrap text-white">
                        {formatCurrency(balancesByAccount.get(a.id) || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AppModal>
  );
}
