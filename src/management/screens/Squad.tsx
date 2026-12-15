import { ArrowUpDown, GitCompare, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { calculateAge } from '../../career/PlayerAging';
import { selectBestLineup } from '../../engine/ai/SquadSelection';
import type { PersistentPlayer } from '../../data/players';
import { AttributeBar } from '../ui/AttributeBar';
import { DataTable, type DataColumn } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { Tabs } from '../ui/Tabs';

export interface SquadProps {
  state: CareerState;
  userClub: CareerClub;
  onSelectPlayer: (playerId: string) => void;
  onAutoPickLineup: (starters: string[], bench: string[]) => void;
  onToggleStarter: (playerId: string) => void;
}

type SquadTab = 'general' | 'attributes' | 'contracts' | 'stats' | 'medical';
type SortKey = 'role' | 'name' | 'age' | 'overall' | 'potential' | 'fitness' | 'morale' | 'value' | 'wage' | 'goals';

export function Squad({
  state,
  userClub,
  onSelectPlayer,
  onAutoPickLineup,
  onToggleStarter,
}: SquadProps) {
  const [filter, setFilter] = useState<'all' | 'GK' | 'DEF' | 'MID' | 'ATT'>('all');
  const [tab, setTab] = useState<SquadTab>('general');
  const [query, setQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('role');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const starterSet = new Set(userClub.lineupPlayerIds);
  const benchSet = new Set(userClub.benchPlayerIds);

  const fullRoster = useMemo(
    () => state.players.filter((p) => p.clubId === userClub.id),
    [state.players, userClub.id]
  );

  const squad = useMemo(() => {
    const q = query.trim().toLowerCase();
    return fullRoster
      .filter((p) => {
        if (filter === 'GK') return p.primaryPosition === 'POR';
        if (filter === 'DEF') return ['LD', 'DFC', 'LI'].includes(p.primaryPosition);
        if (filter === 'MID') return ['MCD', 'MC', 'MCO'].includes(p.primaryPosition);
        if (filter === 'ATT') return ['ED', 'EI', 'DC'].includes(p.primaryPosition);
        return true;
      })
      .filter(
        (p) =>
          !q ||
          `${p.firstName} ${p.lastName} ${p.displayName} ${p.nationality} #${p.shirtNumber}`
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'role') {
          const sa = starterSet.has(a.id) ? 0 : benchSet.has(a.id) ? 1 : 2;
          const sb = starterSet.has(b.id) ? 0 : benchSet.has(b.id) ? 1 : 2;
          cmp = sa !== sb ? sa - sb : b.overall - a.overall;
        } else if (sortKey === 'name') {
          cmp = a.lastName.localeCompare(b.lastName);
        } else if (sortKey === 'age') {
          cmp =
            calculateAge(a.birthDate, state.currentDate) -
            calculateAge(b.birthDate, state.currentDate);
        } else if (sortKey === 'overall') {
          cmp = a.overall - b.overall;
        } else if (sortKey === 'potential') {
          cmp = a.potential - b.potential;
        } else if (sortKey === 'fitness') {
          cmp = a.fitness - b.fitness;
        } else if (sortKey === 'morale') {
          cmp = a.morale - b.morale;
        } else if (sortKey === 'value') {
          cmp = a.marketValue - b.marketValue;
        } else if (sortKey === 'wage') {
          cmp = a.contract.weeklyWage - b.contract.weeklyWage;
        } else if (sortKey === 'goals') {
          cmp = a.seasonStats.goals - b.seasonStats.goals;
        }
        return sortDir === 'asc' ? cmp : -cmp;
      });
  }, [fullRoster, filter, query, sortKey, sortDir, state.currentDate, starterSet, benchSet]);

  function toggleCompare(id: string) {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 2) return [prev[1], id];
      return [...prev, id];
    });
  }

  const comparePlayers = compareIds
    .map((id) => fullRoster.find((p) => p.id === id))
    .filter((p): p is PersistentPlayer => Boolean(p));

  const baseCols: DataColumn<PersistentPlayer>[] = [
    {
      key: 'cmp',
      header: 'Cmp',
      align: 'center',
      render: (p) => (
        <input
          type="checkbox"
          aria-label={`Comparar a ${p.displayName}`}
          checked={compareIds.includes(p.id)}
          onClick={(e) => e.stopPropagation()}
          onChange={() => toggleCompare(p.id)}
          className="h-3.5 w-3.5 cursor-pointer accent-[#10B981]"
        />
      ),
    },
    {
      key: 'role',
      header: 'Rol',
      render: (p) => {
        const isStarter = starterSet.has(p.id);
        const isBench = benchSet.has(p.id);
        return (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleStarter(p.id);
            }}
            className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-extrabold ${
              isStarter
                ? 'bg-[#10B981] text-slate-950'
                : isBench
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'bg-[#131E31] text-slate-400'
            }`}
          >
            {isStarter ? 'TITULAR' : isBench ? 'SUPLENTE' : 'RESERVA'}
          </button>
        );
      },
    },
    {
      key: 'pos',
      header: 'Pos',
      render: (p) => (
        <span className="rounded bg-[#131E31] px-1.5 py-0.5 font-mono-num text-[11px] font-bold text-sky-400">
          {p.primaryPosition}
        </span>
      ),
    },
    {
      key: 'name',
      header: 'Futbolista',
      render: (p) => (
        <div className="flex items-center gap-1.5">
          <span className="font-mono-num text-[11px] text-slate-400">#{p.shirtNumber}</span>
          <span className="font-bold text-white">
            {p.firstName} {p.lastName}
          </span>
          {p.loanFromClubId && (
            <span className="rounded bg-indigo-500/20 px-1 py-0.5 text-[9px] font-bold text-indigo-300">
              CED
            </span>
          )}
          {p.injuredUntil && p.injuredUntil > state.currentDate && (
            <span className="rounded bg-rose-500/20 px-1 py-0.5 text-[9px] font-bold text-rose-300">
              LES
            </span>
          )}
          {p.suspendedMatches > 0 && (
            <span className="rounded bg-amber-500/20 px-1 py-0.5 text-[9px] font-bold text-amber-300">
              SAN
            </span>
          )}
        </div>
      ),
    },
  ];

  const tabCols: Record<SquadTab, DataColumn<PersistentPlayer>[]> = {
    general: [
      {
        key: 'age',
        header: 'Edad',
        align: 'center',
        render: (p) => calculateAge(p.birthDate, state.currentDate),
      },
      {
        key: 'nat',
        header: 'Nac.',
        render: (p) => <span className="text-slate-300">{p.nationality}</span>,
      },
      {
        key: 'ovr',
        header: 'Cal / Pot',
        align: 'center',
        render: (p) => (
          <span className="font-mono-num font-bold">
            <span className="text-emerald-400">{p.overall}</span> /{' '}
            <span className="text-slate-400">{p.potential}</span>
          </span>
        ),
      },
      {
        key: 'fit',
        header: 'Físico',
        align: 'center',
        render: (p) => `${Math.round(p.fitness * 100)}%`,
      },
      {
        key: 'morale',
        header: 'Moral',
        align: 'center',
        render: (p) => p.morale,
      },
      {
        key: 'sharp',
        header: 'Forma',
        align: 'center',
        render: (p) => `${Math.round(p.sharpness)}%`,
      },
      {
        key: 'wage',
        header: 'Salario',
        align: 'right',
        render: (p) => `${(p.contract.weeklyWage / 1_000).toFixed(1)} k€`,
      },
      {
        key: 'val',
        header: 'Valor',
        align: 'right',
        render: (p) => `${(p.marketValue / 1_000_000).toFixed(1)} M€`,
      },
    ],
    attributes: [
      { key: 'pac', header: 'Rit', align: 'center', render: (p) => p.attributes.pace },
      { key: 'pas', header: 'Pas', align: 'center', render: (p) => p.attributes.passing },
      { key: 'dri', header: 'Reg', align: 'center', render: (p) => p.attributes.dribbling },
      { key: 'fin', header: 'Rem', align: 'center', render: (p) => p.attributes.finishing },
      { key: 'tac', header: 'Ent', align: 'center', render: (p) => p.attributes.tackling },
      { key: 'str', header: 'Fue', align: 'center', render: (p) => p.attributes.strength },
      { key: 'dec', header: 'Dec', align: 'center', render: (p) => p.attributes.decisions },
      { key: 'vis', header: 'Vis', align: 'center', render: (p) => p.attributes.vision },
    ],
    contracts: [
      {
        key: 'wage',
        header: 'Salario/sem',
        align: 'right',
        render: (p) => `${p.contract.weeklyWage.toLocaleString('es-ES')} €`,
      },
      {
        key: 'exp',
        header: 'Fin contrato',
        align: 'center',
        render: (p) => p.contract.expiresAt,
      },
      {
        key: 'clause',
        header: 'Cláusula',
        align: 'right',
        render: (p) => `${(p.contract.releaseClause / 1_000_000).toFixed(1)} M€`,
      },
      {
        key: 'status',
        header: 'Situación',
        render: (p) =>
          p.loanFromClubId
            ? `Cedido hasta ${p.loanExpiresAt}`
            : p.transferListed
              ? 'Transferible'
              : 'En plantilla',
      },
    ],
    stats: [
      { key: 'pj', header: 'PJ', align: 'center', render: (p) => p.seasonStats.appearances },
      { key: 'min', header: 'Min', align: 'center', render: (p) => p.seasonStats.minutes },
      { key: 'g', header: 'G', align: 'center', render: (p) => p.seasonStats.goals },
      { key: 'a', header: 'A', align: 'center', render: (p) => p.seasonStats.assists },
      { key: 'xg', header: 'xG', align: 'center', render: (p) => (p.seasonStats.xg ?? 0).toFixed(1) },
      { key: 'xa', header: 'xA', align: 'center', render: (p) => (p.seasonStats.xa ?? 0).toFixed(1) },
      {
        key: 'rat',
        header: 'Nota',
        align: 'center',
        render: (p) =>
          p.seasonStats.appearances > 0
            ? (p.seasonStats.ratingSum / p.seasonStats.appearances).toFixed(2)
            : '-',
      },
    ],
    medical: [
      {
        key: 'fit',
        header: 'Físico',
        align: 'center',
        render: (p) => `${Math.round(p.fitness * 100)}%`,
      },
      {
        key: 'inj',
        header: 'Estado médico',
        render: (p) =>
          p.injuredUntil && p.injuredUntil > state.currentDate
            ? `${p.injuryReason} (hasta ${p.injuredUntil})`
            : 'Apto',
      },
      {
        key: 'hist',
        header: 'Lesiones previas',
        align: 'center',
        render: (p) => p.injuryHistory?.length ?? 0,
      },
      {
        key: 'cards',
        header: 'TA / TR',
        align: 'center',
        render: (p) => `${p.yellowCards} / ${p.redCards}`,
      },
    ],
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            PLANTILLA · {userClub.name.toUpperCase()}
          </h1>
          <p className="text-xs text-slate-400">
            {fullRoster.length} futbolistas · Titulares {userClub.lineupPlayerIds.length}/11 · Suplentes{' '}
            {userClub.benchPlayerIds.length}/7 · Pulsa en cualquier fila para abrir su perfil completo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={comparePlayers.length !== 2}
            onClick={() => setCompareOpen(true)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-[#131E31] px-3 py-1.5 text-xs font-bold text-sky-300 hover:bg-[#1B2B45] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <GitCompare className="h-3.5 w-3.5" />
            <span>Comparar ({comparePlayers.length}/2)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const picked = selectBestLineup(userClub, fullRoster, state.currentDate);
              onAutoPickLineup(picked.starters, picked.bench);
            }}
            className="cursor-pointer rounded bg-[#10B981] px-3.5 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
          >
            Elegir mejor XI automático
          </button>
        </div>
      </div>

      {/* Filters, Search, and Sort Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0D1524] p-2.5">
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'Todos'],
              ['GK', 'Porteros'],
              ['DEF', 'Defensas'],
              ['MID', 'Medios'],
              ['ATT', 'Atacantes'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`cursor-pointer rounded px-2.5 py-1 text-xs font-bold ${
                filter === id
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-[#131E31] text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded border border-slate-700 bg-[#09101D] px-2.5 py-1">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar jugador..."
              className="w-36 bg-transparent text-xs text-white outline-none sm:w-44"
            />
          </div>

          <div className="flex items-center gap-1">
            <select
              aria-label="Ordenar plantilla por"
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="rounded border border-slate-700 bg-[#09101D] px-2 py-1 text-xs text-white"
            >
              <option value="role">Orden: Rol en equipo</option>
              <option value="overall">Orden: Calidad</option>
              <option value="potential">Orden: Potencial</option>
              <option value="age">Orden: Edad</option>
              <option value="fitness">Orden: Físico</option>
              <option value="morale">Orden: Moral</option>
              <option value="value">Orden: Valor</option>
              <option value="wage">Orden: Salario</option>
              <option value="goals">Orden: Goles</option>
              <option value="name">Orden: Apellido</option>
            </select>
            <button
              type="button"
              onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
              aria-label="Invertir orden"
              className="cursor-pointer rounded border border-slate-700 bg-[#131E31] p-1 text-slate-300 hover:text-white"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      <Tabs
        items={[
          { id: 'general', label: 'Vista general' },
          { id: 'attributes', label: 'Atributos' },
          { id: 'contracts', label: 'Contratos' },
          { id: 'stats', label: 'Estadísticas' },
          { id: 'medical', label: 'Médico y sanciones' },
        ]}
        active={tab}
        onChange={setTab}
      />

      <DataTable
        rows={squad}
        columns={[...baseCols, ...tabCols[tab]]}
        rowKey={(p) => p.id}
        highlightRow={(p) => starterSet.has(p.id)}
        onRowClick={(p) => onSelectPlayer(p.id)}
      />

      {compareOpen && comparePlayers.length === 2 && (
        <Modal
          title="Comparación de futbolistas"
          onClose={() => setCompareOpen(false)}
          maxWidthClass="max-w-3xl"
        >
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              {comparePlayers.map((cp) => (
                <div key={cp.id} className="rounded border border-slate-800 bg-[#131E31] p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-white">
                      {cp.firstName} {cp.lastName}
                    </span>
                    <span className="font-mono-num font-bold text-emerald-400">
                      {cp.overall} / {cp.potential}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">
                    {cp.primaryPosition} · {calculateAge(cp.birthDate, state.currentDate)} años ·{' '}
                    {(cp.marketValue / 1_000_000).toFixed(1)} M€
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {(
                [
                  ['pace', 'Velocidad'],
                  ['acceleration', 'Aceleración'],
                  ['stamina', 'Resistencia'],
                  ['strength', 'Fuerza'],
                  ['passing', 'Pase'],
                  ['vision', 'Visión'],
                  ['dribbling', 'Regate'],
                  ['finishing', 'Remate'],
                  ['tackling', 'Entrada'],
                  ['marking', 'Marcaje'],
                  ['decisions', 'Decisiones'],
                  ['composure', 'Serenidad'],
                ] as const
              ).map(([key, label]) => {
                const v1 = comparePlayers[0].attributes[key];
                const v2 = comparePlayers[1].attributes[key];
                return (
                  <div key={key} className="rounded border border-slate-800 bg-[#0D1524] p-2.5">
                    <div className="mb-1 flex justify-between font-bold">
                      <span className={v1 >= v2 ? 'text-emerald-400' : 'text-slate-300'}>{v1}</span>
                      <span className="text-slate-400">{label}</span>
                      <span className={v2 >= v1 ? 'text-sky-400' : 'text-slate-300'}>{v2}</span>
                    </div>
                    <AttributeBar label={comparePlayers[0].displayName} value={v1} compact />
                    <div className="mt-1">
                      <AttributeBar label={comparePlayers[1].displayName} value={v2} compact />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
