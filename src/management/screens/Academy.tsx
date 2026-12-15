import { useState } from 'react';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { calculateAge } from '../../career/PlayerAging';
import { setPlayerIndividualTraining } from '../../career/TrainingEngine';
import {
  generateYouthBatch,
  loanYouthOut,
  promoteYouthCandidate,
  retrainYouthPosition,
} from '../../career/YouthGenerator';
import { createSeededRng, type IndividualTrainingFocus, type PlayerPosition } from '../../data/players';

export interface AcademyProps {
  state: CareerState;
  userClub: CareerClub;
  onStateChanged: (message?: string) => void;
}

const POS_OPTIONS: PlayerPosition[] = [
  'POR', 'LD', 'DFC', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC',
];

export function Academy({ state, userClub, onStateChanged }: AcademyProps) {
  const [, setVersion] = useState(0);
  const candidates = state.youthCandidates;

  const avgPotential = candidates.length
    ? Math.round(candidates.reduce((s, c) => s + c.potential, 0) / candidates.length)
    : 0;
  const topProspect = candidates.length
    ? [...candidates].sort((a, b) => b.potential - a.potential)[0]
    : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            CANTERA Y FÚTBOL BASE
          </h1>
          <p className="text-xs text-slate-400">
            Nivel de instalaciones: {userClub.youthFacility}/5 · Promociona, cede, reentrena posiciones y dirige el desarrollo juvenil.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const rng = createSeededRng(state.seed + state.nextPlayerSeq);
            const batch = generateYouthBatch(state, userClub, 3, rng);
            state.youthCandidates.push(...batch);
            onStateChanged(`Captación realizada: ${batch.length} nuevos juveniles en prueba.`);
          }}
          className="cursor-pointer rounded bg-sky-500 px-3.5 py-2 text-xs font-extrabold text-slate-950 hover:bg-sky-400"
        >
          Convocar pruebas juveniles (+3)
        </button>
      </div>

      {/* Youth Development Summary */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Juveniles en cartera</div>
          <strong className="mt-0.5 block font-mono-num text-lg text-white">
            {candidates.length}
          </strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Potencial medio hornada</div>
          <strong className="mt-0.5 block font-mono-num text-lg text-emerald-400">
            {avgPotential > 0 ? `${avgPotential}/99` : '-'}
          </strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Mayor promesa</div>
          <strong className="mt-0.5 block truncate text-sm text-sky-400">
            {topProspect
              ? `${topProspect.displayName} (POT ${topProspect.potential})`
              : 'Sin candidatos'}
          </strong>
        </div>
      </div>

      {candidates.length === 0 ? (
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
          No hay juveniles en cartera ahora mismo. Convoca pruebas juveniles o espera a la hornada anual.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {candidates.map((c) => {
            const age = calculateAge(c.birthDate, state.currentDate);
            return (
              <div
                key={c.id}
                className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded bg-[#131E31] px-2 py-0.5 font-mono-num font-bold text-sky-400">
                      {c.primaryPosition}
                      {c.secondaryPositions.length > 0
                        ? ` (${c.secondaryPositions.join(',')})`
                        : ''}
                    </span>
                    <span className="font-mono-num font-extrabold text-emerald-400">
                      MED {c.overall} · POT {c.potential}
                    </span>
                  </div>

                  <div>
                    <div className="text-sm font-extrabold text-white">
                      {c.firstName} {c.lastName}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {age} años · Nac. {c.birthDate} · {c.nationality}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="text-[10px] font-bold text-slate-400">
                      Reentrenar pos.
                      <select
                        value={c.secondaryPositions[0] ?? c.primaryPosition}
                        onChange={(e) => {
                          retrainYouthPosition(c, e.target.value as PlayerPosition);
                          setVersion((v) => v + 1);
                          onStateChanged(
                            `${c.displayName} entrena adaptación a ${e.target.value}.`
                          );
                        }}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-1 text-[11px] text-white"
                      >
                        {POS_OPTIONS.map((pos) => (
                          <option key={pos} value={pos}>
                            {pos}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="text-[10px] font-bold text-slate-400">
                      Plan desarrollo
                      <select
                        value={c.individualTraining ?? 'balanced'}
                        onChange={(e) => {
                          setPlayerIndividualTraining(
                            c,
                            e.target.value as IndividualTrainingFocus
                          );
                          setVersion((v) => v + 1);
                        }}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-1 text-[11px] text-white"
                      >
                        <option value="balanced">Equilibrado</option>
                        <option value="physical">Físico</option>
                        <option value="technical">Técnico</option>
                        <option value="tactical">Táctico</option>
                        <option value="attacking">Ataque</option>
                        <option value="defending">Defensa</option>
                      </select>
                    </label>
                  </div>
                </div>

                <div className="mt-3.5 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const promoted = promoteYouthCandidate(state, c.id);
                      if (promoted) {
                        onStateChanged(`${promoted.displayName} promocionado al primer equipo.`);
                      }
                    }}
                    className="cursor-pointer rounded bg-[#10B981] py-2 font-extrabold text-slate-950 hover:bg-[#22C55E]"
                  >
                    Subir al 1º eq.
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const res = loanYouthOut(state, c.id);
                      onStateChanged(res.message);
                    }}
                    className="cursor-pointer rounded border border-indigo-400/40 bg-indigo-500/15 py-2 font-bold text-indigo-300 hover:bg-indigo-500/25"
                  >
                    Ceder fuera
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
