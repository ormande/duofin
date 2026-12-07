import React from 'react';

interface AppSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  color?: string;
  className?: string;
}

/**
 * Switch nativo do sistema DuoFin (estilo Material 3 / iOS), com transição suave e cantos arredondados.
 */
export function AppSwitch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  color = '#1877F2',
  className = '',
}: AppSwitchProps) {
  return (
    <div
      className={`flex items-center justify-between gap-3 select-none ${
        disabled ? 'opacity-40 cursor-not-allowed pointer-events-none' : ''
      } ${className}`}
    >
      {(label || description) && (
        <div className="min-w-0 flex-1">
          {label && (
            <div className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-200">
              {label}
            </div>
          )}
          {description && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {description}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative w-11 h-6 rounded-full transition-colors shrink-0 cursor-pointer ${
          checked ? '' : 'bg-slate-300 dark:bg-slate-600'
        }`}
        style={checked ? { backgroundColor: color } : undefined}
      >
        <span
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform duration-200 ease-out ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
