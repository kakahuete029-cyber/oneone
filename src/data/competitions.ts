export type CompetitionId = 'PD1' | 'PD2' | 'COPA' | 'EURO';

export interface CompetitionSpec {
  id: CompetitionId;
  name: string;
  shortName: string;
  kind: 'league' | 'cup';
  division?: 1 | 2;
  teamCount: number;
  promotionSpots: number;
  relegationSpots: number;
  prizeWinner: number;
  prizeParticipant: number;
}

export const COMPETITIONS: Record<CompetitionId, CompetitionSpec> = {
  PD1: {
    id: 'PD1',
    name: 'Primera División',
    shortName: '1ª División',
    kind: 'league',
    division: 1,
    teamCount: 20,
    promotionSpots: 0,
    relegationSpots: 3,
    prizeWinner: 45_000_000,
    prizeParticipant: 12_000_000,
  },
  PD2: {
    id: 'PD2',
    name: 'Segunda División',
    shortName: '2ª División',
    kind: 'league',
    division: 2,
    teamCount: 22,
    promotionSpots: 3,
    relegationSpots: 0,
    prizeWinner: 9_000_000,
    prizeParticipant: 2_800_000,
  },
  COPA: {
    id: 'COPA',
    name: 'Copa del Rey',
    shortName: 'Copa',
    kind: 'cup',
    teamCount: 42,
    promotionSpots: 0,
    relegationSpots: 0,
    prizeWinner: 12_000_000,
    prizeParticipant: 450_000,
  },
  EURO: {
    id: 'EURO',
    name: 'Copa Continental',
    shortName: 'Continental',
    kind: 'cup',
    teamCount: 8,
    promotionSpots: 0,
    relegationSpots: 0,
    prizeWinner: 28_000_000,
    prizeParticipant: 5_000_000,
  },
};
