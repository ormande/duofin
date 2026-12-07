import React from 'react';
import { Check } from 'lucide-react';

interface AppCheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  color?: string;
  size?: 'sm' | 'md';
  className?: string;
  labelClassName?: string;
}

/**
 * Checkbox nativa do sistema DuoFin (substitui o checkbox padrão do navegador)
 * com design arredondado, feedback tátil e proporções harmônicas.
 */
export function AppCheckbox({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  color = '#1877F2',
  size = 'md',
  className = '',
  labelClassName = '',
}: AppCheckboxProps) {
  const isSm = size === 'sm';

  return (
    <label
      className={`inline-flex ${description ? 'items-start' : 'items-center'} ${
        isSm ? 'gap-2.5' : 'gap-3'
      } cursor-pointer select-none transition-opacity ${
        disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''
      } ${className}`}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={checked}
        disabled={disabled}
        onClick={(e) => {
          e.preventDefault();
          if (!disabled) onChange(!checked);
        }}
        className={`${
          isSm ? 'w-[15px] h-[15px] rounded-[4px]' : 'w-5 h-5 rounded-md'
        } border flex items-center justify-center shrink-0 ${
          description ? 'mt-0.5' : ''
        } transition-all duration-150 cursor-pointer ${
          checked
            ? 'text-white border-transparent shadow-xs'
            : 'border-slate-300 dark:border-white/25 bg-white dark:bg-white/5 hover:border-slate-400 dark:hover:border-white/40'
        }`}
        style={checked ? { backgroundColor: color, borderColor: color } : undefined}
      >
        {checked && (
          <Check
            size={isSm ? 10 : 13}
            strokeWidth={isSm ? 3.5 : 3}
            className="text-white animate-scale-in"
          />
        )}
      </button>

      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <div
              className={
                labelClassName ||
                'text-xs font-medium text-slate-700 dark:text-slate-200 leading-none'
              }
            >
              {label}
            </div>
          )}
          {description && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-snug">
              {description}
            </div>
          )}
        </div>
      )}
    </label>
  );
}
