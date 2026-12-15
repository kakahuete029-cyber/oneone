import type { CareerClub, CareerMatch } from '../../career/CareerState';
import { formatDateShortEs } from '../../career/CalendarEngine';
import { ClubBadge } from './ClubBadge';

export interface MatchCardProps {
  match: CareerMatch;
  homeClub: CareerClub;
  awayClub: CareerClub;
  actionLabel?: string;
  onAction?: () => void;
}

export function MatchCard({ match, homeClub, awayClub, actionLabel, onAction }: MatchCardProps) {
  return (
    <div className="rounded border border-slate-800 bg-[#131E31] p-3.5">
      <div className="mb-3 flex items-center justify-between text-[11px] font-bold text-slate-400">
        <span className="text-sky-400">{match.roundLabel}</span>
        <span className="tabular-nums">{formatDateShortEs(match.date)}</span>
      </div>

      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 text-center">
        <div className="flex flex-col items-center gap-1.5">
          <ClubBadge id={homeClub.id} primary={homeClub.primary} secondary={homeClub.secondary} />
          <span className="text-xs font-bold text-slate-100">{homeClub.name}</span>
        </div>

        <div className="rounded border border-slate-700/70 bg-[#0A111E] px-3 py-1.5 font-mono-num text-base font-extrabold text-white">
          {match.played ? `${match.homeGoals} - ${match.awayGoals}` : 'VS'}
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <ClubBadge id={awayClub.id} primary={awayClub.primary} secondary={awayClub.secondary} />
          <span className="text-xs font-bold text-slate-100">{awayClub.name}</span>
        </div>
      </div>

      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-3.5 w-full cursor-pointer rounded bg-[#10B981] px-3 py-2 text-xs font-extrabold text-slate-950 transition-colors hover:bg-[#22C55E]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
