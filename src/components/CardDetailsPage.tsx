import { transactionMatchesSearch } from '../lib/search';
import React, { useMemo, useState } from 'react';
import { addMonths, format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  ArrowLeft,
  ArrowLeftRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Edit3,
  ExternalLink,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  TrendingUp,
} from 'lucide-react';
import { CreditCard, Transaction, WorkspaceData } from '../types/finance';
import { formatCurrency } from '../lib/financeUtils';
import { DynamicIcon } from '../lib/icons';
import { CardTile, CardStats } from './CardTile';
import { CardAnalysisModal } from './CardAnalysisModal';
import { groupByRecurrence, RecurrenceDonut } from './ui/RecurrenceDonut';
import { Collapse } from '../lib/motion';

interface CardDetailsPageProps {
  card: CreditCard;
  stats: CardStats & { invoiceTransactions: Transaction[] };
  workspace: WorkspaceData;
  selectedMonth: string;
  accountName?: string;
  canEdit: boolean;
  onBack: () => void;
  onChangeMonth: (month: string) => void;
  onAddExpense: () => void;
  onAddRefund: () => void;
  onEditCard: () => void;
  onPay: () => void;
  onEditTx: (tx: Transaction) => void;
  onViewInvoices?: () => void;
  onViewEvolution?: () => void;
  onAdjustInvoice?: () => void;
  onInstallmentInvoice?: () => void;
}


/** Página "Detalhes do cartão" (estrutura inicial; configurações detalhadas virão depois). */
export function CardDetailsPage({
  card,
  stats,
  workspace,
  selectedMonth,
  accountName,
  canEdit,
  onBack,
  onChangeMonth,
  onAddExpense,
  onAddRefund,
  onEditCard,
  onPay,
  onEditTx,
  onViewInvoices,
  onViewEvolution,
  onAdjustInvoice,
  onInstallmentInvoice,
}: CardDetailsPageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string | null>(null);
  const [showConciliateNotice, setShowConciliateNotice] = useState(false);
  const [isAnalysisOpen, setIsAnalysisOpen] = useState(false);

  const monthDate = parseISO(`${selectedMonth}-01`);
  const monthName = (() => {
    const label = format(monthDate, 'MMMM', { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  })();
  const monthShort = format(monthDate, "MMM'/'yyyy", { locale: ptBR });
  const invoiceTx = stats.invoiceTransactions;

  // Transações filtradas por busca ou categoria
  const displayedTxs = useMemo(() => {
    return invoiceTx.filter((t) => {
      if (selectedCategoryFilter && t.categoryId !== selectedCategoryFilter) return false;
      return transactionMatchesSearch(searchQuery, t, workspace);
    });
  }, [invoiceTx, selectedCategoryFilter, searchQuery, workspace]);

  // Ranking de categorias (despesas da fatura, descontando estornos)
  const ranking = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of invoiceTx) {
      map.set(t.categoryId, (map.get(t.categoryId) || 0) + (t.isRefund ? -t.amount : t.amount));
    }
    const total = Array.from(map.values()).reduce((a, b) => a + Math.max(0, b), 0);
    return Array.from(map.entries())
      .map(([id, amount]) => ({
        id,
        amount: Math.max(0, amount),
        pct: total > 0 ? Math.round((Math.max(0, amount) / total) * 100) : 0,
        cat: workspace.categories.find((c) => c.id === id),
      }))
      .filter((r) => r.amount > 0)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 6);
  }, [invoiceTx, workspace.categories]);

  // Despesas por recorrência (mesmo gráfico do Resumo)
  const recurrence = useMemo(
    () => groupByRecurrence(invoiceTx.filter((t) => !t.isRefund), (t) => t.amount),
    [invoiceTx]
  );

  const shortcuts = [
    {
      label: 'Extrato',
      icon: FileText,
      onClick: () => setIsSearching((v: boolean) => !v),
    },
    {
      label: 'Conciliar',
      icon: () => (
        <span
          onClick={(e) => {
            e.stopPropagation();
            setShowConciliateNotice((v: boolean) => !v);
          }}
          className="contents"
        >
          <ArrowLeftRight size={16} className="text-[#0E8C8C]" />
        </span>
      ),
      onClick: () => setShowConciliateNotice((v: boolean) => !v),
    },
    {
      label: 'Faturas',
      icon: Receipt,
      onClick: () => onViewInvoices?.(),
    },
    {
      label: 'Evolução',
      icon: TrendingUp,
      onClick: () => onViewEvolution?.(),
    },
    {
      label: 'Análise',
      icon: BarChart3,
      onClick: () => setIsAnalysisOpen(true),
    },
  ];

  const iconBtn =
    'w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition';

  return (
    <div className="space-y-4 pb-10 animate-screen-slide">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Coluna esquerda */}
        <div className="space-y-4 min-w-0">
          <CardTile
            card={card}
            stats={stats}
            selectedMonth={selectedMonth}
            accountName={accountName}
            showActions={false}
            onPay={canEdit ? onPay : undefined}
          />

          {/* Atalhos Rápidos */}
          <div className="grid grid-cols-5 gap-2">
            {shortcuts.map(({ label, icon: Icon, onClick }) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="btn-square mf-press rounded-2xl bg-slate-200/60 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 transition px-2 py-3 flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
              >
                <Icon size={16} className="text-[#0E8C8C]" />
                <span className="text-[11px] text-slate-700 dark:text-slate-200 truncate w-full font-medium text-center">
                  {label}
                </span>
              </button>
            ))}
          </div>

          {/* Card de Conciliação Rápida */}
          <Collapse open={showConciliateNotice}>
            <div className="rounded-2xl p-4 bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-900/40 text-xs text-teal-900 dark:text-teal-100 flex items-start justify-between gap-3">
              <div>
                <div className="font-bold text-sm">Conciliação da Fatura</div>
                <div className="mf-value mt-1">
                  Total de {invoiceTx.length} lançamentos contabilizados, somando{' '}
                  <strong>{formatCurrency(stats.monthInvoiceTotal)}</strong>. Se o total da sua
                  fatura no app bancário for diferente, use <strong>Reajustar fatura</strong> para
                  equilibrar IOF e encargos automaticamente.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowConciliateNotice(false)}
                className="text-xs text-teal-600 font-semibold cursor-pointer shrink-0"
              >
                Fechar
              </button>
            </div>
          </Collapse>

          {/* Ranking categorias */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-medium text-slate-800 dark:text-white">
                  Ranking categorias
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Fatura {monthShort.replace(/^./, (c) => c.toUpperCase())}
                  {selectedCategoryFilter && (
                    <span className="ml-1 text-[#1877F2] font-semibold">
                      · Filtrado
                    </span>
                  )}
                </div>
              </div>
              {selectedCategoryFilter && (
                <button
                  type="button"
                  onClick={() => setSelectedCategoryFilter(null)}
                  className="text-xs text-[#1877F2] hover:underline cursor-pointer"
                >
                  Limpar filtro
                </button>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              {ranking.length === 0 ? (
                <div className="flex items-center gap-3">
                  <div className="h-7 w-24 rounded-r-full rounded-l-md bg-slate-200 dark:bg-white/10" />
                  <div className="h-7 flex-1 rounded-md bg-slate-100 dark:bg-white/5" />
                </div>
              ) : (
                ranking.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() =>
                      setSelectedCategoryFilter((prev: string | null) => (prev === r.id ? null : r.id))
                    }
                    className={`w-full flex items-center gap-3 p-1 rounded-xl text-left cursor-pointer transition ${
                      selectedCategoryFilter === r.id
                        ? 'bg-slate-100 dark:bg-white/10 shadow-[0_4px_16px_rgba(24,119,242,0.45)]'
                        : 'hover:bg-slate-50 dark:hover:bg-white/5'
                    }`}
                  >
                    <span
                      className="mf-icon w-7 h-7 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: r.cat?.color || '#7C3AED' }}
                    >
                      <DynamicIcon name={r.cat?.icon || 'Tag'} size={13} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                        <span className="truncate">{r.cat?.name || 'Geral'}</span>
                        <span className="mf-value shrink-0 ml-2">
                          {formatCurrency(r.amount)} · {r.pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${r.pct}%`,
                            backgroundColor: r.cat?.color || '#7C3AED',
                          }}
                        />
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Despesas por recorrência */}
          <div className="rounded-[24px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] p-4">
            <div className="text-sm font-medium text-slate-800 dark:text-white">
              Despesas por recorrência
            </div>
            <div className="mt-3">
              <RecurrenceDonut data={recurrence} emptyText="Nenhuma despesa nesta fatura" />
            </div>
          </div>
        </div>

        {/* Coluna direita: Extrato */}
        <div className="relative min-h-[420px] lg:min-h-0 min-w-0 self-stretch">
        <div className="absolute inset-0 rounded-[24px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[var(--bg-surface)] flex flex-col min-h-0 min-w-0">
          <div className="flex items-center justify-between px-5 pt-4 pb-3 gap-2">
            <div className="flex items-center gap-2">
              <h3 className="mf-title text-sm font-medium text-slate-800 dark:text-white">Extrato</h3>
              <span className="text-xs text-slate-400">({displayedTxs.length})</span>
            </div>

            <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <button
                type="button"
                onClick={() => setIsSearching((v: boolean) => !v)}
                title="Buscar no extrato"
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <Search size={17} />
              </button>
            </div>
          </div>

          {/* Barra de Busca quando ativa */}
          <Collapse open={isSearching}>
            <div className="px-5 pb-2">
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por descrição ou valor..."
                className="w-full text-xs rounded-xl bg-slate-100 dark:bg-white/5 px-3 py-2 text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-hidden"
              />
            </div>
          </Collapse>

          {/* Filtro ativo aviso */}
          {selectedCategoryFilter && (
            <div className="px-5 pb-2 flex items-center justify-between text-xs text-[#1877F2]">
              <span>Filtrando por categoria</span>
              <button
                type="button"
                onClick={() => setSelectedCategoryFilter(null)}
                className="underline cursor-pointer"
              >
                Remover filtro
              </button>
            </div>
          )}

          {displayedTxs.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-2 py-10">
              <svg width="150" height="120" viewBox="0 0 150 120" aria-hidden="true">
                <circle cx="82" cy="58" r="42" className="fill-slate-200 dark:fill-white/10" />
                <ellipse cx="46" cy="64" rx="34" ry="14" className="fill-slate-100 dark:fill-white/15" />
                <ellipse cx="116" cy="82" rx="30" ry="12" className="fill-slate-100 dark:fill-white/15" />
              </svg>
              <div className="text-sm font-medium text-slate-800 dark:text-white">Nada aqui</div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {searchQuery || selectedCategoryFilter
                  ? 'Nenhum lançamento corresponde ao filtro'
                  : 'Nenhum registro encontrado nesta fatura'}
              </div>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-200 dark:divide-white/10 px-2 pb-2">
              {displayedTxs.map((tx) => {
                const cat = workspace.categories.find((c) => c.id === tx.categoryId);
                return (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditTx(tx)}
                    className="w-full px-3 py-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-white/5 rounded-xl cursor-pointer"
                  >
                    <span
                      className="mf-icon w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0"
                      style={{ backgroundColor: cat?.color || '#7C3AED' }}
                    >
                      <DynamicIcon name={cat?.icon || 'CreditCard'} size={16} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-slate-800 dark:text-white truncate">
                        {tx.description}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                        {format(parseISO(tx.registrationDate), 'dd/MM')} • {cat?.name || 'Geral'}
                        {tx.isRefund ? ' • Estorno' : ''}
                        {tx.refundedTransactionId ? ' (Vinculado)' : ''}
                      </div>
                    </div>
                    <div
                      className={`mf-value text-sm font-semibold whitespace-nowrap ${
                        tx.isRefund ? 'text-[#109868]' : 'text-[#D94332]'
                      }`}
                    >
                      {tx.isRefund ? '+' : '-'} {formatCurrency(tx.amount)}
                    </div>
                    <Edit3 size={14} className="text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
        </div>
      </div>
      <CardAnalysisModal
        isOpen={isAnalysisOpen}
        onClose={() => setIsAnalysisOpen(false)}
        card={card}
        selectedMonth={selectedMonth}
        workspace={workspace}
      />
    </div>
  );
}
