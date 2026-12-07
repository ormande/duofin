import { createClient } from '@supabase/supabase-js';
import {
  MovementApproval,
  PersonRole,
  RegisteredUserAccount,
  WorkspaceData,
} from '../types/finance';
import { getInitialSeedData } from './seedData';

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://knwsmbnhcmgulzyfgwtu.supabase.co';
const SUPABASE_ANON_KEY =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtud3NtYm5oY21ndWx6eWZnd3R1Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI1OTY0NTEsImV4cCI6MjEwODE3MjQ1MX0.wGVbbn5bs_tdTo8YmM4iyVtLB5eU0Yz0dUArVZTMMU4';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

const LOCAL_STORAGE_KEY = 'financas_pro_casal_workspace_v1';
const LOCAL_USERS_KEY = 'financas_pro_casal_users_v1';
const WORKSPACE_ID = 'couple-shared-workspace';

export interface AppUserSession {
  id: string;
  email: string;
  name: string;
  role: PersonRole;
  syncMode: 'supabase' | 'hybrid';
  joinStatus?: 'approved' | 'pending_approval' | 'rejected';
}

export function generateRoomToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'DUO-';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

/**
 * Mescla de forma segura os dados locais e da nuvem para nunca perder contas, cartões,
 * transações ou usuários cadastrados entre celular e desktop.
 */
function mergeWorkspaceStates(
  cloud: WorkspaceData | null,
  local: WorkspaceData | null
): WorkspaceData {
  if (!cloud && !local) return getInitialSeedData();
  if (!cloud) return normalizeWorkspace(local!);
  if (!local || local.updatedAt === '1970-01-01T00:00:00.000Z') {
    return normalizeWorkspace(cloud);
  }

  const cloudTime = new Date(cloud.updatedAt || 0).getTime();
  const localTime = new Date(local.updatedAt || 0).getTime();
  const primary = cloudTime >= localTime ? cloud : local;
  const secondary = cloudTime >= localTime ? local : cloud;

  const mergeById = <T extends { id: string }>(arr1: T[] = [], arr2: T[] = []): T[] => {
    const map = new Map<string, T>();
    for (const item of arr2) map.set(item.id, item);
    for (const item of arr1) map.set(item.id, item);
    return Array.from(map.values());
  };

  // Se primary foi explicitamente zerado mais recentemente, respeita o estado mais novo,
  // mas preserva contas/cartões/transações se primary for um estado vazio acidental de navegador novo
  const primaryIsFreshEmptyBrowser =
    (primary.accounts?.length || 0) === 0 &&
    (primary.cards?.length || 0) === 0 &&
    (primary.transactions?.length || 0) === 0 &&
    ((secondary.accounts?.length || 0) > 0 ||
      (secondary.cards?.length || 0) > 0 ||
      (secondary.transactions?.length || 0) > 0);

  const base = primaryIsFreshEmptyBrowser ? secondary : primary;

  const mergedUsers = mergeById(
    primary.registeredUsers || [],
    secondary.registeredUsers || []
  );

  const mergedMembers = (base.members || getInitialSeedData().members).map((m) => {
    const otherM = secondary.members?.find((sm) => sm.role === m.role);
    if (!m.isRegistered && otherM?.isRegistered) return otherM;
    return m;
  });

  return normalizeWorkspace({
    ...base,
    roomToken: primary.roomToken || secondary.roomToken || '',
    registeredUsers: mergedUsers,
    members: mergedMembers,
    approvals: mergeById(primary.approvals || [], secondary.approvals || []),
    creditCardMonths: mergeById(primary.creditCardMonths || [], secondary.creditCardMonths || []),
  });
}

function normalizeWorkspace(ws: WorkspaceData): WorkspaceData {
  const seed = getInitialSeedData();
  const members = ws.members?.length === 2 ? ws.members : seed.members;
  const registeredUsers: RegisteredUserAccount[] = [...(ws.registeredUsers || [])];

  // Garante que membros já registrados no formato anterior estejam em registeredUsers
  for (const m of members) {
    if (m.isRegistered && m.email) {
      const normEmail = m.email.trim().toLowerCase();
      const exists = registeredUsers.some((u) => u.email.toLowerCase() === normEmail);
      if (!exists) {
        const localAcc = getLocalAccounts()[normEmail];
        registeredUsers.push({
          id: m.id || `usr-${m.role}`,
          email: normEmail,
          password: localAcc?.password || '',
          name: m.name,
          role: m.role,
          status: 'approved',
          requestedAt: ws.updatedAt || new Date().toISOString(),
        });
      }
    }
  }

  let roomToken = ws.roomToken || '';
  const isM1Reg = Boolean(members.find((m) => m.role === 'me')?.isRegistered);
  if (isM1Reg && !roomToken) {
    roomToken = generateRoomToken();
  }

  const rawAccounts = ws.accounts || [];
  const accounts = rawAccounts.map((acc, index) => {
    let accountCategoryId = acc.accountCategoryId;
    if (!accountCategoryId) {
      if (acc.type === 'savings') accountCategoryId = 'cat-acc-savings';
      else if (acc.type === 'investment') accountCategoryId = 'cat-acc-investment';
      else if (acc.type === 'cash') accountCategoryId = 'cat-acc-cash';
      else accountCategoryId = 'cat-acc-checking';
    }

    return {
      ...acc,
      accountCategoryId,
      sortOrder: typeof acc.sortOrder === 'number' ? acc.sortOrder : (index + 1) * 1000,
      isDefault: Boolean(acc.isDefault),
      archivedAt: acc.archivedAt ?? null,
      includeInTotal: acc.includeInTotal !== false,
      overdraftLimit: typeof acc.overdraftLimit === 'number' ? acc.overdraftLimit : 0,
      parentAccountId: acc.parentAccountId || null,
    };
  });

  return {
    ...seed,
    ...ws,
    roomToken,
    registeredUsers,
    members,
    accounts,
    accountMonthBalances: ws.accountMonthBalances || [],
    accountCategories: ws.accountCategories?.length
      ? ws.accountCategories
      : seed.accountCategories || [],
    cards: ws.cards || [],
    creditCardMonths: ws.creditCardMonths || [],
    invoicePayments: ws.invoicePayments || [],
    transactions: ws.transactions || [],
    budgets: ws.budgets || [],
    goals: ws.goals || [],
    approvals: ws.approvals || [],
    categories: ws.categories?.length ? ws.categories : seed.categories,
    tags: ws.tags?.length ? ws.tags : seed.tags,
  };
}

export async function loadWorkspaceFromCloudOrLocal(): Promise<{
  data: WorkspaceData;
  cloudConnected: boolean;
}> {
  let localData: WorkspaceData | null = null;
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (raw) {
      localData = JSON.parse(raw);
    }
  } catch (e) {
    console.warn('Erro ao ler cache local:', e);
  }

  try {
    const { data, error } = await supabase
      .from('couple_workspace_state')
      .select('payload, updated_at')
      .eq('id', WORKSPACE_ID)
      .maybeSingle();

    if (!error && data && data.payload) {
      const cloudPayload = data.payload as WorkspaceData;
      const merged = mergeWorkspaceStates(cloudPayload, localData);
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(merged));
      return { data: merged, cloudConnected: true };
    }

    if (!error) {
      const initial = normalizeWorkspace(localData || getInitialSeedData());
      await supabase.from('couple_workspace_state').upsert({
        id: WORKSPACE_ID,
        payload: initial,
        updated_at: new Date().toISOString(),
      });
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(initial));
      return { data: initial, cloudConnected: true };
    }
  } catch {
    // Offline fallback
  }

  const fallback = normalizeWorkspace(localData || getInitialSeedData());
  localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(fallback));
  return { data: fallback, cloudConnected: false };
}

export async function saveWorkspaceToCloudAndLocal(
  data: WorkspaceData
): Promise<boolean> {
  const stamped: WorkspaceData = {
    ...normalizeWorkspace(data),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(stamped));
  } catch (e) {
    console.error('Erro ao salvar localmente:', e);
  }

  try {
    const { error } = await supabase.from('couple_workspace_state').upsert({
      id: WORKSPACE_ID,
      payload: stamped,
      updated_at: stamped.updatedAt,
    });
    return !error;
  } catch {
    return false;
  }
}

/**
 * Autenticação Estrita com E-mail, Senha e Token da Sala do Casal:
 * - No LOGIN: NUNCA cria conta nova automaticamente. Se o e-mail não estiver cadastrado,
 *   informa ao usuário para se cadastrar. Se estiver cadastrado, entra exatamente no perfil existente.
 * - No CADASTRO:
 *   - 1º Parceiro: Cria a sala e gera o Token da Sala.
 *   - 2º Parceiro: Exige o Token da Sala criado pelo 1º parceiro e cria pedido de aprovação de entrada.
 */
export async function authenticateEmailPassword(
  mode: 'login' | 'register',
  email: string,
  password: string,
  name?: string,
  inputRoomToken?: string
): Promise<{
  session?: AppUserSession;
  updatedWorkspace?: WorkspaceData;
  error?: string;
}> {
  const normalizedEmail = email.trim().toLowerCase();
  const { data: currentWs } = await loadWorkspaceFromCloudOrLocal();
  const localUsers = getLocalAccounts();

  const registeredUsers = currentWs.registeredUsers || [];
  const existingUser = registeredUsers.find(
    (u) => u.email.toLowerCase() === normalizedEmail
  );
  const existingMember = currentWs.members.find(
    (m) => m.email && m.email.toLowerCase() === normalizedEmail
  );
  const localEntry = localUsers[normalizedEmail];

  // =========================================================================
  // MODO: LOGIN ESTRITO (Jamais cria conta nova se não existir)
  // =========================================================================
  if (mode === 'login') {
    if (!existingUser && !existingMember && !localEntry) {
      return {
        error:
          'Este e-mail não está cadastrado no sistema. Clique na aba "Cadastrar" para criar sua conta.',
      };
    }

    // Verifica senha localmente / no registro sincronizado da sala
    const storedPassword = existingUser?.password || localEntry?.password || '';
    if (storedPassword && storedPassword !== password) {
      return {
        error: 'Senha incorreta para este e-mail. Tente novamente.',
      };
    }

    // Se a senha não estava gravada no objeto (ex: migração de versão anterior), valida no Supabase Auth se disponível
    if (!storedPassword) {
      try {
        const { error: sbErr } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password,
        });
        if (sbErr && sbErr.message.toLowerCase().includes('invalid')) {
          return { error: 'E-mail ou senha incorretos.' };
        }
      } catch {
        // continua
      }
    }

    const resolvedRole: PersonRole =
      existingUser?.role || existingMember?.role || localEntry?.session.role || 'me';
    const resolvedName =
      existingUser?.name ||
      existingMember?.name ||
      localEntry?.session.name ||
      normalizedEmail.split('@')[0];
    const resolvedStatus =
      existingUser?.status ||
      (resolvedRole === 'partner' &&
      !currentWs.members.find((m) => m.role === 'partner')?.isRegistered
        ? 'pending_approval'
        : 'approved');

    const sessionObj: AppUserSession = {
      id: existingUser?.id || existingMember?.id || `usr-${resolvedRole}`,
      email: normalizedEmail,
      name: resolvedName,
      role: resolvedRole,
      syncMode: 'supabase',
      joinStatus: resolvedStatus,
    };

    // Garante que o usuário fique persistido em registeredUsers com a senha para login em qualquer dispositivo
    let nextWs = currentWs;
    if (!existingUser || !existingUser.password) {
      const updatedRegUsers: RegisteredUserAccount[] = [
        ...registeredUsers.filter((u) => u.email.toLowerCase() !== normalizedEmail),
        {
          id: sessionObj.id,
          email: normalizedEmail,
          password,
          name: resolvedName,
          role: resolvedRole,
          status: resolvedStatus,
          requestedAt: new Date().toISOString(),
        },
      ];
      nextWs = {
        ...currentWs,
        registeredUsers: updatedRegUsers,
      };
      await saveWorkspaceToCloudAndLocal(nextWs);
    }

    saveLocalAccount(normalizedEmail, password, sessionObj);
    return { session: sessionObj, updatedWorkspace: nextWs };
  }

  // =========================================================================
  // MODO: CADASTRO (Com Token da Sala para o 2º Parceiro)
  // =========================================================================
  if (existingUser || existingMember) {
    return {
      error:
        'Este e-mail já possui cadastro no sistema! Mude para a aba "Entrar" para fazer login.',
    };
  }

  const member1 = currentWs.members.find((m) => m.role === 'me') || currentWs.members[0];
  const member2 =
    currentWs.members.find((m) => m.role === 'partner') || currentWs.members[1];

  const isM1Registered = Boolean(member1?.isRegistered);
  const isM2Registered = Boolean(member2?.isRegistered);

  if (isM1Registered && isM2Registered) {
    return {
      error:
        'Os dois membros do casal já estão cadastrados nesta sala. Faça login com seu e-mail e senha.',
    };
  }

  // CASO 1: Primeiro Parceiro criando a Sala
  if (!isM1Registered) {
    const finalRoomToken =
      inputRoomToken && inputRoomToken.trim().length >= 4
        ? inputRoomToken.trim().toUpperCase()
        : currentWs.roomToken || generateRoomToken();

    const newUserId = 'member-me';
    const cleanName = (name || 'Membro 1').trim();

    const newUserAccount: RegisteredUserAccount = {
      id: newUserId,
      email: normalizedEmail,
      password,
      name: cleanName,
      role: 'me',
      status: 'approved',
      requestedAt: new Date().toISOString(),
    };

    const nextMembers = currentWs.members.map((m) =>
      m.role === 'me'
        ? {
            ...m,
            id: newUserId,
            name: cleanName,
            email: normalizedEmail,
            isRegistered: true,
          }
        : m
    );

    const nextWs: WorkspaceData = {
      ...currentWs,
      roomToken: finalRoomToken,
      registeredUsers: [...registeredUsers, newUserAccount],
      members: nextMembers,
    };

    try {
      await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: { data: { name: cleanName, role: 'me' } },
      });
    } catch {
      // ignore
    }

    await saveWorkspaceToCloudAndLocal(nextWs);

    const sessionObj: AppUserSession = {
      id: newUserId,
      email: normalizedEmail,
      name: cleanName,
      role: 'me',
      syncMode: 'supabase',
      joinStatus: 'approved',
    };
    saveLocalAccount(normalizedEmail, password, sessionObj);
    return { session: sessionObj, updatedWorkspace: nextWs };
  }

  // CASO 2: Segundo Parceiro entrando na Sala com o Token do 1º Parceiro
  const expectedToken = (currentWs.roomToken || '').trim().toUpperCase();
  const providedToken = (inputRoomToken || '').trim().toUpperCase();

  if (!providedToken || providedToken !== expectedToken) {
    return {
      error: `Token da sala inválido! Peça o código de convite correto para ${member1.name} (disponível no menu lateral dele).`,
    };
  }

  const newUserId = 'member-partner';
  const cleanName = (name || 'Membro 2').trim();

  const newUserAccount: RegisteredUserAccount = {
    id: newUserId,
    email: normalizedEmail,
    password,
    name: cleanName,
    role: 'partner',
    status: 'pending_approval',
    requestedAt: new Date().toISOString(),
  };

  // Cria solicitação de aprovação para o 1º parceiro aprovar a entrada na sala
  const joinApproval: MovementApproval = {
    id: `appr-join-${Date.now()}`,
    action: 'create',
    targetType: 'partner_join',
    requestedBy: 'partner',
    createdAt: new Date().toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }),
    status: 'pending',
    description: `Solicitação de Entrada na Sala: ${cleanName} (${normalizedEmail}) informou o Token correto e aguarda sua aprovação.`,
    payload: {
      userId: newUserId,
      name: cleanName,
      email: normalizedEmail,
      role: 'partner',
    },
  };

  const nextMembers = currentWs.members.map((m) =>
    m.role === 'partner'
      ? {
          ...m,
          id: newUserId,
          name: cleanName,
          email: normalizedEmail,
          isRegistered: false, // Só vira true quando o 1º parceiro aprovar!
        }
      : m
  );

  const nextWs: WorkspaceData = {
    ...currentWs,
    registeredUsers: [
      ...registeredUsers.filter((u) => u.role !== 'partner'),
      newUserAccount,
    ],
    members: nextMembers,
    approvals: [
      joinApproval,
      ...(currentWs.approvals || []).filter((a) => a.targetType !== 'partner_join'),
    ],
  };

  try {
    await supabase.auth.signUp({
      email: normalizedEmail,
      password,
      options: { data: { name: cleanName, role: 'partner' } },
    });
  } catch {
    // ignore
  }

  await saveWorkspaceToCloudAndLocal(nextWs);

  const sessionObj: AppUserSession = {
    id: newUserId,
    email: normalizedEmail,
    name: cleanName,
    role: 'partner',
    syncMode: 'supabase',
    joinStatus: 'pending_approval',
  };
  saveLocalAccount(normalizedEmail, password, sessionObj);
  return { session: sessionObj, updatedWorkspace: nextWs };
}

function getLocalAccounts(): Record<string, { password: string; session: AppUserSession }> {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveLocalAccount(email: string, password: string, session: AppUserSession) {
  try {
    const all = getLocalAccounts();
    all[email] = { password, session };
    localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(all));
  } catch {
    // ignore
  }
}
