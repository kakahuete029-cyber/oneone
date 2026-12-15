export interface ClubBadgeProps {
  id: string;
  primary: string;
  secondary: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ClubBadge({ id, primary, secondary, size = 'md' }: ClubBadgeProps) {
  const dims =
    size === 'sm'
      ? 'h-6 w-6 text-[9px] border'
      : size === 'lg'
        ? 'h-14 w-14 text-sm border-2'
        : 'h-9 w-9 text-[10px] border-2';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-white/40 font-black tracking-tight text-white shadow-md ${dims}`}
      style={{
        background: `linear-gradient(135deg, ${primary} 48%, ${secondary} 49%)`,
        textShadow: '0 1px 3px rgba(0,0,0,0.85)',
      }}
      aria-hidden="true"
    >
      {id}
    </span>
  );
}
