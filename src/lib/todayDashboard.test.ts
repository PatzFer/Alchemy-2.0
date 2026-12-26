import test from 'node:test';
import assert from 'node:assert/strict';
import { addWaterBottles, formatBottles, removeLastWater, bodyToday, todayFocus, type FocusInput } from './todayDashboard';
import type { MovementSession, Task } from '../types';

const task = (title: string, priority: Task['priority'] = 'medium'): Task => ({ id: title, title, priority } as Task);
const base: FocusInput = { hour: 10, weekday: 1, privateAllowed: true, tasksToday: [], overdueCount: 0, taskMinutes: 0, busyMinutes: 0 };
const session = (date: string, completed: boolean, extra: Partial<MovementSession> = {}): MovementSession =>
  ({ id: date + completed, date, title: 'Pilates', type: 'pilates', plannedDurationMins: 30, intensity: 'gentle', completed, exercises: [], ...extra });

test('low energy plus a full day asks to cut back', () => {
  const f = todayFocus({ ...base, checkIn: { id: 'c', date: 'd', energy: 'low', timestamp: '' }, taskMinutes: 200, busyMinutes: 120 });
  assert.equal(f.kind, 'overload');
});

test('Mariluna world never uses private check-in data', () => {
  const f = todayFocus({ ...base, privateAllowed: false, checkIn: { id: 'c', date: 'd', energy: 'very_low', timestamp: '' }, tasksToday: [task('Offerte', 'high')] });
  assert.match(f.line, /Eerst "Offerte"/);
});

test('many overdue tasks come before a top task', () => {
  assert.equal(todayFocus({ ...base, overdueCount: 6, tasksToday: [task('X', 'high')] }).kind, 'tasks');
  assert.match(todayFocus({ ...base, overdueCount: 6 }).line, /6 taken/);
});

test('body nudges: water in the afternoon, movement late in the week', () => {
  const body = { waterBottles: 1, waterTarget: 4, kcal: 0, protein: 0, movedMinsToday: 0, sessionsThisWeek: 0, weeklyTarget: 3 };
  assert.match(todayFocus({ ...base, hour: 15, body }).line, /nog 3 flessen/);
  assert.match(todayFocus({ ...base, hour: 9, weekday: 4, body }).line, /nog niet bewogen/);
  assert.equal(todayFocus({ ...base, hour: 9, weekday: 2, body }).kind, 'calm');
});

test('bodyToday counts this week from Monday and finds today\'s plan', () => {
  const b = bodyToday({
    today: '2026-12-23', // woensdag
    wellbeing: {
      waterTracker: { bottleVolumeMl: 750, defaultTargetBottles: 4, history: [{ date: '2026-12-23', bottles: 2, volumeMl: 1500 }] },
      movementHistory: [session('2026-12-20', true), session('2026-12-21', true), session('2026-12-23', true, { type: 'walking', actualDurationMins: 25 })],
      currentWeeklyMovement: { weekStarting: '2026-12-21', targetWeeklySessions: 4, focusTheme: '', sessions: [session('2026-12-23', false)] },
      progressLogs: [],
    },
  });
  assert.equal(b.sessionsThisWeek, 2);
  assert.equal(b.movedMinsToday, 25);
  assert.equal(b.plannedToday?.title, 'Pilates');
  assert.equal(b.waterBottles, 2);
  assert.equal(b.weeklyTarget, 4);
});

test('addWaterBottles on the local date, never below zero', () => {
  const one = addWaterBottles(undefined, '2026-12-21', 1);
  assert.equal(one.history[0].bottles, 1);
  assert.equal(one.history[0].volumeMl, 750);
  const zero = addWaterBottles(addWaterBottles(one, '2026-12-21', -1), '2026-12-21', -1);
  assert.equal(zero.history[0].bottles, 0);
});

test('water target goes from 4 to 2 bottles once, own choice stays', async () => {
  const { lowerWaterTargetToTwo } = await import('./todayDashboard');
  const t = { bottleVolumeMl: 750, defaultTargetBottles: 4, history: [{ date: '2026-12-21', bottles: 3, targetBottles: 4, volumeMl: 2250 }, { date: '2026-12-22', bottles: 1, targetBottles: 4, volumeMl: 750 }] };
  const r = lowerWaterTargetToTwo(t as any, '2026-12-22')!;
  assert.equal(r.defaultTargetBottles, 2);
  assert.equal(r.history[0].targetBottles, 4, 'verleden blijft');
  assert.equal(r.history[1].targetBottles, 2);
  const own = { ...t, defaultTargetBottles: 3 };
  assert.equal(lowerWaterTargetToTwo(own as any, '2026-12-22'), own);
});

test('een glas water is 250 ml en telt netjes op', () => {
  let w = addWaterBottles(undefined, '2026-12-26', 1);
  w = addWaterBottles(w, '2026-12-26', 1 / 3);
  assert.equal(w.history[0].volumeMl, 1000);
  assert.equal(formatBottles(w.history[0].bottles), '1⅓');
  w = addWaterBottles(addWaterBottles(w, '2026-12-26', 1 / 3), '2026-12-26', 1 / 3);
  assert.equal(w.history[0].volumeMl, 1500);
  assert.equal(formatBottles(w.history[0].bottles), '2');
  w = removeLastWater(addWaterBottles(w, '2026-12-26', 1 / 3), '2026-12-26');
  assert.equal(w.history[0].volumeMl, 1500);
  w = removeLastWater(w, '2026-12-26');
  assert.equal(w.history[0].volumeMl, 750);
});
