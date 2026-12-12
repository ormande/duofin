import {
  format,
  parseISO,
  addMonths,
  subMonths,
  addDays,
  subDays,
  getDaysInMonth,
  isAfter,
  isBefore,
} from 'date-fns';
import { ptBR } from 'date-fns/locale';
import {
  AccountMonthBalance,
  BankAccount,
  Category,
  CreditCard,
  CreditCardMonth,
  FinancialGoal,
  GlobalViewFilter,
  InvoicePayment,
  InvoiceStatus,
  PersonRole,
  Transaction,
  WorkspaceData,
} from '../types/finance';

/**
 * Feriados bancários nacionais no Brasil (Fixos e Móveis calculados pelo algoritmo de Páscoa)
 */
export function getBrazilianHolidays(year: number): Set<string> {
  const holidays = new Set<string>();
  holidays.add(`${year}-01-01`); // Confraternização Universal
  holidays.add(`${year}-04-21`); // Tiradentes
  holidays.add(`${year}-05-01`); // Dia do Trabalho
  holidays.add(`${year}-09-07`); // Independência
  holidays.add(`${year}-10-12`); // Nossa Senhora Aparecida
  holidays.add(`${year}-11-02`); // Finados
  holidays.add(`${year}-11-15`); // Proclamação da República
  holidays.add(`${year}-11-20`); // Dia da Consciência Negra
  holidays.add(`${year}-12-25`); // Natal

  // Páscoa (Meeus/Jones/Butcher)
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;

  const easterDate = new Date(year, month - 1, day);
  // Carnaval (47 dias antes)
  const carnaval = subDays(easterDate, 47);
  holidays.add(format(carnaval, 'yyyy-MM-dd'));
  // Sexta-feira da Paixão (2 dias antes)
  const sextaFeiraSanta = subDays(easterDate, 2);
  holidays.add(format(sextaFeiraSanta, 'yyyy-MM-dd'));
  // Corpus Christi (60 dias após)
  const corpusChristi = addDays(easterDate, 60);
  holidays.add(format(corpusChristi, 'yyyy-MM-dd'));

  return holidays;
}

export function isBusinessDayBR(date: Date): boolean {
  const dow = date.getDay();
  if (dow === 0 || dow === 6) return false;
  const holidays = getBrazilianHolidays(date.getFullYear());
  return !holidays.has(format(date, 'yyyy-MM-dd'));
}

export function adjustToBusinessDay(
  date: Date,
  direction: 'previous' | 'next' = 'next'
): Date {
  let curr = new Date(date);
  while (!isBusinessDayBR(curr)) {
    curr = direction === 'next' ? addDays(curr, 1) : subDays(curr, 1);
  }
  return curr;
}

/**
 * Calcula as datas efetivas de fechamento e vencimento de um cartão em um mês de fatura (YYYY-MM),
 * respeitando:
 * 1. Overrides específicos de CreditCardMonth (customClosingDay, customDueDay).
 * 2. Fechamento dinâmico (daysBeforeDueClosing, ex: 7 dias antes do vencimento).
 * 3. Fechamento em dias úteis (closingOnBusinessDays).
 * 4. Vencimento em dias úteis (dueOnBusinessDays).
 */
export function getCardEffectiveCycleDates(
  card: CreditCard,
  invoiceMonth: string,
  cardMonths: CreditCardMonth[] = []
): { closingDateStr: string; dueDateStr: string; closingDay: number; dueDay: number } {
  const monthEntry = cardMonths.find((m) => m.cardId === card.id && m.month === invoiceMonth);
  const monthDate = parseISO(`${invoiceMonth}-01`);
  const daysInMonth = getDaysInMonth(monthDate);

  const baseDueDay = monthEntry?.customDueDay ?? card.dueDay ?? 10;
  const safeDueDay = Math.min(Math.max(1, baseDueDay), daysInMonth);
  let dueD = new Date(monthDate.getFullYear(), monthDate.getMonth(), safeDueDay);

  if (card.dueOnBusinessDays !== false) {
    dueD = adjustToBusinessDay(dueD, 'next');
  }
  const dueDateStr = format(dueD, 'yyyy-MM-dd');

  let baseClosingDay: number;
  if (monthEntry?.customClosingDay) {
    baseClosingDay = monthEntry.customClosingDay;
  } else if (card.daysBeforeDueClosing && card.daysBeforeDueClosing > 0) {
    // Fechamento dinâmico: N dias antes do vencimento
    const dynamicClosingDate = subDays(dueD, card.daysBeforeDueClosing);
    baseClosingDay = dynamicClosingDate.getDate();
  } else {
    baseClosingDay = card.closingDay ?? 1;
  }

  const safeClosingDay = Math.min(Math.max(1, baseClosingDay), daysInMonth);
  let closingD = new Date(monthDate.getFullYear(), monthDate.getMonth(), safeClosingDay);

  if (card.closingOnBusinessDays) {
    closingD = adjustToBusinessDay(closingD, 'previous');
  }
  const closingDateStr = format(closingD, 'yyyy-MM-dd');

  return {
    closingDateStr,
    dueDateStr,
    closingDay: closingD.getDate(),
    dueDay: dueD.getDate(),
  };
}

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function formatDateBR(dateStr?: string): string {
  if (!dateStr) return '-';
  try {
    return format(parseISO(dateStr), 'dd/MM/yyyy');
  } catch {
    return dateStr;
  }
}

export function formatMonthLabel(monthStr: string): string {
  try {
    const d = parseISO(`${monthStr}-01`);
    const label = format(d, 'MMMM yyyy', { locale: ptBR });
    return label.charAt(0).toUpperCase() + label.slice(1);
  } catch {
    return monthStr;
  }
}

const SHORT_MONTHS_PT: Record<number, string> = {
  0: 'Jan',
  1: 'Fev',
  2: 'Mar',
  3: 'Abr',
  4: 'Maio', // Maio tem 4 letras, mantido completo
  5: 'Jun',
  6: 'Jul',
  7: 'Ago',
  8: 'Set',
  9: 'Out',
  10: 'Nov',
  11: 'Dez',
};

export function formatMonthNameOnly(monthStr: string, referenceDate: Date = new Date()): string {
  try {
    const d = parseISO(`${monthStr}-01`);
    const currentYear = referenceDate.getFullYear();
    const targetYear = d.getFullYear();

    // Se for do mesmo ano atual, exibe o nome do mês por extenso (ex: Outubro, Maio, Dezembro)
    if (targetYear === currentYear) {
      const label = format(d, 'MMMM', { locale: ptBR });
      return label.charAt(0).toUpperCase() + label.slice(1);
    }

    // Se for de outro ano, formatação com 3 letras e ano de 2 dígitos (ex: Jan/27, Maio/28)
    const monthIndex = d.getMonth();
    const shortMonth = SHORT_MONTHS_PT[monthIndex] || format(d, 'MMM', { locale: ptBR });
    const year2Digits = String(targetYear).slice(-2);
    return `${shortMonth}/${year2Digits}`;
  } catch {
    return monthStr;
  }
}

/**
 * Calcula automaticamente o mês da fatura (YYYY-MM) e a data de vencimento (YYYY-MM-DD)
 * com base na data da compra (registrationDate/purchaseDate) e nas regras do cartão
 * (fechamento, melhor dia de compra, fechamento em dias úteis e fechamento dinâmico).
 */
export function computeCardInvoiceAndDueDate(
  registrationDate: string,
  closingDayOrCard: number | CreditCard,
  dueDayParam?: number,
  installmentOffset = 0,
  cardMonths: CreditCardMonth[] = []
): { invoiceMonth: string; dueDate: string; closingDate: string } {
  const reg = parseISO(registrationDate);

  let closingDay: number;
  let dueDay: number;
  let cardRef: CreditCard | undefined;

  if (typeof closingDayOrCard === 'object') {
    cardRef = closingDayOrCard;
    closingDay = cardRef.closingDay;
    dueDay = cardRef.dueDay;
  } else {
    closingDay = closingDayOrCard;
    dueDay = dueDayParam ?? 10;
  }

  let baseMonthDate = new Date(reg.getFullYear(), reg.getMonth(), 1);

  // Se tivermos cardRef, usamos a data real de fechamento considerando dias úteis ou dinâmicos
  if (cardRef) {
    const curMonthStr = format(baseMonthDate, 'yyyy-MM');
    const cycle = getCardEffectiveCycleDates(cardRef, curMonthStr, cardMonths);
    const closingDate = parseISO(cycle.closingDateStr);
    // Padrão Minhas Finanças (entity/f.Y(): hoje == fechamento || hoje > fechamento): a fatura
    // fecha NO PRÓPRIO dia do fechamento, então compra nesse dia já vai para a fatura seguinte.
    if (!isBefore(reg, closingDate)) {
      baseMonthDate = addMonths(baseMonthDate, 1);
    }
  } else {
    // Compras feitas após o dia de fechamento caem na fatura subsequente
    const purchaseDay = reg.getDate();
    if (purchaseDay >= closingDay) {
      baseMonthDate = addMonths(baseMonthDate, 1);
    }
  }

  // Se o vencimento é anterior ao fechamento, o pagamento vence no mês seguinte ao fechamento
  if (dueDay < closingDay) {
    baseMonthDate = addMonths(baseMonthDate, 1);
  }

  const targetMonthDate = addMonths(baseMonthDate, installmentOffset);
  const invoiceMonth = format(targetMonthDate, 'yyyy-MM');

  if (cardRef) {
    const cycle = getCardEffectiveCycleDates(cardRef, invoiceMonth, cardMonths);
    return {
      invoiceMonth,
      dueDate: cycle.dueDateStr,
      closingDate: cycle.closingDateStr,
    };
  }

  const maxDayInMonth = getDaysInMonth(targetMonthDate);
  const safeDueDay = Math.min(Math.max(1, dueDay), maxDayInMonth);
  const dueDate = `${invoiceMonth}-${String(safeDueDay).padStart(2, '0')}`;
  const safeClosingDay = Math.min(Math.max(1, closingDay), maxDayInMonth);
  const closingDate = `${invoiceMonth}-${String(safeClosingDay).padStart(2, '0')}`;

  return { invoiceMonth, dueDate, closingDate };
}

/**
 * Calcula a fatura e a data de vencimento da fatura diretamente a partir da Fatura Inicial escolhida
 * (Ex: Fatura Inicial = '2026-11', offset 0 => '2026-11'; offset 1 => '2026-12'; offset 2 => '2027-01').
 * Garante que compras parceladas nunca pulem meses e respeita regras bancárias de vencimento em dias úteis.
 */
export function computeInvoiceDueDateFromMonth(
  baseInvoiceMonth: string,
  dueDayOrCard: number | CreditCard,
  installmentOffset = 0,
  cardMonths: CreditCardMonth[] = []
): { invoiceMonth: string; dueDate: string } {
  const baseDate = parseISO(`${baseInvoiceMonth}-01`);
  const targetMonthDate = addMonths(baseDate, installmentOffset);
  const invoiceMonth = format(targetMonthDate, 'yyyy-MM');

  if (typeof dueDayOrCard === 'object') {
    const cycle = getCardEffectiveCycleDates(dueDayOrCard, invoiceMonth, cardMonths);
    return { invoiceMonth, dueDate: cycle.dueDateStr };
  }

  const maxDayInMonth = getDaysInMonth(targetMonthDate);
  const safeDueDay = Math.min(Math.max(1, dueDayOrCard || 10), maxDayInMonth);
  const dueDate = `${invoiceMonth}-${String(safeDueDay).padStart(2, '0')}`;

  return { invoiceMonth, dueDate };
}

/**
 * Filtra o valor de uma transação de acordo com o filtro global ('all' | 'me' | 'partner')
 */
export function getEffectiveTransactionAmount(
  tx: Transaction,
  viewFilter: GlobalViewFilter
): number {
  const sign = tx.isRefund ? -1 : 1;
  if (tx.type === 'transfer') return tx.amount;

  if (viewFilter === 'all') {
    return tx.amount * sign;
  }

  if (viewFilter === 'me') {
    if (tx.responsibility === 'me') return tx.amount * sign;
    if (tx.responsibility === 'partner') return 0;
    return (tx.myShareAmount ?? tx.amount / 2) * sign;
  }

  if (viewFilter === 'partner') {
    if (tx.responsibility === 'partner') return tx.amount * sign;
    if (tx.responsibility === 'me') return 0;
    return (tx.partnerShareAmount ?? tx.amount / 2) * sign;
  }

  return tx.amount * sign;
}

export function doesTransactionMatchView(
  tx: Transaction,
  viewFilter: GlobalViewFilter
): boolean {
  if (viewFilter === 'all') return true;
  if (tx.type === 'transfer') return true;
  if (tx.responsibility === 'split') return true;
  return tx.responsibility === viewFilter;
}

export function isAccountArchived(account: BankAccount): boolean {
  return Boolean(account.archivedAt);
}

export function sortAccountsByOrder(accounts: BankAccount[]): BankAccount[] {
  return [...accounts].sort((a, b) => {
    const orderDiff = (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
}

/** Contas ativas (não arquivadas), ordenadas. */
export function getActiveAccounts(accounts: BankAccount[]): BankAccount[] {
  return sortAccountsByOrder(accounts.filter((a) => !isAccountArchived(a)));
}

/**
 * Delta de uma transação em conta para uma conta específica.
 * Transferências sempre debitam origem e creditam destino (saldo individual).
 * A assimetria nos totais consolidados surge ao somar só contas com includeInTotal.
 */
function accountTxDelta(accountId: string, tx: Transaction): number {
  if (tx.paymentMethod !== 'account') return 0;

  if (tx.type === 'income' && tx.accountId === accountId) return tx.amount;
  if (tx.type === 'expense' && tx.accountId === accountId) return -tx.amount;

  if (tx.type === 'transfer') {
    let delta = 0;
    if (tx.accountId === accountId) delta -= tx.amount;
    if (tx.destinationAccountId === accountId) delta += tx.amount;
    return delta;
  }

  return 0;
}

/** Abertura + lançamentos efetivados estritamente anteriores ao mês (encadeando overrides anteriores se houver). */
export function computeAutoMonthInitialBalance(
  account: BankAccount,
  month: string,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  monthBalances: AccountMonthBalance[] = [],
  goals: FinancialGoal[] = []
): number {
  // Encontra o override mais recente anterior ao mês de referência
  const prevCustomEntries = monthBalances
    .filter((b) => b.accountId === account.id && b.month < month)
    .sort((a, b) => b.month.localeCompare(a.month));

  const baseEntry = prevCustomEntries[0];
  const startMonth = baseEntry ? baseEntry.month : '';
  let balance = baseEntry ? baseEntry.initialBalance : account.initialBalance;

  for (const tx of transactions) {
    if (tx.paymentMethod !== 'account') continue;
    const txMonth = tx.dueDate.slice(0, 7);
    if (txMonth >= month) continue;
    if (startMonth && txMonth < startMonth) continue;
    if (tx.status !== 'paid') continue;
    balance += accountTxDelta(account.id, tx);
  }

  for (const payment of invoicePayments) {
    if (payment.accountId !== account.id) continue;
    const pMonth = payment.paidDate.slice(0, 7);
    if (pMonth >= month) continue;
    if (startMonth && pMonth < startMonth) continue;
    balance -= payment.amount;
  }

  for (const goal of goals) for (const contribution of goal.contributions || []) {
    if (contribution.accountId !== account.id) continue;
    const contributionMonth = contribution.date.slice(0, 7);
    if (contributionMonth >= month || (startMonth && contributionMonth < startMonth)) continue;
    balance -= contribution.amount;
  }

  return Number(balance.toFixed(2));
}

/**
 * Resolve o saldo inicial do mês: override custom do ledger ou cálculo automático.
 */
export function getAccountMonthInitialBalance(
  account: BankAccount,
  monthBalances: AccountMonthBalance[],
  month: string,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  goals: FinancialGoal[] = []
): { initialBalance: number; isCustom: boolean } {
  const entry = monthBalances.find(
    (b) => b.accountId === account.id && b.month === month
  );
  if (entry) {
    return { initialBalance: entry.initialBalance, isCustom: entry.isCustom };
  }

  return {
    initialBalance: computeAutoMonthInitialBalance(
      account,
      month,
      transactions,
      invoicePayments,
      monthBalances,
      goals
    ),
    isCustom: false,
  };
}

export interface AccountBalanceResult {
  currentBalance: number;
  projectedBalance: number;
  monthInitialBalance: number;
  isCustomInitial: boolean;
  overdraftLimit: number;
  availableBalance: number;
  isUsingOverdraft: boolean;
  overdraftUsed: number;
}

/**
 * Calcula o saldo atual e o saldo previsto de uma conta no mês (padrão MF):
 * SI do mês + movimentos do mês. Cartão só afeta via pagamento de fatura.
 *
 * Totais consolidados: some apenas contas com includeInTotal — transferências
 * entre conta somada e ignorada impactam o patrimônio de forma assimétrica.
 */
export function calculateAccountBalance(
  account: BankAccount,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  upToMonth?: string,
  monthBalances: AccountMonthBalance[] = [],
  goals: FinancialGoal[] = [],
  /** Faturas em aberto debitadas nesta conta no mês (só reduzem o previsto). */
  openInvoicesDue = 0
): AccountBalanceResult {
  const overdraft = Math.max(0, account.overdraftLimit || 0);

  if (!upToMonth) {
    // Legado: abertura + toda a história
    let current = account.initialBalance;
    let projected = account.initialBalance;

    for (const tx of transactions) {
      if (tx.paymentMethod !== 'account') continue;
      const delta = accountTxDelta(account.id, tx);
      if (!delta) continue;
      projected += delta;
      if (tx.status === 'paid') current += delta;
    }

    for (const payment of invoicePayments) {
      if (payment.accountId !== account.id) continue;
      current -= payment.amount;
      projected -= payment.amount;
    }
    for (const goal of goals) for (const contribution of goal.contributions || []) {
      if (contribution.accountId !== account.id) continue;
      current -= contribution.amount;
      projected -= contribution.amount;
    }

    const cur = Number(current.toFixed(2));
    const isUsingOverdraft = overdraft > 0 && cur < 0;

    return {
      currentBalance: cur,
      projectedBalance: Number(projected.toFixed(2)),
      monthInitialBalance: account.initialBalance,
      isCustomInitial: false,
      overdraftLimit: overdraft,
      availableBalance: Number((cur + overdraft).toFixed(2)),
      isUsingOverdraft,
      overdraftUsed: isUsingOverdraft ? Math.min(overdraft, Math.abs(cur)) : 0,
    };
  }

  const { initialBalance: si, isCustom } = getAccountMonthInitialBalance(
    account,
    monthBalances,
    upToMonth,
    transactions,
    invoicePayments,
    goals
  );

  let current = si;
  let projected = si;

  for (const tx of transactions) {
    if (tx.paymentMethod !== 'account') continue;
    const txMonth = tx.dueDate.slice(0, 7);
    if (txMonth > upToMonth) continue;

    const delta = accountTxDelta(account.id, tx);
    if (!delta) continue;
    if (txMonth === upToMonth) {
      projected += delta;
      if (tx.status === 'paid') current += delta;
    } else if (tx.status !== 'paid') {
      // Pendentes de meses anteriores (atrasados, ou meses entre hoje e um mês futuro)
      // não estão no saldo inicial, que só leva efetivados: entram no previsto.
      projected += delta;
    }
  }

  for (const payment of invoicePayments) {
    if (payment.accountId !== account.id) continue;
    if (payment.paidDate.slice(0, 7) !== upToMonth) continue;
    current -= payment.amount;
    projected -= payment.amount;
  }

  for (const goal of goals) for (const contribution of goal.contributions || []) {
    if (contribution.accountId !== account.id || contribution.date.slice(0, 7) !== upToMonth) continue;
    current -= contribution.amount;
    projected -= contribution.amount;
  }

  projected -= openInvoicesDue;

  const cur = Number(current.toFixed(2));
  const isUsingOverdraft = overdraft > 0 && cur < 0;

  return {
    currentBalance: cur,
    projectedBalance: Number(projected.toFixed(2)),
    monthInitialBalance: si,
    isCustomInitial: isCustom,
    overdraftLimit: overdraft,
    availableBalance: Number((cur + overdraft).toFixed(2)),
    isUsingOverdraft,
    overdraftUsed: isUsingOverdraft ? Math.min(overdraft, Math.abs(cur)) : 0,
  };
}

export interface AccountMonthMetrics {
  bal: AccountBalanceResult;
  /** Efetivados no mês */
  incomeMonth: number;
  /** Despesas efetivadas + pagamentos de fatura feitos pela conta */
  totalExpense: number;
  transfCred: number;
  /** Transferências debitadas + depósitos em objetivos */
  transfDeb: number;
  /** Pendentes com vencimento até o mês (inclui atrasados) */
  pendingIncome: number;
  pendingExpense: number;
  pendingTransfCred: number;
  pendingTransfDeb: number;
  /** Faturas em aberto debitadas nesta conta até o mês */
  invoicesDue: number;
}

/**
 * Colunas do mês de uma conta (padrão MF): mesma base do saldo atual e do previsto,
 * para que o detalhamento sempre feche a conta.
 */
export function getAccountMonthMetrics(
  acc: BankAccount,
  workspace: WorkspaceData,
  month: string,
  invoicesDue = 0
): AccountMonthMetrics {
  const bal = calculateAccountBalance(
    acc,
    workspace.transactions,
    workspace.invoicePayments,
    month,
    workspace.accountMonthBalances || [],
    workspace.goals || [],
    invoicesDue
  );

  const m: AccountMonthMetrics = {
    bal, incomeMonth: 0, totalExpense: 0, transfCred: 0, transfDeb: 0,
    pendingIncome: 0, pendingExpense: 0, pendingTransfCred: 0, pendingTransfDeb: 0, invoicesDue,
  };

  for (const tx of workspace.transactions) {
    if (tx.paymentMethod !== 'account') continue;
    const txMonth = tx.dueDate.slice(0, 7);
    if (txMonth > month) continue;
    const paid = tx.status === 'paid';
    if (paid && txMonth !== month) continue;
    if (tx.type === 'income' && tx.accountId === acc.id) {
      if (paid) m.incomeMonth += tx.amount; else m.pendingIncome += tx.amount;
    } else if (tx.type === 'expense' && tx.accountId === acc.id) {
      if (paid) m.totalExpense += tx.amount; else m.pendingExpense += tx.amount;
    } else if (tx.type === 'transfer') {
      if (tx.destinationAccountId === acc.id) {
        if (paid) m.transfCred += tx.amount; else m.pendingTransfCred += tx.amount;
      }
      if (tx.accountId === acc.id) {
        if (paid) m.transfDeb += tx.amount; else m.pendingTransfDeb += tx.amount;
      }
    }
  }

  for (const p of workspace.invoicePayments || []) {
    if (p.accountId === acc.id && p.paidDate.slice(0, 7) === month) m.totalExpense += p.amount;
  }
  for (const goal of workspace.goals || []) for (const c of goal.contributions || []) {
    if (c.accountId === acc.id && c.date.slice(0, 7) === month) m.transfDeb += c.amount;
  }

  return m;
}

export interface AccountsMonthSummary {
  consolidated: {
    initialBalance: number;
    effectiveIncome: number;
    effectiveExpense: number;
    effectiveTransferCredit: number;
    effectiveTransferDebit: number;
    currentBalance: number;
    ignoredBalance: number;
    totalWithIgnored: number;
  };
  projected: {
    pendingIncome: number;
    pendingExpense: number;
    pendingTransferCredit: number;
    pendingTransferDebit: number;
    pendingInvoices: number;
    projectedBalance: number;
  };
  overdraftLimit: number;
  includedCount: number;
  ignoredCount: number;
}

/**
 * Totais consolidados (só contas com includeInTotal) no formato do detalhamento.
 * Usado pela tela de Contas e pelo Resumo, para os dois mostrarem os mesmos números.
 */
export function summarizeAccountsMonth(
  items: { acc: BankAccount; metrics: AccountMonthMetrics }[],
  unattributedInvoicesDue = 0,
  includeOverdraft = false
): AccountsMonthSummary {
  const included = items.filter((i) => i.acc.includeInTotal);
  const ignored = items.filter((i) => !i.acc.includeInTotal);
  const sum = (list: typeof items, fn: (m: AccountMonthMetrics) => number) =>
    Number(list.reduce((s, i) => s + fn(i.metrics), 0).toFixed(2));

  const overdraftLimit = sum(included, (m) => m.bal.overdraftLimit || 0);
  const extra = includeOverdraft ? overdraftLimit : 0;
  const currentBalance = Number((sum(included, (m) => m.bal.currentBalance) + extra).toFixed(2));
  const ignoredBalance = sum(ignored, (m) => m.bal.currentBalance);

  return {
    consolidated: {
      // Com o cheque especial nos totais, o limite entra desde o saldo inicial para o detalhamento fechar.
      initialBalance: Number((sum(included, (m) => m.bal.monthInitialBalance) + extra).toFixed(2)),
      effectiveIncome: sum(included, (m) => m.incomeMonth),
      effectiveExpense: sum(included, (m) => m.totalExpense),
      effectiveTransferCredit: sum(included, (m) => m.transfCred),
      effectiveTransferDebit: sum(included, (m) => m.transfDeb),
      currentBalance,
      ignoredBalance,
      totalWithIgnored: Number((currentBalance + ignoredBalance).toFixed(2)),
    },
    projected: {
      pendingIncome: sum(included, (m) => m.pendingIncome),
      pendingExpense: sum(included, (m) => m.pendingExpense),
      pendingTransferCredit: sum(included, (m) => m.pendingTransfCred),
      pendingTransferDebit: sum(included, (m) => m.pendingTransfDeb),
      pendingInvoices: Number((sum(included, (m) => m.invoicesDue) + unattributedInvoicesDue).toFixed(2)),
      projectedBalance: Number(
        (sum(included, (m) => m.bal.projectedBalance) - unattributedInvoicesDue + extra).toFixed(2)
      ),
    },
    overdraftLimit,
    includedCount: included.length,
    ignoredCount: ignored.length,
  };
}

type AccountMove = { key: string; accountId: string; date: string; current: number; projected: number };

function accountMoves(workspace: WorkspaceData): AccountMove[] {
  const moves: AccountMove[] = [];
  for (const tx of workspace.transactions) {
    if (tx.paymentMethod !== 'account') continue;
    if (tx.accountId) {
      const delta = accountTxDelta(tx.accountId, tx);
      moves.push({ key: `tx:${tx.id}:source`, accountId: tx.accountId, date: tx.dueDate,
        current: tx.status === 'paid' ? delta : 0, projected: delta });
    }
    if (tx.type === 'transfer' && tx.destinationAccountId) {
      const delta = accountTxDelta(tx.destinationAccountId, tx);
      moves.push({ key: `tx:${tx.id}:destination`, accountId: tx.destinationAccountId, date: tx.dueDate,
        current: tx.status === 'paid' ? delta : 0, projected: delta });
    }
  }
  for (const payment of workspace.invoicePayments || []) {
    moves.push({ key: `payment:${payment.id}`, accountId: payment.accountId, date: payment.paidDate,
      current: -payment.amount, projected: -payment.amount });
  }
  for (const goal of workspace.goals || []) for (const contribution of goal.contributions || []) {
    if (!contribution.accountId) continue; // Depósitos legados sem origem não são debitados retroativamente.
    moves.push({ key: `goal:${goal.id}:${contribution.id}`, accountId: contribution.accountId,
      date: contribution.date, current: -contribution.amount, projected: -contribution.amount });
  }
  return moves;
}

/** Impede novos lançamentos que ultrapassem saldo + cheque especial da conta de origem. */
export function findAccountLimitViolation(before: WorkspaceData, after: WorkspaceData): string | null {
  const oldTransactions = new Map(before.transactions.map((tx) => [tx.id, tx]));
  for (const tx of after.transactions) {
    if (tx.paymentMethod !== 'account' || !['expense', 'transfer'].includes(tx.type)) continue;
    const old = oldTransactions.get(tx.id);
    const changed = !old || old.accountId !== tx.accountId || old.amount !== tx.amount ||
      old.dueDate !== tx.dueDate || old.status !== tx.status || old.paymentMethod !== tx.paymentMethod;
    if (changed && (!tx.accountId || !after.accounts.some((account) => account.id === tx.accountId))) {
      return 'Selecione uma conta válida para este lançamento.';
    }
  }
  const oldContributions = new Map(before.goals.flatMap((goal) => (goal.contributions || [])
    .map((contribution) => [`${goal.id}:${contribution.id}`, contribution] as const)));
  for (const goal of after.goals) for (const contribution of goal.contributions || []) {
    const old = oldContributions.get(`${goal.id}:${contribution.id}`);
    const changed = !old || old.accountId !== contribution.accountId || old.amount !== contribution.amount ||
      old.date !== contribution.date;
    if (changed && (!contribution.accountId || !after.accounts.some((account) => account.id === contribution.accountId))) {
      return 'Escolha uma conta válida para debitar o depósito do objetivo.';
    }
  }
  const previous = accountMoves(before);
  const next = accountMoves(after);
  const previousByKey = new Map(previous.map((move) => [move.key, move]));
  const nextByKey = new Map(next.map((move) => [move.key, move]));
  const changedDates = new Map<string, Set<string>>();
  for (const key of new Set([...previousByKey.keys(), ...nextByKey.keys()])) {
    const oldMove = previousByKey.get(key);
    const newMove = nextByKey.get(key);
    if (JSON.stringify(oldMove) === JSON.stringify(newMove)) continue;
    for (const move of [oldMove, newMove]) {
      if (!move) continue;
      const dates = changedDates.get(move.accountId) || new Set<string>();
      dates.add(move.date);
      changedDates.set(move.accountId, dates);
    }
  }
  for (const [accountId, dates] of changedDates) {
    const account = after.accounts.find((item) => item.id === accountId);
    if (!account) continue;
    const overdraft = Math.max(0, account.overdraftLimit || 0);
    for (const changedDate of dates) {
      const laterDates = new Set([changedDate, ...next
        .filter((move) => move.accountId === accountId && move.date.slice(0, 7) === changedDate.slice(0, 7) && move.date >= changedDate)
        .map((move) => move.date)]);
      for (const date of [...laterDates].sort()) {
        const balanceAt = (workspace: WorkspaceData, moves: AccountMove[]) => {
          const initial = getAccountMonthInitialBalance(account, workspace.accountMonthBalances || [],
            date.slice(0, 7), workspace.transactions, workspace.invoicePayments, workspace.goals || []).initialBalance;
          const monthMoves = moves.filter((move) => move.accountId === accountId &&
            move.date.slice(0, 7) === date.slice(0, 7) && move.date <= date);
          return {
            current: initial + monthMoves.reduce((sum, move) => sum + move.current, 0),
            projected: initial + monthMoves.reduce((sum, move) => sum + move.projected, 0),
          };
        };
        const oldBalance = balanceAt(before, previous);
        const newBalance = balanceAt(after, next);
        if (['current', 'projected'].some((kind) =>
          newBalance[kind as 'current' | 'projected'] < -overdraft - 0.005 &&
          newBalance[kind as 'current' | 'projected'] < oldBalance[kind as 'current' | 'projected'] - 0.005
        )) return `Saldo insuficiente em ${account.name}. O limite disponível, incluindo cheque especial, seria ultrapassado.`;
      }
    }
  }
  return null;
}

/**
 * Retorna as contas filhas (subcontas/caixinhas) vinculadas a uma conta mãe.
 */
export function getChildAccounts(
  accounts: BankAccount[],
  parentAccountId: string
): BankAccount[] {
  return accounts.filter((a) => a.parentAccountId === parentAccountId);
}

/**
 * Retorna as contas raiz (que não possuem conta pai vinculada).
 */
export function getRootAccounts(accounts: BankAccount[]): BankAccount[] {
  return accounts.filter((a) => !a.parentAccountId);
}

/**
 * Calcula o SI custom necessário para que o saldo atual do mês vire `desiredBalance`.
 */
export function computeCustomInitialForDesiredBalance(
  account: BankAccount,
  month: string,
  desiredBalance: number,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  monthBalances: AccountMonthBalance[] = [],
  goals: FinancialGoal[] = []
): number {
  const bal = calculateAccountBalance(
    account,
    transactions,
    invoicePayments,
    month,
    monthBalances,
    goals
  );
  const paidInMonth = bal.currentBalance - bal.monthInitialBalance;
  return Number((desiredBalance - paidInMonth).toFixed(2));
}

export interface AccountDivergenceInfo {
  hasDivergence: boolean;
  delta: number;
  prevMonthClosing: number;
  currentMonthInitial: number;
  prevMonthLabel: string;
}

/**
 * Alerta de Saldo Divergente (Padrão Minhas Finanças: ALERTA_SALDO_DIVERGENTE):
 * Verifica se o Saldo Inicial do mês vigente difere do Saldo Final do mês anterior.
 */
export function checkAccountMonthDivergence(
  account: BankAccount,
  month: string,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  monthBalances: AccountMonthBalance[] = [],
  goals: FinancialGoal[] = []
): AccountDivergenceInfo {
  const prevDate = subMonths(parseISO(`${month}-01`), 1);
  const prevMonthStr = format(prevDate, 'yyyy-MM');
  const prevMonthLabel = format(prevDate, 'MMMM/yyyy', { locale: ptBR });

  // 1. Saldo final consolidado do mês anterior
  const prevBal = calculateAccountBalance(
    account,
    transactions,
    invoicePayments,
    prevMonthStr,
    monthBalances,
    goals
  );

  // 2. Saldo inicial vigente no mês atual
  const currBal = calculateAccountBalance(
    account,
    transactions,
    invoicePayments,
    month,
    monthBalances,
    goals
  );

  const prevMonthClosing = prevBal.currentBalance;
  const currentMonthInitial = currBal.monthInitialBalance;
  const delta = Number((currentMonthInitial - prevMonthClosing).toFixed(2));

  // Só acusa divergência se a conta já possuía histórico ou movimentação anterior
  const hasHistory =
    account.initialBalance !== 0 ||
    prevMonthClosing !== 0 ||
    transactions.some(
      (t) =>
        t.paymentMethod === 'account' &&
        (t.accountId === account.id || t.destinationAccountId === account.id) &&
        t.dueDate.slice(0, 7) <= prevMonthStr
    );

  const hasDivergence = hasHistory && Math.abs(delta) >= 0.01;

  return {
    hasDivergence,
    delta,
    prevMonthClosing,
    currentMonthInitial,
    prevMonthLabel,
  };
}

/** Upsert de uma entrada do ledger mensal. */
export function upsertAccountMonthBalance(
  balances: AccountMonthBalance[],
  entry: AccountMonthBalance
): AccountMonthBalance[] {
  const idx = balances.findIndex(
    (b) => b.accountId === entry.accountId && b.month === entry.month
  );
  if (idx >= 0) {
    const next = [...balances];
    next[idx] = entry;
    return next;
  }
  return [...balances, entry];
}

export interface CardInvoiceStats {
  totalLimit: number;
  usedLimit: number;
  availableLimit: number;
  usagePercent: number;
  monthInvoiceTotal: number;
  monthInvoicePaid: number;
  monthInvoiceRemaining: number;
  carryOverBalance: number;
  interestAmount: number;
  invoiceStatus: InvoiceStatus;
  closingDateStr: string;
  dueDateStr: string;
  effectiveClosingDay: number;
  effectiveDueDay: number;
  isClosed: boolean;
  isPaid: boolean;
  canPay: boolean;
  invoiceTransactions: Transaction[];
}

/**
 * Calcula o uso de limite do cartão de crédito e dados completos da fatura
 * (Padrão Minhas Finanças — faturas mensais independentes, carry-over de saldo e estornos):
 * - Respeita limite customizado do mês se houver override em cartoes_credito_mes.
 * - Compras únicas e parceladas comprometem o limite na data da compra;
 *   cada pagamento de fatura libera o valor pago.
 * - Recorrências fixas projetadas só comprometem o limite no mês da cobrança.
 * - Estornos entram como crédito na fatura e liberam limite imediatamente.
 * - Pagamentos de fatura liberam o limite correspondente automaticamente.
 * - Suporta saldo devedor remanescente vindo de pagamentos parciais anteriores.
 */
export function calculateCardLimitAndInvoice(
  card: CreditCard,
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  selectedMonth: string,
  cardMonths: CreditCardMonth[] = []
): CardInvoiceStats {
  const cardTxs = transactions.filter(
    (t) => t.paymentMethod === 'credit_card' && t.cardId === card.id && t.type === 'expense'
  );

  // Registro do mês corrente na tabela de ciclos mensais
  const currentMonthEntry = cardMonths.find(
    (m) => m.cardId === card.id && m.month === selectedMonth
  );

  // Limite total: se houver override no mês (ex: limite emergencial de Natal), usa ele
  const effectiveTotalLimit =
    currentMonthEntry?.customLimit && currentMonthEntry.customLimit > 0
      ? currentMonthEntry.customLimit
      : card.totalLimit;

  // Datas e status de fechamento do ciclo
  const cycle = getCardEffectiveCycleDates(card, selectedMonth, cardMonths);
  const closingDate = parseISO(cycle.closingDateStr);
  const isClosed = isAfter(new Date(), closingDate); // já cobre o dia do fechamento (meia-noite)

  // Agrupamento de compras e estornos por mês de fatura
  const monthChargesMap: Record<string, number> = {};
  for (const tx of cardTxs) {
    if (tx.consumesLimit === false) continue;
    const m = tx.invoiceMonth || tx.dueDate.slice(0, 7);
    const signedAmount = tx.isRefund ? -tx.amount : tx.amount;

    const purchaseMonth = (tx.purchaseDate || tx.registrationDate).slice(0, 7);
    if (tx.recurrenceType === 'fixed' ? m > selectedMonth : purchaseMonth > selectedMonth) continue;
    monthChargesMap[m] = (monthChargesMap[m] || 0) + signedAmount;
  }

  // Agrupamento de pagamentos efetuados
  const monthPaymentsMap: Record<string, number> = {};
  const limitPaymentsMap: Record<string, number> = {};
  for (const p of invoicePayments) {
    if (p.cardId === card.id) {
      monthPaymentsMap[p.invoiceMonth] = (monthPaymentsMap[p.invoiceMonth] || 0) + p.amount;
      if (p.paidDate.slice(0, 7) <= selectedMonth) {
        limitPaymentsMap[p.invoiceMonth] = (limitPaymentsMap[p.invoiceMonth] || 0) + p.amount;
      }
    }
  }

  // Incorpora pagamentos registrados diretamente em cardMonths se não duplicados
  for (const cm of cardMonths) {
    if (cm.cardId === card.id && cm.paidAmount && cm.paidAmount > 0) {
      if (!monthPaymentsMap[cm.month]) {
        monthPaymentsMap[cm.month] = cm.paidAmount;
        if ((cm.paidDate || `${cm.month}-01`).slice(0, 7) <= selectedMonth) {
          limitPaymentsMap[cm.month] = cm.paidAmount;
        }
      }
    }
  }

  // Saldo devedor remanescente vindo do mês anterior (carry-over de pagamento parcial)
  const prevMonthStr = format(subMonths(parseISO(`${selectedMonth}-01`), 1), 'yyyy-MM');
  const prevMonthEntry = cardMonths.find(
    (m) => m.cardId === card.id && m.month === prevMonthStr
  );
  let carryOverBalance = currentMonthEntry?.carryOverBalance || 0;
  if (!carryOverBalance && prevMonthEntry && prevMonthEntry.status !== 'paid') {
    const prevCharges = monthChargesMap[prevMonthStr] || 0;
    const prevPaid = monthPaymentsMap[prevMonthStr] || 0;
    if (prevCharges > prevPaid) {
      carryOverBalance = Number((prevCharges - prevPaid).toFixed(2));
    }
  }

  const interestAmount = currentMonthEntry?.interestAmount || 0;

  // Compras já realizadas incluem parcelas futuras; cobranças fixas futuras não.
  let usedLimit = 0;
  const allMonths = new Set([...Object.keys(monthChargesMap), ...Object.keys(limitPaymentsMap)]);
  for (const m of allMonths) {
    const charges = monthChargesMap[m] || 0;
    const paid = limitPaymentsMap[m] || 0;
    const openInMonth = Math.max(0, charges - paid);
    usedLimit += openInMonth;
  }

  // Fatura específica do mês selecionado
  const invoiceTransactions = cardTxs.filter(
    (t) => (t.invoiceMonth || t.dueDate.slice(0, 7)) === selectedMonth
  );
  const txTotal = invoiceTransactions.reduce(
    (acc, t) => acc + (t.isRefund ? -t.amount : t.amount),
    0
  );
  const monthInvoiceTotal = Number((txTotal + carryOverBalance + interestAmount).toFixed(2));
  const monthInvoicePaid = Number((monthPaymentsMap[selectedMonth] || 0).toFixed(2));
  const monthInvoiceRemaining = Math.max(0, Number((monthInvoiceTotal - monthInvoicePaid).toFixed(2)));

  // Determinação precisa do status
  const isPaid =
    currentMonthEntry?.status === 'paid' ||
    (monthInvoiceTotal > 0 && monthInvoiceRemaining <= 0);

  let invoiceStatus: InvoiceStatus = 'open';
  if (isPaid) {
    invoiceStatus = 'paid';
  } else if (isClosed) {
    invoiceStatus = 'closed';
  } else {
    invoiceStatus = 'open';
  }

  const availableLimit = Math.max(0, Number((effectiveTotalLimit - usedLimit).toFixed(2)));
  const usagePercent =
    effectiveTotalLimit > 0
      ? Math.min(100, Number(((usedLimit / effectiveTotalLimit) * 100).toFixed(1)))
      : 0;

  return {
    totalLimit: effectiveTotalLimit,
    usedLimit: Number(usedLimit.toFixed(2)),
    availableLimit,
    usagePercent,
    monthInvoiceTotal,
    monthInvoicePaid,
    monthInvoiceRemaining,
    carryOverBalance,
    interestAmount,
    invoiceStatus,
    closingDateStr: cycle.closingDateStr,
    dueDateStr: cycle.dueDateStr,
    effectiveClosingDay: cycle.closingDay,
    effectiveDueDay: cycle.dueDay,
    isClosed,
    isPaid,
    canPay: monthInvoiceRemaining > 0,
    invoiceTransactions,
  };
}

export interface OpenInvoice {
  card: CreditCard;
  /** Mês da fatura (YYYY-MM) */
  month: string;
  /** Vencimento efetivo (YYYY-MM-DD) */
  dueDate: string;
  /** Valor ainda a pagar desta fatura (sem o saldo herdado do mês anterior) */
  amount: number;
}

/**
 * Faturas ainda em aberto que vencem até o mês: as atrasadas, a do mês e,
 * olhando um mês futuro, as dos meses no meio do caminho.
 */
export function getOpenInvoices(
  cards: CreditCard[],
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  month: string,
  cardMonths: CreditCardMonth[] = []
): OpenInvoice[] {
  const result: OpenInvoice[] = [];
  for (const card of cards) {
    const invoiceMonths = new Set<string>();
    for (const tx of transactions) {
      if (tx.paymentMethod !== 'credit_card' || tx.cardId !== card.id || tx.type !== 'expense') continue;
      const m = tx.invoiceMonth || tx.dueDate.slice(0, 7);
      if (m <= month) invoiceMonths.add(m);
    }
    for (const cm of cardMonths) {
      if (cm.cardId === card.id && cm.month <= month) invoiceMonths.add(cm.month);
    }

    for (const m of [...invoiceMonths].sort()) {
      const stats = calculateCardLimitAndInvoice(card, transactions, invoicePayments, m, cardMonths);
      if (stats.isPaid || stats.monthInvoiceRemaining <= 0) continue;
      // Saldo devedor herdado do mês anterior já é contado na fatura daquele mês;
      // só o carry-over lançado manualmente no ciclo pertence a este mês.
      const explicitCarry = cardMonths.find((cm) => cm.cardId === card.id && cm.month === m)?.carryOverBalance;
      const inherited = explicitCarry ? 0 : stats.carryOverBalance;
      const amount = Number(Math.max(0, stats.monthInvoiceRemaining - inherited).toFixed(2));
      if (amount > 0) result.push({ card, month: m, dueDate: stats.dueDateStr, amount });
    }
  }
  return result;
}

/**
 * Faturas em aberto até o mês, agrupadas pela conta de débito do cartão.
 * Entram no saldo previsto: a conta só é debitada quando a fatura for paga.
 * Chave '' = cartões sem conta de débito.
 */
export function getOpenInvoicesDueByAccount(
  cards: CreditCard[],
  transactions: Transaction[],
  invoicePayments: InvoicePayment[],
  month: string,
  cardMonths: CreditCardMonth[] = []
): Map<string, number> {
  const byAccount = new Map<string, number>();
  for (const inv of getOpenInvoices(cards, transactions, invoicePayments, month, cardMonths)) {
    const key = inv.card.defaultAccountId || '';
    byAccount.set(key, Number(((byAccount.get(key) || 0) + inv.amount).toFixed(2)));
  }
  return byAccount;
}

/** Soma das faturas em aberto cujo cartão não debita em nenhuma das contas informadas. */
export function sumUnattributedInvoices(byAccount: Map<string, number>, accountIds: Set<string>): number {
  let total = 0;
  for (const [accountId, amount] of byAccount) {
    if (!accountIds.has(accountId)) total += amount;
  }
  return Number(total.toFixed(2));
}

/** Mantém as compras do cartão alinhadas à quitação da respectiva fatura. */
export function reconcileInvoiceTransactionStatuses(
  transactions: Transaction[],
  payments: InvoicePayment[],
  cardMonths: CreditCardMonth[]
): Transaction[] {
  const paidMonths = new Map<string, CreditCardMonth>(cardMonths
    .filter((month) => month.status === 'paid')
    .map((month) => [`${month.cardId}:${month.month}`, month]));
  return transactions.map((tx) => {
    if (tx.paymentMethod !== 'credit_card' || !tx.cardId) return tx;
    const month = tx.invoiceMonth || tx.dueDate.slice(0, 7);
    const paidMonth = paidMonths.get(`${tx.cardId}:${month}`);
    const payment = paidMonth && payments
      .filter((item) => item.cardId === tx.cardId && item.invoiceMonth === month)
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate))[0];
    if (paidMonth && payment && tx.status === 'pending') {
      return { ...tx, status: 'paid' as const, paidDate: paidMonth.paidDate || payment.paidDate,
        invoiceSettlementId: payment.id };
    }
    if (paidMonth && payment && tx.invoiceSettlementId && tx.invoiceSettlementId !== payment.id) {
      return { ...tx, invoiceSettlementId: payment.id };
    }
    if ((!paidMonth || !payment) && tx.invoiceSettlementId) {
      return { ...tx, status: 'pending' as const, paidDate: undefined, invoiceSettlementId: undefined };
    }
    return tx;
  });
}

/**
 * Registra o pagamento de uma fatura (Total, Parcial ou Antecipado)
 * de acordo com a lógica do Minhas Finanças:
 * - Debita a conta bancária escolhida.
 * - Atualiza o ciclo em CreditCardMonth.
 * - Se for parcial, transfere o saldo remanescente para o mês subsequente.
 */
export interface ApplyPaymentParams {
  card: CreditCard;
  invoiceMonth: string;
  amount: number;
  paidDate: string;
  accountId: string;
  paidBy: PersonRole;
  paymentType: 'full' | 'partial' | 'advance';
  existingCardMonths?: CreditCardMonth[];
  existingPayments?: InvoicePayment[];
  notes?: string;
}

export function applyInvoicePaymentOperation({
  card,
  invoiceMonth,
  amount,
  paidDate,
  accountId,
  paidBy,
  paymentType,
  existingCardMonths = [],
  existingPayments = [],
  notes,
}: ApplyPaymentParams): {
  payment: InvoicePayment;
  updatedCardMonths: CreditCardMonth[];
} {
  const paymentId = `invpay-${Date.now()}`;
  const payment: InvoicePayment = {
    id: paymentId,
    cardId: card.id,
    invoiceMonth,
    amount: Number(amount.toFixed(2)),
    paidDate,
    accountId,
    paidBy,
    paymentType,
    notes:
      notes ||
      `Pagamento Fatura ${formatMonthLabel(invoiceMonth)} (${
        paymentType === 'full' ? 'Total' : paymentType === 'partial' ? 'Parcial' : 'Adiantamento'
      })`,
  };

  const nextCardMonths = [...existingCardMonths];
  const curIdx = nextCardMonths.findIndex(
    (m) => m.cardId === card.id && m.month === invoiceMonth
  );

  const prevPaid = curIdx >= 0 ? nextCardMonths[curIdx].paidAmount || 0 : 0;
  const newPaid = Number((prevPaid + amount).toFixed(2));

  const isFull = paymentType === 'full';
  const monthEntry: CreditCardMonth = {
    id: `${card.id}_${invoiceMonth}`,
    cardId: card.id,
    month: invoiceMonth,
    status: isFull ? 'paid' : 'closed',
    paidAmount: newPaid,
    paymentAccountId: accountId,
    paidDate,
    notes: payment.notes,
  };

  if (curIdx >= 0) {
    nextCardMonths[curIdx] = { ...nextCardMonths[curIdx], ...monthEntry };
  } else {
    nextCardMonths.push(monthEntry);
  }

  // Se o pagamento for parcial, projeta o saldo devedor remanescente para a próxima fatura
  if (paymentType === 'partial') {
    const nextMonth = format(addMonths(parseISO(`${invoiceMonth}-01`), 1), 'yyyy-MM');
    const nextIdx = nextCardMonths.findIndex(
      (m) => m.cardId === card.id && m.month === nextMonth
    );
    if (nextIdx >= 0) {
      nextCardMonths[nextIdx] = {
        ...nextCardMonths[nextIdx],
        carryOverBalance: Number(
          ((nextCardMonths[nextIdx].carryOverBalance || 0) + Math.max(0, notes ? 0 : 0)).toFixed(2)
        ),
      };
    }
  }

  return {
    payment,
    updatedCardMonths: nextCardMonths,
  };
}

/**
 * Operação de Parcelamento de Fatura (ParcelarFaturaDialog do Minhas Finanças):
 * - Quita a fatura atual marcando status 'paid'.
 * - Gera N despesas no cartão com juros/encargos distribuídas nos meses seguintes.
 */
export function applyInvoiceInstallmentOperation(
  card: CreditCard,
  invoiceMonth: string,
  totalToParcel: number,
  installmentCount: number,
  interestRateMonthlyPct: number,
  sessionRole: PersonRole = 'me',
  existingCardMonths: CreditCardMonth[] = [],
  categoryId: string = 'cat-moradia'
): {
  updatedCardMonths: CreditCardMonth[];
  newTransactions: Transaction[];
} {
  const totalWithInterest = Number(
    (totalToParcel * (1 + (interestRateMonthlyPct / 100) * installmentCount)).toFixed(2)
  );
  const installmentAmount = Number((totalWithInterest / installmentCount).toFixed(2));

  // Marca a fatura atual como paga por refinanciamento
  const nextCardMonths = [...existingCardMonths];
  const curIdx = nextCardMonths.findIndex(
    (m) => m.cardId === card.id && m.month === invoiceMonth
  );
  const updatedEntry: CreditCardMonth = {
    id: `${card.id}_${invoiceMonth}`,
    cardId: card.id,
    month: invoiceMonth,
    status: 'paid',
    paidAmount: totalToParcel,
    notes: `Fatura quitada por parcelamento em ${installmentCount}x`,
  };
  if (curIdx >= 0) {
    nextCardMonths[curIdx] = { ...nextCardMonths[curIdx], ...updatedEntry };
  } else {
    nextCardMonths.push(updatedEntry);
  }

  // Gera a série de N parcelas iniciando no mês seguinte
  const newTransactions: Transaction[] = [];
  const seriesId = `series-instinv-${Date.now()}`;
  const baseDate = parseISO(`${invoiceMonth}-01`);

  for (let i = 1; i <= installmentCount; i++) {
    const targetMonthDate = addMonths(baseDate, i);
    const targetMonthStr = format(targetMonthDate, 'yyyy-MM');
    const { dueDate } = computeInvoiceDueDateFromMonth(targetMonthStr, card, 0, nextCardMonths);

    newTransactions.push({
      id: `tx-instinv-${Date.now()}-${i}`,
      description: `Parcelamento Fatura ${formatMonthLabel(invoiceMonth)} (${i}/${installmentCount})`,
      amount: installmentAmount,
      type: 'expense',
      registrationDate: format(new Date(), 'yyyy-MM-dd'),
      dueDate,
      status: 'pending',
      paymentMethod: 'credit_card',
      cardId: card.id,
      invoiceMonth: targetMonthStr,
      categoryId,
      tags: [],
      responsibility: card.owner === 'both' ? 'split' : sessionRole,
      paidBy: sessionRole,
      splitMode: 'percentage',
      mySharePercent: card.owner === 'both' ? 50 : 100,
      partnerSharePercent: card.owner === 'both' ? 50 : 0,
      myShareAmount: card.owner === 'both' ? Number((installmentAmount / 2).toFixed(2)) : installmentAmount,
      partnerShareAmount: card.owner === 'both' ? Number((installmentAmount / 2).toFixed(2)) : 0,
      recurrenceType: 'installment',
      seriesId,
      installmentNumber: i,
      totalInstallments: installmentCount,
      notes: `Refinanciamento de fatura com taxa de ${interestRateMonthlyPct}% a.m.`,
    });
  }

  return {
    updatedCardMonths: nextCardMonths,
    newTransactions,
  };
}

/**
 * Operação de Reajuste de Fatura (ReajustarFaturaDialog do Minhas Finanças):
 * Se o valor real da fatura bancária diverge do total computado pelas compras digitadas
 * (ex: IOF, variação cambial, juros ou arredondamentos), gera um ajuste compensatório na fatura.
 */
export function applyInvoiceAdjustmentOperation(
  card: CreditCard,
  invoiceMonth: string,
  realInvoiceAmount: number,
  currentCalculatedTotal: number,
  sessionRole: PersonRole = 'me',
  categoryId: string = 'cat-moradia'
): Transaction | null {
  const diff = Number((realInvoiceAmount - currentCalculatedTotal).toFixed(2));
  if (Math.abs(diff) < 0.01) return null;

  const isAdditionalExpense = diff > 0;
  const absAmount = Math.abs(diff);
  const { dueDate } = computeInvoiceDueDateFromMonth(invoiceMonth, card, 0);

  return {
    id: `tx-adjinv-${Date.now()}`,
    description: isAdditionalExpense
      ? `Ajuste Fatura / Encargos (${formatMonthLabel(invoiceMonth)})`
      : `Ajuste Fatura / Crédito (${formatMonthLabel(invoiceMonth)})`,
    amount: absAmount,
    type: 'expense',
    registrationDate: format(new Date(), 'yyyy-MM-dd'),
    dueDate,
    status: 'pending',
    paymentMethod: 'credit_card',
    cardId: card.id,
    invoiceMonth,
    categoryId,
    tags: [],
    responsibility: card.owner === 'both' ? 'split' : sessionRole,
    paidBy: sessionRole,
    splitMode: 'percentage',
    mySharePercent: card.owner === 'both' ? 50 : 100,
    partnerSharePercent: card.owner === 'both' ? 50 : 0,
    myShareAmount: card.owner === 'both' ? Number((absAmount / 2).toFixed(2)) : absAmount,
    partnerShareAmount: card.owner === 'both' ? Number((absAmount / 2).toFixed(2)) : 0,
    recurrenceType: 'single',
    isRefund: !isAdditionalExpense, // Se for crédito, entra como estorno da fatura
    notes: `Ajuste de divergência bancária para bater exatamente R$ ${realInvoiceAmount.toFixed(2)}`,
  };
}

/**
 * Reabre uma fatura que foi marcada como paga (Padrão _reabrirFaturaFechadaSemPagamentoDoCiclo)
 */
export function reopenInvoiceOperation(
  cardId: string,
  invoiceMonth: string,
  existingCardMonths: CreditCardMonth[] = []
): CreditCardMonth[] {
  const next = [...existingCardMonths];
  const idx = next.findIndex((m) => m.cardId === cardId && m.month === invoiceMonth);
  if (idx >= 0) {
    next[idx] = {
      ...next[idx],
      status: 'open',
      paidAmount: 0,
      paidDate: undefined,
      paymentAccountId: undefined,
    };
  }
  return next;
}
