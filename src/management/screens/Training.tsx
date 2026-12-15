import { useState } from 'react';
import {
  createDefaultWeeklySchedule,
  type CareerClub,
  type CareerState,
  type TrainingFocus,
  type TrainingIntensity,
} from '../../career/CareerState';
import { getClubTrainingReport, setPlayerIndividualTraining } from '../../career/TrainingEngine';
import type { IndividualTrainingFocus } from '../../data/players';

export interface TrainingProps {
  state: CareerState;
  userClub: CareerClub;
  onUpdateTraining: (focus: TrainingFocus, intensity: TrainingIntensity) => void;
  onStateChanged?: (message?: string) => void;
}

const FOCUSES: { id: TrainingFocus; label: string; desc: string }[] = [
  { id: 'balanced', label: 'Equilibrado', desc: 'Desarrollo integral de la plantilla sin sobrecargas.' },
  { id: 'physical', label: 'Preparación física', desc: 'Mejora velocidad, aceleración y resistencia.' },
  { id: 'tactical', label: 'Táctica y colocación', desc: 'Potencia decisiones, visión y orden defensivo.' },
  { id: 'technical', label: 'Calidad técnica', desc: 'Mejora pase, control y regate.' },
  { id: 'attacking', label: 'Finalización y ataque', desc: 'Aumenta precisión de remate y desmarque.' },
  { id: 'defending', label: 'Solidez defensiva', desc: 'Refuerza entrada, marcaje y cobertura.' },
  { id: 'recovery', label: 'Recuperación activa', desc: 'Maximiza la recuperación de fatiga entre partidos.' },
];

export function Training({ state, userClub, onUpdateTraining, onStateChanged }: TrainingProps) {
  const [, setVersion] = useState(0);
  const squad = state.players
    .filter((p) => p.clubId === userClub.id)
    .sort((a, b) => b.overall - a.overall);
  const injured = squad.filter((p) => p.injuredUntil && p.injuredUntil > state.currentDate);
  const report = getClubTrainingReport(state, userClub);

  if (!userClub.weeklySchedule || userClub.weeklySchedule.length !== 7) {
    userClub.weeklySchedule = createDefaultWeeklySchedule();
  }
  const schedule = userClub.weeklySchedule;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            ENTRENAMIENTO Y PREPARACIÓN
          </h1>
          <p className="text-xs text-slate-400">
            Instalaciones nivel {userClub.trainingFacility}/5 · Planifica sesiones semanales y entrenamiento individual.
          </p>
        </div>
      </div>

      {/* Staff Training Report KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 text-xs">
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Carga semanal</div>
          <strong className="mt-1 block font-mono-num text-lg text-sky-400">{report.loadScore}%</strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Físico medio</div>
          <strong className="mt-1 block font-mono-num text-lg text-emerald-400">
            {report.avgFitnessPct}%
          </strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Riesgo lesión</div>
          <strong
            className={`mt-1 block text-base font-extrabold ${
              report.injuryRiskLabel === 'Alto'
                ? 'text-rose-400'
                : report.injuryRiskLabel === 'Moderado'
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          >
            {report.injuryRiskLabel}
          </strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">En progresión</div>
          <strong className="mt-1 block font-mono-num text-lg text-white">
            {report.progressingCount} jug.
          </strong>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3">
          <div className="text-[11px] text-slate-400">Media preparadores</div>
          <strong className="mt-1 block font-mono-num text-lg text-amber-300">
            {report.staffCoachRating}/99
          </strong>
        </div>
      </div>

      {/* Weekly Calendar Editor (Lun-Dom) */}
      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Calendario semanal de sesiones (Lunes a Domingo)
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['light', 'Intensidad Suave'],
                ['medium', 'Moderada'],
                ['intense', 'Intensa'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onUpdateTraining(userClub.trainingFocus, id)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-bold ${
                  userClub.trainingIntensity === id
                    ? 'bg-[#10B981] text-slate-950'
                    : 'bg-[#131E31] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {schedule.map((slot, idx) => (
            <div key={slot.day} className="space-y-1.5 rounded border border-slate-800 bg-[#131E31] p-2.5">
              <div className="font-extrabold text-sky-400">{slot.day}</div>
              <select
                value={slot.session}
                onChange={(e) => {
                  schedule[idx] = {
                    ...slot,
                    session: e.target.value as TrainingFocus | 'rest',
                  };
                  setVersion((v) => v + 1);
                  onStateChanged?.(`Sesión del ${slot.day} actualizada.`);
                }}
                className="w-full rounded border border-slate-700 bg-[#09101D] p-1 text-[11px] text-white"
              >
                <option value="balanced">Equilibrado</option>
                <option value="physical">Físico</option>
                <option value="tactical">Táctica</option>
                <option value="technical">Técnica</option>
                <option value="attacking">Ataque</option>
                <option value="defending">Defensa</option>
                <option value="recovery">Recuperación</option>
                <option value="rest">Descanso</option>
              </select>
              <select
                disabled={slot.session === 'rest'}
                value={slot.intensity}
                onChange={(e) => {
                  schedule[idx] = {
                    ...slot,
                    intensity: e.target.value as TrainingIntensity,
                  };
                  setVersion((v) => v + 1);
                  onStateChanged?.();
                }}
                className="w-full rounded border border-slate-700 bg-[#09101D] p-1 text-[11px] text-slate-300 disabled:opacity-40"
              >
                <option value="light">Suave</option>
                <option value="medium">Media</option>
                <option value="intense">Intensa</option>
              </select>
            </div>
          ))}
        </div>
      </section>

      {/* Global Focus Presets */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {FOCUSES.map((item) => {
          const active = userClub.trainingFocus === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onUpdateTraining(item.id, userClub.trainingIntensity)}
              className={`cursor-pointer rounded-md border p-3 text-left transition-colors ${
                active
                  ? 'border-[#10B981] bg-emerald-500/15'
                  : 'border-slate-800 bg-[#0D1524] hover:bg-[#131E31]'
              }`}
            >
              <div className="text-xs font-extrabold text-white">{item.label}</div>
              <p className="mt-1 text-[11px] text-slate-400">{item.desc}</p>
            </button>
          );
        })}
      </section>

      {/* Individual Player Training + Medical Room */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_0.8fr]">
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Entrenamiento individual por futbolista
          </h2>
          <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
            {squad.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded bg-[#131E31] px-3 py-1.5"
              >
                <div className="min-w-0">
                  <span className="font-mono-num text-[10px] text-sky-400">{p.primaryPosition}</span>{' '}
                  <strong className="text-white">{p.displayName}</strong>{' '}
                  <span className="font-mono-num text-[11px] text-slate-400">
                    ({p.overall}/{p.potential})
                  </span>
                  {(p.developmentDelta ?? 0) !== 0 && (
                    <span
                      className={`ml-1.5 font-mono-num text-[10px] font-bold ${
                        (p.developmentDelta ?? 0) > 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {(p.developmentDelta ?? 0) > 0 ? `+${p.developmentDelta}` : p.developmentDelta}
                    </span>
                  )}
                </div>
                <select
                  aria-label={`Plan individual de ${p.displayName}`}
                  value={p.individualTraining ?? 'balanced'}
                  onChange={(e) => {
                    setPlayerIndividualTraining(p, e.target.value as IndividualTrainingFocus);
                    setVersion((v) => v + 1);
                    onStateChanged?.();
                  }}
                  className="rounded border border-slate-700 bg-[#09101D] px-2 py-1 text-[11px] text-white"
                >
                  <option value="balanced">Equilibrado</option>
                  <option value="physical">Físico</option>
                  <option value="technical">Técnica</option>
                  <option value="tactical">Táctica</option>
                  <option value="attacking">Ataque</option>
                  <option value="defending">Defensa</option>
                  <option value="finishing">Remate</option>
                  <option value="passing">Pase</option>
                </select>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Enfermería ({injured.length})
          </h2>
          {injured.length === 0 ? (
            <p className="text-emerald-400">Toda la plantilla está disponible para entrenar.</p>
          ) : (
            <div className="space-y-1.5">
              {injured.map((p) => (
                <div
                  key={p.id}
                  className="flex justify-between rounded border border-rose-500/25 bg-rose-950/20 px-3 py-2"
                >
                  <span className="font-bold text-white">{p.displayName}</span>
                  <span className="font-mono-num text-rose-300">
                    {p.injuryReason} · {p.injuredUntil}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
