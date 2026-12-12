// Ordem dos cartões ("Ordenar"): pela posição salva; sem posição, mantém a ordem de cadastro.
import { CreditCard } from '../types/finance';

function sortBy<T>(items: T[], getCard: (item: T) => Pick<CreditCard, 'sortOrder'>): T[] {
  const key = (item: T, index: number) => getCard(item).sortOrder ?? (index + 1) * 1000 - 0.5;
  return items
    .map((item, index) => ({ item, index, k: key(item, index) }))
    .sort((a, b) => a.k - b.k || a.index - b.index)
    .map(({ item }) => item);
}

export function sortCards<T extends Pick<CreditCard, 'sortOrder'>>(cards: T[]): T[] {
  return sortBy(cards, (c) => c);
}

export function sortCardItems<T extends { card: Pick<CreditCard, 'sortOrder'> }>(items: T[]): T[] {
  return sortBy(items, (i) => i.card);
}
