import test from 'node:test';
import assert from 'node:assert/strict';
import { getMoonPhase, getMoonPhaseForDateString, getUpcomingMoonEvents } from './moonPhase';

const dayDiff = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86_400_000);

test('moon phase matches known full and new moons', () => {
  assert.equal(getMoonPhaseForDateString('2025-01-13')?.key, 'full');
  assert.equal(getMoonPhaseForDateString('2025-01-29')?.key, 'new');
  assert.equal(getMoonPhaseForDateString('2026-03-03')?.key, 'full');
  assert.equal(getMoonPhaseForDateString('not-a-date'), null);
  const m = getMoonPhase(new Date(2025, 0, 13, 12));
  assert.ok(m.illumination > 95);
  assert.ok(m.theme.length > 0);
});

test('upcoming moon events are close to real dates', () => {
  const ev = getUpcomingMoonEvents(new Date(2025, 0, 1, 12));
  assert.ok(dayDiff(ev.fullMoon, '2025-01-13') <= 1, ev.fullMoon);
  assert.ok(dayDiff(ev.newMoon, '2025-01-29') <= 1, ev.newMoon);
});
