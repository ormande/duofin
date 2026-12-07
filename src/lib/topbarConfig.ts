import type { LucideIcon } from 'lucide-react';
import {
  ArrowLeftRight,
  History,
  Landmark,
  CreditCard as CardIcon,
  RotateCcw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';

/**
 * Configuração declarativa da Topbar por seção (engenharia reversa do Minhas Finanças).
 * Cada seção do app decide: busca na barra, seletor de mês, botões extras,
 * conteúdo/cor do botão "+" e conteúdo do menu "⋮".
 * Itens marcados com `pending` ainda não têm função no DuoFin e aparecem desabilitados.
 */

export type TxSubTab = 'expense' | 'income' | 'transfer' | 'all';

export interface MenuEntry {
  /** Id da ação, resolvido em App.tsx (runTopbarAction) */
  id: string;
  label: string;
  /** Ícone (usado no menu "+", onde cada opção tem um círculo colorido) */
  icon?: LucideIcon;
  iconColor?: string;
  /** Renderiza uma caixa de seleção com estado vindo de ctx.checked(id) */
  checkbox?: boolean;
  danger?: boolean;
  /** Ainda sem função no DuoFin: aparece desabilitado ("Em breve") */
  pending?: boolean;
  /** Submenu lateral (▸) */
  children?: MenuEntry[];
}

export type MenuNode = MenuEntry | 'divider';

export interface TopbarButton {
  id: string;
  label: string;
  icon: LucideIcon;
  pending?: boolean;
}

export interface PlusConfig {
  color: string;
  /** Itens do menu "+" (omitido quando o botão abre direto o modal) */
  items?: MenuEntry[];
  /** Ação executada direto ao clicar (sem menu) */
  directActionId?: string;
  title: string;
}

export interface TopbarConfig {
  mode: 'default' | 'detail';
  search: boolean;
  month: boolean;
  /** Pílula com switch ao lado do mês (ex.: "Faturas atuais", "Agrupar por dia") */
  toggle?: { id: string; label: string; pending?: boolean };
  /** Botões de ícone entre o mês e o "+" */
  extraButtons: TopbarButton[];
  plus?: PlusConfig;
  options?: MenuNode[];
  /** Título central (modo detalhe) */
  title?: string;
}

export interface TopbarContext {
  tab: string;
  txSubTab: TxSubTab;
  /** Cor do cartão aberto (modo detalhe) */
  cardColor?: string;
  /** No detalhe do cartão: usuário pode editar? */
  cardCanEdit?: boolean;
}

const BLUE = '#1877F2';
const RED = '#D94332';
const GREEN = '#109868';
const AMBER = '#F0B400';
const PURPLE = '#7C3AED';

const E_EXPENSE: MenuEntry = { id: 'new-expense', label: 'Despesa', icon: TrendingDown, iconColor: RED };
const E_CARD_EXPENSE: MenuEntry = {
  id: 'new-card-expense',
  label: 'Despesa cartão',
  icon: CardIcon,
  iconColor: PURPLE,
};
const E_INCOME: MenuEntry = { id: 'new-income', label: 'Receita', icon: TrendingUp, iconColor: GREEN };
const E_TRANSFER: MenuEntry = {
  id: 'new-transfer',
  label: 'Transferência',
  icon: ArrowLeftRight,
  iconColor: AMBER,
};

/** Ordem do Minhas Finanças: Despesa, Despesa cartão, Receita, Transferência */
const STANDARD_PLUS_ITEMS: MenuEntry[] = [E_EXPENSE, E_CARD_EXPENSE, E_INCOME, E_TRANSFER];

const CALCULATOR: MenuEntry = { id: 'calculator', label: 'Calculadora' };
const LEGEND: MenuEntry = { id: 'legend', label: 'Legenda' };

const TX_SORT: MenuEntry = {
  id: 'tx-sort',
  label: 'Ordenar',
  children: [
    { id: 'tx-sort-date-desc', label: 'Data (mais recentes)', checkbox: true },
    { id: 'tx-sort-date-asc', label: 'Data (mais antigas)', checkbox: true },
    { id: 'tx-sort-amount-desc', label: 'Maior valor', checkbox: true },
    { id: 'tx-sort-alpha', label: 'Descrição (A-Z)', checkbox: true },
  ],
};

const TX_EXPORT: MenuEntry = {
  id: 'tx-export',
  label: 'Exportar',
  children: [{ id: 'export-csv', label: 'Exportar CSV' }],
};

function getTransactionsConfig(sub: TxSubTab): TopbarConfig {
  const base = { mode: 'default' as const, search: true, month: true };

  if (sub === 'expense') {
    return {
      ...base,
      extraButtons: [],
      plus: { color: RED, title: 'Nova despesa', items: [E_EXPENSE, E_CARD_EXPENSE] },
      options: [
        { id: 'tx-filter', label: 'Filtrar' },
        { id: 'category-evolution', label: 'Evolução mensal' },
        TX_EXPORT,
        TX_SORT,
        { id: 'change-categories', label: 'Alterar categorias', pending: true },
        { id: 'statistics', label: 'Estatísticas', pending: true },
        LEGEND,
        CALCULATOR,
        { id: 'settings', label: 'Configurações' },
      ],
    };
  }

  if (sub === 'income') {
    return {
      ...base,
      extraButtons: [],
      // Receitas: o "+" abre direto o modal em Receita (sem menu)
      plus: { color: GREEN, title: 'Nova receita', directActionId: 'new-income' },
      options: [
        { id: 'tx-filter', label: 'Filtrar' },
        { id: 'category-evolution', label: 'Evolução mensal' },
        TX_EXPORT,
        TX_SORT,
        { id: 'change-categories', label: 'Alterar categorias', pending: true },
        LEGEND,
        CALCULATOR,
        { id: 'settings', label: 'Configurações' },
      ],
    };
  }

  if (sub === 'transfer') {
    return {
      ...base,
      extraButtons: [],
      // Transferências: o "+" abre direto o modal em Transferência (sem menu)
      plus: { color: AMBER, title: 'Nova transferência', directActionId: 'new-transfer' },
      options: [TX_EXPORT, TX_SORT, LEGEND, CALCULATOR],
    };
  }

  // Extrato
  return {
    ...base,
    extraButtons: [
      { id: 'statement-evolution', label: 'Evolução', icon: TrendingUp, pending: true },
    ],
    plus: { color: BLUE, title: 'Novo lançamento', items: STANDARD_PLUS_ITEMS },
    options: [
      TX_EXPORT,
      CALCULATOR,
      { id: 'configure-statement', label: 'Configurar extrato', pending: true },
    ],
  };
}

export function getTopbarConfig(ctx: TopbarContext): TopbarConfig {
  switch (ctx.tab) {
    case 'dashboard':
      return {
        mode: 'default',
        search: false, // no Minhas Finanças a busca do Resumo é um card da página
        month: true,
        extraButtons: [],
        plus: { color: BLUE, title: 'Novo lançamento', items: STANDARD_PLUS_ITEMS },
        options: [
          { id: 'privacy-mode', label: 'Modo privado', checkbox: true, pending: true },
          { id: 'balance-details', label: 'Detalhamento do saldo', pending: true },
          { id: 'balance-projection', label: 'Projeção de saldo', pending: true },
          { id: 'configure-balance', label: 'Configurar saldo', pending: true },
          { id: 'configure-summary', label: 'Configurar resumo', pending: true },
          CALCULATOR,
          { id: 'help', label: 'Ajuda', pending: true },
          { id: 'sync-status', label: 'Status Sync' },
        ],
      };

    case 'accounts':
      return {
        mode: 'default',
        search: true,
        month: true,
        extraButtons: [],
        plus: {
          color: BLUE,
          title: 'Novo lançamento',
          items: [
            ...STANDARD_PLUS_ITEMS,
            { id: 'new-account', label: 'Conta', icon: Landmark, iconColor: BLUE },
          ],
        },
        options: [
          { id: 'group-accounts', label: 'Criar grupo de contas' },
          { id: 'filter-investments', label: 'Filtrar contas para investimento' },
          { id: 'archived-accounts', label: 'Arquivadas' },
          {
            id: 'account-sort',
            label: 'Ordenar',
            children: [
              { id: 'sort-custom', label: 'Personalizada', checkbox: true },
              { id: 'sort-alpha', label: 'Alfabética (A-Z)', checkbox: true },
              { id: 'sort-highest', label: 'Maior saldo', checkbox: true },
              { id: 'sort-config', label: 'Configurar ordem...' },
            ],
          },
          { id: 'investment-evolution', label: 'Evolução mensal investimentos' },
          { id: 'category-evolution', label: 'Evolução mensal por categoria' },
          CALCULATOR,
          LEGEND,
          { id: 'overdraft', label: 'Considerar cheque especial', checkbox: true },
          { id: 'settings', label: 'Configurações' },
        ],
      };

    case 'transactions':
      return getTransactionsConfig(ctx.txSubTab);

    case 'cards':
      return {
        mode: 'default',
        search: false,
        month: true,
        toggle: { id: 'current-invoices', label: 'Faturas atuais', pending: true },
        extraButtons: [
          { id: 'cards-evolution', label: 'Evolução mensal', icon: TrendingUp, pending: true },
          { id: 'cards-invoice-history', label: 'Histórico de faturas', icon: History, pending: true },
        ],
        plus: {
          color: BLUE,
          title: 'Cartões',
          items: [
            { id: 'new-card', label: 'Cartão de Crédito', icon: CardIcon, iconColor: BLUE },
            { id: 'new-refund', label: 'Estorno', icon: RotateCcw, iconColor: GREEN },
            E_CARD_EXPENSE,
          ],
        },
        options: [
          { id: 'simple-list', label: 'Lista simples', checkbox: true, pending: true },
          { id: 'cards-sort', label: 'Ordenar', pending: true },
          { id: 'archived-cards', label: 'Arquivados', pending: true },
          { id: 'help', label: 'Ajuda', pending: true },
        ],
      };

    case 'card-detail':
      return {
        mode: 'detail',
        title: 'Detalhes do cartão',
        search: false,
        month: true,
        extraButtons: [],
        plus: {
          color: ctx.cardColor || GREEN,
          title: 'Novo lançamento no cartão',
          items: [
            { id: 'new-refund', label: 'Estorno', icon: RotateCcw, iconColor: GREEN },
            E_CARD_EXPENSE,
          ],
        },
        options: [
          { id: 'move-next-due', label: 'Mover para o próximo vencimento', pending: true },
          { id: 'adjust-invoice', label: 'Reajustar fatura' },
          { id: 'installment-invoice', label: 'Parcelar fatura' },
          { id: 'invoice-history', label: 'Histórico de faturas' },
          { id: 'associated-expenses', label: 'Despesas associadas', pending: true },
          CALCULATOR,
        ],
      };

    case 'calendar':
      return {
        mode: 'default',
        search: false,
        month: true,
        toggle: { id: 'calendar-group-day', label: 'Agrupar por dia' },
        extraButtons: [],
        // Calendário: a adição é pelo hover no número do dia
        options: [
          { id: 'calendar-reference', label: 'Data de referência' },
          'divider',
          { id: 'calendar-ignored', label: 'Considerar ignoradas nos totais', checkbox: true },
          { id: 'calendar-group-cards', label: 'Agrupar despesas cartão', checkbox: true },
        ],
      };

    case 'budgets':
      return {
        mode: 'default',
        search: false,
        month: true,
        extraButtons: [],
        plus: { color: BLUE, title: 'Novo lançamento', items: STANDARD_PLUS_ITEMS },
      };

    default:
      // categories, goals, approvals, settings: sem dependência de mês
      return {
        mode: 'default',
        search: false,
        month: false,
        extraButtons: [],
        plus: { color: BLUE, title: 'Novo lançamento', items: STANDARD_PLUS_ITEMS },
      };
  }
}
