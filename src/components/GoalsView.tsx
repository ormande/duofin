import React, { useState } from 'react';
import { format, differenceInMonths, parseISO } from 'date-fns';
import {
  FinancialGoal,
  GoalContribution,
  OwnerScope,
  PersonRole,
  WorkspaceData,
} from '../types/finance';
import { calculateAccountBalance, formatCurrency, formatDateBR } from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { AppDatePicker } from './ui/AppDatePicker';
import { CurrencyInput } from './ui/CurrencyInput';
import { IconAndColorPicker } from './ui/IconAndColorPicker';
import {
  Plus,
  Edit3,
  Trash2,
  PiggyBank,
  Calendar,
  TrendingUp,
  Target,
} from 'lucide-react';

interface GoalsViewProps {
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  onSaveGoal: (goal: FinancialGoal, isEdit: boolean) => boolean | void;
  onDeleteGoal: (goalId: string) => void;
}

export function GoalsView({
  workspace,
  sessionRole = 'me',
  onSaveGoal,
  onDeleteGoal,
}: GoalsViewProps) {
  const myMember =
    workspace.members.find((m) => m.role === sessionRole) || workspace.members[0];
  const partnerMember =
    workspace.members.find((m) => m.role !== sessionRole) || workspace.members[0];

  const allowedAccounts = workspace.accounts.filter(
    (a) => !a.archivedAt && (a.owner === 'both' || a.owner === sessionRole)
  );

  const [isGoalModalOpen, setIsGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<FinancialGoal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState<number>(15000);
  const [initialAmount, setInitialAmount] = useState<number>(0);
  const [deadline, setDeadline] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [linkedAccountId, setLinkedAccountId] = useState(allowedAccounts[0]?.id || '');
  const [owner, setOwner] = useState<OwnerScope>('both');
  const [icon, setIcon] = useState('Target');
  const [color, setColor] = useState('#109868');

  // Contribution Modal
  const [activeGoalForContrib, setActiveGoalForContrib] = useState<FinancialGoal | null>(null);
  const [editingContrib, setEditingContrib] = useState<GoalContribution | null>(null);
  const [contribAmount, setContribAmount] = useState<number>(0);
  const [contribDate, setContribDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [contribNotes, setContribNotes] = useState('');
  const [contribAccountId, setContribAccountId] = useState('');

  const openCreateGoal = () => {
    setEditingGoal(null);
    setName('');
    setTargetAmount(15000);
    setInitialAmount(0);
    setDeadline(format(new Date(Date.now() + 180 * 86400000), 'yyyy-MM-dd'));
    setLinkedAccountId(allowedAccounts[0]?.id || '');
    setOwner('both');
    setIcon('Target');
    setColor('#109868');
    setIsGoalModalOpen(true);
  };

  const openEditGoal = (g: FinancialGoal) => {
    setEditingGoal(g);
    setName(g.name);
    setTargetAmount(g.targetAmount);
    setInitialAmount(g.initialAmount);
    setDeadline(g.deadline);
    setLinkedAccountId(g.linkedAccountId || '');
    setOwner(g.owner === 'both' ? 'both' : sessionRole);
    setIcon(g.icon);
    setColor(g.color);
    setIsGoalModalOpen(true);
  };

  const handleSaveGoalForm = (e: React.FormEvent) => {
    e.preventDefault();
    if (targetAmount <= 0 || (!editingGoal && initialAmount > 0 && !linkedAccountId)) return;

    const safeOwner: OwnerScope = 'me';
    const goalId = editingGoal?.id || `goal-${Date.now()}`;
    const obj: FinancialGoal = {
      id: goalId,
      name: name.trim() || 'Novo Objetivo',
      targetAmount,
      initialAmount: editingGoal?.initialAmount || 0,
      deadline,
      linkedAccountId: linkedAccountId || undefined,
      owner: safeOwner,
      icon,
      color,
      contributions: editingGoal ? editingGoal.contributions : initialAmount > 0
        ? [{ id: `contrib-initial-${goalId}`, date: format(new Date(), 'yyyy-MM-dd'),
            amount: initialAmount, member: sessionRole, accountId: linkedAccountId,
            notes: 'Depósito inicial' }]
        : [],
    };
    if (onSaveGoal(obj, Boolean(editingGoal)) === false) return;
    setIsGoalModalOpen(false);
  };

  const openAddContrib = (goal: FinancialGoal) => {
    setActiveGoalForContrib(goal);
    setEditingContrib(null);
    setContribAmount(0);
    setContribDate(format(new Date(), 'yyyy-MM-dd'));
    setContribNotes('');
    setContribAccountId(goal.linkedAccountId || allowedAccounts[0]?.id || '');
  };

  const openEditContrib = (goal: FinancialGoal, contrib: GoalContribution) => {
    setActiveGoalForContrib(goal);
    setEditingContrib(contrib);
    setContribAmount(contrib.amount);
    setContribDate(contrib.date);
    setContribNotes(contrib.notes || '');
    setContribAccountId(contrib.accountId || goal.linkedAccountId || allowedAccounts[0]?.id || '');
  };

  const handleSaveContrib = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGoalForContrib || contribAmount <= 0 || !contribAccountId) return;

    const newContrib: GoalContribution = {
      id: editingContrib ? editingContrib.id : `contrib-${Date.now()}`,
      date: contribDate,
      amount: contribAmount,
      member: editingContrib ? editingContrib.member : sessionRole,
      accountId: contribAccountId,
      notes: contribNotes.trim() || undefined,
    };

    const updatedContribs = editingContrib
      ? activeGoalForContrib.contributions.map((c) =>
          c.id === editingContrib.id ? newContrib : c
        )
      : [newContrib, ...activeGoalForContrib.contributions];

    if (onSaveGoal(
      {
        ...activeGoalForContrib,
        contributions: updatedContribs,
      },
      true
    ) === false) return;
    setActiveGoalForContrib(null);
  };

  const handleDeleteContrib = (goal: FinancialGoal, contribId: string) => {
    onSaveGoal(
      {
        ...goal,
        contributions: goal.contributions.filter((c) => c.id !== contribId),
      },
      true
    );
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Header Solid Card */}
      <div className="mf-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-white">
            Objetivos & metas financeiras
          </h2>
          <p className="text-xs text-slate-400">
            Planeje viagens, reservas e conquistas acompanhando a evolução dos seus depósitos
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateGoal}
          className="px-4 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus size={15} />
          Novo objetivo
        </button>
      </div>

      {/* Empty State */}
      {workspace.goals.length === 0 ? (
        <div className="mf-card p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-full bg-[#109868]/15 text-[#109868] flex items-center justify-center mx-auto">
            <Target size={26} />
          </div>
          <h3 className="text-base font-extrabold text-white">
            Nenhum objetivo cadastrado
          </h3>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Defina uma meta financeira (como Reserva de Emergência, Viagem ou Casamento) para acompanhar quanto falta guardar por mês.
          </p>
          <button
            type="button"
            onClick={openCreateGoal}
            className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus size={15} />
            Criar primeiro objetivo
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {workspace.goals.map((goal) => {
            const contribsSum = goal.contributions.reduce((acc, c) => acc + c.amount, 0);
            const currentSaved = goal.initialAmount + contribsSum;
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((currentSaved / goal.targetAmount) * 100))
                : 0;
            const remaining = Math.max(0, goal.targetAmount - currentSaved);

            let monthsLeft = 1;
            try {
              monthsLeft = Math.max(
                1,
                differenceInMonths(parseISO(goal.deadline), new Date())
              );
            } catch {
              monthsLeft = 1;
            }
            const monthlyNeeded = remaining / monthsLeft;

            return (
              <div key={goal.id} className="mf-card p-5 space-y-4">
                {/* Header Meta */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 shadow-sm"
                      style={{ backgroundColor: goal.color }}
                    >
                      <DynamicIcon name={goal.icon} size={18} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm sm:text-base font-extrabold text-white truncate">
                        {goal.name}
                      </div>
                      <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="flex items-center gap-1">
                          <Calendar size={11} /> {formatDateBR(goal.deadline)}
                        </span>
                        <span>•</span>
                        <span className="text-[#1877F2] font-semibold">
                          ~{formatCurrency(monthlyNeeded)}/mês
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditGoal(goal)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 hover:text-white cursor-pointer"
                      title="Editar Objetivo"
                    >
                      <Edit3 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      className="p-1.5 rounded-lg bg-white/5 hover:bg-[#D94332]/20 text-slate-300 hover:text-[#D94332] cursor-pointer"
                      title="Excluir Objetivo"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* Progresso */}
                <div className="p-3.5 rounded-xl bg-black/20 border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Acumulado
                      </div>
                      <div className="text-lg font-extrabold text-[#109868]">
                        {formatCurrency(currentSaved)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] font-bold uppercase text-slate-400">
                        Meta ({pct}%)
                      </div>
                      <div className="text-base font-extrabold text-white">
                        {formatCurrency(goal.targetAmount)}
                      </div>
                    </div>
                  </div>

                  <div className="w-full h-2 rounded-full progress-track overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: goal.color,
                      }}
                    />
                  </div>

                  <div className="flex justify-between text-[11px] text-slate-400">
                    <span>Inicial: {formatCurrency(goal.initialAmount)}</span>
                    <span>Faltam: {formatCurrency(remaining)}</span>
                  </div>
                </div>

                {/* Histórico de Depósitos */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                      <TrendingUp size={13} className="text-[#109868]" />
                      Depósitos ({goal.contributions.length})
                    </span>

                    <button
                      type="button"
                      onClick={() => openAddContrib(goal)}
                      className="px-3 py-1.5 rounded-lg btn-vivid-emerald text-xs font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <PiggyBank size={13} />
                      Novo depósito
                    </button>
                  </div>

                  {goal.contributions.length === 0 ? (
                    <div className="py-3.5 text-center text-xs text-slate-400 rounded-xl bg-black/15 border border-white/5">
                      Nenhum depósito registrado ainda.
                    </div>
                  ) : (
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1">
                      {goal.contributions.map((c) => {
                        const memberName =
                          c.member === sessionRole ? myMember.name : partnerMember.name;
                        return (
                          <div
                            key={c.id}
                            className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between text-xs gap-2"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-white truncate">
                                {c.notes || 'Depósito'} •{' '}
                                <span className="text-[#1877F2]">{memberName}</span>
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {formatDateBR(c.date)} • {workspace.accounts.find((a) => a.id === c.accountId)?.name || 'Origem legada'}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="font-extrabold text-[#109868] whitespace-nowrap">
                                +{formatCurrency(c.amount)}
                              </span>
                              <button
                                type="button"
                                onClick={() => openEditContrib(goal, c)}
                                className="p-1 text-slate-400 hover:text-white cursor-pointer"
                                title="Editar Depósito"
                              >
                                <Edit3 size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteContrib(goal, c.id)}
                                className="p-1 text-slate-400 hover:text-[#D94332] cursor-pointer"
                                title="Excluir Depósito"
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Criar / Editar Objetivo */}
      <AppModal
        isOpen={isGoalModalOpen}
        onClose={() => setIsGoalModalOpen(false)}
        title={editingGoal ? 'Editar objetivo financeiro' : 'Novo objetivo financeiro'}
        headerColor={color}
      >
        <form onSubmit={handleSaveGoalForm} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
                Nome do objetivo
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Reserva de Emergência, Viagem..."
                className="w-full mf-input rounded-xl px-4 py-2.5 text-sm text-white"
              />
            </div>

          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CurrencyInput
              label="Valor alvo desejado (R$)"
              value={targetAmount}
              onChange={setTargetAmount}
              required
            />

            {editingGoal ? (
              <div className="text-xs text-slate-500 dark:text-slate-400 self-center">
                Saldo inicial legado: {formatCurrency(editingGoal.initialAmount)}. Use depósitos para acrescentar dinheiro.
              </div>
            ) : (
              <CurrencyInput label="Depósito inicial (R$)" value={initialAmount} onChange={setInitialAmount} />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AppDatePicker
              label="Data alvo / Prazo"
              value={deadline}
              onChange={setDeadline}
              accentColor={color}
            />

            <AppSelect
              label="Conta para o depósito inicial"
              value={linkedAccountId}
              onChange={setLinkedAccountId}
              options={allowedAccounts.map((a) => ({
                value: a.id,
                label: a.name,
                icon: a.icon,
                color: a.color,
              }))}
            />
          </div>

          <IconAndColorPicker
            selectedIcon={icon}
            onSelectIcon={setIcon}
            selectedColor={color}
            onSelectColor={setColor}
          />

          {!editingGoal && initialAmount > 0 && !linkedAccountId && (
            <p className="text-xs text-[#D94332]">Escolha uma conta para debitar o depósito inicial.</p>
          )}

          <div className="flex justify-end gap-2.5 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setIsGoalModalOpen(false)}
              className="px-4 py-2.5 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={targetAmount <= 0 || (!editingGoal && initialAmount > 0 && !linkedAccountId)}
              className="px-5 py-2.5 rounded-xl btn-vivid-blue text-xs font-bold text-white cursor-pointer"
            >
              Salvar objetivo
            </button>
          </div>
        </form>
      </AppModal>

      {/* Modal Criar / Editar Depósito no Objetivo */}
      <AppModal
        isOpen={Boolean(activeGoalForContrib)}
        onClose={() => setActiveGoalForContrib(null)}
        title={
          editingContrib
            ? 'Editar depósito'
            : `Novo depósito — ${activeGoalForContrib?.name}`
        }
        maxWidth="md"
        headerColor="#109868"
      >
        <form onSubmit={handleSaveContrib} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CurrencyInput
              label="Valor do depósito (R$)"
              value={contribAmount}
              onChange={setContribAmount}
              accentTextClass="text-[#109868]"
              required
            />

            <AppDatePicker
              label="Data do depósito"
              value={contribDate}
              onChange={setContribDate}
              accentColor="#109868"
            />
          </div>

          <AppSelect
            label="Debitar da conta"
            value={contribAccountId}
            onChange={setContribAccountId}
            options={allowedAccounts.map((account) => ({ value: account.id, label: account.name,
              icon: account.icon, color: account.color }))}
          />
          {allowedAccounts.length === 0 && (
            <p className="text-xs text-[#D94332]">Cadastre uma conta antes de fazer depósitos.</p>
          )}
          {contribAccountId && (() => {
            const account = allowedAccounts.find((item) => item.id === contribAccountId);
            if (!account) return null;
            const balance = calculateAccountBalance(account, workspace.transactions, workspace.invoicePayments,
              contribDate.slice(0, 7), workspace.accountMonthBalances || [], workspace.goals || []);
            return <p className="text-xs text-slate-500 dark:text-slate-400">
              Disponível com cheque especial: {formatCurrency(balance.availableBalance)}
            </p>;
          })()}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Observação (Opcional)
            </label>
            <input
              type="text"
              value={contribNotes}
              onChange={(e) => setContribNotes(e.target.value)}
              placeholder="Ex: Décimo terceiro, Economia mensal..."
              className="w-full mf-input rounded-xl px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={() => setActiveGoalForContrib(null)}
              className="px-4 py-2 rounded-xl mf-card-interactive text-xs font-bold text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={contribAmount <= 0 || !contribAccountId}
              className="px-5 py-2 rounded-xl btn-vivid-emerald text-xs font-bold cursor-pointer"
            >
              Confirmar depósito
            </button>
          </div>
        </form>
      </AppModal>
    </div>
  );
}
