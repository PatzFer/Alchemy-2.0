import test from 'node:test';
import assert from 'node:assert/strict';
import { shiftMissedTasks } from './autoShift';

const task = (o: any) => ({ id: 'x', title: 'T', description: '', realm: 'personal', category: 'x', priority: 'medium', dueDate: '', estimatedDuration: 30, recurring: 'none', status: 'todo', subtasks: [], createdAt: '', ...o });
const schedule = { days: ['tuesday', 'wednesday', 'friday'], start: '08:00', end: '16:30' };

test('missed tasks get a date today or later, others untouched', () => {
  const tasks = [
    task({ id: 'old', dueDate: '2026-12-20' }),
    task({ id: 'nodate' }),
    task({ id: 'done', dueDate: '2026-12-19', status: 'completed' }),
    task({ id: 'rep', dueDate: '2026-12-18', recurring: 'daily' }),
    task({ id: 'future', dueDate: '2026-12-28' }),
  ];
  const r = shiftMissedTasks({ tasks: tasks as any, projects: [], events: [], schedule, today: '2026-12-22', nowHour: 8 });
  assert.equal(r.moved, 1);
  const by = (id: string) => r.tasks.find((t) => t.id === id)!;
  assert.ok(by('old').dueDate >= '2026-12-22');
  assert.equal(by('nodate').dueDate, '');
  assert.equal(by('done').dueDate, '2026-12-19');
  assert.equal(by('rep').dueDate, '2026-12-18');
  assert.equal(by('future').dueDate, '2026-12-28');
});

test('nothing missed, nothing changes', () => {
  const tasks = [task({ id: 'a', dueDate: '2026-12-23' })];
  const r = shiftMissedTasks({ tasks: tasks as any, projects: [], events: [], schedule, today: '2026-12-22' });
  assert.equal(r.moved, 0);
  assert.equal(r.tasks, tasks);
});
