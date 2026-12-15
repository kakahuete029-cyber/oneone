import type { PersistentPlayer } from '../../data/players';
import { calculateAge } from '../../career/PlayerAging';

export interface PlayerCardProps {
  player: PersistentPlayer;
  currentDate: string;
  knowledge?: number;
  onSelect?: (player: PersistentPlayer) => void;
}

export function PlayerCard({ player, currentDate, knowledge = 100, onSelect }: PlayerCardProps) {
  const age = calculateAge(player.birthDate, currentDate);
  const ovrLabel = knowledge >= 70 ? String(player.overall) : `${Math.max(40, player.overall - 4)}-${Math.min(99, player.overall + 4)}`;

  return (
    <button
      type="button"
      onClick={onSelect ? () => onSelect(player) : undefined}
      className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#15243A] p-3 text-left transition-colors hover:border-[#68A9FF]/50 hover:bg-[#203650]"
    >
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="rounded bg-[#203650] px-1.5 py-0.5 text-[10px] font-black text-[#68A9FF]">
            {player.primaryPosition}
          </span>
          <span className="truncate text-sm font-bold text-[#EDF3FC]">
            {player.displayName}
          </span>
          {player.injuredUntil && (
            <span className="rounded bg-[#EE6079]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#EE6079]">
              LES
            </span>
          )}
        </div>
        <div className="mt-1 text-[11px] text-[#93A8C2]">
          {age} años · {player.nationality} · Valor {(player.marketValue / 1_000_000).toFixed(1)} M€
        </div>
      </div>

      <div className="shrink-0 text-right">
        <div className="text-lg font-black tabular-nums text-[#43D9A3]">{ovrLabel}</div>
        <div className="text-[10px] text-[#93A8C2]">MED</div>
      </div>
    </button>
  );
}
