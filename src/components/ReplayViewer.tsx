import { useEffect, useRef, useState } from 'react';
import type { ReplayClip, ReplayFrame } from '../engine/replay/ReplayRecorder';
import { interpolateReplay } from '../engine/replay/ReplayRecorder';

export interface ReplayViewerProps {
  homeId?: string;
  awayId?: string;
  clip: ReplayClip;
  clips?: readonly ReplayClip[];
  onSelectClip?: (clip: ReplayClip) => void;
  onClose: () => void;
  canvasWidth?: number;
  canvasHeight?: number;
  projectPoint?: (x: number, y: number, z?: number) => { x: number; y: number };
  renderOriginal?: (ctx: CanvasRenderingContext2D, frame: ReplayFrame) => void;
}

export function ReplayViewer({
  homeId = 'LOC',
  awayId = 'VIS',
  clip,
  clips,
  onSelectClip,
  onClose,
  canvasWidth = 1050,
  canvasHeight = 680,
  projectPoint,
  renderOriginal,
}: ReplayViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const first = clip.frames[0]?.time ?? 0;
  const last = clip.frames[clip.frames.length - 1]?.time ?? first;

  const [time, setTime] = useState(first);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [ballTrail, setBallTrail] = useState(true);
  const [playerTrails, setPlayerTrails] = useState(false);

  useEffect(() => {
    setTime(first);
    setPlaying(true);
  }, [clip, first]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let previous = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, (now - previous) / 1000);
      previous = now;
      setTime((current) => {
        const next = current + dt * speed;
        if (next >= last) {
          setPlaying(false);
          return last;
        }
        return next;
      });
      raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, last]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const frame = interpolateReplay(clip, time);
    if (!canvas || !ctx || !frame) return;

    const w = canvas.width;
    const h = canvas.height;
    const scaleX = w / 105;
    const scaleY = h / 68;
    const mapPoint = (x: number, y: number, z = 0) => {
      if (projectPoint) return projectPoint(x, y, z);
      return { x: x * scaleX, y: y * scaleY - z * 4 };
    };

    ctx.clearRect(0, 0, w, h);

    if (renderOriginal) {
      ctx.save();
      renderOriginal(ctx, frame);
      ctx.restore();
    } else {
      ctx.fillStyle = '#185239';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 14; i++) {
        if (i % 2 === 0) {
          ctx.fillStyle = '#ffffff08';
          ctx.fillRect((i * w) / 14, 0, w / 14, h);
        }
      }
      ctx.strokeStyle = '#e3ffebaa';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 9.15 * scaleX, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(0, 13.84 * scaleY, 16.5 * scaleX, 40.32 * scaleY);
      ctx.strokeRect(88.5 * scaleX, 13.84 * scaleY, 16.5 * scaleX, 40.32 * scaleY);

      for (const player of frame.players) {
        const pt = mapPoint(player.x, player.y, 0);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
        ctx.fillStyle = player.keeper ? '#efbf48' : player.team === 0 ? '#dd3656' : '#3789ec';
        ctx.fill();
        ctx.strokeStyle = '#101c31';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10px Arial';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(player.number), pt.x, pt.y);
      }

      const bGround = mapPoint(frame.ball.x, frame.ball.y, 0);
      const bAir = mapPoint(frame.ball.x, frame.ball.y, frame.ball.z);
      ctx.beginPath();
      ctx.ellipse(bGround.x, bGround.y, 5, 3, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#00000055';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(bAir.x, bAir.y, 4.5 + Math.min(2, frame.ball.z), 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#182035';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    const previousFrames = clip.frames.filter(
      (sample) => sample.time <= time && sample.time >= time - 2
    );

    if (ballTrail) {
      ctx.beginPath();
      let previousBall: ReplayFrame['ball'] | undefined;
      for (const sample of previousFrames) {
        const pt = mapPoint(sample.ball.x, sample.ball.y, sample.ball.z);
        if (
          !previousBall ||
          Math.hypot(sample.ball.x - previousBall.x, sample.ball.y - previousBall.y) > 5
        ) {
          ctx.moveTo(pt.x, pt.y);
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
        previousBall = sample.ball;
      }
      ctx.strokeStyle = '#ffe395cc';
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }

    if (playerTrails) {
      for (const player of frame.players) {
        ctx.beginPath();
        let started = false;
        let prevPos: { x: number; y: number } | undefined;
        for (const sample of previousFrames) {
          const position = sample.players.find((p) => p.id === player.id);
          if (!position) {
            started = false;
            prevPos = undefined;
            continue;
          }
          const pt = mapPoint(position.x, position.y, 0);
          if (!started || (prevPos && Math.hypot(position.x - prevPos.x, position.y - prevPos.y) > 4)) {
            ctx.moveTo(pt.x, pt.y);
            started = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
          prevPos = position;
        }
        ctx.strokeStyle = player.team === 0 ? '#ff7894a8' : '#7fbdffa8';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }, [clip, time, ballTrail, playerTrails, projectPoint, renderOriginal]);

  function togglePlayback() {
    if (time >= last) {
      setTime(first);
      setPlaying(true);
      return;
    }
    setPlaying((value) => !value);
  }

  const currentFrame = interpolateReplay(clip, time);
  const clockSec = Math.floor(clip.matchTime);
  const clockLabel = `${String(Math.floor(clockSec / 60)).padStart(2, '0')}:${String(clockSec % 60).padStart(2, '0')}`;

  return (
    <section
      role="dialog"
      aria-label={`Repetición: ${clip.label}`}
      className="w-full max-w-5xl rounded-xl border border-white/15 bg-[#0c1524] p-4 text-[#eef5ff] shadow-2xl"
    >
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <strong className="text-sm tracking-wider text-white sm:text-base">
            REPETICIÓN · {clip.label.toUpperCase()}
          </strong>
          <span className="rounded bg-[#db2745] px-2 py-0.5 text-xs font-bold tabular-nums text-white">
            {clockLabel}
          </span>
          {currentFrame && (
            <span className="rounded bg-[#252e40] px-2 py-0.5 text-xs font-bold tabular-nums text-[#dfe9f8]">
              {homeId} {currentFrame.score[0]} - {currentFrame.score[1]} {awayId}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded border border-white/15 bg-[#1c2739] px-3 py-1.5 text-xs font-semibold text-[#d7e1ef] hover:bg-[#36445f]"
        >
          Cerrar ✕
        </button>
      </header>

      {clips && clips.length > 1 && onSelectClip && (
        <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
          {clips.map((item) => {
            const sec = Math.floor(item.matchTime);
            const mm = `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;
            const active = item.id === clip.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectClip(item)}
                className={`shrink-0 cursor-pointer rounded border px-2.5 py-1 text-xs font-semibold ${
                  active
                    ? 'border-[#ef3859] bg-[#db2745] text-white'
                    : 'border-white/10 bg-[#152134] text-[#b9c8dc] hover:bg-[#23344f]'
                }`}
              >
                {mm} · {item.label}
              </button>
            );
          })}
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        className="block w-full rounded-lg border border-white/10 bg-[#08120c]"
      />

      <input
        type="range"
        aria-label="Línea de tiempo de la repetición"
        min={first}
        max={Math.max(first + 0.01, last)}
        step={0.01}
        value={time}
        onChange={(event) => {
          setPlaying(false);
          setTime(Number(event.target.value));
        }}
        className="mt-3 w-full cursor-pointer accent-[#db2745]"
      />

      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-label="Ir al inicio"
          onClick={() => {
            setPlaying(false);
            setTime(first);
          }}
          className="cursor-pointer rounded border border-white/10 bg-[#1e3048] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c4464]"
        >
          ⏮
        </button>

        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setTime((value) => Math.max(first, value - 1));
          }}
          className="cursor-pointer rounded border border-white/10 bg-[#1e3048] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c4464]"
        >
          −1 s
        </button>

        <button
          type="button"
          onClick={togglePlayback}
          className="cursor-pointer rounded border border-white/10 bg-[#db2745] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#ed3756]"
        >
          {playing ? 'Ⅱ Pausa' : '▶ Reproducir'}
        </button>

        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setTime((value) => Math.min(last, value + 1));
          }}
          className="cursor-pointer rounded border border-white/10 bg-[#1e3048] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#2c4464]"
        >
          +1 s
        </button>

        {[0.25, 0.5, 1, 2, 4].map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setSpeed(value)}
            className={`cursor-pointer rounded border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-white ${
              speed === value ? 'bg-[#236c58]' : 'bg-[#1e3048] hover:bg-[#2c4464]'
            }`}
          >
            {value}×
          </button>
        ))}

        <span className="ml-auto text-xs font-semibold tabular-nums text-[#b8c7dc]">
          {(time - first).toFixed(2)} / {(last - first).toFixed(2)} s
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-5 text-xs text-[#d0dcf0]">
        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={ballTrail}
            onChange={(event) => setBallTrail(event.target.checked)}
            className="accent-[#ffe395]"
          />
          Trayectoria del balón
        </label>

        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={playerTrails}
            onChange={(event) => setPlayerTrails(event.target.checked)}
            className="accent-[#7fbdff]"
          />
          Movimientos de las chapas
        </label>
      </div>
    </section>
  );
}
