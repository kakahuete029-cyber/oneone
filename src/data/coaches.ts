import { CLUBS } from './clubs';
import { createSeededRng } from './players';
import type { CoachProfile, Philosophy } from '../engine/ai/TacticalCoach';

export interface PersistentCoach extends CoachProfile {
  clubId: string | null;
  nationality: string;
  birthDate: string;
  reputation: number; // 1..100
  weeklyWage: number;
  trophies: number;
}

const COACH_FIRST = [
  'Xavi', 'Diego', 'Carlo', 'Imanol', 'Ernesto', 'Manuel', 'Marcelino', 'Míchel',
  'Jagoba', 'José', 'Quique', 'Eduardo', 'Rubén', 'Íñigo', 'Pepe', 'Luis',
  'Borja', 'Paco', 'Sergio', 'Vicente', 'Julián', 'Fran', 'Braulio', 'Eder',
];

const COACH_LAST = [
  'Alonso', 'Simeone', 'Soler', 'Alguacil', 'Valverde', 'Pellegrini', 'García', 'Sánchez',
  'Arrasate', 'Bordalás', 'Coudet', 'Giráldez', 'Baraja', 'Pérez', 'Mel', 'Carrión',
  'Jiménez', 'López', 'González', 'Moreno', 'Calero', 'Escribá', 'Sarabia', 'Hidalgo',
];

export function buildInitialCoaches(seed = 20260815, startYear = 2026): PersistentCoach[] {
  const rng = createSeededRng(seed + 777);
  return CLUBS.map((club, index) => {
    const first = COACH_FIRST[index % COACH_FIRST.length];
    const last = COACH_LAST[(index * 3 + Math.floor(rng() * 5)) % COACH_LAST.length];
    const age = 37 + Math.floor(rng() * 24);
    const rep = club.division === 1 ? 66 + Math.floor(rng() * 26) : 52 + Math.floor(rng() * 20);
    return {
      id: `coach-${club.id}`,
      clubId: club.id,
      name: `${first} ${last}`,
      nationality: 'España',
      birthDate: `${startYear - age}-04-12`,
      philosophy: club.style as Philosophy,
      preferredFormation: club.formation,
      intelligence: Number((0.62 + rep / 300).toFixed(2)),
      adaptability: Number((0.58 + rng() * 0.34).toFixed(2)),
      experience: Number((0.55 + (age - 35) / 70).toFixed(2)),
      aggression: Number((0.4 + rng() * 0.45).toFixed(2)),
      patience: Number((0.45 + rng() * 0.45).toFixed(2)),
      motivation: Number((0.6 + rng() * 0.32).toFixed(2)),
      reputation: rep,
      weeklyWage: rep * 450,
      trophies: rep > 82 ? Math.floor(rng() * 6) : Math.floor(rng() * 2),
    };
  });
}
