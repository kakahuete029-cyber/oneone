import { FileText, SearchCheck, Star } from 'lucide-react';
import { useState } from 'react';
import type { CareerClub, CareerState, ScoutRegion } from '../../career/CareerState';
import {
  assignPlayerScout,
  buildScoutReport,
  getPlayerKnowledge,
  startRegionScoutMission,
} from '../../career/ScoutingEngine';
import { toggleShortlist } from '../../career/TransferEngine';
import type { PersistentPlayer } from '../../data/players';
import { Modal } from '../ui/Modal';

export interface ScoutingProps {
  state: CareerState;
  userClub: CareerClub;
  onSelectPlayer: (playerId: string) => void;
  onStateChanged: (message?: string) => void;
}

export function Scouting({
  state,
  userClub,
  onSelectPlayer,
  onStateChanged,
}: ScoutingProps) {
  const [region, setRegion] = useState<ScoutRegion>('España');
  const [missionDiv, setMissionDiv] = useState<'all' | '1' | '2'>('all');
  const [reportPlayer, setReportPlayer] = useState<PersistentPlayer | null>(null);

  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  const clubScouts = state.staff.filter(
    (s) => s.clubId === userClub.id && (s.role === 'Ojeador jefe' || s.role === 'Ojeador')
  );
  const [selectedScout, setSelectedScout] = useState(
    clubScouts[0]?.name ?? 'Red de ojeo del club'
  );

  const prospects = state.players
    .filter((p) => p.clubId !== userClub.id && p.potential >= 78)
    .sort((a, b) => b.potential - a.potential)
    .slice(0, 24);

  const shortlistSet = new Set(state.shortlistIds ?? []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            DEPARTAMENTO DE OJEO
          </h1>
          <p className="text-xs text-slate-400">
            Red de ojeo nivel {userClub.scoutingNetwork}/5 · Asigna misiones por región, sigue objetivos y analiza informes técnicos.
          </p>
        </div>
      </div>

      {/* Start Regional / Divisional Mission */}
      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
        <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Nueva misión de ojeo
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <label className="font-bold text-slate-300">
            Ojeador asignado
            <select
              value={selectedScout}
              onChange={(e) => setSelectedScout(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
            >
              {clubScouts.length > 0 ? (
                clubScouts.map((sc) => (
                  <option key={sc.id} value={sc.name}>
                    {sc.name} ({sc.role} · {sc.rating})
                  </option>
                ))
              ) : (
                <option value="Red de ojeo del club">Red de ojeo del club</option>
              )}
            </select>
          </label>

          <label className="font-bold text-slate-300">
            Región objetivo
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value as ScoutRegion)}
              className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
            >
              <option value="España">España</option>
              <option value="Europa">Europa</option>
              <option value="Sudamérica">Sudamérica</option>
              <option value="Mundial">Mundial</option>
            </select>
          </label>

          <label className="font-bold text-slate-300">
            Competición
            <select
              value={missionDiv}
              onChange={(e) => setMissionDiv(e.target.value as 'all' | '1' | '2')}
              className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
            >
              <option value="all">Todas las divisiones</option>
              <option value="1">Primera División</option>
              <option value="2">Segunda División</option>
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => {
                startRegionScoutMission(
                  state,
                  selectedScout,
                  region,
                  missionDiv === '1' ? 1 : missionDiv === '2' ? 2 : undefined
                );
                onStateChanged(`Misión iniciada en ${region} por ${selectedScout}.`);
              }}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-[#10B981] py-2 font-extrabold text-slate-950 hover:bg-[#22C55E]"
            >
              <SearchCheck className="h-3.5 w-3.5" />
              <span>Enviar ojeador</span>
            </button>
          </div>
        </div>
      </section>

      {/* Active & Completed Missions */}
      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
        <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          Informes y misiones ({state.scoutAssignments.length})
        </h2>
        {state.scoutAssignments.length === 0 ? (
          <p className="text-slate-400">
            Inicia una misión regional o asigna un seguimiento individual sobre cualquiera de los objetivos recomendados abajo.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {state.scoutAssignments.slice(0, 10).map((a) => {
              const p = a.playerId ? playerMap.get(a.playerId) : undefined;
              return (
                <div
                  key={a.id}
                  className="rounded border border-slate-800 bg-[#131E31] p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white">
                      {p
                        ? `${p.firstName} ${p.lastName}`
                        : `Misión ${a.region ?? 'General'}`}{' '}
                      · <span className="text-slate-400">{a.scoutName}</span>
                    </span>
                    <span className="font-mono-num font-extrabold text-emerald-400">
                      {Math.round(a.progress)}%
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-sm bg-[#09101D]">
                    <div
                      className="h-full bg-[#10B981]"
                      style={{ width: `${Math.round(a.progress)}%` }}
                    />
                  </div>
                  {a.discoveredIds && a.discoveredIds.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {a.discoveredIds.map((id) => {
                        const dp = playerMap.get(id);
                        if (!dp) return null;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setReportPlayer(dp)}
                            className="cursor-pointer rounded bg-[#09101D] px-2 py-0.5 text-[10px] font-bold text-sky-300 hover:text-white"
                          >
                            {dp.displayName} ({dp.primaryPosition})
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recommended Prospects */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {prospects.map((p) => {
          const knowledge = getPlayerKnowledge(state, p);
          const starred = shortlistSet.has(p.id);
          return (
            <div
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-800 bg-[#0D1524] p-3 text-xs"
            >
              <button
                type="button"
                onClick={() => onSelectPlayer(p.id)}
                className="min-w-0 flex-1 cursor-pointer text-left hover:text-emerald-300"
              >
                <div className="truncate font-bold text-white">
                  {p.firstName} {p.lastName} ({p.primaryPosition})
                </div>
                <div className="text-slate-400">
                  {p.clubId ?? 'Libre'} · Ojeo {knowledge}% · Calidad{' '}
                  {knowledge >= 70 ? p.overall : '?'}
                </div>
              </button>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    toggleShortlist(state, p.id);
                    onStateChanged();
                  }}
                  aria-label="Preselección"
                  className={`cursor-pointer rounded border border-slate-700 bg-[#131E31] p-1.5 ${
                    starred ? 'text-amber-400' : 'text-slate-400'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${starred ? 'fill-current' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setReportPlayer(p)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2.5 py-1.5 font-bold text-slate-200 hover:bg-[#1B2B45]"
                >
                  <FileText className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Informe</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    assignPlayerScout(state, p.id, selectedScout);
                    onStateChanged(`Ojeador enviado a seguir a ${p.displayName}.`);
                  }}
                  className="cursor-pointer rounded bg-[#10B981] px-2.5 py-1.5 font-extrabold text-slate-950 hover:bg-[#22C55E]"
                >
                  Ojear
                </button>
              </div>
            </div>
          );
        })}
      </section>

      {reportPlayer && (
        <Modal
          title={`Informe de ojeo: ${reportPlayer.firstName} ${reportPlayer.lastName}`}
          onClose={() => setReportPlayer(null)}
        >
          {(() => {
            const rep = buildScoutReport(state, reportPlayer);
            return (
              <div className="space-y-4 text-xs">
                <div className="flex items-center justify-between rounded border border-slate-800 bg-[#131E31] p-3.5">
                  <div>
                    <div className="text-sm font-extrabold text-white">
                      {reportPlayer.primaryPosition} · {reportPlayer.nationality}
                    </div>
                    <div className="text-slate-400">
                      Conocimiento {rep.knowledge}% · Precio estimado{' '}
                      {(rep.estimatedPrice / 1_000_000).toFixed(2)} M€
                    </div>
                  </div>
                  <div className="rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 font-display text-2xl font-extrabold text-emerald-300">
                    Nota {rep.grade}
                  </div>
                </div>

                <div className="rounded border border-slate-800 bg-[#0B1220] p-3 text-slate-200">
                  {rep.recommendation}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded border border-slate-800 bg-[#131E31] p-3">
                    <div className="mb-1.5 font-extrabold text-emerald-400">Puntos fuertes</div>
                    <ul className="space-y-1 text-slate-200">
                      {rep.strengths.map((s) => (
                        <li key={s}>+ {s}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#131E31] p-3">
                    <div className="mb-1.5 font-extrabold text-amber-400">Aspectos a vigilar</div>
                    <ul className="space-y-1 text-slate-300">
                      {rep.weaknesses.map((w) => (
                        <li key={w}>- {w}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const id = reportPlayer.id;
                      setReportPlayer(null);
                      onSelectPlayer(id);
                    }}
                    className="cursor-pointer rounded bg-[#10B981] px-4 py-2 font-extrabold text-slate-950"
                  >
                    Abrir perfil completo →
                  </button>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}
    </div>
  );
}
