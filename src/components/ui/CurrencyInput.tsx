import React, { useEffect, useState } from 'react';

interface CurrencyInputProps {
  value: number; // Valor em Reais (ex: 12.34)
  onChange: (value: number) => void;
  label?: string;
  required?: boolean;
  className?: string;
  accentTextClass?: string;
  autoFocus?: boolean;
  /** Variante sem caixa (linha limpa, estilo Minhas Finanças) */
  plain?: boolean;
  /** Variante sem caixa e alinhada à direita ("R$ 0,00"), usada em linhas de formulário. */
  bare?: boolean;
  /** Permite alternar o sinal sem liberar valores negativos nos demais campos. */
  allowNegative?: boolean;
  /** Oculta o botão ± dentro do campo (ex.: quando o sinal é ajustado na calculadora). */
  hideNegativeToggle?: boolean;
  /** Permite selecionar e substituir todo o valor com Ctrl+A ou toque longo. */
  allowSelection?: boolean;
}

/**
 * Campo monetário com máscara ATM brasileira (R$ 0,00) preenchido da direita para a esquerda.
 * Nunca exibe setas (spinners) e nunca permite digitar à frente dos zeros.
 */
export function CurrencyInput({
  value,
  onChange,
  label,
  required = false,
  className = '',
  accentTextClass = 'text-slate-900 dark:text-white',
  autoFocus = false,
  plain = false,
  bare = false,
  allowNegative = false,
  hideNegativeToggle = false,
  allowSelection = false,
}: CurrencyInputProps) {
  const [negativeDraft, setNegativeDraft] = useState(value < 0);

  useEffect(() => {
    if (value !== 0 || !allowNegative) setNegativeDraft(value < 0);
  }, [value, allowNegative]);

  const isNegative = allowNegative && (value < 0 || (value === 0 && negativeDraft));
  const cents = Math.round(Math.abs(Number.isFinite(value) ? value : 0) * 100);

  const formattedNumber = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
  const displayedNumber = `${isNegative ? '-' : ''}${formattedNumber}`;

  const setSignedAmount = (amount: number, negative: boolean) => {
    setNegativeDraft(negative);
    onChange(negative ? -amount : amount);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const negative = allowNegative && e.target.value.includes('-');
    const rawDigits = e.target.value.replace(/\D/g, '');
    if (!rawDigits) {
      setSignedAmount(0, negative);
      return;
    }
    // Limita a 12 dígitos para evitar overflow (até R$ 9.999.999.999,99)
    const clipped = rawDigits.slice(0, 12);
    const nextCents = parseInt(clipped, 10);
    setSignedAmount(nextCents / 100, negative);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!allowNegative || (e.key !== '-' && e.key !== '+')) return;
    e.preventDefault();
    setSignedAmount(Math.abs(value), e.key === '-');
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    if (allowSelection) return;
    const len = e.target.value.length;
    requestAnimationFrame(() => {
      try {
        e.target.setSelectionRange(len, len);
      } catch {
        // ignore
      }
    });
  };

  const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (allowSelection) return;
    const target = e.currentTarget;
    const len = target.value.length;
    try {
      target.setSelectionRange(len, len);
    } catch {
      // ignore
    }
  };

  if (bare) {
    return (
      <input
        type="text"
        inputMode="numeric"
        required={required}
        autoFocus={autoFocus}
        value={`R$ ${displayedNumber}`}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onClick={handleClick}
        className={`w-full bg-transparent border-0 outline-none text-base text-right ${accentTextClass} ${className}`}
      />
    );
  }

  return (
    <div>
      {label && (
        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">
          {label}
        </label>
      )}
      <div className="relative">
        <span className={`absolute ${plain ? 'left-0' : 'left-3.5'} top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 pointer-events-none`}>
          R$
        </span>
        {allowNegative && !hideNegativeToggle && (
          <button
            type="button"
            onClick={() => setSignedAmount(Math.abs(value), !isNegative)}
            aria-label={isNegative ? 'Tornar saldo positivo' : 'Tornar saldo negativo'}
            title={isNegative ? 'Tornar saldo positivo' : 'Tornar saldo negativo'}
            className={`absolute z-10 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full text-sm font-bold ${plain ? 'left-8' : 'left-10'} ${isNegative ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-200'}`}
          >
            ±
          </button>
        )}
        <input
          type="text"
          inputMode={allowNegative ? 'decimal' : 'numeric'}
          required={required}
          autoFocus={autoFocus}
          value={displayedNumber}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          onClick={handleClick}
          className={
            plain
              ? `w-full bg-transparent border-0 outline-none ${allowNegative && !hideNegativeToggle ? 'pl-16' : 'pl-8'} pr-1 py-1 text-xl font-extrabold text-left tracking-tight ${accentTextClass} ${className}`
              : `w-full mf-input rounded-2xl ${allowNegative && !hideNegativeToggle ? 'pl-16' : 'pl-10'} pr-4 py-2.5 text-base font-extrabold text-right tracking-tight ${accentTextClass} ${className}`
          }
        />
      </div>
    </div>
  );
}
