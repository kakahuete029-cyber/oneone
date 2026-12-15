import { Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { matchAudio } from '../../audio/matchAudio';
import type { CareerSaveSummary } from '../../career/CareerEngine';
import type { CareerSettings, CareerState } from '../../career/CareerState';
import type { Difficulty } from '../../engine/ai/TacticalCoach';

export interface SettingsProps {
  state: CareerState;
  savedSlots?: CareerSaveSummary[];
  onSaveNow: (slot?: string) => Promise<void>;
  onLoadSlot?: (slot: string) => Promise<void>;
  onDeleteSlot?: (slot: string) => Promise<void>;
  onRecoverBackup: () => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportJson: (file: File) => Promise<void>;
  onReturnToMainMenu: () => void;
  onRefresh: () => void;
}

export function Settings({
  state,
  savedSlots = [],
  onSaveNow,
  onLoadSlot,
  onDeleteSlot,
  onRecoverBackup,
  onExportJson,
  onImportJson,
  onReturnToMainMenu,
  onRefresh,
}: SettingsProps) {
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [customSlot, setCustomSlot] = useState('career-main');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    try {
      await fn();
      setStatus({ ok: true, text: successText });
    } catch (err) {
      setStatus({
        ok: false,
        text: err instanceof Error ? err.message : 'No se pudo completar la operación.',
      });
    } finally {
      setBusy(false);
    }
  };

  function syncAudio() {
    matchAudio.setMuted(state.settings.soundEnabled === false);
    matchAudio.setVolume((state.settings.volume ?? 75) / 100);
    matchAudio.setMusicEnabled(Boolean(state.settings.musicEnabled));
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-extrabold tracking-tight text-white">
          CONFIGURACIÓN Y GUARDADO
        </h1>
        <p className="text-xs text-slate-400">
          Opciones visuales, sonido y música ambiental, autoguardado multi-ranura y respaldo JSON
        </p>
      </div>

      {status && (
        <div
          role="status"
          className={`rounded border px-3.5 py-2 text-xs font-bold ${
            status.ok
              ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
              : 'border-rose-500/40 bg-rose-950/30 text-rose-300'
          }`}
        >
          {status.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Simulación, pantalla y audio
          </h2>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <label className="font-bold text-slate-300">
              Dificultad táctica IA
              <select
                value={state.difficulty}
                onChange={(e) => {
                  state.difficulty = e.target.value as Difficulty;
                  onRefresh();
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
              >
                <option value="easy">Fácil</option>
                <option value="normal">Normal</option>
                <option value="hard">Difícil</option>
                <option value="expert">Experto</option>
              </select>
            </label>

            <label className="font-bold text-slate-300">
              Tamaño de interfaz
              <select
                value={state.settings.uiScale ?? 'normal'}
                onChange={(e) => {
                  state.settings.uiScale = e.target.value as NonNullable<CareerSettings['uiScale']>;
                  onRefresh();
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
              >
                <option value="compact">Compacta (93%)</option>
                <option value="normal">Estándar (100%)</option>
                <option value="large">Amplia (107%)</option>
              </select>
            </label>

            <label className="font-bold text-slate-300">
              Frecuencia de autoguardado
              <select
                value={state.settings.autosaveFrequency ?? 'daily'}
                onChange={(e) => {
                  const freq = e.target.value as NonNullable<CareerSettings['autosaveFrequency']>;
                  state.settings.autosaveFrequency = freq;
                  state.settings.autoSave = freq !== 'manual';
                  onRefresh();
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
              >
                <option value="daily">Tras cada día / partido</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensual</option>
                <option value="manual">Solo manual</option>
              </select>
            </label>

            <label className="font-bold text-slate-300">
              Calidad visual del campo 2D
              <select
                value={state.settings.pitchQuality ?? 'high'}
                onChange={(e) => {
                  state.settings.pitchQuality = e.target.value as NonNullable<
                    CareerSettings['pitchQuality']
                  >;
                  onRefresh();
                }}
                className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
              >
                <option value="low">Ligera</option>
                <option value="medium">Media</option>
                <option value="high">Alta</option>
              </select>
            </label>
          </div>

          <label className="block rounded border border-slate-800 bg-[#131E31] p-2.5 font-bold text-slate-300">
            <div className="flex justify-between">
              <span>Volumen general</span>
              <span className="font-mono-num text-emerald-400">
                {state.settings.volume ?? 75}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={state.settings.volume ?? 75}
              onChange={(e) => {
                state.settings.volume = Number(e.target.value);
                syncAudio();
                onRefresh();
              }}
              className="mt-1.5 w-full accent-[#10B981]"
            />
          </label>

          <div className="space-y-2">
            <label className="flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-[#131E31] px-3 py-2 font-bold text-slate-200">
              <span>Efectos de sonido del partido</span>
              <input
                type="checkbox"
                checked={state.settings.soundEnabled !== false}
                onChange={(e) => {
                  state.settings.soundEnabled = e.target.checked;
                  syncAudio();
                  onRefresh();
                }}
                className="h-4 w-4 accent-[#10B981]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-[#131E31] px-3 py-2 font-bold text-slate-200">
              <span>Música ambiental en directo</span>
              <input
                type="checkbox"
                checked={Boolean(state.settings.musicEnabled)}
                onChange={(e) => {
                  state.settings.musicEnabled = e.target.checked;
                  syncAudio();
                  onRefresh();
                }}
                className="h-4 w-4 accent-[#10B981]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between rounded border border-slate-800 bg-[#131E31] px-3 py-2 font-bold text-slate-200">
              <span>Animaciones suaves de navegación</span>
              <input
                type="checkbox"
                checked={state.settings.animationsEnabled !== false}
                onChange={(e) => {
                  state.settings.animationsEnabled = e.target.checked;
                  onRefresh();
                }}
                className="h-4 w-4 accent-[#10B981]"
              />
            </label>
          </div>
        </section>

        <section className="space-y-3 rounded-md border border-slate-800 bg-[#0D1524] p-4 text-xs">
          <h2 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
            Ranuras de guardado y respaldo
          </h2>

          <div className="flex gap-2">
            <input
              type="text"
              value={customSlot}
              onChange={(e) => setCustomSlot(e.target.value)}
              placeholder="Nombre de ranura..."
              className="flex-1 rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-white outline-none focus:border-[#10B981]"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                runAction(
                  () => onSaveNow(customSlot.trim() || 'career-main'),
                  `Carrera guardada en ranura "${customSlot.trim() || 'career-main'}".`
                )
              }
              className="cursor-pointer rounded bg-[#10B981] px-4 py-2 font-extrabold text-slate-950 hover:bg-[#22C55E] disabled:opacity-50"
            >
              Guardar ranura
            </button>
          </div>

          {savedSlots.length > 0 && (
            <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
              {savedSlots.map((sl) => (
                <div
                  key={sl.slot}
                  className="flex items-center justify-between gap-2 rounded border border-slate-800 bg-[#131E31] px-2.5 py-1.5"
                >
                  <div className="min-w-0">
                    <div className="truncate font-bold text-white">
                      {sl.slot} · {sl.clubName}
                    </div>
                    <div className="text-[10px] tabular-nums text-slate-400">
                      {sl.seasonLabel} · {sl.currentDate}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {onLoadSlot && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(() => onLoadSlot(sl.slot), `Ranura "${sl.slot}" cargada.`)
                        }
                        className="cursor-pointer rounded bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                      >
                        Cargar
                      </button>
                    )}
                    {onDeleteSlot && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(() => onDeleteSlot(sl.slot), `Ranura "${sl.slot}" eliminada.`)
                        }
                        aria-label={`Eliminar ${sl.slot}`}
                        className="cursor-pointer rounded bg-rose-500/15 p-1 text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => runAction(onRecoverBackup, 'Copia de seguridad anterior restaurada.')}
            className="w-full cursor-pointer rounded border border-slate-700 bg-[#131E31] py-2 font-bold text-slate-200 hover:bg-[#1B2B45] disabled:opacity-50"
          >
            Recuperar copia de seguridad automática
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => runAction(onExportJson, 'Archivo JSON descargado.')}
              className="cursor-pointer rounded border border-slate-700 bg-[#131E31] py-2 font-bold text-sky-400 hover:bg-[#1B2B45]"
            >
              Exportar JSON
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
              className="cursor-pointer rounded border border-slate-700 bg-[#131E31] py-2 font-bold text-slate-200 hover:bg-[#1B2B45]"
            >
              Importar JSON
            </button>
          </div>

          <a
            href="/proyecto-completo.txt"
            download="proyecto-completo.txt"
            className="block w-full cursor-pointer rounded border border-slate-700 bg-[#131E31] py-2 text-center font-bold text-sky-300 no-underline hover:bg-[#1B2B45]"
          >
            Descargar código completo (.txt)
          </a>

          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.currentTarget.value = '';
              if (file) {
                runAction(() => onImportJson(file), 'Archivo de carrera importado y cargado.');
              }
            }}
          />

          <button
            type="button"
            onClick={onReturnToMainMenu}
            className="w-full cursor-pointer rounded border border-rose-500/40 bg-rose-950/25 py-2.5 font-extrabold text-rose-300 hover:bg-rose-950/45"
          >
            Salir al menú principal
          </button>
        </section>
      </div>
    </div>
  );
}
