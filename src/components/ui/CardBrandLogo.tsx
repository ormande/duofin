import React from 'react';
import { CreditCard as CreditCardIcon } from 'lucide-react';
import { CreditCard } from '../../types/finance';
import { getCardBrandLogo } from '../../lib/cardBrands';

interface CardBrandLogoProps {
  brand: CreditCard['brand'];
  /** Tamanho (px) do lado maior da marca. */
  size?: number;
  className?: string;
}

/**
 * Marca da bandeira do cartão (SVGs tratados em public/brands/).
 */
export function CardBrandLogo({ brand, size = 28, className = '' }: CardBrandLogoProps) {
  const flag = getCardBrandLogo(brand);
  if (flag) {
    return (
      <img
        src={flag.logo}
        alt={flag.label}
        draggable={false}
        className={`shrink-0 object-contain ${className}`}
        style={{ width: size, height: size * 0.62 }}
      />
    );
  }

  const badge: Record<string, { text: string; bg: string; fg: string }> = {
    Nubank: { text: 'nu', bg: '#820AD1', fg: '#FFFFFF' },
    Inter: { text: 'inter', bg: '#FF7A00', fg: '#FFFFFF' },
    C6: { text: 'C6', bg: '#242424', fg: '#E6E6E6' },
  };
  const b = badge[brand];

  if (!b) {
    return <CreditCardIcon size={size * 0.7} className={`text-slate-400 shrink-0 ${className}`} />;
  }

  return (
    <span
      className={`inline-flex items-center justify-center rounded-[4px] font-extrabold italic leading-none shrink-0 ${className}`}
      style={{
        backgroundColor: b.bg,
        color: b.fg,
        width: size,
        height: size * 0.62,
        fontSize: size * 0.3,
      }}
    >
      {b.text}
    </span>
  );
}
