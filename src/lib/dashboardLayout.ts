// Configuração do Resumo: quais cards aparecem e em que ordem, por coluna.
// Fica salva no navegador (é preferência de tela, não dado financeiro).

export type DashboardCardId =
  | 'balance'
  | 'overview'
  | 'evolution'
  | 'accounts'
  | 'cards'
  | 'categories'
  | 'cashflow'
  | 'recent'
  | 'pending'
  | 'savings'
  | 'recurrence'
  | 'health';

export type DashboardColumn = 'main' | 'side';

export interface DashboardCardMeta {
  label: string;
  description: string;
  column: DashboardColumn;
  /** Largura preferida na coluna principal (12 = linha inteira). Cards menores que 12 formam dupla com o vizinho. */
  weight: number;
}

export const DASHBOARD_CARDS: Record<DashboardCardId, DashboardCardMeta> = {
  balance: { label: 'Balanço consolidado', description: 'Saldo inicial, atual e previsto', column: 'main', weight: 5 },
  overview: { label: 'Visão geral', description: 'Saldo, recebido, gasto e transferências', column: 'main', weight: 7 },
  evolution: { label: 'Evolução das despesas', description: 'Gasto por dia e acumulado no mês', column: 'main', weight: 12 },
  accounts: { label: 'Contas', description: 'Saldo de cada conta', column: 'main', weight: 6 },
  cards: { label: 'Cartões de crédito', description: 'Faturas e limite dos cartões', column: 'main', weight: 6 },
  categories: { label: 'Despesas por categoria', description: 'Para onde foi o dinheiro', column: 'main', weight: 5 },
  cashflow: { label: 'Fluxo de caixa', description: 'Receitas e despesas dos últimos 6 meses', column: 'main', weight: 7 },
  recent: { label: 'Últimas transações', description: 'Lançamentos mais recentes', column: 'main', weight: 12 },
  pending: { label: 'Transações pendentes', description: 'Contas e faturas a pagar ou receber', column: 'side', weight: 12 },
  savings: { label: 'Economia mensal', description: 'Quanto sobrou da renda do mês', column: 'side', weight: 12 },
  recurrence: { label: 'Despesas por recorrência', description: 'Fixas, parceladas e variáveis', column: 'side', weight: 12 },
  health: { label: 'Saúde financeira', description: 'Nota geral e cinco dimensões', column: 'side', weight: 12 },
};

export interface DashboardLayoutItem {
  id: DashboardCardId;
  visible: boolean;
}

export interface DashboardLayout {
  main: DashboardLayoutItem[];
  side: DashboardLayoutItem[];
}

const STORAGE_KEY = 'kofre_dashboard_layout';

const ALL_IDS = Object.keys(DASHBOARD_CARDS) as DashboardCardId[];

export function getDefaultDashboardLayout(): DashboardLayout {
  const byColumn = (column: DashboardColumn) =>
    ALL_IDS.filter((id) => DASHBOARD_CARDS[id].column === column).map((id) => ({ id, visible: true }));
  return { main: byColumn('main'), side: byColumn('side') };
}

/** Junta o que foi salvo com a lista atual de cards: ignora ids que não existem mais e acrescenta cards novos no fim. */
export function normalizeDashboardLayout(raw: unknown): DashboardLayout {
  const defaults = getDefaultDashboardLayout();
  if (!raw || typeof raw !== 'object') return defaults;
  const stored = raw as Partial<Record<DashboardColumn, unknown>>;
  const fix = (column: DashboardColumn): DashboardLayoutItem[] => {
    const list = Array.isArray(stored[column]) ? (stored[column] as unknown[]) : [];
    const seen = new Set<DashboardCardId>();
    const items: DashboardLayoutItem[] = [];
    for (const entry of list) {
      const id = (entry as DashboardLayoutItem)?.id;
      if (!id || !(id in DASHBOARD_CARDS) || DASHBOARD_CARDS[id].column !== column || seen.has(id)) continue;
      seen.add(id);
      items.push({ id, visible: (entry as DashboardLayoutItem).visible !== false });
    }
    for (const item of defaults[column]) if (!seen.has(item.id)) items.push(item);
    return items;
  };
  return { main: fix('main'), side: fix('side') };
}

export function loadDashboardLayout(): DashboardLayout {
  try {
    const text = localStorage.getItem(STORAGE_KEY);
    return normalizeDashboardLayout(text ? JSON.parse(text) : null);
  } catch {
    return getDefaultDashboardLayout();
  }
}

export function saveDashboardLayout(layout: DashboardLayout) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(layout));
  } catch {
    // sem armazenamento: vale só para esta sessão
  }
}

export interface DashboardRowCell {
  id: DashboardCardId;
  /** Colunas ocupadas na grade de 12 (telas largas). */
  span: 5 | 6 | 7 | 12;
}

/**
 * Monta as linhas da coluna principal: cards "meia largura" vizinhos formam dupla;
 * um card meia largura sem par ocupa a linha inteira.
 */
export function buildDashboardRows(ids: DashboardCardId[]): DashboardRowCell[][] {
  const rows: DashboardRowCell[][] = [];
  for (let i = 0; i < ids.length; i++) {
    const a = ids[i];
    const b = ids[i + 1];
    const wa = DASHBOARD_CARDS[a].weight;
    const wb = b ? DASHBOARD_CARDS[b].weight : 12;
    if (wa < 12 && b && wb < 12) {
      const exact = wa + wb === 12;
      rows.push([
        { id: a, span: (exact ? wa : 6) as DashboardRowCell['span'] },
        { id: b, span: (exact ? wb : 6) as DashboardRowCell['span'] },
      ]);
      i++;
    } else {
      rows.push([{ id: a, span: 12 }]);
    }
  }
  return rows;
}
