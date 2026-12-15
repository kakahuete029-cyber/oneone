import type { CompetitionId } from '../data/competitions';
import { distributeSeasonDates } from './CalendarEngine';
import type { CareerClub, CareerMatch, CareerState, LeagueTableRow } from './CareerState';
import { addNews } from './NewsEngine';

export function buildRoundRobinSchedule(
  clubIds: string[],
  competitionId: CompetitionId,
  season: number,
  roundDates: string[]
): CareerMatch[] {
  const n = clubIds.length;
  if (n % 2 !== 0) {
    throw new Error(`La competición ${competitionId} requiere número par de clubes.`);
  }

  const fixed = clubIds[0];
  const rotating = clubIds.slice(1);
  const firstHalf: CareerMatch[] = [];
  const secondHalf: CareerMatch[] = [];
  const totalRounds = n - 1;

  for (let round = 0; round < totalRounds; round++) {
    const order = [fixed, ...rotating];
    const date1 = roundDates[round] ?? roundDates[roundDates.length - 1];
    const date2 = roundDates[round + totalRounds] ?? roundDates[roundDates.length - 1];

    for (let i = 0; i < n / 2; i++) {
      const a = order[i];
      const b = order[n - 1 - i];
      const swap = (round + i) % 2 === 1;
      const home = swap ? b : a;
      const away = swap ? a : b;

      firstHalf.push({
        id: `${competitionId}-${season}-R${round + 1}-${i + 1}`,
        competitionId,
        season,
        round: round + 1,
        roundLabel: `Jornada ${round + 1}`,
        date: date1,
        homeClubId: home,
        awayClubId: away,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
      });

      secondHalf.push({
        id: `${competitionId}-${season}-R${round + 1 + totalRounds}-${i + 1}`,
        competitionId,
        season,
        round: round + 1 + totalRounds,
        roundLabel: `Jornada ${round + 1 + totalRounds}`,
        date: date2,
        homeClubId: away,
        awayClubId: home,
        played: false,
        homeGoals: 0,
        awayGoals: 0,
        events: [],
      });
    }

    const last = rotating.pop()!;
    rotating.unshift(last);
  }

  return [...firstHalf, ...secondHalf];
}

export function buildCopaInitialRound(
  clubs: CareerClub[],
  season: number,
  copaDate: string
): CareerMatch[] {
  // 42 clubes -> Ronda 1: 20 clubes (10 partidos, principalmente 2ª Div), los 22 restantes esperan en Dieciseisavos (Ronda 2: 32 equipos -> 16 -> 8 -> 4 -> 2 -> 1 campeón)
  const second = clubs.filter((c) => c.division === 2).map((c) => c.id);
  const first = clubs.filter((c) => c.division === 1).map((c) => c.id);
  const pool = [...second, ...first];
  const prelimTeams = pool.slice(0, 20); // 10 eliminatorias = 10 ganadores + 22 exentos = 32

  const matches: CareerMatch[] = [];
  for (let i = 0; i < prelimTeams.length; i += 2) {
    matches.push({
      id: `COPA-${season}-R1-${i / 2 + 1}`,
      competitionId: 'COPA',
      season,
      round: 1,
      roundLabel: 'Copa del Rey · Ronda 1',
      date: copaDate,
      homeClubId: prelimTeams[i],
      awayClubId: prelimTeams[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    });
  }
  return matches;
}

export function buildEuroInitialRound(
  clubs: CareerClub[],
  season: number,
  euroDate: string
): CareerMatch[] {
  const elite = [...clubs]
    .filter((c) => c.division === 1)
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, 8)
    .map((c) => c.id);

  const matches: CareerMatch[] = [];
  for (let i = 0; i + 1 < elite.length; i += 2) {
    matches.push({
      id: `EURO-${season}-R1-${i / 2 + 1}`,
      competitionId: 'EURO',
      season,
      round: 1,
      roundLabel: 'Copa Continental · Cuartos de Final',
      date: euroDate,
      homeClubId: elite[i],
      awayClubId: elite[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    });
  }
  return matches;
}

export function generateSeasonCalendar(
  clubs: CareerClub[],
  season: number
): CareerMatch[] {
  const div1 = clubs.filter((c) => c.division === 1).map((c) => c.id);
  const div2 = clubs.filter((c) => c.division === 2).map((c) => c.id);

  if (div1.length !== 20 || div2.length !== 22) {
    throw new Error(`División inválida: 1ª=${div1.length}, 2ª=${div2.length}`);
  }

  const { pd1Dates, pd2Dates, copaDates, euroDates } = distributeSeasonDates(season, 38, 42);
  const pd1 = buildRoundRobinSchedule(div1, 'PD1', season, pd1Dates);
  const pd2 = buildRoundRobinSchedule(div2, 'PD2', season, pd2Dates);
  const copa = buildCopaInitialRound(clubs, season, copaDates[0]);
  const euro = buildEuroInitialRound(clubs, season, euroDates[0]);

  return [...pd1, ...pd2, ...copa, ...euro].sort((a, b) => a.date.localeCompare(b.date));
}

export function computeLeagueTable(
  clubs: CareerClub[],
  matches: CareerMatch[],
  competitionId: 'PD1' | 'PD2',
  season: number
): LeagueTableRow[] {
  const division = competitionId === 'PD1' ? 1 : 2;
  const rows = new Map<string, LeagueTableRow>();
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  for (const club of clubs) {
    if (club.division === division) {
      rows.set(club.id, {
        clubId: club.id,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        gf: 0,
        ga: 0,
        gd: 0,
        points: 0,
        form: [],
      });
    }
  }

  for (const m of matches) {
    if (m.competitionId !== competitionId || m.season !== season || !m.played) continue;
    const h = rows.get(m.homeClubId);
    const a = rows.get(m.awayClubId);
    if (!h || !a) continue;

    h.played++;
    a.played++;
    h.gf += m.homeGoals;
    h.ga += m.awayGoals;
    a.gf += m.awayGoals;
    a.ga += m.homeGoals;

    if (m.homeGoals > m.awayGoals) {
      h.won++;
      h.points += 3;
      h.form.push('W');
      a.lost++;
      a.form.push('L');
    } else if (m.homeGoals < m.awayGoals) {
      a.won++;
      a.points += 3;
      a.form.push('W');
      h.lost++;
      h.form.push('L');
    } else {
      h.drawn++;
      a.drawn++;
      h.points += 1;
      a.points += 1;
      h.form.push('D');
      a.form.push('D');
    }

    if (h.form.length > 5) h.form.shift();
    if (a.form.length > 5) a.form.shift();
  }

  const list = Array.from(rows.values());
  for (const r of list) {
    r.gd = r.gf - r.ga;
  }

  list.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.gd !== a.gd) return b.gd - a.gd;
    if (b.gf !== a.gf) return b.gf - a.gf;
    return (clubMap.get(a.clubId)?.name ?? a.clubId).localeCompare(
      clubMap.get(b.clubId)?.name ?? b.clubId
    );
  });

  return list;
}

const COPA_ROUND_NAMES: Record<number, string> = {
  2: 'Copa del Rey · 1/16 Final',
  3: 'Copa del Rey · Octavos de Final',
  4: 'Copa del Rey · Cuartos de Final',
  5: 'Copa del Rey · Semifinales',
  6: 'Copa del Rey · Final',
};

export function tryAdvanceCopaRound(state: CareerState): void {
  const currentRoundMatches = state.matches.filter(
    (m) => m.competitionId === 'COPA' && m.season === state.season && m.round === state.copaRound
  );
  if (currentRoundMatches.length === 0 || currentRoundMatches.some((m) => !m.played)) {
    return;
  }

  const winners = currentRoundMatches.map(
    (m) => m.winnerClubId ?? (m.homeGoals >= m.awayGoals ? m.homeClubId : m.awayClubId)
  );

  if (state.copaRound >= 6 || winners.length === 1) {
    state.copaChampionId = winners[0];
    const champ = state.clubs.find((c) => c.id === state.copaChampionId);
    if (champ) {
      addNews(
        state,
        'competicion',
        `¡${champ.name} campeón de la Copa del Rey!`,
        `${champ.name} levanta el trofeo de Copa tras imponerse en la gran final.`,
        champ.id
      );
    }
    return;
  }

  const nextRound = state.copaRound + 1;
  state.copaRound = nextRound;
  const { copaDates } = distributeSeasonDates(state.season, 38, 42);
  const nextDate = copaDates[nextRound - 1] ?? state.currentDate;

  let roundPool = [...winners];
  if (nextRound === 2) {
    // Incorporar los 22 equipos exentos de Ronda 1 para completar 32 equipos
    const playedInR1 = new Set<string>();
    for (const m of currentRoundMatches) {
      playedInR1.add(m.homeClubId);
      playedInR1.add(m.awayClubId);
    }
    const byes = state.clubs.filter((c) => !playedInR1.has(c.id)).map((c) => c.id);
    roundPool = [...roundPool, ...byes];
  }

  const label = COPA_ROUND_NAMES[nextRound] ?? `Copa del Rey · Ronda ${nextRound}`;
  for (let i = 0; i + 1 < roundPool.length; i += 2) {
    state.matches.push({
      id: `COPA-${state.season}-R${nextRound}-${i / 2 + 1}`,
      competitionId: 'COPA',
      season: state.season,
      round: nextRound,
      roundLabel: label,
      date: nextDate > state.currentDate ? nextDate : state.currentDate,
      homeClubId: roundPool[i],
      awayClubId: roundPool[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    });
  }
  state.matches.sort((a, b) => a.date.localeCompare(b.date));
}

const EURO_ROUND_NAMES: Record<number, string> = {
  2: 'Copa Continental · Semifinales',
  3: 'Copa Continental · Final',
};

export function tryAdvanceEuroRound(state: CareerState): void {
  const currentRound = state.euroRound ?? 1;
  const currentRoundMatches = state.matches.filter(
    (m) => m.competitionId === 'EURO' && m.season === state.season && m.round === currentRound
  );
  if (currentRoundMatches.length === 0 || currentRoundMatches.some((m) => !m.played)) {
    return;
  }

  const winners = currentRoundMatches.map(
    (m) => m.winnerClubId ?? (m.homeGoals >= m.awayGoals ? m.homeClubId : m.awayClubId)
  );

  if (currentRound >= 3 || winners.length === 1) {
    state.euroChampionId = winners[0];
    const champ = state.clubs.find((c) => c.id === state.euroChampionId);
    if (champ) {
      champ.balance += 14_000_000;
      champ.reputation = Math.min(99, champ.reputation + 1);
      addNews(
        state,
        'competicion',
        `¡${champ.name} conquista la Copa Continental!`,
        `${champ.name} se corona campeón continental tras imponerse en la gran final internacional.`,
        champ.id
      );
    }
    return;
  }

  const nextRound = currentRound + 1;
  state.euroRound = nextRound;
  const { euroDates } = distributeSeasonDates(state.season, 38, 42);
  const nextDate = euroDates[nextRound - 1] ?? state.currentDate;
  const label = EURO_ROUND_NAMES[nextRound] ?? `Copa Continental · Ronda ${nextRound}`;

  for (let i = 0; i + 1 < winners.length; i += 2) {
    state.matches.push({
      id: `EURO-${state.season}-R${nextRound}-${i / 2 + 1}`,
      competitionId: 'EURO',
      season: state.season,
      round: nextRound,
      roundLabel: label,
      date: nextDate > state.currentDate ? nextDate : state.currentDate,
      homeClubId: winners[i],
      awayClubId: winners[i + 1],
      played: false,
      homeGoals: 0,
      awayGoals: 0,
      events: [],
    });
  }
  state.matches.sort((a, b) => a.date.localeCompare(b.date));
}

export function applyPromotionRelegation(
  state: CareerState,
  pd1Table: LeagueTableRow[],
  pd2Table: LeagueTableRow[]
): { promotedIds: string[]; relegatedIds: string[] } {
  const relegatedIds = pd1Table.slice(-3).map((r) => r.clubId);
  const promotedIds = pd2Table.slice(0, 3).map((r) => r.clubId);

  const relSet = new Set(relegatedIds);
  const proSet = new Set(promotedIds);

  for (const club of state.clubs) {
    if (relSet.has(club.id)) {
      club.division = 2;
      club.reputation = Math.max(45, club.reputation - 3);
    } else if (proSet.has(club.id)) {
      club.division = 1;
      club.reputation = Math.min(96, club.reputation + 4);
    }
  }

  return { promotedIds, relegatedIds };
}
