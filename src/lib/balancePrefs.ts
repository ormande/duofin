// Preferências do card de Balanço do Resumo ("Configurar saldo"), lembradas neste navegador.

export interface BalancePrefs {
  /** Desmarcado: o card mostra só o movimento do mês (parte de zero). */
  considerInitial: boolean;
  /** Desmarcado: em meses futuros, ignora as pendências dos meses do meio e parte do saldo de hoje. */
  accumulateFuture: boolean;
  /** O que o card mostra ao lado do saldo atual. */
  display: 'balances' | 'flow';
  /** Deduz do previsto o que os orçamentos de despesa ainda reservam no mês. */
  budgetsInProjected: boolean;
  budgetMode: 'available' | 'total';
}

export const DEFAULT_BALANCE_PREFS: BalancePrefs = {
  considerInitial: true,
  accumulateFuture: true,
  display: 'balances',
  budgetsInProjected: false,
  budgetMode: 'available',
};

const STORAGE_KEY = 'kofre_balance_prefs';

export function loadBalancePrefs(): BalancePrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    return {
      considerInitial: typeof raw.considerInitial === 'boolean' ? raw.considerInitial : true,
      accumulateFuture: typeof raw.accumulateFuture === 'boolean' ? raw.accumulateFuture : true,
      display: raw.display === 'flow' ? 'flow' : 'balances',
      budgetsInProjected: raw.budgetsInProjected === true,
      budgetMode: raw.budgetMode === 'total' ? 'total' : 'available',
    };
  } catch {
    return { ...DEFAULT_BALANCE_PREFS };
  }
}

export function saveBalancePrefs(prefs: BalancePrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // sem armazenamento: vale só nesta sessão
  }
}
