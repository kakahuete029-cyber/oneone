import { Calendar, Play, ShieldAlert, TrendingUp } from 'lucide-react';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { getNextUserMatch, getTodaysUserMatch } from '../../career/CareerEngine';
import { formatDateShortEs } from '../../career/CalendarEngine';
import { computeLeagueTable } from '../../career/CompetitionEngine';
import { clubWeeklyWageBill } from '../../career/FinanceEngine';
import type { CareerScreenId } from '../layout/Sidebar';
import { ClubBadge } from '../ui/ClubBadge';
import { MatchCard } from '../ui/MatchCard';

export interface DashboardProps {
  state: CareerState;
  userClub: CareerClub;
  onNavigate: (screen: CareerScreenId) => void;
  onContinue?: () => void;
}

export function Dashboard({ state, userClub, onNavigate, onContinue }: DashboardProps) {
  const todaysMatch = getTodaysUserMatch(state);
  const nextMatch = todaysMatch ?? getNextUserMatch(state);
  const compId = userClub.division === 1 ? 'PD1' : 'PD2';
  const table = computeLeagueTable(state.clubs, state.matches, compId, state.season);
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  const userRankIdx = table.findIndex((r) => r.clubId === userClub.id);
  const userRow = userRankIdx >= 0 ? table[userRankIdx] : null;
  const userPos = userRankIdx >= 0 ? userRankIdx + 1 : '-';

  const squad = state.players.filter((p) => p.clubId === userClub.id);
  const avgFitness = Math.round(
    (squad.reduce((s, p) => s + p.fitness, 0) / Math.max(1, squad.length)) * 100
  );
  const avgMorale = Math.round(
    squad.reduce((s, p) => s + p.morale, 0) / Math.max(1, squad.length)
  );
  const injuredPlayers = squad.filter((p) => p.injuredUntil && p.injuredUntil > state.currentDate);
  const suspendedPlayers = squad.filter((p) => p.suspendedMatches > 0);
  const weeklyWages = clubWeeklyWageBill(state, userClub.id);

  // Recent 5 played matches of user club
  const recentMatches = state.matches
    .filter(
      (m) => m.played && (m.homeClubId === userClub.id || m.awayClubId === userClub.id)
    )
    .slice(-5);

  const topNews = state.news.slice(0, 4);
  const latestInbox = state.inbox.filter((m) => !m.archived).slice(0, 4);

  const confidenceColor =
    userClub.boardConfidence >= 70
      ? 'bg-emerald-400 text-emerald-400'
      : userClub.boardConfidence >= 45
        ? 'bg-amber-400 text-amber-400'
        : 'bg-rose-400 text-rose-400';
  const [confBg, confText] = confidenceColor.split(' ');

  return (
    <div className="space-y-4">
      {/* Manager & Club Command Header */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-800 bg-[#0D1524] p-4">
        <div className="flex items-center gap-3.5">
          <ClubBadge
            id={userClub.id}
            primary={userClub.primary}
            secondary={userClub.secondary}
            size="lg"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
                {userClub.name}
              </h1>
              <span className="rounded border border-slate-700 bg-[#131E31] px-2 py-0.5 font-mono-num text-[11px] font-bold text-emerald-400">
                #{userPos} · {userClub.division}ª Div
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-400">
              Entrenador: <strong className="text-slate-200">{state.managerName}</strong> ·{' '}
              {state.seasonLabel} ·{' '}
              <span className="tabular-nums text-sky-400">{formatDateShortEs(state.currentDate)}</span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="rounded border border-slate-800 bg-[#131E31] px-3 py-1.5 text-right">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Presupuesto fichajes
            </div>
            <div className="font-mono-num text-sm font-extrabold text-emerald-400">
              {(userClub.transferBudget / 1_000_000).toFixed(2)} M€
            </div>
          </div>

          {onContinue && (
            <button
              type="button"
              onClick={onContinue}
              className={`inline-flex cursor-pointer items-center gap-2 rounded px-4 py-2.5 text-xs font-extrabold tracking-wide whitespace-nowrap transition-colors ${
                todaysMatch
                  ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                  : 'bg-[#10B981] text-slate-950 hover:bg-[#22C55E]'
              }`}
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>{todaysMatch ? 'JUGAR PARTIDO DE HOY' : 'AVANZAR AL SIGUIENTE DÍA'}</span>
            </button>
          )}
        </div>
      </section>

      {/* Main 3-column Manager Command Grid */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Next Match & Recent Form */}
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Próximo partido
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('tactics')}
              className="cursor-pointer text-xs font-bold text-sky-400 hover:underline"
            >
              Pizarra táctica
            </button>
          </div>

          {nextMatch ? (
            <MatchCard
              match={nextMatch}
              homeClub={clubMap.get(nextMatch.homeClubId)!}
              awayClub={clubMap.get(nextMatch.awayClubId)!}
              actionLabel={todaysMatch ? 'Ir a previa / Jugar 2D →' : 'Centro de partidos →'}
              onAction={() => onNavigate('matchCenter')}
            />
          ) : (
            <div className="rounded border border-slate-800 bg-[#131E31] p-5 text-center text-xs text-slate-400">
              Sin partidos pendientes esta temporada. Avanza de fecha para cerrar el curso.
            </div>
          )}

          <div className="mt-3.5 border-t border-slate-800/80 pt-3">
            <div className="mb-2 flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Últimos resultados
              </span>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                className="cursor-pointer font-semibold text-sky-400 hover:underline"
              >
                Calendario
              </button>
            </div>
            {recentMatches.length === 0 ? (
              <div className="text-xs text-slate-500">Sin encuentros disputados todavía.</div>
            ) : (
              <div className="space-y-1">
                {recentMatches.map((m) => {
                  const isHome = m.homeClubId === userClub.id;
                  const gf = isHome ? m.homeGoals : m.awayGoals;
                  const ga = isHome ? m.awayGoals : m.homeGoals;
                  const opp = clubMap.get(isHome ? m.awayClubId : m.homeClubId);
                  const res = gf > ga ? 'V' : gf === ga ? 'E' : 'D';
                  const badgeCls =
                    res === 'V'
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : res === 'E'
                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        : 'bg-rose-500/20 text-rose-300 border-rose-500/40';
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded bg-[#131E31] px-2.5 py-1.5 text-xs"
                    >
                      <span className="truncate text-slate-200">
                        {isHome ? 'vs' : '@'} {opp?.name ?? (isHome ? m.awayClubId : m.homeClubId)}
                      </span>
                      <div className="flex items-center gap-2 font-mono-num">
                        <span className="font-bold text-white">
                          {m.homeGoals}-{m.awayGoals}
                        </span>
                        <span className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${badgeCls}`}>
                          {res}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* League Standings & Board Confidence */}
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Clasificación ({compId})
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('competitions')}
              className="cursor-pointer text-xs font-bold text-sky-400 hover:underline"
            >
              Ver tabla completa
            </button>
          </div>

          <div className="space-y-1">
            {table.slice(0, 6).map((row, idx) => {
              const club = clubMap.get(row.clubId);
              const isUser = row.clubId === userClub.id;
              return (
                <div
                  key={row.clubId}
                  className={`flex items-center justify-between rounded px-2.5 py-1.5 text-xs ${
                    isUser
                      ? 'border border-emerald-500/40 bg-emerald-500/15 font-bold text-emerald-300'
                      : 'bg-[#131E31] text-slate-200'
                  }`}
                >
                  <span className="truncate">
                    <span className="mr-1.5 font-mono-num text-slate-400">{idx + 1}.</span>
                    {club?.name ?? row.clubId}
                  </span>
                  <span className="ml-2 shrink-0 font-mono-num text-[11px]">
                    {row.played}PJ · {row.gd >= 0 ? `+${row.gd}` : row.gd} ·{' '}
                    <strong className="text-white">{row.points} pts</strong>
                  </span>
                </div>
              );
            })}
            {userRow && userRankIdx >= 6 && (
              <div className="mt-1 flex items-center justify-between rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-bold text-emerald-300">
                <span className="truncate">
                  <span className="mr-1.5 font-mono-num">{userPos}.</span>
                  {userClub.name}
                </span>
                <span className="ml-2 shrink-0 font-mono-num text-[11px]">
                  {userRow.played}PJ · {userRow.gd >= 0 ? `+${userRow.gd}` : userRow.gd} ·{' '}
                  <strong>{userRow.points} pts</strong>
                </span>
              </div>
            )}
          </div>

          <div className="mt-4 border-t border-slate-800/80 pt-3">
            <div className="mb-1.5 flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-slate-400">
                Directiva y finanzas
              </span>
              <button
                type="button"
                onClick={() => onNavigate('club')}
                className="cursor-pointer font-semibold text-sky-400 hover:underline"
              >
                Club
              </button>
            </div>
            <div className="rounded border border-slate-800 bg-[#131E31] p-3 text-xs">
              <div className="text-[11px] text-slate-400">Objetivo de temporada</div>
              <div className="mt-0.5 font-bold text-white">{userClub.objective}</div>
              <div className="mt-2.5 flex items-center justify-between text-[11px]">
                <span className="text-slate-400">Confianza</span>
                <span className={`font-mono-num font-extrabold ${confText}`}>
                  {userClub.boardConfidence}%
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-[#09101D]">
                <div className={`h-full ${confBg}`} style={{ width: `${userClub.boardConfidence}%` }} />
              </div>
              <div className="mt-2.5 flex justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-400">
                <span>Masa salarial/sem</span>
                <span className="font-mono-num font-bold text-slate-200">
                  {(weeklyWages / 1_000).toFixed(0)} k€
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Squad Readiness + Injured & Suspended */}
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Estado de la plantilla
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('squad')}
              className="cursor-pointer text-xs font-bold text-sky-400 hover:underline"
            >
              Ver plantilla ({squad.length})
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded border border-slate-800 bg-[#131E31] p-2.5">
              <span className="text-[11px] text-slate-400">Condición media</span>
              <strong className="mt-0.5 block font-mono-num text-lg text-emerald-400">
                {avgFitness}%
              </strong>
            </div>
            <div className="rounded border border-slate-800 bg-[#131E31] p-2.5">
              <span className="text-[11px] text-slate-400">Moral vestuario</span>
              <strong className="mt-0.5 block font-mono-num text-lg text-sky-400">
                {avgMorale}/100
              </strong>
            </div>
          </div>

          <div className="mt-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
              <span>Bajas médicas y sanciones</span>
            </div>

            {injuredPlayers.length === 0 && suspendedPlayers.length === 0 ? (
              <div className="rounded border border-slate-800 bg-[#131E31] p-3 text-xs text-emerald-300">
                Toda la plantilla disponible para competir.
              </div>
            ) : (
              <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
                {injuredPlayers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-rose-500/25 bg-rose-950/20 px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-100">
                      {p.displayName} <span className="text-slate-400">({p.primaryPosition})</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono-num text-[10px] font-bold text-rose-300">
                      LES hasta {p.injuredUntil}
                    </span>
                  </div>
                ))}
                {suspendedPlayers.map((p) => (
                  <div
                    key={`sus-${p.id}`}
                    className="flex items-center justify-between rounded border border-amber-500/25 bg-amber-950/20 px-2.5 py-1.5 text-xs"
                  >
                    <span className="truncate font-semibold text-slate-100">
                      {p.displayName} <span className="text-slate-400">({p.primaryPosition})</span>
                    </span>
                    <span className="ml-2 shrink-0 font-mono-num text-[10px] font-bold text-amber-300">
                      SAN {p.suspendedMatches} part.
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Bottom 2-column News & Inbox */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <TrendingUp className="h-3.5 w-3.5 text-emerald-400" />
              <span>Noticias destacadas</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('news')}
              className="cursor-pointer text-xs font-bold text-sky-400 hover:underline"
            >
              Todas las noticias
            </button>
          </div>
          <div className="space-y-1.5">
            {topNews.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => onNavigate('news')}
                className="block w-full cursor-pointer rounded border border-slate-800/80 bg-[#131E31] px-3 py-2 text-left transition-colors hover:bg-[#192841]"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold uppercase tracking-wider text-emerald-400">
                    {n.category}
                  </span>
                  <span className="tabular-nums text-slate-400">{n.date}</span>
                </div>
                <div className="mt-0.5 truncate text-xs font-bold text-slate-100">{n.title}</div>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              <Calendar className="h-3.5 w-3.5 text-sky-400" />
              <span>Bandeja de entrada</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inbox')}
              className="cursor-pointer text-xs font-bold text-sky-400 hover:underline"
            >
              Abrir bandeja ({state.inbox.filter((m) => !m.archived).length})
            </button>
          </div>
          <div className="space-y-1.5">
            {latestInbox.map((msg) => (
              <button
                key={msg.id}
                type="button"
                onClick={() => onNavigate('inbox')}
                className={`block w-full cursor-pointer rounded border px-3 py-2 text-left transition-colors hover:bg-[#192841] ${
                  msg.read
                    ? 'border-slate-800/80 bg-[#131E31]'
                    : 'border-sky-500/35 bg-[#16263E]'
                }`}
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold text-sky-400">{msg.from}</span>
                  <span className="tabular-nums text-slate-400">{msg.date}</span>
                </div>
                <div className="mt-0.5 truncate text-xs font-bold text-white">{msg.subject}</div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
