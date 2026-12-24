import test from 'node:test';
import assert from 'node:assert/strict';
import { checkInSummary, checkInTip, rhythmOverview, greeting } from './checkIn';
import type { DailyCheckIn } from '../types';

const ci = (date: string, energy: DailyCheckIn['energy'], sleepTime?: string, wakeTime?: string, mood?: DailyCheckIn['mood']): DailyCheckIn =>
  ({ id: date, date, energy, sleepTime, wakeTime, mood, timestamp: `${date}T08:00:00Z` });

test('summary and tip', () => {
  assert.equal(checkInSummary(ci('2026-12-21', 'good', '23:00', '07:30', 'calm')), '8u30 slaap · energie goed · rustig');
  assert.equal(checkInSummary(undefined), null);
  assert.match(checkInTip(ci('2026-12-21', 'low', '01:00', '06:30'))!, /Korte nacht/);
  assert.match(checkInTip(ci('2026-12-21', 'high', '23:00', '07:30'))!, /Goeie energie/);
});

test('rhythm overview fills the span and finds the sleep link', () => {
  const list = [
    ci('2026-12-21', 'low', '01:00', '07:00'),
    ci('2026-12-20', 'very_low', '01:30', '07:00'),
    ci('2026-12-19', 'good', '23:00', '07:30'),
    ci('2026-12-18', 'high', '22:30', '07:00'),
    ci('2026-12-17', 'good', '23:00', '07:00', 'overstimulated'),
  ];
  const r = rhythmOverview(list, '2026-12-21');
  assert.equal(r.days.length, 14);
  assert.equal(r.days[13].date, '2026-12-21');
  assert.equal(r.days[0].date, '2026-12-08');
  assert.equal(r.checkedIn, 5);
  assert.ok(r.insights.some((i) => /korter dan 7 uur/.test(i)));
});

test('no claims with little data', () => {
  const r = rhythmOverview([ci('2026-12-21', 'good', '23:00', '07:00')], '2026-12-21');
  assert.deepEqual(r.insights, []);
  assert.equal(r.avgEnergy, 4);
});

test('greeting by hour', () => {
  assert.equal(greeting(8), 'Goedemorgen');
  assert.equal(greeting(14), 'Goedemiddag');
  assert.equal(greeting(21), 'Goedenavond');
});

test('twee check-ins op dezelfde dag worden één: nieuwste waarde per veld', async () => {
  const { mergeCheckInsByDate, rhythmOverview } = await import('./checkIn');
  const list = [
    { id: 'a', date: '2026-12-24', energy: 'good', timestamp: '2026-12-24T08:00:00Z' },
    { id: 'b', date: '2026-12-24', energy: 'normal', sleepTime: '23:00', wakeTime: '07:00', timestamp: '2026-12-24T09:00:00Z' },
  ] as any;
  const m = mergeCheckInsByDate(list);
  assert.equal(m.length, 1);
  assert.equal(m[0].energy, 'normal');
  assert.equal(m[0].sleepTime, '23:00');
  const reversed = rhythmOverview([...list].reverse(), '2026-12-24', 1);
  assert.equal(reversed.days[0].sleepMins, 480);
});
