import { createClient } from '@supabase/supabase-js';
import { PersonRole, WorkspaceData } from '../types/finance';
import { getInitialSeedData } from './seedData';
import { reconcileInvoiceTransactionStatuses } from './financeUtils';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || 'https://knwsmbnhcmgulzyfgwtu.supabase.co';
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtud3NtYm5oY21ndWx6eWZnd3R1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTY0NTEsImV4cCI6MjEwODE3MjQ1MX0.wGVbbn5bs_tdTo8YmM4iyVtLB5eU0Yz0dUArVZTMMU4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export interface AppUserSession {
  id: string;
  email: string;
  name: string;
  role: PersonRole;
  syncMode: 'supabase';
  joinStatus?: 'approved' | 'pending_approval' | 'rejected';
}

export function generateRoomToken(): string {
  return '';
}

const cacheKey = (userId: string) => `duofin_personal_workspace_${userId}`;

export function sessionFromUser(user: {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}): AppUserSession {
  return {
    id: user.id,
    email: user.email || '',
    name: String(user.user_metadata?.name || user.email?.split('@')[0] || 'Usuário'),
    role: 'me',
    syncMode: 'supabase',
  };
}

/** Converte dados legados para uso individual sem descartar lançamentos. */
export function toPersonalWorkspace(input: WorkspaceData): WorkspaceData {
  const seed = getInitialSeedData();
  const paymentsById = new Map((input.invoicePayments || []).map((payment) => [payment.id, payment]));
  const transactions = (input.transactions || []).filter((transaction) => {
    if (!transaction.id.startsWith('tx-payinv-')) return true;
    const payment = paymentsById.get(transaction.id.replace(/^tx-payinv-/, 'invpay-'));
    // Remove apenas o débito gerado pelo app quando o pagamento original está presente.
    return !payment || transaction.accountId !== payment.accountId ||
      transaction.paidDate !== payment.paidDate ||
      Math.abs(transaction.amount - payment.amount) > 0.001;
  });
  return {
    ...seed,
    ...input,
    roomToken: '',
    registeredUsers: [],
    approvals: [],
    members: [{ ...seed.members[0], ...(input.members?.find((m) => m.role === 'me') || {}), role: 'me' }],
    accounts: (input.accounts || []).map((account) => ({ ...account, owner: 'me' })),
    cards: (input.cards || []).map((card) => ({ ...card, owner: 'me' })),
    transactions: reconcileInvoiceTransactionStatuses(transactions, input.invoicePayments || [], input.creditCardMonths || []).map((transaction) => ({
      ...transaction,
      responsibility: 'me',
      paidBy: 'me',
      splitMode: 'percentage',
      mySharePercent: 100,
      partnerSharePercent: 0,
      myShareAmount: transaction.amount,
      partnerShareAmount: 0,
    })),
    invoicePayments: (input.invoicePayments || []).map((payment) => ({ ...payment, paidBy: 'me' })),
    budgets: (input.budgets || []).map((budget) => ({ ...budget, ownerFilter: 'all' })),
    goals: (input.goals || []).map((goal) => ({
      ...goal,
      owner: 'me',
      contributions: (goal.contributions || []).map((item) => ({ ...item, member: 'me' })),
    })),
    accountMonthBalances: input.accountMonthBalances || [],
    accountCategories: input.accountCategories?.length ? input.accountCategories : seed.accountCategories,
    creditCardMonths: input.creditCardMonths || [],
    categories: input.categories?.length ? input.categories : seed.categories,
    tags: input.tags?.length ? input.tags : seed.tags,
  };
}

export async function loadWorkspaceFromCloudOrLocal(): Promise<{
  data: WorkspaceData;
  cloudConnected: boolean;
}> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { data: getInitialSeedData(), cloudConnected: false };
  const { data, error } = await supabase.from('user_workspaces')
    .select('payload, updated_at').eq('user_id', auth.user.id).maybeSingle();
  if (error) {
    const cached = localStorage.getItem(cacheKey(auth.user.id));
    return {
      data: cached ? toPersonalWorkspace(JSON.parse(cached)) : getInitialSeedData(),
      cloudConnected: false,
    };
  }
  if (data?.payload) {
    const workspace = toPersonalWorkspace(data.payload as WorkspaceData);
    const cached = localStorage.getItem(cacheKey(auth.user.id));
    if (cached) {
      const pending = toPersonalWorkspace(JSON.parse(cached));
      if (Date.parse(pending.updatedAt) > Date.parse(workspace.updatedAt)) {
        return { data: pending, cloudConnected: false };
      }
    }
    localStorage.setItem(cacheKey(auth.user.id), JSON.stringify(workspace));
    const originalTransactions = (data.payload as WorkspaceData).transactions || [];
    const reconciled = originalTransactions.length !== workspace.transactions.length ||
      workspace.transactions.some((tx) => {
        const original = originalTransactions.find((item) => item.id === tx.id);
        return original?.status !== tx.status || original?.invoiceSettlementId !== tx.invoiceSettlementId;
      });
    const cloudConnected = reconciled ? await saveWorkspaceToCloudAndLocal(workspace) : true;
    return { data: workspace, cloudConnected };
  }
  const cached = localStorage.getItem(cacheKey(auth.user.id));
  return {
    data: cached ? toPersonalWorkspace(JSON.parse(cached)) : getInitialSeedData(),
    cloudConnected: !cached,
  };
}

export async function saveWorkspaceToCloudAndLocal(data: WorkspaceData): Promise<boolean> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return false;
  const workspace = toPersonalWorkspace({ ...data, updatedAt: new Date().toISOString() });
  localStorage.setItem(cacheKey(auth.user.id), JSON.stringify(workspace));
  const { error } = await supabase.from('user_workspaces').upsert({
    user_id: auth.user.id,
    payload: workspace,
    updated_at: workspace.updatedAt,
  });
  if (error) {
    console.error('Erro ao salvar no Supabase:', error);
    return false;
  }
  return true;
}

export async function authenticateEmailPassword(
  mode: 'login' | 'register',
  email: string,
  password: string,
  name?: string
): Promise<{ session?: AppUserSession; error?: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  if (mode === 'register') {
    const { data, error } = await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { name: name?.trim() || normalizedEmail.split('@')[0] } },
    });
    if (error) return { error: error.message };
    if (!data.session || !data.user) {
      return { error: 'Cadastro iniciado. Confirme o e-mail recebido e depois faça login.' };
    }
    return { session: sessionFromUser(data.user) };
  }
  const { data, error } = await supabase.auth.signInWithPassword({ email: normalizedEmail, password });
  if (error || !data.user) return { error: 'E-mail ou senha inválidos no Supabase.' };
  return { session: sessionFromUser(data.user) };
}

export async function importLegacyBackup(file: File): Promise<WorkspaceData> {
  const raw = JSON.parse(await file.text());
  let workspace: WorkspaceData;
  if (raw?.format === 'duofin-personal-backup-v2') {
    workspace = raw.workspace as WorkspaceData;
  } else if (raw?.format === 'duofin-local-storage-backup-v1') {
    const workspaceText = raw.entries?.financas_pro_casal_workspace_v1;
    if (typeof workspaceText !== 'string') throw new Error('Backup sem dados financeiros.');
    workspace = JSON.parse(workspaceText) as WorkspaceData;
  } else {
    throw new Error('Formato de backup inválido.');
  }
  if (!workspace || !Array.isArray(workspace.accounts) || !Array.isArray(workspace.transactions)) {
    throw new Error('Dados financeiros inválidos no backup.');
  }
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error('Entre na sua conta antes de importar.');
  const { data: existing, error } = await supabase.from('user_workspaces')
    .select('user_id').eq('user_id', auth.user.id).maybeSingle();
  if (error) throw new Error(`Falha ao consultar o Supabase: ${error.message}`);
  if (existing) throw new Error('Esta conta já possui dados na nuvem. Importe apenas em uma conta vazia.');
  const personal = toPersonalWorkspace(workspace);
  const saved = await saveWorkspaceToCloudAndLocal(personal);
  if (!saved) throw new Error('Falha ao salvar o backup no Supabase. O arquivo original permanece intacto.');
  return personal;
}
