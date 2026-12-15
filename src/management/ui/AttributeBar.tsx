export interface AttributeBarProps {
  label: string;
  value: number;
  max?: number;
  compact?: boolean;
}

export function AttributeBar({ label, value, max = 99, compact = false }: AttributeBarProps) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  const tone =
    value >= 80
      ? 'bg-emerald-400 text-emerald-400'
      : value >= 65
        ? 'bg-sky-400 text-sky-400'
        : value >= 50
          ? 'bg-amber-400 text-amber-400'
          : 'bg-rose-400 text-rose-400';

  const [barBg, textCol] = tone.split(' ');

  return (
    <div className={compact ? 'space-y-0.5' : 'space-y-1'}>
      <div className="flex items-center justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className={`font-mono-num font-bold ${textCol}`}>{Math.round(value)}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-sm bg-[#131E31]">
        <div
          className={`h-full transition-all duration-200 ${barBg}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
