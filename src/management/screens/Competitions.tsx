import { useMemo, useState } from 'react';
import type { CareerState, LeagueTableRow } from '../../career/CareerState';
import { computeLeagueTable } from '../../career/CompetitionEngine';
import { DataTable, type DataColumn } from '../ui/DataTable';
import { Tabs } from '../ui/Tabs';

export interface CompetitionsProps {
  state: CareerState;
}

export function Competitions({ state }: CompetitionsProps) {
  const [tab, setTab] = useState<'PD1' | 'PD2' | 'COPA' | 'EURO'>('PD1');
  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);

  const rows: LeagueTableRow[] =
    tab === 'PD1' || tab === 'PD2'
      ? computeLeagueTable(state.clubs, state.matches, tab, state.season)
      : [];

  const divisionClubIds = useMemo(
    () => new Set(state.clubs.filter((c) => (tab === 'PD1' ? c.division === 1 : c.division === 2)).map((c) => c.id)),
    [state.clubs, tab]
  );

  const topScorers = useMemo(
    () =>
      state.players
        .filter((p) => p.clubId && (tab === 'COPA' || tab === 'EURO' || divisionClubIds.has(p.clubId)))
        .filter((p) => p.seasonStats.goals > 0)
        .sort((a, b) => b.seasonStats.goals - a.seasonStats.goals)
        .slice(0, 5),
    [state.players, tab, divisionClubIds]
  );

  const topAssisters = useMemo(
    () =>
      state.players
        .filter((p) => p.clubId && (tab === 'COPA' || tab === 'EURO' || divisionClubIds.has(p.clubId)))
        .filter((p) => p.seasonStats.assists > 0)
        .sort((a, b) => b.seasonStats.assists - a.seasonStats.assists)
        .slice(0, 5),
    [state.players, tab, divisionClubIds]
  );

  const columns: DataColumn<LeagueTableRow>[] = [
    {
      key: 'pos',
      header: '#',
      align: 'center',
      render: (_, i) => {
        const zoneColor =
          tab === 'PD1'
            ? i < 4
              ? 'text-emerald-400'
              : i < 6
                ? 'text-sky-400'
                : i >= 17
                  ? 'text-rose-400'
                  : 'text-slate-300'
            : i < 2
              ? 'text-emerald-400'
              : i < 6
                ? 'text-sky-400'
                : i >= 18
                  ? 'text-rose-400'
                  : 'text-slate-300';
        return <span className={`font-mono-num font-extrabold ${zoneColor}`}>{i + 1}</span>;
      },
    },
    {
      key: 'club',
      header: 'Club',
      render: (r) => {
        const c = clubMap.get(r.clubId);
        return (
          <span className={r.clubId === state.userClubId ? 'font-extrabold text-emerald-400' : 'font-semibold'}>
            {c?.name ?? r.clubId}
          </span>
        );
      },
    },
    { key: 'pj', header: 'PJ', align: 'center', render: (r) => r.played },
    { key: 'g', header: 'G', align: 'center', render: (r) => r.won },
    { key: 'e', header: 'E', align: 'center', render: (r) => r.drawn },
    { key: 'p', header: 'P', align: 'center', render: (r) => r.lost },
    { key: 'gf', header: 'GF', align: 'center', render: (r) => r.gf },
    { key: 'gc', header: 'GC', align: 'center', render: (r) => r.ga },
    {
      key: 'dg',
      header: 'DG',
      align: 'center',
      render: (r) => (r.gd >= 0 ? `+${r.gd}` : String(r.gd)),
    },
    {
      key: 'form',
      header: 'Forma',
      align: 'center',
      render: (r) => (
        <div className="inline-flex gap-0.5">
          {r.form.slice(-5).map((f, idx) => (
            <span
              key={idx}
              className={`inline-block h-2 w-2 rounded-xs ${
                f === 'W' ? 'bg-emerald-400' : f === 'D' ? 'bg-amber-400' : 'bg-rose-400'
              }`}
            />
          ))}
        </div>
      ),
    },
    {
      key: 'pts',
      header: 'PTS',
      align: 'center',
      render: (r) => <strong className="font-mono-num text-emerald-400">{r.points}</strong>,
    },
  ];

  const copaMatches = state.matches.filter(
    (m) => m.competitionId === 'COPA' && m.season === state.season
  );
  const euroMatches = state.matches.filter(
    (m) => m.competitionId === 'EURO' && m.season === state.season
  );

  const knockoutMatches = tab === 'COPA' ? copaMatches : euroMatches;
  const championId = tab === 'COPA' ? state.copaChampionId : state.euroChampionId;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          COMPETICIONES · {state.seasonLabel}
        </h1>
        <p className="text-xs text-slate-400">
          Clasificación oficial, eliminatorias de Copa del Rey y Copa Continental, goleadores y asistentes
        </p>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        items={[
          { id: 'PD1', label: 'Primera División (20)' },
          { id: 'PD2', label: 'Segunda División (22)' },
          { id: 'COPA', label: `Copa del Rey (Ronda ${state.copaRound})` },
          { id: 'EURO', label: `Copa Continental (Ronda ${state.euroRound ?? 1})` },
        ]}
      />

      {tab === 'COPA' || tab === 'EURO' ? (
        <div className="space-y-3">
          {championId && (
            <div className="rounded-md border border-emerald-500/40 bg-emerald-950/30 p-3.5 text-sm font-extrabold text-emerald-300">
              Campeón vigente: {clubMap.get(championId)?.name ?? championId}
            </div>
          )}
          {knockoutMatches.length === 0 ? (
            <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              El sorteo de la primera ronda se publicará al inicio del torneo.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {knockoutMatches.map((m) => (
                <div
                  key={m.id}
                  className="rounded-md border border-slate-800 bg-[#0D1524] p-3 text-xs"
                >
                  <div className="mb-1 flex justify-between text-[10px] text-slate-400">
                    <span className="font-bold text-sky-400">{m.roundLabel}</span>
                    <span className="tabular-nums">{m.date}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-white">
                    <span className="truncate">{clubMap.get(m.homeClubId)?.name ?? m.homeClubId}</span>
                    <span className="mx-2 rounded bg-[#131E31] px-2.5 py-0.5 font-mono-num">
                      {m.played ? `${m.homeGoals} - ${m.awayGoals}` : 'vs'}
                    </span>
                    <span className="truncate text-right">
                      {clubMap.get(m.awayClubId)?.name ?? m.awayClubId}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <DataTable
            rows={rows}
            columns={columns}
            rowKey={(r) => r.clubId}
            highlightRow={(r) => r.clubId === state.userClubId}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs">
            <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
              <h2 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Pichichi de la categoría
              </h2>
              {topScorers.length === 0 ? (
                <p className="text-slate-400">Sin goles registrados todavía.</p>
              ) : (
                <div className="space-y-1">
                  {topScorers.map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded bg-[#131E31] px-3 py-1.5"
                    >
                      <span className="text-white">
                        {idx + 1}. <strong>{p.displayName}</strong> ({p.clubId})
                      </span>
                      <span className="font-mono-num font-extrabold text-emerald-400">
                        {p.seasonStats.goals} G
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
              <h2 className="mb-2.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Máximos asistentes
              </h2>
              {topAssisters.length === 0 ? (
                <p className="text-slate-400">Sin asistencias registradas todavía.</p>
              ) : (
                <div className="space-y-1">
                  {topAssisters.map((p, idx) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded bg-[#131E31] px-3 py-1.5"
                    >
                      <span className="text-white">
                        {idx + 1}. <strong>{p.displayName}</strong> ({p.clubId})
                      </span>
                      <span className="font-mono-num font-extrabold text-sky-400">
                        {p.seasonStats.assists} A
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
