import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeWeekFacts } from './brainRoutes';

test('week facts: only known numbers and short titles reach the AI', () => {
  const f = sanitizeWeekFacts({
    days: 7, avgSleepMins: 420, avgEnergy: 9, notes: 'geheim dagboek', topMood: 'Rustig',
    goals: [{ title: 'Me goed voelen in mijn kleren', stepsDone: 1, steps: 3, secret: 'x' }],
    lastWeekChosen: [{ text: 'Wandelen', done: true }, { text: '' }],
    movementTypes: ['Pilates', 42],
  });
  assert.equal(f.dagen, 7);
  assert.equal(f.gemiddeldeSlaapMinuten, 420);
  assert.equal(f.gemiddeldeEnergie1tot5, undefined);
  assert.equal(JSON.stringify(f).includes('geheim'), false);
  assert.deepEqual(f.doelen, [{ titel: 'Me goed voelen in mijn kleren', stappenGedaan: 1, stappen: 3 }]);
  assert.deepEqual(f.keuzesVorigeWeek, [{ wat: 'Wandelen', gedaan: true }]);
  assert.deepEqual(f.bewegingSoorten, ['Pilates']);
  assert.deepEqual(sanitizeWeekFacts(null).doelen, []);
});
