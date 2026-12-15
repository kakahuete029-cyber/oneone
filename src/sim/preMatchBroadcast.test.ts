import test from 'node:test';
import assert from 'node:assert/strict';
import { getClub } from '../data/clubs';
import { createMatchState, setFormation } from './physics';
import { buildPreMatchBroadcastData, extractSurname, mapPitchToVerticalDiagram } from './preMatchBroadcast';

test('buildPreMatchBroadcastData extracts 11 starters, bench, and strictly real empty form before playing', () => {
  const state = createMatchState();
  const homeClub = getClub('MAD');
  const awayClub = getClub('BCN');
  setFormation(state, 0, '4-3-3');
  setFormation(state, 1, '3-4-3');

  const data = buildPreMatchBroadcastData({
    matchState: state,
    homeClub,
    awayClub,
    homeManagerName: 'Míster Test',
    awayManagerName: 'X. Soler',
  });

  assert.equal(data.home.starters.length, 11);
  assert.equal(data.away.starters.length, 11);
  assert.ok(data.home.bench.length >= 5);
  assert.ok(data.away.bench.length >= 5);
  assert.equal(data.home.formation, '4-3-3');
  assert.equal(data.away.formation, '3-4-3');
  assert.equal(data.home.managerName, 'Míster Test');
  assert.equal(data.home.starters.filter((p) => p.isCaptain).length, 1);
  assert.equal(data.away.starters.filter((p) => p.isCaptain).length, 1);
  assert.deepEqual(data.home.form, []);
  assert.deepEqual(data.away.form, []);
  assert.equal(data.home.matchesPlayed, 0);
  assert.equal(data.home.goalsLast5, 0);
  assert.equal(data.home.goalsPerMatch, 0);
  assert.ok(data.home.squadValueMillions > 0);
  assert.ok(data.home.averageXiAge >= 18 && data.home.averageXiAge <= 36);
});

test('buildPreMatchBroadcastData computes real form, goals last 5, and goals per match from played results', () => {
  const state = createMatchState();
  const data = buildPreMatchBroadcastData({
    matchState: state,
    homeClub: getClub('MAD'),
    awayClub: getClub('BCN'),
    quickHistory: [
      { homeClubId: 'MAD', awayClubId: 'SEV', homeGoals: 3, awayGoals: 1 },
      { homeClubId: 'VAL', awayClubId: 'MAD', homeGoals: 1, awayGoals: 1 },
      { homeClubId: 'BCN', awayClubId: 'MAD', homeGoals: 2, awayGoals: 0 },
    ],
  });

  assert.deepEqual(data.home.form, ['V', 'E', 'D']);
  assert.equal(data.home.matchesPlayed, 3);
  assert.equal(data.home.goalsLast5, 4);
  assert.equal(data.home.goalsPerMatch, 1.3);

  assert.deepEqual(data.away.form, ['V']);
  assert.equal(data.away.matchesPlayed, 1);
  assert.equal(data.away.goalsLast5, 2);
  assert.equal(data.away.goalsPerMatch, 2);
});

test('mapPitchToVerticalDiagram places goalkeeper at bottom and forwards near top for both home and away', () => {
  const homeGk = mapPitchToVerticalDiagram({ team: 0, hx: 5, hy: 34, keeper: true });
  const homeSt = mapPitchToVerticalDiagram({ team: 0, hx: 82, hy: 34, keeper: false });
  assert.ok(homeGk.pitchY > homeSt.pitchY + 60, `Home GK (${homeGk.pitchY}) should be below ST (${homeSt.pitchY})`);

  const awayGk = mapPitchToVerticalDiagram({ team: 1, hx: 100, hy: 34, keeper: true });
  const awaySt = mapPitchToVerticalDiagram({ team: 1, hx: 23, hy: 34, keeper: false });
  assert.ok(awayGk.pitchY > awaySt.pitchY + 60, `Away GK (${awayGk.pitchY}) should be below ST (${awaySt.pitchY})`);
});

test('4-3-3 starters span full vertical diagram from bottom box to top attacking third', () => {
  const state = createMatchState();
  setFormation(state, 0, '4-3-3');
  const data = buildPreMatchBroadcastData({
    matchState: state,
    homeClub: getClub('MAD'),
    awayClub: getClub('BCN'),
  });
  const gk = data.home.starters.find((p) => p.keeper)!;
  const defs = data.home.starters.filter((p) => !p.keeper && p.line === 1);
  const mids = data.home.starters.filter((p) => p.line === 2);
  const fwds = data.home.starters.filter((p) => p.line === 3);

  assert.ok(gk.pitchY >= 85);
  assert.ok(defs.every((d) => d.pitchY >= 58 && d.pitchY <= 72));
  assert.ok(mids.every((m) => m.pitchY >= 26 && m.pitchY <= 44));
  assert.ok(fwds.every((f) => f.pitchY <= 23), `Forwards should reach top third: ${fwds.map((f) => f.pitchY)}`);
});

test('extractSurname returns clean uppercase surname', () => {
  assert.equal(extractSurname('Ferran Fernández'), 'FERNÁNDEZ');
  assert.equal(extractSurname('Pedri'), 'PEDRI');
});
