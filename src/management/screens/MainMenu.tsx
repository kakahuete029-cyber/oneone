import {
  Award,
  Database,
  FolderOpen,
  Info,
  Play,
  PlusCircle,
  Power,
  RotateCcw,
  Settings as SettingsIcon,
  Swords,
  Trash2,
  Upload,
  UserCog,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CareerSaveSummary } from '../../career/CareerEngine';
import type { CareerSettings, ManagerProfile } from '../../career/CareerState';
import { CLUBS, getClub } from '../../data/clubs';
import {
  buildInitialWorldPlayers,
  type PersistentPlayer,
  type PlayerPosition,
} from '../../data/players';
import type { Difficulty } from '../../engine/ai/TacticalCoach';
import { ClubBadge } from '../ui/ClubBadge';
import { Modal } from '../ui/Modal';

export interface DatabaseClubOverride {
  name?: string;
  division?: 1 | 2;
  transferBudget?: number;
  reputation?: number;
}

export interface DatabasePlayerOverride {
  overall?: number;
  potential?: number;
  primaryPosition?: PlayerPosition;
  marketValue?: number;
}

export interface DatabaseOverrides {
  clubs: Record<string, DatabaseClubOverride>;
  players: Record<string, DatabasePlayerOverride>;
}

export interface MainMenuProps {
  hasSavedCareer: boolean;
  savedCareerSummary?: string | null;
  savedSlots?: CareerSaveSummary[];
  hasBackup?: boolean;
  pregameSettings?: Partial<CareerSettings>;
  onStartCareer: (
    clubId: string,
    managerName: string,
    difficulty: Difficulty,
    managerProfile?: ManagerProfile,
    dbOverrides?: DatabaseOverrides
  ) => void;
  onContinueCareer: (slot?: string) => void;
  onRecoverBackup?: () => void;
  onDeleteSlot?: (slot: string) => void;
  onImportCareerFile?: (file: File) => void;
  onSavePregameSettings?: (settings: Partial<CareerSettings>) => void;
  onQuickMatch: () => void;
}

type MainMenuPanel = 'new' | 'load' | 'manager' | 'database' | 'settings' | 'credits';

const DEFAULT_MANAGER_PROFILE: ManagerProfile = {
  nationality: 'España',
  avatarHue: 158,
  tacticalStyle: 'balanced',
  experience: 'Profesional',
  reputation: 68,
};

const POSITIONS: PlayerPosition[] = [
  'POR', 'LD', 'DFC', 'LI', 'MCD', 'MC', 'MCO', 'ED', 'EI', 'DC',
];

export function MainMenu({
  hasSavedCareer,
  savedCareerSummary,
  savedSlots = [],
  hasBackup = false,
  pregameSettings,
  onStartCareer,
  onContinueCareer,
  onRecoverBackup,
  onDeleteSlot,
  onImportCareerFile,
  onSavePregameSettings,
  onQuickMatch,
}: MainMenuProps) {
  const [panel, setPanel] = useState<MainMenuPanel>('new');
  const [division, setDivision] = useState<1 | 2>(1);
  const [clubId, setClubId] = useState('MAD');
  const [managerName, setManagerName] = useState('Míster');
  const [difficulty, setDifficulty] = useState<Difficulty>('hard');
  const [managerProfile, setManagerProfile] = useState<ManagerProfile>(DEFAULT_MANAGER_PROFILE);
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);
  const [standbyMode, setStandbyMode] = useState(false);

  const basePlayers = useMemo<PersistentPlayer[]>(
    () => buildInitialWorldPlayers(20260815, 2026).players,
    []
  );

  // Pre-game Database Editor state
  const [dbTab, setDbTab] = useState<'clubs' | 'players'>('clubs');
  const [dbClubQuery, setDbClubQuery] = useState('');
  const [dbPlayerQuery, setDbPlayerQuery] = useState('');
  const [dbSelectedClubId, setDbSelectedClubId] = useState('MAD');
  const [dbSelectedPlayerId, setDbSelectedPlayerId] = useState<string>(
    () => basePlayers[0]?.id ?? ''
  );
  const [dbOverrides, setDbOverrides] = useState<DatabaseOverrides>({ clubs: {}, players: {} });

  // Pre-game settings state
  const [uiScale, setUiScale] = useState<NonNullable<CareerSettings['uiScale']>>(
    pregameSettings?.uiScale ?? 'normal'
  );
  const [soundEnabled, setSoundEnabled] = useState<boolean>(
    pregameSettings?.soundEnabled ?? true
  );
  const [musicEnabled, setMusicEnabled] = useState<boolean>(
    pregameSettings?.musicEnabled ?? false
  );
  const [volume, setVolume] = useState<number>(pregameSettings?.volume ?? 75);
  const [simSpeed, setSimSpeed] = useState<CareerSettings['simSpeed']>(
    pregameSettings?.simSpeed ?? 'normal'
  );
  const [pitchQuality, setPitchQuality] = useState<NonNullable<CareerSettings['pitchQuality']>>(
    pregameSettings?.pitchQuality ?? 'high'
  );
  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(
    pregameSettings?.animationsEnabled ?? true
  );
  const [settingsSavedBanner, setSettingsSavedBanner] = useState(false);

  const selected = getClub(clubId);
  const selectedOverride = dbOverrides.clubs[clubId];
  const clubs = CLUBS.filter((c) => (dbOverrides.clubs[c.id]?.division ?? c.division) === division);

  const latestSlot = useMemo(() => {
    if (savedSlots.length === 0) return null;
    return [...savedSlots].sort((a, b) => b.savedAt - a.savedAt)[0];
  }, [savedSlots]);

  const filteredDbClubs = useMemo(() => {
    const q = dbClubQuery.trim().toLowerCase();
    return CLUBS.filter((c) => !q || `${c.name} ${c.id}`.toLowerCase().includes(q)).slice(0, 30);
  }, [dbClubQuery]);

  const filteredDbPlayers = useMemo(() => {
    const q = dbPlayerQuery.trim().toLowerCase();
    return basePlayers
      .filter(
        (p) =>
          !q || `${p.firstName} ${p.lastName} ${p.displayName} ${p.clubId}`.toLowerCase().includes(q)
      )
      .slice(0, 30);
  }, [dbPlayerQuery, basePlayers]);

  const activeDbClub = getClub(dbSelectedClubId);
  const activeDbClubOv = dbOverrides.clubs[dbSelectedClubId] ?? {};
  const activeDbPlayer = basePlayers.find((p) => p.id === dbSelectedPlayerId) ?? basePlayers[0];
  const activeDbPlayerOv = activeDbPlayer ? dbOverrides.players[activeDbPlayer.id] ?? {} : {};

  if (standbyMode) {
    return (
      <main className="relative flex h-dvh w-screen flex-col items-center justify-center overflow-hidden bg-[#050911] p-6 text-slate-100">
        <img
          src="/src/assets/images/stadium_hero_bg_1797297261284.jpg"
          alt="Estadio nocturno"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="relative z-10 max-w-md rounded-md border border-slate-700 bg-[#0D1524]/95 p-6 text-center shadow-2xl">
          <div className="font-display text-3xl font-extrabold tracking-wide text-white">
            ONCE <span className="text-[#10B981]">CONTRA</span> ONCE
          </div>
          <p className="mt-2 text-xs text-slate-400">
            Sesión en espera. Tu progreso guardado permanece seguro en este navegador.
          </p>
          <button
            type="button"
            onClick={() => setStandbyMode(false)}
            className="mt-5 w-full cursor-pointer rounded bg-[#10B981] py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
          >
            VOLVER AL MENÚ PRINCIPAL
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="relative h-dvh w-screen overflow-y-auto overflow-x-hidden bg-[#070C16] text-slate-100">
      {/* Stadium hero backdrop */}
      <img
        src="/src/assets/images/stadium_hero_bg_1797297261284.jpg"
        alt="Estadio nocturno de fútbol"
        className="pointer-events-none fixed inset-0 h-full w-full object-cover opacity-28"
      />
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(125deg, rgba(7,12,22,0.95) 0%, rgba(7,12,22,0.82) 55%, rgba(7,12,22,0.94) 100%)',
        }}
      />

      <div className="relative z-10 mx-auto flex min-h-full max-w-[1380px] flex-col gap-5 p-4 sm:p-6">
        {/* Top Brand & Latest Save Banner */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-4">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-emerald-500/40 bg-[#0D1A2B] font-display text-2xl font-extrabold text-[#10B981] shadow-lg">
              11
            </div>
            <div>
              <div className="text-[10px] font-extrabold tracking-[0.22em] text-[#10B981]">
                EDICIÓN FOOTBALL MANAGER · MOTOR 2D 120 HZ
              </div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                ONCE <span className="text-[#10B981]">CONTRA</span> ONCE
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {(hasSavedCareer || latestSlot) && (
              <div className="flex items-center gap-3 rounded border border-emerald-500/35 bg-[#0D1524]/95 px-3 py-2">
                <div className="text-left leading-tight">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    Última partida guardada
                  </div>
                  <div className="text-xs font-bold text-white">
                    {latestSlot
                      ? `${latestSlot.clubName} · ${latestSlot.managerName} · ${latestSlot.seasonLabel}`
                      : savedCareerSummary}
                  </div>
                  {latestSlot && (
                    <div className="text-[10px] tabular-nums text-slate-400">
                      {new Date(latestSlot.savedAt).toLocaleString('es-ES', {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })}{' '}
                      · Fecha juego: {latestSlot.currentDate}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onContinueCareer(latestSlot?.slot)}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded bg-[#10B981] px-3.5 py-2 text-xs font-extrabold whitespace-nowrap text-slate-950 hover:bg-[#22C55E]"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Continuar</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onQuickMatch}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-[#131E31] px-3.5 py-2.5 text-xs font-bold whitespace-nowrap text-slate-100 hover:bg-[#1B2B45]"
            >
              <Swords className="h-3.5 w-3.5 text-sky-400" />
              <span>Partido Rápido (2D)</span>
            </button>
          </div>
        </header>

        {/* Main 2-column FM Menu Shell */}
        <div className="grid flex-1 grid-cols-1 gap-5 lg:grid-cols-[270px_1fr]">
          {/* Left Navigation Column (All 8 Main Menu Options) */}
          <nav
            aria-label="Menú principal"
            className="flex flex-col gap-1.5 rounded-md border border-slate-800 bg-[#0D1524]/95 p-3"
          >
            <div className="px-2 pb-1 text-[10px] font-bold tracking-[0.14em] text-slate-500">
              ACCIONES DE CARRERA
            </div>

            <button
              type="button"
              disabled={!hasSavedCareer && !latestSlot}
              onClick={() => onContinueCareer(latestSlot?.slot)}
              className="flex cursor-pointer items-center gap-2.5 rounded border border-emerald-500/35 bg-emerald-500/15 px-3 py-2.5 text-left text-xs font-extrabold text-emerald-300 transition-colors hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4 shrink-0 fill-current" />
              <span>Continuar partida</span>
            </button>

            <button
              type="button"
              onClick={() => setPanel('new')}
              className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'new'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <PlusCircle className="h-4 w-4 shrink-0 text-[#10B981]" />
              <span>Nueva partida</span>
            </button>

            <button
              type="button"
              onClick={() => setPanel('load')}
              className={`flex cursor-pointer items-center justify-between rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'load'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <FolderOpen className="h-4 w-4 shrink-0 text-sky-400" />
                <span>Cargar partida</span>
              </span>
              {savedSlots.length > 0 && (
                <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono-num text-[10px] text-slate-300">
                  {savedSlots.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setPanel('manager')}
              className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'manager'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <UserCog className="h-4 w-4 shrink-0 text-amber-400" />
              <span>Seleccionar entrenador</span>
            </button>

            <button
              type="button"
              onClick={() => setPanel('database')}
              className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'database'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <Database className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>Editor de base de datos</span>
            </button>

            <div className="my-1 border-t border-slate-800" />

            <button
              type="button"
              onClick={() => setPanel('settings')}
              className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'settings'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <SettingsIcon className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Configuración</span>
            </button>

            <button
              type="button"
              onClick={() => setPanel('credits')}
              className={`flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold transition-colors ${
                panel === 'credits'
                  ? 'bg-[#17263E] text-white ring-1 ring-emerald-500/45'
                  : 'text-slate-300 hover:bg-[#131E31] hover:text-white'
              }`}
            >
              <Info className="h-4 w-4 shrink-0 text-slate-400" />
              <span>Créditos</span>
            </button>

            <button
              type="button"
              onClick={() => setExitConfirmOpen(true)}
              className="mt-auto flex cursor-pointer items-center gap-2.5 rounded px-3 py-2.5 text-left text-xs font-bold text-rose-400 transition-colors hover:bg-rose-950/35"
            >
              <Power className="h-4 w-4 shrink-0" />
              <span>Salir</span>
            </button>
          </nav>

          {/* Right Active Workspace Panel */}
          <section className="rounded-md border border-slate-800 bg-[#0D1524]/95 p-4 sm:p-5">
            {panel === 'new' && (
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_0.9fr]">
                <div>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold tracking-widest text-sky-400">
                        01 / ELECCIÓN DE CLUB
                      </div>
                      <h2 className="text-lg font-extrabold text-white">Selecciona tu equipo</h2>
                    </div>

                    <div className="flex gap-1.5">
                      {([1, 2] as const).map((div) => (
                        <button
                          key={div}
                          type="button"
                          onClick={() => setDivision(div)}
                          className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold whitespace-nowrap ${
                            division === div
                              ? 'border border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                              : 'bg-[#131E31] text-slate-400 hover:text-white'
                          }`}
                        >
                          {div === 1 ? 'Primera División' : 'Segunda División'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid max-h-[52vh] grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                    {clubs.map((c) => {
                      const active = c.id === clubId;
                      const ov = dbOverrides.clubs[c.id];
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setClubId(c.id)}
                          className={`flex cursor-pointer items-center gap-2.5 rounded border px-3 py-2 text-left transition-colors ${
                            active
                              ? 'border-[#10B981] bg-[#16293D]'
                              : 'border-slate-800/80 bg-[#131E31] hover:bg-[#1A2942]'
                          }`}
                        >
                          <ClubBadge id={c.id} primary={c.primary} secondary={c.secondary} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-white">
                              {ov?.name ?? c.name}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {c.formation} · {(ov?.division ?? c.division)}ª Div
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col justify-between rounded border border-slate-800 bg-[#111B2E] p-4">
                  <div className="space-y-3.5">
                    <div className="text-[10px] font-bold tracking-widest text-sky-400">
                      02 / FICHA DEL CONTRATO
                    </div>

                    <div className="flex items-center gap-3.5 rounded border border-slate-800 bg-[#0D1524] p-3.5">
                      <ClubBadge
                        id={selected.id}
                        primary={selected.primary}
                        secondary={selected.secondary}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-base font-extrabold text-white">
                          {selectedOverride?.name ?? selected.name}
                        </div>
                        <div className="text-xs text-slate-400">
                          {(selectedOverride?.division ?? selected.division) === 1
                            ? 'Primera División'
                            : 'Segunda División'}{' '}
                          · {selected.formation}
                        </div>
                      </div>
                    </div>

                    <label className="block text-xs font-bold text-slate-300">
                      Nombre del entrenador
                      <input
                        type="text"
                        value={managerName}
                        onChange={(e) => setManagerName(e.target.value)}
                        maxLength={32}
                        className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white outline-none focus:border-[#10B981]"
                      />
                    </label>

                    <label className="block text-xs font-bold text-slate-300">
                      Dificultad de la IA rival
                      <select
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                        className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white outline-none focus:border-[#10B981]"
                      >
                        <option value="easy">Fácil</option>
                        <option value="normal">Normal</option>
                        <option value="hard">Difícil</option>
                        <option value="expert">Experto</option>
                      </select>
                    </label>

                    <div className="flex items-center justify-between rounded border border-slate-800 bg-[#0D1524] px-3 py-2 text-xs">
                      <div>
                        <span className="text-slate-400">Perfil:</span>{' '}
                        <strong className="text-white">{managerProfile.experience}</strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPanel('manager')}
                        className="cursor-pointer text-[11px] font-bold text-sky-400 hover:underline"
                      >
                        Editar perfil →
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onStartCareer(
                        selected.id,
                        managerName.trim() || 'Míster',
                        difficulty,
                        managerProfile,
                        dbOverrides
                      )
                    }
                    className="mt-5 w-full cursor-pointer rounded bg-[#10B981] py-3 text-xs font-extrabold tracking-wide text-slate-950 hover:bg-[#22C55E]"
                  >
                    FIRMAR CONTRATO E INICIAR CARRERA →
                  </button>
                </div>
              </div>
            )}

            {panel === 'load' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-white">Cargar partida</h2>
                    <p className="text-xs text-slate-400">
                      Gestiona ranuras guardadas, recupera copias de seguridad o importa archivos JSON.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {hasBackup && onRecoverBackup && (
                      <button
                        type="button"
                        onClick={onRecoverBackup}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>Recuperar copia de seguridad</span>
                      </button>
                    )}
                    {onImportCareerFile && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-slate-700 bg-[#131E31] px-3 py-1.5 text-xs font-bold text-slate-200 hover:bg-[#1B2B45]">
                        <Upload className="h-3.5 w-3.5 text-sky-400" />
                        <span>Importar .json</span>
                        <input
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) onImportCareerFile(f);
                          }}
                        />
                      </label>
                    )}
                  </div>
                </div>

                {savedSlots.length === 0 ? (
                  <div className="rounded border border-slate-800 bg-[#111B2E] p-8 text-center text-xs text-slate-400">
                    Todavía no tienes partidas guardadas en este navegador. Inicia una nueva carrera o importa una partida.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {savedSlots.map((slot) => (
                      <div
                        key={slot.slot}
                        className="flex flex-wrap items-center justify-between gap-3 rounded border border-slate-800 bg-[#131E31] p-3"
                      >
                        <div>
                          <div className="text-sm font-extrabold text-white">
                            {slot.clubName} <span className="text-slate-400">· {slot.managerName}</span>
                          </div>
                          <div className="mt-0.5 text-[11px] tabular-nums text-slate-400">
                            Ranura: <span className="text-sky-400">{slot.slot}</span> · {slot.seasonLabel} ·
                            Fecha: {slot.currentDate} · Guardado:{' '}
                            {new Date(slot.savedAt).toLocaleString('es-ES')}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onContinueCareer(slot.slot)}
                            className="cursor-pointer rounded bg-[#10B981] px-3 py-1.5 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
                          >
                            Cargar
                          </button>
                          {onDeleteSlot && (
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slot.slot)}
                              aria-label={`Eliminar ${slot.slot}`}
                              className="cursor-pointer rounded border border-rose-500/35 bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {panel === 'manager' && (
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h2 className="text-base font-extrabold text-white">Perfil del entrenador</h2>
                  <p className="text-xs text-slate-400">
                    Define tu identidad técnica antes de asumir el banquillo.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex items-center gap-4 rounded border border-slate-800 bg-[#131E31] p-4 sm:col-span-2">
                    <div
                      className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-white/40 font-display text-2xl font-extrabold text-white shadow-lg"
                      style={{ background: `hsl(${managerProfile.avatarHue}, 62%, 38%)` }}
                    >
                      {(managerName.trim() || 'M').slice(0, 2).toUpperCase()}
                    </div>
                    <div className="space-y-1">
                      <div className="text-sm font-extrabold text-white">
                        {managerName.trim() || 'Míster'}
                      </div>
                      <div className="text-xs text-slate-400">
                        {managerProfile.nationality} · {managerProfile.experience} · Reputación{' '}
                        {managerProfile.reputation}/100
                      </div>
                    </div>
                  </div>

                  <label className="text-xs font-bold text-slate-300">
                    Nombre completo / Apodo
                    <input
                      type="text"
                      value={managerName}
                      onChange={(e) => setManagerName(e.target.value)}
                      maxLength={32}
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white outline-none focus:border-[#10B981]"
                    />
                  </label>

                  <label className="text-xs font-bold text-slate-300">
                    Nacionalidad
                    <input
                      type="text"
                      value={managerProfile.nationality}
                      onChange={(e) =>
                        setManagerProfile((m) => ({ ...m, nationality: e.target.value }))
                      }
                      maxLength={24}
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white outline-none focus:border-[#10B981]"
                    />
                  </label>

                  <label className="text-xs font-bold text-slate-300">
                    Estilo táctico predilecto
                    <select
                      value={managerProfile.tacticalStyle}
                      onChange={(e) =>
                        setManagerProfile((m) => ({
                          ...m,
                          tacticalStyle: e.target.value as ManagerProfile['tacticalStyle'],
                        }))
                      }
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white"
                    >
                      <option value="balanced">Equilibrado</option>
                      <option value="possession">Juego de posesión</option>
                      <option value="counter">Contraataque vertical</option>
                      <option value="pressing">Presión alta</option>
                      <option value="direct">Fútbol directo</option>
                    </select>
                  </label>

                  <label className="text-xs font-bold text-slate-300">
                    Trayectoria previa
                    <select
                      value={managerProfile.experience}
                      onChange={(e) => {
                        const exp = e.target.value as ManagerProfile['experience'];
                        const rep =
                          exp === 'Amateur'
                            ? 42
                            : exp === 'Semi-profesional'
                              ? 56
                              : exp === 'Profesional'
                                ? 70
                                : 86;
                        setManagerProfile((m) => ({ ...m, experience: exp, reputation: rep }));
                      }}
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-3 py-2 text-xs text-white"
                    >
                      <option value="Amateur">Amateur (Rep. 42)</option>
                      <option value="Semi-profesional">Semi-profesional (Rep. 56)</option>
                      <option value="Profesional">Profesional (Rep. 70)</option>
                      <option value="Élite internacional">Élite internacional (Rep. 86)</option>
                    </select>
                  </label>

                  <label className="text-xs font-bold text-slate-300 sm:col-span-2">
                    Color del avatar ({managerProfile.avatarHue}°)
                    <input
                      type="range"
                      min={0}
                      max={355}
                      value={managerProfile.avatarHue}
                      onChange={(e) =>
                        setManagerProfile((m) => ({ ...m, avatarHue: Number(e.target.value) }))
                      }
                      className="mt-2 w-full accent-[#10B981]"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => setPanel('new')}
                    className="cursor-pointer rounded bg-[#10B981] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
                  >
                    Guardar y elegir club →
                  </button>
                </div>
              </div>
            )}

            {panel === 'database' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <h2 className="text-base font-extrabold text-white">Editor de base de datos</h2>
                    <p className="text-xs text-slate-400">
                      Modifica clubes o atributos de futbolistas antes de iniciar una nueva carrera.
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDbTab('clubs')}
                      className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold ${
                        dbTab === 'clubs'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/45'
                          : 'bg-[#131E31] text-slate-400'
                      }`}
                    >
                      Clubes ({CLUBS.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDbTab('players')}
                      className={`cursor-pointer rounded px-3 py-1.5 text-xs font-bold ${
                        dbTab === 'players'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/45'
                          : 'bg-[#131E31] text-slate-400'
                      }`}
                    >
                      Futbolistas ({basePlayers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDbOverrides({ clubs: {}, players: {} })}
                      className="cursor-pointer rounded border border-slate-700 bg-[#131E31] px-2.5 py-1.5 text-xs font-bold text-slate-300 hover:text-white"
                    >
                      Restablecer
                    </button>
                  </div>
                </div>

                {dbTab === 'clubs' ? (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr]">
                    <div className="space-y-2">
                      <input
                        type="search"
                        value={dbClubQuery}
                        onChange={(e) => setDbClubQuery(e.target.value)}
                        placeholder="Filtrar club..."
                        className="w-full rounded border border-slate-700 bg-[#09101D] px-3 py-1.5 text-xs text-white outline-none focus:border-[#10B981]"
                      />
                      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                        {filteredDbClubs.map((c) => {
                          const ov = dbOverrides.clubs[c.id];
                          return (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setDbSelectedClubId(c.id)}
                              className={`flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                                dbSelectedClubId === c.id
                                  ? 'bg-[#182B44] font-bold text-emerald-300'
                                  : 'bg-[#131E31] text-slate-200 hover:bg-[#192841]'
                              }`}
                            >
                              <span className="truncate">{ov?.name ?? c.name}</span>
                              <span className="font-mono-num text-[10px] text-slate-400">
                                {ov?.division ?? c.division}ª Div
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-3 rounded border border-slate-800 bg-[#131E31] p-3.5 text-xs">
                      <div className="font-extrabold text-white">
                        Editando: {activeDbClubOv.name ?? activeDbClub.name} ({activeDbClub.id})
                      </div>
                      <label className="block font-bold text-slate-300">
                        Nombre oficial
                        <input
                          type="text"
                          value={activeDbClubOv.name ?? activeDbClub.name}
                          onChange={(e) =>
                            setDbOverrides((prev) => ({
                              ...prev,
                              clubs: {
                                ...prev.clubs,
                                [activeDbClub.id]: { ...prev.clubs[activeDbClub.id], name: e.target.value },
                              },
                            }))
                          }
                          className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                        />
                      </label>
                      <label className="block font-bold text-slate-300">
                        Presupuesto fichajes personalizado (€)
                        <input
                          type="number"
                          min={0}
                          step={500000}
                          value={activeDbClubOv.transferBudget ?? ''}
                          placeholder="Por defecto del club"
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : undefined;
                            setDbOverrides((prev) => ({
                              ...prev,
                              clubs: {
                                ...prev.clubs,
                                [activeDbClub.id]: { ...prev.clubs[activeDbClub.id], transferBudget: val },
                              },
                            }));
                          }}
                          className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                        />
                      </label>
                      <label className="block font-bold text-slate-300">
                        Reputación (40–99)
                        <input
                          type="number"
                          min={40}
                          max={99}
                          value={activeDbClubOv.reputation ?? ''}
                          placeholder="Automática"
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : undefined;
                            setDbOverrides((prev) => ({
                              ...prev,
                              clubs: {
                                ...prev.clubs,
                                [activeDbClub.id]: { ...prev.clubs[activeDbClub.id], reputation: val },
                              },
                            }));
                          }}
                          className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                        />
                      </label>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr]">
                    <div className="space-y-2">
                      <input
                        type="search"
                        value={dbPlayerQuery}
                        onChange={(e) => setDbPlayerQuery(e.target.value)}
                        placeholder="Buscar jugador por nombre o club..."
                        className="w-full rounded border border-slate-700 bg-[#09101D] px-3 py-1.5 text-xs text-white outline-none focus:border-[#10B981]"
                      />
                      <div className="max-h-64 space-y-1 overflow-y-auto pr-1">
                        {filteredDbPlayers.map((p) => {
                          const ov = dbOverrides.players[p.id];
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setDbSelectedPlayerId(p.id)}
                              className={`flex w-full cursor-pointer items-center justify-between rounded px-2.5 py-1.5 text-left text-xs ${
                                activeDbPlayer?.id === p.id
                                  ? 'bg-[#182B44] font-bold text-emerald-300'
                                  : 'bg-[#131E31] text-slate-200 hover:bg-[#192841]'
                              }`}
                            >
                              <span className="truncate">
                                {p.firstName} {p.lastName} ({p.clubId})
                              </span>
                              <span className="font-mono-num text-[10px] text-slate-400">
                                {ov?.primaryPosition ?? p.primaryPosition} · {ov?.overall ?? p.overall}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {activeDbPlayer && (
                      <div className="space-y-2.5 rounded border border-slate-800 bg-[#131E31] p-3.5 text-xs">
                        <div className="font-extrabold text-white">
                          {activeDbPlayer.firstName} {activeDbPlayer.lastName} ({activeDbPlayer.clubId})
                        </div>
                        <label className="block font-bold text-slate-300">
                          Posición natural
                          <select
                            value={activeDbPlayerOv.primaryPosition ?? activeDbPlayer.primaryPosition}
                            onChange={(e) =>
                              setDbOverrides((prev) => ({
                                ...prev,
                                players: {
                                  ...prev.players,
                                  [activeDbPlayer.id]: {
                                    ...prev.players[activeDbPlayer.id],
                                    primaryPosition: e.target.value as PlayerPosition,
                                  },
                                },
                              }))
                            }
                            className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                          >
                            {POSITIONS.map((pos) => (
                              <option key={pos} value={pos}>
                                {pos}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block font-bold text-slate-300">
                            Calidad actual ({activeDbPlayerOv.overall ?? activeDbPlayer.overall})
                            <input
                              type="number"
                              min={40}
                              max={99}
                              value={activeDbPlayerOv.overall ?? activeDbPlayer.overall}
                              onChange={(e) =>
                                setDbOverrides((prev) => ({
                                  ...prev,
                                  players: {
                                    ...prev.players,
                                    [activeDbPlayer.id]: {
                                      ...prev.players[activeDbPlayer.id],
                                      overall: Number(e.target.value),
                                    },
                                  },
                                }))
                              }
                              className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                            />
                          </label>
                          <label className="block font-bold text-slate-300">
                            Potencial ({activeDbPlayerOv.potential ?? activeDbPlayer.potential})
                            <input
                              type="number"
                              min={45}
                              max={99}
                              value={activeDbPlayerOv.potential ?? activeDbPlayer.potential}
                              onChange={(e) =>
                                setDbOverrides((prev) => ({
                                  ...prev,
                                  players: {
                                    ...prev.players,
                                    [activeDbPlayer.id]: {
                                      ...prev.players[activeDbPlayer.id],
                                      potential: Number(e.target.value),
                                    },
                                  },
                                }))
                              }
                              className="mt-1 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {panel === 'settings' && (
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h2 className="text-base font-extrabold text-white">Configuración previa</h2>
                  <p className="text-xs text-slate-400">
                    Ajusta la escala visual, sonido y rendimiento del simulador 2D.
                  </p>
                </div>

                {settingsSavedBanner && (
                  <div className="rounded border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-300">
                    Preferencias aplicadas correctamente.
                  </div>
                )}

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <label className="rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-300">
                    Escala de interfaz
                    <select
                      value={uiScale}
                      onChange={(e) =>
                        setUiScale(e.target.value as NonNullable<CareerSettings['uiScale']>)
                      }
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                    >
                      <option value="compact">Compacta (93%)</option>
                      <option value="normal">Estándar (100%)</option>
                      <option value="large">Amplia (107%)</option>
                    </select>
                  </label>

                  <label className="rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-300">
                    Calidad gráfica del campo 2D
                    <select
                      value={pitchQuality}
                      onChange={(e) =>
                        setPitchQuality(
                          e.target.value as NonNullable<CareerSettings['pitchQuality']>
                        )
                      }
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                    >
                      <option value="low">Ligera</option>
                      <option value="medium">Media</option>
                      <option value="high">Alta</option>
                    </select>
                  </label>

                  <label className="rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-300">
                    Velocidad simulación rápida
                    <select
                      value={simSpeed}
                      onChange={(e) => setSimSpeed(e.target.value as CareerSettings['simSpeed'])}
                      className="mt-1.5 w-full rounded border border-slate-700 bg-[#09101D] px-2.5 py-1.5 text-white"
                    >
                      <option value="normal">Estándar</option>
                      <option value="fast">Rápida</option>
                    </select>
                  </label>

                  <label className="rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-300">
                    Volumen general ({volume}%)
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={volume}
                      onChange={(e) => setVolume(Number(e.target.value))}
                      className="mt-2.5 w-full accent-[#10B981]"
                    />
                  </label>

                  <label className="flex items-center justify-between rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-200">
                    <span>Efectos de sonido del partido</span>
                    <input
                      type="checkbox"
                      checked={soundEnabled}
                      onChange={(e) => setSoundEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#10B981]"
                    />
                  </label>

                  <label className="flex items-center justify-between rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-200">
                    <span>Ambiente musical en vivo</span>
                    <input
                      type="checkbox"
                      checked={musicEnabled}
                      onChange={(e) => setMusicEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#10B981]"
                    />
                  </label>

                  <label className="flex items-center justify-between rounded border border-slate-800 bg-[#131E31] p-3 font-bold text-slate-200 sm:col-span-2">
                    <span>Animaciones de navegación e interfaz</span>
                    <input
                      type="checkbox"
                      checked={animationsEnabled}
                      onChange={(e) => setAnimationsEnabled(e.target.checked)}
                      className="h-4 w-4 accent-[#10B981]"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <a
                    href="/proyecto-completo.txt"
                    download="proyecto-completo.txt"
                    className="inline-flex cursor-pointer items-center rounded border border-slate-700 bg-[#131E31] px-4 py-2 text-xs font-bold text-sky-300 no-underline hover:bg-[#1B2B45]"
                  >
                    Descargar código completo (.txt)
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      onSavePregameSettings?.({
                        uiScale,
                        soundEnabled,
                        musicEnabled,
                        volume,
                        simSpeed,
                        pitchQuality,
                        animationsEnabled,
                      });
                      setSettingsSavedBanner(true);
                      setTimeout(() => setSettingsSavedBanner(false), 2200);
                    }}
                    className="cursor-pointer rounded bg-[#10B981] px-4 py-2 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
                  >
                    Guardar preferencias
                  </button>
                </div>
              </div>
            )}

            {panel === 'credits' && (
              <div className="space-y-4">
                <div className="border-b border-slate-800 pb-3">
                  <h2 className="text-base font-extrabold text-white">Créditos</h2>
                  <p className="text-xs text-slate-400">
                    Arquitectura técnica de simulación deportiva y gestión futbolística.
                  </p>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                  <div className="rounded border border-slate-800 bg-[#131E31] p-3.5">
                    <div className="flex items-center gap-2 font-extrabold text-emerald-400">
                      <Award className="h-4 w-4" />
                      <span>MOTOR DE PARTIDO 2D</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-300">
                      Física de balón y chapas a 120 Hz, porterías con red dinámica, clima variable,
                      repetición instantánea, sonido procedural y control manual completo.
                    </p>
                  </div>
                  <div className="rounded border border-slate-800 bg-[#131E31] p-3.5">
                    <div className="flex items-center gap-2 font-extrabold text-sky-400">
                      <Database className="h-4 w-4" />
                      <span>MOTOR DE CARRERA Y MUNDO</span>
                    </div>
                    <p className="mt-1.5 leading-relaxed text-slate-300">
                      42 clubes, Primera y Segunda División, Copa del Rey, Copa Continental, mercado
                      de fichajes y cesiones, cantera, ojeo, finanzas y persistencia multi-ranura.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {exitConfirmOpen && (
        <Modal title="Salir del gestor" onClose={() => setExitConfirmOpen(false)} maxWidthClass="max-w-md">
          <div className="space-y-4 text-xs">
            <p className="text-slate-300">
              ¿Deseas pasar al modo de espera? Todas tus partidas guardadas seguirán disponibles en este navegador.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setExitConfirmOpen(false)}
                className="cursor-pointer rounded border border-slate-700 bg-[#131E31] px-3 py-1.5 font-bold text-slate-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setExitConfirmOpen(false);
                  setStandbyMode(true);
                }}
                className="cursor-pointer rounded bg-rose-500 px-3 py-1.5 font-extrabold text-white hover:bg-rose-400"
              >
                Confirmar salida
              </button>
            </div>
          </div>
        </Modal>
      )}
    </main>
  );
}
