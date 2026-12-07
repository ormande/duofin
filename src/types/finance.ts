export type PersonRole = 'me' | 'partner';
export type OwnerScope = 'me' | 'partner' | 'both';
export type GlobalViewFilter = 'all' | 'me' | 'partner';

export interface CoupleMember {
  id: string;
  name: string;
  role: PersonRole;
  avatarColor: string;
  email: string;
  isRegistered?: boolean; // Se o membro já fez o cadastro individual dele
}

export type AccountType = 'checking' | 'savings' | 'cash' | 'investment';

/**
 * Categoria dinâmica de conta (contas_cat do Minhas Finanças):
 * Permite cadastros como Corrente, Poupança, Investimentos, Vale, Cripto, etc.
 */
export interface AccountCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  isInvestment?: boolean;
}

export interface BankAccount {
  id: string;
  name: string;
  type: AccountType;
  /** Vínculo com a Categoria de Conta personalizada (contas_cat). */
  accountCategoryId?: string;
  /** Saldo de abertura absoluto (antes de qualquer lançamento). Base do ledger mensal automático. */
  initialBalance: number;
  color: string;
  icon: string;
  owner: OwnerScope;
  includeInTotal: boolean;
  /** Ordem de exibição na aba Contas (menor = primeiro). */
  sortOrder: number;
  /** Conta padrão para novos lançamentos. */
  isDefault: boolean;
  /** Soft-archive estilo Minhas Finanças; null/undefined = ativa. */
  archivedAt?: string | null;
  /** Limite de cheque especial / limite contratado da conta (Fase D — Minhas Finanças). */
  overdraftLimit?: number;
  /** ID da conta mãe para agrupamento pai/filho (subcontas/caixinhas) (Fase D — Minhas Finanças). */
  parentAccountId?: string | null;
  /** Número da conta bancária. */
  accountNumber?: string;
  /** Dados adicionais / observações da conta. */
  additionalData?: string;
}

/**
 * Saldo inicial do mês (ledger). Quando isCustom=true, sobrescreve o cálculo
 * automático (abertura + efetivados anteriores ao mês) — usado por "Reajustar saldo".
 */
export interface AccountMonthBalance {
  accountId: string;
  month: string; // YYYY-MM
  initialBalance: number;
  isCustom: boolean;
}

export type CreditCardBrand = 'Visa' | 'Mastercard' | 'Elo' | 'Amex' | 'Hipercard' | 'Nubank' | 'Inter' | 'C6' | 'Outro';

export interface CreditCard {
  id: string;
  name: string;
  brand: CreditCardBrand;
  totalLimit: number;
  closingDay: number; // 1-31
  dueDay: number;     // 1-31
  defaultAccountId: string;
  color: string;
  icon: string;
  owner: OwnerScope;
  /** Fechamento dinâmico (acompanha o calendário do emissor). */
  dynamicClosing?: boolean;
  /** Vencimento em dias úteis. */
  dueOnBusinessDays?: boolean;
  /** Fechamento somente em dias úteis (fechamento_dias_uteis). */
  closingOnBusinessDays?: boolean;
  /** Fechamento N dias antes do vencimento (dias_fechamento do Minhas Finanças). */
  daysBeforeDueClosing?: number;
  /** Cartão principal (usado como padrão em novos lançamentos). */
  isMain?: boolean;
  /** Últimos 4 dígitos para identificação (num_cartao). */
  lastFourDigits?: string;
  /** Se true, vincula ações diretamente à conta bancária padrão sem perguntar (conta_vinculada). */
  isLinkedAccount?: boolean;
  /** Ordem de exibição visual configurável (sequence). */
  sortOrder?: number;
  /** Soft-archive / exclusão lógica. */
  archivedAt?: string | null;
}

/**
 * Ciclo Mensal da Fatura de Cartão (cartoes_credito_mes do Minhas Finanças):
 * Permite que um mês específico tenha limite customizado (ex: Natal), datas de
 * vencimento/fechamento alteradas ou controle de status de pagamento e carry-over de saldo.
 */
export type InvoiceStatus = 'open' | 'closed' | 'paid';

export interface CreditCardMonth {
  id: string;              // `${cardId}_${month}`
  cardId: string;
  month: string;           // YYYY-MM
  /** Limite customizado para o mês (ex: limite emergencial). Se ausente, usa totalLimit do cartão. */
  customLimit?: number;
  /** Fechamento e vencimento customizados para este mês específico. */
  customClosingDay?: number;
  customDueDay?: number;
  /** Status da fatura: aberta, fechada ou paga. */
  status: InvoiceStatus;
  /** Saldo remanescente devedor vindo de pagamentos parciais do mês anterior. */
  carryOverBalance?: number;
  /** Encargos/juros aplicados na rolagem de saldo ou parcelamento de fatura. */
  interestAmount?: number;
  /** Valor pago acumulado neste ciclo. */
  paidAmount?: number;
  /** Conta bancária que efetuou o pagamento. */
  paymentAccountId?: string;
  /** Data em que o pagamento foi registrado (YYYY-MM-DD). */
  paidDate?: string;
  /** Observações ou histórico de ajuste deste ciclo. */
  notes?: string;
}

export interface InvoicePayment {
  id: string;
  cardId: string;
  invoiceMonth: string; // 'YYYY-MM'
  amount: number;
  paidDate: string;     // 'YYYY-MM-DD'
  accountId: string;
  paidBy: PersonRole;
  paymentType?: 'full' | 'partial' | 'advance';
  notes?: string;
}

export type TransactionType = 'expense' | 'income' | 'transfer';
export type TransactionStatus = 'paid' | 'pending';
export type PaymentMethod = 'account' | 'credit_card';
export type ResponsibilityType = 'me' | 'partner' | 'split';
export type SplitMode = 'percentage' | 'manual';
export type RecurrenceType = 'single' | 'installment' | 'fixed';

export interface Category {
  id: string;
  name: string;
  type: 'expense' | 'income';
  icon: string;
  color: string;
  parentId?: string | null; // Subcategory points to parent Category id
}

export interface TagItem {
  id: string;
  name: string;
  color: string;
}

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: TransactionType;
  registrationDate: string; // YYYY-MM-DD (Data do registro / competência)
  dueDate: string;          // YYYY-MM-DD (Data do vencimento / caixa)
  paidDate?: string;        // YYYY-MM-DD
  status: TransactionStatus;
  paymentMethod: PaymentMethod;
  accountId?: string;
  destinationAccountId?: string; // For transfers
  cardId?: string;
  invoiceMonth?: string;         // YYYY-MM (Fatura do cartão onde cai a compra)
  invoiceSettlementId?: string;  // Pagamento que quitou esta compra pela fatura
  categoryId: string;
  subcategoryId?: string;
  tags: string[];                // Array of Tag IDs
  // Couple & Split logic
  responsibility: ResponsibilityType; // 'me' | 'partner' | 'split'
  paidBy: PersonRole;                 // Who actually paid/will pay the bill
  splitMode: SplitMode;               // 'percentage' | 'manual'
  mySharePercent: number;             // 0 - 100
  partnerSharePercent: number;        // 0 - 100
  myShareAmount: number;
  partnerShareAmount: number;
  // Recurrence / Installment logic
  recurrenceType: RecurrenceType;     // 'single' | 'installment' | 'fixed'
  seriesId?: string;                  // Shared ID for installments or fixed bills
  installmentNumber?: number;         // e.g. 1
  totalInstallments?: number;         // e.g. 10
  notes?: string;
  isRefund?: boolean;                 // Estorno no cartão
  isIgnored?: boolean;                // Ignorado nos totais / relatórios
  // Campos avançados de Cartão de Crédito (Padrão Minhas Finanças)
  refundedTransactionId?: string;     // id_despesa_estornada: vínculo do estorno com a despesa original
  isAdvancePayment?: boolean;         // adiantamento_fatura = 'S': amortização pré-fechamento
  consumesLimit?: boolean;            // limite_cartao = 'S': consome limite (default true)
  purchaseDate?: string;              // data_evento: data real da maquininha/online
}

export type BudgetScopeType = 'category' | 'tag' | 'card';

export interface Budget {
  id: string;
  name: string;
  scopeType: BudgetScopeType;
  targetId: string; // CategoryId, TagId, or CardId
  monthlyLimit: number;
  ownerFilter: GlobalViewFilter; // 'all' | 'me' | 'partner'
  alertPercent: number; // default 80
  color: string;
  icon: string;
}

export interface GoalContribution {
  id: string;
  date: string; // YYYY-MM-DD
  amount: number; // Positive for deposit, negative for withdrawal
  member: PersonRole;
  accountId?: string;
  notes?: string;
}

export interface FinancialGoal {
  id: string;
  name: string;
  targetAmount: number;
  initialAmount: number;
  deadline: string; // YYYY-MM-DD
  linkedAccountId?: string;
  icon: string;
  color: string;
  owner: OwnerScope;
  contributions: GoalContribution[];
}

export type MovementApprovalAction = 'create' | 'edit' | 'delete';
export type MovementApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface MovementApproval {
  id: string;
  action: MovementApprovalAction;
  targetType: 'transaction' | 'account' | 'card' | 'budget' | 'partner_join';
  requestedBy: PersonRole; // Quem solicitou a alteração
  createdAt: string;       // YYYY-MM-DD HH:mm
  status: MovementApprovalStatus;
  description: string;
  amount?: number;
  payload: any;            // Os dados a serem criados, alterados ou removidos
  originalPayload?: any;   // Dados antes da alteração (se for edit ou delete)
  reviewedAt?: string;
  reviewedBy?: PersonRole;
}

export interface RegisteredUserAccount {
  id: string;
  email: string;
  password: string;
  name: string;
  role: PersonRole;
  status: 'approved' | 'pending_approval' | 'rejected';
  requestedAt: string;
}

export interface WorkspaceData {
  roomToken?: string;
  registeredUsers?: RegisteredUserAccount[];
  members: CoupleMember[];
  accounts: BankAccount[];
  /** Ledger mensal de saldo inicial por conta (Fase A — padrão Minhas Finanças). */
  accountMonthBalances: AccountMonthBalance[];
  /** Categorias dinâmicas de contas (Fase C — padrão Minhas Finanças contas_cat). */
  accountCategories?: AccountCategory[];
  cards: CreditCard[];
  /** Ciclos mensais das faturas (cartoes_credito_mes — limites, status e carry-overs). */
  creditCardMonths?: CreditCardMonth[];
  invoicePayments: InvoicePayment[];
  categories: Category[];
  tags: TagItem[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: FinancialGoal[];
  approvals: MovementApproval[];
  updatedAt: string;
}

export type SeriesEditScope = 'only_this' | 'this_and_future';
export type SeriesDeleteScope = 'only_this' | 'this_and_future' | 'all_including_paid';
