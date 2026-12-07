import React, { useState } from 'react';
import {
  Budget,
  BudgetScopeType,
  GlobalViewFilter,
  PersonRole,
  Transaction,
  WorkspaceData,
} from '../types/finance';
import {
  formatCurrency,
  formatDateBR,
  formatMonthLabel,
  getEffectiveTransactionAmount,
} from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { CurrencyInput } from './ui/CurrencyInput';
import { IconAndColorPicker } from './ui/IconAndColorPicker';
import {
  Plus,
  Edit3,
  Trash2,
  Flame,
  AlertTriangle,
  CheckCircle2,
  PieChart,
} from 'lucide-react';

interface BudgetsViewProps {
  workspace: WorkspaceData;
  selectedMonth: string;
  dateFilterMode: 'dueDate' | 'registrationDate';
  sessionRole?: PersonRole;
  onSaveBudget: (bgt: Budget, isEdit: boolean) => void;
  onDeleteBudget: (budgetId: string) => void;
  onEditTx: (tx: Transaction) => void;
}

export function BudgetsView({
  workspace,
  selectedMonth,
  dateFilterMode,
  sessionRole = 'me',
  onSaveBudget,
  onDeleteBudget,
  onEditTx,
}: BudgetsViewProps) {
  const myMember =
    workspace.members.find((m) => m.role === sessionRole) || workspace.members[0];

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);
  const [name, setName] = useState('');
  const [scopeType, setScopeType] = useState<BudgetScopeType>('category');
  const [targetId, setTargetId] = useState('');
  const [monthlyLimit, setMonthlyLimit] = useState<number>(1000);
  const [ownerFilter, setOwnerFilter] = useState<GlobalViewFilter>('all');
  const [alertPercent, setAlertPercent] = useState(80);
  const [icon, setIcon] = useState('Utensils');
  const [color, setColor] = useState('#F97316');

  const [expandedBudgetId, setExpandedBudgetId] = useState<string | null>(null);

  const openCreate = () => {
    const firstCat = workspace.categories.find((c) => c.type === 'expense');
    setEditingBudget(null);
    setName('');
    setScopeType('category');
    setTargetId(firstCat?.id || '');
    setMonthlyLimit(1000);
    setOwnerFilter('all');
    setAlertPercent(80);
    setIcon(firstCat?.icon || 'Utensils');
    setColor(firstCat?.color || '#F97316');
    setIsModalOpen(true);
  };

  const openEdit = (bgt: Budget) => {
    setEditingBudget(bgt);
    setName(bgt.name);
    setScopeType(bgt.scopeType);
    setTargetId(bgt.targetId);
    setMonthlyLimit(bgt.monthlyLimit);
    setOwnerFilter(bgt.ownerFilter === 'all' ? 'all' : sessionRole);
    setAlertPercent(bgt.alertPercent);
    setIcon(bgt.icon);
    setColor(bgt.color);
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (monthlyLimit <= 0) return;
    const safeFilter: GlobalViewFilter = ownerFilter === 'all' ? 'all' : sessionRole;
    const obj: Budget = {
      id: editingBudget ? editingBudget.id : `bgt-${Date.now()}`,
      name: name.trim() || 'Orçamento Mensal',
      scopeType,
      targetId,
      monthlyLimit,
      ownerFilter: safeFilter,
      alertPercent,
      icon,
      color,
    };
    onSaveBudget(obj, Boolean(editingBudget));
    setIsModalOpen(false);
  };

  const allowedCards = workspace.cards.filter(
    (c) => c.owner === 'both' || c.owner === sessionRole
  );

  const targetOptions =
    scopeType === 'category'
      ? workspace.categories
          .filter((c) => c.type === 'expense')
          .map((c) => ({
            value: c.id,
            label: c.parentId ? `Subcategoria: ${c.name}` : c.name,
            icon: c.icon,
            color: c.color,
          }))
      : scopeType === 'tag'
      ? workspace.tags.map((t) => ({
          value: t.id,
          label: `#${t.name}`,
          icon: 'Tag',
          color: t.color,
        }))
      : allowedCards.map((card) => ({
          value: card.id,
          label: card.name,
          icon: card.icon,
          color: card.color,
        }));

  return (
    <div className="space-y-4 pb-20">
      {/* Header Solid Card */}
      <div className="mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            Orçamentos mensais
          </h2>
          <p className="text-xs text-slate-400">
            Defina tetos de gastos por categoria, tag ou cartão em {formatMonthLabel(selectedMonth)}
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus size={15} />
          Novo orçamento
        </button>
      </div>

      {/* Empty State */}
      {workspace.budgets.length === 0 ? (
        <div className="mf-card p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-[#1877F2]/15 text-[#1877F2] flex items-center justify-center mx-auto">
            <PieChart size={26} />
          </div>
          <h3 className="text-base font-extrabold text-white">
            Nenhum orçamento definido
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Crie tetos de gastos para categorias (como Alimentação ou Lazer) e receba alertas antes de estourar o planejado do mês.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            Criar primeiro orçamento
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {workspace.budgets.map((bgt) => {
            const linkedTransactions = workspace.transactions.filter((tx) => {
              if (tx.type !== 'expense') return false;
              // Padrão Minhas Finanças: compras no cartão abatem imediatamente do teto
              // da categoria no mês da compra (preventivo), enquanto orçamentos de cartão acompanham a fatura
              const purchaseMonth = (tx.purchaseDate || tx.registrationDate).slice(0, 7);
              const invoiceMonthRef = tx.invoiceMonth || tx.dueDate.slice(0, 7);
              const refMonth =
                bgt.scopeType === 'card'
                  ? invoiceMonthRef
                  : purchaseMonth;

              if (refMonth !== selectedMonth) return false;
              if (bgt.scopeType === 'category') {
                return (
                  tx.categoryId === bgt.targetId || tx.subcategoryId === bgt.targetId
                );
              }
              if (bgt.scopeType === 'tag') {
                return tx.tags.includes(bgt.targetId);
              }
              if (bgt.scopeType === 'card') {
                return tx.cardId === bgt.targetId;
              }
              return false;
            });

            const totalSpent = linkedTransactions.reduce(
              (acc, tx) => acc + getEffectiveTransactionAmount(tx, bgt.ownerFilter),
              0
            );

            const pct =
              bgt.monthlyLimit > 0
                ? Math.round((totalSpent / bgt.monthlyLimit) * 100)
                : 0;
            const remaining = Math.max(0, bgt.monthlyLimit - totalSpent);
            const isOver = pct >= 100;
            const isWarn = pct >= bgt.alertPercent && !isOver;
            const isExpanded = expandedBudgetId === bgt.id;

            return (
              <div key={bgt.id} className="mf-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: bgt.color }}
                    >
                      <DynamicIcon name={bgt.icon} size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-white truncate">
                        {bgt.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {bgt.scopeType === 'category'
                          ? 'Categoria'
                          : bgt.scopeType === 'tag'
                          ? 'Tag'
                          : 'Cartão'}{' '}
                        • Alerta em {bgt.alertPercent}%
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(bgt)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                      title="Editar Orçamento"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteBudget(bgt.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#D94332]/20 text-slate-300 hover:text-[#D94332] cursor-pointer"
                      title="Excluir Orçamento"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Valores e Barra Sólida */}
                <div className="p-3.5 rounded-xl bg-black/20 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Utilizado no mês
                      </div>
                      <div className="text-base sm:text-lg font-extrabold text-white">
                        {formatCurrency(totalSpent)}{' '}
                        <span className="text-xs font-normal text-slate-400">
                          de {formatCurrency(bgt.monthlyLimit)}
                        </span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-extrabold ${
                          isOver
                            ? 'bg-[#D94332]/20 text-[#D94332]'
                            : isWarn
                            ? 'bg-[#F0B400]/20 text-[#F0B400]'
                            : 'bg-[#109868]/20 text-[#109868]'
                        }`}
                      >
                        {isOver ? (
                          <AlertTriangle size={12} />
                        ) : isWarn ? (
                          <Flame size={12} />
                        ) : (
                          <CheckCircle2 size={12} />
                        )}
                        {pct}%
                      </span>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        {isOver
                          ? `Excedeu ${formatCurrency(totalSpent - bgt.monthlyLimit)}`
                          : `Disponível ${formatCurrency(remaining)}`}
                      </div>
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full progress-track overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, pct)}%`,
                        backgroundColor: isOver
                          ? '#D94332'
                          : isWarn
                          ? '#F0B400'
                          : '#109868',
                      }}
                    />
                  </div>
                </div>

                {/* Botão Ver Despesas Atreladas */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedBudgetId(isExpanded ? null : bgt.id)
                    }
                    className="text-xs font-bold text-[#1877F2] hover:underline cursor-pointer"
                  >
                    {isExpanded
                      ? 'Ocultar lançamentos'
                      : `Ver ${linkedTransactions.length} despesa(s) neste orçamento`}
                  </button>

                  {isExpanded && (
                    <div className="mt-2.5 space-y-1.5 max-h-48 overflow-y-auto p-2.5 rounded-xl bg-black/25 border border-white/10">
                      {linkedTransactions.length === 0 ? (
                        <div className="text-xs text-slate-400 text-center py-3">
                          Nenhuma despesa atrelada neste mês.
                        </div>
                      ) : (
                        linkedTransactions.map((tx) => (
                          <div
                            key={tx.id}
                            onClick={() => onEditTx(tx)}
                            className="flex items-center justify-between p-2 rounded-lg hover:bg-white/10 cursor-pointer text-xs gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {tx.description}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {formatDateBR(tx.dueDate)}
                              </div>
                            </div>
                            <div className="font-extrabold text-[#D94332] whitespace-nowrap">
                              {formatCurrency(
                                getEffectiveTransactionAmount(tx, bgt.ownerFilter)
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Orçamento */}
      <AppModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingBudget ? 'Editar orçamento mensal' : 'Novo orçamento mensal'}
        headerColor={color}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Nome do orçamento
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Alimentação, Lazer do Casal..."
                className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>

            <CurrencyInput
              label="Limite mensal (R$)"
              value={monthlyLimit}
              onChange={setMonthlyLimit}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AppSelect
              label="Monitorar gastos por:"
              value={scopeType}
              onChange={(v) => {
                const nextScope = v as BudgetScopeType;
                setScopeType(nextScope);
                if (nextScope === 'category') {
                  setTargetId(workspace.categories.find((c) => c.type === 'expense')?.id || '');
                } else if (nextScope === 'tag') {
                  setTargetId(workspace.tags[0]?.id || '');
                } else {
                  setTargetId(allowedCards[0]?.id || '');
                }
              }}
              options={[
                { value: 'category', label: 'Categoria / Subcategoria', icon: 'Layers', color: '#F97316' },
                { value: 'tag', label: 'Tag (#Etiqueta)', icon: 'Tag', color: '#06B6D4' },
                { value: 'card', label: 'Cartão de Crédito', icon: 'CreditCard', color: '#7C3AED' },
              ]}
            />

            <AppSelect
              label="Item monitorado"
              value={targetId}
              onChange={setTargetId}
              searchable
              options={targetOptions}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* REGRA ESTRITA: Apenas Casal ou Minha Parte */}
            <AppSelect
              label="Escopo do orçamento"
              value={ownerFilter}
              onChange={(v) => setOwnerFilter(v as GlobalViewFilter)}
              options={[
                { value: 'all', label: 'Para o Casal (Consolidado)', icon: 'Users', color: '#1877F2' },
                {
                  value: sessionRole,
                  label: `Para Mim (${myMember.name})`,
                  icon: 'User',
                  color: myMember.avatarColor,
                },
              ]}
            />

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Alerta ao atingir: {alertPercent}%
              </label>
              <input
                type="range"
                min={50}
                max={95}
                step={5}
                value={alertPercent}
                onChange={(e) => setAlertPercent(Number(e.target.value))}
                className="w-full accent-[#F0B400] mt-2 cursor-pointer"
              />
            </div>
          </div>

          <IconAndColorPicker
            selectedIcon={icon}
            onSelectIcon={setIcon}
            selectedColor={color}
            onSelectColor={setColor}
          />

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              className="px-4 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white cursor-pointer"
            >
              Salvar orçamento
            </button>
          </div>
        </form>
      </AppModal>
    </div>
  );
}
