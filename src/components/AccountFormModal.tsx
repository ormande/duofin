import React, { useState, useEffect, useMemo } from 'react';
import {
  AccountType,
  BankAccount,
  OwnerScope,
  PersonRole,
  WorkspaceData,
} from '../types/finance';
import { AppModal } from './ui/AppModal';
import { AppSelect } from './ui/AppSelect';
import { CurrencyInput } from './ui/CurrencyInput';
import { AppSwitch } from './ui/AppSwitch';
import { isAccountArchived } from '../lib/financeUtils';
import {
  AlignLeft,
  CircleDollarSign,
  Banknote,
  Landmark,
  FolderTree,
  Hash,
  FileText,
  HelpCircle,
  LayoutGrid,
  Users,
  User,
  Calculator,
} from 'lucide-react';

type RowIcon = React.ComponentType<{
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}>;

function FormRow({
  icon: Icon,
  children,
  borderClass = 'border-b border-slate-200 dark:border-white/10',
  rightAction,
}: {
  icon: RowIcon;
  children: React.ReactNode;
  borderClass?: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <div className={`flex items-center gap-3.5 py-3.5 min-h-[56px] ${borderClass}`}>
      <Icon size={19} className="text-slate-400 shrink-0" />
      <div className="flex-1 min-w-0">{children}</div>
      {rightAction && <div className="shrink-0">{rightAction}</div>}
    </div>
  );
}

function SwitchRow({
  icon: Icon,
  label,
  hint,
  checked,
  onChange,
  color = '#1877F2',
  borderClass = 'border-b border-slate-200 dark:border-white/10',
}: {
  icon: RowIcon;
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  color?: string;
  borderClass?: string;
}) {
  return (
    <div className={`flex items-center gap-3 py-3.5 min-h-[56px] ${borderClass}`}>
      <Icon
        size={19}
        className="shrink-0 transition-colors"
        style={{ color: checked ? color : '#94A3B8' }}
      />
      <div className="flex-1 min-w-0">
        <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </div>
        {hint && (
          <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>
        )}
      </div>
      <AppSwitch checked={checked} onChange={onChange} color={color} />
    </div>
  );
}

interface AccountFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingAccount?: BankAccount | null;
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  onSaveAccount: (account: BankAccount, isEdit: boolean) => void;
}

export function AccountFormModal({
  isOpen,
  onClose,
  editingAccount,
  workspace,
  sessionRole = 'me',
  onSaveAccount,
}: AccountFormModalProps) {
  const myMember =
    workspace.members.find((m) => m.role === sessionRole) || workspace.members[0];

  const [name, setName] = useState('');
  const [accountCategoryId, setAccountCategoryId] = useState('cat-acc-checking');
  const [type, setType] = useState<AccountType>('checking');
  const [initialBalance, setInitialBalance] = useState<number>(0);
  const [overdraftLimit, setOverdraftLimit] = useState<number>(0);
  const [parentAccountId, setParentAccountId] = useState<string>('');
  const [accountNumber, setAccountNumber] = useState('');
  const [additionalData, setAdditionalData] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [owner, setOwner] = useState<OwnerScope>('both');

  useEffect(() => {
    if (!isOpen) return;

    if (editingAccount) {
      setName(editingAccount.name);
      setAccountCategoryId(editingAccount.accountCategoryId || 'cat-acc-checking');
      setType(editingAccount.type);
      setInitialBalance(editingAccount.initialBalance);
      setOverdraftLimit(editingAccount.overdraftLimit ?? 0);
      setParentAccountId(editingAccount.parentAccountId ?? '');
      setAccountNumber(editingAccount.accountNumber ?? '');
      setAdditionalData(editingAccount.additionalData ?? '');
      setIsDefault(Boolean(editingAccount.isDefault));
      setIncludeInTotal(editingAccount.includeInTotal);
      setOwner(editingAccount.owner === 'both' ? 'both' : sessionRole);
    } else {
      setName('');
      const firstCat = workspace.accountCategories?.[0];
      setAccountCategoryId(firstCat?.id || 'cat-acc-checking');
      setType(firstCat?.isInvestment ? 'investment' : 'checking');
      setInitialBalance(0);
      setOverdraftLimit(0);
      setParentAccountId('');
      setAccountNumber('');
      setAdditionalData('');
      setIsDefault(workspace.accounts.length === 0);
      setIncludeInTotal(true);
      setOwner('both');
    }
  }, [isOpen, editingAccount, workspace, sessionRole]);

  const availableParentAccounts = useMemo(() => {
    return workspace.accounts.filter((a) => {
      if (isAccountArchived(a)) return false;
      if (editingAccount && a.id === editingAccount.id) return false;
      if (editingAccount && a.parentAccountId === editingAccount.id) return false;
      if (a.parentAccountId) return false;
      return true;
    });
  }, [workspace.accounts, editingAccount]);

  const parentAccountOptions = useMemo(
    () => [
      { value: '', label: 'Nenhum' },
      ...availableParentAccounts.map((a) => ({
        value: a.id,
        label: a.name,
        icon: a.icon,
        color: a.color,
      })),
    ],
    [availableParentAccounts]
  );

  const categoryOptions = useMemo(() => {
    const list = workspace.accountCategories || [];
    if (list.length === 0) {
      return [
        { value: 'cat-acc-checking', label: 'Conta Corrente', icon: 'Landmark', color: '#1877F2' },
        { value: 'cat-acc-savings', label: 'Poupança', icon: 'PiggyBank', color: '#109868' },
        { value: 'cat-acc-wallet', label: 'Carteira / Dinheiro', icon: 'Wallet', color: '#F0B400' },
        { value: 'cat-acc-investment', label: 'Investimentos', icon: 'TrendingUp', color: '#854D0E' },
        { value: 'cat-acc-other', label: 'Outros', icon: 'Landmark', color: '#64748B' },
      ];
    }
    return list.map((cat) => ({
      value: cat.id,
      label: cat.name,
      icon: cat.icon,
      color: cat.color,
    }));
  }, [workspace.accountCategories]);

  const handleCategoryChange = (catId: string) => {
    setAccountCategoryId(catId);
    const found = (workspace.accountCategories || []).find((c) => c.id === catId);
    if (found) {
      setType(found.isInvestment ? 'investment' : 'checking');
    }
  };

  const handleSave = () => {
    if (!name.trim()) return;

    const selectedCat = (workspace.accountCategories || []).find(
      (c) => c.id === accountCategoryId
    );
    const derivedType: AccountType = selectedCat?.isInvestment
      ? 'investment'
      : type || 'checking';

    const fallbackIcon = selectedCat?.icon || editingAccount?.icon || 'Landmark';
    const fallbackColor = selectedCat?.color || editingAccount?.color || '#1877F2';

    const safeOwner: OwnerScope = owner === 'both' ? 'both' : sessionRole;

    const accObj: BankAccount = {
      id: editingAccount ? editingAccount.id : `acc-${Date.now()}`,
      name: name.trim(),
      type: derivedType,
      accountCategoryId: accountCategoryId || undefined,
      initialBalance,
      overdraftLimit: overdraftLimit > 0 ? Number(overdraftLimit.toFixed(2)) : 0,
      parentAccountId: parentAccountId || null,
      accountNumber: accountNumber.trim() || undefined,
      additionalData: additionalData.trim() || undefined,
      owner: safeOwner,
      includeInTotal,
      sortOrder:
        editingAccount?.sortOrder ??
        (workspace.accounts.length > 0
          ? Math.max(...workspace.accounts.map((a) => a.sortOrder ?? 0)) + 1000
          : 1000),
      isDefault,
      archivedAt: editingAccount?.archivedAt ?? null,
      icon: fallbackIcon,
      color: fallbackColor,
    };

    onSaveAccount(accObj, Boolean(editingAccount));
    onClose();
  };

  const canSave = name.trim().length > 0;

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingAccount ? 'Editar Conta' : 'Nova Conta'}
      maxWidth="md"
      headerColor="#1877F2"
      headerRight={
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="px-6 py-2 rounded-full text-sm font-bold text-white bg-[#1877F2] shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
        >
          Salvar
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSave();
        }}
        className="space-y-0 text-slate-800 dark:text-slate-100"
      >
        {/* Row 1: Descrição */}
        <FormRow
          icon={AlignLeft}
          rightAction={<Landmark size={18} className="text-slate-400" />}
        >
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Descrição"
            className="w-full bg-transparent text-sm sm:text-base font-medium placeholder-slate-400 focus:outline-hidden"
          />
        </FormRow>

        {/* Row 2: Saldo inicial */}
        <FormRow
          icon={CircleDollarSign}
          rightAction={<Calculator size={17} className="text-slate-400" />}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
              Saldo inicial
            </span>
            <div className="w-36 sm:w-44">
              <CurrencyInput
                value={initialBalance}
                onChange={setInitialBalance}
                accentTextClass="text-slate-900 dark:text-white font-semibold text-right"
              />
            </div>
          </div>
        </FormRow>

        {/* Row 3: Cheque especial */}
        <FormRow icon={Banknote}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300">
              Cheque especial
            </span>
            <div className="w-36 sm:w-44">
              <CurrencyInput
                value={overdraftLimit}
                onChange={setOverdraftLimit}
                accentTextClass="text-slate-900 dark:text-white font-semibold text-right"
              />
            </div>
          </div>
        </FormRow>

        {/* Row 4: Categoria */}
        <div className="py-2.5 border-b border-slate-200 dark:border-white/10">
          <AppSelect
            label="Categoria"
            value={accountCategoryId}
            onChange={handleCategoryChange}
            options={categoryOptions}
          />
        </div>

        {/* Row 5: Agrupar em */}
        <div className="py-2.5 border-b border-slate-200 dark:border-white/10">
          <AppSelect
            label="Agrupar em"
            value={parentAccountId}
            onChange={setParentAccountId}
            options={parentAccountOptions}
          />
        </div>

        {/* Row 6: Número da conta */}
        <FormRow
          icon={Hash}
          rightAction={
            <div
              title="Identificação da agência e conta para seu controle"
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-help"
            >
              <HelpCircle size={16} />
            </div>
          }
        >
          <input
            type="text"
            value={accountNumber}
            onChange={(e) => setAccountNumber(e.target.value)}
            placeholder="Número da conta"
            className="w-full bg-transparent text-xs sm:text-sm font-medium placeholder-slate-400 focus:outline-hidden"
          />
        </FormRow>

        {/* Row 7: Dados adicionais */}
        <FormRow icon={FileText}>
          <input
            type="text"
            value={additionalData}
            onChange={(e) => setAdditionalData(e.target.value)}
            placeholder="Dados adicionais"
            className="w-full bg-transparent text-xs sm:text-sm font-medium placeholder-slate-400 focus:outline-hidden"
          />
        </FormRow>

        {/* Row 8: Padrão para ser descontado */}
        <SwitchRow
          icon={Landmark}
          label="Padrão para ser descontado"
          hint="Usar como conta padrão para despesas e novas transações"
          checked={isDefault}
          onChange={setIsDefault}
          color="#1877F2"
        />

        {/* Row 9: Exibir na tela de Resumo */}
        <SwitchRow
          icon={LayoutGrid}
          label="Exibir na tela de Resumo"
          hint="Somar saldo e movimentações no total consolidado"
          checked={includeInTotal}
          onChange={setIncludeInTotal}
          color="#1877F2"
        />

        {/* Row 10: Titularidade (Casal / Individual) */}
        <div className="pt-3 border-t border-slate-200 dark:border-white/10">
          <AppSelect
            label="Titularidade da conta"
            value={owner}
            onChange={(v) => setOwner(v as OwnerScope)}
            options={[
              {
                value: 'both',
                label: 'Conjunta / Casal',
                icon: 'Users',
                color: '#1877F2',
              },
              {
                value: sessionRole,
                label: `Individual (${myMember.name})`,
                icon: 'User',
                color: myMember.avatarColor,
              },
            ]}
          />
        </div>
      </form>
    </AppModal>
  );
}
