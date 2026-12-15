import type { Philosophy } from '../engine/ai/TacticalCoach';

export interface Club {
  id: string;
  name: string;
  division: 1 | 2;
  primary: string;
  secondary: string;
  style: Philosophy;
  formation: string;
}

type ClubRow = [string, string, string, string, Philosophy, string];

const FIRST: ClubRow[] = [
  ['MAD', 'Real Madrid', '#eeeeff', '#7659bd', 'balanced', '4-3-3'],
  ['BCN', 'FC Barcelona', '#294eaa', '#b12649', 'possession', '4-3-3'],
  ['ATM', 'Atlético de Madrid', '#e33249', '#203a70', 'counter', '5-4-1'],
  ['BET', 'Real Betis', '#19a779', '#ffffff', 'combination', '4-3-3'],
  ['SEV', 'Sevilla FC', '#ffffff', '#d92745', 'balanced', '4-3-3'],
  ['RSO', 'Real Sociedad', '#297ac4', '#ffffff', 'possession', '4-3-3'],
  ['ATH', 'Athletic Club', '#e53347', '#ffffff', 'highPress', '4-3-3'],
  ['VIL', 'Villarreal CF', '#f5d52e', '#254c8b', 'combination', '4-3-3'],
  ['ALA', 'Deportivo Alavés', '#2772c8', '#ffffff', 'physical', '4-1-4-1'],
  ['RAC', 'Racing de Santander', '#23966c', '#ffffff', 'wide', '4-3-3'],
  ['OSA', 'CA Osasuna', '#bb2842', '#172b4a', 'physical', '4-1-4-1'],
  ['DEP', 'RC Deportivo', '#397ec9', '#ffffff', 'balanced', '4-3-3'],
  ['RAY', 'Rayo Vallecano', '#ffffff', '#dc2441', 'highPress', '4-3-3'],
  ['ESP', 'RCD Espanyol', '#397ade', '#ffffff', 'counter', '4-1-4-1'],
  ['VAL', 'Valencia CF', '#ffffff', '#f18b24', 'counter', '4-3-3'],
  ['CEL', 'Celta', '#91d1f4', '#ffffff', 'combination', '3-4-3'],
  ['LEV', 'Levante UD', '#324878', '#b62a45', 'direct', '4-3-3'],
  ['GET', 'Getafe CF', '#2355ae', '#ffffff', 'physical', '5-4-1'],
  ['ELC', 'Elche CF', '#ffffff', '#268957', 'possession', '4-3-3'],
  ['MGA', 'Málaga CF', '#72bfef', '#ffffff', 'wide', '4-3-3'],
];

const SECOND: ClubRow[] = [
  ['CEU', 'AD Ceuta FC', '#ffffff', '#161e2d', 'balanced', '4-3-3'],
  ['ALB', 'Albacete BP', '#ffffff', '#ae2844', 'counter', '4-1-4-1'],
  ['BUR', 'Burgos CF', '#222936', '#ffffff', 'lowBlock', '5-4-1'],
  ['CAD', 'Cádiz CF', '#f9dc36', '#204c9b', 'counter', '4-1-4-1'],
  ['CAS', 'CD Castellón', '#242a33', '#ffffff', 'highPress', '4-3-3'],
  ['ELD', 'CD Eldense', '#22488d', '#c92a45', 'physical', '4-1-4-1'],
  ['LEG', 'CD Leganés', '#2c6ac0', '#ffffff', 'balanced', '4-3-3'],
  ['TEN', 'CD Tenerife', '#ffffff', '#275bc0', 'wide', '4-3-3'],
  ['SAB', 'CE Sabadell', '#2d75cb', '#ffffff', 'counter', '4-1-4-1'],
  ['CEF', 'Celta Fortuna', '#88caef', '#ffffff', 'combination', '4-3-3'],
  ['COR', 'Córdoba CF', '#26976b', '#ffffff', 'possession', '4-3-3'],
  ['AND', 'FC Andorra', '#304fa9', '#f4cf36', 'possession', '4-3-3'],
  ['GIR', 'Girona FC', '#dc3448', '#ffffff', 'possession', '4-3-3'],
  ['GRA', 'Granada CF', '#e53750', '#ffffff', 'direct', '4-3-3'],
  ['RSB', 'Real Sociedad B', '#267acc', '#ffffff', 'combination', '4-3-3'],
  ['MLL', 'RCD Mallorca', '#d52a43', '#171f2b', 'physical', '5-4-1'],
  ['OVI', 'Real Oviedo', '#2655aa', '#ffffff', 'balanced', '4-3-3'],
  ['SPO', 'Real Sporting', '#df344b', '#ffffff', 'wide', '4-3-3'],
  ['VLL', 'Real Valladolid', '#8852bd', '#ffffff', 'balanced', '4-3-3'],
  ['EIB', 'SD Eibar', '#2b4e94', '#b63450', 'highPress', '4-1-4-1'],
  ['ALM', 'UD Almería', '#eb354d', '#ffffff', 'direct', '4-3-3'],
  ['LPA', 'UD Las Palmas', '#f5db33', '#2455ad', 'possession', '4-3-3'],
];

function createClubs(rows: ClubRow[], division: 1 | 2): Club[] {
  return rows.map(([id, name, primary, secondary, style, formation]) => ({
    id,
    name,
    primary,
    secondary,
    style,
    formation,
    division,
  }));
}

export const CLUBS: Club[] = [...createClubs(FIRST, 1), ...createClubs(SECOND, 2)];

export function getClub(id: string): Club {
  const club = CLUBS.find((item) => item.id === id);
  if (!club) {
    throw new Error('Club desconocido: ' + id);
  }
  return club;
}
