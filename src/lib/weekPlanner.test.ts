import test from 'node:test';
import assert from 'node:assert/strict';
import { planWeek, applyPlan, addDays, dayLabel } from './weekPlanner';
import type { Task } from '../types';

const schedule = { days: ['tuesday', 'wednesday', 'friday'], start: '08:00', end: '16:30' };
const task = (over: Partial<Task>): Task => ({ id: 'x', title: 'Taak', description: '', realm: 'personal', category: 'x', priority: 'medium', dueDate: '', estimatedDuration: 30, recurring: 'none', status: 'todo', subtasks: [], createdAt: '2026-12-01', ...over });
// 2026-12-20 is een zondag.

test('never plans on the rest day, work days only after work', () => {
  const tasks = Array.from({ length: 10 }, (_, i) => task({ id: 't' + i, createdAt: `2026-12-0${i}` }));
  const { items } = planWeek({ tasks, schedule, startDate: '2026-12-20' });
  assert.ok(items.length > 0);
  assert.ok(!items.some((i) => i.date === '2026-12-20'), 'niets op zondag');
  for (const i of items.filter((i) => ['2026-12-22', '2026-12-23', '2026-12-25'].includes(i.date))) assert.ok(i.time >= '17:30', `werkdag ${i.date} ${i.time}`);
  const perDay = new Map<string, number>();
  for (const i of items) perDay.set(i.date, (perDay.get(i.date) || 0) + 1);
  assert.ok(Math.max(...perDay.values()) <= 4);
});

test('respects calendar events and the time of day', () => {
  const { items } = planWeek({
    tasks: [task({ id: 'a', priority: 'high' })], schedule, startDate: '2026-12-21', nowHour: 9,
    events: [{ id: 'e', title: 'Tandarts', date: '2026-12-21', startTime: '09:30', endTime: '12:30', realm: 'personal', type: 'appointment' }],
  });
  assert.deepEqual([items[0].date, items[0].time], ['2026-12-21', '14:00']);
});

test('project steps stay in order on different days, max two at a time, Mariluna capped', () => {
  const project: any = { id: 'p', title: 'Passief', realm: 'mariluna', status: 'active', taskIds: [], progress: 0, deadline: '2027-03-06' };
  const steps = ['s1', 's2', 's3'].map((id, i) => task({ id, realm: 'mariluna', projectId: 'p', createdAt: `2026-12-0${i + 1}` }));
  const { items } = planWeek({ tasks: steps, projects: [project], schedule, startDate: '2026-12-21' });
  assert.deepEqual(items.map((i) => i.taskId), ['s1', 's2']);
  assert.ok(items[1].date > items[0].date);
});

test('tasks already dated in the week stay put; only one task can be moved', () => {
  const fixed = task({ id: 'f', dueDate: '2026-12-23' });
  const late = task({ id: 'l', dueDate: '2026-12-10' });
  const r = planWeek({ tasks: [fixed, late], schedule, startDate: '2026-12-21' });
  assert.deepEqual(r.items.map((i) => i.taskId), ['l']);
  const moved = planWeek({ tasks: [fixed, late], schedule, startDate: '2026-12-24', onlyTaskId: 'f' });
  assert.equal(moved.items[0].taskId, 'f');
  assert.equal(moved.items[0].date, '2026-12-24');
  const applied = applyPlan([fixed], moved.items);
  assert.equal(applied[0].plannedTime, moved.items[0].time);
});

test('helpers', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(dayLabel('2026-12-22', '2026-12-22'), 'Vandaag');
  assert.equal(dayLabel('2026-12-23', '2026-12-22'), 'Morgen');
  assert.equal(dayLabel('2026-12-25', '2026-12-22'), 'Vrijdag 25/12');
});
