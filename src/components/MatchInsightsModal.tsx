import { useRef, useState } from 'react';
import type { AdaptiveMatchDirector } from '../engine/ai/AdaptiveMatchDirector';
import type { Difficulty } from '../engine/ai/TacticalCoach';
import { applyMatchSave, createMatchSaveRepository, extractMatchSave } from '../engine/persistence/matchSave';
import type { ProfessionalEngine } from '../engine/ProfessionalEngine';
import type { ReplayClip } from '../engine/replay/ReplayRecorder';
import { ComparisonStats } from './ComparisonStats';
import { TacticalBoard } from './TacticalBoard';
import { FORMATIONS } from '../sim/physics';
import type { MatchState } from '../sim/types';

export type InsightsTab = 'analytics' | 'coach' | 'replays' | 'saves';

export interface MatchInsightsModalProps {
  initialTab: InsightsTab;
  state: MatchState;
  engine: ProfessionalEngine;
  director?: AdaptiveMatchDirector | null;
  onSelectReplay: (clip: ReplayClip) => void;
  onChangeFormation: (formation: string) => void;
  onDifficultyChange: (difficulty: Difficulty) => void;
  onStateMutated: () => void;
  onClose: () => void;
}

const DIFFICULTY_OPTIONS: { id: Difficulty; label: string }[] = [
  { id: 'easy', label: 'Fácil' },
  { id: 'normal', label: 'Normal' },
  { id: 'hard', label: 'Difícil' },
  { id: 'expert', label: 'Experto' },
];

const PHILOSOPHY_LABELS: Record<string, string> = {
  possession: 'Posesión',
  counter: 'Contraataque',
  highPress: 'Presión alta',
  lowBlock: 'Bloque bajo',
  direct: 'Juego directo',
  wide: 'Bandas',
  combination: 'Asociativo',
  physical: 'Físico',
  balanced: 'Equilibrado',
};

const SAVE_SLOT = 'principal';

export function MatchInsightsModal({
  initialTab,
  state,
  engine,
  director,
  onSelectReplay,
  onChangeFormation,
  onDifficultyChange,
  onStateMutated,
  onClose,
}: MatchInsightsModalProps) {
  const [tab, setTab] = useState<InsightsTab>(initialTab);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => engine.getDifficulty());
  const [boardResetKey, setBoardResetKey] = useState(0);
  const [saveMessage, setSaveMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const repoRef = useRef(createMatchSaveRepository());
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const homeId = state.options?.homeId ?? 'MAD';
  const awayId = state.options?.awayId ?? 'BCN';
  const homeName = state.options?.homeName ?? 'Madrid';
  const awayName = state.options?.awayName ?? 'Barcelona';

  const homeTeam = engine.analytics.teams[0];
  const awayTeam = engine.analytics.teams[1];
  const ppdaHome = engine.analytics.ppda(0);
  const ppdaAway = engine.analytics.ppda(1);
  const terrHome = Math.round(engine.analytics.territorialControl(0) * 100);
  const terrAway = 100 - terrHome;
  const momentumHome = engine.analytics.momentum(0, state.matchTime);
  const momentumPct = Math.round(((momentumHome + 1) / 2) * 100);

  const individualRows = Array.from(engine.analytics.individual.entries())
    .map(([id, stats]) => {
      const player = state.players.find((p) => p.id === id);
      return {
        id,
        label: player ? `${player.team === 0 ? homeId : awayId} #${player.n} ${player.name}` : `#${id}`,
        team: player?.team ?? 0,
        xg: stats.xg,
        xa: stats.xa,
        shots: stats.shots,
        passes: stats.attemptedPasses,
        completed: stats.completedPasses,
        recoveries: stats.recoveries,
      };
    })
    .filter((r) => r.xg > 0 || r.xa > 0 || r.shots > 0 || r.passes >= 2)
    .sort((a, b) => b.xg + b.xa - (a.xg + a.xa))
    .slice(0, 6);

  const coachProfile = engine.getCoachProfile();
  const coachHistory = [...engine.getCoachHistory()].reverse();
  const h2hMemory = engine.memory.get(awayId, homeId);
  const clips = [...engine.replays.getClips()].reverse();

  const handleSave = async () => {
    setBusy(true);
    try {
      const payload = extractMatchSave(state, engine, director);
      await repoRef.current.save(SAVE_SLOT, payload);
      setSaveMessage({ kind: 'ok', text: `Partida guardada (${payload.savedAtLabel}).` });
    } catch (err) {
      setSaveMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'No se pudo guardar la partida.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleLoad = async (useBackup = false) => {
    setBusy(true);
    try {
      const loaded = useBackup
        ? await repoRef.current.recover(SAVE_SLOT)
        : await repoRef.current.load(SAVE_SLOT);
      if (!loaded) {
        setSaveMessage({
          kind: 'err',
          text: useBackup ? 'No hay copia de seguridad disponible.' : 'No hay ninguna partida guardada.',
        });
        return;
      }
      applyMatchSave(state, engine, loaded, director);
      setDifficulty(loaded.difficulty);
      onStateMutated();
      setSaveMessage({
        kind: 'ok',
        text: `${useBackup ? 'Copia recuperada' : 'Partida cargada'} (${loaded.savedAtLabel}).`,
      });
    } catch (err) {
      setSaveMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error al cargar la partida.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    try {
      const payload = extractMatchSave(state, engine, director);
      await repoRef.current.save(SAVE_SLOT, payload);
      const blob = await repoRef.current.exportSave(SAVE_SLOT);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `once-contra-once-${Date.now()}.json`;
      link.click();
      URL.revokeObjectURL(url);
      setSaveMessage({ kind: 'ok', text: 'Archivo JSON exportado correctamente.' });
    } catch (err) {
      setSaveMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error al exportar.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await repoRef.current.importSave(SAVE_SLOT, file);
      const loaded = await repoRef.current.load(SAVE_SLOT);
      if (loaded) {
        applyMatchSave(state, engine, loaded, director);
        setDifficulty(loaded.difficulty);
        onStateMutated();
        setSaveMessage({ kind: 'ok', text: `Partida importada (${loaded.savedAtLabel}).` });
      }
    } catch (err) {
      setSaveMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Archivo de partida no válido.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      role="dialog"
      aria-label="Centro táctico y análisis del motor profesional"
      className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0c1524] text-[#eef5ff] shadow-2xl"
    >
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#101c30] px-4 py-3">
        <div className="flex items-center gap-3">
          <strong className="text-sm tracking-wider text-white sm:text-base">
            CENTRO DE MOTOR PROFESIONAL
          </strong>
          <span className="rounded bg-[#252e40] px-2 py-0.5 text-xs font-bold tabular-nums text-[#dfe9f8]">
            {homeId} {state.score[0]} - {state.score[1]} {awayId}
          </span>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded border border-white/15 bg-[#1c2739] px-3 py-1.5 text-xs font-semibold text-[#d7e1ef] hover:bg-[#36445f]"
        >
          Cerrar ✕
        </button>
      </header>

      <nav className="flex flex-wrap gap-1 border-b border-white/10 bg-[#0e192b] px-4 py-2">
        {(
          [
            ['analytics', 'Análisis Avanzado'],
            ['coach', 'Táctica & Entrenador'],
            ['replays', `Repeticiones (${clips.length})`],
            ['saves', 'Guardado IndexedDB'],
          ] as [InsightsTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold transition-colors ${
              tab === key
                ? 'bg-[#db2745] text-white'
                : 'bg-[#19283f] text-[#b8c7dc] hover:bg-[#243958]'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      <div className="flex-1 overflow-y-auto p-4 text-xs sm:text-sm">
        {tab === 'analytics' && (
          <div className="space-y-4">
            <ComparisonStats state={state} engine={engine} />

            <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
              <div className="mb-1.5 flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#b6c7df]">
                <span className="text-[#ff697e]">{homeId} Momentum</span>
                <span>Momentum en vivo ({momentumHome >= 0 ? `+${momentumHome.toFixed(2)}` : momentumHome.toFixed(2)})</span>
                <span className="text-[#8fc4ff]">{awayId} Momentum</span>
              </div>
              <div className="relative h-2.5 w-full overflow-hidden rounded bg-[#274c7a]">
                <div
                  className="h-full bg-[#e52d49] transition-all duration-300"
                  style={{ width: `${momentumPct}%` }}
                />
                <div className="absolute top-0 left-1/2 h-full w-0.5 -translate-x-1/2 bg-white/60" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Métricas colectivas
                </h3>
                <div className="space-y-2 tabular-nums">
                  {[
                    ['Goles esperados (xG)', homeTeam.xg.toFixed(2), awayTeam.xg.toFixed(2)],
                    ['Asistencias esp. (xA)', homeTeam.xa.toFixed(2), awayTeam.xa.toFixed(2)],
                    [
                      'Pases comp. / int.',
                      `${homeTeam.completedPasses}/${homeTeam.attemptedPasses}`,
                      `${awayTeam.completedPasses}/${awayTeam.attemptedPasses}`,
                    ],
                    ['Pases progresivos', String(homeTeam.progressivePasses), String(awayTeam.progressivePasses)],
                    ['Recuperaciones altas', String(homeTeam.highRecoveries), String(awayTeam.highRecoveries)],
                    ['PPDA (presión)', ppdaHome !== null ? ppdaHome.toFixed(1) : '—', ppdaAway !== null ? ppdaAway.toFixed(1) : '—'],
                    ['Control territorial', `${terrHome}%`, `${terrAway}%`],
                  ].map(([metric, a, b]) => (
                    <div key={metric} className="flex items-center justify-between border-b border-white/5 pb-1 text-xs">
                      <span className="font-bold text-[#ff7a8d]">{a}</span>
                      <span className="text-[#c5d4e8]">{metric}</span>
                      <span className="font-bold text-[#9ac8ff]">{b}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Aporte individual (xG / xA)
                </h3>
                {individualRows.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#8aa0be]">
                    Aún no hay suficientes acciones registradas en el partido.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs tabular-nums">
                    {individualRows.map((row) => (
                      <div
                        key={row.id}
                        className="flex items-center justify-between rounded bg-[#16263f] px-2.5 py-1.5"
                      >
                        <span className={row.team === 0 ? 'font-semibold text-[#ff93a2]' : 'font-semibold text-[#9ecaff]'}>
                          {row.label}
                        </span>
                        <span className="text-[#dce7f7]">
                          xG {row.xg.toFixed(2)} · xA {row.xa.toFixed(2)} · {row.completed}/{row.passes} P
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'coach' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Formación {homeName} (Local)
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {Object.keys(FORMATIONS).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        onChangeFormation(f);
                        setBoardResetKey((k) => k + 1);
                      }}
                      className={`cursor-pointer rounded border px-3 py-1.5 text-xs font-bold ${
                        state.formations[0] === f
                          ? 'border-[#ff6b82] bg-[#db2745] text-white'
                          : 'border-white/10 bg-[#19283f] text-[#c7d5e8] hover:bg-[#243958]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Dificultad del Entrenador Rival
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {DIFFICULTY_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDifficulty(opt.id);
                        onDifficultyChange(opt.id);
                      }}
                      className={`cursor-pointer rounded border px-3 py-1.5 text-xs font-bold ${
                        difficulty === opt.id
                          ? 'border-[#4be6a6] bg-[#1e7459] text-white'
                          : 'border-white/10 bg-[#19283f] text-[#c7d5e8] hover:bg-[#243958]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-[#9cb1cc]">
                  Rival: <strong className="text-white">{coachProfile.name}</strong> · Estilo{' '}
                  <span className="text-[#9ac8ff]">
                    {PHILOSOPHY_LABELS[coachProfile.philosophy] ?? coachProfile.philosophy}
                  </span>{' '}
                  · Sistema actual <strong className="text-white">{state.formations[1]}</strong>
                </p>
              </div>
            </div>

            <TacticalBoard
              key={`${state.formations[0]}-${boardResetKey}`}
              state={state}
              onApply={onStateMutated}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Decisiones adaptativas de {awayId} ({coachHistory.length})
                </h3>
                {coachHistory.length === 0 ? (
                  <p className="py-4 text-xs text-[#8aa0be]">
                    El entrenador rival analiza el partido cada 30 segundos de reloj de juego.
                  </p>
                ) : (
                  <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1 text-xs">
                    {coachHistory.map((item, idx) => (
                      <div key={idx} className="rounded border border-white/5 bg-[#16263f] p-2">
                        <div className="flex items-center justify-between font-bold text-white">
                          <span>Min {Math.round(item.minute)}&apos;</span>
                          <span className="text-[#8fc4ff]">
                            {item.formation ? `Cambio a ${item.formation}` : item.settings.style}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[#c0d0e6]">{item.reason}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-white/10 bg-[#111e33] p-3">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
                  Memoria histórica del rival ({awayName} vs {homeName})
                </h3>
                {!h2hMemory ? (
                  <p className="py-4 text-xs text-[#8aa0be]">
                    Sin enfrentamientos previos registrados. Se actualizará automáticamente al finalizar el partido.
                  </p>
                ) : (
                  <div className="space-y-1.5 text-xs text-[#c9d7ea]">
                    <p>
                      Partidos: <strong className="text-white">{h2hMemory.matches}</strong> (G{' '}
                      {h2hMemory.wins} · E {h2hMemory.draws} · P {h2hMemory.losses})
                    </p>
                    <p>
                      Posesión media rival:{' '}
                      <strong className="text-white">{h2hMemory.averagePossession.toFixed(1)}%</strong> · xG
                      recibido medio:{' '}
                      <strong className="text-white">{h2hMemory.averageOpponentXG.toFixed(2)}</strong>
                    </p>
                    <p>
                      Amenaza por zonas: Izq{' '}
                      <strong>{Math.round(h2hMemory.leftThreat * 100)}%</strong> · Centro{' '}
                      <strong>{Math.round(h2hMemory.centerThreat * 100)}%</strong> · Der{' '}
                      <strong>{Math.round(h2hMemory.rightThreat * 100)}%</strong>
                    </p>
                    {Object.keys(h2hMemory.dangerousPlayers).length > 0 && (
                      <p>
                        Jugadores vigilados:{' '}
                        <strong className="text-[#ff8f9f]">
                          {Object.keys(h2hMemory.dangerousPlayers).join(', ')}
                        </strong>
                      </p>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {tab === 'replays' && (
          <div className="space-y-2">
            {clips.length === 0 ? (
              <div className="rounded-lg border border-white/10 bg-[#111e33] p-6 text-center text-xs text-[#95aac7]">
                Aún no hay jugadas clave capturadas. Dispara, regatea o intercepta un balón para generar repeticiones automáticas.
              </div>
            ) : (
              clips.map((clip) => {
                const sec = Math.floor(clip.matchTime);
                const clock = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
                const score = clip.frames[clip.frames.length - 1]?.score ?? [0, 0];
                return (
                  <div
                    key={clip.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#111e33] px-3 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="rounded bg-[#db2745] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
                        {clock}
                      </span>
                      <strong className="text-xs text-white sm:text-sm">{clip.label}</strong>
                      <span className="text-xs tabular-nums text-[#a6b9d3]">
                        {homeId} {score[0]} - {score[1]} {awayId} · {clip.frames.length} fotogramas
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectReplay(clip)}
                      className="cursor-pointer rounded border border-white/15 bg-[#236c58] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#2d8870]"
                    >
                      Ver repetición ▶
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}

        {tab === 'saves' && (
          <div className="space-y-3 rounded-lg border border-white/10 bg-[#111e33] p-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9db1cc]">
              Persistencia local IndexedDB (Ranura principal + Copia de seguridad)
            </h3>
            <p className="text-xs text-[#b7c7de]">
              Guarda el marcador, minuto exacto, formaciones, configuración táctica de ambos equipos, dificultad y memoria histórica rival. Cada guardado conserva automáticamente una copia previa.
            </p>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={busy}
                onClick={handleSave}
                className="cursor-pointer rounded border border-white/15 bg-[#db2745] px-3 py-2 text-xs font-bold text-white hover:bg-[#ed3756] disabled:opacity-50"
              >
                Guardar partida
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleLoad(false)}
                className="cursor-pointer rounded border border-white/15 bg-[#1e3048] px-3 py-2 text-xs font-bold text-white hover:bg-[#2c4464] disabled:opacity-50"
              >
                Cargar partida
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleLoad(true)}
                className="cursor-pointer rounded border border-white/15 bg-[#1e3048] px-3 py-2 text-xs font-bold text-white hover:bg-[#2c4464] disabled:opacity-50"
              >
                Recuperar backup
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleExport}
                className="cursor-pointer rounded border border-white/15 bg-[#236c58] px-3 py-2 text-xs font-bold text-white hover:bg-[#2d8870] disabled:opacity-50"
              >
                Exportar JSON
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer rounded border border-white/15 bg-[#1c2739] px-3 py-2 text-xs font-bold text-white hover:bg-[#2b3b55] disabled:opacity-50"
              >
                Importar JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
              <a
                href="/proyecto-completo.txt"
                download="proyecto-completo.txt"
                className="inline-flex cursor-pointer items-center rounded border border-white/15 bg-[#19283f] px-3 py-2 text-xs font-bold text-[#9ac8ff] no-underline hover:bg-[#243958]"
              >
                Descargar código completo (.txt)
              </a>
            </div>

            {saveMessage && (
              <div
                role="status"
                className={`rounded border px-3 py-2 text-xs font-semibold ${
                  saveMessage.kind === 'ok'
                    ? 'border-[#33c48d]/40 bg-[#103326] text-[#8bf5ca]'
                    : 'border-[#ef3859]/40 bg-[#36131c] text-[#ff9eae]'
                }`}
              >
                {saveMessage.text}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
