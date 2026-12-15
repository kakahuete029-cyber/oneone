import { AlertTriangle, Play, Zap } from 'lucide-react';
import { useState } from 'react';
import type { CareerClub, CareerMatch, CareerState } from '../../career/CareerState';
import { getNextUserMatch } from '../../career/CareerEngine';
import { formatDateShortEs } from '../../career/CalendarEngine';
import { pickRandomWeather, WEATHER, type WeatherType } from '../../sim/atmosphere';
import { ClubBadge } from '../ui/ClubBadge';

export interface MatchCenterProps {
  state: CareerState;
  userClub: CareerClub;
  onPlayLiveMatch: (match: CareerMatch, weather: WeatherType) => void;
  onSimulateMatch: (match: CareerMatch) => void;
}

export function MatchCenter({
  state,
  userClub,
  onPlayLiveMatch,
  onSimulateMatch,
}: MatchCenterProps) {
  const [weather, setWeather] = useState<WeatherType | 'random'>('random');
  const nextMatch = getNextUserMatch(state);
  const clubMap = new Map(state.clubs.map((c) => [c.id, c]));

  const recentPlayed = state.matches
    .filter(
      (m) =>
        m.played &&
        (m.homeClubId === userClub.id || m.awayClubId === userClub.id)
    )
    .slice(-8)
    .reverse();

  const home = nextMatch ? clubMap.get(nextMatch.homeClubId) : undefined;
  const away = nextMatch ? clubMap.get(nextMatch.awayClubId) : undefined;

  const userStarters = state.players.filter((p) => userClub.lineupPlayerIds.includes(p.id));
  const unavailableInLineup = userStarters.filter(
    (p) => (p.injuredUntil && p.injuredUntil > state.currentDate) || p.suspendedMatches > 0
  );

  const formOf = (cid: string) =>
    state.matches
      .filter((m) => m.played && (m.homeClubId === cid || m.awayClubId === cid))
      .slice(-5)
      .map((m) => {
        const gf = m.homeClubId === cid ? m.homeGoals : m.awayGoals;
        const ga = m.homeClubId === cid ? m.awayGoals : m.homeGoals;
        return gf > ga ? 'V' : gf === ga ? 'E' : 'D';
      });

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          CENTRO DE PARTIDOS
        </h1>
        <p className="text-xs text-slate-400">
          Previa táctica, estado del once y acceso directo al partido 2D con chapas o simulación instantánea.
        </p>
      </div>

      {unavailableInLineup.length > 0 && (
        <div className="flex items-center gap-2 rounded border border-amber-500/40 bg-amber-950/30 px-3.5 py-2 text-xs text-amber-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Aviso: {unavailableInLineup.map((p) => p.displayName).join(', ')} figura(n) en el XI inicial con lesión o sanción. Se sustituirán automáticamente al iniciar si no ajustas la plantilla.
          </span>
        </div>
      )}

      {nextMatch && home && away ? (
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="rounded border border-sky-500/35 bg-sky-500/15 px-2.5 py-1 font-bold text-sky-300">
              {nextMatch.roundLabel}
            </span>
            <span className="font-semibold tabular-nums text-slate-400">
              {formatDateShortEs(nextMatch.date)} · {home.stadiumName} ({home.stadiumCapacity.toLocaleString('es-ES')})
            </span>
          </div>

          <div className="grid grid-cols-1 items-center gap-4 rounded border border-slate-800 bg-[#131E31] p-5 text-center sm:grid-cols-[1fr_auto_1fr]">
            <div className="flex flex-col items-center gap-2">
              <ClubBadge id={home.id} primary={home.primary} secondary={home.secondary} size="lg" />
              <div className="font-display text-xl font-extrabold text-white">{home.name}</div>
              <div className="text-xs text-slate-400">
                Sistema {home.formation} · Rep {home.reputation}
              </div>
              <div className="flex gap-1">
                {formOf(home.id).map((r, i) => (
                  <span
                    key={i}
                    className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                      r === 'V'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : r === 'E'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>

            <div className="font-display text-3xl font-extrabold tracking-widest text-sky-400">
              VS
            </div>

            <div className="flex flex-col items-center gap-2">
              <ClubBadge id={away.id} primary={away.primary} secondary={away.secondary} size="lg" />
              <div className="font-display text-xl font-extrabold text-white">{away.name}</div>
              <div className="text-xs text-slate-400">
                Sistema {away.formation} · Rep {away.reputation}
              </div>
              <div className="flex gap-1">
                {formOf(away.id).map((r, i) => (
                  <span
                    key={i}
                    className={`rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${
                      r === 'V'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : r === 'E'
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {r}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <label className="flex items-center gap-2 text-xs font-bold text-slate-300">
              Climatología
              <select
                value={weather}
                onChange={(e) => setWeather(e.target.value as WeatherType | 'random')}
                className="rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white"
              >
                <option value="random">Clima aleatorio (Auto)</option>
                {Object.entries(WEATHER).map(([id, cfg]) => (
                  <option key={id} value={id}>
                    {cfg.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onSimulateMatch(nextMatch)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-[#131E31] px-4 py-2.5 text-xs font-bold text-slate-100 hover:bg-[#1B2B45]"
              >
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                <span>Simular resultado rápido</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const month = Number(nextMatch.date.slice(5, 7)) || undefined;
                  const resolved = weather === 'random' ? pickRandomWeather(month) : weather;
                  onPlayLiveMatch(nextMatch, resolved);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#10B981] px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>JUGAR PARTIDO 2D EN VIVO</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
          No hay encuentros pendientes esta temporada. Pulsa SIGUIENTE DÍA en la cabecera para avanzar día a día hacia el cierre anual.
        </div>
      )}

      <section className="space-y-2.5">
        <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Últimos partidos disputados
        </h2>
        {recentPlayed.length === 0 ? (
          <p className="text-xs text-slate-400">Aún no se han disputado partidos en esta campaña.</p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {recentPlayed.map((m) => {
              const h = clubMap.get(m.homeClubId);
              const a = clubMap.get(m.awayClubId);
              return (
                <div
                  key={m.id}
                  className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5 text-xs"
                >
                  <div className="mb-1.5 flex justify-between text-[10px] text-slate-400">
                    <span className="font-bold text-sky-400">{m.roundLabel}</span>
                    <span className="tabular-nums">{formatDateShortEs(m.date)}</span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-white">
                    <span className="truncate">{h?.name ?? m.homeClubId}</span>
                    <span className="mx-2 rounded bg-[#131E31] px-2.5 py-0.5 font-mono-num text-sm font-extrabold">
                      {m.homeGoals} - {m.awayGoals}
                    </span>
                    <span className="truncate text-right">{a?.name ?? m.awayClubId}</span>
                  </div>
                  {(m.homePossession !== undefined || m.homeShots !== undefined) && (
                    <div className="mt-1.5 flex justify-between text-[10px] tabular-nums text-slate-400">
                      <span>Posesión: {m.homePossession ?? 50}% - {100 - (m.homePossession ?? 50)}%</span>
                      <span>Tiros: {m.homeShots ?? 0} - {m.awayShots ?? 0}</span>
                    </div>
                  )}
                  {m.events.filter((e) => e.type === 'goal').length > 0 && (
                    <div className="mt-2 border-t border-slate-800 pt-1.5 text-[11px] text-slate-300">
                      Goles:{' '}
                      {m.events
                        .filter((e) => e.type === 'goal')
                        .map((e) => `${e.playerName} (${e.minute}')`)
                        .join(', ')}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
