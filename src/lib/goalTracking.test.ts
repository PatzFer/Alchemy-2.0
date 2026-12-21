import test from 'node:test';
import assert from 'node:assert/strict';
import { autoProgress, goalStatus, nextMonth, nextStepOf, splitSteps, wellbeingGoalsToGoals } from './goalTracking';

const today = '2026-12-21'; // maandag

test('weight goal follows the scale', () => {
  const logs = [{ id: 'a', date: '2026-12-01', weightKg: 72 }, { id: 'b', date: '2026-12-20', weightKg: 70 }] as any;
  const r = autoProgress({ kind: 'weight', target: 68, start: 72 }, { today, progressLogs: logs });
  assert.equal(r.percent, 50);
  assert.match(r.line, /70 kg · nog 2 kg tot 68 kg/);
  assert.equal(autoProgress({ kind: 'weight', target: 70, start: 72 }, { today, progressLogs: logs }).percent, 100);
  assert.equal(autoProgress({ kind: 'weight', target: 68, start: 69 }, { today, progressLogs: logs }).percent, 0);
  assert.match(autoProgress({ kind: 'weight', target: 68 }, { today }).line, /Nog niet gewogen/);
});

test('movement counts this week, steps only today', () => {
  const mv = [
    { id: '1', date: '2026-12-21', completed: true }, { id: '2', date: '2026-12-20', completed: true }, { id: '3', date: '2026-12-21', completed: false },
  ] as any;
  assert.deepEqual(autoProgress({ kind: 'movement', target: 3 }, { today, movement: mv }).percent, 33);
  assert.equal(autoProgress({ kind: 'steps', target: 8000 }, { today, stepsToday: 4000, stepsDate: today }).percent, 50);
  assert.equal(autoProgress({ kind: 'steps', target: 8000 }, { today, stepsToday: 4000, stepsDate: '2026-12-20' }).percent, 0);
});

test('manual goals use their steps; steps split by month', () => {
  const g = { id: 'g', title: 'x', milestones: [
    { id: 'a', title: 'A', completed: true }, { id: 'b', title: 'B', completed: false, month: '2026-12' }, { id: 'c', title: 'C', completed: false, month: '2027-01' },
  ] } as any;
  assert.equal(goalStatus(g, { today }).percent, 33);
  const s = splitSteps(g.milestones, today);
  assert.deepEqual(s.now.map((m) => m.id), ['a', 'b']);
  assert.deepEqual(s.later.map((m) => m.id), ['c']);
  assert.equal(nextStepOf(g, today), 'B');
  assert.equal(nextMonth('2026-12-21'), '2027-01');
  assert.equal(nextMonth('2026-03-02'), '2026-04');
});

test('old health goals become private goals once', () => {
  const out = wellbeingGoalsToGoals([{ id: '1', title: 'Pilates', targetMetric: 'Sessies / week', targetValue: '3', status: 'active' }, { id: '2', title: ' ', status: 'active' }] as any);
  assert.equal(out.length, 1);
  assert.equal(out[0].realm, 'personal');
  assert.match(out[0].description, /Sessies/);
  assert.equal(wellbeingGoalsToGoals([{ id: '1', title: 'Pilates', status: 'active' }] as any, out).length, 0);
});

test('weight goal without a start uses the first weigh-in, never jumps to done', () => {
  const one = [{ id: 'a', date: '2026-12-20', weightKg: 72 }] as any;
  assert.equal(autoProgress({ kind: 'weight', target: 68 }, { today, progressLogs: one }).percent, 0);
  const two = [{ id: 'a', date: '2026-12-01', weightKg: 72 }, { id: 'b', date: '2026-12-20', weightKg: 71 }] as any;
  assert.equal(autoProgress({ kind: 'weight', target: 68 }, { today, progressLogs: two }).percent, 25);
});
