import { matchesSearch } from '../lib/search';
import React, { useEffect, useState } from 'react';
import {
  AlignLeft,
  CircleDollarSign,
  Banknote,
  CreditCard as CreditCardIcon,
  Landmark,
  HelpCircle,
  CalendarClock,
  CalendarDays,
  Palette,
  Search,
  Check,
} from 'lucide-react';
import { CreditCard, OwnerScope, PersonRole, WorkspaceData } from '../types/finance';
import { AppModal } from './ui/AppModal';
import { AppSelect, SelectOption } from './ui/AppSelect';
import { AppSwitch } from './ui/AppSwitch';
import { CurrencyInput } from './ui/CurrencyInput';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { ColorPickerDialog } from './ui/ColorPickerDialog';
import { DynamicIcon } from '../lib/icons';
import { CARD_ISSUER_LOGOS, BankLogoOption, getBankLogoByIcon } from '../lib/bankLogos';
import { CARD_BRANDS } from '../lib/cardBrands';

type RowIcon = React.ComponentType<{ size?: number; className?: string }>;

const ROW_BORDER = 'border-b border-slate-200 dark:border-white/10';

const DAY_OPTIONS: SelectOption[] = Array.from({ length: 31 }, (_, i) => ({
  value: String(i + 1),
  label: `Dia ${String(i + 1).padStart(2, '0')}`,
}));

function Row({
  icon: Icon,
  children,
  borderClass = ROW_BORDER,
}: {
  icon: RowIcon;
  children: React.ReactNode;
  borderClass?: string;
}) {
  return (
    <div className={`flex items-center gap-4 py-3.5 min-h-[56px] ${borderClass}`}>
      <Icon size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}

function DaySelect({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="w-28">
      <AppSelect
        plain
        align="right"
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
        options={DAY_OPTIONS}
        minMenuWidth={130}
      />
    </div>
  );
}

interface CardFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCard: CreditCard | null;
  workspace: WorkspaceData;
  sessionRole?: PersonRole;
  /** `openingInvoice` > 0 gera um lançamento inicial na fatura atual (apenas cartão novo). */
  onSave: (card: CreditCard, isEdit: boolean, openingInvoice: number) => void;
}

const BRANDS: { value: CreditCard['brand']; label: string }[] = [
  ...CARD_BRANDS.map((b) => ({ value: b.value, label: b.label })),
  { value: 'Outro', label: 'Outra bandeira' },
];

/** Modal "Novo Cartão" / "Editar Cartão" no padrão da referência (linhas com ícone, Salvar em pílula). */
export function CardFormModal({
  isOpen,
  onClose,
  editingCard,
  workspace,
  sessionRole = 'me',
  onSave,
}: CardFormModalProps) {
  const myMember =
    workspace.members.find((m) => m.role === sessionRole) || workspace.members[0];
  const allowedAccounts = workspace.accounts.filter(
    (a) => !a.archivedAt && (a.owner === 'both' || a.owner === sessionRole)
  );

  const [name, setName] = useState('');
  const [color, setColor] = useState('#1E88E5');
  const [brand, setBrand] = useState<CreditCard['brand']>('Mastercard');
  const [totalLimit, setTotalLimit] = useState(0);
  const [openingInvoice, setOpeningInvoice] = useState(0);
  const [accountId, setAccountId] = useState('');
  const [lastFourDigits, setLastFourDigits] = useState('');
  const [closingDay, setClosingDay] = useState(1);
  const [dynamicClosing, setDynamicClosing] = useState(false);
  const [daysBeforeDueClosing, setDaysBeforeDueClosing] = useState<number | undefined>(undefined);
  const [closingOnBusinessDays, setClosingOnBusinessDays] = useState(false);
  const [dueDay, setDueDay] = useState(1);
  const [dueOnBusinessDays, setDueOnBusinessDays] = useState(true);
  const [isLinkedAccount, setIsLinkedAccount] = useState(false);
  const [isMain, setIsMain] = useState(false);
  const [owner, setOwner] = useState<OwnerScope>('me');
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [icon, setIcon] = useState('CreditCard');
  const [isIssuerPickerOpen, setIsIssuerPickerOpen] = useState(false);
  const [issuerSearch, setIssuerSearch] = useState('');

  const brandOptions: SelectOption[] = [
    // Cartões antigos podem ter um emissor salvo como "bandeira": mantém a opção visível.
    ...(BRANDS.some((b) => b.value === brand)
      ? []
      : [{ value: brand, label: brand === 'C6' ? 'C6 Bank' : brand }]),
    ...BRANDS.map((b) => ({ value: b.value, label: b.label })),
  ];

  const selectedIssuer = getBankLogoByIcon(icon);
  const filteredIssuers = CARD_ISSUER_LOGOS.filter((b) =>
    matchesSearch(issuerSearch, b.name)
  );
  const handleSelectIssuer = (bank: BankLogoOption | null) => {
    if (bank) {
      setIcon(bank.iconKey);
      setColor(bank.color);
      if (!name.trim()) setName(bank.name);
    } else {
      setIcon('CreditCard');
    }
    setIsIssuerPickerOpen(false);
    setIssuerSearch('');
  };

  const accountOptions: SelectOption[] = [
    { value: '', label: 'Nenhuma (sem débito direto)' },
    ...allowedAccounts.map((a) => ({
      value: a.id,
      label: a.name,
      sublabel:
        a.type === 'checking'
          ? 'Conta corrente'
          : a.type === 'savings'
          ? 'Poupança'
          : a.type === 'investment'
          ? 'Investimento'
          : 'Carteira',
      color: a.color,
      icon: a.icon || 'Landmark',
    })),
  ];

  useEffect(() => {
    if (!isOpen) return;
    if (editingCard) {
      setName(editingCard.name);
      setColor(editingCard.color);
      setIcon(editingCard.icon || 'CreditCard');
      setBrand(editingCard.brand);
      setTotalLimit(editingCard.totalLimit);
      setOpeningInvoice(0);
      setAccountId(editingCard.defaultAccountId || '');
      setLastFourDigits(editingCard.lastFourDigits || '');
      setClosingDay(editingCard.closingDay);
      setDynamicClosing(Boolean(editingCard.dynamicClosing));
      setDaysBeforeDueClosing(editingCard.daysBeforeDueClosing);
      setClosingOnBusinessDays(Boolean(editingCard.closingOnBusinessDays));
      setDueDay(editingCard.dueDay);
      setDueOnBusinessDays(editingCard.dueOnBusinessDays ?? true);
      setIsLinkedAccount(Boolean(editingCard.isLinkedAccount));
      setIsMain(Boolean(editingCard.isMain));
      setOwner('me');
    } else {
      setName('');
      setColor('#1E88E5');
      setIcon('CreditCard');
      setBrand('Mastercard');
      setTotalLimit(0);
      setOpeningInvoice(0);
      setAccountId('');
      setLastFourDigits('');
      setClosingDay(1);
      setDynamicClosing(false);
      setDaysBeforeDueClosing(undefined);
      setClosingOnBusinessDays(false);
      setDueDay(1);
      setDueOnBusinessDays(true);
      setIsLinkedAccount(false);
      setIsMain(workspace.cards.length === 0);
      setOwner('both');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, editingCard]);

  const canSave = name.trim().length > 0;

  const handleSave = () => {
    if (!canSave) return;
    const safeOwner: OwnerScope = 'me';
    const card: CreditCard = {
      id: editingCard ? editingCard.id : `card-${Date.now()}`,
      name: name.trim(),
      brand,
      totalLimit,
      closingDay: Math.min(31, Math.max(1, closingDay)),
      dueDay: Math.min(31, Math.max(1, dueDay)),
      defaultAccountId: accountId,
      owner: safeOwner,
      icon,
      color,
      dynamicClosing,
      daysBeforeDueClosing: dynamicClosing ? daysBeforeDueClosing : undefined,
      closingOnBusinessDays,
      dueOnBusinessDays,
      isLinkedAccount,
      lastFourDigits: lastFourDigits.trim().slice(-4) || undefined,
      isMain,
    };
    onSave(card, Boolean(editingCard), editingCard ? 0 : openingInvoice);
    onClose();
  };

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={editingCard ? 'Editar Cartão' : 'Novo Cartão'}
      maxWidth="md"
      headerRight={
        <button
          type="button"
          onClick={handleSave}
          disabled={!canSave}
          className="px-6 py-2 rounded-full text-sm font-bold btn-vivid-blue shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition hover:brightness-110"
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
        className="text-slate-800 dark:text-slate-100"
      >
        {/* Descrição + cor + bandeira */}
        <div className={`flex items-center gap-4 py-3.5 min-h-[56px] ${ROW_BORDER}`}>
          <AlignLeft size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Descrição"
            className="input-inline flex-1 min-w-0 bg-transparent text-base placeholder-slate-400 focus:outline-hidden"
          />
          <button
            type="button"
            onClick={() => setIsIssuerPickerOpen(true)}
            className="w-9 h-9 rounded-full shrink-0 cursor-pointer hover:scale-105 transition flex items-center justify-center overflow-hidden bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300"
            title={selectedIssuer ? `Emissor: ${selectedIssuer.name} (clique para alterar)` : 'Escolher logo do banco emissor'}
          >
            {selectedIssuer ? <DynamicIcon name={selectedIssuer.iconKey} size={20} /> : <Landmark size={16} />}
          </button>
          {!selectedIssuer && (
          <button
            type="button"
            onClick={() => setIsColorPickerOpen(true)}
            className="w-9 h-9 rounded-full shrink-0 cursor-pointer mf-icon hover:scale-105 transition flex items-center justify-center text-white"
            style={{ backgroundColor: color }}
            title="Selecionar cor do cartão"
          >
            <Palette size={15} />
          </button>
          )}
          <span className="w-9 h-9 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0">
            <CardBrandLogo brand={brand} size={22} />
          </span>
        </div>

        {/* Limite */}
        <Row icon={CircleDollarSign}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-base">Limite</span>
            <div className="w-40">
              <CurrencyInput
                value={totalLimit}
                onChange={setTotalLimit}
                bare
                accentTextClass="text-slate-500 dark:text-slate-300"
              />
            </div>
          </div>
        </Row>

        {/* Fatura atual (somente cartão novo) */}
        {!editingCard && (
          <Row icon={Banknote}>
            <div className="flex items-center justify-between gap-3">
              <span className="text-base">Fatura atual</span>
              <div className="w-40">
                <CurrencyInput
                  value={openingInvoice}
                  onChange={setOpeningInvoice}
                  bare
                  accentTextClass="text-slate-500 dark:text-slate-300"
                />
              </div>
            </div>
          </Row>
        )}

        {/* Bandeira */}
        <Row icon={CreditCardIcon}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-base">Bandeira</span>
            <div className="flex items-center gap-2">
              <CardBrandLogo brand={brand} size={24} />
              <div className="w-44">
                <AppSelect
                  plain
                  align="right"
                  value={brand}
                  onChange={(v) => setBrand(v as CreditCard['brand'])}
                  options={brandOptions}
                  minMenuWidth={200}
                />
              </div>
            </div>
          </div>
        </Row>

        {/* Últimos 4 dígitos */}
        <Row icon={CreditCardIcon}>
          <div className="flex items-center justify-between gap-3">
            <span className="text-base">Últimos 4 dígitos</span>
            <input
              type="text"
              maxLength={4}
              value={lastFourDigits}
              onChange={(e) => setLastFourDigits(e.target.value.replace(/\D/g, ''))}
              placeholder="Ex: 3456"
              className="input-inline w-24 text-right bg-transparent text-base placeholder-slate-400 focus:outline-hidden tabular-nums"
            />
          </div>
        </Row>

        {/* Conta */}
        <div className={`flex items-center gap-3 py-3 min-h-[56px] ${ROW_BORDER}`}>
          <span className="w-10 h-10 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0">
            <Landmark size={19} className="text-slate-600 dark:text-slate-300" />
          </span>
          <div className="flex-1 min-w-0">
            <AppSelect
              plain
              value={accountId}
              onChange={setAccountId}
              options={accountOptions}
              placeholder="Nenhuma (sem débito direto)"
              minMenuWidth={260}
            />
          </div>
          <span
            title="Conta padrão usada para debitar o pagamento da fatura"
            className="text-slate-500 dark:text-slate-400 cursor-help shrink-0"
          >
            <HelpCircle size={20} />
          </span>
        </div>

        {/* Conta vinculada direta */}
        {accountId && (
          <div className={`flex items-center gap-4 py-2.5 pl-9 ${ROW_BORDER}`}>
            <span className="flex-1 text-sm text-slate-600 dark:text-slate-300">
              Débito direto na conta vinculada
            </span>
            <AppSwitch checked={isLinkedAccount} onChange={setIsLinkedAccount} />
          </div>
        )}

        {/* Fecha dia */}
        <div className={ROW_BORDER}>
          <div className="flex items-center gap-4 pt-3.5 pb-2 min-h-[48px]">
            <CalendarClock size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="flex-1 text-base">Fecha dia</span>
            <DaySelect value={closingDay} onChange={setClosingDay} />
          </div>
          <div className="flex items-center gap-4 pt-1 pb-2 pl-9">
            <span className="flex-1 text-base">Fechamento dinâmico</span>
            <AppSwitch checked={dynamicClosing} onChange={setDynamicClosing} />
          </div>
          {dynamicClosing && (
            <div className="flex items-center justify-between gap-4 pt-1 pb-2 pl-9 pr-1 text-sm text-slate-600 dark:text-slate-300">
              <span>Dias antes do vencimento</span>
              <input
                type="number"
                min={1}
                max={25}
                value={daysBeforeDueClosing ?? 7}
                onChange={(e) => setDaysBeforeDueClosing(Math.max(1, Number(e.target.value)))}
                className="w-16 text-center rounded-lg bg-slate-100 dark:bg-white/10 py-1 text-sm font-semibold text-[#1877F2] focus:outline-hidden"
              />
            </div>
          )}
          <div className="flex items-center gap-4 pt-1 pb-3.5 pl-9">
            <span className="flex-1 text-base">Fechamento em dias úteis</span>
            <AppSwitch checked={closingOnBusinessDays} onChange={setClosingOnBusinessDays} />
          </div>
        </div>

        {/* Vence dia */}
        <div className={ROW_BORDER}>
          <div className="flex items-center gap-4 pt-3.5 pb-2 min-h-[48px]">
            <CalendarDays size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
            <span className="flex-1 text-base">Vence dia</span>
            <DaySelect value={dueDay} onChange={setDueDay} />
          </div>
          <div className="flex items-center gap-4 pt-1 pb-3.5 pl-9">
            <span className="flex-1 text-base">Vencimento em dias úteis</span>
            <AppSwitch checked={dueOnBusinessDays} onChange={setDueOnBusinessDays} />
          </div>
        </div>

        {/* Cartão principal */}
        <div className={`flex items-center gap-4 py-3.5 min-h-[56px] ${ROW_BORDER}`}>
          <CreditCardIcon size={20} className="text-slate-500 dark:text-slate-400 shrink-0" />
          <span className="flex-1 text-base">Cartão principal</span>
          <AppSwitch checked={isMain} onChange={setIsMain} />
        </div>

      </form>

      <AppModal
        isOpen={isIssuerPickerOpen}
        onClose={() => setIsIssuerPickerOpen(false)}
        title="Escolher emissor"
        subtitle="Selecione o banco para usar a logo oficial no cartão"
        maxWidth="md"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={issuerSearch}
              onChange={(e) => setIssuerSearch(e.target.value)}
              placeholder="Buscar banco..."
              className="mf-input w-full pl-10 pr-4 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
            {!issuerSearch.trim() && (
              <button
                type="button"
                onClick={() => handleSelectIssuer(null)}
                className={`btn-square p-3 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition text-center ${
                  !selectedIssuer
                    ? 'bg-[#1877F2]/15 text-[#1877F2] dark:text-[#60A5FA]'
                    : 'mf-card-interactive text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="w-11 h-11 rounded-full bg-slate-200/80 dark:bg-white/10 flex items-center justify-center shrink-0">
                  <CreditCardIcon size={20} />
                </span>
                <span className="text-xs font-semibold leading-tight">Padrão</span>
              </button>
            )}
            {filteredIssuers.map((bank) => {
              const active = icon === bank.iconKey;
              return (
                <button
                  key={bank.id}
                  type="button"
                  onClick={() => handleSelectIssuer(bank)}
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
                  <span className="text-xs font-semibold leading-tight truncate w-full">{bank.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      </AppModal>

      <ColorPickerDialog
        isOpen={isColorPickerOpen}
        onClose={() => setIsColorPickerOpen(false)}
        currentColor={color}
        onSelectColor={setColor}
        title="Selecionar cor do cartão"
      />
    </AppModal>
  );
}
