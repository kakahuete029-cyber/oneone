import { Award } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CareerState } from '../../career/CareerState';
import { Tabs } from '../ui/Tabs';

export interface HistoryProps {
  state: CareerState;
}

export function History({ state }: HistoryProps) {
  const [tab, setTab] = useState<'seasons' | 'records' | 'transfers' | 'retired' | 'managers'>('seasons');
  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);

  const userClub = clubMap.get(state.userClubId);

  const allPlayersEver = useMemo(
    () => [...state.players, ...state.retiredPlayers],
    [state.players, state.retiredPlayers]
  );

  const allTimeScorers = useMemo(
    () =>
      [...allPlayersEver]
        .sort(
          (a, b) =>
            b.careerStats.goals + b.seasonStats.goals - (a.careerStats.goals + a.seasonStats.goals)
        )
        .slice(0, 12),
    [allPlayersEver]
  );

  const userTitles = useMemo(() => {
    const titles: Array<{ season: string; competition: string }> = [];
    for (const h of state.history) {
      if (h.pd1ChampionId === state.userClubId) {
        titles.push({ season: h.label, competition: 'Primera División' });
      }
      if (h.pd2ChampionId === state.userClubId) {
        titles.push({ season: h.label, competition: 'Segunda División' });
      }
      if (h.copaChampionId === state.userClubId) {
        titles.push({ season: h.label, competition: 'Copa del Rey' });
      }
      if (h.euroChampionId === state.userClubId) {
        titles.push({ season: h.label, competition: 'Copa Continental' });
      }
    }
    return titles;
  }, [state.history, state.userClubId]);

  const biggestTransfer = useMemo(() => {
    if (state.transfers.length === 0) return null;
    return [...state.transfers].sort((a, b) => b.fee - a.fee)[0];
  }, [state.transfers]);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          HISTORIA DEL CLUB Y PALMARÉS
        </h1>
        <p className="text-xs text-slate-400">
          Temporadas completadas, títulos en vitrina, récords históricos, fichajes y leyendas
        </p>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        items={[
          { id: 'seasons', label: `Temporadas (${state.history.length})` },
          { id: 'records', label: `Vitrina y Récords` },
          { id: 'transfers', label: `Fichajes (${state.transfers.length})` },
          { id: 'retired', label: `Leyendas (${state.retiredPlayers.length})` },
          { id: 'managers', label: `Entrenadores` },
        ]}
      />

      {tab === 'seasons' && (
        <div className="space-y-2.5">
          {state.history.length === 0 ? (
            <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              El palmarés registrará el resumen completo al finalizar la temporada {state.seasonLabel}.
            </div>
          ) : (
            state.history.map((entry) => (
              <div
                key={entry.season}
                className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs"
              >
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm font-extrabold text-emerald-400">
                    Temporada {entry.label}
                  </strong>
                  <span className="rounded border border-slate-700 bg-[#131E31] px-2.5 py-0.5 font-mono-num font-bold text-sky-400">
                    {userClub?.name}: {entry.userPosition}º en {entry.userDivision}ª Div
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="rounded bg-[#131E31] p-2.5">
                    <span className="text-slate-400">Campeón 1ª División</span>
                    <strong className="mt-0.5 block text-white">{entry.pd1ChampionName}</strong>
                  </div>
                  <div className="rounded bg-[#131E31] p-2.5">
                    <span className="text-slate-400">Campeón 2ª División</span>
                    <strong className="mt-0.5 block text-white">{entry.pd2ChampionName}</strong>
                  </div>
                  <div className="rounded bg-[#131E31] p-2.5">
                    <span className="text-slate-400">Campeón Copa del Rey</span>
                    <strong className="mt-0.5 block text-amber-300">{entry.copaChampionName}</strong>
                  </div>
                  <div className="rounded bg-[#131E31] p-2.5">
                    <span className="text-slate-400">Copa Continental</span>
                    <strong className="mt-0.5 block text-sky-300">
                      {entry.euroChampionName ?? '—'}
                    </strong>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] text-slate-400">
                  <span>
                    Ascienden: {entry.promotedIds.join(', ')} · Descienden:{' '}
                    {entry.relegatedIds.join(', ')}
                  </span>
                  <span>
                    Pichichi: <strong className="text-slate-200">{entry.topScorerName}</strong> (
                    {entry.topScorerGoals} G)
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'records' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 text-xs">
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="mb-3 flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
              <Award className="h-4 w-4" />
              <span>Vitrina de trofeos del club ({userTitles.length})</span>
            </h2>
            {userTitles.length === 0 ? (
              <p className="text-slate-400">
                Aún no se han sumado trofeos oficiales durante tu etapa en {userClub?.name}.
              </p>
            ) : (
              <div className="space-y-1.5">
                {userTitles.map((t, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded bg-[#131E31] px-3 py-2"
                  >
                    <strong className="text-amber-300">{t.competition}</strong>
                    <span className="font-mono-num text-slate-300">{t.season}</span>
                  </div>
                ))}
              </div>
            )}

            {biggestTransfer && (
              <div className="mt-4 rounded border border-slate-800 bg-[#131E31] p-3">
                <div className="text-[10px] font-bold uppercase text-slate-400">
                  Traspaso récord de la partida
                </div>
                <div className="mt-1 font-extrabold text-white">
                  {biggestTransfer.playerName} ·{' '}
                  <span className="font-mono-num text-emerald-400">
                    {(biggestTransfer.fee / 1_000_000).toFixed(2)} M€
                  </span>
                </div>
                <div className="text-[11px] text-slate-400">
                  {biggestTransfer.fromClubId ?? 'Libre'} → {biggestTransfer.toClubId} (
                  {biggestTransfer.date})
                </div>
              </div>
            )}
          </section>

          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Máximos goleadores históricos de la carrera
            </h2>
            <div className="space-y-1">
              {allTimeScorers.map((p, idx) => {
                const totalGoals = p.careerStats.goals + p.seasonStats.goals;
                const totalApps = p.careerStats.appearances + p.seasonStats.appearances;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded bg-[#131E31] px-3 py-1.5"
                  >
                    <span className="text-white">
                      {idx + 1}. <strong>{p.firstName} {p.lastName}</strong>{' '}
                      <span className="text-slate-400">({p.clubId ?? 'Retirado'})</span>
                    </span>
                    <span className="font-mono-num font-extrabold text-emerald-400">
                      {totalGoals} G <span className="text-slate-400 font-normal">/ {totalApps} PJ</span>
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {tab === 'transfers' && (
        <div className="space-y-1.5">
          {state.transfers.length === 0 ? (
            <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              No hay traspasos registrados en el histórico.
            </div>
          ) : (
            state.transfers.slice(0, 60).map((tr) => (
              <div
                key={tr.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0D1524] px-3 py-2 text-xs"
              >
                <div>
                  <span className="mr-2 font-mono-num text-slate-400">{tr.date}</span>
                  <strong className="text-white">{tr.playerName}</strong>
                  <span className="ml-2 text-slate-400">
                    {tr.fromClubId ? clubMap.get(tr.fromClubId)?.name ?? tr.fromClubId : 'Libre'} →{' '}
                    {tr.toClubId ? clubMap.get(tr.toClubId)?.name ?? tr.toClubId : 'Libre'}
                  </span>
                </div>
                <strong className="font-mono-num text-emerald-400">
                  {tr.fee > 0 ? `${(tr.fee / 1_000_000).toFixed(2)} M€` : 'Libre'}
                </strong>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'retired' && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {state.retiredPlayers.length === 0 ? (
            <div className="col-span-full rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              Ningún futbolista se ha retirado todavía en esta partida.
            </div>
          ) : (
            state.retiredPlayers.slice(0, 60).map((p) => (
              <div
                key={p.id}
                className="rounded-md border border-slate-800 bg-[#0D1524] p-3 text-xs"
              >
                <div className="font-extrabold text-white">
                  {p.firstName} {p.lastName}
                </div>
                <div className="text-[11px] text-slate-400">
                  {p.primaryPosition} · Media pico {p.overall}
                </div>
                <div className="mt-1.5 font-mono-num text-[11px] text-sky-400">
                  {p.careerStats.appearances} PJ · {p.careerStats.goals} G · {p.careerStats.assists} A
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'managers' && (
        <div className="space-y-3 text-xs">
          <div className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
              Mánager actual en el banquillo
            </div>
            <div className="mt-1 text-base font-extrabold text-white">{state.managerName}</div>
            <div className="mt-1 text-slate-400">
              Nacionalidad: {state.managerProfile?.nationality ?? 'España'} · Experiencia:{' '}
              {state.managerProfile?.experience ?? 'Profesional'} · Reputación:{' '}
              {state.managerProfile?.reputation ?? 68}/100
            </div>
          </div>

          {state.history.length > 0 && (
            <div className="space-y-1.5">
              {state.history.map((h) => (
                <div
                  key={h.season}
                  className="flex items-center justify-between rounded border border-slate-800 bg-[#0D1524] px-3.5 py-2"
                >
                  <span>
                    <strong className="text-white">{h.managerName ?? state.managerName}</strong> ·{' '}
                    {h.label}
                  </span>
                  <span className="font-mono-num text-sky-400">
                    Posición {h.userPosition}º ({h.userDivision}ª Div)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
