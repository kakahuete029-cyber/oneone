import { useState } from 'react';
import {
  requestBoardAction,
  upgradeFacility,
  type BoardRequestKind,
} from '../../career/BoardEngine';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { ClubBadge } from '../ui/ClubBadge';

export interface ClubProps {
  state: CareerState;
  userClub: CareerClub;
  onRefresh: () => void;
}

const FACILITY_META = [
  {
    key: 'trainingFacility' as const,
    title: 'Ciudad deportiva y entrenamiento',
    desc: 'Acelera el progreso diario y técnico de la plantilla y reduce el riesgo de sobrecargas.',
  },
  {
    key: 'youthFacility' as const,
    title: 'Academia y cantera',
    desc: 'Eleva el nivel potencial y actual de las promociones juveniles cada verano.',
  },
  {
    key: 'scoutingNetwork' as const,
    title: 'Red de ojeadores',
    desc: 'Aumenta la velocidad de informes detallados y cobertura sobre jugadores.',
  },
];

const BOARD_REQUESTS: Array<{ kind: BoardRequestKind; label: string; desc: string }> = [
  {
    kind: 'transfer_budget',
    label: 'Ampliar presupuesto fichajes',
    desc: 'Solicita fondos adicionales para reforzar el mercado.',
  },
  {
    kind: 'wage_budget',
    label: 'Ampliar límite salarial',
    desc: 'Eleva un 15% el margen salarial semanal.',
  },
  {
    kind: 'facilities',
    label: 'Invertir en ciudad deportiva',
    desc: 'Financia una mejora de entrenamiento.',
  },
  {
    kind: 'contract_renewal',
    label: 'Solicitar renovación',
    desc: 'Ratifica tu continuidad al frente del banquillo.',
  },
];

export function Club({ state, userClub, onRefresh }: ClubProps) {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const headCoach = state.coaches.find((c) => c.clubId === userClub.id);
  const usedRequests = userClub.boardRequestsUsedSeason ?? 0;

  const handleUpgrade = (facility: 'trainingFacility' | 'youthFacility' | 'scoutingNetwork') => {
    const res = upgradeFacility(state, userClub, facility);
    setFeedback({ ok: res.ok, text: res.message });
    onRefresh();
  };

  const handleBoardRequest = (kind: BoardRequestKind) => {
    const res = requestBoardAction(state, userClub, kind);
    setFeedback({ ok: res.ok, text: res.message });
    onRefresh();
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          CLUB Y DIRECTIVA
        </h1>
        <p className="text-xs text-slate-400">
          Identidad institucional, confianza de la directiva, peticiones al consejo e infraestructuras
        </p>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded border px-3.5 py-2 text-xs font-bold ${
            feedback.ok
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
              : 'border-rose-500/40 bg-rose-950/30 text-rose-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-slate-800 bg-[#0D1524] p-4 sm:p-5">
        <div className="flex items-center gap-4">
          <ClubBadge
            id={userClub.id}
            primary={userClub.primary}
            secondary={userClub.secondary}
            size="lg"
          />
          <div>
            <h2 className="font-display text-2xl font-extrabold text-white">{userClub.name}</h2>
            <p className="text-xs text-slate-400">
              Estadio {userClub.stadiumName} · Aforo{' '}
              {userClub.stadiumCapacity.toLocaleString('es-ES')} espectadores · {userClub.division}ª División
            </p>
            <p className="mt-1 text-xs text-sky-400">
              Mánager: {state.managerName} ·{' '}
              {state.managerProfile?.experience ?? 'Profesional'}
              {headCoach ? ` · Filosofía club: ${headCoach.philosophy}` : ''}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
          <div className="rounded border border-slate-800 bg-[#131E31] px-3 py-2">
            <div className="text-slate-400">Reputación</div>
            <strong className="font-mono-num text-base text-white">{userClub.reputation}/100</strong>
          </div>
          <div className="rounded border border-slate-800 bg-[#131E31] px-3 py-2">
            <div className="text-slate-400">Directiva</div>
            <strong
              className={`font-mono-num text-base ${
                userClub.boardConfidence >= 65
                  ? 'text-emerald-400'
                  : userClub.boardConfidence >= 40
                    ? 'text-amber-400'
                    : 'text-rose-400'
              }`}
            >
              {userClub.boardConfidence}%
            </strong>
          </div>
          <div className="rounded border border-slate-800 bg-[#131E31] px-3 py-2">
            <div className="text-slate-400">Afición</div>
            <strong className="font-mono-num text-base text-sky-400">{userClub.fanMood}%</strong>
          </div>
        </div>
      </section>

      {/* Board Confidence Gauge & Petitions */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Objetivo de temporada y estado del cargo
          </div>
          <div className="mt-2 text-sm font-extrabold text-amber-300">{userClub.objective}</div>

          <div className="mt-3">
            <div className="flex justify-between text-[11px]">
              <span className="text-slate-400">Seguridad en el puesto</span>
              <span className="font-mono-num font-bold text-white">
                {userClub.boardConfidence >= 70
                  ? 'Respaldo total'
                  : userClub.boardConfidence >= 45
                    ? 'Estable'
                    : 'Bajo vigilancia'}
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-sm bg-[#09101D]">
              <div
                className={`h-full ${
                  userClub.boardConfidence >= 65
                    ? 'bg-emerald-400'
                    : userClub.boardConfidence >= 45
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
                style={{ width: `${userClub.boardConfidence}%` }}
              />
            </div>
          </div>
        </section>

        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <div className="mb-2.5 flex items-center justify-between">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Peticiones a la directiva
            </span>
            <span className="font-mono-num text-[11px] text-slate-400">
              Disponibles: {Math.max(0, 3 - usedRequests)}/3
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {BOARD_REQUESTS.map((req) => (
              <button
                key={req.kind}
                type="button"
                disabled={usedRequests >= 3}
                onClick={() => handleBoardRequest(req.kind)}
                className="cursor-pointer rounded border border-slate-800 bg-[#131E31] p-2.5 text-left transition-colors hover:border-emerald-500/40 hover:bg-[#192841] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <div className="font-bold text-white">{req.label}</div>
                <div className="mt-0.5 text-[10px] text-slate-400">{req.desc}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {FACILITY_META.map((item) => {
          const level = userClub[item.key];
          const cost = level * 2_200_000;
          const maxed = level >= 5;
          return (
            <div
              key={item.key}
              className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#0D1524] p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-white">{item.title}</h3>
                  <span className="rounded bg-[#131E31] px-2 py-0.5 font-mono-num text-xs font-extrabold text-emerald-400">
                    Nv. {level}/5
                  </span>
                </div>
                <p className="mt-2 text-xs text-slate-400">{item.desc}</p>
                <div className="mt-3 flex gap-1">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <div
                      key={step}
                      className={`h-2 flex-1 rounded-sm ${
                        step <= level ? 'bg-[#10B981]' : 'bg-[#131E31]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                disabled={maxed}
                onClick={() => handleUpgrade(item.key)}
                className="mt-4 w-full cursor-pointer rounded bg-[#162842] py-2 text-xs font-extrabold text-white hover:bg-[#1E3659] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {maxed
                  ? 'Nivel máximo alcanzado'
                  : `Ampliar instalación (${(cost / 1_000_000).toFixed(1)} M€)`}
              </button>
            </div>
          );
        })}
      </section>
    </div>
  );
}
