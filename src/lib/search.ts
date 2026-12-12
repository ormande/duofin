/**
 * Busca do app: ignora acentos, maiúsculas e espaços extras.
 * "acai" encontra "Açaí"; "mercado pao" encontra "Pão de Açúcar - Mercado".
 */

/** Texto sem acentos, em minúsculas e com espaços simples. */
export function normalizeSearch(text: string | null | undefined): string {
  return (text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Formas de escrever um valor que a busca reconhece: 1500, 1500,00, 1.500,00 e 1500.00. */
export function amountSearchText(amount: number | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '';
  const abs = Math.abs(amount);
  const fixed = abs.toFixed(2);
  const br = abs.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const plain = Number.isInteger(abs) ? String(abs) : '';
  return [plain, fixed, fixed.replace('.', ','), br].filter(Boolean).join(' ');
}

/**
 * True quando todas as palavras da busca aparecem em algum dos campos (em qualquer ordem).
 * Busca vazia encontra tudo.
 */
export function matchesSearch(query: string, ...fields: Array<string | number | null | undefined>): boolean {
  const words = normalizeSearch(query).split(' ').filter(Boolean);
  if (words.length === 0) return true;
  const haystack = normalizeSearch(
    fields
      .map((f) => (typeof f === 'number' ? amountSearchText(f) : f || ''))
      .join(' \u0001 ')
  );
  return words.every((w) => haystack.includes(w));
}

type SearchWorkspace = {
  categories: Array<{ id: string; name: string }>;
  accounts: Array<{ id: string; name: string }>;
  cards: Array<{ id: string; name: string }>;
  tags?: Array<{ id: string; name: string }>;
};
type SearchableTx = {
  description: string;
  notes?: string;
  amount: number;
  categoryId?: string;
  subcategoryId?: string;
  accountId?: string;
  destinationAccountId?: string;
  cardId?: string;
  tags?: string[];
};

/** Campos de um lançamento que a busca olha: descrição, observações, categoria, conta, cartão, tags e valor. */
export function transactionSearchFields(tx: SearchableTx, ws: SearchWorkspace): Array<string | number | undefined> {
  const name = (list: Array<{ id: string; name: string }> | undefined, id?: string) =>
    id ? list?.find((i) => i.id === id)?.name : undefined;
  return [
    tx.description,
    tx.notes,
    name(ws.categories, tx.categoryId),
    name(ws.categories, tx.subcategoryId),
    name(ws.accounts, tx.accountId),
    name(ws.accounts, tx.destinationAccountId),
    name(ws.cards, tx.cardId),
    ...(tx.tags || []).map((id) => name(ws.tags, id)),
    tx.amount,
  ];
}

/** Atalho: o lançamento combina com a busca? */
export function transactionMatchesSearch(query: string, tx: SearchableTx, ws: SearchWorkspace): boolean {
  return matchesSearch(query, ...transactionSearchFields(tx, ws));
}
