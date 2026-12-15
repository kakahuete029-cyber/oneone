import { useMemo, useState } from 'react';
import type { CareerClub, CareerState, FinancialLedgerEntry } from '../../career/CareerState';
import { clubWeeklyWageBill } from '../../career/FinanceEngine';

export interface FinancesProps {
  state: CareerState;
  userClub: CareerClub;
}

export function Finances({ state, userClub }: FinancesProps) {
  const [catFilter, setCatFilter] = useState<'all' | 'income' | 'expense'>('all');
  const weeklyWages = clubWeeklyWageBill(state, userClub.id);
  const staffWages = state.staff
    .filter((s) => s.clubId === userClub.id)
    .reduce((sum, s) => sum + s.weeklyWage, 0);

  const userLedger = useMemo(
    () => state.finances.filter((f) => f.clubId === userClub.id),
    [state.finances, userClub.id]
  );

  const summary = useMemo(() => {
    const byCat: Record<FinancialLedgerEntry['category'], { label: string; in: number; out: number }> = {
      matchday: { label: 'Taquilla', in: 0, out: 0 },
      tv: { label: 'TV y patrocinio', in: 0, out: 0 },
      prize: { label: 'Premios', in: 0, out: 0 },
      transfer_in: { label: 'Ventas', in: 0, out: 0 },
      transfer_out: { label: 'Fichajes', in: 0, out: 0 },
      wages: { label: 'Nóminas', in: 0, out: 0 },
      facilities: { label: 'Obras', in: 0, out: 0 },
      staff: { label: 'Técnicos', in: 0, out: 0 },
      loan: { label: 'Cesiones', in: 0, out: 0 },
    };
    let totalIn = 0;
    let totalOut = 0;
    for (const e of userLedger) {
      if (e.amount >= 0) {
        totalIn += e.amount;
        byCat[e.category].in += e.amount;
      } else {
        totalOut += Math.abs(e.amount);
        byCat[e.category].out += Math.abs(e.amount);
      }
    }
    return {
      totalIn,
      totalOut,
      rows: Object.values(byCat).filter((r) => r.in > 0 || r.out > 0),
    };
  }, [userLedger]);

  const filteredLedger = userLedger.filter((e) => {
    if (catFilter === 'income') return e.amount >= 0;
    if (catFilter === 'expense') return e.amount < 0;
    return true;
  });

  const maxCatVal = Math.max(
    1,
    ...summary.rows.flatMap((r) => [r.in, r.out])
  );

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          FINANZAS Y PRESUPUESTO
        </h1>
        <p className="text-xs text-slate-400">
          Contabilidad del club, masa salarial, deuda, previsión económica y libro mayor
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5">
          <div className="text-[11px] text-slate-400">Balance en caja</div>
          <div className="mt-1 font-mono-num text-lg font-extrabold text-emerald-400">
            {(userClub.balance / 1_000_000).toFixed(2)} M€
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5">
          <div className="text-[11px] text-slate-400">Presupuesto fichajes</div>
          <div className="mt-1 font-mono-num text-lg font-extrabold text-sky-400">
            {(userClub.transferBudget / 1_000_000).toFixed(2)} M€
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5">
          <div className="text-[11px] text-slate-400">Nóminas plantilla + staff/sem</div>
          <div className="mt-1 font-mono-num text-lg font-extrabold text-amber-300">
            {(weeklyWages + staffWages).toLocaleString('es-ES')} €
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5">
          <div className="text-[11px] text-slate-400">Límite salarial/sem</div>
          <div className="mt-1 font-mono-num text-lg font-extrabold text-white">
            {userClub.wageBudget.toLocaleString('es-ES')} €
          </div>
        </div>
        <div className="rounded-md border border-slate-800 bg-[#0D1524] p-3.5">
          <div className="text-[11px] text-slate-400">Deuda del club</div>
          <div className="mt-1 font-mono-num text-lg font-extrabold text-rose-400">
            {((userClub.debt ?? 0) / 1_000_000).toFixed(2)} M€
          </div>
        </div>
      </div>

      {/* SVG Financial Flow Breakdown */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_1fr]">
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Balance de ingresos vs gastos acumulados
          </h2>
          <div className="mb-3 grid grid-cols-2 gap-2.5">
            <div className="rounded bg-[#131E31] p-2.5">
              <span className="text-slate-400">Ingresos totales</span>
              <strong className="mt-0.5 block font-mono-num text-sm text-emerald-400">
                +{(summary.totalIn / 1_000_000).toFixed(2)} M€
              </strong>
            </div>
            <div className="rounded bg-[#131E31] p-2.5">
              <span className="text-slate-400">Gastos totales</span>
              <strong className="mt-0.5 block font-mono-num text-sm text-rose-400">
                -{(summary.totalOut / 1_000_000).toFixed(2)} M€
              </strong>
            </div>
          </div>

          {summary.rows.length === 0 ? (
            <p className="text-slate-400">
              Los gráficos contables se poblarán al avanzar los primeros partidos y nóminas semanales.
            </p>
          ) : (
            <svg
              viewBox={`0 0 420 ${summary.rows.length * 32 + 12}`}
              className="w-full"
              role="img"
              aria-label="Desglose financiero por partidas"
            >
              {summary.rows.map((row, idx) => {
                const y = idx * 32 + 6;
                const inW = Math.round((row.in / maxCatVal) * 260);
                const outW = Math.round((row.out / maxCatVal) * 260);
                return (
                  <g key={row.label}>
                    <text x={0} y={y + 13} fill="#CBD5E1" fontSize="10" fontWeight="700">
                      {row.label}
                    </text>
                    <rect x={95} y={y + 2} width={Math.max(2, inW)} height={8} rx={2} fill="#10B981" />
                    <rect x={95} y={y + 13} width={Math.max(2, outW)} height={8} rx={2} fill="#F43F5E" />
                    <text x={365} y={y + 14} fill="#94A3B8" fontSize="9" textAnchor="end">
                      {((row.in - row.out) / 1_000_000).toFixed(2)}M
                    </text>
                  </g>
                );
              })}
            </svg>
          )}
        </section>

        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Libro mayor ({filteredLedger.length})
            </h2>
            <div className="flex gap-1">
              {(
                [
                  ['all', 'Todo'],
                  ['income', 'Ingresos'],
                  ['expense', 'Gastos'],
                ] as const
              ).map(([id, lbl]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setCatFilter(id)}
                  className={`cursor-pointer rounded px-2 py-1 text-[10px] font-bold ${
                    catFilter === id
                      ? 'bg-[#10B981] text-slate-950'
                      : 'bg-[#131E31] text-slate-400'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {filteredLedger.length === 0 ? (
            <p className="text-slate-400">
              Sin movimientos registrados para este filtro todavía.
            </p>
          ) : (
            <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
              {filteredLedger.slice(0, 80).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded bg-[#131E31] px-3 py-1.5"
                >
                  <div className="min-w-0">
                    <span className="mr-2 font-mono-num text-[10px] text-slate-400">
                      {entry.date}
                    </span>
                    <span className="truncate font-semibold text-slate-200">
                      {entry.description}
                    </span>
                  </div>
                  <strong
                    className={`ml-2 shrink-0 font-mono-num ${
                      entry.amount >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {entry.amount >= 0 ? '+' : ''}
                    {entry.amount.toLocaleString('es-ES')} €
                  </strong>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
