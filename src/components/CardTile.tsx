import { Pop } from '../lib/motion';
import React, { useState } from 'react';
import { format, isAfter, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  Plus,
  FileText,
  MoreVertical,
  Edit3,
  Trash2,
  Lock,
  LockOpen,
  CheckCircle2,
  Eye,
  SlidersHorizontal,
  Layers,
  Receipt,
  Archive,
  CreditCard as CreditCardIcon,
} from 'lucide-react';
import { CreditCard } from '../types/finance';
import { getCardEffectiveCycleDates, formatCurrency } from '../lib/financeUtils';
import { CardBrandLogo } from './ui/CardBrandLogo';
import { getBankLogoByIcon } from '../lib/bankLogos';
import { UsageBar } from './ui/UsageBar';

export interface CardStats {
  totalLimit: number;
  usedLimit: number;
  availableLimit: number;
  usagePercent: number;
  monthInvoiceTotal: number;
  monthInvoicePaid: number;
  monthInvoiceRemaining: number;
}

interface CardTileProps {
  card: CreditCard;
  stats: CardStats;
  selectedMonth: string; // YYYY-MM
  accountName?: string;
  /** Cartão individual do parceiro (não editável). */
  lockedByName?: string;
  /** Exibe + / extrato / menu no topo. */
  showActions?: boolean;
  onOpen?: () => void;
  onAddExpense?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onPay?: () => void;
  onAdjustInvoice?: () => void;
  onInstallmentInvoice?: () => void;
  onViewInvoiceHistory?: () => void;
  onArchive?: () => void;
}

/** "01/OUT." */
function formatDayMonth(dateStr: string): string {
  const d = parseISO(dateStr);
  const mon = format(d, 'MMM', { locale: ptBR }).replace('.', '').toUpperCase();
  return `${format(d, 'dd')}/${mon}.`;
}

/**
 * Card de cartão de crédito no padrão da referência (Minhas Finanças):
 * logo + nome/bandeira, limites, barra de uso, conta/fechamento/vencimento,
 * valor da fatura, status e ação de registrar pagamento.
 */
export function CardTile({
  card,
  stats,
  selectedMonth,
  accountName,
  lockedByName,
  showActions = true,
  onOpen,
  onAddExpense,
  onEdit,
  onDelete,
  onPay,
  onAdjustInvoice,
  onInstallmentInvoice,
  onViewInvoiceHistory,
  onArchive,
}: CardTileProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const { closingDateStr, dueDateStr } = getCardEffectiveCycleDates(card, selectedMonth);

  const isClosed = isAfter(new Date(), parseISO(closingDateStr));
  const isPaid = stats.monthInvoiceTotal > 0 && stats.monthInvoiceRemaining <= 0;
  const canPay = stats.monthInvoiceRemaining > 0;

  const statusLabel = isPaid ? 'Paga' : isClosed ? 'Fechada' : 'Aberta';
  const statusClass = isPaid
    ? 'bg-[#109868]'
    : isClosed
    ? 'bg-[#D94332]'
    : 'bg-[#1877F2]';
  const StatusIcon = isPaid ? CheckCircle2 : isClosed ? Lock : LockOpen;

  const stop = (fn?: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn?.();
  };

  return (
    <div
      onClick={onOpen}
      className={`relative rounded-[28px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] p-5 shadow-sm text-slate-800 dark:text-slate-100 ${
        onOpen ? 'cursor-pointer hover:shadow-md transition-shadow' : ''
      }`}
    >
      {/* Cabeçalho */}
      <div className="flex items-start gap-3">
        {(() => {
          const bank = getBankLogoByIcon(card.icon);
          if (bank) {
            return (
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 overflow-hidden"
                style={{ backgroundColor: bank.badgeBg }}
              >
                <img
                  src={bank.logo}
                  alt={bank.name}
                  draggable={false}
                  className={bank.fullBleed ? 'w-full h-full object-cover' : 'w-full h-full object-contain p-2.5'}
                />
              </div>
            );
          }
          return (
            <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0">
              <CardBrandLogo brand={card.brand} size={34} />
            </div>
          );
        })()}

        <div className="min-w-0 flex-1 pt-0.5">
          <div className="text-base font-medium leading-tight truncate">{card.name}</div>
          <div className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <CardBrandLogo brand={card.brand} size={16} />
            <span>{card.brand === 'Mastercard' ? 'MasterCard' : card.brand}</span>
            {card.lastFourDigits && (
              <span className="tabular-nums text-xs text-slate-400 dark:text-slate-500">
                •••• {card.lastFourDigits}
              </span>
            )}
          </div>
        </div>

        {showActions && (
          <div className="flex items-center gap-0.5 shrink-0 text-slate-600 dark:text-slate-300">
            {lockedByName ? (
              <span className="px-2 py-1 rounded-full bg-slate-100 dark:bg-white/10 text-[10px] font-semibold flex items-center gap-1">
                <Lock size={11} className="text-[#EC4899]" />
                {lockedByName}
              </span>
            ) : (
              <>
                <button
                  type="button"
                  onClick={stop(onAddExpense)}
                  title="Nova despesa no cartão"
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <Plus size={18} />
                </button>
                <button
                  type="button"
                  onClick={stop(onOpen)}
                  title="Ver extrato"
                  className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <FileText size={17} />
                </button>
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setMenuOpen((v) => !v);
                    }}
                    title="Mais opções"
                    className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <MoreVertical size={18} />
                  </button>
                  {menuOpen && (
                    <div
                        className="fixed inset-0 z-40"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMenuOpen(false);
                        }}
                      />
                  )}
                  <Pop open={menuOpen} origin="top right" className="absolute right-0 top-9 z-50 w-48 rounded-2xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 text-xs divide-y divide-slate-100 dark:divide-white/5">
                        <div className="space-y-0.5 pb-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onOpen?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <Eye size={14} className="text-slate-500" /> Ver detalhes
                          </button>
                          {canPay && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMenuOpen(false);
                                onPay?.();
                              }}
                              className="w-full px-3 py-2 rounded-xl hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-[#109868] flex items-center gap-2.5 cursor-pointer font-medium"
                            >
                              <CheckCircle2 size={14} /> Pagar fatura
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onAdjustInvoice?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <SlidersHorizontal size={14} className="text-[#1877F2]" /> Reajustar fatura
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onInstallmentInvoice?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <Layers size={14} className="text-[#7C3AED]" /> Parcelar fatura
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onViewInvoiceHistory?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <Receipt size={14} className="text-[#0E8C8C]" /> Histórico de faturas
                          </button>
                        </div>

                        <div className="space-y-0.5 pt-1">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onEdit?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <Edit3 size={14} className="text-slate-500" /> Editar cartão
                          </button>
                          {onArchive && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setMenuOpen(false);
                                onArchive?.();
                              }}
                              className="w-full px-3 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer font-medium text-slate-600 dark:text-slate-400"
                            >
                              <Archive size={14} /> {card.archivedAt ? 'Desarquivar cartão' : 'Arquivar cartão'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuOpen(false);
                              onDelete?.();
                            }}
                            className="w-full px-3 py-2 rounded-xl hover:bg-[#D94332]/10 text-[#D94332] flex items-center gap-2.5 cursor-pointer font-medium"
                          >
                            <Trash2 size={14} /> Excluir cartão
                          </button>
                        </div>
                      </Pop>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Limites */}
      <div className="mt-5 grid grid-cols-3 gap-2 text-sm">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Limite</div>
          <div className="mf-value font-medium whitespace-nowrap">{formatCurrency(stats.totalLimit)}</div>
        </div>
        <div className="text-center min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Comprometido</div>
          <div className="mf-value font-medium whitespace-nowrap">{formatCurrency(stats.usedLimit)}</div>
        </div>
        <div className="text-right min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Limite disp.</div>
          <div className="mf-value font-medium whitespace-nowrap">{formatCurrency(stats.availableLimit)}</div>
        </div>
      </div>

      {/* Barra de uso (sempre na cor do cartão) */}
      <UsageBar variant="card" percent={stats.usagePercent} color={card.color} />

      {/* Conta / Fechamento / Vencimento */}
      <div className="mt-4 pt-4 border-t border-dashed border-slate-200 dark:border-white/15 grid grid-cols-3 gap-2 text-sm">
        <div className="min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Conta</div>
          <div className="font-medium truncate">{accountName || 'A definir'}</div>
        </div>
        <div className="text-center min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Fechamento</div>
          <div className="font-medium whitespace-nowrap">{formatDayMonth(closingDateStr)}</div>
        </div>
        <div className="text-right min-w-0">
          <div className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Vencimento</div>
          <div className="font-medium whitespace-nowrap">{formatDayMonth(dueDateStr)}</div>
        </div>
      </div>

      {/* Fatura */}
      <div className="mt-4 pt-4 border-t border-dashed border-slate-200 dark:border-white/15 flex items-baseline justify-between">
        <span className="text-base text-slate-600 dark:text-slate-300">Fatura</span>
        <span className="mf-value text-xl font-semibold tracking-tight whitespace-nowrap">
          {formatCurrency(stats.monthInvoiceTotal)}
        </span>
      </div>

      {/* Status + Registrar pagamento */}
      <div className="mt-4 flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold text-white ${statusClass}`}
        >
          <StatusIcon size={12} />
          {statusLabel}
        </span>

        <button
          type="button"
          disabled={!canPay || Boolean(lockedByName)}
          onClick={stop(onPay)}
          className={`inline-flex items-center gap-1.5 text-sm font-medium transition ${
            canPay && !lockedByName
              ? 'text-[#1877F2] hover:underline cursor-pointer'
              : 'text-slate-300 dark:text-slate-600 cursor-not-allowed'
          }`}
        >
          <CheckCircle2 size={16} />
          Registrar pagamento
        </button>
      </div>
    </div>
  );
}
