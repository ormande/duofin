import { matchesSearch } from '../lib/search';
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
import { CalculatorModal } from './CalculatorModal';
import { BANK_LOGOS, BankLogoOption, getBankLogoByIcon } from '../lib/bankLogos';
import { DynamicIcon } from '../lib/icons';
import {
  AlignLeft,
  CircleDollarSign,
  Banknote,
  Landmark,
  Hash,
  FileText,
  HelpCircle,
  LayoutGrid,
  Calculator,
  Check,
  Search,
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
    <div className={`flex items-center gap-3.5 py-3.5 min-h-[3.5rem] ${borderClass}`}>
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
    <div className={`flex items-center gap-3 py-3.5 min-h-[3.5rem] ${borderClass}`}>
      <Icon
        size={19}
        className="shrink-0 transition-colors"
        style={{ color: checked ? color : '#94A3B8' }}
      />
      <div className="flex-1 min-w-0">
        <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
          {label}
        </div>
        {hint && (
          <div className="text-xs text-slate-500 dark:text-slate-400">{hint}</div>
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
  const [name, setName] = useState('');
  const [accountCategoryId, setAccountCategoryId] = useState('cat-acc-checking');
  const [type, setType] = useState<AccountType>('checking');
  const [initialBalance, setInitialBalance] = useState<number>(0);
  const [overdraftLimit, setOverdraftLimit] = useState<number>(0);
  const [accountNumber, setAccountNumber] = useState('');
  const [additionalData, setAdditionalData] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [includeInTotal, setIncludeInTotal] = useState(true);
  const [icon, setIcon] = useState<string>('Landmark');
  const [color, setColor] = useState<string>('#1877F2');

  const [isBankPickerOpen, setIsBankPickerOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [isBalanceCalcOpen, setIsBalanceCalcOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setIsBankPickerOpen(false);
    setBankSearch('');
    setIsBalanceCalcOpen(false);

    if (editingAccount) {
      setName(editingAccount.name);
      setAccountCategoryId(editingAccount.accountCategoryId || 'cat-acc-checking');
      setType(editingAccount.type);
      setInitialBalance(editingAccount.initialBalance);
      setOverdraftLimit(editingAccount.overdraftLimit ?? 0);
      setAccountNumber(editingAccount.accountNumber ?? '');
      setAdditionalData(editingAccount.additionalData ?? '');
      setIsDefault(Boolean(editingAccount.isDefault));
      setIncludeInTotal(editingAccount.includeInTotal);
      setIcon(editingAccount.icon || 'Landmark');
      setColor(editingAccount.color || '#1877F2');
    } else {
      setName('');
      const firstCat = workspace.accountCategories?.[0];
      setAccountCategoryId(firstCat?.id || 'cat-acc-checking');
      setType(firstCat?.isInvestment ? 'investment' : 'checking');
      setInitialBalance(0);
      setOverdraftLimit(0);
      setAccountNumber('');
      setAdditionalData('');
      setIsDefault(workspace.accounts.length === 0);
      setIncludeInTotal(true);
      setIcon(firstCat?.icon || 'Landmark');
      setColor(firstCat?.color || '#1877F2');
    }
  }, [isOpen, editingAccount, workspace, sessionRole]);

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

  const filteredBanks = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    if (!q) return BANK_LOGOS;
    return BANK_LOGOS.filter((b) => matchesSearch(q, b.name));
  }, [bankSearch]);

  const selectedBank = getBankLogoByIcon(icon);

  const handleCategoryChange = (catId: string) => {
    setAccountCategoryId(catId);
    const found = (workspace.accountCategories || []).find((c) => c.id === catId);
    if (found) {
      setType(found.isInvestment ? 'investment' : 'checking');
      // Só atualiza ícone/cor padrão se o usuário não tiver escolhido uma logo de banco
      if (!selectedBank) {
        setIcon(found.icon || 'Landmark');
        setColor(found.color || '#1877F2');
      }
    }
  };

  const handleSelectBank = (bank: BankLogoOption | null) => {
    if (bank) {
      setIcon(bank.iconKey);
      setColor(bank.color);
      if (!name.trim()) {
        setName(bank.name);
      }
    } else {
      const found = (workspace.accountCategories || []).find((c) => c.id === accountCategoryId);
      setIcon(found?.icon || 'Landmark');
      setColor(found?.color || '#1877F2');
    }
    setIsBankPickerOpen(false);
    setBankSearch('');
  };

  const handleSave = () => {
    if (!name.trim()) return;

    const selectedCat = (workspace.accountCategories || []).find(
      (c) => c.id === accountCategoryId
    );
    const derivedType: AccountType = selectedCat?.isInvestment
      ? 'investment'
      : type || 'checking';

    const safeOwner: OwnerScope = 'me';

    const accObj: BankAccount = {
      id: editingAccount ? editingAccount.id : `acc-${Date.now()}`,
      name: name.trim(),
      type: derivedType,
      accountCategoryId: accountCategoryId || undefined,
      initialBalance,
      overdraftLimit: overdraftLimit > 0 ? Number(overdraftLimit.toFixed(2)) : 0,
      parentAccountId: null,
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
      icon: icon || selectedCat?.icon || 'Landmark',
      color: color || selectedCat?.color || '#1877F2',
    };

    onSaveAccount(accObj, Boolean(editingAccount));
    onClose();
  };

  const canSave = name.trim().length > 0;

  return (
    <>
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
          {/* Row 1: Descrição + Seletor de ícone do banco */}
          <FormRow
            icon={AlignLeft}
            rightAction={
              <button
                type="button"
                onClick={() => setIsBankPickerOpen(true)}
                title={selectedBank ? `Banco: ${selectedBank.name} (clique para alterar)` : 'Escolher ícone do banco'}
                aria-label="Escolher ícone do banco"
                className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition hover:scale-105 ring-2 ring-slate-200 dark:ring-white/15 hover:ring-[#1877F2] overflow-hidden"
                style={{ backgroundColor: selectedBank ? selectedBank.badgeBg : 'var(--bg-interactive)' }}
              >
                {selectedBank ? (
                  <DynamicIcon name={selectedBank.iconKey} size={20} />
                ) : (
                  <Landmark size={18} className="text-slate-400" />
                )}
              </button>
            }
          >
            <input
              type="text"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Descrição"
              className="input-inline w-full bg-transparent text-sm sm:text-base font-medium placeholder-slate-400 focus:outline-hidden"
            />
          </FormRow>

          {/* Row 2: Saldo inicial + Calculadora */}
          <FormRow
            icon={CircleDollarSign}
            rightAction={
              <button
                type="button"
                onClick={() => setIsBalanceCalcOpen(true)}
                title="Abrir calculadora para ajustar saldo inicial"
                aria-label="Abrir calculadora de saldo inicial"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-[#1877F2] hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer transition"
              >
                <Calculator size={18} />
              </button>
            }
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
                Saldo inicial
              </span>
              <div className="w-36 sm:w-44">
                <CurrencyInput
                  value={initialBalance}
                  onChange={setInitialBalance}
                  allowNegative
                  hideNegativeToggle
                  accentTextClass={`font-semibold text-right ${initialBalance < 0 ? 'text-[#D94332]' : 'text-slate-900 dark:text-white'}`}
                />
              </div>
            </div>
          </FormRow>

          {/* Row 3: Cheque especial */}
          <FormRow icon={Banknote}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap">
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

          {/* Row 5: Número da conta */}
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
              className="input-inline w-full bg-transparent text-sm font-medium placeholder-slate-400 focus:outline-hidden"
            />
          </FormRow>

          {/* Row 6: Dados adicionais */}
          <FormRow icon={FileText}>
            <input
              type="text"
              value={additionalData}
              onChange={(e) => setAdditionalData(e.target.value)}
              placeholder="Dados adicionais"
              className="input-inline w-full bg-transparent text-sm font-medium placeholder-slate-400 focus:outline-hidden"
            />
          </FormRow>

          {/* Row 7: Padrão para ser descontado */}
          <SwitchRow
            icon={Landmark}
            label="Padrão para ser descontado"
            hint="Usar como conta padrão para despesas e novas transações"
            checked={isDefault}
            onChange={setIsDefault}
            color="#1877F2"
          />

          {/* Row 8: Exibir na tela de Resumo */}
          <SwitchRow
            icon={LayoutGrid}
            label="Exibir na tela de Resumo"
            hint="Somar saldo e movimentações no total consolidado"
            checked={includeInTotal}
            onChange={setIncludeInTotal}
            color="#1877F2"
            borderClass=""
          />
        </form>
      </AppModal>

      {/* Seletor de Logo do Banco */}
      <AppModal
        isOpen={isBankPickerOpen}
        onClose={() => setIsBankPickerOpen(false)}
        title="Escolher instituição"
        subtitle="Selecione o banco para usar a logo oficial na conta"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={bankSearch}
              onChange={(e) => setBankSearch(e.target.value)}
              placeholder="Buscar banco..."
              className="mf-input w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {!bankSearch.trim() && (
              <button
                type="button"
                onClick={() => handleSelectBank(null)}
                className={`btn-square p-3 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition text-center ${
                  !selectedBank
                    ? 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]'
                    : 'mf-card-interactive text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="w-11 h-11 rounded-full bg-slate-200/80 dark:bg-white/10 flex items-center justify-center shrink-0">
                  <Landmark size={20} />
                </span>
                <span className="text-xs font-semibold leading-tight">Padrão</span>
              </button>
            )}

            {filteredBanks.map((bank) => {
              const active = icon === bank.iconKey;
              return (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => handleSelectBank(bank)}
                  className={`btn-square relative p-3 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition text-center ${
                    active
                      ? 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]'
                      : 'mf-card-interactive text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {active && (
                    <span className="absolute top-2 right-2 w-4 h-4 rounded-full bg-[#1877F2] text-white flex items-center justify-center">
                      <Check size={10} strokeWidth={3} />
                    </span>
                  )}
                  <span
                    className="w-11 h-11 rounded-full flex items-center justify-center shrink-0 overflow-hidden shadow-sm"
                    style={{ backgroundColor: bank.badgeBg }}
                  >
                    <DynamicIcon name={bank.iconKey} size={24} />
                  </span>
                  <span className="text-xs font-semibold leading-tight truncate w-full">
                    {bank.name}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </AppModal>

      {/* Calculadora adaptada para Saldo Inicial */}
      <CalculatorModal
        isOpen={isBalanceCalcOpen}
        onClose={() => setIsBalanceCalcOpen(false)}
        mode="balance"
        initialValue={initialBalance}
        onApply={(val) => setInitialBalance(val)}
      />
    </>
  );
}
