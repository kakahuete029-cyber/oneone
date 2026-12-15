import { ChevronDown, ChevronUp, Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { MatchAnalytics } from '../engine/analysis/MatchAnalytics';
import type { HudSnapshot, MatchState, PitchOverlayMode } from '../sim/types';

export interface LiveMatchCenterHUDProps {
  hud: HudSnapshot;
  state: MatchState;
  analytics: MatchAnalytics;
  homeCode: string;
  awayCode: string;
  homeColor: string;
  awayColor: string;
  spacePct: [number, number];
  overlayMode: PitchOverlayMode;
  onChangeOverlay: (mode: PitchOverlayMode) => void;
}

type CenterTab = 'stats' | 'players' | 'xray' | 'feed';

const OVERLAY_OPTIONS: ReadonlyArray<{ id: PitchOverlayMode; label: string }> = [
  { id: 'none', label: 'Limpio' },
  { id: 'space', label: 'Espacio' },
  { id: 'heatmap', label: 'Calor' },
  { id: 'passNetwork', label: 'Pases' },
  { id: 'shots', label: 'Tiros' },
  { id: 'pressureZones', label: 'Zonas 3×3' },
  { id: 'all', label: 'Todo' },
];

export function LiveMatchCenterHUD({
  hud,
  state,
  analytics,
  homeCode,
  awayCode,
  homeColor,
  awayColor,
  spacePct,
  overlayMode,
  onChangeOverlay,
}: LiveMatchCenterHUDProps) {
  const [open, setOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > 900 : true
  );
  const [tab, setTab] = useState<CenterTab>('xray');
  const [momentumView, setMomentumView] = useState<'bars' | 'line'>('bars');
  const [zoneWindow, setZoneWindow] = useState<'full' | 'last15'>('full');
  const [playerTeamTab, setPlayerTeamTab] = useState<0 | 1>(0);
  const [layerMenuOpen, setLayerMenuOpen] = useState(false);

  const homeTeam = analytics.teams[0];
  const awayTeam = analytics.teams[1];
  const homeAcc = homeTeam.attemptedPasses
    ? Math.round((homeTeam.completedPasses / homeTeam.attemptedPasses) * 100)
    : 0;
  const awayAcc = awayTeam.attemptedPasses
    ? Math.round((awayTeam.completedPasses / awayTeam.attemptedPasses) * 100)
    : 0;
  const homePpda = analytics.ppda(0);
  const awayPpda = analytics.ppda(1);
  const zoneSummary = analytics.zonePressure(zoneWindow, state.matchTime);
  const activeMinute = Math.min(90, Math.floor(state.matchTime / 60));

  const teamPlayers = state.players
    .filter((p) => p.team === playerTeamTab)
    .map((p) => {
      const ind = analytics.individual.get(p.id);
      const dist = p.stats.distance ?? 0;
      const distLabel = dist < 1000 ? `${Math.round(dist)}m` : `${(dist / 1000).toFixed(2)}km`;
      return {
        id: p.id,
        n: p.n,
        name: p.name,
        stamina: Math.round(p.stamina * 100),
        passes: ind ? `${ind.completedPasses}/${ind.attemptedPasses}` : '0/0',
        xg: ind ? ind.xg.toFixed(2) : '0.00',
        def: ind ? ind.defensiveActions + ind.recoveries : 0,
        distLabel,
      };
    });

  // Build stepped xG SVG polyline points
  const maxXg = Math.max(
    1.5,
    ...analytics.xgTimeline.map((pt) => Math.max(pt.cumHome, pt.cumAway))
  );
  const buildStepPath = (team: 0 | 1): string => {
    const pts: Array<{ x: number; y: number }> = [{ x: 0, y: 54 }];
    let curVal = 0;
    for (const ev of analytics.xgTimeline) {
      if (ev.team === team) {
        const px = Math.min(260, (ev.minute / 90) * 260);
        const pyPrev = 54 - (curVal / maxXg) * 48;
        pts.push({ x: px, y: pyPrev });
        curVal = team === 0 ? ev.cumHome : ev.cumAway;
        const pyNext = 54 - (curVal / maxXg) * 48;
        pts.push({ x: px, y: pyNext });
      }
    }
    const endX = Math.max(4, Math.min(260, (activeMinute / 90) * 260));
    pts.push({ x: endX, y: 54 - (curVal / maxXg) * 48 });
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  };

  // Normalize momentum bars
  const maxMom = Math.max(
    1.2,
    ...analytics.momentumBuckets.map((b) => Math.max(b.home, b.away))
  );

  const statRows: Array<{ label: string; a: string | number; b: string | number; bar?: number }> = [
    { label: 'Posesión', a: `${hud.possA}%`, b: `${hud.possB}%`, bar: hud.possA },
    { label: 'xG esperado', a: homeTeam.xg.toFixed(2), b: awayTeam.xg.toFixed(2) },
    {
      label: 'Tiros (a puerta)',
      a: `${hud.shotsA} (${homeTeam.shotsOnTarget})`,
      b: `${hud.shotsB} (${awayTeam.shotsOnTarget})`,
    },
    {
      label: 'Pases (% acierto)',
      a: `${homeTeam.completedPasses} (${homeAcc}%)`,
      b: `${awayTeam.completedPasses} (${awayAcc}%)`,
    },
    { label: 'Pases progresivos', a: homeTeam.progressivePasses, b: awayTeam.progressivePasses },
    { label: 'Ataques peligrosos', a: homeTeam.dangerousAttacks, b: awayTeam.dangerousAttacks },
    { label: 'Paradas portero', a: homeTeam.saves, b: awayTeam.saves },
    { label: 'Córneres', a: homeTeam.corners, b: awayTeam.corners },
    { label: 'Faltas / Fueras juego', a: `${homeTeam.fouls} / ${homeTeam.offsides}`, b: `${awayTeam.fouls} / ${awayTeam.offsides}` },
    { label: 'PPDA (presión)', a: homePpda ? homePpda.toFixed(1) : '—', b: awayPpda ? awayPpda.toFixed(1) : '—' },
    { label: 'Regates completados', a: hud.dribblesA, b: hud.dribblesB },
  ];

  const activeLayerLabel = OVERLAY_OPTIONS.find((o) => o.id === overlayMode)?.label ?? 'Espacio';

  return (
    <>
      {/* Top-right FM26-style Live Match Center */}
      <aside
        id="match-center"
        data-testid="match-center"
        aria-label="Centro de partido en directo"
        className="absolute right-[1.6%] top-[1.8%] z-20 flex flex-col overflow-hidden rounded-md border border-slate-700/75 bg-[#0B121F]/92 text-slate-100 shadow-2xl backdrop-blur-md transition-all"
        style={{
          width: open ? 'clamp(285px, 24.5vw, 376px)' : 'auto',
          maxHeight: open ? '72%' : 'auto',
        }}
      >
        <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0F172A]/95 px-2.5 py-1.5">
          <div className="flex items-center gap-1.5 text-[10px] font-extrabold tracking-widest text-slate-300">
            <Sparkles className="h-3 w-3 text-emerald-400" />
            <span>CENTRO DE PARTIDO</span>
          </div>
          <button
            id="stats-toggle"
            type="button"
            aria-expanded={open}
            aria-label={open ? 'Minimizar centro de partido' : 'Abrir centro de partido'}
            onClick={() => setOpen((v) => !v)}
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-slate-700 bg-[#131E31] text-slate-300 hover:border-emerald-500/60 hover:text-white"
          >
            {open ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>

        {open && (
          <>
            <div className="grid grid-cols-4 border-b border-slate-800 bg-[#09101C] text-[10px] font-extrabold tracking-wider">
              {(
                [
                  ['stats', 'STATS'],
                  ['players', 'JUGADORES'],
                  ['xray', 'RAYOS X'],
                  ['feed', 'DIRECTO'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`cursor-pointer border-b-2 py-1.5 text-center transition ${
                    tab === id
                      ? 'border-emerald-400 bg-[#131E31] text-white'
                      : 'border-transparent text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="overflow-y-auto p-2.5 text-[11px]">
              {tab === 'stats' && (
                <div className="space-y-1.5">
                  <div className="mb-1 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    <span className="flex items-center gap-1">
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: homeColor }}
                      />
                      {homeCode}
                    </span>
                    <span>MÉTRICAS EN VIVO</span>
                    <span className="flex items-center gap-1">
                      {awayCode}
                      <span
                        className="inline-block h-2 w-2 rounded-full"
                        style={{ backgroundColor: awayColor }}
                      />
                    </span>
                  </div>
                  {statRows.map((row) => (
                    <div key={row.label}>
                      <div className="flex items-center justify-between py-0.5 text-[11px] font-mono-num">
                        <strong className="font-bold text-amber-300">{row.a}</strong>
                        <span className="font-sans text-[10px] text-slate-300">{row.label}</span>
                        <strong className="font-bold text-sky-300">{row.b}</strong>
                      </div>
                      {row.bar !== undefined && (
                        <div className="mt-0.5 flex h-1.5 overflow-hidden rounded-full bg-sky-500/75">
                          <div
                            className="h-full bg-amber-400 transition-all duration-150"
                            style={{ width: `${row.bar}%` }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {tab === 'xray' && (
                <div className="space-y-2.5">
                  {/* Live Momentum */}
                  <div className="rounded border border-slate-800 bg-[#0F172A]/80 p-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                        MOMENTUM EN VIVO
                      </span>
                      <div className="flex overflow-hidden rounded border border-slate-700 text-[9px] font-bold">
                        <button
                          type="button"
                          onClick={() => setMomentumView('bars')}
                          className={`cursor-pointer px-1.5 py-0.5 ${
                            momentumView === 'bars'
                              ? 'bg-slate-200 text-slate-950'
                              : 'bg-[#131E31] text-slate-400'
                          }`}
                        >
                          BARRAS
                        </button>
                        <button
                          type="button"
                          onClick={() => setMomentumView('line')}
                          className={`cursor-pointer px-1.5 py-0.5 ${
                            momentumView === 'line'
                              ? 'bg-slate-200 text-slate-950'
                              : 'bg-[#131E31] text-slate-400'
                          }`}
                        >
                          LÍNEA
                        </button>
                      </div>
                    </div>

                    {momentumView === 'bars' ? (
                      <div className="relative h-14 w-full border-b border-slate-700/60">
                        <div className="absolute inset-x-0 top-1/2 h-px bg-slate-600/70" />
                        <div className="flex h-full items-center gap-[2px]">
                          {analytics.momentumBuckets.map((b, idx) => {
                            const net = (b.home - b.away) / maxMom;
                            const hPct = Math.min(48, Math.abs(net) * 48);
                            const isFuture = b.minute > activeMinute + 2;
                            return (
                              <div
                                key={idx}
                                className="relative flex h-full flex-1 items-center justify-center"
                                title={`${b.minute}'`}
                              >
                                {!isFuture && b.home + b.away > 0.05 && (
                                  <div
                                    className="w-full rounded-[1px]"
                                    style={{
                                      height: `${Math.max(4, hPct)}%`,
                                      backgroundColor: net >= 0 ? '#facc15' : '#e2e8f0',
                                      transform:
                                        net >= 0
                                          ? `translateY(-50%)`
                                          : `translateY(50%)`,
                                    }}
                                  />
                                )}
                                {b.goalTeam !== undefined && (
                                  <span
                                    className="absolute h-1.5 w-1.5 rounded-full border border-slate-950"
                                    style={{
                                      top: b.goalTeam === 0 ? '2px' : undefined,
                                      bottom: b.goalTeam === 1 ? '2px' : undefined,
                                      backgroundColor: b.goalTeam === 0 ? '#facc15' : '#ffffff',
                                    }}
                                  />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <svg viewBox="0 0 260 56" className="h-14 w-full">
                        <line x1="0" y1="28" x2="260" y2="28" stroke="#475569" strokeWidth="1" />
                        <polyline
                          fill="none"
                          stroke="#facc15"
                          strokeWidth="1.8"
                          points={analytics.momentumBuckets
                            .filter((b) => b.minute <= activeMinute + 2)
                            .map((b, idx) => {
                              const x = (idx / 29) * 260;
                              const net = (b.home - b.away) / maxMom;
                              const y = 28 - net * 24;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                      </svg>
                    )}
                    <div className="mt-1 flex justify-between font-mono-num text-[9px] text-slate-500">
                      <span>0&apos;</span>
                      <span>30&apos;</span>
                      <span>45&apos;</span>
                      <span>60&apos;</span>
                      <span>90&apos;</span>
                    </div>
                  </div>

                  {/* Cumulative xG stepped chart */}
                  <div className="rounded border border-slate-800 bg-[#0F172A]/80 p-2">
                    <div className="mb-1 flex items-center justify-between text-[10px]">
                      <span className="font-extrabold uppercase tracking-wider text-slate-300">
                        EVOLUCIÓN xG
                      </span>
                      <div className="flex items-center gap-2 font-mono-num text-[10px]">
                        <span className="font-bold text-amber-300">
                          {homeCode} {homeTeam.xg.toFixed(2)}
                        </span>
                        <span className="font-bold text-sky-300">
                          {awayCode} {awayTeam.xg.toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <svg viewBox="0 0 260 60" className="h-15 w-full overflow-visible">
                      <line x1="0" y1="54" x2="260" y2="54" stroke="#334155" strokeWidth="1" />
                      <line x1="0" y1="30" x2="260" y2="30" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                      <line x1="0" y1="6" x2="260" y2="6" stroke="#1e293b" strokeDasharray="3 3" strokeWidth="1" />
                      <line x1="130" y1="4" x2="130" y2="54" stroke="#334155" strokeDasharray="2 2" strokeWidth="1" />
                      <path d={buildStepPath(0)} fill="none" stroke="#facc15" strokeWidth="1.9" />
                      <path
                        d={buildStepPath(1)}
                        fill="none"
                        stroke="#38bdf8"
                        strokeDasharray="3 2"
                        strokeWidth="1.9"
                      />
                      {analytics.xgTimeline
                        .filter((pt) => pt.isGoal)
                        .map((pt, idx) => {
                          const cx = Math.min(260, (pt.minute / 90) * 260);
                          const val = pt.team === 0 ? pt.cumHome : pt.cumAway;
                          const cy = 54 - (val / maxXg) * 48;
                          return (
                            <circle
                              key={idx}
                              cx={cx}
                              cy={cy}
                              r="3.2"
                              fill={pt.team === 0 ? '#facc15' : '#38bdf8'}
                              stroke="#0f172a"
                              strokeWidth="1.2"
                            />
                          );
                        })}
                    </svg>
                    <div className="flex justify-between font-mono-num text-[9px] text-slate-500">
                      <span>0</span>
                      <span>30</span>
                      <span>45</span>
                      <span>60</span>
                      <span>90</span>
                    </div>
                  </div>

                  {/* Pitch Zone Pressure 3x3 */}
                  <div className="rounded border border-slate-800 bg-[#0F172A]/80 p-2">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-300">
                        PRESIÓN POR ZONA (3×3)
                      </span>
                      <div className="flex overflow-hidden rounded border border-slate-700 text-[9px] font-bold">
                        <button
                          type="button"
                          onClick={() => setZoneWindow('full')}
                          className={`cursor-pointer px-1.5 py-0.5 ${
                            zoneWindow === 'full'
                              ? 'bg-slate-200 text-slate-950'
                              : 'bg-[#131E31] text-slate-400'
                          }`}
                        >
                          COMPLETO
                        </button>
                        <button
                          type="button"
                          onClick={() => setZoneWindow('last15')}
                          className={`cursor-pointer px-1.5 py-0.5 ${
                            zoneWindow === 'last15'
                              ? 'bg-slate-200 text-slate-950'
                              : 'bg-[#131E31] text-slate-400'
                          }`}
                        >
                          ÚLT. 15&apos;
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-1 text-center font-mono-num text-[9px]">
                      {(['1/3 PROPIO', '1/3 MEDIO', '1/3 RIVAL'] as const).map((lbl, idx) => {
                        const z = zoneSummary.thirds[idx];
                        return (
                          <div key={lbl} className="rounded border border-slate-800 bg-[#0B121F] p-1.5">
                            <div className="mb-1 font-sans text-[8px] font-extrabold text-slate-400">
                              {lbl}
                            </div>
                            <div className="flex justify-between text-amber-300">
                              <span>{z.homePct}%</span>
                              <span className="text-slate-500">({z.homeCount})</span>
                            </div>
                            <div className="flex justify-between text-sky-300">
                              <span>{z.awayPct}%</span>
                              <span className="text-slate-500">({z.awayCount})</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {tab === 'players' && (
                <div className="space-y-1.5">
                  <div className="grid grid-cols-2 gap-1 text-[10px] font-extrabold">
                    <button
                      type="button"
                      onClick={() => setPlayerTeamTab(0)}
                      className={`cursor-pointer rounded py-1 ${
                        playerTeamTab === 0
                          ? 'bg-amber-400/20 text-amber-300 ring-1 ring-amber-400/50'
                          : 'bg-[#131E31] text-slate-400'
                      }`}
                    >
                      {homeCode}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPlayerTeamTab(1)}
                      className={`cursor-pointer rounded py-1 ${
                        playerTeamTab === 1
                          ? 'bg-sky-400/20 text-sky-300 ring-1 ring-sky-400/50'
                          : 'bg-[#131E31] text-slate-400'
                      }`}
                    >
                      {awayCode}
                    </button>
                  </div>
                  <div className="space-y-1 font-mono-num text-[10px]">
                    <div className="grid grid-cols-[1fr_42px_40px_38px_36px] px-1 text-[9px] font-bold text-slate-500">
                      <span>JUGADOR</span>
                      <span className="text-right">PAS</span>
                      <span className="text-right">DIST</span>
                      <span className="text-right">DEF</span>
                      <span className="text-right">FIS</span>
                    </div>
                    {teamPlayers.map((pl) => (
                      <div
                        key={pl.id}
                        className="grid grid-cols-[1fr_42px_40px_38px_36px] items-center rounded bg-[#101829] px-1.5 py-1"
                      >
                        <span className="truncate font-sans font-semibold text-slate-200">
                          {pl.n}. {pl.name}
                        </span>
                        <span className="text-right text-slate-300">{pl.passes}</span>
                        <span className="text-right text-slate-400">{pl.distLabel}</span>
                        <span className="text-right text-emerald-400">{pl.def}</span>
                        <span
                          className={`text-right font-bold ${
                            pl.stamina >= 75
                              ? 'text-emerald-400'
                              : pl.stamina >= 58
                                ? 'text-amber-300'
                                : 'text-rose-400'
                          }`}
                        >
                          {pl.stamina}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'feed' && (
                <div className="space-y-1.5">
                  {analytics.matchFeed.length === 0 ? (
                    <p className="py-4 text-center text-[11px] text-slate-400">
                      Esperando acciones destacadas del partido...
                    </p>
                  ) : (
                    analytics.matchFeed.slice(0, 18).map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-start gap-2 rounded border border-slate-800/80 bg-[#0F172A]/85 px-2 py-1.5 text-[11px]"
                      >
                        <span className="font-mono-num text-[10px] font-bold text-emerald-400">
                          {ev.minute}&apos;
                        </span>
                        <span
                          className="mt-1 h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: ev.team === 0 ? homeColor : awayColor }}
                        />
                        <span className="leading-tight text-slate-200">{ev.text}</span>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </aside>

      {/* Bottom-right Space Share + Pitch X-Ray Layer Picker */}
      <div className="live-xray-bar absolute bottom-[2.2%] right-[1.6%] z-20 flex flex-col items-end gap-1.5">
        {layerMenuOpen && (
          <div
            role="menu"
            aria-label="Capas tácticas sobre el césped"
            className="flex flex-wrap justify-end gap-1 rounded-md border border-slate-700/80 bg-[#0B121F]/95 p-1.5 shadow-xl backdrop-blur-md"
          >
            {OVERLAY_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChangeOverlay(opt.id);
                  setLayerMenuOpen(false);
                }}
                className={`cursor-pointer rounded px-2 py-1 text-[10px] font-extrabold transition ${
                  overlayMode === opt.id
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-[#131E31] text-slate-300 hover:bg-[#1E2E49] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <div className="flex items-center gap-2 rounded-md border border-slate-700/80 bg-[#0B121F]/92 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 shadow-lg backdrop-blur-md">
          <button
            type="button"
            onClick={() => setLayerMenuOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 bg-[#131E31] px-2 py-0.5 text-[10px] font-extrabold text-emerald-300 hover:border-emerald-400"
            title="Cambiar capa X-Ray en el césped"
          >
            <Layers size={12} />
            <span>{activeLayerLabel}</span>
          </button>

          <span className="text-slate-500">|</span>

          <div className="flex items-center gap-2 font-mono-num text-[11px]">
            <span className="flex items-center gap-1 text-amber-300">
              <span className="inline-block h-2 w-2 rounded-full bg-amber-400" />
              {homeCode} {spacePct[0]}%
            </span>
            <span className="flex items-center gap-1 text-sky-300">
              <span className="inline-block h-2 w-2 rounded-full bg-sky-300" />
              {awayCode} {spacePct[1]}%
            </span>
          </div>
        </div>
      </div>
    </>
  );
}
