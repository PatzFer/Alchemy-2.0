import test from 'node:test';
import assert from 'node:assert/strict';
import { dayEntries, dayLine } from './todayPlan';

const task = (o: any) => ({ id: 'x', title: 'T', description: '', realm: 'personal', category: 'x', priority: 'medium', dueDate: '2026-12-22', estimatedDuration: 30, recurring: 'none', status: 'todo', subtasks: [], createdAt: '', ...o });

test('day is sorted by time, events included, other world hidden', () => {
  const list = dayEntries(
    [task({ id: 'a', title: 'Zonder uur' }), task({ id: 'b', title: 'Wasmachine', plannedTime: '10:00' }), task({ id: 'c', realm: 'mariluna', plannedTime: '09:00' }), task({ id: 'd', status: 'completed' })],
    [{ id: 'e', title: 'Tandarts', date: '2026-12-22', startTime: '14:00', endTime: '15:00', realm: 'personal', type: 'appointment' } as any],
    '2026-12-22', 'personal');
  assert.deepEqual(list.map((x) => x.id), ['b', 'e', 'a']);
});

test('one plain sentence', () => {
  assert.match(dayLine({ taskCount: 2, eventCount: 1, done: 0 }), /2 dingen en één afspraak/);
  assert.match(dayLine({ taskCount: 3, eventCount: 0, energy: 'low', done: 0 }), /alleen het belangrijkste/);
  assert.match(dayLine({ taskCount: 0, eventCount: 0, done: 2 }), /af/);
  assert.match(dayLine({ taskCount: 0, eventCount: 0, restDay: true, done: 0 }), /Rustdag/);
});
