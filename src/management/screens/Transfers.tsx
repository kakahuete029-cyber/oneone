import { Search, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CareerClub, CareerState } from '../../career/CareerState';
import { isTransferWindowOpen } from '../../career/CalendarEngine';
import { calculateAge } from '../../career/PlayerAging';
import {
  loanPlayer,
  respondToIncomingOffer,
  submitNegotiatedTransferOffer,
  toggleShortlist,
} from '../../career/TransferEngine';
import type { PersistentPlayer } from '../../data/players';
import { DataTable, type DataColumn } from '../ui/DataTable';
import { Modal } from '../ui/Modal';
import { Tabs } from '../ui/Tabs';

export interface TransfersProps {
  state: CareerState;
  userClub: CareerClub;
  onSelectPlayer: (playerId: string) => void;
  onStateChanged: (message?: string) => void;
}

export function Transfers({
  state,
  userClub,
  onSelectPlayer,
  onStateChanged,
}: TransfersProps) {
  const [tab, setTab] = useState<'market' | 'free' | 'shortlist' | 'offers' | 'history'>('market');
  const [search, setSearch] = useState('');
  const [posFilter, setPosFilter] = useState<'ALL' | 'GK' | 'DEF' | 'MID' | 'ATT'>('ALL');
  const [maxAge, setMaxAge] = useState<number>(40);
  const [maxPriceM, setMaxPriceM] = useState<number>(150);

  // Negotiation Modal state
  const [negPlayer, setNegPlayer] = useState<PersistentPlayer | null>(null);
  const [negMode, setNegMode] = useState<'transfer' | 'loan' | 'swap'>('transfer');
  const [fee, setFee] = useState(0);
  const [wage, setWage] = useState(5000);
  const [years, setYears] = useState(3);
  const [signingBonus, setSigningBonus] = useState(0);
  const [goalBonus, setGoalBonus] = useState(0);
  const [agentFee, setAgentFee] = useState(0);
  const [sellOnPct, setSellOnPct] = useState(0);
  const [releaseClause, setReleaseClause] = useState(0);
  const [swapPlayerId, setSwapPlayerId] = useState('');
  const [negFeedback, setNegFeedback] = useState<string | null>(null);

  const windowInfo = isTransferWindowOpen(state.currentDate);
  const clubMap = useMemo(() => new Map(state.clubs.map((c) => [c.id, c])), [state.clubs]);
  const shortlistSet = new Set(state.shortlistIds ?? []);
  const ownSquad = state.players.filter((p) => p.clubId === userClub.id);

  function openNegotiation(p: PersistentPlayer) {
    setNegPlayer(p);
    setNegMode('transfer');
    setFee(p.clubId ? Math.round(p.marketValue * 1.1) : 0);
    setWage(Math.max(2500, p.contract.weeklyWage || Math.round(p.overall * 90)));
    setYears(3);
    setSigningBonus(0);
    setGoalBonus(0);
    setAgentFee(0);
    setSellOnPct(0);
    setReleaseClause(Math.round(p.marketValue * 2.2));
    setSwapPlayerId(ownSquad[ownSquad.length - 1]?.id ?? '');
    setNegFeedback(null);
  }

  const filterList = (list: PersistentPlayer[]) => {
    const q = search.trim().toLowerCase();
    return list
      .filter((p) => {
        if (posFilter === 'GK' && p.primaryPosition !== 'POR') return false;
        if (posFilter === 'DEF' && !['LD', 'DFC', 'LI'].includes(p.primaryPosition)) return false;
        if (posFilter === 'MID' && !['MCD', 'MC', 'MCO'].includes(p.primaryPosition)) return false;
        if (posFilter === 'ATT' && !['ED', 'EI', 'DC'].includes(p.primaryPosition)) return false;
        const age = calculateAge(p.birthDate, state.currentDate);
        if (age > maxAge) return false;
        if (p.marketValue > maxPriceM * 1_000_000) return false;
        if (q) {
          const clubName = p.clubId ? clubMap.get(p.clubId)?.name ?? p.clubId : 'libre';
          return `${p.firstName} ${p.lastName} ${p.primaryPosition} ${clubName}`
            .toLowerCase()
            .includes(q);
        }
        return true;
      })
      .sort((a, b) => b.overall - a.overall)
      .slice(0, 75);
  };

  const marketPlayers = filterList(
    state.players.filter((p) => p.clubId && p.clubId !== userClub.id)
  );
  const freeAgents = filterList(state.players.filter((p) => !p.clubId));
  const shortlistPlayers = filterList(state.players.filter((p) => shortlistSet.has(p.id)));

  const columns: DataColumn<PersistentPlayer>[] = [
    {
      key: 'star',
      header: 'Seg',
      align: 'center',
      render: (p) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleShortlist(state, p.id);
            onStateChanged();
          }}
          aria-label={`Preseleccionar a ${p.displayName}`}
          className={`cursor-pointer ${shortlistSet.has(p.id) ? 'text-amber-400' : 'text-slate-600 hover:text-slate-300'}`}
        >
          <Star className={`h-3.5 w-3.5 ${shortlistSet.has(p.id) ? 'fill-current' : ''}`} />
        </button>
      ),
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
        <span className="font-bold text-white">
          {p.firstName} {p.lastName}
          {p.transferListed && (
            <span className="ml-1.5 rounded bg-amber-500/20 px-1 py-0.5 text-[9px] text-amber-300">
              TRANSF
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'club',
      header: 'Club',
      render: (p) => (p.clubId ? clubMap.get(p.clubId)?.name ?? p.clubId : 'Agente libre'),
    },
    {
      key: 'age',
      header: 'Edad',
      align: 'center',
      render: (p) => calculateAge(p.birthDate, state.currentDate),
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
      key: 'val',
      header: 'Valor',
      align: 'right',
      render: (p) => `${(p.marketValue / 1_000_000).toFixed(2)} M€`,
    },
    {
      key: 'act',
      header: 'Acción',
      align: 'right',
      render: (p) =>
        p.clubId !== userClub.id ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              openNegotiation(p);
            }}
            className="cursor-pointer rounded bg-[#10B981] px-2.5 py-1 text-[10px] font-extrabold text-slate-950 hover:bg-[#22C55E]"
          >
            Negociar
          </button>
        ) : (
          <span className="text-[10px] text-slate-400">En club</span>
        ),
    },
  ];

  const incomingOffers = state.offers.filter(
    (o) => o.direction === 'incoming' && o.status === 'pending'
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            MERCADO DE FICHAJES
          </h1>
          <p className="text-xs text-slate-400">
            Presupuesto disponible:{' '}
            <strong className="font-mono-num text-emerald-400">
              {(userClub.transferBudget / 1_000_000).toFixed(2)} M€
            </strong>{' '}
            ·{' '}
            <span className={windowInfo.open ? 'text-emerald-400' : 'text-amber-400'}>
              {windowInfo.windowName}
            </span>
          </p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0D1524] p-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-1.5 rounded border border-slate-700 bg-[#09101D] px-2.5 py-1">
            <Search className="h-3.5 w-3.5 text-slate-400" />
            <input
              type="search"
              placeholder="Buscar nombre, club o pos..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-40 bg-transparent text-white outline-none"
            />
          </div>
          {(
            [
              ['ALL', 'Todas'],
              ['GK', 'POR'],
              ['DEF', 'DEF'],
              ['MID', 'MED'],
              ['ATT', 'ATA'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPosFilter(id)}
              className={`cursor-pointer rounded px-2.5 py-1 font-bold ${
                posFilter === id
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/40'
                  : 'bg-[#131E31] text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-1.5 text-slate-300">
            <span>Edad máx:</span>
            <input
              type="number"
              min={17}
              max={42}
              value={maxAge}
              onChange={(e) => setMaxAge(Number(e.target.value) || 40)}
              className="w-14 rounded border border-slate-700 bg-[#09101D] px-2 py-1 text-center text-white"
            />
          </label>
          <label className="flex items-center gap-1.5 text-slate-300">
            <span>Valor máx (M€):</span>
            <input
              type="number"
              min={1}
              max={250}
              value={maxPriceM}
              onChange={(e) => setMaxPriceM(Number(e.target.value) || 150)}
              className="w-16 rounded border border-slate-700 bg-[#09101D] px-2 py-1 text-center text-white"
            />
          </label>
        </div>
      </div>

      <Tabs
        active={tab}
        onChange={setTab}
        items={[
          { id: 'market', label: 'Mercado general' },
          { id: 'free', label: `Agentes libres (${freeAgents.length})` },
          { id: 'shortlist', label: `Preselección (${shortlistPlayers.length})` },
          { id: 'offers', label: `Ofertas (${incomingOffers.length})` },
          { id: 'history', label: `Traspasos (${state.transfers.length})` },
        ]}
      />

      {tab === 'market' && (
        <DataTable
          rows={marketPlayers}
          columns={columns}
          rowKey={(p) => p.id}
          onRowClick={(p) => onSelectPlayer(p.id)}
        />
      )}

      {tab === 'free' && (
        <DataTable
          rows={freeAgents}
          columns={columns}
          rowKey={(p) => p.id}
          onRowClick={(p) => onSelectPlayer(p.id)}
        />
      )}

      {tab === 'shortlist' && (
        <DataTable
          rows={shortlistPlayers}
          columns={columns}
          rowKey={(p) => p.id}
          emptyText="No tienes jugadores en tu lista de preselección. Pulsa la estrella en cualquier futbolista."
          onRowClick={(p) => onSelectPlayer(p.id)}
        />
      )}

      {tab === 'offers' && (
        <div className="space-y-2">
          {incomingOffers.length === 0 ? (
            <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              No tienes ofertas pendientes de respuesta en este momento.
            </div>
          ) : (
            incomingOffers.map((offer) => {
              const p = state.players.find((pl) => pl.id === offer.playerId);
              const buyer = clubMap.get(offer.toClubId);
              return (
                <div
                  key={offer.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-800 bg-[#0D1524] p-3.5 text-xs"
                >
                  <div>
                    <strong className="text-sm text-white">
                      {p?.firstName} {p?.lastName} ({p?.primaryPosition})
                    </strong>
                    <div className="text-slate-400">
                      Oferta de {buyer?.name ?? offer.toClubId}:{' '}
                      <strong className="font-mono-num text-emerald-400">
                        {(offer.fee / 1_000_000).toFixed(2)} M€
                      </strong>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = respondToIncomingOffer(state, offer.id, true);
                        onStateChanged(res.message);
                      }}
                      className="cursor-pointer rounded bg-[#10B981] px-3 py-1.5 font-extrabold text-slate-950"
                    >
                      Aceptar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = respondToIncomingOffer(state, offer.id, false);
                        onStateChanged(res.message);
                      }}
                      className="cursor-pointer rounded bg-rose-500/20 px-3 py-1.5 font-bold text-rose-300"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="space-y-1.5">
          {state.transfers.length === 0 ? (
            <div className="rounded-md border border-slate-800 bg-[#0D1524] p-6 text-center text-xs text-slate-400">
              Sin movimientos registrados todavía.
            </div>
          ) : (
            state.transfers.slice(0, 50).map((t) => (
              <div
                key={t.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0D1524] px-3.5 py-2 text-xs"
              >
                <div>
                  <strong className="text-white">{t.playerName}</strong>
                  <span className="ml-2 text-slate-400">
                    {t.fromClubId ?? 'Libre'} → {t.toClubId ?? 'Libre'}
                  </span>
                  {t.kind === 'loan' && (
                    <span className="ml-2 rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-bold text-indigo-300">
                      CESIÓN
                    </span>
                  )}
                  {t.kind === 'swap' && (
                    <span className="ml-2 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                      INTERCAMBIO ({t.swapPlayerName})
                    </span>
                  )}
                </div>
                <span className="font-mono-num font-bold text-emerald-400">
                  {t.fee > 0 ? `${(t.fee / 1_000_000).toFixed(2)} M€` : 'Libre'}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {negPlayer && (
        <Modal
          title={`Negociación: ${negPlayer.firstName} ${negPlayer.lastName}`}
          onClose={() => setNegPlayer(null)}
        >
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#131E31] p-3">
              <div>
                <div className="font-extrabold text-white">
                  {negPlayer.primaryPosition} · Media {negPlayer.overall} · Potencial{' '}
                  {negPlayer.potential}
                </div>
                <div className="text-slate-400">
                  Valor de mercado: {(negPlayer.marketValue / 1_000_000).toFixed(2)} M€ · Club:{' '}
                  {negPlayer.clubId ? clubMap.get(negPlayer.clubId)?.name : 'Agente libre'}
                </div>
              </div>
              {negPlayer.clubId && (
                <div className="flex gap-1">
                  {(
                    [
                      ['transfer', 'Traspaso'],
                      ['loan', 'Cesión'],
                      ['swap', 'Intercambio'],
                    ] as const
                  ).map(([m, lbl]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setNegMode(m);
                        setNegFeedback(null);
                      }}
                      className={`cursor-pointer rounded px-2.5 py-1 font-bold ${
                        negMode === m
                          ? 'bg-[#10B981] text-slate-950'
                          : 'bg-[#09101D] text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {negMode === 'loan' && negPlayer.clubId ? (
              <div className="space-y-3">
                <label className="block font-bold text-slate-300">
                  Cargo por cesión (€)
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    value={fee}
                    onChange={(e) => setFee(Number(e.target.value))}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const res = loanPlayer(state, negPlayer, userClub, fee);
                    setNegFeedback(res.message);
                    if (res.accepted) onStateChanged(res.message);
                  }}
                  className="w-full cursor-pointer rounded bg-[#10B981] py-2.5 font-extrabold text-slate-950"
                >
                  Confirmar propuesta de cesión
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {negPlayer.clubId && (
                    <label className="font-bold text-slate-300">
                      Traspaso (€)
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={fee}
                        onChange={(e) => setFee(Number(e.target.value))}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                      />
                    </label>
                  )}
                  <label className="font-bold text-slate-300">
                    Salario (€/sem)
                    <input
                      type="number"
                      min={1200}
                      step={500}
                      value={wage}
                      onChange={(e) => setWage(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Temporadas
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={years}
                      onChange={(e) => setYears(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Prima fichaje (€)
                    <input
                      type="number"
                      min={0}
                      step={25000}
                      value={signingBonus}
                      onChange={(e) => setSigningBonus(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Prima por gol (€)
                    <input
                      type="number"
                      min={0}
                      step={2500}
                      value={goalBonus}
                      onChange={(e) => setGoalBonus(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Comisión agente (€)
                    <input
                      type="number"
                      min={0}
                      step={25000}
                      value={agentFee}
                      onChange={(e) => setAgentFee(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    % Futura venta
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={sellOnPct}
                      onChange={(e) => setSellOnPct(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Cláusula (€)
                    <input
                      type="number"
                      min={0}
                      step={500000}
                      value={releaseClause}
                      onChange={(e) => setReleaseClause(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>

                  {negMode === 'swap' && negPlayer.clubId && (
                    <label className="col-span-2 font-bold text-slate-300 sm:col-span-3">
                      Jugador incluido en el intercambio
                      <select
                        value={swapPlayerId}
                        onChange={(e) => setSwapPlayerId(e.target.value)}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                      >
                        {ownSquad.map((sp) => (
                          <option key={sp.id} value={sp.id}>
                            {sp.displayName} ({sp.primaryPosition} · MED {sp.overall} ·{' '}
                            {(sp.marketValue / 1_000_000).toFixed(1)} M€)
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const res = submitNegotiatedTransferOffer(state, negPlayer, userClub, {
                      fee: negPlayer.clubId ? fee : 0,
                      weeklyWage: wage,
                      years,
                      signingBonus,
                      goalBonus,
                      agentFee,
                      sellOnPct,
                      releaseClause,
                      swapPlayerId: negMode === 'swap' ? swapPlayerId : undefined,
                    });
                    setNegFeedback(res.message);
                    if (res.accepted) onStateChanged(res.message);
                  }}
                  className="w-full cursor-pointer rounded bg-[#10B981] py-2.5 font-extrabold text-slate-950 hover:bg-[#22C55E]"
                >
                  Presentar oferta formal
                </button>
              </div>
            )}

            {negFeedback && (
              <div className="rounded border border-amber-500/35 bg-[#131E31] p-2.5 text-amber-300">
                {negFeedback}
              </div>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
