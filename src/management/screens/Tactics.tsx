import { RotateCcw, Save } from 'lucide-react';
import { useRef, useState } from 'react';
import type { CareerClub, CareerState, SetPieceAssignments } from '../../career/CareerState';
import {
  TACTICAL_FORMATIONS,
  TACTICAL_REGISTRY,
  validateIndividualTactic,
  validateTacticalSettings,
} from '../../engine/ai/TacticalRegistry';
import { clamp } from '../../sim/math';
import { FORMATIONS } from '../../sim/physics';
import { ROLE_LABELS } from '../../sim/tacticalRoles';
import type { IndividualTactic, TacticalDuty, TacticalRole } from '../../sim/types';

export interface TacticsProps {
  state: CareerState;
  userClub: CareerClub;
  onSaveTactics: (formation: string, tactics: CareerClub['tactics']) => void;
}

function defaultIndividualForSlot(slot: number[]): IndividualTactic {
  const line = slot[3];
  const anchorX = slot[0];
  const anchorY = slot[1];
  const role: TacticalRole =
    line === 0
      ? 'goalkeeper'
      : line === 1
        ? Math.abs(anchorY - 34) > 15
          ? 'fullback'
          : 'central'
        : line === 2
          ? 'playmaker'
          : Math.abs(anchorY - 34) > 13
            ? 'winger'
            : 'striker';
  const duty: TacticalDuty = line <= 1 ? 'defend' : line === 2 ? 'support' : 'attack';
  return {
    role,
    duty,
    anchorX,
    anchorY,
    freedom: 0.5,
    passingRisk: 0.5,
    forwardRuns: line === 3 ? 0.8 : 0.38,
  };
}

export function Tactics({ state, userClub, onSaveTactics }: TacticsProps) {
  const pitchRef = useRef<HTMLDivElement>(null);
  const draggingPlayerId = useRef<string | null>(null);

  const [formation, setFormation] = useState(userClub.formation);
  const [tactics, setTactics] = useState(() => ({ ...userClub.tactics }));
  const [activeVariantIdx, setActiveVariantIdx] = useState(userClub.activeTacticVariant ?? 0);
  const [indDraft, setIndDraft] = useState<Record<string, IndividualTactic>>(() => ({
    ...userClub.individualTactics,
  }));
  const [setPieces, setSetPieces] = useState<SetPieceAssignments>(() => ({
    ...(userClub.setPieces ?? {}),
  }));
  const [saved, setSaved] = useState(false);

  const playerMap = new Map(state.players.map((p) => [p.id, p]));
  const slots = FORMATIONS[formation] ?? FORMATIONS['4-3-3'];
  const starters = userClub.lineupPlayerIds
    .slice(0, 11)
    .map((id, idx) => ({ id, idx, player: playerMap.get(id), slot: slots[idx] ?? slots[0] }));

  const [selectedId, setSelectedId] = useState<string>(starters[0]?.id ?? '');

  function getIndFor(id: string, slot: number[]): IndividualTactic {
    return indDraft[id] ?? defaultIndividualForSlot(slot);
  }

  function updateInd(id: string, slot: number[], patch: Partial<IndividualTactic>) {
    setSaved(false);
    setIndDraft((prev) => ({
      ...prev,
      [id]: {
        ...(prev[id] ?? defaultIndividualForSlot(slot)),
        ...patch,
      },
    }));
  }

  function handlePitchPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const pid = draggingPlayerId.current;
    if (!pid || !pitchRef.current) return;
    const rect = pitchRef.current.getBoundingClientRect();
    const x = clamp(((e.clientX - rect.left) / rect.width) * 105, 2, 102);
    const y = clamp(((e.clientY - rect.top) / rect.height) * 68, 2, 66);
    const slotIdx = userClub.lineupPlayerIds.indexOf(pid);
    const slot = slots[Math.max(0, slotIdx)] ?? slots[0];
    updateInd(pid, slot, { anchorX: x, anchorY: y });
  }

  function commitAll() {
    const validated = validateTacticalSettings(tactics);
    const cleanedInd: Record<string, IndividualTactic> = {};
    for (const st of starters) {
      if (indDraft[st.id]) {
        cleanedInd[st.id] = validateIndividualTactic(indDraft[st.id]);
      }
    }
    userClub.individualTactics = { ...userClub.individualTactics, ...cleanedInd };
    userClub.setPieces = { ...setPieces };
    userClub.activeTacticVariant = activeVariantIdx;

    if (userClub.tacticVariants && userClub.tacticVariants[activeVariantIdx]) {
      userClub.tacticVariants[activeVariantIdx] = {
        ...userClub.tacticVariants[activeVariantIdx],
        formation,
        tactics: { ...validated },
        individualTactics: { ...userClub.individualTactics },
      };
    }

    setTactics(validated);
    onSaveTactics(formation, validated);
    setSaved(true);
  }

  function switchVariant(idx: number) {
    setActiveVariantIdx(idx);
    const variant = userClub.tacticVariants?.[idx];
    if (variant) {
      setFormation(variant.formation);
      setTactics({ ...variant.tactics });
      setIndDraft({ ...variant.individualTactics });
    }
    setSaved(false);
  }

  const selectedStarter = starters.find((s) => s.id === selectedId) ?? starters[0];
  const selectedInd = selectedStarter
    ? getIndFor(selectedStarter.id, selectedStarter.slot)
    : null;
  const isSelectedKeeper = selectedStarter?.slot[3] === 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
            CENTRO TÁCTICO · {userClub.name.toUpperCase()}
          </h1>
          <p className="text-xs text-slate-400">
            Arrastra las chapas sobre el campo, define roles individuales, variantes tácticas y lanzadores.
          </p>
        </div>

        <button
          type="button"
          onClick={commitAll}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#10B981] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
        >
          <Save className="h-3.5 w-3.5" />
          <span>{saved ? '✓ Táctica guardada' : 'Guardar pizarra completa'}</span>
        </button>
      </div>

      {/* Variants & Formations bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-800 bg-[#0D1524] p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Variantes:
          </span>
          {[0, 1, 2].map((idx) => {
            const vName = userClub.tacticVariants?.[idx]?.name ?? `Táctica ${idx + 1}`;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => switchVariant(idx)}
                className={`cursor-pointer rounded px-2.5 py-1 text-xs font-bold ${
                  activeVariantIdx === idx
                    ? 'bg-sky-500/20 text-sky-300 ring-1 ring-sky-400/50'
                    : 'bg-[#131E31] text-slate-400 hover:text-white'
                }`}
              >
                {vName}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-1">
          {TACTICAL_FORMATIONS.map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFormation(f);
                const nextSlots = FORMATIONS[f] ?? FORMATIONS['4-3-3'];
                setIndDraft((prev) => {
                  const next = { ...prev };
                  userClub.lineupPlayerIds.slice(0, 11).forEach((pid, i) => {
                    const sl = nextSlots[i] ?? nextSlots[0];
                    next[pid] = {
                      ...(next[pid] ?? defaultIndividualForSlot(sl)),
                      anchorX: sl[0],
                      anchorY: sl[1],
                    };
                  });
                  return next;
                });
                setSaved(false);
              }}
              className={`cursor-pointer rounded px-2.5 py-1 font-mono-num text-xs font-extrabold ${
                formation === f
                  ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/45'
                  : 'bg-[#131E31] text-slate-400 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {/* 2D Interactive Pitch + Individual Player Tactics */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.25fr_0.95fr]">
        <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4">
          <div className="mb-2 flex items-center justify-between text-xs font-bold text-slate-400">
            <span>DISPOSICIÓN {formation} · ARRASTRA LAS CHAPAS</span>
            <span className="text-emerald-400">ATAQUE →</span>
          </div>

          <div
            ref={pitchRef}
            className="tactic-pitch"
            onPointerMove={handlePitchPointerMove}
            onPointerUp={() => {
              draggingPlayerId.current = null;
            }}
            onPointerCancel={() => {
              draggingPlayerId.current = null;
            }}
          >
            <div className="tactic-middle" />
            <div className="tactic-circle" />
            <div className="tactic-area left" />
            <div className="tactic-area right" />

            {starters.map((st) => {
              const ind = getIndFor(st.id, st.slot);
              const isSelected = selectedStarter?.id === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    setSelectedId(st.id);
                    draggingPlayerId.current = st.id;
                    pitchRef.current?.setPointerCapture(e.pointerId);
                  }}
                  onClick={() => setSelectedId(st.id)}
                  style={{
                    left: `${(ind.anchorX / 105) * 100}%`,
                    top: `${(ind.anchorY / 68) * 100}%`,
                  }}
                  className={`tactic-token ${st.slot[3] === 0 ? 'keeper' : ''} ${
                    isSelected ? 'selected' : ''
                  }`}
                >
                  <span>{st.player?.shirtNumber ?? st.slot[2]}</span>
                  <span className="pointer-events-none absolute top-full mt-0.5 rounded bg-[#070C16]/90 px-1 text-[9px] font-bold whitespace-nowrap text-slate-100">
                    {st.player?.displayName ?? `#${st.slot[2]}`}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Individual Instructions & Set Pieces */}
        <div className="space-y-4">
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-400">
                Instrucciones individuales
              </h2>
              {selectedStarter && (
                <button
                  type="button"
                  onClick={() =>
                    updateInd(selectedStarter.id, selectedStarter.slot, {
                      anchorX: selectedStarter.slot[0],
                      anchorY: selectedStarter.slot[1],
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2 py-1 text-[10px] font-bold text-slate-300 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Centrar chapa</span>
                </button>
              )}
            </div>

            {selectedStarter && selectedInd ? (
              <div className="space-y-3">
                <div className="rounded border border-slate-800 bg-[#131E31] px-3 py-2 font-bold text-white">
                  #{selectedStarter.player?.shirtNumber ?? selectedStarter.slot[2]}{' '}
                  {selectedStarter.player?.firstName} {selectedStarter.player?.lastName} (
                  {selectedStarter.player?.primaryPosition ?? ''})
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block font-bold text-slate-300">
                    Rol táctico
                    <select
                      value={selectedInd.role}
                      onChange={(e) =>
                        updateInd(selectedStarter.id, selectedStarter.slot, {
                          role: e.target.value as TacticalRole,
                        })
                      }
                      className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2 py-1.5 text-white"
                    >
                      {Object.entries(ROLE_LABELS)
                        .filter(([k]) => {
                          const gk = k === 'goalkeeper' || k === 'sweeperKeeper';
                          return isSelectedKeeper ? gk : !gk;
                        })
                        .map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                    </select>
                  </label>

                  {!isSelectedKeeper && (
                    <label className="block font-bold text-slate-300">
                      Tarea
                      <select
                        value={selectedInd.duty}
                        onChange={(e) => {
                          const d = e.target.value as TacticalDuty;
                          updateInd(selectedStarter.id, selectedStarter.slot, {
                            duty: d,
                            forwardRuns:
                              d === 'attack'
                                ? Math.max(selectedInd.forwardRuns, 0.78)
                                : d === 'defend'
                                  ? Math.min(selectedInd.forwardRuns, 0.25)
                                  : 0.5,
                          });
                        }}
                        className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2 py-1.5 text-white"
                      >
                        <option value="defend">Defensa</option>
                        <option value="support">Apoyo</option>
                        <option value="attack">Ataque</option>
                      </select>
                    </label>
                  )}
                </div>

                {!isSelectedKeeper && (
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['freedom', 'Libertad'],
                        ['passingRisk', 'Riesgo pase'],
                        ['forwardRuns', 'Desmarques'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <label key={k} className="block rounded bg-[#131E31] p-2 font-bold text-slate-300">
                        <div className="flex justify-between text-[10px]">
                          <span>{lbl}</span>
                          <span className="font-mono-num text-emerald-400">
                            {Math.round(selectedInd[k] * 100)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(selectedInd[k] * 100)}
                          onChange={(e) =>
                            updateInd(selectedStarter.id, selectedStarter.slot, {
                              [k]: Number(e.target.value) / 100,
                            })
                          }
                          className="mt-1.5 w-full accent-[#10B981]"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-slate-400">Selecciona una chapa sobre el campo.</p>
            )}
          </section>

          {/* Set-piece takers & Captain */}
          <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-wider text-sky-400">
              Capitanía y lanzadores a balón parado
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  ['captainId', 'Capitán'],
                  ['penaltyTakerId', 'Penaltis'],
                  ['cornerTakerId', 'Córneres'],
                  ['freeKickTakerId', 'Faltas directas'],
                ] as const
              ).map(([field, lbl]) => (
                <label key={field} className="block font-bold text-slate-300">
                  {lbl}
                  <select
                    value={setPieces[field] ?? ''}
                    onChange={(e) => {
                      setSaved(false);
                      setSetPieces((prev) => ({ ...prev, [field]: e.target.value || undefined }));
                    }}
                    className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2 py-1.5 text-white"
                  >
                    <option value="">Automático</option>
                    {starters.map((st) => (
                      <option key={st.id} value={st.id}>
                        #{st.player?.shirtNumber ?? st.slot[2]} {st.player?.displayName ?? st.id}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Collective Instructions Grid */}
      <section className="rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Instrucciones colectivas del equipo
          </h2>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['build', 'Sacar jugada desde atrás'],
                ['counter', 'Buscar contraataque'],
                ['wings', 'Juego por bandas'],
                ['counterpress', 'Presión tras pérdida'],
              ] as const
            ).map(([k, lbl]) => (
              <label
                key={k}
                className="flex cursor-pointer items-center gap-1.5 rounded border border-slate-800 bg-[#131E31] px-2.5 py-1 font-bold text-slate-200"
              >
                <input
                  type="checkbox"
                  checked={Boolean(tactics[k])}
                  onChange={(e) => {
                    setSaved(false);
                    setTactics({ ...tactics, [k]: e.target.checked });
                  }}
                  className="h-3.5 w-3.5 accent-[#10B981]"
                />
                <span>{lbl}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {TACTICAL_REGISTRY.map((spec) => {
            const val = tactics[spec.id];
            if (spec.valueType === 'range') {
              return (
                <label key={spec.id} className="block rounded border border-slate-800 bg-[#131E31] p-2.5">
                  <div className="flex justify-between font-bold text-slate-200">
                    <span>{spec.label}</span>
                    <span className="font-mono-num text-emerald-400">{String(val)}</span>
                  </div>
                  <input
                    type="range"
                    min={spec.min ?? 0}
                    max={spec.max ?? 100}
                    value={Number(val)}
                    onChange={(e) => {
                      setSaved(false);
                      setTactics({ ...tactics, [spec.id]: Number(e.target.value) });
                    }}
                    className="mt-1.5 w-full accent-[#10B981]"
                  />
                </label>
              );
            }
            if (spec.valueType === 'enum') {
              const optionLabels: Record<string, string> = {
                mixed: 'Mixto',
                short: 'Corto',
                direct: 'Directo',
                zonal: 'Zonal',
                individual: 'Al hombre',
                all: 'Todo el campo',
                own: 'Campo propio',
                middle: 'Mediocampo',
                wide: 'Bandas',
              };
              return (
                <label key={spec.id} className="block rounded border border-slate-800 bg-[#131E31] p-2.5">
                  <span className="font-bold text-slate-200">{spec.label}</span>
                  <select
                    value={String(val)}
                    onChange={(e) => {
                      setSaved(false);
                      setTactics({ ...tactics, [spec.id]: e.target.value });
                    }}
                    className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] p-1.5 text-white"
                  >
                    {spec.allowedValues?.map((opt) => (
                      <option key={opt} value={opt}>
                        {optionLabels[opt] ?? opt}
                      </option>
                    ))}
                  </select>
                </label>
              );
            }
            return (
              <label
                key={spec.id}
                className="flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-[#131E31] p-2.5 font-bold text-slate-200"
              >
                <span>{spec.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(val)}
                  onChange={(e) => {
                    setSaved(false);
                    setTactics({ ...tactics, [spec.id]: e.target.checked });
                  }}
                  className="h-4 w-4 accent-[#10B981]"
                />
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
}
