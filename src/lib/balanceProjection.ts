// Saldo do mês e projeção dos próximos meses: o mesmo cálculo do "Previsto" do Resumo,
// repetido mês a mês (faturas em aberto, pendências atrasadas e lançamentos futuros).
import { addMonths, format, parseISO } from 'date-fns';
import { GlobalViewFilter, Transaction, WorkspaceData } from '../types/finance';
import {
  doesTransactionMatchView,
  getAccountMonthMetrics,
  getEffectiveTransactionAmount,
  getOpenInvoices,
  sumUnattributedInvoices,
  summarizeAccountsMonth,
} from './financeUtils';

export type DateFilterMode = 'dueDate' | 'registrationDate';

/** Mês em que um lançamento conta como gasto/receita (cartão: mês da compra/parcela). */
export function spendingMonth(tx: Transaction, dateFilterMode: DateFilterMode): string {
  if (tx.paymentMethod === 'credit_card') {
    if (tx.recurrenceType === 'fixed') {
      return tx.invoiceMonth || tx.dueDate.slice(0, 7);
    }
    const purchaseMonth = (tx.purchaseDate || tx.registrationDate).slice(0, 7);
    // Cada parcela conta uma vez por mês, começando no mês da compra.
    if (tx.recurrenceType === 'installment' && tx.installmentNumber) {
      return format(addMonths(parseISO(`${purchaseMonth}-01`), tx.installmentNumber - 1), 'yyyy-MM');
    }
    return purchaseMonth;
  }
  return (dateFilterMode === 'dueDate' ? tx.dueDate : tx.registrationDate).slice(0, 7);
}

/** Saldos consolidados do mês (inicial, atual, previsto) e as faturas em aberto até ele. */
export function computeMonthBalance(
  workspace: WorkspaceData,
  month: string,
  viewFilter: GlobalViewFilter,
  includeOverdraftInTotals: boolean
) {
  const visibleAccounts = workspace.accounts.filter(
    (acc) => !acc.archivedAt && (viewFilter === 'all' || acc.owner === viewFilter || acc.owner === 'both')
  );
  const openInvoices = getOpenInvoices(
    workspace.cards.filter((card) => viewFilter === 'all' || card.owner === viewFilter || card.owner === 'both'),
    workspace.transactions,
    workspace.invoicePayments,
    month,
    workspace.creditCardMonths || []
  );
  // Cada fatura reduz o previsto da conta de débito do cartão ('' = sem conta).
  const invoicesDueByAccount = new Map<string, number>();
  for (const inv of openInvoices) {
    const key = inv.card.defaultAccountId || '';
    invoicesDueByAccount.set(key, (invoicesDueByAccount.get(key) || 0) + inv.amount);
  }
  const summary = summarizeAccountsMonth(
    visibleAccounts.map((acc) => ({
      acc,
      metrics: getAccountMonthMetrics(acc, workspace, month, invoicesDueByAccount.get(acc.id) || 0),
    })),
    // Cartões sem conta de débito (ou com conta arquivada) só entram no total consolidado.
    sumUnattributedInvoices(invoicesDueByAccount, new Set(workspace.accounts.filter((a) => !a.archivedAt).map((a) => a.id))),
    includeOverdraftInTotals
  );
  return { visibleAccounts, openInvoices, summary };
}

export interface ProjectionRow {
  month: string;
  income: number;
  expense: number;
  /** Saldo previsto ao fim do mês. */
  projectedBalance: number;
}

/** Receitas, despesas e saldo previsto de `count` meses a partir de `startMonth`. */
export function computeBalanceProjection(
  workspace: WorkspaceData,
  startMonth: string,
  count: number,
  viewFilter: GlobalViewFilter,
  dateFilterMode: DateFilterMode,
  includeOverdraftInTotals: boolean
): ProjectionRow[] {
  const months = Array.from({ length: count }, (_, i) =>
    format(addMonths(parseISO(`${startMonth}-01`), i), 'yyyy-MM')
  );
  const totals = new Map(months.map((m) => [m, { income: 0, expense: 0 }]));
  for (const tx of workspace.transactions) {
    if (tx.isIgnored || tx.type === 'transfer' || !doesTransactionMatchView(tx, viewFilter)) continue;
    const bucket = totals.get(spendingMonth(tx, dateFilterMode));
    if (!bucket) continue;
    const val = getEffectiveTransactionAmount(tx, viewFilter);
    if (tx.type === 'income') bucket.income += val;
    else bucket.expense += val;
  }
  return months.map((month) => ({
    month,
    ...totals.get(month)!,
    projectedBalance: computeMonthBalance(workspace, month, viewFilter, includeOverdraftInTotals).summary.projected
      .projectedBalance,
  }));
}

/** Saldo inicial do mês para o Extrato: todas as contas ativas do filtro, ou só as somadas aos totais. */
export function statementInitialBalance(
  workspace: WorkspaceData,
  month: string,
  viewFilter: GlobalViewFilter,
  onlyTotalAccounts: boolean
): number {
  const accounts = workspace.accounts.filter(
    (acc) =>
      !acc.archivedAt &&
      (viewFilter === 'all' || acc.owner === viewFilter || acc.owner === 'both') &&
      (!onlyTotalAccounts || acc.includeInTotal)
  );
  const total = accounts.reduce(
    (sum, acc) => sum + getAccountMonthMetrics(acc, workspace, month, 0).bal.monthInitialBalance,
    0
  );
  return Number(total.toFixed(2));
}
