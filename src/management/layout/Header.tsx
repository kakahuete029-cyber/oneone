import { ArrowLeft, ArrowRight, Calendar, Menu, Play, Swords } from 'lucide-react';
import type { CareerClub, CareerMatch, CareerState } from '../../career/CareerState';
import { formatDateShortEs } from '../../career/CalendarEngine';
import { ClubBadge } from '../ui/ClubBadge';
import { GlobalSearch } from './GlobalSearch';
import { Notifications } from './Notifications';
import { SCREEN_LABELS, type CareerScreenId } from './Sidebar';

export interface HeaderProps {
  state: CareerState;
  userClub: CareerClub;
  activeScreen: CareerScreenId;
  hasMatchToday: boolean;
  nextMatch?: CareerMatch | null;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onBack?: () => void;
  onForward?: () => void;
  onToggleMobileMenu: () => void;
  onContinue: () => void;
  onSelectPlayer: (playerId: string) => void;
  onOpenCompetitions: () => void;
  onOpenInbox: () => void;
  onOpenMatchCenter: () => void;
}

export function Header({
  state,
  userClub,
  activeScreen,
  hasMatchToday,
  nextMatch,
  canGoBack = false,
  canGoForward = false,
  onBack,
  onForward,
  onToggleMobileMenu,
  onContinue,
  onSelectPlayer,
  onOpenCompetitions,
  onOpenInbox,
  onOpenMatchCenter,
}: HeaderProps) {
  const opponentId = nextMatch
    ? nextMatch.homeClubId === userClub.id
      ? nextMatch.awayClubId
      : nextMatch.homeClubId
    : null;
  const opponent = opponentId ? state.clubs.find((c) => c.id === opponentId) : null;

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0A111E] px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMobileMenu}
          aria-label="Abrir navegación"
          className="inline-flex cursor-pointer items-center justify-center rounded border border-slate-700/70 bg-[#131E31] p-1.5 text-slate-100 lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="hidden items-center gap-1 sm:flex">
          <button
            type="button"
            disabled={!canGoBack}
            onClick={onBack}
            aria-label="Pantalla anterior"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-800 bg-[#111A2C] text-slate-300 transition-colors hover:bg-[#19273F] hover:text-white disabled:cursor-default disabled:opacity-35"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={onForward}
            aria-label="Pantalla siguiente"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border border-slate-800 bg-[#111A2C] text-slate-300 transition-colors hover:bg-[#19273F] hover:text-white disabled:cursor-default disabled:opacity-35"
          >
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex min-w-0 items-center gap-2 rounded border border-slate-800 bg-[#0F182A] px-2.5 py-1">
          <ClubBadge
            id={userClub.id}
            primary={userClub.primary}
            secondary={userClub.secondary}
            size="sm"
          />
          <div className="min-w-0 leading-tight">
            <div className="truncate text-xs font-extrabold tracking-wide text-slate-100">
              {userClub.name.toUpperCase()}
            </div>
            <div className="hidden truncate text-[10px] font-medium text-slate-400 md:block">
              {state.managerName || 'Entrenador'} · {SCREEN_LABELS[activeScreen]}
            </div>
          </div>
        </div>

        <div className="hidden items-center gap-1.5 rounded border border-slate-800/80 bg-[#111B2E] px-2.5 py-1 text-[11px] font-semibold text-sky-300 xl:flex">
          <Calendar className="h-3.5 w-3.5 text-sky-400" />
          <span className="tabular-nums whitespace-nowrap">{formatDateShortEs(state.currentDate)}</span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300 tabular-nums whitespace-nowrap">{state.seasonLabel}</span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {nextMatch && opponent && (
          <button
            type="button"
            onClick={onOpenMatchCenter}
            title="Ir al centro de partidos"
            className="hidden cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-[#111B2E] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-emerald-500/40 hover:bg-[#17253D] lg:inline-flex"
          >
            <Swords className="h-3.5 w-3.5 text-emerald-400" />
            <span className="whitespace-nowrap text-slate-400">Próx:</span>
            <span className="max-w-28 truncate font-bold text-white">{opponent.name}</span>
          </button>
        )}

        <div className="hidden sm:block">
          <GlobalSearch
            state={state}
            onSelectPlayer={onSelectPlayer}
            onNavigateClub={onOpenCompetitions}
          />
        </div>

        <Notifications state={state} onOpenInbox={onOpenInbox} />

        <button
          type="button"
          onClick={onContinue}
          title={hasMatchToday ? 'Ir al partido de hoy' : 'Avanzar 1 día'}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded px-2.5 py-1.5 text-[11px] font-extrabold tracking-wide whitespace-nowrap transition-colors sm:px-3.5 sm:text-xs ${
            hasMatchToday
              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              : 'bg-[#10B981] text-slate-950 hover:bg-[#22C55E]'
          }`}
        >
          <span>{hasMatchToday ? 'DÍA DE PARTIDO' : 'SIGUIENTE DÍA'}</span>
          <Play className="h-3.5 w-3.5 fill-current" />
        </button>
      </div>
    </header>
  );
}
