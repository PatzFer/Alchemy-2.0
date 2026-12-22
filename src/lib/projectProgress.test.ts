import test from 'node:test';
import assert from 'node:assert/strict';
import { projectProgress, projectsInProgress, deadlineLabel } from './projectProgress';

const proj: any = { id: 'p1', title: 'Passief inkomen', realm: 'mariluna', status: 'active', taskIds: ['t3'], progress: 0 };
const tasks: any[] = [
  { id: 't1', projectId: 'p1', title: 'Onderwerp kiezen', status: 'completed', createdAt: '2026-12-01' },
  { id: 't2', projectId: 'p1', title: 'Tekst schrijven', status: 'todo', createdAt: '2026-12-03' },
  { id: 't3', title: 'Prijs bepalen', status: 'todo', createdAt: '2026-12-02' },
  { id: 't4', projectId: 'other', title: 'Niet van mij', status: 'todo', createdAt: '2026-11-01' },
];

test('progress counts steps of the project and picks the oldest open step', () => {
  const p = projectProgress(proj, tasks);
  assert.deepEqual([p.done, p.total, p.percent, p.nextStep?.id], [1, 3, 33, 't3']);
  assert.equal(projectProgress({ ...proj, id: 'x', taskIds: [] }, tasks).percent, 0);
});

test('only projects she is working on, active first', () => {
  const list = projectsInProgress([
    { ...proj, id: 'a', status: 'planning' },
    { ...proj, id: 'b', status: 'on_hold' },
    { ...proj, id: 'c', status: 'active' },
    { ...proj, id: 'd', status: 'completed' },
    { ...proj, id: 'e', status: 'active', realm: 'personal' },
  ]);
  assert.deepEqual(list.map((p) => p.id), ['c', 'a']);
});

test('deadline in plain words', () => {
  assert.equal(deadlineLabel('2027-03-06', '2026-12-22'), 'nog 10 weken');
  assert.equal(deadlineLabel('2026-12-25', '2026-12-22'), 'nog 3 dagen');
  assert.equal(deadlineLabel('2026-12-22', '2026-12-22'), 'vandaag');
  assert.equal(deadlineLabel('2026-12-20', '2026-12-22'), '2 dagen te laat');
  assert.equal(deadlineLabel(undefined, '2026-12-22'), '');
});
