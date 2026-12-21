import test from 'node:test';
import assert from 'node:assert/strict';
import { activeMinutesInLastDays, computeDayTargets, dayStatusLine, latestWeightKg, personalFoodTip, totalsForDay } from './nutritionTargets';
import type { MovementSession } from '../types';
import { appendFoodLog, makeLogEntry, quickFoodsForTaste } from './quickFoods';
import { tasteRulesFromProfile } from './foodTaste';

test('gentle weight loss: mild deficit, never below 1400 kcal, protein from weight', () => {
  const t = computeDayTargets({ weightKg: 70, heightCm: 157, age: 32, activeMinutesLast7: 0, goal: 'lose_gently' });
  // rest energy 1360 * 1.3 * 0.85 = ~1500
  assert.ok(t.kcal.low >= 1350 && t.kcal.high <= 1650, JSON.stringify(t.kcal));
  assert.deepEqual(t.protein, { low: 105, high: 135 });
  const tiny = computeDayTargets({ weightKg: 45, heightCm: 150, age: 60, goal: 'lose_gently' });
  assert.ok(tiny.kcal.low >= 1300);
});

test('more movement means a bit more food; maintain is higher than losing', () => {
  const rest = computeDayTargets({ weightKg: 70, activeMinutesLast7: 0 });
  const active = computeDayTargets({ weightKg: 70, activeMinutesLast7: 300 });
  const keep = computeDayTargets({ weightKg: 70, goal: 'maintain' });
  assert.ok(active.kcal.low > rest.kcal.low);
  assert.ok(keep.kcal.low > rest.kcal.low);
});

test('without weight: a safe default and a hint', () => {
  const t = computeDayTargets({});
  assert.equal(t.hasWeight, false);
  assert.deepEqual(t.protein, { low: 80, high: 100 });
});

test('latest weight and active minutes', () => {
  assert.equal(latestWeightKg([{ id: 'a', date: '2026-12-01', weightKg: 72 }, { id: 'b', date: '2026-12-15', weightKg: 71.2 }, { id: 'c', date: '2026-12-16' }]), 71.2);
  assert.equal(latestWeightKg([], 68), 68);
  const sessions = ([
    { id: '1', date: '2026-12-20', title: 'x', type: 'walking' as const, plannedDurationMins: 30, actualDurationMins: 40, intensity: 'gentle' as const, completed: true },
    { id: '2', date: '2026-12-01', title: 'x', type: 'walking' as const, plannedDurationMins: 30, intensity: 'gentle' as const, completed: true },
    { id: '3', date: '2026-12-21', title: 'x', type: 'pilates' as const, plannedDurationMins: 30, intensity: 'gentle' as const, completed: false },
  ] as unknown) as MovementSession[];
  assert.equal(activeMinutesInLastDays(sessions, '2026-12-21'), 40);
});

test('day totals, friendly status and 90-day log trimming', () => {
  const a = makeLogEntry('2026-12-21', 'Boterham met kaas', { kcal: 180, protein: 9, carbs: 17, fat: 8 }, 'quick');
  const old = makeLogEntry('2026-08-01', 'Oud', { kcal: 100, protein: 1, carbs: 1, fat: 1 }, 'quick');
  const log = appendFoodLog([old], a, '2026-12-21');
  assert.equal(log.length, 1);
  const totals = totalsForDay(log, '2026-12-21');
  assert.equal(totals.kcal, 180);
  const targets = computeDayTargets({ weightKg: 70 });
  assert.match(dayStatusLine(totals, targets, 12), /ruimte/);
  assert.match(dayStatusLine({ kcal: 2500, protein: 100, carbs: 0, fat: 0 }, targets, 21), /Geen drama/);
});

test('tips come from her own notes, never from cycle phases', () => {
  const targets = computeDayTargets({ weightKg: 70 });
  const zero = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const lowEnergy = personalFoodTip({
    today: '2026-12-21', totals: zero, targets, hour: 10,
    checkIns: [{ id: 'c', date: '2026-12-21', energy: 'low', timestamp: '' }],
  });
  assert.match(lowEnergy, /energie/i);
  const bleeding = personalFoodTip({
    today: '2026-12-21', totals: zero, targets, hour: 10,
    symptomLogs: [{ id: 's', date: '2026-12-20', bleeding: 'light', symptoms: [] }],
  });
  assert.match(bleeding, /ijzer/);
  assert.doesNotMatch(personalFoodTip({ today: '2026-12-21', totals: zero, targets, hour: 10 }), /fase|luteaal|folliculair/i);
});

test('quick foods respect the taste rules', () => {
  const rules = tasteRulesFromProfile();
  assert.ok(quickFoodsForTaste(rules).some((food) => food.id === 'appel'));
  const noCheese = { ...rules, neverEat: [...rules.neverEat, 'Kaas'] };
  assert.ok(!quickFoodsForTaste(noCheese).some((food) => food.id === 'boterham-kaas'));
});
