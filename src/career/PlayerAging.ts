import { positionGroupOf, type PositionGroup, type PersistentPlayer } from '../data/players';

export type AgePhase =
  | 'Formación juvenil'
  | 'Crecimiento acelerado'
  | 'Consolidación'
  | 'Madurez deportiva'
  | 'Máximo rendimiento'
  | 'Posible descenso físico'
  | 'Descenso progresivo'
  | 'Veterano'
  | 'Retirada probable';

export function calculateAge(birthDate: string, currentDate: string): number {
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [cy, cm, cd] = currentDate.split('-').map(Number);
  let age = cy - by;
  if (cm < bm || (cm === bm && cd < bd)) {
    age--;
  }
  return Math.max(14, age);
}

export function describeAgePhase(age: number): AgePhase {
  if (age <= 17) return 'Formación juvenil';
  if (age <= 20) return 'Crecimiento acelerado';
  if (age <= 23) return 'Consolidación';
  if (age <= 26) return 'Madurez deportiva';
  if (age <= 29) return 'Máximo rendimiento';
  if (age <= 32) return 'Posible descenso físico';
  if (age <= 35) return 'Descenso progresivo';
  if (age <= 39) return 'Veterano';
  return 'Retirada probable';
}

export function positionPeakProfile(group: PositionGroup): {
  peakStart: number;
  peakEnd: number;
  physicalDecayStart: number;
  retirementAge: number;
} {
  switch (group) {
    case 'GK':
      return { peakStart: 26, peakEnd: 34, physicalDecayStart: 35, retirementAge: 40 };
    case 'WING':
      return { peakStart: 22, peakEnd: 28, physicalDecayStart: 29, retirementAge: 35 };
    case 'FWD':
      return { peakStart: 24, peakEnd: 30, physicalDecayStart: 30, retirementAge: 36 };
    case 'MID':
      return { peakStart: 24, peakEnd: 31, physicalDecayStart: 31, retirementAge: 37 };
    case 'DEF':
      return { peakStart: 25, peakEnd: 32, physicalDecayStart: 32, retirementAge: 37 };
  }
}

export function ageGroupRate(player: PersistentPlayer, currentDate: string): {
  age: number;
  phase: AgePhase;
  growthBias: number;
  physicalDelta: number;
  mentalDelta: number;
} {
  const age = calculateAge(player.birthDate, currentDate);
  const group = positionGroupOf(player.primaryPosition);
  const profile = positionPeakProfile(group);
  const phase = describeAgePhase(age);

  const profFactor = 0.6 + (player.professionalism / 100) * 0.6;
  const genLongevity = player.genetics.longevity;

  if (age <= 17) {
    return { age, phase, growthBias: 1.45 * profFactor, physicalDelta: 1.2, mentalDelta: 0.7 };
  }
  if (age <= 20) {
    return { age, phase, growthBias: 1.65 * profFactor, physicalDelta: 1.0, mentalDelta: 0.9 };
  }
  if (age <= profile.peakStart) {
    return { age, phase, growthBias: 1.05 * profFactor, physicalDelta: 0.4, mentalDelta: 0.85 };
  }
  if (age <= profile.peakEnd) {
    return { age, phase, growthBias: 0.35 * profFactor, physicalDelta: 0, mentalDelta: 0.6 };
  }
  if (age <= profile.physicalDecayStart + 3) {
    const decay = -(group === 'GK' ? 0.35 : 0.95) / Math.max(0.65, genLongevity);
    return {
      age,
      phase,
      growthBias: -0.25,
      physicalDelta: decay,
      mentalDelta: 0.45, // Delanteros/medios veteranos mejoran colocación y decisión
    };
  }
  const steepDecay = -(group === 'GK' ? 0.9 : 1.75) / Math.max(0.6, genLongevity);
  return {
    age,
    phase,
    growthBias: -0.8,
    physicalDelta: steepDecay,
    mentalDelta: age >= 36 ? 0.1 : 0.3,
  };
}
