import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CareerClub, CareerMatch, CareerState } from '../../career/CareerState';
import { addDays, formatDateShortEs, parseIsoDate } from '../../career/CalendarEngine';
import { ClubBadge } from '../ui/ClubBadge';
import { Modal } from '../ui/Modal';
import { Tabs } from '../ui/Tabs';

export interface CalendarProps {
  state: CareerState;
  userClub: CareerClub;
}

type CalendarView = 'monthly' | 'weekly' | 'list';

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function Calendar({ state, userClub }: CalendarProps) {
  const [view, setView] = useState<CalendarView>('monthly');
  const [compFilter, setCompFilter] = useState<'ALL' | 'LEAGUE' | 'COPA' | 'EURO'>('ALL');
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = parseIsoDate(state.currentDate);
    return { year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });
  const [previewMatch, setPreviewMatch] = useState<CareerMatch | null>(null);

  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);

  const userMatches = useMemo(
    () =>
      state.matches.filter(
        (m) => m.homeClubId === userClub.id || m.awayClubId === userClub.id
      ),
    [state.matches, userClub.id]
  );

  const matchByDate = useMemo(() => {
    const map = new Map<string, CareerMatch>();
    for (const m of userMatches) {
      map.set(m.date, m);
    }
    return map;
  }, [userMatches]);

  const filteredListMatches = useMemo(
    () =>
      userMatches.filter((m) => {
        if (compFilter === 'LEAGUE') return m.competitionId === 'PD1' || m.competitionId === 'PD2';
        if (compFilter === 'COPA') return m.competitionId === 'COPA';
        if (compFilter === 'EURO') return m.competitionId === 'EURO';
        return true;
      }),
    [userMatches, compFilter]
  );

  const monthDays = useMemo(() => {
    const first = new Date(Date.UTC(monthCursor.year, monthCursor.month, 1));
    const daysInMonth = new Date(Date.UTC(monthCursor.year, monthCursor.month + 1, 0)).getUTCDate();
    const startWeekday = (first.getUTCDay() + 6) % 7; // Mon=0..Sun=6
    const cells: Array<{ date: string | null; dayNum: number | null }> = [];
    for (let i = 0; i < startWeekday; i++) cells.push({ date: null, dayNum: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const mm = String(monthCursor.month + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ date: `${monthCursor.year}-${mm}-${dd}`, dayNum: d });
    }
    return cells;
  }, [monthCursor]);

  const weekDates = useMemo(() => {
    const arr: string[] = [];
    for (let i = 0; i < 7; i++) {
      arr.push(addDays(state.currentDate, i));
    }
    return arr;
  }, [state.currentDate]);

  function stepMonth(delta: number) {
    setMonthCursor((prev) => {
      let m = prev.month + delta;
      let y = prev.year;
      if (m < 0) {
        m = 11;
        y -= 1;
      } else if (m > 11) {
        m = 0;
        y += 1;
      }
      return { year: y, month: m };
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            CALENDARIO DE COMPETICIÓN · {state.seasonLabel}
          </h1>
          <p className="text-xs text-slate-400">
            Liga, Copa del Rey y Copa Continental · Pulsa cualquier encuentro para abrir su ficha previa.
          </p>
        </div>

        <Tabs
          items={[
            { id: 'monthly', label: 'Mensual' },
            { id: 'weekly', label: 'Semanal' },
            { id: 'list', label: 'Lista completa' },
          ]}
          active={view}
          onChange={setView}
        />
      </div>

      {view === 'monthly' && (
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-[#1B2B45]"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Anterior</span>
            </button>

            <h2 className="font-display text-lg font-extrabold tracking-wide text-white">
              {MONTH_NAMES[monthCursor.month].toUpperCase()} {monthCursor.year}
            </h2>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2.5 py-1 text-xs font-bold text-slate-200 hover:bg-[#1B2B45]"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            {['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1">
            {monthDays.map((cell, idx) => {
              if (!cell.date) {
                return <div key={idx} className="min-h-20 rounded bg-[#09101C]/50" />;
              }
              const match = matchByDate.get(cell.date);
              const isToday = cell.date === state.currentDate;
              const oppId = match
                ? match.homeClubId === userClub.id
                  ? match.awayClubId
                  : match.homeClubId
                : null;
              const opp = oppId ? clubMap.get(oppId) : null;
              const isHome = match?.homeClubId === userClub.id;
              return (
                <div
                  key={cell.date}
                  className={`min-h-20 rounded border p-1.5 text-xs ${
                    isToday
                      ? 'border-[#10B981] bg-emerald-950/25'
                      : match
                        ? 'border-sky-500/35 bg-[#131E31]'
                        : 'border-slate-800/70 bg-[#0B1220]'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className={isToday ? 'text-emerald-400' : 'text-slate-400'}>
                      {cell.dayNum}
                    </span>
                    {isToday && <span className="text-[9px] text-emerald-400">HOY</span>}
                  </div>
                  {match && opp ? (
                    <button
                      type="button"
                      onClick={() => setPreviewMatch(match)}
                      className="mt-1 flex w-full cursor-pointer flex-col items-start rounded bg-[#0A111E] p-1.5 text-left hover:bg-[#192841]"
                    >
                      <span className="text-[9px] font-extrabold text-sky-400">
                        {match.competitionId} · {isHome ? 'CASA' : 'FUERA'}
                      </span>
                      <span className="w-full truncate text-[11px] font-bold text-white">
                        {opp.name}
                      </span>
                      <span className="font-mono-num text-[10px] text-emerald-400">
                        {match.played ? `${match.homeGoals}-${match.awayGoals}` : 'Programado'}
                      </span>
                    </button>
                  ) : (
                    <div className="mt-3 text-center text-[10px] text-slate-600">Entreno / Desc.</div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {view === 'weekly' && (
        <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-7">
          {weekDates.map((d) => {
            const match = matchByDate.get(d);
            const isToday = d === state.currentDate;
            const opp = match
              ? clubMap.get(match.homeClubId === userClub.id ? match.awayClubId : match.homeClubId)
              : null;
            return (
              <div
                key={d}
                className={`rounded-md border p-3 text-xs ${
                  isToday
                    ? 'border-[#10B981] bg-emerald-950/25'
                    : 'border-slate-800 bg-[#0D1524]'
                }`}
              >
                <div className="text-[11px] font-bold text-sky-400">{formatDateShortEs(d)}</div>
                {match && opp ? (
                  <button
                    type="button"
                    onClick={() => setPreviewMatch(match)}
                    className="mt-2 w-full cursor-pointer rounded border border-sky-500/35 bg-[#131E31] p-2.5 text-left hover:bg-[#1B2B45]"
                  >
                    <div className="text-[10px] font-bold text-emerald-400">{match.roundLabel}</div>
                    <div className="mt-1 font-extrabold text-white">
                      {match.homeClubId === userClub.id ? 'vs' : '@'} {opp.name}
                    </div>
                  </button>
                ) : (
                  <div className="mt-2 rounded bg-[#131E31]/60 p-2.5 text-[11px] text-slate-400">
                    Sesión de preparación semanal / recuperación.
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {view === 'list' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['ALL', 'Todas'],
                ['LEAGUE', 'Liga'],
                ['COPA', 'Copa del Rey'],
                ['EURO', 'Copa Continental'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCompFilter(id)}
                className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold ${
                  compFilter === id
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'bg-[#0D1524] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {filteredListMatches.map((m) => {
              const home = clubMap.get(m.homeClubId);
              const away = clubMap.get(m.awayClubId);
              const isNext = !m.played && m.date >= state.currentDate;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPreviewMatch(m)}
                  className={`cursor-pointer rounded-md border p-3 text-left text-xs transition-colors hover:bg-[#18263E] ${
                    m.played
                      ? 'border-slate-800/80 bg-[#0D1524] opacity-85'
                      : isNext
                        ? 'border-sky-500/40 bg-[#131E31]'
                        : 'border-slate-800 bg-[#0D1524]'
                  }`}
                >
                  <div className="mb-1.5 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span className="text-sky-400">{m.roundLabel}</span>
                    <span className="tabular-nums">{formatDateShortEs(m.date)}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-white">
                    <span className="truncate">{home?.name ?? m.homeClubId}</span>
                    <span className="mx-2 shrink-0 rounded bg-[#09101D] px-2 py-0.5 font-mono-num">
                      {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                    </span>
                    <span className="truncate text-right">{away?.name ?? m.awayClubId}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {previewMatch && (
        <Modal
          title={`${previewMatch.roundLabel} · ${formatDateShortEs(previewMatch.date)}`}
          onClose={() => setPreviewMatch(null)}
        >
          {(() => {
            const h = clubMap.get(previewMatch.homeClubId);
            const a = clubMap.get(previewMatch.awayClubId);
            if (!h || !a) return null;
            return (
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 rounded border border-slate-800 bg-[#131E31] p-4 text-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <ClubBadge id={h.id} primary={h.primary} secondary={h.secondary} size="lg" />
                    <strong className="text-sm text-white">{h.name}</strong>
                    <span className="text-[11px] text-slate-400">Sistema {h.formation}</span>
                  </div>
                  <div className="font-mono-num text-xl font-extrabold text-emerald-400">
                    {previewMatch.played
                      ? `${previewMatch.homeGoals} - ${previewMatch.awayGoals}`
                      : 'VS'}
                  </div>
                  <div className="flex flex-col items-center gap-1.5">
                    <ClubBadge id={a.id} primary={a.primary} secondary={a.secondary} size="lg" />
                    <strong className="text-sm text-white">{a.name}</strong>
                    <span className="text-[11px] text-slate-400">Sistema {a.formation}</span>
                  </div>
                </div>

                <div className="rounded border border-slate-800 bg-[#0B1220] p-3">
                  <div className="text-slate-400">
                    Estadio: <strong className="text-white">{h.stadiumName}</strong> · Aforo{' '}
                    {h.stadiumCapacity.toLocaleString('es-ES')}
                  </div>
                  {previewMatch.played && previewMatch.events.length > 0 && (
                    <div className="mt-2.5 space-y-1 border-t border-slate-800 pt-2">
                      <div className="font-bold text-slate-300">Eventos del partido</div>
                      {previewMatch.events.map((ev, i) => (
                        <div key={i} className="flex justify-between text-slate-300">
                          <span>
                            {ev.minute}&apos; ·{' '}
                            {ev.type === 'goal'
                              ? 'Gol'
                              : ev.type === 'yellow'
                                ? 'Amarilla'
                                : ev.type === 'red'
                                  ? 'Roja'
                                  : ev.type}
                            : <strong>{ev.playerName}</strong>
                            {ev.assistPlayerName ? ` (asist. ${ev.assistPlayerName})` : ''}
                          </span>
                          <span className="text-slate-400">{ev.teamId}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}
