import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateRhythm, periodStarts, phaseForDay, rhythmLength, setPeriodFeel, toggleSign } from './bodyRhythm';

test('zonder aanduiding: geen schatting', () => {
  assert.equal(estimateRhythm({ days: [] }, '2026-12-25'), null);
});

test('één aanduiding: ruwe schatting met een maancyclus', () => {
  const s = setPeriodFeel(undefined, '2026-12-24', true);
  const e = estimateRhythm(s, '2026-12-25')!;
  assert.equal(e.day, 2);
  assert.equal(e.phase.id, 'menstrual');
  assert.equal(e.certainty, 'ruw');
  assert.equal(e.nextStart, '2027-01-23');
});

test('eigen ritme wordt geleerd; dagen kort na elkaar tellen als één keer', () => {
  let s = setPeriodFeel(undefined, '2026-10-26', true);
  s = setPeriodFeel(s, '2026-10-27', true);
  s = setPeriodFeel(s, '2026-11-24', true);
  s = setPeriodFeel(s, '2026-12-22', true);
  assert.deepEqual(periodStarts(s), ['2026-10-26', '2026-11-24', '2026-12-22']);
  assert.deepEqual(rhythmLength(s), { days: 29, fromOwnData: true });
  assert.equal(estimateRhythm(s, '2027-01-10')!.certainty, 'redelijk');
});

test('fases over een cyclus van 30 dagen', () => {
  assert.equal(phaseForDay(3, 30), 'menstrual');
  assert.equal(phaseForDay(9, 30), 'follicular');
  assert.equal(phaseForDay(16, 30), 'ovulation');
  assert.equal(phaseForDay(21, 30), 'luteal');
  assert.equal(phaseForDay(28, 30), 'premenstrual');
});

test('signalen aan- en uitvinken', () => {
  let s = toggleSign(undefined, '2026-12-25', 'pimples');
  assert.deepEqual(s.days[0].signs, ['pimples']);
  s = toggleSign(s, '2026-12-25', 'pimples');
  assert.equal(s.days.length, 0);
});

test('wat komt er nog: fases met datum in deze cyclus', async () => {
  const { upcomingPhases, phaseSegments } = await import('./bodyRhythm');
  const est = estimateRhythm(setPeriodFeel(undefined, '2026-12-24', true), '2026-12-25')!;
  const next = upcomingPhases(est);
  assert.equal(next[0].id, 'follicular');
  assert.equal(next[0].date, '2026-12-29');
  assert.equal(phaseSegments(30).length, 5);
  // Een cyclus verder: datums schuiven mee.
  const later = estimateRhythm(setPeriodFeel(undefined, '2026-12-24', true), '2027-01-25')!;
  assert.equal(later.day, 3);
  assert.equal(upcomingPhases(later)[0].date, '2027-01-28');
});

test('één keuze per groep bij bloed en algemeen; echt bloed telt als regels', () => {
  let st = toggleSign(undefined, '2026-12-26', 'fine');
  st = toggleSign(st, '2026-12-26', 'tired');
  st = toggleSign(st, '2026-12-26', 'energetic');
  assert.deepEqual(st.days[0].signs, ['tired', 'energetic']);
  st = toggleSign(st, '2026-12-26', 'bleed_spot');
  assert.equal(st.days[0].periodFeel, undefined);
  st = toggleSign(st, '2026-12-26', 'bleed_full');
  assert.deepEqual(st.days[0].signs, ['tired', 'energetic', 'bleed_full']);
  assert.equal(st.days[0].periodFeel, true);
});
