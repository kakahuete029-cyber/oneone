import { clamp } from '../../sim/math';
import { FORMATIONS } from '../../sim/physics';
import { ROLE_LABELS } from '../../sim/tacticalRoles';
import type { IndividualTactic, TacticalRole } from '../../sim/types';
import type { TacticalSettings } from './TacticalCoach';

export type TacticalOptionCategory = 'team' | 'pressing' | 'attack' | 'individual';

export interface TacticalEvaluationContext {
  minute: number;
  scoreDiff: number;
  possessionShare: number;
  fatigue: number;
  wingThreat: number;
  centerThreat: number;
}

export interface TacticalOptionSpec<K extends keyof TacticalSettings = keyof TacticalSettings> {
  id: K;
  label: string;
  category: TacticalOptionCategory;
  valueType: 'range' | 'enum' | 'boolean';
  min?: number;
  max?: number;
  allowedValues?: readonly string[];
  restrictions: string[];
  engineEffects: string;
  favorableSituations: string[];
  unfavorableSituations: string[];
  physicalCost: 'low' | 'medium' | 'high';
  compatibilities: string[];
  aiSuggestedValue: (ctx: TacticalEvaluationContext, current: TacticalSettings[K]) => TacticalSettings[K];
}

export const TACTICAL_FORMATIONS = Object.keys(FORMATIONS);

export const TACTICAL_REGISTRY: TacticalOptionSpec[] = [
  {
    id: 'mentality',
    label: 'Mentalidad',
    category: 'team',
    valueType: 'range',
    min: -1,
    max: 1,
    restrictions: ['Entero entre -1 (Defensiva), 0 (Equilibrada) y 1 (Ofensiva)'],
    engineEffects: 'Desplaza líneas ofensivas y defensivas ±3 m en fase de ataque/defensa.',
    favorableSituations: ['Desventaja en el marcador (+1)', 'Ventaja corta tras min 70 (-1)'],
    unfavorableSituations: ['Equipo fatigado con espacios a la espalda'],
    physicalCost: 'medium',
    compatibilities: ['height', 'pressure', 'counter'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 55) return 1;
      if (ctx.scoreDiff > 0 && ctx.minute >= 72) return -1;
      return 0;
    },
  },
  {
    id: 'tempo',
    label: 'Ritmo de circulación',
    category: 'team',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Reduce el tiempo de espera antes de pasar o conducir y acelera transiciones.',
    favorableSituations: ['Contraataques rápidos', 'Necesidad de remontar'],
    unfavorableSituations: ['Final de partido protegiendo ventaja', 'Fatiga alta'],
    physicalCost: 'high',
    compatibilities: ['passing', 'counter'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 75) return 88;
      if (ctx.scoreDiff > 0 && ctx.minute >= 72) return 42;
      if (ctx.fatigue > 0.38) return 48;
      return 58;
    },
  },
  {
    id: 'width',
    label: 'Amplitud ofensiva',
    category: 'attack',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Expande o comprime las coordenadas Y objetivo de los jugadores abiertos.',
    favorableSituations: ['Rival acumulado por el centro', 'Ataque por bandas'],
    unfavorableSituations: ['Amenaza rival por el pasillo central (>55%)'],
    physicalCost: 'medium',
    compatibilities: ['wings', 'crosses'],
    aiSuggestedValue: (ctx) => {
      if (ctx.centerThreat > 0.55) return 45;
      if (ctx.wingThreat > 0.65) return 68;
      return 60;
    },
  },
  {
    id: 'height',
    label: 'Altura del bloque',
    category: 'team',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Adelanta o retrasa la posición base media del bloque colectivo.',
    favorableSituations: ['Presión en campo contrario', 'Dominio territorial'],
    unfavorableSituations: ['Delanteros rivales rápidos al espacio'],
    physicalCost: 'high',
    compatibilities: ['defensiveLine', 'pressure'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 60) return 75;
      if (ctx.scoreDiff > 0 && ctx.minute >= 70) return 32;
      return 52;
    },
  },
  {
    id: 'pressure',
    label: 'Intensidad de presión',
    category: 'pressing',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Aumenta la agresividad del acosador y del segundo marcador.',
    favorableSituations: ['Necesidad de recuperar balón rápido', 'Baja fatiga (<32%)'],
    unfavorableSituations: ['Fatiga acumulada >36%'],
    physicalCost: 'high',
    compatibilities: ['pressureZone', 'counterpress', 'doubleMark'],
    aiSuggestedValue: (ctx) => {
      if (ctx.fatigue > 0.36) return ctx.scoreDiff < 0 && ctx.minute > 78 ? 72 : 50;
      if (ctx.scoreDiff < 0 && ctx.minute > 55) return 84;
      if (ctx.scoreDiff > 0 && ctx.minute > 72) return 44;
      return 58;
    },
  },
  {
    id: 'defensiveLine',
    label: 'Línea defensiva',
    category: 'pressing',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Controla el escalón del fuera de juego y el papel del portero líbero.',
    favorableSituations: ['Bloque alto (>=65 activa portero líbero)'],
    unfavorableSituations: ['Defensa de resultado al final del partido'],
    physicalCost: 'medium',
    compatibilities: ['height', 'pressure'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 75) return 78;
      if (ctx.scoreDiff > 0 && ctx.minute >= 72) return 32;
      return 50;
    },
  },
  {
    id: 'possession',
    label: 'Preferencia de posesión',
    category: 'attack',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Pondera la elección entre pase seguro (+(cfg-50)*0.055) o conducción vertical.',
    favorableSituations: ['Control del ritmo con ventaja', 'Juego asociativo'],
    unfavorableSituations: ['Urgencia extrema de gol en últimos minutos'],
    physicalCost: 'low',
    compatibilities: ['passing', 'build'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 80) return 38;
      if (ctx.possessionShare > 0.54 && ctx.scoreDiff >= 0) return 80;
      return 55;
    },
  },
  {
    id: 'crosses',
    label: 'Frecuencia de centros',
    category: 'attack',
    valueType: 'range',
    min: 0,
    max: 100,
    restrictions: ['Valor numérico 0..100'],
    engineEffects: 'Aumenta los envíos laterales al área desde posiciones exteriores.',
    favorableSituations: ['Delantero referencia en área', 'Ataque a bloque bajo'],
    unfavorableSituations: ['Equipo sin rematadores o control posicional'],
    physicalCost: 'low',
    compatibilities: ['width', 'wings'],
    aiSuggestedValue: (ctx) => (ctx.scoreDiff < 0 && ctx.minute >= 75 ? 82 : 52),
  },
  {
    id: 'passing',
    label: 'Tipo de pase',
    category: 'attack',
    valueType: 'enum',
    allowedValues: ['short', 'mixed', 'direct'],
    restrictions: ['Debe ser short, mixed o direct'],
    engineEffects: 'Ajusta el alcance objetivo y verticalidad del algoritmo predictivo de pase.',
    favorableSituations: ['short: dominio de balón', 'direct: transiciones o urgencia'],
    unfavorableSituations: ['direct con equipo partido sin apoyos largos'],
    physicalCost: 'low',
    compatibilities: ['tempo', 'possession'],
    aiSuggestedValue: (ctx) => {
      if (ctx.scoreDiff < 0 && ctx.minute >= 80) return 'direct';
      if (ctx.scoreDiff > 0 && ctx.minute >= 72) return 'short';
      return 'mixed';
    },
  },
  {
    id: 'marking',
    label: 'Tipo de marcaje',
    category: 'pressing',
    valueType: 'enum',
    allowedValues: ['zonal', 'individual'],
    restrictions: ['zonal o individual'],
    engineEffects: 'En modo individual, defensas y medios fijan rivales cercanos en zona activa.',
    favorableSituations: ['Presión intensa sobre creadores rivales'],
    unfavorableSituations: ['Bloque cansado frente a cambios de orientación'],
    physicalCost: 'high',
    compatibilities: ['pressure', 'doubleMark'],
    aiSuggestedValue: (ctx) => (ctx.scoreDiff < 0 && ctx.minute >= 70 && ctx.fatigue < 0.38 ? 'individual' : 'zonal'),
  },
  {
    id: 'pressureZone',
    label: 'Zona de presión',
    category: 'pressing',
    valueType: 'enum',
    allowedValues: ['all', 'own', 'middle', 'wide'],
    restrictions: ['all, own, middle o wide'],
    engineEffects: 'Restringe dónde saltan los jugadores a presionar al poseedor rival.',
    favorableSituations: ['wide ante ataques por banda', 'middle ante embudo interior'],
    unfavorableSituations: ['all cuando la fatiga supera el 36%'],
    physicalCost: 'medium',
    compatibilities: ['pressure', 'doubleMark'],
    aiSuggestedValue: (ctx) => {
      if (ctx.wingThreat > 0.68) return 'wide';
      if (ctx.centerThreat > 0.55) return 'middle';
      if (ctx.scoreDiff > 0 && ctx.minute >= 72) return 'own';
      return 'all';
    },
  },
  {
    id: 'doubleMark',
    label: 'Doble marcaje / 2 contra 1',
    category: 'pressing',
    valueType: 'boolean',
    restrictions: ['Booleano'],
    engineEffects: 'Acerca al segundo defensor a 2.3m del poseedor si la presión >= 60 y hay energía.',
    favorableSituations: ['Neutralizar bandas o estrellas rivales'],
    unfavorableSituations: ['Deja hombres libres en el lado débil si hay fatiga'],
    physicalCost: 'high',
    compatibilities: ['pressure', 'pressureZone'],
    aiSuggestedValue: (ctx) => ctx.wingThreat > 0.68 || ctx.centerThreat > 0.55 || (ctx.scoreDiff > 0 && ctx.minute >= 75),
  },
];

export function validateTacticalSettings(settings: TacticalSettings): TacticalSettings {
  return {
    ...settings,
    mentality: Math.round(clamp(settings.mentality, -1, 1)) as -1 | 0 | 1,
    tempo: Math.round(clamp(settings.tempo, 0, 100)),
    width: Math.round(clamp(settings.width, 0, 100)),
    height: Math.round(clamp(settings.height, 0, 100)),
    pressure: Math.round(clamp(settings.pressure, 0, 100)),
    defensiveLine: Math.round(clamp(settings.defensiveLine, 0, 100)),
    possession: Math.round(clamp(settings.possession, 0, 100)),
    crosses: Math.round(clamp(settings.crosses, 0, 100)),
    style: ['balanced', 'possession', 'direct', 'wide'].includes(settings.style)
      ? settings.style
      : 'balanced',
    passing: ['mixed', 'short', 'direct'].includes(settings.passing) ? settings.passing : 'mixed',
    marking: ['zonal', 'individual'].includes(settings.marking) ? settings.marking : 'zonal',
    pressureZone: ['all', 'own', 'middle', 'wide'].includes(settings.pressureZone)
      ? settings.pressureZone
      : 'all',
    build: Boolean(settings.build),
    counter: Boolean(settings.counter),
    wings: Boolean(settings.wings),
    counterpress: Boolean(settings.counterpress),
    doubleMark: Boolean(settings.doubleMark),
  };
}

export function validateIndividualTactic(tactic: IndividualTactic): IndividualTactic {
  const validRole = Object.prototype.hasOwnProperty.call(ROLE_LABELS, tactic.role)
    ? tactic.role
    : ('central' as TacticalRole);
  const validDuty = ['defend', 'support', 'attack'].includes(tactic.duty) ? tactic.duty : 'support';
  return {
    role: validRole,
    duty: validDuty,
    anchorX: clamp(tactic.anchorX, 1, 104),
    anchorY: clamp(tactic.anchorY, 1, 67),
    freedom: clamp(tactic.freedom, 0, 1),
    passingRisk: clamp(tactic.passingRisk, 0, 1),
    forwardRuns: clamp(tactic.forwardRuns, 0, 1),
  };
}

export function evaluateRegisteredTactics(
  ctx: TacticalEvaluationContext,
  base: TacticalSettings
): TacticalSettings {
  const next = { ...base };
  for (const spec of TACTICAL_REGISTRY) {
    const key = spec.id;
    (next as Record<string, unknown>)[key] = spec.aiSuggestedValue(ctx, next[key]);
  }
  return validateTacticalSettings(next);
}
