import { useRef, useState } from 'react';

import {
  applyIndividualTactic,
  createIndividualTactic,
  ROLE_LABELS,
} from '../sim/tacticalRoles';

import { clamp } from '../sim/math';
import {
  validateIndividualTactic,
  validateTacticalSettings,
} from '../engine/ai/TacticalRegistry';

import type {
  IndividualTactic,
  MatchState,
  TacticalDuty,
  TacticalRole,
} from '../sim/types';

interface Props {
  state: MatchState;
  onApply: () => void;
}

export function TacticalBoard({
  state,
  onApply,
}: Props) {
  const pitchRef = useRef<HTMLDivElement>(null);

  const dragging = useRef<number | null>(null);

  const players = state.players.filter(
    (p) => p.team === 0
  );

  const [selected, setSelected] = useState(
    players[0].id
  );

  const [draft, setDraft] = useState<
    Record<number, IndividualTactic>
  >(() =>
    Object.fromEntries(
      players.map((p) => [
        p.id,
        {
          ...(p.customTactic ??
            createIndividualTactic(p)),
        },
      ])
    )
  );

  const [settings, setSettings] = useState(
    () => ({ ...state.configurations[0] })
  );

  const [applied, setApplied] = useState(false);

  const player = players.find(
    (p) => p.id === selected
  )!;

  const current = draft[selected];

  function change(
    id: number,
    patch: Partial<IndividualTactic>
  ) {
    setApplied(false);

    setDraft((old) => ({
      ...old,
      [id]: {
        ...old[id],
        ...patch,
      },
    }));
  }

  function move(
    event: React.PointerEvent<HTMLDivElement>
  ) {
    const id = dragging.current;

    if (id === null || !pitchRef.current) {
      return;
    }

    const rect =
      pitchRef.current.getBoundingClientRect();

    const x =
      ((event.clientX - rect.left) /
        rect.width) *
      105;

    const y =
      ((event.clientY - rect.top) /
        rect.height) *
      68;

    change(id, {
      anchorX: clamp(x, 1, 104),
      anchorY: clamp(y, 1, 67),
    });
  }

  function apply() {
    for (const p of players) {
      applyIndividualTactic(
        p,
        validateIndividualTactic(draft[p.id])
      );
    }

    Object.assign(
      state.configurations[0],
      validateTacticalSettings(settings)
    );

    state.aiTimer = 0;

    setApplied(true);

    onApply();
  }

  const teamSliders = [
    ['tempo', 'Ritmo'],
    ['width', 'Amplitud'],
    ['height', 'Altura del bloque'],
    ['pressure', 'Presión'],
    ['defensiveLine', 'Línea defensiva'],
    ['possession', 'Posesión'],
    ['crosses', 'Frecuencia de centros'],
  ] as const;

  const playerSliders = [
    ['freedom', 'Libertad'],
    ['passingRisk', 'Riesgo de pase'],
    ['forwardRuns', 'Desmarques'],
  ] as const;

  return (
    <section className="tactic-editor">
      <div className="tactic-head">
        <div>
          <strong>PIZARRA TÁCTICA</strong>

          <small>
            Arrastra las chapas para cambiar
            su posición base.
          </small>
        </div>

        <span>ATAQUE →</span>
      </div>

      <div className="tactic-layout">
        <div
          ref={pitchRef}
          className="tactic-pitch"
          onPointerMove={move}
          onPointerUp={() => {
            dragging.current = null;
          }}
          onPointerCancel={() => {
            dragging.current = null;
          }}
          onLostPointerCapture={() => {
            dragging.current = null;
          }}
        >
          <div className="tactic-middle" />
          <div className="tactic-circle" />

          <div className="tactic-area left" />
          <div className="tactic-area right" />

          {players.map((p) => {
            const position = draft[p.id];

            return (
              <button
                key={p.id}
                type="button"
                aria-label={`${p.name}, dorsal ${p.n}`}
                className={
                  'tactic-token' +
                  (p.keeper ? ' keeper' : '') +
                  (selected === p.id
                    ? ' selected'
                    : '')
                }
                style={{
                  left:
                    (position.anchorX / 105) * 100 +
                    '%',

                  top:
                    (position.anchorY / 68) * 100 +
                    '%',
                }}
                onPointerDown={(event) => {
                  event.preventDefault();

                  setSelected(p.id);

                  dragging.current = p.id;

                  pitchRef.current?.setPointerCapture(
                    event.pointerId
                  );
                }}
                onClick={() => setSelected(p.id)}
              >
                {p.n}
              </button>
            );
          })}
        </div>

        <div className="tactic-individual">
          <h3>
            #{player.n} {player.name}
          </h3>

          <label>
            Rol

            <select
              value={current.role}
              onChange={(event) =>
                change(selected, {
                  role: event.target.value as TacticalRole,
                })
              }
            >
              {Object.entries(ROLE_LABELS)
                .filter(([key]) => {
                  const keeperRole =
                    key === 'goalkeeper' ||
                    key === 'sweeperKeeper';

                  return player.keeper
                    ? keeperRole
                    : !keeperRole;
                })
                .map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
            </select>
          </label>

          {!player.keeper && (
            <>
              <label>
                Función

                <select
                  value={current.duty}
                  onChange={(event) => {
                    const nextDuty = event.target.value as TacticalDuty;
                    change(selected, {
                      duty: nextDuty,
                      forwardRuns:
                        nextDuty === 'attack'
                          ? Math.max(current.forwardRuns, 0.78)
                          : nextDuty === 'defend'
                            ? Math.min(current.forwardRuns, 0.25)
                            : current.forwardRuns <= 0.25 || current.forwardRuns >= 0.78
                              ? 0.5
                              : current.forwardRuns,
                    });
                  }}
                >
                  <option value="defend">
                    Defensa
                  </option>

                  <option value="support">
                    Apoyo
                  </option>

                  <option value="attack">
                    Ataque
                  </option>
                </select>
              </label>

              {playerSliders.map(([key, label]) => (
                <label key={key}>
                  {label}
                  {' · '}
                  {Math.round(current[key] * 100)}%

                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={Math.round(current[key] * 100)}
                    onChange={(event) =>
                      change(selected, {
                        [key]:
                          Number(event.target.value) / 100,
                      })
                    }
                  />
                </label>
              ))}
            </>
          )}

          <small>
            X: {current.anchorX.toFixed(1)}
            {' · '}
            Y: {current.anchorY.toFixed(1)}
          </small>
        </div>
      </div>

      <div className="tactic-team-settings">
        <label>
          Tipo de pase

          <select
            value={settings.passing}
            onChange={(event) => {
              setApplied(false);

              setSettings({
                ...settings,
                passing:
                  event.target.value as
                  'short' | 'mixed' | 'direct',
              });
            }}
          >
            <option value="short">
              Pases cortos
            </option>

            <option value="mixed">
              Pases mixtos
            </option>

            <option value="direct">
              Juego directo
            </option>
          </select>
        </label>

        <label>
          Zona de presión
          <select
            value={settings.pressureZone}
            onChange={(event) => {
              setApplied(false);
              setSettings({
                ...settings,
                pressureZone: event.target.value as 'all' | 'own' | 'middle' | 'wide',
              });
            }}
          >
            <option value="all">Todo el campo</option>
            <option value="own">Campo propio</option>
            <option value="middle">Zona central</option>
            <option value="wide">Bandas</option>
          </select>
        </label>

        <label>
          Tipo de marcaje
          <select
            value={settings.marking}
            onChange={(event) => {
              setApplied(false);
              setSettings({
                ...settings,
                marking: event.target.value as 'zonal' | 'individual',
              });
            }}
          >
            <option value="zonal">Zonal</option>
            <option value="individual">Individual</option>
          </select>
        </label>

        {teamSliders.map(([key, label]) => (
          <label key={key}>
            {label} · {settings[key]}

            <input
              type="range"
              min="0"
              max="100"
              value={settings[key]}
              onChange={(event) => {
                setApplied(false);

                setSettings({
                  ...settings,
                  [key]: Number(event.target.value),
                });
              }}
            />
          </label>
        ))}

        <label className="flex items-center gap-2 pt-2">
          <input
            type="checkbox"
            checked={settings.doubleMark}
            onChange={(event) => {
              setApplied(false);
              setSettings({ ...settings, doubleMark: event.target.checked });
            }}
          />
          Doble marcaje (2v1)
        </label>
      </div>

      <button
        type="button"
        className="tactic-apply"
        onClick={apply}
      >
        {applied
          ? '✓ TÁCTICA APLICADA'
          : 'APLICAR TÁCTICA'}
      </button>
    </section>
  );
}
