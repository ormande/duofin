// Gasto de um orçamento no mês (mesma regra da tela de Orçamentos).
import { Budget, Transaction } from '../types/finance';
import { getEffectiveTransactionAmount } from './financeUtils';

export function budgetLinkedTransactions(bgt: Budget, transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((tx) => {
    if (tx.type !== 'expense' || tx.isIgnored) return false;
    // Padrão Minhas Finanças: compras no cartão abatem do teto da categoria no mês da compra,
    // enquanto orçamentos de cartão acompanham a fatura.
    const purchaseMonth = (tx.purchaseDate || tx.registrationDate).slice(0, 7);
    const invoiceMonthRef = tx.invoiceMonth || tx.dueDate.slice(0, 7);
    const refMonth = bgt.scopeType === 'card' ? invoiceMonthRef : purchaseMonth;
    if (refMonth !== month) return false;
    if (bgt.scopeType === 'category') return tx.categoryId === bgt.targetId || tx.subcategoryId === bgt.targetId;
    if (bgt.scopeType === 'tag') return tx.tags.includes(bgt.targetId);
    if (bgt.scopeType === 'card') return tx.cardId === bgt.targetId;
    return false;
  });
}

export function budgetSpent(bgt: Budget, transactions: Transaction[], month: string): number {
  return budgetLinkedTransactions(bgt, transactions, month).reduce(
    (acc, tx) => acc + getEffectiveTransactionAmount(tx, bgt.ownerFilter),
    0
  );
}

/**
 * Quanto os orçamentos ainda reservam no mês (para deduzir do saldo previsto).
 * 'available': só orçamentos com saldo positivo; 'total': soma limite − gasto de todos (estourados reduzem).
 */
export function budgetsReserve(
  budgets: Budget[],
  transactions: Transaction[],
  month: string,
  mode: 'available' | 'total'
): number {
  let total = 0;
  for (const bgt of budgets) {
    const remaining = bgt.monthlyLimit - budgetSpent(bgt, transactions, month);
    total += mode === 'available' ? Math.max(0, remaining) : remaining;
  }
  return Number(Math.max(0, total).toFixed(2));
}
