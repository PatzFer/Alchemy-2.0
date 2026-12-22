import test from 'node:test';
import assert from 'node:assert/strict';
import { stepsLine } from './stepsGoal';

test('steps line: friendly per stage', () => {
  assert.match(stepsLine(2000, 4000, 10), /over de helft|Nog 2/);
  assert.match(stepsLine(3200, 4000, 10), /Bijna! Nog 800/);
  assert.match(stepsLine(4100, 4000, 10), /gehaald/);
  assert.match(stepsLine(0, 4000, 9), /jong/);
  assert.match(stepsLine(1500, 4000, 19), /avondwandelingetje/);
});
