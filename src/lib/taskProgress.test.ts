import test from 'node:test';
import assert from 'node:assert/strict';
import { taskProgress } from './taskProgress';

const st = (completed: boolean, title = 'x') => ({ id: Math.random().toString(), title, completed });

test('progress from ticked subtasks', () => {
  assert.equal(taskProgress([]), null);
  assert.equal(taskProgress(undefined), null);
  assert.deepEqual(taskProgress([st(true), st(false)]), { done: 1, total: 2, percent: 50 });
  assert.deepEqual(taskProgress([st(true), st(false), st(false)]), { done: 1, total: 3, percent: 33 });
  assert.deepEqual(taskProgress([st(false), st(false)], true), { done: 2, total: 2, percent: 100 });
  assert.equal(taskProgress([st(false, '  ')]), null);
});
