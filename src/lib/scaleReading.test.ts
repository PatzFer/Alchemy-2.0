import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanScaleReading, importSummary, readingToProgressLog, scaleOverview } from './scaleReading';
import { parseRenphoCsv } from './renphoCsv';
import type { ProgressLog } from '../types';

const today = '2026-12-21';

test('cleanScaleReading keeps sane values and drops impossible ones', () => {
  const r = cleanScaleReading({ date: '2026-12-20', weightKg: '64,25', bodyFatPercentage: 31.44, muscleMassPercentage: 250, hydrationPercentage: '52 %', visceralFat: 6.4, bmrKcal: '1310 kcal' }, today);
  assert.deepEqual(r, { date: '2026-12-20', weightKg: 64.3, bodyFatPercentage: 31.4, hydrationPercentage: 52, visceralFat: 6, bmrKcal: 1310 });
});

test('cleanScaleReading converts pounds and fixes future or bad dates', () => {
  const r = cleanScaleReading({ date: '2027-05-01', weight: 141.5, weightUnit: 'lb' }, today);
  assert.equal(r?.date, today);
  assert.equal(r?.weightKg, 64.2);
  assert.equal(cleanScaleReading({ date: 'gisteren', weightKg: 64 }, today)?.date, today);
});

test('cleanScaleReading returns null when nothing usable', () => {
  assert.equal(cleanScaleReading({ weightKg: 5 }, today), null);
  assert.equal(cleanScaleReading(null, today), null);
});

test('readingToProgressLog maps composition', () => {
  const log = readingToProgressLog({ date: today, weightKg: 64, visceralFat: 6 }, 'screenshot');
  assert.equal(log.weightKg, 64);
  assert.deepEqual(log.composition, { visceralFat: 6 });
  assert.match(log.recordedFact!, /screenshot/);
});

test('importSummary counts new and changed days', () => {
  const existing: ProgressLog[] = [{ id: 'a', date: '2026-12-01', weightKg: 65 }, { id: 'b', date: '2026-12-02', weightKg: 64.8 }];
  const incoming: ProgressLog[] = [
    { id: 'x', date: '2026-12-01', weightKg: 65 },
    { id: 'y', date: '2026-12-02', weightKg: 64.6 },
    { id: 'z', date: '2026-12-03', weightKg: 64.5 },
  ];
  assert.deepEqual(importSummary(existing, incoming), { total: 3, newCount: 1, updatedCount: 1, from: '2026-12-01', to: '2026-12-03' });
});

test('scaleOverview describes latest weigh-in without judgement', () => {
  assert.match(scaleOverview([], today).line, /Nog geen weging/);
  const o = scaleOverview([{ id: '1', date: '2026-12-10', weightKg: 65 }, { id: '2', date: '2026-12-20', weightKg: 64.6 }], today);
  assert.equal(o.deltaKg, -0.4);
  assert.match(o.line, /gisteren: 64,6 kg\. −0,4 kg sinds vorige keer\./);
  const old = scaleOverview([{ id: '1', date: '2026-12-01', weightKg: 65 }], today);
  assert.match(old.line, /20 dagen geleden.*weegschaal/);
});

test('renpho csv picks up visceral fat and BMR', () => {
  const csv = 'Time of Measurement,Weight(kg),Body Fat(%),Skeletal Muscle(%),Body Water(%),Visceral Fat,BMR(kcal)\n2026-12-20 07:30:00,64.6,31.2,38.1,51.9,6,1305\n';
  const [log] = parseRenphoCsv(csv);
  assert.equal(log.composition?.visceralFat, 6);
  assert.equal(log.composition?.bmrKcal, 1305);
  assert.equal(log.composition?.bodyFatPercentage, 31.2);
});
