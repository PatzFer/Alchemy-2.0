import test from 'node:test';
import assert from 'node:assert/strict';
import type { MovementSession } from '../types';
import { makeMovementEntry, MOVE_KINDS, movementLabel, suggestMovementToday, summarizeWeek, weekLine, weekStart, DEFAULT_MOVEMENT_GOAL } from './movementPlanner';

const kind = (id: string) => MOVE_KINDS.find((k) => k.id === id)!;
const entry = (date: string, id: string, minutes: number): MovementSession => makeMovementEntry({ date, kind: kind(id), minutes });

// 2026-12-21 is a Monday.
test('week starts on monday', () => {
  assert.equal(weekStart('2026-12-21'), '2026-12-21');
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
  assert.equal(weekStart('2026-12-24'), '2026-12-21');
});

test('week summary counts minutes and strength, only this week', () => {
  const history = [entry('2026-12-22', 'walking', 30), entry('2026-12-23', 'strength', 20), entry('2026-12-20', 'walking', 60)];
  const s = summarizeWeek(history, '2026-12-24');
  assert.equal(s.minutes, 50);
  assert.equal(s.strengthCount, 1);
  assert.equal(s.days[2].strength, true);
  assert.equal(s.days[3].isToday, true);
  assert.equal(s.days[5].isFuture, true);
});

test('week line is kind, also with nothing done', () => {
  const empty = summarizeWeek([], '2026-12-21');
  assert.match(weekLine(empty, DEFAULT_MOVEMENT_GOAL, '2026-12-21'), /rustig beginnen/);
  const done = summarizeWeek([entry('2026-12-21', 'strength', 90), entry('2026-12-22', 'pilates', 90)], '2026-12-23');
  assert.match(weekLine(done, DEFAULT_MOVEMENT_GOAL, '2026-12-23'), /gehaald/);
});

test('suggestions follow energy, strength need and recovery', () => {
  assert.equal(suggestMovementToday({ today: '2026-12-21', energy: 'very_low' }).kind.id, 'yoga_stretch');
  assert.equal(suggestMovementToday({ today: '2026-12-21', energy: 'low' }).kind.id, 'walking');
  assert.equal(suggestMovementToday({ today: '2026-12-21', energy: 'good' }).kind.id, 'strength');
  const afterStrength = suggestMovementToday({ today: '2026-12-22', energy: 'good', history: [entry('2026-12-21', 'strength', 20)] });
  assert.equal(afterStrength.kind.id, 'walking');
  assert.match(afterStrength.why, /herstellen/);
  assert.equal(suggestMovementToday({ today: '2026-12-21', energy: 'good', takeItEasy: true }).kind.id, 'walking');
  assert.equal(suggestMovementToday({ today: '2026-12-21', energy: 'good', history: [entry('2026-12-21', 'strength', 20)] }).kind.id, 'walking');
  assert.equal(suggestMovementToday({ today: '2026-12-21', history: [entry('2026-12-21', 'walking', 45)] }).alreadyMoved, true);
});

test('logged entries count as completed and have Dutch labels', () => {
  const e = entry('2026-12-21', 'cycling', 30);
  assert.equal(e.completed, true);
  assert.equal(e.actualDurationMins, 30);
  assert.equal(movementLabel(e), 'Fietsen');
  assert.equal(movementLabel({ title: '', type: 'walking', activityType: 'walking' }), 'Wandelen');
});
