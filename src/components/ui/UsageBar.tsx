import { useLayoutEffect, useRef, useState } from 'react';

interface UsageBarProps {
  percent: number;
  color: string;
  variant: 'card' | 'dashboard';
}

export function UsageBar({ percent, color, variant }: UsageBarProps) {
  const fillRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [labelCovered, setLabelCovered] = useState(false);
  const fillPercent = variant === 'card'
    ? Math.min(100, Math.max(percent, percent > 0 ? 3 : 0))
    : Math.min(100, Math.max(0, percent));

  useLayoutEffect(() => {
    const fill = fillRef.current;
    const label = labelRef.current;
    if (!fill || !label) return;

    const measure = () => {
      const fillBounds = fill.getBoundingClientRect();
      const labelBounds = label.getBoundingClientRect();
      setLabelCovered(
        fillBounds.width > 0 &&
        fillBounds.left <= labelBounds.left &&
        fillBounds.right >= labelBounds.right - 0.5
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(fill);
    observer.observe(label);
    return () => observer.disconnect();
  }, [fillPercent, variant]);

  return (
    <div className={variant === 'card'
      ? 'mt-3 relative h-5 rounded-full bg-slate-100 dark:bg-white/10 overflow-hidden'
      : 'w-full h-3.5 rounded-full progress-track overflow-hidden relative flex items-center'}>
      <div ref={fillRef}
        className={variant === 'card'
          ? 'absolute inset-y-0 left-0 rounded-full transition-all duration-300'
          : 'h-full rounded-full transition-all'}
        style={{ width: `${fillPercent}%`, backgroundColor: color }}
      />
      <span ref={labelRef} className={`${variant === 'card'
        ? 'absolute right-3 inset-y-0 flex items-center text-[11px] font-medium'
        : 'absolute right-2 text-[9px] font-extrabold'} ${labelCovered
          ? 'progress-value-on-fill'
          : variant === 'card'
            ? 'text-slate-500 dark:text-slate-300'
            : 'text-slate-700 dark:text-slate-200'}`}>
        {Math.round(percent)}%
      </span>
    </div>
  );
}
