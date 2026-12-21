import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluateDayGuard, resolveWorkSchedule, isWorkDay, describeSchedule, DEFAULT_WORK_SCHEDULE, workContextLine } from './dayGuard';
import type { Task } from '../types';

const task = (id: string, over: Partial<Task> = {}): Task => ({
  id, title: `Taak ${id}`, realm: 'personal', priority: 'medium', dueDate: '2026-12-22', estimatedDuration: 60, status: 'todo',
  ...over,
} as Task);

// 2026-12-22 = dinsdag (werkdag), 2026-12-24 = donderdag (vrij)
test('werkdagen: Fundament eerst, Nederlandse en korte namen, standaard di/wo/vr', () => {
  assert.deepEqual(resolveWorkSchedule(null, null), DEFAULT_WORK_SCHEDULE);
  assert.deepEqual(resolveWorkSchedule(null, { workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], workingHoursStart: '09:00', workingHoursEnd: '17:00' }).days.length, 5);
  const s = resolveWorkSchedule({ workdays: ['dinsdag', 'Wednesday', 'fri'], workHoursStart: '08:00', workHoursEnd: '16:30' }, { workingDays: ['Mon'] });
  assert.deepEqual(s.days, ['tuesday', 'wednesday', 'friday']);
  assert.equal(isWorkDay(s, '2026-12-22'), true);
  assert.equal(isWorkDay(s, '2026-12-24'), false);
  assert.equal(describeSchedule(s), 'dinsdag, woensdag en vrijdag, van 08:00 tot 16:30');
  assert.match(workContextLine(s, '2026-12-24'), /vrije dag/);
});

test('werkdag: 4 uur taken na je werk = remmen, met minst belangrijke naar morgen', () => {
  const tasks = [task('a', { priority: 'high' }), task('b'), task('c', { priority: 'low' }), task('d', { priority: 'low' })];
  const v = evaluateDayGuard({ date: '2026-12-22', nowMinutes: 7 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [] });
  assert.equal(v.workDay, true);
  assert.equal(v.mode, 'brake');
  assert.match(v.body, /tot 16:30/);
  assert.ok(v.postponeIds.length >= 1);
  assert.ok(!v.postponeIds.includes('a'), 'belangrijkste blijft staan');
  assert.equal(v.postponeIds[0], 'c');
});

test('werkdag met een afspraak in de avond telt die mee', () => {
  const tasks = [task('a', { estimatedDuration: 90 }), task('b', { estimatedDuration: 60 })];
  const free = evaluateDayGuard({ date: '2026-12-22', nowMinutes: 7 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [] });
  assert.equal(free.mode, 'none');
  const busy = evaluateDayGuard({ date: '2026-12-22', nowMinutes: 7 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [
    { id: 'e', title: 'Etentje', date: '2026-12-22', startTime: '18:30', endTime: '21:30', realm: 'personal' } as any,
  ] });
  assert.equal(busy.mode, 'brake');
});

test('lage energie maakt de ruimte kleiner', () => {
  const tasks = [task('a', { dueDate: '2026-12-24', estimatedDuration: 180 }), task('b', { dueDate: '2026-12-24', estimatedDuration: 180 })];
  const ok = evaluateDayGuard({ date: '2026-12-24', nowMinutes: 9 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [] });
  assert.equal(ok.mode, 'none');
  const low = evaluateDayGuard({ date: '2026-12-24', nowMinutes: 9 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [], checkIn: { energy: 'low' } as any });
  assert.equal(low.mode, 'brake');
  assert.match(low.body, /energie/);
});

test('vrije dag, 13u, niks gedaan = aanporren met het kleinste ding', () => {
  const tasks = [task('a', { dueDate: '2026-12-24', estimatedDuration: 45 }), task('b', { dueDate: '2026-12-24', estimatedDuration: 15 })];
  const morning = evaluateDayGuard({ date: '2026-12-24', nowMinutes: 10 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [],
    allTasks: [...tasks, task('x', { status: 'completed', completedAt: '2026-12-23T10:00:00' })] });
  assert.equal(morning.mode, 'none');
  const v = evaluateDayGuard({ date: '2026-12-24', nowMinutes: 13 * 60 + 5, schedule: DEFAULT_WORK_SCHEDULE, tasks, events: [],
    allTasks: [...tasks, task('x', { status: 'completed', completedAt: '2026-12-23T10:00:00' })] });
  assert.equal(v.mode, 'push');
  assert.equal(v.starterId, 'b');
  assert.match(v.body, /Taak b/);
});

test('na twee lege dagen port hij al om 11u aan, iets steviger', () => {
  const v = evaluateDayGuard({ date: '2026-12-24', nowMinutes: 11 * 60 + 10, schedule: DEFAULT_WORK_SCHEDULE, tasks: [], events: [] });
  assert.equal(v.mode, 'push');
  assert.match(v.body, /twee rustige dagen/);
});

test('geen duwtje als je al iets deed, op een werkdag, of bij heel lage energie', () => {
  const done = [task('x', { status: 'completed', completedAt: '2026-12-24T09:00:00', dueDate: '2026-12-24' })];
  assert.equal(evaluateDayGuard({ date: '2026-12-24', nowMinutes: 15 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks: [], events: [], allTasks: done }).mode, 'none');
  assert.equal(evaluateDayGuard({ date: '2026-12-22', nowMinutes: 15 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks: [], events: [] }).mode, 'none');
  assert.equal(evaluateDayGuard({ date: '2026-12-24', nowMinutes: 15 * 60, schedule: DEFAULT_WORK_SCHEDULE, tasks: [], events: [], checkIn: { energy: 'very_low' } as any }).mode, 'none');
});
