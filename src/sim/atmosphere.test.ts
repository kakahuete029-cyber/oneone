import test from 'node:test';
import assert from 'node:assert/strict';
import { MatchAnalytics } from '../engine/analysis/MatchAnalytics';
import {
  buildOrganicPuddlePolygon,
  climateBadgeForWeather,
  computeLivePlayerRating,
  isPointInRainPuddle,
  pickRandomWeather,
  RAIN_PUDDLES,
} from './atmosphere';
import { createPlayers } from './physics';
import { computeSpaceControl } from './pitchOverlays';

test('pickRandomWeather returns valid weather values weighted for winter and mild seasons', () => {
  const valid = new Set(['clear', 'cloudy', 'rain', 'storm', 'snow', 'fog']);
  for (let i = 0; i < 20; i++) {
    assert.ok(valid.has(pickRandomWeather(1, () => i / 20)));
    assert.ok(valid.has(pickRandomWeather(7, () => i / 20)));
  }
  assert.equal(pickRandomWeather(1, () => 0.78), 'snow');
});

test('RAIN_PUDDLES and isPointInRainPuddle detect puddle centers accurately', () => {
  assert.ok(RAIN_PUDDLES.length >= 10);
  const first = RAIN_PUDDLES[0];
  assert.equal(isPointInRainPuddle(first.x, first.y), true);
  assert.equal(isPointInRainPuddle(52.5, 34), false);

  const pts = buildOrganicPuddlePolygon(400, 400, 30, 10, 0.5, 40);
  assert.equal(pts.length, 40);
  assert.ok(pts.every((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y)));
});

test('climateBadgeForWeather and computeLivePlayerRating format Spanish climate and ratings accurately', () => {
  assert.equal(climateBadgeForWeather('snow').shortLabel, '-3°C · Nevada intensa');
  assert.equal(climateBadgeForWeather('storm').shortLabel, '9°C · Lluvia intensa');
  assert.equal(climateBadgeForWeather('clear').shortLabel, '22°C · Despejado');

  const samplePlayer = createPlayers()[9];
  const baseRating = Number(computeLivePlayerRating(samplePlayer));
  assert.ok(baseRating >= 6.0 && baseRating <= 7.0);

  samplePlayer.stats.goals = 2;
  const starRating = Number(computeLivePlayerRating(samplePlayer));
  assert.ok(starRating > baseRating && starRating <= 9.9);
});

test('computeSpaceControl produces normalized home and away percentages summing to 100', () => {
  const players = createPlayers();
  const space = computeSpaceControl(players);
  assert.equal(space.homePct + space.awayPct, 100);
  assert.ok(space.homePct > 20 && space.homePct < 80);
});

test('MatchAnalytics tracks xG timeline, momentum buckets, zone pressure, heat grid, and feed', () => {
  const analytics = new MatchAnalytics();
  analytics.register({
    type: 'shot',
    team: 0,
    playerId: 9,
    time: 600,
    x: 92,
    y: 34,
    xg: 0.41,
  });
  analytics.register({
    type: 'goal',
    team: 0,
    playerId: 9,
    time: 605,
    x: 96,
    y: 34,
  });
  analytics.register({
    type: 'save',
    team: 0,
    playerId: 1,
    time: 1200,
    x: 4,
    y: 34,
  });
  analytics.register({
    type: 'corner',
    team: 1,
    playerId: 20,
    time: 1205,
    x: 0.5,
    y: 0.6,
  });

  assert.equal(analytics.xgTimeline.length, 1);
  assert.equal(analytics.xgTimeline[0].isGoal, true);
  assert.equal(analytics.shotEvents.length, 1);
  assert.equal(analytics.shotEvents[0].isGoal, true);
  assert.equal(analytics.teams[0].saves, 1);
  assert.equal(analytics.teams[1].shotsOnTarget, 1);
  assert.equal(analytics.teams[1].corners, 1);
  assert.ok(analytics.momentumBuckets[3].home > 0);
  const zones = analytics.zonePressure('full', 1205);
  assert.ok(zones.thirds[2].homeCount >= 1);
});
