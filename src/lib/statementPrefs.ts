// Preferências do Extrato ("Configurar extrato"), lembradas neste navegador.

export interface StatementPrefs {
  /** Junta as compras de cada cartão numa linha de fatura. */
  groupCards: boolean;
  /** Dentro de cada dia, ordena por descrição (senão, maiores valores primeiro). */
  alphaWithinDay: boolean;
  /** Dias mais recentes primeiro. */
  dateDesc: boolean;
  showDailyIncome: boolean;
  showDailyExpense: boolean;
  showCategories: boolean;
  showPaid: boolean;
  showPending: boolean;
  /** Começa o saldo pelo saldo inicial do mês (senão, do zero). */
  includeInitialBalance: boolean;
  /** Só contas marcadas para somar nos totais. */
  onlyTotalAccounts: boolean;
}

export const DEFAULT_STATEMENT_PREFS: StatementPrefs = {
  groupCards: true,
  alphaWithinDay: false,
  dateDesc: true,
  showDailyIncome: false,
  showDailyExpense: false,
  showCategories: false,
  showPaid: true,
  showPending: true,
  includeInitialBalance: true,
  onlyTotalAccounts: true,
};

export const STATEMENT_PREF_LABELS: { key: keyof StatementPrefs; label: string }[] = [
  { key: 'groupCards', label: 'Agrupar despesas de cartão' },
  { key: 'alphaWithinDay', label: 'Ordem alfabética dentro do dia' },
  { key: 'dateDesc', label: 'Dias mais recentes primeiro' },
  { key: 'showDailyIncome', label: 'Exibir total de entradas do dia' },
  { key: 'showDailyExpense', label: 'Exibir total de saídas do dia' },
  { key: 'showCategories', label: 'Exibir categorias' },
  { key: 'showPaid', label: 'Transações efetivadas' },
  { key: 'showPending', label: 'Transações pendentes' },
  { key: 'includeInitialBalance', label: 'Considerar saldo inicial' },
  { key: 'onlyTotalAccounts', label: 'Apenas contas somadas aos totais' },
];

const STORAGE_KEY = 'kofre_statement_prefs';

export function loadStatementPrefs(): StatementPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
    const prefs = { ...DEFAULT_STATEMENT_PREFS };
    for (const key of Object.keys(prefs) as (keyof StatementPrefs)[]) {
      if (typeof raw[key] === 'boolean') prefs[key] = raw[key];
    }
    return prefs;
  } catch {
    return { ...DEFAULT_STATEMENT_PREFS };
  }
}

export function saveStatementPrefs(prefs: StatementPrefs) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // sem armazenamento: vale só nesta sessão
  }
}
