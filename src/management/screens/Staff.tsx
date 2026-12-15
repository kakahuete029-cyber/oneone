import { UserMinus, UserPlus } from 'lucide-react';
import { useState } from 'react';
import {
  fireStaffMember,
  hireStaffMember,
  renewStaffContract,
} from '../../career/BoardEngine';
import type { CareerClub, CareerState, StaffRole } from '../../career/CareerState';
import { Tabs } from '../ui/Tabs';

export interface StaffProps {
  state: CareerState;
  userClub: CareerClub;
  onRefresh?: () => void;
}

const ROLE_FILTERS: readonly ('all' | StaffRole)[] = [
  'all',
  'Segundo entrenador',
  'Preparador',
  'Preparador físico',
  'Ojeador jefe',
  'Ojeador',
  'Jefe médico',
  'Fisioterapeuta',
  'Analista',
  'Director de cantera',
  'Entrenador juvenil',
];

export function Staff({ state, userClub, onRefresh }: StaffProps) {
  const [tab, setTab] = useState<'club' | 'market'>('club');
  const [roleFilter, setRoleFilter] = useState<'all' | StaffRole>('all');
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [, setTick] = useState(0);

  const clubStaff = state.staff.filter((s) => s.clubId === userClub.id);
  const marketStaff = state.staff
    .filter((s) => s.clubId !== userClub.id)
    .filter((s) => (roleFilter === 'all' ? true : s.role === roleFilter))
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 36);

  const coach = state.coaches.find((c) => c.clubId === userClub.id);
  const totalStaffWages = clubStaff.reduce((s, m) => s + m.weeklyWage, 0);

  function notify(res: { ok: boolean; message: string }) {
    setFeedback({ ok: res.ok, text: res.message });
    setTick((t) => t + 1);
    onRefresh?.();
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            CUERPO TÉCNICO · {userClub.name.toUpperCase()}
          </h1>
          <p className="text-xs text-slate-400">
            {clubStaff.length} técnicos en nómina · Coste semanal:{' '}
            <strong className="font-mono-num text-white">
              {totalStaffWages.toLocaleString('es-ES')} €/sem
            </strong>
          </p>
        </div>

        <Tabs
          active={tab}
          onChange={setTab}
          items={[
            { id: 'club', label: `Equipo técnico (${clubStaff.length})` },
            { id: 'market', label: 'Contratar técnicos' },
          ]}
        />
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

      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
        <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
          Primer entrenador
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-base font-extrabold text-white">{state.managerName}</span>
            <span className="ml-2 text-slate-400">
              {state.managerProfile?.experience ?? 'Profesional'} · Estilo{' '}
              {state.managerProfile?.tacticalStyle ?? coach?.philosophy ?? 'Equilibrado'}
            </span>
          </div>
          <span className="rounded border border-slate-700 bg-[#131E31] px-2.5 py-1 font-mono-num text-emerald-400">
            Reputación {state.managerProfile?.reputation ?? userClub.reputation}/100
          </span>
        </div>
      </section>

      {tab === 'club' ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {clubStaff.map((member) => (
            <div
              key={member.id}
              className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                    {member.role}
                  </span>
                  <span className="rounded bg-[#131E31] px-2 py-0.5 font-mono-num font-extrabold text-emerald-400">
                    {member.rating}/99
                  </span>
                </div>
                <div className="mt-1.5 text-sm font-extrabold text-white">{member.name}</div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {member.nationality ?? 'España'} · {member.specialty ?? member.role} ·{' '}
                  {member.experience ?? 6} años exp.
                </div>
                <div className="mt-2.5 flex justify-between border-t border-slate-800 pt-2 text-[11px] text-slate-300">
                  <span className="font-mono-num">
                    {member.weeklyWage.toLocaleString('es-ES')} €/sem
                  </span>
                  <span className="font-mono-num text-slate-400">
                    Hasta {member.contractExpiresAt ?? `${state.season + 2}-06-30`}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    notify(
                      renewStaffContract(
                        state,
                        member.id,
                        Math.round(member.weeklyWage * 1.05),
                        3
                      )
                    )
                  }
                  className="flex-1 cursor-pointer rounded border border-emerald-500/40 bg-emerald-500/15 py-1.5 font-bold text-emerald-300 hover:bg-emerald-500/25"
                >
                  Renovar (+3 años)
                </button>
                <button
                  type="button"
                  onClick={() => notify(fireStaffMember(state, member.id, userClub))}
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 font-bold text-rose-300 hover:bg-rose-500/20"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  <span>Rescindir</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {ROLE_FILTERS.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRoleFilter(r)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-bold ${
                  roleFilter === r
                    ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                    : 'bg-[#0D1524] text-slate-400 hover:text-white'
                }`}
              >
                {r === 'all' ? 'Todos los cargos' : r}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {marketStaff.map((member) => {
              const cost = member.clubId ? member.weeklyWage * 12 : member.weeklyWage * 4;
              return (
                <div
                  key={member.id}
                  className="flex flex-col justify-between rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400">
                        {member.role}
                      </span>
                      <span className="rounded bg-[#131E31] px-2 py-0.5 font-mono-num font-extrabold text-emerald-400">
                        {member.rating}/99
                      </span>
                    </div>
                    <div className="mt-1.5 text-sm font-extrabold text-white">{member.name}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">
                      {member.clubId ? `En ${member.clubId}` : 'Agente libre'} ·{' '}
                      {member.specialty ?? member.role}
                    </div>
                    <div className="mt-2 flex justify-between text-[11px] text-slate-300">
                      <span className="font-mono-num">
                        {member.weeklyWage.toLocaleString('es-ES')} €/sem
                      </span>
                      <span className="font-mono-num text-amber-300">
                        Coste firma {(cost / 1000).toFixed(0)} k€
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => notify(hireStaffMember(state, member.id, userClub))}
                    className="mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded bg-[#10B981] py-2 font-extrabold text-slate-950 hover:bg-[#22C55E]"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    <span>Contratar técnico</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
