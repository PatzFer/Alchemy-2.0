import test from 'node:test';
import assert from 'node:assert/strict';
import { CycleProfile } from '../types';
import { daysSinceLastBleeding, findRecurringSymptoms, findSymptomPatterns, getCycleCertainty, getCycleLengths, upsertSymptomLog, usesCyclePhases } from './cycleInsights';

// Tests that need phases use an explicit natural cycle; unset means "no fixed phases".
const base = (extra: Partial<CycleProfile> = {}): CycleProfile => ({
  lastPeriodStartDate: '2026-12-01', averageCycleLength: 28, averagePeriodLength: 5,
  history: [], trackingEnabled: true, privacyLocked: true, lastUpdated: '', bleedingType: 'natural', ...extra,
});
const h = (...dates: string[]) => dates.map((d, i) => ({ id: 'h' + i, startDate: d, confirmedByUser: true }));

test('default (e.g. hormonal IUD) has no ovulation day or phases, but notes still count', () => {
  const p = base({ bleedingType: undefined, history: h('2026-10-06', '2026-11-03') });
  assert.equal(usesCyclePhases(p), false);
  assert.equal(getCycleCertainty(p).showOvulation, false);
  assert.equal(getCycleCertainty(p).level, 'no_phases');
  // Old 'withdrawal' data behaves the same.
  assert.equal(getCycleCertainty(base({ bleedingType: 'withdrawal' })).level, 'no_phases');
  assert.equal(getCycleCertainty(base({ bleedingType: 'irregular' })).level, 'no_phases');
});

test('without fixed phases, recurring symptoms and days since bleeding still work', () => {
  const p = base({
    bleedingType: 'irregular',
    lastPeriodStartDate: '2026-12-10',
    symptomLogs: [
      { id: 'a', date: '2026-11-01', symptoms: ['headache'] },
      { id: 'b', date: '2026-11-20', symptoms: ['headache', 'cramps'] },
      { id: 'c', date: '2026-12-15', symptoms: ['headache'] },
      { id: 'd', date: '2026-08-01', symptoms: ['headache'] }, // too old
    ],
  });
  const rec = findRecurringSymptoms(p, '2026-12-20');
  assert.equal(rec.length, 1);
  assert.equal(rec[0].symptom, 'headache');
  assert.equal(rec[0].count, 3);
  assert.equal(daysSinceLastBleeding(p, '2026-12-20'), 11);
});

test('even an old "natural" setting never brings back phases or an ovulation day', () => {
  const p = base({ history: h('2026-09-01', '2026-09-24', '2026-10-30') });
  assert.deepEqual(getCycleLengths(p), [23, 36, 32]);
  assert.equal(usesCyclePhases(p), false);
  const c = getCycleCertainty(p);
  assert.equal(c.level, 'no_phases');
  assert.equal(c.showOvulation, false);
});

test('a pattern needs the same symptom in at least two cycles', () => {
  const p = base({
    history: h('2026-10-06', '2026-11-03'),
    symptomLogs: [
      { id: 'a', date: '2026-10-03', symptoms: ['headache'] },
      { id: 'b', date: '2026-10-31', symptoms: ['headache', 'cramps'] },
      { id: 'c', date: '2026-11-29', symptoms: ['headache'] },
      { id: 'd', date: '2026-11-15', symptoms: ['fatigue'] },
    ],
  });
  const patterns = findSymptomPatterns(p);
  assert.equal(patterns.length, 1);
  assert.equal(patterns[0].symptom, 'headache');
  assert.equal(patterns[0].cycles, 3);
  assert.match(patterns[0].text, /vóór je menstruatie/);
});

test('upsert replaces per date and an empty entry removes it', () => {
  let logs = upsertSymptomLog([], { id: '1', date: '2026-12-01', symptoms: ['cramps'] });
  logs = upsertSymptomLog(logs, { id: '2', date: '2026-12-01', symptoms: ['headache'], bleeding: 'light' });
  assert.equal(logs.length, 1);
  assert.deepEqual(logs[0].symptoms, ['headache']);
  logs = upsertSymptomLog(logs, { id: '3', date: '2026-12-01', symptoms: [], bleeding: 'none' });
  assert.equal(logs.length, 0);
});

test('no ovulation phase is shown, whatever the bleeding type', async () => {
  const { calculateCycleStatus, getMarilunaCycleHint } = await import('./cycleUtils');
  const day14 = '2026-12-14';
  for (const bleedingType of ['natural', 'irregular', 'withdrawal'] as const) {
    assert.notEqual(calculateCycleStatus(base({ bleedingType }), day14).estimatedPhase, 'ovulatory');
    assert.equal(getMarilunaCycleHint(base({ bleedingType, shareWithMariluna: true }), day14), undefined);
  }
});
