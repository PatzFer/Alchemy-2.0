import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeWeekFacts } from './brainRoutes';

test('week facts: only known numbers and short titles reach the AI', () => {
  const f = sanitizeWeekFacts({
    days: 7, avgSleepMins: 420, avgEnergy: 9, notes: 'geheim dagboek', topMood: 'Rustig',
    goals: [{ title: 'Me goed voelen in mijn kleren', stepsDone: 1, steps: 3, nextStep: '3 outfits passen', secret: 'x' }],
    lastWeekChosen: [{ text: 'Wandelen', done: true }, { text: '' }],
    movementTypes: ['Pilates', 42],
  });
  assert.equal(f.dagen, 7);
  assert.equal(f.gemiddeldeSlaapMinuten, 420);
  assert.equal(f.gemiddeldeEnergie1tot5, undefined);
  assert.equal(JSON.stringify(f).includes('geheim'), false);
  assert.deepEqual(f.doelen, [{ titel: 'Me goed voelen in mijn kleren', stappenGedaan: 1, stappen: 3, volgendeStap: '3 outfits passen' }]);
  assert.deepEqual(f.keuzesVorigeWeek, [{ wat: 'Wandelen', gedaan: true }]);
  assert.deepEqual(f.bewegingSoorten, ['Pilates']);
  assert.deepEqual(sanitizeWeekFacts(null).doelen, []);
});

test('food estimate: only sane numbers are accepted', async () => {
  const { sanitizeFoodEstimate } = await import('./brainRoutes');
  assert.deepEqual(sanitizeFoodEstimate({ kcal: '260.4', protein: 7.26 }), { kcal: 260, protein: 7.3 });
  assert.deepEqual(sanitizeFoodEstimate({ kcal: 200, protein: -3 }), { kcal: 200, protein: 0 });
  assert.equal(sanitizeFoodEstimate({ kcal: 0 }), null);
  assert.equal(sanitizeFoodEstimate({ kcal: 99999 }), null);
  assert.equal(sanitizeFoodEstimate('nonsense'), null);
});
