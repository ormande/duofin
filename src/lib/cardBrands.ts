import type { CreditCard } from '../types/finance';

export interface CardBrandOption {
  value: CreditCard['brand'];
  label: string;
  /** SVG tratado em public/brands/ */
  logo: string;
}

/** Principais bandeiras de cartão aceitas no Brasil. */
export const CARD_BRANDS: CardBrandOption[] = [
  { value: 'Visa', label: 'Visa', logo: '/brands/visa.svg' },
  { value: 'Mastercard', label: 'Mastercard', logo: '/brands/mastercard.svg' },
  { value: 'Elo', label: 'Elo', logo: '/brands/elo.svg' },
  { value: 'Amex', label: 'American Express', logo: '/brands/amex.svg' },
  { value: 'Hipercard', label: 'Hipercard', logo: '/brands/hipercard.svg' },
];

export function getCardBrandLogo(brand: CreditCard['brand']): CardBrandOption | undefined {
  return CARD_BRANDS.find((b) => b.value === brand);
}
