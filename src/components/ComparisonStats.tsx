import type { ProfessionalEngine } from '../engine/ProfessionalEngine';
import type { MatchState } from '../sim/types';

interface Props {
  state: MatchState;
  engine: ProfessionalEngine;
}

interface Metric {
  label: string;
  a: number;
  b: number;
  decimal?: boolean;
  suffix?: string;
}

export function ComparisonStats({ state, engine }: Props) {
  const home = engine.analytics.teams[0];
  const away = engine.analytics.teams[1];

  const total = state.possession[0] + state.possession[1];
  const possessionA = total ? Math.round((state.possession[0] / total) * 100) : 50;

  const accuracy = (completed: number, attempted: number) =>
    attempted ? Math.round((completed / attempted) * 100) : 0;

  const rows: Metric[] = [
    { label: 'Posesión', a: possessionA, b: 100 - possessionA, suffix: '%' },
    { label: 'Disparos', a: state.shots[0], b: state.shots[1] },
    { label: 'Goles esperados', a: home.xg, b: away.xg, decimal: true },
    { label: 'Asistencias esperadas', a: home.xa, b: away.xa, decimal: true },
    { label: 'Pases completados', a: home.completedPasses, b: away.completedPasses },
    {
      label: 'Precisión de pase',
      a: accuracy(home.completedPasses, home.attemptedPasses),
      b: accuracy(away.completedPasses, away.attemptedPasses),
      suffix: '%',
    },
    { label: 'Pases progresivos', a: home.progressivePasses, b: away.progressivePasses },
    { label: 'Recuperaciones', a: home.recoveries, b: away.recoveries },
    { label: 'Recuperaciones altas', a: home.highRecoveries, b: away.highRecoveries },
    { label: 'Ataques peligrosos', a: home.dangerousAttacks, b: away.dangerousAttacks },
    { label: 'Regates intentados', a: state.dribbles[0], b: state.dribbles[1] },
    {
      label: 'Errores que acaban en tiro',
      a: home.defensiveErrorsLeadingToShot,
      b: away.defensiveErrorsLeadingToShot,
    },
  ];

  return (
    <section className="rounded-xl border border-white/10 bg-[#101e31] p-5">
      <div className="mb-5 flex items-center justify-between">
        <div>
          <div className="text-xs font-bold text-[#ff8197]">
            {state.options?.homeName ?? 'Madrid'}
          </div>
          <div className="mt-1 text-3xl font-black">{state.score[0]}</div>
        </div>

        <div className="text-center">
          <div className="text-xs font-bold tracking-widest text-[#8ca8c4]">ESTADÍSTICAS</div>
          <div className="mt-1 text-xl font-bold">{Math.floor(state.matchTime / 60)}&apos;</div>
        </div>

        <div className="text-right">
          <div className="text-xs font-bold text-[#9ac8ff]">
            {state.options?.awayName ?? 'Barcelona'}
          </div>
          <div className="mt-1 text-3xl font-black">{state.score[1]}</div>
        </div>
      </div>

      <div className="space-y-4">
        {rows.map((row) => {
          const totalValue = row.a + row.b;
          const percentage = totalValue > 0 ? (row.a / totalValue) * 100 : 0;
          const format = (value: number) =>
            (row.decimal ? value.toFixed(2) : String(value)) + (row.suffix ?? '');

          return (
            <div key={row.label}>
              <div className="mb-1.5 flex items-center justify-between text-xs tabular-nums">
                <strong className="text-[#ff8197]">{format(row.a)}</strong>
                <span className="text-[#b8cce4]">{row.label}</span>
                <strong className="text-[#9ac8ff]">{format(row.b)}</strong>
              </div>
              <div className="flex h-1.5 overflow-hidden rounded-full bg-[#27374e]">
                {totalValue > 0 && (
                  <>
                    <div
                      className="rounded-l-full bg-[#ed4766] transition-all duration-300"
                      style={{ width: `${percentage}%` }}
                    />
                    <div
                      className="rounded-r-full bg-[#669feb] transition-all duration-300"
                      style={{ width: `${100 - percentage}%` }}
                    />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
