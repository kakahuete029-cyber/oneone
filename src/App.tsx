import { Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { matchAudio } from './audio/matchAudio';
import { formatDateShortEs, parseIsoDate } from './career/CalendarEngine';
import { calculateAge } from './career/PlayerAging';
import {
  CAREER_SAVE_SLOT,
  CareerEngine,
  getTodaysUserMatch,
  type CareerSaveSummary,
} from './career/CareerEngine';
import type {
  CareerMatch,
  CareerSettings,
  CareerState,
  ManagerProfile,
} from './career/CareerState';
import {
  buildMatchBridgeConfig,
  extractLiveMatchReport,
  hydrateMatchStateFromCareer,
  performLiveSubstitution,
  type ActiveCareerMatchConfig,
  type CareerMatchPlaybackReport,
} from './career/MatchBridge';
import { LiveMatchCenterHUD } from './components/LiveMatchCenterHUD';
import { MatchInsightsModal, type InsightsTab } from './components/MatchInsightsModal';
import { PreMatchBroadcastIntro } from './components/PreMatchBroadcastIntro';
import { ReplayViewer } from './components/ReplayViewer';
import { StartMenu, type StartOptions } from './components/StartMenu';
import { getClub } from './data/clubs';
import { estimateMarketValue, positionGroupOf, type PersistentPlayer } from './data/players';
import { AdaptiveMatchDirector } from './engine/ai/AdaptiveMatchDirector';
import { selectBestLineup } from './engine/ai/SquadSelection';
import { evaluateMatchSubstitution } from './engine/ai/SubstitutionAI';
import { PHILOSOPHIES, type Difficulty, type TacticalDecision } from './engine/ai/TacticalCoach';
import { ProfessionalEngine } from './engine/ProfessionalEngine';
import type { ReplayClip } from './engine/replay/ReplayRecorder';
import { ManagementLayout } from './management/layout/ManagementLayout';
import type { CareerScreenId } from './management/layout/Sidebar';
import { Academy } from './management/screens/Academy';
import { Calendar } from './management/screens/Calendar';
import { Club } from './management/screens/Club';
import { Competitions } from './management/screens/Competitions';
import { Dashboard } from './management/screens/Dashboard';
import { Finances } from './management/screens/Finances';
import { History } from './management/screens/History';
import { Inbox } from './management/screens/Inbox';
import { MainMenu, type DatabaseOverrides } from './management/screens/MainMenu';
import { MatchCenter } from './management/screens/MatchCenter';
import { News } from './management/screens/News';
import { PlayerProfile } from './management/screens/PlayerProfile';
import { Scouting } from './management/screens/Scouting';
import { Settings } from './management/screens/Settings';
import { Squad } from './management/screens/Squad';
import { Staff } from './management/screens/Staff';
import { Statistics } from './management/screens/Statistics';
import { Tactics } from './management/screens/Tactics';
import { Training } from './management/screens/Training';
import { Transfers } from './management/screens/Transfers';
import { ClubBadge } from './management/ui/ClubBadge';
import { Modal } from './management/ui/Modal';
import {
  advancedPass,
  advancedShot,
  announce,
  dribblePlayer,
  passBall,
  shootBall,
} from './sim/actions';
import {
  climateBadgeForWeather,
  computeLivePlayerRating,
  createAtmosphere,
  pickRandomWeather,
  weatherOf,
  type WeatherType,
} from './sim/atmosphere';
import { clamp, dist, H, project, STEP, unproject, W } from './sim/math';
import {
  applyUserTacticPreset,
  createMatchState,
  getHudSnapshot,
  restartMatch,
  setFormation,
  simulateStep,
} from './sim/physics';
import { computeSpaceControl } from './sim/pitchOverlays';
import { renderPitch, renderReplayFrame } from './sim/renderer';
import {
  buildPreMatchBroadcastData,
  readQuickMatchHistory,
  recordQuickMatchResult,
} from './sim/preMatchBroadcast';
import { createStadiumCanvas } from './sim/stadium';
import type { HudSnapshot, MatchState, PitchOverlayMode, TacticIndex } from './sim/types';

type AppMode = 'mainMenu' | 'quickSetup' | 'career' | 'match';

const TACTIC_LABELS: readonly string[] = ['Defensivo', 'Equilibrado', 'Ofensivo'];
const SPEED_OPTIONS = [
  { id: 'slow', label: '0.5×', value: 0.5 },
  { id: 'normal', label: '1×', value: 1 },
  { id: 'fast', label: '2×', value: 2 },
  { id: 'veryfast', label: '4×', value: 4 },
] as const;

const MEMORY_STORAGE_KEY = 'oco:opponent-memory:v1';
const PREGAME_SETTINGS_KEY = 'oco:pregame-settings:v1';

function readPregameSettings(): Partial<CareerSettings> {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(PREGAME_SETTINGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<CareerSettings>;
  } catch {
    return {};
  }
}

function writePregameSettings(settings: Partial<CareerSettings>): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PREGAME_SETTINGS_KEY, JSON.stringify(settings));
    }
  } catch {
    // Ignore storage quota errors
  }
}

function applyRuntimePreferences(settings?: Partial<CareerSettings>): void {
  if (typeof document !== 'undefined') {
    const scale =
      settings?.uiScale === 'compact'
        ? '0.93'
        : settings?.uiScale === 'large'
          ? '1.07'
          : '1';
    document.documentElement.style.setProperty('--fm-scale', scale);
  }
  matchAudio.setMuted(settings?.soundEnabled === false);
  matchAudio.setVolume((settings?.volume ?? 75) / 100);
  matchAudio.setMusicEnabled(Boolean(settings?.musicEnabled));
}

const BCN_COACH_PROFILE = {
  id: 'bcn-coach',
  name: 'X. Soler',
  philosophy: 'possession' as const,
  preferredFormation: '4-3-3',
  intelligence: 0.88,
  adaptability: 0.84,
  experience: 0.85,
  aggression: 0.65,
  patience: 0.72,
  motivation: 0.82,
};

function createAutostartOptions(): StartOptions | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') !== '1') return null;
  const home = getClub('MAD');
  const away = getClub('BCN');
  const requestedWeather = params.get('weather') as WeatherType | null;
  const validWeathers = new Set<WeatherType>(['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog']);
  const weather =
    requestedWeather && validWeathers.has(requestedWeather)
      ? requestedWeather
      : pickRandomWeather();
  return {
    homeId: home.id,
    awayId: away.id,
    homeName: home.name,
    awayName: away.name,
    difficulty: 'hard',
    weather,
    dynamicWeather: !requestedWeather,
  };
}

export default function App() {
  const careerEngineRef = useRef<CareerEngine | null>(null);
  if (!careerEngineRef.current) {
    careerEngineRef.current = new CareerEngine();
  }
  const careerEngine = careerEngineRef.current;

  const initialAuto = createAutostartOptions();

  const [mode, setMode] = useState<AppMode>(initialAuto ? 'match' : 'mainMenu');
  const [matchOptions, setMatchOptions] = useState<StartOptions | null>(initialAuto);
  const [activeCareerMatch, setActiveCareerMatch] = useState<ActiveCareerMatchConfig | null>(null);
  const [matchInstanceKey, setMatchInstanceKey] = useState(0);

  const [careerState, setCareerState] = useState<CareerState | null>(null);
  const [activeSlot, setActiveSlot] = useState<string>(CAREER_SAVE_SLOT);
  const [careerTick, setCareerTick] = useState(0);
  const [activeScreen, setActiveScreen] = useState<CareerScreenId>('dashboard');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [navHistory, setNavHistory] = useState<
    { screen: CareerScreenId; playerId: string | null }[]
  >([{ screen: 'dashboard', playerId: null }]);
  const [navIndex, setNavIndex] = useState(0);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const [hasSavedCareer, setHasSavedCareer] = useState(false);
  const [savedCareerSummary, setSavedCareerSummary] = useState<string | null>(null);
  const [savedSlots, setSavedSlots] = useState<CareerSaveSummary[]>([]);
  const [hasBackup, setHasBackup] = useState(false);
  const [pregameSettings, setPregameSettings] = useState<Partial<CareerSettings>>(() =>
    readPregameSettings()
  );

  useEffect(() => {
    const unlockAudio = () => matchAudio.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  useEffect(() => {
    applyRuntimePreferences(careerState ? careerState.settings : pregameSettings);
  }, [
    careerState,
    careerState?.settings.uiScale,
    careerState?.settings.soundEnabled,
    careerState?.settings.musicEnabled,
    careerState?.settings.volume,
    pregameSettings,
    careerTick,
  ]);

  useEffect(() => {
    let active = true;
    Promise.all([
      careerEngine.listCareerSlots().catch(() => [] as CareerSaveSummary[]),
      careerEngine.hasBackup(activeSlot).catch(() => false),
    ]).then(([slots, backupAvailable]) => {
      if (!active) return;
      setSavedSlots(slots);
      setHasBackup(backupAvailable);
      const primary = slots.find((s) => s.slot === activeSlot) ?? slots[0];
      if (primary) {
        setHasSavedCareer(true);
        setSavedCareerSummary(
          `${primary.clubName} · ${primary.managerName} · ${primary.seasonLabel}`
        );
      } else {
        setHasSavedCareer(false);
        setSavedCareerSummary(null);
      }
    });
    return () => {
      active = false;
    };
  }, [careerEngine, careerTick, activeSlot]);

  const navigateTo = useCallback(
    (screen: CareerScreenId, playerId?: string | null) => {
      const nextPlayerId = playerId !== undefined ? playerId : selectedPlayerId;
      setStatusBanner(null);
      setActiveScreen(screen);
      if (playerId !== undefined) {
        setSelectedPlayerId(playerId);
      }
      setNavHistory((prev) => {
        const current = prev[navIndex];
        if (current && current.screen === screen && current.playerId === nextPlayerId) {
          return prev;
        }
        const sliced = prev.slice(0, navIndex + 1);
        const next = [...sliced, { screen, playerId: nextPlayerId }].slice(-30);
        setNavIndex(next.length - 1);
        return next;
      });
    },
    [navIndex, selectedPlayerId]
  );

  const goBack = useCallback(() => {
    if (navIndex <= 0) return;
    const nextIdx = navIndex - 1;
    const entry = navHistory[nextIdx];
    if (!entry) return;
    setNavIndex(nextIdx);
    setActiveScreen(entry.screen);
    setSelectedPlayerId(entry.playerId);
    setStatusBanner(null);
  }, [navHistory, navIndex]);

  const goForward = useCallback(() => {
    if (navIndex >= navHistory.length - 1) return;
    const nextIdx = navIndex + 1;
    const entry = navHistory[nextIdx];
    if (!entry) return;
    setNavIndex(nextIdx);
    setActiveScreen(entry.screen);
    setSelectedPlayerId(entry.playerId);
    setStatusBanner(null);
  }, [navHistory, navIndex]);

  const shouldPersistAuto = (
    state: CareerState,
    reason: 'action' | 'advance' | 'match',
    prevDate?: string
  ): boolean => {
    if (!state.settings.autoSave) return false;
    const freq = state.settings.autosaveFrequency ?? 'weekly';
    if (freq === 'manual') return false;
    if (reason === 'match' || reason === 'action') return true;
    if (freq === 'daily') return true;
    if (freq === 'monthly') {
      return Boolean(prevDate && state.currentDate.slice(0, 7) !== prevDate.slice(0, 7));
    }
    // weekly: lunes o cambio de fecha relevante
    const dayOfWeek = parseIsoDate(state.currentDate).getUTCDay();
    return dayOfWeek === 1 || (prevDate ? state.currentDate.slice(0, 7) !== prevDate.slice(0, 7) : false);
  };

  const refreshCareer = (
    message?: string,
    persist: boolean | 'force' = true,
    reason: 'action' | 'advance' | 'match' = 'action',
    prevDate?: string
  ) => {
    setCareerTick((t) => t + 1);
    if (message) setStatusBanner(message);
    if (
      careerState &&
      (persist === 'force' || (persist === true && shouldPersistAuto(careerState, reason, prevDate)))
    ) {
      careerEngine.saveCareer(careerState, activeSlot).catch(() => {
        // Silenciar fallos puntuales de cuota
      });
    }
  };

  const handleStartCareer = async (
    clubId: string,
    managerName: string,
    difficulty: Difficulty,
    managerProfile?: ManagerProfile,
    dbOverrides?: DatabaseOverrides
  ) => {
    const fresh = careerEngine.createNewCareer(
      clubId,
      managerName,
      difficulty,
      undefined,
      managerProfile
    );
    fresh.settings = {
      ...fresh.settings,
      ...pregameSettings,
    };

    if (dbOverrides) {
      for (const club of fresh.clubs) {
        const ov = dbOverrides.clubs[club.id];
        if (!ov) continue;
        if (ov.name && ov.name.trim()) club.name = ov.name.trim();
        if (typeof ov.transferBudget === 'number' && ov.transferBudget >= 0) {
          club.transferBudget = ov.transferBudget;
        }
        if (typeof ov.reputation === 'number') {
          club.reputation = Math.max(40, Math.min(99, ov.reputation));
        }
      }
      for (const player of fresh.players) {
        const ov = dbOverrides.players[player.id];
        if (!ov) continue;
        if (ov.primaryPosition) player.primaryPosition = ov.primaryPosition;
        if (typeof ov.overall === 'number') {
          player.overall = Math.max(45, Math.min(99, ov.overall));
        }
        if (typeof ov.potential === 'number') {
          player.potential = Math.max(player.overall, Math.min(99, ov.potential));
        }
        if (typeof ov.marketValue === 'number' && ov.marketValue >= 0) {
          player.marketValue = ov.marketValue;
        } else if (typeof ov.overall === 'number' || typeof ov.potential === 'number') {
          const age = calculateAge(player.birthDate, fresh.currentDate);
          player.marketValue = estimateMarketValue(player.overall, player.potential, age);
        }
      }
    }

    const slot = CAREER_SAVE_SLOT;
    setActiveSlot(slot);
    setCareerState(fresh);
    setActiveScreen('dashboard');
    setSelectedPlayerId(null);
    setNavHistory([{ screen: 'dashboard', playerId: null }]);
    setNavIndex(0);
    setStatusBanner(
      `Bienvenido a ${fresh.clubs.find((c) => c.id === clubId)?.name ?? clubId}, ${managerName}.`
    );
    setMode('career');
    try {
      await careerEngine.saveCareer(fresh, slot);
      setCareerTick((t) => t + 1);
    } catch {
      // Continuar aunque IndexedDB no persista
    }
  };

  const handleContinueCareer = async (slot = activeSlot || CAREER_SAVE_SLOT) => {
    try {
      const loaded = await careerEngine.loadCareer(slot);
      if (loaded) {
        setActiveSlot(slot);
        setCareerState(loaded);
        setActiveScreen('dashboard');
        setSelectedPlayerId(null);
        setNavHistory([{ screen: 'dashboard', playerId: null }]);
        setNavIndex(0);
        setStatusBanner(null);
        setMode('career');
      }
    } catch {
      setStatusBanner('No se pudo cargar la carrera guardada.');
    }
  };

  const handleRecoverBackupFromMenu = async () => {
    const recovered = await careerEngine.recoverCareer(activeSlot || CAREER_SAVE_SLOT);
    if (!recovered) return;
    setCareerState(recovered);
    setActiveScreen('dashboard');
    setNavHistory([{ screen: 'dashboard', playerId: null }]);
    setNavIndex(0);
    setStatusBanner('Copia de seguridad restaurada.');
    setMode('career');
  };

  const handleDeleteSlot = async (slot: string) => {
    await careerEngine.deleteCareerSlot(slot);
    setCareerTick((t) => t + 1);
  };

  const handleImportCareerFromMenu = async (file: File) => {
    const slot = CAREER_SAVE_SLOT;
    await careerEngine.importCareer(file, slot);
    const loaded = await careerEngine.loadCareer(slot);
    if (!loaded) return;
    setActiveSlot(slot);
    setCareerState(loaded);
    setActiveScreen('dashboard');
    setNavHistory([{ screen: 'dashboard', playerId: null }]);
    setNavIndex(0);
    setStatusBanner('Carrera importada correctamente.');
    setMode('career');
    setCareerTick((t) => t + 1);
  };

  const handleSavePregameSettings = (next: Partial<CareerSettings>) => {
    const merged = { ...pregameSettings, ...next };
    setPregameSettings(merged);
    writePregameSettings(merged);
    applyRuntimePreferences(merged);
  };

  const handleQuickStartMatch = (opts: StartOptions) => {
    setActiveCareerMatch(null);
    setMatchOptions(opts);
    setMatchInstanceKey((k) => k + 1);
    setMode('match');
  };

  const handleContinueDay = () => {
    if (!careerState) return;
    const prevDate = careerState.currentDate;
    const todayMatch = getTodaysUserMatch(careerState);
    if (todayMatch) {
      setStatusBanner(`Día de partido: ${todayMatch.roundLabel}. Prepárate en el Centro de Partidos.`);
      navigateTo('matchCenter');
      return;
    }

    const res = careerEngine.advanceDay(careerState);
    if (res.userMatchToday) {
      setStatusBanner(
        `Día de partido (${formatDateShortEs(res.userMatchToday.date)}): ${res.userMatchToday.roundLabel}.`
      );
      navigateTo('matchCenter');
    } else if (res.seasonRolledOver) {
      setStatusBanner(`¡Nueva temporada ${careerState.seasonLabel} en marcha!`);
      navigateTo('dashboard');
    } else {
      setStatusBanner(`Avanzado 1 día hasta ${formatDateShortEs(careerState.currentDate)}.`);
    }
    refreshCareer(undefined, true, 'advance', prevDate);
  };

  const handlePlayCareerLiveMatch = (match: CareerMatch, weather: WeatherType) => {
    if (!careerState) return;
    const bridge = buildMatchBridgeConfig(careerState, match, weather);
    setActiveCareerMatch(bridge);
    setMatchOptions({
      ...bridge.options,
      difficulty: careerState.difficulty,
    });
    setMatchInstanceKey((k) => k + 1);
    setMode('match');
  };

  const handleSimulateCareerMatch = (match: CareerMatch) => {
    if (!careerState) return;
    const report = careerEngine.simulateUserMatchNow(careerState, match);
    refreshCareer(
      `Final: ${match.homeClubId} ${report.homeGoals} - ${report.awayGoals} ${match.awayClubId}`,
      true,
      'match'
    );
  };

  const handleCareerMatchComplete = (report: CareerMatchPlaybackReport) => {
    if (!careerState) {
      setActiveCareerMatch(null);
      setMatchOptions(null);
      setMode('mainMenu');
      return;
    }
    careerEngine.recordLiveUserMatch(careerState, report);
    setActiveCareerMatch(null);
    setMatchOptions(null);
    navigateTo('matchCenter');
    setMode('career');
    refreshCareer(
      `Resultado guardado: ${report.homeGoals} - ${report.awayGoals}`,
      true,
      'match'
    );
  };

  if (mode === 'match' && matchOptions) {
    return (
      <MatchScreen
        key={`${matchOptions.homeId}-${matchOptions.awayId}-${matchInstanceKey}`}
        options={matchOptions}
        careerConfig={activeCareerMatch}
        careerState={activeCareerMatch ? careerState : null}
        onCareerMatchComplete={handleCareerMatchComplete}
        onExit={() => {
          setMatchOptions(null);
          if (activeCareerMatch && careerState) {
            setActiveCareerMatch(null);
            setMode('career');
          } else {
            setMode(careerState ? 'career' : 'mainMenu');
          }
        }}
      />
    );
  }

  if (mode === 'quickSetup') {
    return (
      <StartMenu
        onStart={handleQuickStartMatch}
        onBack={() => setMode('mainMenu')}
      />
    );
  }

  if (mode === 'career' && careerState) {
    const userClub =
      careerState.clubs.find((c) => c.id === careerState.userClubId) ?? careerState.clubs[0];

    const openPlayerProfile = (playerId: string) => {
      navigateTo('playerProfile', playerId);
    };

    const toggleStarter = (playerId: string) => {
      const player = careerState.players.find((p) => p.id === playerId && p.clubId === userClub.id);
      if (!player) return;

      const isStarter = userClub.lineupPlayerIds.includes(playerId);
      if (isStarter) {
        const isGk = positionGroupOf(player.primaryPosition) === 'GK';
        const replacementId = userClub.benchPlayerIds.find((bid) => {
          const bp = careerState.players.find((p) => p.id === bid);
          return bp && (positionGroupOf(bp.primaryPosition) === 'GK') === isGk;
        }) ?? userClub.benchPlayerIds[0];
        if (!replacementId) return;
        userClub.lineupPlayerIds = userClub.lineupPlayerIds.map((id) =>
          id === playerId ? replacementId : id
        );
        userClub.benchPlayerIds = userClub.benchPlayerIds.map((id) =>
          id === replacementId ? playerId : id
        );
      } else {
        const isGk = positionGroupOf(player.primaryPosition) === 'GK';
        const starters = userClub.lineupPlayerIds
          .map((id) => careerState.players.find((p) => p.id === id))
          .filter(Boolean) as PersistentPlayer[];
        const dropCandidate =
          starters.find((s) => (positionGroupOf(s.primaryPosition) === 'GK') === isGk) ??
          starters[starters.length - 1];
        if (!dropCandidate) return;
        userClub.lineupPlayerIds = userClub.lineupPlayerIds.map((id) =>
          id === dropCandidate.id ? playerId : id
        );
        userClub.benchPlayerIds = [
          dropCandidate.id,
          ...userClub.benchPlayerIds.filter((id) => id !== playerId),
        ].slice(0, 7);
      }
      refreshCareer('Convocatoria actualizada.');
    };

    const selectedPlayer =
      careerState.players.find((p) => p.id === selectedPlayerId) ??
      careerState.players.find((p) => p.clubId === userClub.id) ??
      careerState.players[0];

    const renderScreen = () => {
      switch (activeScreen) {
        case 'dashboard':
          return (
            <Dashboard
              state={careerState}
              userClub={userClub}
              onNavigate={(screen) => navigateTo(screen)}
              onContinue={handleContinueDay}
            />
          );
        case 'squad':
          return (
            <Squad
              state={careerState}
              userClub={userClub}
              onSelectPlayer={openPlayerProfile}
              onAutoPickLineup={(starters, bench) => {
                userClub.lineupPlayerIds = starters;
                userClub.benchPlayerIds = bench;
                refreshCareer('Once titular optimizado automáticamente.');
              }}
              onToggleStarter={toggleStarter}
            />
          );
        case 'playerProfile':
          return (
            <PlayerProfile
              state={careerState}
              player={selectedPlayer}
              onBack={navIndex > 0 ? goBack : () => navigateTo('squad')}
              onStateChanged={(msg) => refreshCareer(msg)}
            />
          );
        case 'tactics':
          return (
            <Tactics
              state={careerState}
              userClub={userClub}
              onSaveTactics={(formation, nextTactics) => {
                userClub.formation = formation;
                userClub.tactics = { ...nextTactics };
                const squad = careerState.players.filter((p) => p.clubId === userClub.id);
                if (userClub.lineupPlayerIds.length !== 11) {
                  const picked = selectBestLineup(userClub, squad, careerState.currentDate);
                  userClub.lineupPlayerIds = picked.starters;
                  userClub.benchPlayerIds = picked.bench;
                }
                refreshCareer(`Pizarra guardada (${formation}).`);
              }}
            />
          );
        case 'training':
          return (
            <Training
              state={careerState}
              userClub={userClub}
              onUpdateTraining={(focus, intensity) => {
                userClub.trainingFocus = focus;
                userClub.trainingIntensity = intensity;
                refreshCareer('Plan semanal de entrenamiento actualizado.');
              }}
              onStateChanged={(msg) => refreshCareer(msg)}
            />
          );
        case 'calendar':
          return <Calendar state={careerState} userClub={userClub} />;
        case 'matchCenter':
          return (
            <MatchCenter
              state={careerState}
              userClub={userClub}
              onPlayLiveMatch={handlePlayCareerLiveMatch}
              onSimulateMatch={handleSimulateCareerMatch}
            />
          );
        case 'competitions':
          return <Competitions state={careerState} />;
        case 'transfers':
          return (
            <Transfers
              state={careerState}
              userClub={userClub}
              onSelectPlayer={openPlayerProfile}
              onStateChanged={(msg) => refreshCareer(msg)}
            />
          );
        case 'scouting':
          return (
            <Scouting
              state={careerState}
              userClub={userClub}
              onSelectPlayer={openPlayerProfile}
              onStateChanged={(msg) => refreshCareer(msg)}
            />
          );
        case 'academy':
          return (
            <Academy
              state={careerState}
              userClub={userClub}
              onStateChanged={(msg) => refreshCareer(msg)}
            />
          );
        case 'staff':
          return (
            <Staff
              state={careerState}
              userClub={userClub}
              onRefresh={() => refreshCareer()}
            />
          );
        case 'finances':
          return <Finances state={careerState} userClub={userClub} />;
        case 'club':
          return (
            <Club
              state={careerState}
              userClub={userClub}
              onRefresh={() => refreshCareer()}
            />
          );
        case 'statistics':
          return (
            <Statistics
              state={careerState}
              onSelectPlayer={openPlayerProfile}
            />
          );
        case 'news':
          return <News state={careerState} />;
        case 'inbox':
          return (
            <Inbox
              state={careerState}
              onNavigate={(screen) => navigateTo(screen as CareerScreenId)}
              onRefresh={() => refreshCareer()}
            />
          );
        case 'history':
          return <History state={careerState} />;
        case 'settings':
          return (
            <Settings
              state={careerState}
              savedSlots={savedSlots}
              onSaveNow={async (slot = activeSlot || CAREER_SAVE_SLOT) => {
                await careerEngine.saveCareer(careerState, slot);
                setActiveSlot(slot);
                setHasSavedCareer(true);
                setCareerTick((t) => t + 1);
              }}
              onLoadSlot={async (slot) => {
                const loaded = await careerEngine.loadCareer(slot);
                if (!loaded) throw new Error('No se pudo cargar la ranura seleccionada.');
                setActiveSlot(slot);
                setCareerState(loaded);
                setNavHistory([{ screen: 'dashboard', playerId: null }]);
                setNavIndex(0);
                setActiveScreen('dashboard');
                refreshCareer(`Partida cargada desde ranura "${slot}".`, false);
              }}
              onDeleteSlot={async (slot) => {
                await careerEngine.deleteCareerSlot(slot);
                setCareerTick((t) => t + 1);
              }}
              onRecoverBackup={async () => {
                const recovered = await careerEngine.recoverCareer(activeSlot || CAREER_SAVE_SLOT);
                if (!recovered) throw new Error('No hay copia de seguridad anterior disponible.');
                setCareerState(recovered);
                refreshCareer('Copia de seguridad restaurada.', false);
              }}
              onExportJson={async () => {
                await careerEngine.saveCareer(careerState, activeSlot || CAREER_SAVE_SLOT);
                const blob = await careerEngine.exportCareer(activeSlot || CAREER_SAVE_SLOT);
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `carrera-${careerState.userClubId}-${careerState.season}.json`;
                a.click();
                URL.revokeObjectURL(url);
              }}
              onImportJson={async (file) => {
                const targetSlot = activeSlot || CAREER_SAVE_SLOT;
                await careerEngine.importCareer(file, targetSlot);
                const loaded = await careerEngine.loadCareer(targetSlot);
                if (!loaded) throw new Error('El archivo no contiene una carrera válida.');
                setCareerState(loaded);
                refreshCareer('Carrera importada correctamente.', false);
              }}
              onReturnToMainMenu={() => setMode('mainMenu')}
              onRefresh={() => refreshCareer()}
            />
          );
      }
    };

    return (
      <ManagementLayout
        state={careerState}
        userClub={userClub}
        activeScreen={activeScreen}
        statusBanner={statusBanner}
        canGoBack={navIndex > 0}
        canGoForward={navIndex < navHistory.length - 1}
        onBack={goBack}
        onForward={goForward}
        onNavigate={(screen) => navigateTo(screen)}
        onSelectPlayer={openPlayerProfile}
        onContinue={handleContinueDay}
      >
        {renderScreen()}
      </ManagementLayout>
    );
  }

  return (
    <MainMenu
      hasSavedCareer={hasSavedCareer}
      savedCareerSummary={savedCareerSummary}
      savedSlots={savedSlots}
      hasBackup={hasBackup}
      pregameSettings={pregameSettings}
      onStartCareer={handleStartCareer}
      onContinueCareer={handleContinueCareer}
      onRecoverBackup={handleRecoverBackupFromMenu}
      onDeleteSlot={handleDeleteSlot}
      onImportCareerFile={handleImportCareerFromMenu}
      onSavePregameSettings={handleSavePregameSettings}
      onQuickMatch={() => setMode('quickSetup')}
    />
  );
}

function MatchScreen({
  options,
  careerConfig,
  careerState,
  onCareerMatchComplete,
  onExit,
}: {
  options: StartOptions;
  careerConfig: ActiveCareerMatchConfig | null;
  careerState: CareerState | null;
  onCareerMatchComplete: (report: CareerMatchPlaybackReport) => void;
  onExit: () => void;
}) {
  const skipBroadcastIntro =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';
  const [showBroadcastIntro, setShowBroadcastIntro] = useState<boolean>(
    () => !skipBroadcastIntro
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stadiumRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<MatchState | null>(null);
  const engineRef = useRef<ProfessionalEngine | null>(null);
  const directorRef = useRef<AdaptiveMatchDirector | null>(null);
  const noticeTimerRef = useRef<number | null>(null);
  const wakeLoopRef = useRef<(() => void) | null>(null);
  const resumeAfterModalRef = useRef(false);

  const subbedOffArchiveRef = useRef(careerConfig?.subbedOffPlayers ?? []);
  const subbedInIdsRef = useRef(careerConfig?.subbedInIds ?? []);
  const aiBenchRemainingRef = useRef<PersistentPlayer[]>(
    careerConfig ? [...careerConfig.awayBench] : []
  );
  const aiSubsUsedRef = useRef(0);
  const lastAiSubMinuteRef = useRef(0);

  const [userBenchRemaining, setUserBenchRemaining] = useState<PersistentPlayer[]>(
    () => (careerConfig ? [...careerConfig.homeBench] : [])
  );
  const [userSubsUsed, setUserSubsUsed] = useState(0);
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [selectedPitchOutId, setSelectedPitchOutId] = useState<number | null>(null);

  const homeClub = getClub(options.homeId);
  const awayClub = getClub(options.awayId);

  const opponentProfile = {
    ...BCN_COACH_PROFILE,
    id: `${awayClub.id}-coach`,
    name: `Entrenador ${awayClub.name}`,
    philosophy: awayClub.style,
    preferredFormation: awayClub.formation,
  };

  if (!directorRef.current) {
    directorRef.current = new AdaptiveMatchDirector();
  }

  if (!engineRef.current) {
    const engine = new ProfessionalEngine(
      opponentProfile,
      options.homeId,
      options.awayId,
      (team, formation) => {
        if (!stateRef.current) return false;
        return setFormation(stateRef.current, team === 0 ? 0 : 1, formation);
      },
      options.difficulty
    );
    engine.useExternalDirector(true);
    try {
      const savedMemory =
        typeof localStorage !== 'undefined' ? localStorage.getItem(MEMORY_STORAGE_KEY) : null;
      if (savedMemory) {
        engine.memory.restore(JSON.parse(savedMemory));
      }
    } catch {
      // Ignore corrupt local memory snapshot
    }
    engineRef.current = engine;
  }

  const configureMatch = (state: MatchState) => {
    if (careerConfig) {
      hydrateMatchStateFromCareer(state, careerConfig);
      announce(state, `${careerConfig.homeClub.name} — ${careerConfig.awayClub.name}`, 2400);
      return;
    }

    state.options = {
      homeId: options.homeId,
      awayId: options.awayId,
      homeName: options.homeName,
      awayName: options.awayName,
      weather: options.weather,
      dynamicWeather: options.dynamicWeather,
    };
    state.atmosphere = createAtmosphere(options.weather, options.dynamicWeather);
    Object.assign(state.configurations[0], PHILOSOPHIES[homeClub.style]);
    Object.assign(state.configurations[1], PHILOSOPHIES[awayClub.style]);
    setFormation(state, 0, homeClub.formation);
    setFormation(state, 1, awayClub.formation);
    for (const p of state.players) {
      const club = p.team === 0 ? homeClub : awayClub;
      p.playerId = `${club.id}-${p.n}`;
    }
    announce(state, `${homeClub.name} — ${awayClub.name}`, 2200);
  };

  if (!stateRef.current) {
    const engine = engineRef.current;
    const director = directorRef.current;
    stateRef.current = createMatchState({
      onSimulationStep: (step) => {
        engine.handleSimulationStep(step);
        if (stateRef.current) {
          director.update(stateRef.current, engine);
        }
      },
      onTacticalStep: (step) => engine.handleTacticalStep(step),
      onMatchEvent: (event) => engine.handleMatchEvent(event),
      onSoundEvent: (event) => matchAudio.play(event, stateRef.current?.speed ?? 1),
      onMatchFinished: () => {
        engine.handleFinished();
        if (!careerConfig && stateRef.current) {
          recordQuickMatchResult({
            homeClubId: options.homeId,
            awayClubId: options.awayId,
            homeGoals: stateRef.current.score[0],
            awayGoals: stateRef.current.score[1],
          });
        }
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(engine.memory.serialize()));
          }
        } catch {
          // Ignore storage quota errors
        }
      },
      onMatchReset: () => {
        engine.handleReset();
        director.reset();
      },
    });
    configureMatch(stateRef.current);
    if (showBroadcastIntro) {
      stateRef.current.paused = true;
    }
  }

  const broadcastData = useMemo(() => {
    const isUserHome = !careerState || careerState.userClubId === homeClub.id;
    const isUserAway = Boolean(careerState && careerState.userClubId === awayClub.id);
    const homeCoach = careerState?.coaches.find((c) => c.clubId === homeClub.id)?.name;
    const awayCoach = careerState?.coaches.find((c) => c.clubId === awayClub.id)?.name;
    return buildPreMatchBroadcastData({
      matchState: stateRef.current!,
      homeClub,
      awayClub,
      homeManagerName: isUserHome
        ? careerState?.managerName ?? 'Míster'
        : homeCoach ?? `Entrenador ${homeClub.name}`,
      awayManagerName: isUserAway
        ? careerState?.managerName ?? 'Míster'
        : awayCoach ?? opponentProfile.name,
      careerConfig,
      careerState,
      quickHistory: careerState ? undefined : readQuickMatchHistory(),
    });
  }, [homeClub, awayClub, careerConfig, careerState, opponentProfile.name]);

  const [hud, setHud] = useState<HudSnapshot>(() => getHudSnapshot(stateRef.current!));
  const [xgHud, setXgHud] = useState<{
    a: number;
    b: number;
    clips: number;
    goals: { minute: number; team: 0 | 1; scorerName: string }[];
  }>({
    a: 0,
    b: 0,
    clips: 0,
    goals: [],
  });
  const [notice, setNotice] = useState<{ text: string; visible: boolean }>({
    text: `${options.homeName.toUpperCase()} · ${options.awayName.toUpperCase()}`,
    visible: true,
  });
  const [tickerItems, setTickerItems] = useState<string[]>([
    `Inicio de partido: ${options.homeName} vs ${options.awayName}`,
  ]);
  const [insightsTab, setInsightsTab] = useState<InsightsTab | null>(null);
  const [activeReplay, setActiveReplay] = useState<ReplayClip | null>(null);
  const [overlayMode, setOverlayMode] = useState<PitchOverlayMode>('space');
  const overlayModeRef = useRef<PitchOverlayMode>('space');
  const [showNumbers, setShowNumbers] = useState(true);
  const showNumbersRef = useRef(true);
  const [inspectedPlayerId, setInspectedPlayerId] = useState<number | null>(null);
  const inspectedPlayerIdRef = useRef<number | null>(null);
  const [liveWeather, setLiveWeather] = useState<WeatherType>(
    () => stateRef.current?.atmosphere?.weather ?? options.weather
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const gameContainerRef = useRef<HTMLElement | null>(null);
  const [spacePct, setSpacePct] = useState<[number, number]>([50, 50]);
  const [muted, setMuted] = useState(() => matchAudio.isMuted());

  const drawStaticFrame = useCallback(() => {
    const state = stateRef.current;
    const canvas = canvasRef.current;
    const stadium = stadiumRef.current;
    if (!state || !canvas || !stadium) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      renderPitch(ctx, stadium, state, {
        mode: overlayModeRef.current,
        analytics: engineRef.current?.analytics,
        showNumbers: showNumbersRef.current,
        inspectedPlayerId: inspectedPlayerIdRef.current,
      });
    }
  }, []);

  const handleChangeOverlay = useCallback(
    (nextMode: PitchOverlayMode) => {
      overlayModeRef.current = nextMode;
      setOverlayMode(nextMode);
      if (stateRef.current?.paused || stateRef.current?.finished) {
        drawStaticFrame();
      }
    },
    [drawStaticFrame]
  );

  const handleToggleNumbers = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      const next = !showNumbersRef.current;
      showNumbersRef.current = next;
      setShowNumbers(next);
      if (stateRef.current?.paused || stateRef.current?.finished) {
        drawStaticFrame();
      }
    },
    [drawStaticFrame]
  );

  const handleSelectWeather = useCallback(
    (nextWeather: WeatherType) => {
      const state = stateRef.current;
      if (!state) return;
      if (state.atmosphere) {
        state.atmosphere.weather = nextWeather;
        state.atmosphere.dynamic = false;
      } else {
        state.atmosphere = createAtmosphere(nextWeather, false);
      }
      if (state.options) {
        state.options.weather = nextWeather;
        state.options.dynamicWeather = false;
      }
      setLiveWeather(nextWeather);
      stadiumRef.current = createStadiumCanvas({
        homeId: homeClub.id,
        awayId: awayClub.id,
        homeName: homeClub.name,
        awayName: awayClub.name,
        homePrimary: homeClub.primary,
        homeSecondary: homeClub.secondary,
        awayPrimary: awayClub.primary,
        awaySecondary: awayClub.secondary,
        weather: nextWeather,
      });
      if (state.paused || state.finished) {
        drawStaticFrame();
      }
    },
    [awayClub, drawStaticFrame, homeClub]
  );

  const handleToggleFullscreen = useCallback(async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    try {
      if (typeof document === 'undefined') return;
      if (!document.fullscreenElement) {
        await gameContainerRef.current?.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen(Boolean(typeof document !== 'undefined' && document.fullscreenElement));
    }
  }, []);

  const syncExtendedHud = () => {
    const engine = engineRef.current;
    const state = stateRef.current;
    if (!engine || !state) return;
    setHud(getHudSnapshot(state));
    const space = computeSpaceControl(state.players);
    setSpacePct([space.homePct, space.awayPct]);
    setXgHud({
      a: engine.analytics.teams[0].xg,
      b: engine.analytics.teams[1].xg,
      clips: engine.replays.getClips().length,
      goals: engine.getGoalLog().map((g) => ({
        minute: g.minute,
        team: g.team,
        scorerName: state.players.find((p) => p.id === g.pitchPlayerId)?.name ?? 'Jugador',
      })),
    });
  };

  const handleCompleteBroadcastIntro = useCallback(() => {
    setShowBroadcastIntro(false);
    const state = stateRef.current;
    if (state && !state.finished) {
      state.paused = false;
      document.body.dataset.state = 'playing';
      setHud(getHudSnapshot(state));
      wakeLoopRef.current?.();
    }
  }, []);

  useEffect(() => {
    const state = stateRef.current!;
    const engine = engineRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const stadium = createStadiumCanvas({
      homeId: homeClub.id,
      awayId: awayClub.id,
      homeName: homeClub.name,
      awayName: awayClub.name,
      homePrimary: homeClub.primary,
      homeSecondary: homeClub.secondary,
      awayPrimary: awayClub.primary,
      awaySecondary: awayClub.secondary,
      weather: state.atmosphere?.weather ?? options.weather,
    });
    stadiumRef.current = stadium;

    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);

    let lastSeenNoticeId = 0;
    const syncNotice = () => {
      if (state.lastNotice && state.lastNotice.id !== lastSeenNoticeId) {
        lastSeenNoticeId = state.lastNotice.id;
        setNotice({ text: state.lastNotice.text, visible: true });
        setTickerItems((prev) => {
          const min = Math.min(90, Math.floor(state.matchTime / 60));
          const entry = `${min}' · ${state.lastNotice!.text}`;
          if (prev[0] === entry) return prev;
          return [entry, ...prev].slice(0, 4);
        });
        if (noticeTimerRef.current !== null) {
          window.clearTimeout(noticeTimerRef.current);
        }
        noticeTimerRef.current = window.setTimeout(() => {
          setNotice((prev) => ({ ...prev, visible: false }));
        }, state.lastNotice.ms);
      }
    };

    const syncBodyState = () => {
      if (state.finished) {
        document.body.dataset.state = 'gameover';
      } else if (state.paused) {
        document.body.dataset.state = 'paused';
      } else {
        document.body.dataset.state = 'playing';
      }
    };

    const onCoachDecision = (e: Event) => {
      const detail = (e as CustomEvent<TacticalDecision>).detail;
      if (!detail) return;
      announce(state, `${options.awayId} · ${detail.reason.toUpperCase()}`, 2600);
      syncNotice();
    };
    window.addEventListener('oco:coach-decision', onCoachDecision);

    syncNotice();
    syncBodyState();

    let previous = performance.now();
    let accumulator = 0;
    let lastHUD = 0;
    let rafId = 0;

    const frame = (now: number) => {
      rafId = 0;
      const elapsed = Math.min((now - previous) / 1000, 0.1);
      previous = now;

      if (!state.paused && !state.finished) {
        accumulator += elapsed * state.speed;
        while (accumulator >= STEP && !state.finished && !state.paused) {
          simulateStep(state, STEP);
          accumulator -= STEP;
        }

        if (careerConfig && aiSubsUsedRef.current < 5 && !state.finished) {
          const min = state.matchTime / 60;
          if (min - lastAiSubMinuteRef.current >= 5) {
            const proposal = evaluateMatchSubstitution(
              state,
              1,
              aiBenchRemainingRef.current,
              aiSubsUsedRef.current
            );
            if (proposal) {
              const ok = performLiveSubstitution(
                state,
                1,
                proposal.outPitchId,
                proposal.inCareerPlayer,
                subbedOffArchiveRef.current,
                subbedInIdsRef.current
              );
              if (ok) {
                aiSubsUsedRef.current++;
                lastAiSubMinuteRef.current = min;
                aiBenchRemainingRef.current = aiBenchRemainingRef.current.filter(
                  (p) => p.id !== proposal.inCareerPlayer.id
                );
                announce(
                  state,
                  `CAMBIO ${options.awayId}: ENTRA ${proposal.inCareerPlayer.displayName.toUpperCase()}`,
                  2200
                );
              }
            }
          }
        }
      }

      renderPitch(ctx, stadiumRef.current ?? stadium, state, {
        mode: overlayModeRef.current,
        analytics: engine.analytics,
        showNumbers: showNumbersRef.current,
        inspectedPlayerId: inspectedPlayerIdRef.current,
      });
      syncNotice();
      syncBodyState();

      if (now - lastHUD > 110 || state.paused || state.finished) {
        setHud(getHudSnapshot(state));
        if (state.atmosphere?.weather) {
          setLiveWeather(state.atmosphere.weather);
        }
        const space = computeSpaceControl(state.players);
        setSpacePct([space.homePct, space.awayPct]);
        setXgHud({
          a: engine.analytics.teams[0].xg,
          b: engine.analytics.teams[1].xg,
          clips: engine.replays.getClips().length,
          goals: engine.getGoalLog().map((g) => ({
            minute: g.minute,
            team: g.team,
            scorerName: state.players.find((p) => p.id === g.pitchPlayerId)?.name ?? 'Jugador',
          })),
        });
        lastHUD = now;
      }

      if (!state.paused && !state.finished) {
        rafId = requestAnimationFrame(frame);
      }
    };

    const wakeLoop = () => {
      previous = performance.now();
      if (!rafId) {
        rafId = requestAnimationFrame(frame);
      }
    };
    wakeLoopRef.current = wakeLoop;

    const pointer = (e: MouseEvent | PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return unproject(((e.clientX - r.left) * W) / r.width, ((e.clientY - r.top) * H) / r.height);
    };

    const onMouseMove = (e: MouseEvent) => {
      state.mouse = pointer(e);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const resolveManualPassTarget = (p: (typeof state.players)[number], point: { x: number; y: number }) => {
      const mate = state.players
        .filter((q) => q.team === p.team && q !== p && !q.keeper)
        .sort((a, b) => dist(a, point) - dist(b, point))[0];
      return mate && dist(mate, point) < 3.2 ? mate : point;
    };

    const onPointerDown = (e: PointerEvent) => {
      state.mouse = pointer(e);

      if (e.button === 0) {
        const rect = canvas.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) * W) / rect.width;
        const cy = ((e.clientY - rect.top) * H) / rect.height;
        let hitPlayer: (typeof state.players)[number] | null = null;
        let bestScreenDist = 20;
        for (const pl of state.players) {
          const sp = project(pl.x, pl.y);
          const d = Math.hypot(sp.x - cx, sp.y - cy);
          if (d < bestScreenDist) {
            bestScreenDist = d;
            hitPlayer = pl;
          }
        }
        const nextInspected = hitPlayer ? hitPlayer.id : null;
        inspectedPlayerIdRef.current = nextInspected;
        setInspectedPlayerId(nextInspected);
      }

      if (!state.manual || state.finished) {
        if (state.paused || state.finished) {
          drawStaticFrame();
        }
        return;
      }

      if (e.button === 2) {
        if (state.ball.owner && state.ball.owner.team === 0) {
          const target = resolveManualPassTarget(state.ball.owner, state.mouse);
          passBall(state, state.ball.owner, target, e.shiftKey);
        }
        if (state.paused) {
          drawStaticFrame();
        }
        return;
      }
      const nearest = state.players
        .filter((p) => p.team === 0 && !p.keeper)
        .sort((a, b) => dist(a, state.mouse) - dist(b, state.mouse))[0];

      if (nearest && dist(nearest, state.mouse) < 1.8) {
        state.selected = nearest;
        state.moveTarget = null;
      } else {
        state.moveTarget = { ...state.mouse };
      }
      if (state.paused) {
        drawStaticFrame();
      }
    };

    const togglePause = () => {
      if (state.finished) return;
      state.paused = !state.paused;
      syncBodyState();
      syncExtendedHud();
      if (state.paused) {
        if (rafId) {
          cancelAnimationFrame(rafId);
          rafId = 0;
        }
        drawStaticFrame();
      } else {
        wakeLoop();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;

      if (e.code === 'Escape') {
        setActiveReplay(null);
        setInsightsTab(null);
        setSubModalOpen(false);
        if (resumeAfterModalRef.current && !state.finished) {
          resumeAfterModalRef.current = false;
          state.paused = false;
          syncBodyState();
          wakeLoop();
        }
        return;
      }

      if (document.querySelector('[role="dialog"]')) {
        return;
      }

      if (e.code === 'KeyP') {
        togglePause();
        return;
      }
      if (e.code === 'KeyR' && !careerConfig) {
        restartMatch(state);
        configureMatch(state);
        syncBodyState();
        syncNotice();
        syncExtendedHud();
        wakeLoop();
        return;
      }
      if (e.code === 'KeyM') {
        state.manual = !state.manual;
        if (state.manual && state.ball.owner && state.ball.owner.team === 0) {
          state.selected = state.ball.owner;
        }
        state.moveTarget = null;
        announce(
          state,
          state.manual ? `CONTROL MANUAL · ${options.homeName.toUpperCase()}` : 'MODO ENTRENADOR'
        );
        syncNotice();
        syncExtendedHud();
        if (state.paused) {
          drawStaticFrame();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (state.manual && state.ball.owner && state.ball.owner.team === 0 && !state.paused) {
          shootBall(state, state.ball.owner, clamp(state.mouse.y, 30.8, 37.2));
        } else if (!state.manual) {
          togglePause();
        }
        return;
      }
      if (e.code === 'KeyQ' && state.manual && state.ball.owner && state.ball.owner.team === 0) {
        passBall(
          state,
          state.ball.owner,
          resolveManualPassTarget(state.ball.owner, state.mouse),
          true
        );
        return;
      }

      if (state.paused || state.finished || !state.manual) return;
      const p = state.ball.owner;
      if (!p || p.team !== 0) return;

      const aim = clamp(state.mouse.y, 30.7, 37.3);
      switch (e.code) {
        case 'KeyE':
          dribblePlayer(state, p, 'feint');
          break;
        case 'KeyF':
          dribblePlayer(state, p, 'cut');
          break;
        case 'KeyZ':
          dribblePlayer(state, p, 'double');
          break;
        case 'KeyX':
          dribblePlayer(state, p, 'turn');
          break;
        case 'ShiftLeft':
          dribblePlayer(state, p, 'sprint');
          break;
        case 'KeyD':
          advancedShot(state, p, 'power', aim);
          break;
        case 'KeyC':
          advancedShot(state, p, 'curve', aim);
          break;
        case 'KeyV':
          advancedShot(state, p, 'placed', aim);
          break;
        case 'KeyB':
          advancedShot(state, p, 'chip', aim);
          break;
        case 'KeyN':
          advancedShot(state, p, 'low', aim);
          break;
        case 'KeyA':
          advancedPass(state, p, resolveManualPassTarget(p, state.mouse), 'through');
          break;
        case 'KeyS':
          advancedPass(state, p, resolveManualPassTarget(p, state.mouse), 'fast');
          break;
        case 'KeyW':
          advancedPass(state, p, state.mouse, 'cross');
          break;
        case 'KeyT':
          advancedPass(state, p, resolveManualPassTarget(p, state.mouse), 'switch');
          break;
      }
    };

    canvas.addEventListener('mousemove', onMouseMove);
    canvas.addEventListener('contextmenu', onContextMenu);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);

    wakeLoop();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      wakeLoopRef.current = null;
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      window.removeEventListener('oco:coach-decision', onCoachDecision);
      canvas.removeEventListener('mousemove', onMouseMove);
      canvas.removeEventListener('contextmenu', onContextMenu);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  const pauseForModal = () => {
    const state = stateRef.current;
    if (!state) return;
    if (!state.paused && !state.finished) {
      resumeAfterModalRef.current = true;
      state.paused = true;
      document.body.dataset.state = 'paused';
      syncExtendedHud();
    }
  };

  const closeAllModals = () => {
    setActiveReplay(null);
    setInsightsTab(null);
    setSubModalOpen(false);
    const state = stateRef.current;
    if (state && resumeAfterModalRef.current && !state.finished) {
      resumeAfterModalRef.current = false;
      state.paused = false;
      document.body.dataset.state = 'playing';
      syncExtendedHud();
      wakeLoopRef.current?.();
    }
  };

  const handleTogglePause = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = stateRef.current;
    if (!state || state.finished) return;
    state.paused = !state.paused;
    document.body.dataset.state = state.paused ? 'paused' : 'playing';
    syncExtendedHud();
    wakeLoopRef.current?.();
  };

  const handleToggleSound = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const nextMuted = !muted;
    matchAudio.setMuted(nextMuted);
    setMuted(nextMuted);
  };

  const handleSpeed = (value: number, e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = stateRef.current;
    if (!state) return;
    state.speed = value;
    syncExtendedHud();
  };

  const handleToggleMode = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = stateRef.current;
    if (!state) return;
    state.manual = !state.manual;
    if (state.manual && state.ball.owner && state.ball.owner.team === 0) {
      state.selected = state.ball.owner;
    }
    state.moveTarget = null;
    announce(
      state,
      state.manual ? `CONTROL MANUAL · ${options.homeName.toUpperCase()}` : 'MODO ENTRENADOR'
    );
    syncExtendedHud();
    if (state.paused) wakeLoopRef.current?.();
  };

  const handleCycleTactic = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = stateRef.current;
    if (!state) return;
    const next = ((state.tactic + 1) % 3) as TacticIndex;
    state.tactic = next;
    applyUserTacticPreset(state, next);
    announce(state, `${options.homeName.toUpperCase()} · ${TACTIC_LABELS[state.tactic].toUpperCase()}`);
    syncExtendedHud();
  };

  const handleReset = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    const state = stateRef.current;
    if (!state || careerConfig) return;
    restartMatch(state);
    configureMatch(state);
    document.body.dataset.state = 'playing';
    syncExtendedHud();
    wakeLoopRef.current?.();
  };

  const handleOpenInsights = (tab: InsightsTab, e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    pauseForModal();
    setActiveReplay(null);
    setSubModalOpen(false);
    setInsightsTab(tab);
  };

  const handleOpenReplays = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    pauseForModal();
    setSubModalOpen(false);
    const clips = engineRef.current?.replays.getClips() ?? [];
    if (clips.length > 0) {
      setInsightsTab(null);
      setActiveReplay(clips[clips.length - 1]);
    } else {
      setActiveReplay(null);
      setInsightsTab('replays');
    }
  };

  const handleOpenSubs = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.blur();
    pauseForModal();
    setActiveReplay(null);
    setInsightsTab(null);
    const onPitch = stateRef.current?.players.filter((p) => p.team === 0 && !p.keeper) ?? [];
    setSelectedPitchOutId(onPitch[0]?.id ?? null);
    setSubModalOpen(true);
  };

  const handleConfirmUserSub = (inPlayer: PersistentPlayer) => {
    const state = stateRef.current;
    if (!state || !selectedPitchOutId || userSubsUsed >= 5) return;
    const ok = performLiveSubstitution(
      state,
      0,
      selectedPitchOutId,
      inPlayer,
      subbedOffArchiveRef.current,
      subbedInIdsRef.current
    );
    if (ok) {
      setUserSubsUsed((c) => c + 1);
      setUserBenchRemaining((prev) => prev.filter((p) => p.id !== inPlayer.id));
      announce(state, `CAMBIO ${options.homeId}: ENTRA ${inPlayer.displayName.toUpperCase()}`, 2200);
      closeAllModals();
    }
  };

  const finishCareerMatch = () => {
    if (!careerConfig || !stateRef.current || !engineRef.current) return;
    const report = extractLiveMatchReport(
      careerConfig.careerMatchId,
      stateRef.current,
      engineRef.current,
      careerConfig.homeClub.id,
      careerConfig.awayClub.id,
      subbedOffArchiveRef.current,
      subbedInIdsRef.current
    );
    onCareerMatchComplete(report);
  };

  const allClips = engineRef.current.replays.getClips();
  const isFinished = Boolean(stateRef.current?.finished);
  const homeOutfieldOnPitch =
    stateRef.current?.players.filter((p) => p.team === 0 && !p.keeper) ?? [];

  const matchMinutes = Math.floor((stateRef.current?.matchTime ?? 0) / 60);
  const phaseLabel = hud.finished
    ? 'FINAL'
    : hud.paused
      ? 'PAUSA'
      : matchMinutes < 45
        ? '1ª PARTE'
        : '2ª PARTE';

  const climateBadge = climateBadgeForWeather(liveWeather);
  const inspectedPlayer =
    inspectedPlayerId !== null
      ? stateRef.current?.players.find((pl) => pl.id === inspectedPlayerId) ?? null
      : null;
  const inspectedStats = inspectedPlayer
    ? engineRef.current?.analytics.individual.get(inspectedPlayer.id)
    : undefined;
  const inspectedStaminaPct = inspectedPlayer ? Math.round(inspectedPlayer.stamina * 100) : 0;
  const inspectedDistance = inspectedPlayer?.stats.distance ?? 0;
  const inspectedDistanceLabel =
    inspectedDistance < 1000
      ? `${Math.round(inspectedDistance)} m`
      : `${(inspectedDistance / 1000).toFixed(2)} km`;

  return (
    <main ref={gameContainerRef} id="game">
      <canvas
        ref={canvasRef}
        id="pitch"
        data-testid="pitch-canvas"
        width={W}
        height={H}
        aria-label="Campo de fútbol 11 contra 11"
      />

      <div className="panel" id="score" aria-label="Marcador">
        <span id="clock">{hud.clock}</span>
        <span className="bg-[#0F1B2E] px-2 text-[0.68em] font-bold tracking-wider text-slate-400">
          {phaseLabel}
        </span>
        <span className="inline-flex items-center gap-1.5 red">
          <ClubBadge
            id={homeClub.id}
            primary={homeClub.primary}
            secondary={homeClub.secondary}
            size="sm"
          />
          {options.homeId}
        </span>
        <span id="result">
          {hud.scoreA} - {hud.scoreB}
        </span>
        <span className="inline-flex items-center gap-1.5 blue">
          {options.awayId}
          <ClubBadge
            id={awayClub.id}
            primary={awayClub.primary}
            secondary={awayClub.secondary}
            size="sm"
          />
        </span>
      </div>

      {/* Live Climate Badge & Quick Weather Switcher */}
      <div
        id="weather-bar"
        data-testid="weather-bar"
        className="live-weather-bar"
        aria-label="Control meteorológico en directo"
      >
        <span id="climate" className="climate-badge">
          {climateBadge.icon} {climateBadge.shortLabel}
        </span>
        <div className="weather-switcher" role="group" aria-label="Selector de clima">
          <button
            type="button"
            data-weather="clear"
            className={liveWeather === 'clear' || liveWeather === 'cloudy' ? 'active' : ''}
            onClick={() => handleSelectWeather('clear')}
          >
            ☀️ Sol
          </button>
          <button
            type="button"
            data-weather="rain"
            className={liveWeather === 'rain' || liveWeather === 'storm' ? 'active' : ''}
            onClick={() => handleSelectWeather('storm')}
          >
            🌧️ Lluvia
          </button>
          <button
            type="button"
            data-weather="snow"
            className={liveWeather === 'snow' ? 'active' : ''}
            onClick={() => handleSelectWeather('snow')}
          >
            ❄️ Nieve
          </button>
        </div>
      </div>

      <div id="brand">
        {careerConfig ? 'JORNADA DE LIGA · 2D MATCHDAY' : 'ONCE CONTRA ONCE'}
        <small>{options.homeName.toUpperCase()} vs {options.awayName.toUpperCase()}</small>
      </div>

      <LiveMatchCenterHUD
        hud={hud}
        state={stateRef.current!}
        analytics={engineRef.current.analytics}
        homeCode={options.homeId}
        awayCode={options.awayId}
        homeColor={homeClub.primary}
        awayColor={awayClub.primary}
        spacePct={spacePct}
        overlayMode={overlayMode}
        onChangeOverlay={handleChangeOverlay}
      />

      <div id="notice" style={{ opacity: notice.visible ? 1 : 0 }} aria-live="polite">
        {notice.text}
      </div>

      {inspectedPlayer && (
        <aside id="playerCard" data-testid="player-card" aria-label="Ficha rápida del jugador">
          <div className="player-card-head">
            <div>
              <strong className="text-white">
                {inspectedPlayer.team === 0 ? options.homeId : options.awayId} · #
                {inspectedPlayer.n}
              </strong>
              <div className="text-xs font-bold text-slate-200">{inspectedPlayer.name}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {inspectedPlayer.role}
              </div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                aria-label="Cerrar ficha de jugador"
                onClick={() => {
                  inspectedPlayerIdRef.current = null;
                  setInspectedPlayerId(null);
                  if (stateRef.current?.paused || stateRef.current?.finished) {
                    drawStaticFrame();
                  }
                }}
                className="cursor-pointer rounded px-1.5 py-0.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                ✕
              </button>
              <span className="player-card-rating">
                {computeLivePlayerRating(inspectedPlayer, inspectedStats)}
              </span>
            </div>
          </div>
          <div className="mt-2 space-y-1 text-[11px] text-slate-300">
            <div className="flex justify-between">
              <span>Pases completados</span>
              <strong className="font-mono-num text-white">
                {inspectedStats?.completedPasses ?? 0}/{inspectedStats?.attemptedPasses ?? 0}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Distancia · xG</span>
              <strong className="font-mono-num text-white">
                {inspectedDistanceLabel} · {(inspectedStats?.xg ?? 0).toFixed(2)}
              </strong>
            </div>
            <div className="flex justify-between">
              <span>Estado físico</span>
              <strong className="font-mono-num text-emerald-300">{inspectedStaminaPct}%</strong>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${inspectedStaminaPct}%` }}
              />
            </div>
          </div>
        </aside>
      )}

      <div id="hint">
        {options.homeId} · {hud.formationA}
        {' | '}
        {options.awayId} · {hud.formationB}
        <br />
        {climateBadge.description} · 120 Hz
      </div>

      <div id="controls" role="toolbar" aria-label="Controles de simulación">
        <button id="pause" type="button" onClick={handleTogglePause}>
          {hud.paused ? '▶ Jugar' : 'Ⅱ Pausa'}
        </button>
        {SPEED_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            id={opt.id}
            type="button"
            className={hud.speed === opt.value ? 'active' : ''}
            onClick={(e) => handleSpeed(opt.value, e)}
          >
            {opt.label}
          </button>
        ))}
        <button
          id="mode"
          type="button"
          className={hud.manual ? 'active' : ''}
          onClick={handleToggleMode}
        >
          {hud.manual ? 'Manual' : 'Entrenador'}
        </button>
        <button id="tactics" type="button" onClick={handleCycleTactic}>
          {TACTIC_LABELS[hud.tactic]}
        </button>
        <button id="tactical-board" type="button" onClick={(e) => handleOpenInsights('coach', e)}>
          Tácticas
        </button>
        {careerConfig && (
          <button
            id="subs-btn"
            type="button"
            disabled={isFinished || userSubsUsed >= 5 || userBenchRemaining.length === 0}
            onClick={handleOpenSubs}
          >
            Cambios ({5 - userSubsUsed})
          </button>
        )}
        <button id="analytics-btn" type="button" onClick={(e) => handleOpenInsights('analytics', e)}>
          Análisis
        </button>
        <button id="replays-btn" type="button" onClick={handleOpenReplays}>
          Repeticiones{xgHud.clips > 0 ? ` (${xgHud.clips})` : ''}
        </button>
        <button
          id="numbers-toggle"
          type="button"
          aria-pressed={showNumbers}
          className={showNumbers ? 'active' : ''}
          onClick={handleToggleNumbers}
        >
          Dorsales
        </button>
        {!careerConfig && (
          <button id="reset" type="button" aria-label="Reiniciar partido" onClick={handleReset}>
            ↻
          </button>
        )}
        <button
          id="sound-toggle"
          type="button"
          tabIndex={-1}
          className={!muted ? 'active' : ''}
          aria-pressed={!muted}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          title={muted ? 'Activar sonido' : 'Silenciar sonido'}
          onClick={handleToggleSound}
        >
          {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
        </button>
        <button
          id="fullscreen-btn"
          type="button"
          aria-pressed={isFullscreen}
          aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          onClick={handleToggleFullscreen}
        >
          ⛶
        </button>
        <button
          type="button"
          onClick={() => {
            if (stateRef.current) {
              stateRef.current.paused = true;
            }
            if (careerConfig && isFinished) {
              finishCareerMatch();
            } else {
              onExit();
            }
          }}
        >
          {careerConfig && isFinished ? 'Volver al Club' : 'Menú'}
        </button>
      </div>

      <div id="telemetry" style={{ bottom: '8.4%', right: '1.6%' }}>
        BALÓN
        <br />
        <b id="velocity">{hud.velocityKmh} km/h</b>
        <br />
        <span id="height">Altura {hud.heightMeters} m</span>
      </div>

      {!isFinished && tickerItems[0] && (
        <div
          aria-label="Narración en directo"
          style={{ bottom: '9%' }}
          className="pointer-events-none absolute inset-x-0 z-20 hidden justify-center px-4 md:flex"
        >
          <div className="max-w-xl truncate rounded border border-slate-700/80 bg-[#0B1424]/92 px-3.5 py-1 text-[11px] font-semibold text-slate-200 shadow-lg">
            <span className="mr-2 font-bold text-emerald-400">EN DIRECTO</span>
            <span>{tickerItems[0]}</span>
          </div>
        </div>
      )}

      {careerConfig && isFinished && (
        <div className="fixed inset-x-0 bottom-20 z-40 flex justify-center px-4">
          <div className="w-full max-w-md rounded-md border border-slate-700 bg-[#0D1524] p-4 shadow-2xl">
            <div className="mb-2 flex items-center justify-between border-b border-slate-800 pb-2 text-xs font-extrabold text-slate-300">
              <span>FINAL DEL PARTIDO</span>
              <span className="font-mono-num text-emerald-400">
                {options.homeId} {hud.scoreA} - {hud.scoreB} {options.awayId}
              </span>
            </div>
            {xgHud.goals.length > 0 && (
              <div className="mb-3 max-h-24 space-y-1 overflow-y-auto text-[11px] text-slate-300">
                {xgHud.goals.map((g, i) => (
                  <div key={`${g.minute}-${g.scorerName}-${i}`} className="flex justify-between">
                    <span>
                      {g.minute}&apos; · ⚽ {g.scorerName}
                    </span>
                    <span className="font-bold text-slate-400">
                      {g.team === 0 ? options.homeId : options.awayId}
                    </span>
                  </div>
                ))}
              </div>
            )}
            <div className="mb-3 grid grid-cols-3 gap-2 rounded bg-[#131E31] px-2.5 py-1.5 text-center text-[10px] font-mono-num text-slate-300">
              <div>
                Posesión {hud.possA}% - {hud.possB}%
              </div>
              <div>
                Tiros {hud.shotsA} - {hud.shotsB}
              </div>
              <div>
                xG {xgHud.a.toFixed(2)} - {xgHud.b.toFixed(2)}
              </div>
            </div>
            <button
              type="button"
              onClick={finishCareerMatch}
              className="w-full cursor-pointer rounded bg-[#10B981] px-5 py-2.5 text-xs font-extrabold text-slate-950 hover:bg-[#22C55E]"
            >
              Finalizar y volver al Club → ({hud.scoreA} - {hud.scoreB})
            </button>
          </div>
        </div>
      )}

      {subModalOpen && careerConfig && (
        <Modal title={`SUSTITUCIONES (${userSubsUsed}/5)`} onClose={closeAllModals}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-xs font-black text-[#93A8C2]">SALE DEL CAMPO</h3>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {homeOutfieldOnPitch.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => setSelectedPitchOutId(pl.id)}
                    className={`flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-left text-xs ${
                      selectedPitchOutId === pl.id
                        ? 'bg-[#203650] text-[#43D9A3] ring-1 ring-[#43D9A3]'
                        : 'bg-[#15243A] text-[#EDF3FC]'
                    }`}
                  >
                    <span>
                      #{pl.n} {pl.name} ({pl.role})
                    </span>
                    <span className="tabular-nums text-[11px] text-[#93A8C2]">
                      {Math.round(pl.stamina * 100)}% fis
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-black text-[#93A8C2]">ENTRA DESDE EL BANQUILLO</h3>
              <div className="max-h-72 space-y-1.5 overflow-y-auto">
                {userBenchRemaining.map((bp) => (
                  <button
                    key={bp.id}
                    type="button"
                    disabled={!selectedPitchOutId || positionGroupOf(bp.primaryPosition) === 'GK'}
                    onClick={() => handleConfirmUserSub(bp)}
                    className="flex w-full cursor-pointer items-center justify-between rounded-lg bg-[#15243A] px-3 py-2 text-left text-xs text-[#EDF3FC] hover:bg-[#203650] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <span>
                      #{bp.shirtNumber} {bp.displayName} ({bp.primaryPosition})
                    </span>
                    <span className="font-black text-[#43D9A3]">{bp.overall}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {(insightsTab || activeReplay) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-6"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAllModals();
          }}
        >
          {activeReplay ? (
            <ReplayViewer
              clip={activeReplay}
              clips={allClips}
              homeId={options.homeId}
              awayId={options.awayId}
              onSelectClip={(next) => setActiveReplay(next)}
              onClose={closeAllModals}
              canvasWidth={W}
              canvasHeight={H}
              projectPoint={(x, y, z = 0) => project(x, y, z)}
              renderOriginal={(ctx, frame) => {
                if (stadiumRef.current) {
                  renderReplayFrame(
                    ctx,
                    stadiumRef.current,
                    frame.players,
                    frame.ball,
                    stateRef.current?.options,
                    showNumbersRef.current
                  );
                }
              }}
            />
          ) : (
            insightsTab && (
              <MatchInsightsModal
                initialTab={insightsTab}
                state={stateRef.current}
                engine={engineRef.current}
                director={directorRef.current}
                onSelectReplay={(clip) => {
                  setInsightsTab(null);
                  setActiveReplay(clip);
                }}
                onChangeFormation={(f) => {
                  setFormation(stateRef.current!, 0, f);
                  announce(stateRef.current!, `${options.homeName.toUpperCase()} · FORMACIÓN ${f}`);
                  syncExtendedHud();
                }}
                onDifficultyChange={(diff: Difficulty) => {
                  engineRef.current!.setDifficulty(diff);
                }}
                onStateMutated={() => {
                  syncExtendedHud();
                  wakeLoopRef.current?.();
                }}
                onClose={closeAllModals}
              />
            )
          )}
        </div>
      )}
      {showBroadcastIntro && (
        <PreMatchBroadcastIntro
          data={broadcastData}
          onComplete={handleCompleteBroadcastIntro}
        />
      )}
    </main>
  );
}
