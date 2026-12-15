import { Star } from 'lucide-react';
import { useState } from 'react';
import type { CareerState } from '../../career/CareerState';
import { renewPlayerContract } from '../../career/ContractEngine';
import { calculateAge, describeAgePhase } from '../../career/PlayerAging';
import { assignPlayerScout, getPlayerKnowledge } from '../../career/ScoutingEngine';
import { setPlayerIndividualTraining } from '../../career/TrainingEngine';
import {
  loanPlayer,
  submitNegotiatedTransferOffer,
  toggleShortlist,
} from '../../career/TransferEngine';
import type { IndividualTrainingFocus, PersistentPlayer } from '../../data/players';
import { AttributeBar } from '../ui/AttributeBar';
import { Tabs } from '../ui/Tabs';

export interface PlayerProfileProps {
  state: CareerState;
  player: PersistentPlayer;
  onBack: () => void;
  onStateChanged: (message?: string) => void;
}

type ProfileTab = 'perfil' | 'atributos' | 'estadisticas' | 'desarrollo' | 'contrato' | 'historial';

export function PlayerProfile({
  state,
  player,
  onBack,
  onStateChanged,
}: PlayerProfileProps) {
  const userClub = state.clubs.find((c) => c.id === state.userClubId)!;
  const club = player.clubId ? state.clubs.find((c) => c.id === player.clubId) : null;
  const age = calculateAge(player.birthDate, state.currentDate);
  const phase = describeAgePhase(age);
  const knowledge = getPlayerKnowledge(state, player);
  const isOwn = player.clubId === state.userClubId;
  const isShortlisted = Boolean(state.shortlistIds?.includes(player.id));

  const [tab, setTab] = useState<ProfileTab>('perfil');
  const [offerFee, setOfferFee] = useState(Math.round(player.marketValue * 1.1));
  const [offerWage, setOfferWage] = useState(
    Math.max(2500, player.contract.weeklyWage || Math.round(player.overall * 90))
  );
  const [offerYears, setOfferYears] = useState(3);
  const [signingBonus, setSigningBonus] = useState(0);
  const [agentFee, setAgentFee] = useState(0);
  const [loanFee, setLoanFee] = useState(Math.round(player.marketValue * 0.12));
  const [feedback, setFeedback] = useState<string | null>(null);

  const mask = (v: number) => (knowledge >= 70 ? v : Math.round((v + 55) / 2));

  const avgRating =
    player.seasonStats.appearances > 0
      ? (player.seasonStats.ratingSum / player.seasonStats.appearances).toFixed(2)
      : '-';

  const passPct =
    player.seasonStats.passesAttempted > 0
      ? `${Math.round((player.seasonStats.passesCompleted / player.seasonStats.passesAttempted) * 100)}%`
      : '-';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="cursor-pointer rounded border border-slate-700 bg-[#131E31] px-3 py-1.5 text-xs font-bold text-slate-300 hover:bg-[#1B2B45] hover:text-white"
        >
          ← Volver
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const added = toggleShortlist(state, player.id);
              onStateChanged(
                added
                  ? `${player.displayName} añadido a preselección.`
                  : `${player.displayName} retirado de preselección.`
              );
            }}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-bold ${
              isShortlisted
                ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                : 'border-slate-700 bg-[#131E31] text-slate-300 hover:text-white'
            }`}
          >
            <Star className={`h-3.5 w-3.5 ${isShortlisted ? 'fill-current' : ''}`} />
            <span>{isShortlisted ? 'En preselección' : 'Seguir'}</span>
          </button>

          <span className="rounded border border-slate-800 bg-[#0D1524] px-3 py-1.5 font-mono-num text-xs font-bold text-sky-400">
            Ojeo: {knowledge}%
          </span>
        </div>
      </div>

      {/* Player Header Card */}
      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div
              className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white/50 font-display text-2xl font-extrabold text-white shadow-lg"
              style={{
                background: club
                  ? `linear-gradient(135deg, ${club.primary} 50%, ${club.secondary} 50%)`
                  : '#1E293B',
                textShadow: '0 2px 5px rgba(0,0,0,0.8)',
              }}
            >
              {player.shirtNumber}
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded bg-[#131E31] px-2 py-0.5 font-mono-num text-xs font-extrabold text-sky-400">
                  {player.primaryPosition}
                </span>
                {player.secondaryPositions.length > 0 && (
                  <span className="text-[11px] text-slate-400">
                    ({player.secondaryPositions.join(', ')})
                  </span>
                )}
                <h1 className="font-display text-2xl font-extrabold text-white sm:text-3xl">
                  {player.firstName} {player.lastName}
                </h1>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {club?.name ?? 'Agente Libre'} · {age} años ({phase}) · {player.nationality} ·{' '}
                {player.heightCm ?? 180} cm · {player.weightKg ?? 75} kg · Pie {player.preferredFoot}
              </p>
            </div>
          </div>

          <div className="flex gap-2.5 text-center">
            <div className="rounded border border-slate-800 bg-[#131E31] px-4 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Calidad</div>
              <div className="font-mono-num text-2xl font-extrabold text-emerald-400">
                {knowledge >= 70 ? player.overall : `~${mask(player.overall)}`}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-[#131E31] px-4 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Potencial</div>
              <div className="font-mono-num text-2xl font-extrabold text-sky-400">
                {knowledge >= 85 ? player.potential : '?'}
              </div>
            </div>
            <div className="rounded border border-slate-800 bg-[#131E31] px-4 py-2">
              <div className="text-[10px] font-bold uppercase text-slate-400">Valor</div>
              <div className="font-mono-num text-lg font-extrabold text-white">
                {(player.marketValue / 1_000_000).toFixed(1)} M€
              </div>
            </div>
          </div>
        </div>
      </section>

      <Tabs
        items={[
          { id: 'perfil', label: 'Perfil' },
          { id: 'atributos', label: 'Atributos' },
          { id: 'estadisticas', label: 'Estadísticas' },
          { id: 'desarrollo', label: 'Desarrollo' },
          { id: 'contrato', label: 'Contrato' },
          { id: 'historial', label: 'Historial' },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'perfil' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Ficha biométrica y perfil
            </h2>
            <div className="space-y-1.5">
              <div className="flex justify-between rounded bg-[#131E31] px-3 py-2">
                <span className="text-slate-400">Posición natural</span>
                <strong className="text-white">{player.primaryPosition}</strong>
              </div>
              <div className="flex justify-between rounded bg-[#131E31] px-3 py-2">
                <span className="text-slate-400">Posiciones alternativas</span>
                <strong className="text-white">
                  {player.secondaryPositions.length > 0
                    ? player.secondaryPositions.join(', ')
                    : 'Ninguna'}
                </strong>
              </div>
              <div className="flex justify-between rounded bg-[#131E31] px-3 py-2">
                <span className="text-slate-400">Estatura / Peso</span>
                <strong className="font-mono-num text-white">
                  {player.heightCm ?? 180} cm / {player.weightKg ?? 75} kg
                </strong>
              </div>
              <div className="flex justify-between rounded bg-[#131E31] px-3 py-2">
                <span className="text-slate-400">Estado físico</span>
                <strong className="font-mono-num text-emerald-400">
                  {Math.round(player.fitness * 100)}%
                </strong>
              </div>
              <div className="flex justify-between rounded bg-[#131E31] px-3 py-2">
                <span className="text-slate-400">Moral</span>
                <strong className="font-mono-num text-sky-400">{player.morale}/100</strong>
              </div>
            </div>
          </section>

          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Personalidad
            </h2>
            <AttributeBar label="Profesionalismo" value={player.professionalism} />
            <AttributeBar label="Regularidad" value={player.consistency} />
            <AttributeBar label="Ambición" value={player.ambition} />
            <AttributeBar label="Ritmo competitivo" value={player.sharpness} />
          </section>

          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Resumen de temporada
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Partidos</span>
                <strong className="mt-0.5 block font-mono-num text-base text-white">
                  {player.seasonStats.appearances} ({player.seasonStats.starts} tit.)
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Goles / Asist.</span>
                <strong className="mt-0.5 block font-mono-num text-base text-emerald-400">
                  {player.seasonStats.goals} / {player.seasonStats.assists}
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Nota media</span>
                <strong className="mt-0.5 block font-mono-num text-base text-sky-400">
                  {avgRating}
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Situación médica</span>
                <strong className="mt-0.5 block text-sm text-white">
                  {player.injuredUntil ? `Lesión (${player.injuredUntil})` : 'Apto'}
                </strong>
              </div>
            </div>
          </section>
        </div>
      )}

      {tab === 'atributos' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Atributos técnicos
            </h2>
            <AttributeBar label="Pase" value={mask(player.attributes.passing)} />
            <AttributeBar label="Visión" value={mask(player.attributes.vision)} />
            <AttributeBar label="Regate" value={mask(player.attributes.dribbling)} />
            <AttributeBar label="Control" value={mask(player.attributes.firstTouch)} />
            <AttributeBar label="Remate" value={mask(player.attributes.finishing)} />
            <AttributeBar label="Tiro lejano" value={mask(player.attributes.longShots)} />
          </section>

          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Atributos físicos
            </h2>
            <AttributeBar label="Velocidad" value={mask(player.attributes.pace)} />
            <AttributeBar label="Aceleración" value={mask(player.attributes.acceleration)} />
            <AttributeBar label="Resistencia" value={mask(player.attributes.stamina)} />
            <AttributeBar label="Fuerza" value={mask(player.attributes.strength)} />
            <AttributeBar label="Portería" value={mask(player.attributes.goalkeeping)} />
          </section>

          <section className="space-y-2.5 rounded-md border border-slate-800 bg-[#0D1524] p-4">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Atributos mentales y defensivos
            </h2>
            <AttributeBar label="Entrada" value={mask(player.attributes.tackling)} />
            <AttributeBar label="Marcaje" value={mask(player.attributes.marking)} />
            <AttributeBar label="Colocación" value={mask(player.attributes.positioning)} />
            <AttributeBar label="Decisiones" value={mask(player.attributes.decisions)} />
            <AttributeBar label="Serenidad" value={mask(player.attributes.composure)} />
            <AttributeBar label="Sacrificio" value={mask(player.attributes.workRate)} />
          </section>
        </div>
      )}

      {tab === 'estadisticas' && (
        <div className="grid grid-cols-2 gap-3 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs sm:grid-cols-4">
          {[
            ['Partidos jugados', player.seasonStats.appearances],
            ['Titularidades', player.seasonStats.starts],
            ['Minutos', player.seasonStats.minutes],
            ['Goles', player.seasonStats.goals],
            ['Asistencias', player.seasonStats.assists],
            ['xG temporada', (player.seasonStats.xg ?? 0).toFixed(2)],
            ['xA temporada', (player.seasonStats.xa ?? 0).toFixed(2)],
            ['Tiros', player.seasonStats.shots],
            ['Precisión pase', passPct],
            ['Entradas', player.seasonStats.tackles ?? 0],
            ['Intercepciones', player.seasonStats.interceptions ?? 0],
            ['Nota media', avgRating],
            ['Amarillas / Rojas', `${player.yellowCards} / ${player.redCards}`],
            ['Partidos carrera', player.careerStats.appearances],
            ['Goles carrera', player.careerStats.goals],
            ['Asistencias carrera', player.careerStats.assists],
          ].map(([label, val]) => (
            <div key={String(label)} className="rounded border border-slate-800 bg-[#131E31] p-3">
              <div className="text-[11px] text-slate-400">{label}</div>
              <div className="mt-1 font-mono-num text-base font-extrabold text-white">{val}</div>
            </div>
          ))}
        </div>
      )}

      {tab === 'desarrollo' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="space-y-3 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Curva evolutiva y genética
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Progresión reciente</span>
                <strong
                  className={`mt-1 block font-mono-num text-lg ${
                    (player.developmentDelta ?? 0) > 0
                      ? 'text-emerald-400'
                      : (player.developmentDelta ?? 0) < 0
                        ? 'text-rose-400'
                        : 'text-slate-200'
                  }`}
                >
                  {(player.developmentDelta ?? 0) > 0
                    ? `+${player.developmentDelta}`
                    : player.developmentDelta ?? 0}{' '}
                  MEDIA
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Madurez futbolística</span>
                <strong className="mt-1 block font-mono-num text-sm text-white">
                  Pico {player.genetics.peakStartAge}-{player.genetics.peakEndAge} años
                </strong>
              </div>
            </div>
            <AttributeBar label="Calidad actual" value={player.overall} />
            <AttributeBar label="Techo potencial" value={knowledge >= 85 ? player.potential : player.overall} />
          </section>

          <section className="space-y-3 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Plan de entrenamiento individual
            </h2>
            {isOwn ? (
              <div className="space-y-2.5">
                <label className="block font-bold text-slate-300">
                  Enfoque específico
                  <select
                    value={player.individualTraining ?? 'balanced'}
                    onChange={(e) => {
                      setPlayerIndividualTraining(
                        player,
                        e.target.value as IndividualTrainingFocus
                      );
                      onStateChanged(`Plan individual de ${player.displayName} actualizado.`);
                    }}
                    className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-white"
                  >
                    <option value="balanced">Equilibrado</option>
                    <option value="physical">Físico y velocidad</option>
                    <option value="technical">Técnica y control</option>
                    <option value="tactical">Táctica y decisiones</option>
                    <option value="attacking">Ataque y desmarque</option>
                    <option value="defending">Defensa y marcaje</option>
                    <option value="finishing">Remate a puerta</option>
                    <option value="passing">Pase y visión</option>
                  </select>
                </label>
                <p className="text-[11px] text-slate-400">
                  El plan individual acelera la evolución mensual en los atributos seleccionados según la edad y profesionalismo del futbolista.
                </p>
              </div>
            ) : (
              <p className="text-slate-400">
                Solo puedes asignar entrenamiento individual a futbolistas de tu propio club.
              </p>
            )}
          </section>
        </div>
      )}

      {tab === 'contrato' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Situación contractual
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Salario semanal</span>
                <strong className="mt-1 block font-mono-num text-sm text-white">
                  {player.contract.weeklyWage.toLocaleString('es-ES')} €
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Vencimiento</span>
                <strong className="mt-1 block font-mono-num text-sm text-white">
                  {player.contract.expiresAt}
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Cláusula de rescisión</span>
                <strong className="mt-1 block font-mono-num text-sm text-amber-300">
                  {(player.contract.releaseClause / 1_000_000).toFixed(2)} M€
                </strong>
              </div>
              <div className="rounded bg-[#131E31] p-3">
                <span className="text-slate-400">Cesión</span>
                <strong className="mt-1 block text-sm text-white">
                  {player.loanFromClubId
                    ? `Propiedad de ${player.loanFromClubId} (hasta ${player.loanExpiresAt})`
                    : 'En propiedad'}
                </strong>
              </div>
            </div>
          </section>

          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              {isOwn ? 'Renovación y mercado' : 'Negociar traspaso o cesión'}
            </h2>

            {isOwn ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <label className="font-bold text-slate-300">
                    Salario semanal (€)
                    <input
                      type="number"
                      min={1000}
                      step={500}
                      value={offerWage}
                      onChange={(e) => setOfferWage(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Años
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={offerYears}
                      onChange={(e) => setOfferYears(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = renewPlayerContract(
                        state,
                        player,
                        userClub,
                        offerWage,
                        offerYears
                      );
                      setFeedback(res.message);
                      if (res.accepted) onStateChanged(res.message);
                    }}
                    className="cursor-pointer rounded bg-[#10B981] px-3 py-2 font-extrabold text-slate-950"
                  >
                    Renovar contrato
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      player.transferListed = !player.transferListed;
                      onStateChanged(
                        player.transferListed
                          ? `${player.displayName} declarado transferible.`
                          : `${player.displayName} retirado del mercado.`
                      );
                    }}
                    className="cursor-pointer rounded border border-amber-500/40 bg-amber-500/15 px-3 py-2 font-bold text-amber-300"
                  >
                    {player.transferListed ? 'Retirar de transferibles' : 'Declarar transferible'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {player.clubId && (
                    <label className="font-bold text-slate-300">
                      Traspaso (€)
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={offerFee}
                        onChange={(e) => setOfferFee(Number(e.target.value))}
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
                      value={offerWage}
                      onChange={(e) => setOfferWage(Number(e.target.value))}
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                    />
                  </label>
                  <label className="font-bold text-slate-300">
                    Años
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={offerYears}
                      onChange={(e) => setOfferYears(Number(e.target.value))}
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
                  {player.clubId && (
                    <label className="font-bold text-slate-300">
                      Tasa cesión (€)
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={loanFee}
                        onChange={(e) => setLoanFee(Number(e.target.value))}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] p-2 text-white"
                      />
                    </label>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const res = submitNegotiatedTransferOffer(state, player, userClub, {
                        fee: player.clubId ? offerFee : 0,
                        weeklyWage: offerWage,
                        years: offerYears,
                        signingBonus,
                        agentFee,
                      });
                      setFeedback(res.message);
                      if (res.accepted) onStateChanged(res.message);
                    }}
                    className="cursor-pointer rounded bg-[#10B981] px-3 py-2 font-extrabold text-slate-950"
                  >
                    {player.clubId ? 'Enviar oferta formal' : 'Fichar agente libre'}
                  </button>
                  {player.clubId && !player.loanFromClubId && (
                    <button
                      type="button"
                      onClick={() => {
                        const res = loanPlayer(state, player, userClub, loanFee);
                        setFeedback(res.message);
                        if (res.accepted) onStateChanged(res.message);
                      }}
                      className="cursor-pointer rounded border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 font-bold text-indigo-300"
                    >
                      Solicitar cesión
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      assignPlayerScout(state, player.id);
                      onStateChanged(`Ojeador asignado a ${player.displayName}.`);
                    }}
                    className="cursor-pointer rounded border border-sky-500/40 bg-sky-500/15 px-3 py-2 font-bold text-sky-300"
                  >
                    Ojear futbolista
                  </button>
                </div>
              </div>
            )}

            {feedback && (
              <div className="mt-3 rounded border border-amber-500/35 bg-[#131E31] p-2.5 text-xs text-amber-300">
                {feedback}
              </div>
            )}
          </section>
        </div>
      )}

      {tab === 'historial' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              Historial de carrera por temporadas
            </h2>
            {player.history.length === 0 ? (
              <p className="text-slate-400">Primera temporada profesional en curso.</p>
            ) : (
              <div className="space-y-1">
                {player.history.map((h, i) => (
                  <div
                    key={`${h.season}-${i}`}
                    className="flex items-center justify-between rounded bg-[#131E31] px-3 py-2"
                  >
                    <span className="font-bold text-white">
                      {h.season}/{h.season + 1} · {h.clubName}
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {h.appearances} PJ · {h.goals} G · {h.assists} A · Nota {h.avgRating.toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="space-y-4 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <div>
              <h2 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Historial médico
              </h2>
              {!player.injuryHistory || player.injuryHistory.length === 0 ? (
                <p className="text-slate-400">Sin lesiones registradas en el club.</p>
              ) : (
                <div className="space-y-1">
                  {player.injuryHistory.map((inj, idx) => (
                    <div
                      key={`${inj.date}-${idx}`}
                      className="flex justify-between rounded bg-[#131E31] px-3 py-2"
                    >
                      <span className="text-rose-300">{inj.reason}</span>
                      <span className="font-mono-num text-slate-400">
                        {inj.date} ({inj.days} días)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h2 className="mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                Logros y distinciones
              </h2>
              {!player.achievements || player.achievements.length === 0 ? (
                <p className="text-slate-400">Sin títulos o premios individuales registrados todavía.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {player.achievements.map((ach, idx) => (
                    <span
                      key={idx}
                      className="rounded border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 font-bold text-amber-300"
                    >
                      {ach}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
