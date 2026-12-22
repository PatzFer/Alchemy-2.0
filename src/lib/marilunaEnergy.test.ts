import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, limitWarnings, wouldExceed, normalizeEnergyState, energyWord, energyForJarvis } from './marilunaEnergy';
import type { MarilunaEnergyState } from '../types';

const state: MarilunaEnergyState = {
  limits: { beurs: 1 },
  entries: [
    { id: '1', date: '2026-11-08', kind: 'beurs', title: 'Beurs Gent', revenue: 300, hours: 12, energy: -2 },
    { id: '2', date: '2026-11-22', kind: 'beurs', title: 'Beurs Brugge', revenue: 200, hours: 10, energy: -1 },
    { id: '3', date: '2026-11-15', kind: 'sessie', title: 'Sessie Anna', revenue: 90, hours: 1.5, energy: 2 },
    { id: '4', date: '2027-01-10', kind: 'beurs', title: 'Gepland', energy: 0 },
  ],
};

test('summary per kind uses only what already happened', () => {
  const s = summarize(state.entries, '2026-12-22');
  const beurs = s.find((x) => x.kind === 'beurs')!;
  assert.equal(beurs.count, 2);
  assert.equal(beurs.revenue, 500);
  assert.equal(beurs.perHour, 22.73);
  assert.equal(beurs.avgEnergy, -1.5);
  assert.equal(energyWord(beurs.avgEnergy), 'kost energie');
  assert.equal(energyWord(s.find((x) => x.kind === 'sessie')!.avgEnergy), 'geeft energie');
});

test('warns when over her own limit, also for planned months', () => {
  assert.deepEqual(limitWarnings(state, '2026-11'), ['november 2026: 2 beurzen, je eigen grens is 1.']);
  assert.deepEqual(limitWarnings(state, '2026-12'), []);
  assert.match(wouldExceed(state, 'beurs', '2027-01-20')!, /nummer 2 in januari 2027/);
  assert.equal(wouldExceed(state, 'sessie', '2027-01-20'), null);
});

test('stored data is cleaned', () => {
  const n = normalizeEnergyState({ entries: [{ id: 'x', date: '2026-01-01', kind: 'raar', energy: 1 }, state.entries[0]], limits: { beurs: '2', sessie: -1 } });
  assert.equal(n.entries.length, 1);
  assert.deepEqual(n.limits, { beurs: 2 });
  assert.equal(energyForJarvis({ entries: [], limits: {} }, '2026-12-22'), undefined);
});
