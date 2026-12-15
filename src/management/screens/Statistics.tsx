import { useMemo, useState } from 'react';
import type { CareerState } from '../../career/CareerState';
import { computeLeagueTable } from '../../career/CompetitionEngine';
import type { PersistentPlayer } from '../../data/players';
import { DataTable, type DataColumn } from '../ui/DataTable';
import { Tabs } from '../ui/Tabs';

export interface StatisticsProps {
  state: CareerState;
  onSelectPlayer: (playerId: string) => void;
}

type StatMode = 'players' | 'teams' | 'visual';
type PlayerStatTab = 'goals' | 'assists' | 'xg' | 'rating' | 'cleanSheets';

export function Statistics({ state, onSelectPlayer }: StatisticsProps) {
  const [mode, setMode] = useState<StatMode>('players');
  const [playerTab, setPlayerStatTab] = useState<PlayerStatTab>('goals');
  const [divisionFilter, setDivisionFilter] = useState<'all' | '1' | '2'>('all');

  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);

  const filteredPlayers = useMemo(
    () =>
      state.players.filter((p) => {
        if (!p.clubId) return false;
        if (divisionFilter === 'all') return true;
        const c = clubMap.get(p.clubId);
        return c?.division === Number(divisionFilter);
      }),
    [state.players, divisionFilter, clubMap]
  );

  const sortedPlayers = useMemo(
    () =>
      [...filteredPlayers]
        .filter((p) =>
          playerTab === 'cleanSheets' ? p.primaryPosition === 'POR' : p.seasonStats.appearances > 0
        )
        .sort((a, b) => {
          if (playerTab === 'goals') return b.seasonStats.goals - a.seasonStats.goals;
          if (playerTab === 'assists') return b.seasonStats.assists - a.seasonStats.assists;
          if (playerTab === 'xg') return (b.seasonStats.xg ?? 0) - (a.seasonStats.xg ?? 0);
          if (playerTab === 'cleanSheets') return b.seasonStats.cleanSheets - a.seasonStats.cleanSheets;
          const ar = a.seasonStats.ratingSum / Math.max(1, a.seasonStats.appearances);
          const br = b.seasonStats.ratingSum / Math.max(1, b.seasonStats.appearances);
          return br - ar;
        })
        .slice(0, 35),
    [filteredPlayers, playerTab]
  );

  const teamStats = useMemo(() => {
    const div: 1 | 2 = divisionFilter === '2' ? 2 : 1;
    const table = computeLeagueTable(state.clubs, state.matches, div === 1 ? 'PD1' : 'PD2', state.season);
    return table.map((row) => {
      const clubMatches = state.matches.filter(
        (m) => m.played && (m.homeClubId === row.clubId || m.awayClubId === row.clubId)
      );
      let possSum = 0;
      let possCount = 0;
      let shots = 0;
      let xg = 0;
      for (const m of clubMatches) {
        const isHome = m.homeClubId === row.clubId;
        if (m.homePossession !== undefined) {
          possSum += isHome ? m.homePossession : 100 - m.homePossession;
          possCount++;
        }
        shots += isHome ? m.homeShots ?? 0 : m.awayShots ?? 0;
        xg += isHome ? m.homeXG ?? 0 : m.awayXG ?? 0;
      }
      return {
        ...row,
        clubName: clubMap.get(row.clubId)?.name ?? row.clubId,
        avgPossession: possCount > 0 ? Math.round(possSum / possCount) : 50,
        shots,
        xg,
      };
    });
  }, [state.clubs, state.matches, state.season, divisionFilter, clubMap]);

  const userClubStats = teamStats.find((t) => t.clubId === state.userClubId) ?? teamStats[0];
  const userSquad = state.players.filter((p) => p.clubId === state.userClubId);
  const defLine = userSquad.filter((p) => ['LD', 'DFC', 'LI'].includes(p.primaryPosition));
  const midLine = userSquad.filter((p) => ['MCD', 'MC', 'MCO'].includes(p.primaryPosition));
  const attLine = userSquad.filter((p) => ['ED', 'EI', 'DC'].includes(p.primaryPosition));

  const zonePower = {
    def: Math.round(
      defLine.reduce((s, p) => s + (p.seasonStats.tackles ?? 0) + (p.seasonStats.interceptions ?? 0), 0)
    ),
    mid: Math.round(midLine.reduce((s, p) => s + p.seasonStats.passesCompleted, 0)),
    att: Math.round(attLine.reduce((s, p) => s + p.seasonStats.shots + p.seasonStats.goals * 3, 0)),
  };

  const playerColumns: DataColumn<PersistentPlayer>[] = [
    {
      key: 'rank',
      header: '#',
      align: 'center',
      render: (_, i) => <span className="font-mono-num text-slate-400">{i + 1}</span>,
    },
    {
      key: 'name',
      header: 'Jugador',
      render: (p) => (
        <span className={p.clubId === state.userClubId ? 'font-extrabold text-emerald-400' : 'font-bold'}>
          {p.firstName} {p.lastName}
        </span>
      ),
    },
    {
      key: 'club',
      header: 'Club',
      render: (p) => clubMap.get(p.clubId ?? '')?.name ?? 'Libre',
    },
    { key: 'pos', header: 'Pos', align: 'center', render: (p) => p.primaryPosition },
    { key: 'pj', header: 'PJ', align: 'center', render: (p) => p.seasonStats.appearances },
    {
      key: 'goals',
      header: 'Goles',
      align: 'center',
      render: (p) => <strong className="text-emerald-400">{p.seasonStats.goals}</strong>,
    },
    { key: 'assists', header: 'Asist.', align: 'center', render: (p) => p.seasonStats.assists },
    { key: 'xg', header: 'xG', align: 'center', render: (p) => (p.seasonStats.xg ?? 0).toFixed(1) },
    { key: 'xa', header: 'xA', align: 'center', render: (p) => (p.seasonStats.xa ?? 0).toFixed(1) },
    { key: 'cs', header: 'P.0', align: 'center', render: (p) => p.seasonStats.cleanSheets },
    {
      key: 'rating',
      header: 'Nota',
      align: 'center',
      render: (p) =>
        p.seasonStats.appearances > 0
          ? (p.seasonStats.ratingSum / p.seasonStats.appearances).toFixed(2)
          : '—',
    },
  ];

  const teamColumns: DataColumn<(typeof teamStats)[number]>[] = [
    { key: 'pos', header: '#', align: 'center', render: (_, i) => i + 1 },
    { key: 'club', header: 'Club', render: (r) => <strong className="text-white">{r.clubName}</strong> },
    { key: 'pj', header: 'PJ', align: 'center', render: (r) => r.played },
    { key: 'gf', header: 'GF', align: 'center', render: (r) => r.gf },
    { key: 'ga', header: 'GC', align: 'center', render: (r) => r.ga },
    { key: 'poss', header: 'Posesión', align: 'center', render: (r) => `${r.avgPossession}%` },
    { key: 'shots', header: 'Tiros', align: 'center', render: (r) => r.shots },
    { key: 'xg', header: 'xG', align: 'center', render: (r) => r.xg.toFixed(1) },
    { key: 'pts', header: 'PTS', align: 'center', render: (r) => <strong className="text-emerald-400">{r.points}</strong> },
  ];

  const topChartPlayers = sortedPlayers.slice(0, 8);
  const maxChartVal = Math.max(
    1,
    ...topChartPlayers.map((p) =>
      playerTab === 'goals'
        ? p.seasonStats.goals
        : playerTab === 'assists'
          ? p.seasonStats.assists
          : playerTab === 'xg'
            ? p.seasonStats.xg ?? 0
            : p.seasonStats.cleanSheets
    )
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            ESTADÍSTICAS Y ANÁLISIS · {state.seasonLabel}
          </h1>
          <p className="text-xs text-slate-400">
            Rendimiento real de futbolistas, métricas por club, xG/xA y mapa zonal de actividad
          </p>
        </div>

        <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
          Competición
          <select
            value={divisionFilter}
            onChange={(e) => setDivisionFilter(e.target.value as 'all' | '1' | '2')}
            className="rounded border border-slate-700 bg-[#0D1524] px-3 py-1.5 text-xs text-white"
          >
            <option value="all">Todas las divisiones</option>
            <option value="1">Primera División</option>
            <option value="2">Segunda División</option>
          </select>
        </label>
      </div>

      <Tabs
        active={mode}
        onChange={setMode}
        items={[
          { id: 'players', label: 'Estadísticas jugadores' },
          { id: 'teams', label: 'Estadísticas equipos' },
          { id: 'visual', label: 'Gráficos y mapa táctico' },
        ]}
      />

      {mode === 'players' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['goals', 'Goleadores'],
                ['assists', 'Asistentes'],
                ['xg', 'Goles esperados (xG)'],
                ['rating', 'Valoración media'],
                ['cleanSheets', 'Porterías a cero'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPlayerStatTab(id)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-bold ${
                  playerTab === id
                    ? 'bg-[#10B981] text-slate-950'
                    : 'bg-[#0D1524] text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <DataTable
            rows={sortedPlayers}
            columns={playerColumns}
            rowKey={(p) => p.id}
            onRowClick={(p) => onSelectPlayer(p.id)}
            highlightRow={(p) => p.clubId === state.userClubId}
            emptyText="Aún no se han disputado jornadas suficientes para clasificar líderes."
          />
        </div>
      )}

      {mode === 'teams' && (
        <DataTable
          rows={teamStats}
          columns={teamColumns}
          rowKey={(r) => r.clubId}
          highlightRow={(r) => r.clubId === state.userClubId}
        />
      )}

      {mode === 'visual' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Comparativa de líderes ({playerTab.toUpperCase()})
            </h2>
            {topChartPlayers.length === 0 ? (
              <p className="text-slate-400">Sin datos de partido suficientes.</p>
            ) : (
              <svg
                viewBox={`0 0 420 ${topChartPlayers.length * 30 + 12}`}
                className="w-full"
                role="img"
                aria-label="Gráfico comparativo de jugadores"
              >
                {topChartPlayers.map((p, idx) => {
                  const val =
                    playerTab === 'goals'
                      ? p.seasonStats.goals
                      : playerTab === 'assists'
                        ? p.seasonStats.assists
                        : playerTab === 'xg'
                          ? p.seasonStats.xg ?? 0
                          : p.seasonStats.cleanSheets;
                  const barW = Math.max(4, Math.round((val / maxChartVal) * 210));
                  const y = idx * 30 + 6;
                  return (
                    <g key={p.id}>
                      <text x={0} y={y + 14} fill="#E2E8F0" fontSize="10" fontWeight="700">
                        {p.displayName.slice(0, 18)}
                      </text>
                      <rect
                        x={145}
                        y={y + 4}
                        width={barW}
                        height={14}
                        rx={2}
                        fill={p.clubId === state.userClubId ? '#10B981' : '#38BDF8'}
                      />
                      <text x={365} y={y + 15} fill="#F8FAFC" fontSize="10" fontWeight="700">
                        {playerTab === 'xg' ? val.toFixed(1) : val}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}
          </section>

          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Mapa de actividad por zonas ({userClubStats?.clubName})
            </h2>
            <svg
              viewBox="0 0 360 220"
              className="w-full rounded border border-emerald-200/40 bg-[#195738]"
              role="img"
              aria-label="Mapa zonal del equipo"
            >
              <rect x="0" y="0" width="120" height="220" fill="rgba(56,189,248,0.18)" />
              <rect x="120" y="0" width="120" height="220" fill="rgba(16,185,129,0.22)" />
              <rect x="240" y="0" width="120" height="220" fill="rgba(251,191,36,0.22)" />
              <line x1="180" y1="0" x2="180" y2="220" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
              <circle cx="180" cy="110" r="32" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="2" />
              <text x="60" y="96" fill="#E0F2FE" fontSize="11" fontWeight="800" textAnchor="middle">
                DEFENSA
              </text>
              <text x="60" y="118" fill="#FFFFFF" fontSize="16" fontWeight="800" textAnchor="middle">
                {zonePower.def} acc.
              </text>
              <text x="180" y="96" fill="#D1FAE5" fontSize="11" fontWeight="800" textAnchor="middle">
                CREACIÓN
              </text>
              <text x="180" y="118" fill="#FFFFFF" fontSize="16" fontWeight="800" textAnchor="middle">
                {zonePower.mid} pases
              </text>
              <text x="300" y="96" fill="#FEF3C7" fontSize="11" fontWeight="800" textAnchor="middle">
                FINALIZACIÓN
              </text>
              <text x="300" y="118" fill="#FFFFFF" fontSize="16" fontWeight="800" textAnchor="middle">
                {zonePower.att} ind.
              </text>
            </svg>
            {userClubStats && (
              <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div className="rounded bg-[#131E31] p-2">
                  <span className="text-slate-400">Posesión media</span>
                  <strong className="block font-mono-num text-sm text-sky-400">
                    {userClubStats.avgPossession}%
                  </strong>
                </div>
                <div className="rounded bg-[#131E31] p-2">
                  <span className="text-slate-400">Tiros totales</span>
                  <strong className="block font-mono-num text-sm text-white">
                    {userClubStats.shots}
                  </strong>
                </div>
                <div className="rounded bg-[#131E31] p-2">
                  <span className="text-slate-400">xG acumulado</span>
                  <strong className="block font-mono-num text-sm text-emerald-400">
                    {userClubStats.xg.toFixed(1)}
                  </strong>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
