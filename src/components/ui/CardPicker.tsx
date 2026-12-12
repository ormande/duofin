import { Pop } from '../../lib/motion';
import { useState } from 'react';
import { Check, ChevronDown, CreditCard as CreditCardIcon } from 'lucide-react';
import { CreditCard } from '../../types/finance';
import { getBankLogoByIcon } from '../../lib/bankLogos';
import { CardBrandLogo } from './CardBrandLogo';

/** Logo do emissor (ou bandeira, quando o cartão não tem banco escolhido). */
export function CardIssuerLogo({ card, size = 36 }: { card: CreditCard; size?: number }) {
  const bank = getBankLogoByIcon(card.icon);
  if (bank) {
    return (
      <span
        className="rounded-full flex items-center justify-center shrink-0 overflow-hidden"
        style={{ backgroundColor: bank.badgeBg, width: size, height: size }}
      >
        <img
          src={bank.logo}
          alt={bank.name}
          draggable={false}
          className={bank.fullBleed ? 'w-full h-full object-cover' : 'w-full h-full object-contain p-1.5'}
        />
      </span>
    );
  }
  return (
    <span
      className="rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <CardBrandLogo brand={card.brand} size={Math.round(size * 0.6)} />
    </span>
  );
}

/** Ícone padrão da opção "Todos os cartões". */
export function AllCardsIcon({ size = 36 }: { size?: number }) {
  return (
    <span
      className="mf-icon rounded-full bg-[#1877F2] text-white flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <CreditCardIcon size={Math.round(size * 0.5)} />
    </span>
  );
}

interface CardPickerProps {
  cards: CreditCard[];
  /** null = "Todos os cartões". */
  value: CreditCard | null;
  onChange: (card: CreditCard | null) => void;
}

/** Linha "Cartão de Crédito" com troca de cartão (estilo Minhas Finanças). */
export function CardPicker({ cards, value, onChange }: CardPickerProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <div className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">Cartão de crédito</div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center gap-3 py-1.5 text-left cursor-pointer"
      >
        {value ? <CardIssuerLogo card={value} size={34} /> : <AllCardsIcon size={34} />}
        <span className="flex-1 min-w-0 text-sm font-semibold text-slate-900 dark:text-white truncate">
          {value ? value.name : 'Todos os cartões'}
        </span>
        <ChevronDown size={16} className="text-slate-400 shrink-0" />
      </button>
      {open && (
        <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
      )}
      <Pop open={open} origin="top center" className="absolute left-0 right-0 top-full mt-1 z-50 rounded-2xl bg-white dark:bg-[var(--bg-elevated)] border border-slate-200 dark:border-white/15 shadow-2xl p-1.5 max-h-72 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer text-left"
            >
              <AllCardsIcon size={28} />
              <span className="flex-1 min-w-0 text-sm font-semibold text-slate-800 dark:text-slate-100 truncate">Todos os cartões</span>
              {value === null && <Check size={15} className="text-[#1877F2] shrink-0" />}
            </button>
            {cards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onChange(c);
                  setOpen(false);
                }}
                className="w-full px-2.5 py-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 flex items-center gap-2.5 cursor-pointer text-left"
              >
                <CardIssuerLogo card={c} size={28} />
                <span className="flex-1 min-w-0 text-sm text-slate-800 dark:text-slate-100 truncate">{c.name}</span>
                {c.id === value?.id && <Check size={15} className="text-[#1877F2] shrink-0" />}
              </button>
            ))}
          </Pop>
    </div>
  );
}

/** Barra "‹ 2026 ›" de troca de ano. */
export function YearStepper({ year, onChange }: { year: number; onChange: (year: number) => void }) {
  const btn =
    'w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 cursor-pointer transition';
  return (
    <div className="flex items-center justify-center gap-6 rounded-full bg-slate-100 dark:bg-black/20 py-1.5">
      <button type="button" className={btn} onClick={() => onChange(year - 1)} title="Ano anterior">
        <ChevronDown size={18} className="rotate-90" />
      </button>
      <span className="text-sm font-bold text-slate-900 dark:text-white tabular-nums w-12 text-center">{year}</span>
      <button type="button" className={btn} onClick={() => onChange(year + 1)} title="Próximo ano">
        <ChevronDown size={18} className="-rotate-90" />
      </button>
    </div>
  );
}
