import React from 'react';
import { CreditCard as CreditCardIcon } from 'lucide-react';
import { CreditCard } from '../../types/finance';

interface CardBrandLogoProps {
  brand: CreditCard['brand'];
  /** Tamanho (px) do lado maior da marca. */
  size?: number;
  className?: string;
}

/**
 * Marca da bandeira do cartão desenhada em SVG/CSS puro (sem imagens externas).
 * Mastercard = dois círculos sobrepostos; Visa/Elo/Amex = selo tipográfico.
 */
export function CardBrandLogo({ brand, size = 28, className = '' }: CardBrandLogoProps) {
  if (brand === 'Mastercard') {
    const r = size / 2;
    return (
      <svg
        width={size}
        height={r * 1.15}
        viewBox="0 0 40 24"
        className={`shrink-0 ${className}`}
        aria-label="Mastercard"
      >
        <circle cx="14" cy="12" r="10" fill="#F5A623" />
        <circle cx="26" cy="12" r="10" fill="#EB4D4B" fillOpacity="0.92" />
        <path
          d="M20 4.2a10 10 0 0 1 0 15.6 10 10 0 0 1 0-15.6z"
          fill="#F26B1D"
        />
      </svg>
    );
  }

  const badge: Record<string, { text: string; bg: string; fg: string }> = {
    Visa: { text: 'VISA', bg: '#1A3FA6', fg: '#FFFFFF' },
    Elo: { text: 'elo', bg: '#111827', fg: '#FFD400' },
    Amex: { text: 'AMEX', bg: '#2E77BC', fg: '#FFFFFF' },
    Hipercard: { text: 'HIPER', bg: '#C4121A', fg: '#FFFFFF' },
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
