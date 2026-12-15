import { useState } from 'react';
import { CLUBS, getClub } from '../data/clubs';
import type { Difficulty } from '../engine/ai/TacticalCoach';
import { pickRandomWeather, WEATHER } from '../sim/atmosphere';
import type { WeatherType } from '../sim/atmosphere';
import type { MatchOptions } from '../sim/types';

export interface StartOptions extends MatchOptions {
  difficulty: Difficulty;
}

interface Props {
  onStart: (options: StartOptions) => void;
  onBack?: () => void;
}

export function StartMenu({ onStart, onBack }: Props) {
  const [division, setDivision] = useState<1 | 2>(1);
  const [homeId, setHomeId] = useState('MAD');
  const [awayId, setAwayId] = useState('BCN');
  const [difficulty, setDifficulty] = useState<Difficulty>('hard');
  const [weather, setWeather] = useState<WeatherType | 'random'>('random');
  const [dynamic, setDynamic] = useState(true);

  const home = getClub(homeId);
  const away = getClub(awayId);
  const available = CLUBS.filter((club) => club.division === division);

  function chooseClub(id: string) {
    if (id === awayId) {
      setAwayId(homeId);
    }
    setHomeId(id);
  }

  function begin() {
    if (homeId === awayId) return;

    const selectedWeather = weather === 'random' ? pickRandomWeather() : weather;

    onStart({
      homeId,
      awayId,
      homeName: home.name,
      awayName: away.name,
      difficulty,
      weather: selectedWeather,
      dynamicWeather: dynamic,
    });
  }

  return (
    <main className="oco-start">
      <header className="oco-start-header">
        <div>
          <div className="oco-eyebrow">FOOTBALL MANAGEMENT SIMULATOR</div>
          <h1>
            ONCE<span> CONTRA </span>ONCE
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="cursor-pointer rounded-lg border border-white/15 bg-[#15243A] px-3 py-2 text-xs font-bold text-[#EDF3FC] hover:bg-[#203650]"
            >
              ← Menú Principal
            </button>
          )}
          <div className="oco-season">ESPAÑA · 2026/27</div>
        </div>
      </header>

      <div className="oco-start-grid">
        <section className="oco-club-browser">
          <div className="oco-eyebrow">01 / ELIGE TU EQUIPO</div>
          <h2>Tu próximo banquillo</h2>

          <div className="oco-divisions">
            <button
              type="button"
              className={division === 1 ? 'selected' : ''}
              onClick={() => setDivision(1)}
            >
              Primera División
            </button>
            <button
              type="button"
              className={division === 2 ? 'selected' : ''}
              onClick={() => setDivision(2)}
            >
              Segunda División
            </button>
          </div>

          <div className="oco-club-list">
            {available.map((club) => (
              <button
                key={club.id}
                type="button"
                className={'oco-club-row ' + (homeId === club.id ? 'selected' : '')}
                onClick={() => chooseClub(club.id)}
              >
                <span
                  className="oco-badge"
                  style={{
                    background: `linear-gradient(135deg,${club.primary} 48%,${club.secondary} 49%)`,
                  }}
                />
                <span>{club.name}</span>
                <small>{club.formation}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="oco-match-setup">
          <div className="oco-eyebrow">02 / PREPARACIÓN DEL PARTIDO</div>

          <div className="oco-match-preview">
            <div>
              <div
                className="oco-large-badge"
                style={{
                  background: `linear-gradient(135deg,${home.primary} 48%,${home.secondary} 49%)`,
                }}
              />
              <strong>{home.id}</strong>
              <small>{home.name}</small>
            </div>

            <span>VS</span>

            <div>
              <div
                className="oco-large-badge"
                style={{
                  background: `linear-gradient(135deg,${away.primary} 48%,${away.secondary} 49%)`,
                }}
              />
              <strong>{away.id}</strong>
              <small>{away.name}</small>
            </div>
          </div>

          <label className="oco-option">
            Rival
            <select value={awayId} onChange={(e) => setAwayId(e.target.value)}>
              {CLUBS.filter((club) => club.id !== homeId).map((club) => (
                <option key={club.id} value={club.id}>
                  {club.name}
                </option>
              ))}
            </select>
          </label>

          <label className="oco-option">
            Entrenador rival
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as Difficulty)}
            >
              <option value="easy">Fácil</option>
              <option value="normal">Normal</option>
              <option value="hard">Difícil</option>
              <option value="expert">Experto</option>
            </select>
          </label>

          <label className="oco-option">
            Condiciones del partido
            <select
              value={weather}
              onChange={(e) => setWeather(e.target.value as WeatherType | 'random')}
            >
              <option value="random">Clima aleatorio</option>
              {Object.entries(WEATHER).map(([id, config]) => (
                <option key={id} value={id}>
                  {config.label}
                </option>
              ))}
            </select>
          </label>

          <label className="oco-checkbox">
            <input
              type="checkbox"
              checked={dynamic}
              onChange={(e) => setDynamic(e.target.checked)}
            />
            Climatología dinámica
          </label>

          <div className="oco-game-info">
            <span>11 contra 11</span>
            <span>Física 120 Hz</span>
            <span>IA adaptativa</span>
          </div>

          <button
            type="button"
            className="oco-play"
            disabled={homeId === awayId}
            onClick={begin}
          >
            COMENZAR PARTIDO →
          </button>
        </section>
      </div>
    </main>
  );
}
