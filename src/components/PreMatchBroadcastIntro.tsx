import { motion } from 'motion/react';
import { Play, Shield, Trophy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ClubBadge } from '../management/ui/ClubBadge';
import type {
  BroadcastTeamInfo,
  FormResult,
  PreMatchBroadcastData,
} from '../sim/preMatchBroadcast';

export type BroadcastStage = 'home' | 'away' | 'form';

export interface PreMatchBroadcastIntroProps {
  data: PreMatchBroadcastData;
  onComplete: () => void;
}

const STAGE_DURATION_MS = 3500;
const LINE_STEP_MS = 430;

function formChipStyle(result: FormResult): string {
  if (result === 'V') return 'bg-emerald-600 text-white';
  if (result === 'E') return 'bg-amber-500 text-slate-950';
  return 'bg-rose-600 text-white';
}

function accentColorForClub(primary: string, secondary: string): string {
  const normalized = primary.trim().toLowerCase();
  if (normalized === '#ffffff' || normalized === '#eeeeff') {
    return secondary;
  }
  return primary;
}

function VerticalTacticalPitch({
  team,
  revealedLine,
}: {
  team: BroadcastTeamInfo;
  revealedLine: number;
}) {
  const ringColor = accentColorForClub(team.primary, team.secondary);

  return (
    <div className="relative mx-auto flex w-full max-w-[330px] items-center justify-center">
      <div className="relative aspect-[68/98] w-full overflow-hidden rounded-sm border border-slate-300 bg-white shadow-inner">
        {/* Tactical Pitch Markings */}
        <svg
          viewBox="0 0 68 100"
          className="pointer-events-none absolute inset-0 h-full w-full"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Subtle alternating turf bands */}
          {[0, 1, 2, 3, 4, 5, 6, 7].map((band) => (
            <rect
              key={band}
              x="0"
              y={band * 12.5}
              width="68"
              height="12.5"
              fill={band % 2 === 0 ? '#f8fafc' : '#ffffff'}
            />
          ))}
          <g stroke="#cbd5e1" strokeWidth="0.55" fill="none">
            <rect x="2" y="2" width="64" height="96" />
            <line x1="2" y1="50" x2="66" y2="50" />
            <circle cx="34" cy="50" r="8.8" />
            <circle cx="34" cy="50" r="0.6" fill="#94a3b8" />
            {/* Top penalty box (attacking goal) */}
            <rect x="14.5" y="2" width="39" height="15.5" />
            <rect x="24.5" y="2" width="19" height="5.5" />
            <circle cx="34" cy="12.5" r="0.5" fill="#94a3b8" />
            <path d="M 27.5 17.5 A 8.5 8.5 0 0 0 40.5 17.5" />
            {/* Bottom penalty box (defending goal) */}
            <rect x="14.5" y="82.5" width="39" height="15.5" />
            <rect x="24.5" y="92.5" width="19" height="5.5" />
            <circle cx="34" cy="87.5" r="0.5" fill="#94a3b8" />
            <path d="M 27.5 82.5 A 8.5 8.5 0 0 1 40.5 82.5" />
          </g>
        </svg>

        {/* Animated Player Tokens */}
        {team.starters.map((p) => {
          const visible = p.line <= revealedLine;
          return (
            <motion.div
              key={p.id}
              initial={{ opacity: 0, scale: 0.55 }}
              animate={
                visible
                  ? { opacity: 1, scale: 1 }
                  : { opacity: 0, scale: 0.55 }
              }
              transition={{ duration: 0.28, ease: 'easeOut' }}
              style={{
                left: `${p.pitchX}%`,
                top: `${p.pitchY}%`,
              }}
              className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
            >
              <div
                className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-[#111e3d] font-mono-num text-xs font-extrabold text-white shadow-md"
                style={{ boxShadow: `0 0 0 2px ${ringColor}, 0 4px 10px rgba(15,23,42,0.28)` }}
              >
                {p.shirtNumber}
                {p.isCaptain && (
                  <span
                    className="absolute -right-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-amber-400 text-[8px] font-black text-slate-950 shadow"
                    title="Capitán"
                  >
                    C
                  </span>
                )}
              </div>
              <span className="mt-0.5 max-w-[78px] truncate rounded-[2px] bg-[#101c38] px-1.5 py-[1px] text-[9px] font-bold tracking-wider text-white shadow">
                {p.shortName}
              </span>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function LineupSlide({
  team,
  sideLabel,
  revealedLine,
}: {
  team: BroadcastTeamInfo;
  sideLabel: string;
  revealedLine: number;
}) {
  const accent = accentColorForClub(team.primary, team.secondary);

  return (
    <motion.section
      key={team.id + sideLabel}
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="w-full max-w-[920px] overflow-hidden rounded-md border border-white/50 bg-[#f4f7fb] text-slate-900 shadow-[0_24px_72px_rgba(2,6,23,0.72)]"
      aria-label={`Alineación ${team.name}`}
    >
      {/* Top Team Broadcast Banner */}
      <div
        className="flex items-center justify-between bg-[#0f1d3e] px-5 py-2.5 text-white"
        style={{ borderLeft: `6px solid ${accent}` }}
      >
        <div className="flex items-center gap-3">
          <ClubBadge
            id={team.id}
            primary={team.primary}
            secondary={team.secondary}
            size="sm"
          />
          <div>
            <div className="text-[10px] font-bold tracking-[0.18em] text-sky-300">
              {sideLabel}
            </div>
            <h2 className="font-display text-lg font-extrabold tracking-wide text-white uppercase leading-tight">
              {team.name}
            </h2>
          </div>
        </div>
        <div className="rounded bg-white/10 px-3 py-1 font-mono-num text-sm font-extrabold tracking-widest text-white">
          {team.formation}
        </div>
      </div>

      {/* 3-Column Broadcast Body */}
      <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-[225px_1fr_220px] md:items-center">
        {/* Left: Starting XI Sequential List */}
        <div className="space-y-1">
          <div className="mb-2 border-b border-slate-200 pb-1 text-[10px] font-extrabold tracking-widest text-slate-500">
            XI TITULAR
          </div>
          {team.starters.map((p) => {
            const visible = p.line <= revealedLine;
            return (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, x: -8 }}
                animate={
                  visible
                    ? { opacity: 1, x: 0 }
                    : { opacity: 0.15, x: -4 }
                }
                transition={{ duration: 0.22 }}
                className="flex items-center gap-2.5 py-[3px] text-[12px]"
              >
                <span className="w-5 text-right font-mono-num font-bold text-slate-500">
                  {p.shirtNumber}
                </span>
                <span className="truncate font-bold uppercase tracking-tight text-slate-900">
                  {p.displayName}
                </span>
                {p.isCaptain && (
                  <span className="shrink-0 rounded bg-[#101c38] px-1 py-[1px] text-[9px] font-extrabold text-amber-300">
                    C
                  </span>
                )}
              </motion.div>
            );
          })}
        </div>

        {/* Center: Vertical Tactical Pitch */}
        <VerticalTacticalPitch team={team} revealedLine={revealedLine} />

        {/* Right: Bench + Manager */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: revealedLine >= 2 ? 1 : 0.25 }}
          transition={{ duration: 0.3 }}
          className="flex h-full flex-col justify-between gap-4 border-t border-slate-200 pt-3 md:border-l md:border-t-0 md:pl-4 md:pt-0"
        >
          <div>
            <div className="mb-2 border-b border-slate-200 pb-1 text-[10px] font-extrabold tracking-widest text-slate-500">
              SUPLENTES
            </div>
            <div className="space-y-1">
              {team.bench.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center gap-2 py-[2px] text-[11px] text-slate-700"
                >
                  <span className="w-5 text-right font-mono-num font-bold text-slate-400">
                    {b.shirtNumber}
                  </span>
                  <span className="truncate font-semibold uppercase">
                    {b.displayName}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-white px-3 py-2.5">
            <div className="text-[9px] font-extrabold tracking-widest text-slate-400">
              ENTRENADOR
            </div>
            <div className="mt-0.5 truncate font-display text-sm font-extrabold uppercase tracking-wide text-slate-900">
              {team.managerName}
            </div>
          </div>
        </motion.div>
      </div>
    </motion.section>
  );
}

function ComparisonBarRow({
  label,
  leftText,
  rightText,
  leftVal,
  rightVal,
  leftColor,
  rightColor,
}: {
  label: string;
  leftText: string;
  rightText: string;
  leftVal: number;
  rightVal: number;
  leftColor: string;
  rightColor: string;
}) {
  const max = Math.max(leftVal, rightVal, 1);
  const leftPct = leftVal > 0 ? Math.max(8, Math.round((leftVal / max) * 100)) : 0;
  const rightPct = rightVal > 0 ? Math.max(8, Math.round((rightVal / max) * 100)) : 0;

  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 text-xs">
        <span className="text-right font-mono-num text-sm font-extrabold text-slate-900">
          {leftText}
        </span>
        <span className="min-w-[168px] text-center text-[10px] font-extrabold tracking-widest text-slate-500 uppercase">
          {label}
        </span>
        <span className="text-left font-mono-num text-sm font-extrabold text-slate-900">
          {rightText}
        </span>
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <div className="flex h-2 justify-end overflow-hidden rounded-l-sm bg-slate-200">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${leftPct}%` }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="h-full rounded-l-sm"
            style={{ backgroundColor: leftColor }}
          />
        </div>
        <div className="flex h-2 justify-start overflow-hidden rounded-r-sm bg-slate-200">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${rightPct}%` }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="h-full rounded-r-sm"
            style={{ backgroundColor: rightColor }}
          />
        </div>
      </div>
    </div>
  );
}

function FormComparisonSlide({ data }: { data: PreMatchBroadcastData }) {
  const homeColor = accentColorForClub(data.home.primary, data.home.secondary);
  const awayColor = accentColorForClub(data.away.primary, data.away.secondary);

  return (
    <motion.section
      key="form-slide"
      initial={{ opacity: 0, y: 14, scale: 0.985 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: 'easeOut' }}
      className="w-full max-w-[780px] overflow-hidden rounded-md border border-white/50 bg-[#f4f7fb] text-slate-900 shadow-[0_24px_72px_rgba(2,6,23,0.72)]"
      aria-label="Estado de forma y comparativa"
    >
      {/* Broadcast Top Strip */}
      <div className="flex items-center justify-center gap-2 bg-[#0f1d3e] px-5 py-3 text-white">
        <Trophy className="h-4 w-4 text-sky-300" />
        <h2 className="font-display text-base font-extrabold tracking-[0.16em] uppercase">
          ESTADO DE FORMA
        </h2>
      </div>

      <div className="p-6">
        {/* Teams Header + 5-match Form Chips */}
        <div className="mb-6 grid grid-cols-1 items-center gap-4 border-b border-slate-200 pb-5 sm:grid-cols-[1fr_auto_1fr]">
          <div className="flex flex-col items-center gap-2 sm:items-start">
            <div className="flex items-center gap-2.5">
              <div className="rounded-full ring-1 ring-slate-900/20">
                <ClubBadge
                  id={data.home.id}
                  primary={data.home.primary}
                  secondary={data.home.secondary}
                  size="md"
                />
              </div>
              <div>
                <div className="text-[10px] font-bold tracking-widest text-slate-400">
                  LOCAL
                </div>
                <div className="font-display text-base font-extrabold uppercase text-slate-900">
                  {data.home.name}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-1" aria-label={`Forma reciente ${data.home.name}`}>
              {data.home.form.length === 0 ? (
                <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Sin partidos previos
                </span>
              ) : (
                data.home.form.map((res, idx) => (
                  <span
                    key={idx}
                    className={`flex h-5 w-5 items-center justify-center rounded-[2px] font-mono-num text-[10px] font-extrabold ${formChipStyle(res)}`}
                  >
                    {res}
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="text-center font-display text-xl font-extrabold tracking-widest text-slate-400">
            VS
          </div>

          <div className="flex flex-col items-center gap-2 sm:items-end">
            <div className="flex items-center gap-2.5 sm:flex-row-reverse sm:text-right">
              <div className="rounded-full ring-1 ring-slate-900/20">
                <ClubBadge
                  id={data.away.id}
                  primary={data.away.primary}
                  secondary={data.away.secondary}
                  size="md"
                />
              </div>
              <div>
                <div className="text-[10px] font-bold tracking-widest text-slate-400">
                  VISITANTE
                </div>
                <div className="font-display text-base font-extrabold uppercase text-slate-900">
                  {data.away.name}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-1" aria-label={`Forma reciente ${data.away.name}`}>
              {data.away.form.length === 0 ? (
                <span className="rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-600">
                  Sin partidos previos
                </span>
              ) : (
                data.away.form.map((res, idx) => (
                  <span
                    key={idx}
                    className={`flex h-5 w-5 items-center justify-center rounded-[2px] font-mono-num text-[10px] font-extrabold ${formChipStyle(res)}`}
                  >
                    {res}
                  </span>
                ))
              )}
            </div>
          </div>
        </div>

        {/* 4 Dual-Direction Comparison Bars */}
        <div className="space-y-4">
          <ComparisonBarRow
            label="VALOR DE PLANTILLA"
            leftText={`${data.home.squadValueMillions} M€`}
            rightText={`${data.away.squadValueMillions} M€`}
            leftVal={data.home.squadValueMillions}
            rightVal={data.away.squadValueMillions}
            leftColor={homeColor}
            rightColor={awayColor}
          />
          <ComparisonBarRow
            label="EDAD MEDIA DEL XI"
            leftText={`${data.home.averageXiAge.toFixed(1)}`}
            rightText={`${data.away.averageXiAge.toFixed(1)}`}
            leftVal={data.home.averageXiAge}
            rightVal={data.away.averageXiAge}
            leftColor="#1d4ed8"
            rightColor="#0f766e"
          />
          <ComparisonBarRow
            label="GOLES ÚLT. 5 PARTIDOS"
            leftText={`${data.home.goalsLast5}`}
            rightText={`${data.away.goalsLast5}`}
            leftVal={data.home.goalsLast5}
            rightVal={data.away.goalsLast5}
            leftColor={homeColor}
            rightColor={awayColor}
          />
          <ComparisonBarRow
            label="GOLES POR PARTIDO"
            leftText={`${data.home.goalsPerMatch.toFixed(1)}`}
            rightText={`${data.away.goalsPerMatch.toFixed(1)}`}
            leftVal={data.home.goalsPerMatch}
            rightVal={data.away.goalsPerMatch}
            leftColor="#0284c7"
            rightColor="#059669"
          />
        </div>
      </div>
    </motion.section>
  );
}

export function PreMatchBroadcastIntro({
  data,
  onComplete,
}: PreMatchBroadcastIntroProps) {
  const [stage, setStage] = useState<BroadcastStage>('home');
  const [revealedLine, setRevealedLine] = useState<number>(1);
  const [autoPlay, setAutoPlay] = useState<boolean>(true);

  useEffect(() => {
    setRevealedLine(1);
    if (stage === 'form') return;
    const t1 = window.setTimeout(() => setRevealedLine(2), LINE_STEP_MS);
    const t2 = window.setTimeout(() => setRevealedLine(3), LINE_STEP_MS * 2);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [stage]);

  useEffect(() => {
    if (!autoPlay) return;
    const timer = window.setTimeout(() => {
      if (stage === 'home') {
        setStage('away');
      } else if (stage === 'away') {
        setStage('form');
      } else {
        onComplete();
      }
    }, STAGE_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [stage, autoPlay, onComplete]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onComplete();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onComplete]);

  const selectStage = (next: BroadcastStage) => {
    setAutoPlay(false);
    setStage(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between overflow-y-auto px-4 py-5 sm:px-8"
      style={{
        background:
          'radial-gradient(circle at 50% 35%, #193472 0%, #0d1c42 58%, #071026 100%)',
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Presentación previa del partido"
    >
      {/* Subtle geometric broadcast wing accents */}
      <div
        className="pointer-events-none fixed left-4 top-1/2 hidden -translate-y-1/2 opacity-20 lg:block"
        aria-hidden="true"
      >
        <div className="h-28 w-28 rotate-45 border border-sky-300/60" />
      </div>
      <div
        className="pointer-events-none fixed right-4 top-1/2 hidden -translate-y-1/2 opacity-20 lg:block"
        aria-hidden="true"
      >
        <div className="h-28 w-28 rotate-45 border border-sky-300/60" />
      </div>

      {/* Top Broadcast Header */}
      <div className="relative z-10 mx-auto flex w-full max-w-[920px] items-center justify-between gap-2 text-[10px] sm:text-xs text-sky-200/90">
        <div className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap rounded border border-sky-400/25 bg-[#0a1634]/75 px-2.5 py-1 font-bold tracking-wider sm:tracking-widest uppercase">
          <Shield className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span className="truncate">{data.competitionLabel}</span>
        </div>
        <div className="hidden font-display text-xs font-bold tracking-[0.18em] text-white/80 sm:block">
          {data.matchSubtitle}
        </div>
        <button
          type="button"
          onClick={onComplete}
          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded bg-emerald-500 px-3 py-1.5 text-[11px] sm:px-3.5 sm:text-xs font-extrabold tracking-wide text-slate-950 shadow hover:bg-emerald-400"
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          <span>COMENZAR PARTIDO</span>
        </button>
      </div>

      {/* Center Stage Card */}
      <div className="relative z-10 my-4 flex flex-1 items-center justify-center">
        {stage === 'home' && (
          <LineupSlide
            team={data.home}
            sideLabel="ALINEACIÓN LOCAL"
            revealedLine={revealedLine}
          />
        )}
        {stage === 'away' && (
          <LineupSlide
            team={data.away}
            sideLabel="ALINEACIÓN RIVAL"
            revealedLine={revealedLine}
          />
        )}
        {stage === 'form' && <FormComparisonSlide data={data} />}
      </div>

      {/* Bottom Broadcast Stepper Pills */}
      <div className="relative z-10 mx-auto flex flex-wrap items-center justify-center gap-1.5 rounded-md border border-white/15 bg-[#0a1634]/90 p-1.5 shadow-xl">
        <button
          type="button"
          onClick={onComplete}
          className="cursor-pointer rounded px-3 py-1.5 text-[11px] font-extrabold tracking-wider text-slate-300 transition hover:bg-white/10 hover:text-white"
        >
          INICIO
        </button>
        <button
          type="button"
          onClick={() => selectStage('home')}
          className={`cursor-pointer rounded px-3.5 py-1.5 text-[11px] font-extrabold tracking-wider transition ${
            stage === 'home'
              ? 'bg-sky-500 text-white shadow'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          NUESTRO XI
        </button>
        <button
          type="button"
          onClick={() => selectStage('away')}
          className={`cursor-pointer rounded px-3.5 py-1.5 text-[11px] font-extrabold tracking-wider transition ${
            stage === 'away'
              ? 'bg-sky-500 text-white shadow'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          RIVAL
        </button>
        <button
          type="button"
          onClick={() => selectStage('form')}
          className={`cursor-pointer rounded px-3.5 py-1.5 text-[11px] font-extrabold tracking-wider transition ${
            stage === 'form'
              ? 'bg-sky-500 text-white shadow'
              : 'text-slate-300 hover:bg-white/10 hover:text-white'
          }`}
        >
          FORMA
        </button>
      </div>
    </div>
  );
}
