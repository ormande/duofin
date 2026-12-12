interface UsageBarProps {
  percent: number;
  color: string;
  variant: 'card' | 'dashboard';
}

export function UsageBar({ percent, color, variant }: UsageBarProps) {
  const fillPercent = variant === 'card'
    ? Math.min(100, Math.max(percent, percent > 0 ? 3 : 0))
    : Math.min(100, Math.max(0, percent));

  return (
    <div
      className={
        variant === 'card'
          ? 'mt-3 relative h-[1.125rem] rounded-full bg-slate-200/75 dark:bg-white/10 overflow-hidden flex items-center'
          : 'w-full h-3.5 rounded-full progress-track overflow-hidden relative flex items-center'
      }
    >
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-all duration-300"
        style={{ width: `${fillPercent}%`, backgroundColor: color }}
      />
      <span
        className={
          variant === 'card'
            ? 'relative z-10 ml-auto mr-0.5 px-1.5 py-[1px] rounded-full bg-white/85 dark:bg-slate-900/75 text-slate-800 dark:text-slate-100 text-[0.65rem] font-bold leading-none tabular-nums shadow-xs'
            : 'relative z-10 ml-auto mr-0.5 px-1.5 py-[1px] rounded-full bg-white/85 dark:bg-slate-900/75 text-slate-800 dark:text-slate-100 text-[0.6rem] font-bold leading-none tabular-nums'
        }
      >
        {Math.round(percent)}%
      </span>
    </div>
  );
}
