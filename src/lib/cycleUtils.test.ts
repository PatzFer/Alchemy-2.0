import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCycleStatus, hasValidCycleAnchor, getMarilunaCycleHint } from './cycleUtils';
import type { CycleProfile } from '../types';

const profile = (overridePhase?: CycleProfile['overridePhase']): CycleProfile => ({
  lastPeriodStartDate: '2026-11-01',
  averageCycleLength: 28,
  averagePeriodLength: 5,
  history: [{ id: 'period-1', startDate: '2026-11-01', confirmedByUser: true }],
  trackingEnabled: true,
  privacyLocked: true,
  lastUpdated: '2026-11-01',
  overridePhase,
  bleedingType: 'natural',
});

test('a logged period date anchors an estimate but does not claim the current phase is user-confirmed', () => {
  const status = calculateCycleStatus(profile(), '2026-11-19');
  assert.equal(status.cycleDay, 19);
  assert.equal(status.phaseConfidence, 'Estimated Model');
});

test('only an explicit phase override is labeled user-confirmed', () => {
  const status = calculateCycleStatus(profile('luteal'), '2026-11-19');
  assert.equal(status.activePhase, 'luteal');
  assert.equal(status.isOverridden, true);
  assert.equal(status.phaseConfidence, 'User-Confirmed');
});


test('cycle tracking requires a real, non-future period start date', () => {
  assert.equal(hasValidCycleAnchor(profile(), '2026-11-19'), true);
  assert.equal(hasValidCycleAnchor({ ...profile(), lastPeriodStartDate: '' }, '2026-11-19'), false);
  assert.equal(hasValidCycleAnchor({ ...profile(), lastPeriodStartDate: 'not-a-date' }, '2026-11-19'), false);
  assert.equal(hasValidCycleAnchor({ ...profile(), lastPeriodStartDate: '2026-02-31' }, '2026-11-19'), false);
  assert.equal(hasValidCycleAnchor({ ...profile(), lastPeriodStartDate: '2026-11-20' }, '2026-11-19'), false);
});


test('date-only cycle calculations remain stable across daylight-saving boundary dates', () => {
  const status = calculateCycleStatus({
    ...profile(),
    lastPeriodStartDate: '2026-03-01',
    averageCycleLength: 28,
    history: [{ id: 'period-dst', startDate: '2026-03-01', confirmedByUser: true }],
  }, '2026-03-22');
  assert.equal(status.cycleDay, 22);
  assert.equal(status.nextPeriodDate, '2026-03-29');
});

test('cycle calculations use the exact date-only anchor rather than a timezone-shifted instant', () => {
  const status = calculateCycleStatus({
    ...profile(),
    lastPeriodStartDate: '2026-10-25',
    averageCycleLength: 28,
    history: [{ id: 'period-autumn', startDate: '2026-10-25', confirmedByUser: true }],
  }, '2026-11-01');
  assert.equal(status.cycleDay, 8);
});

test('Mariluna only gets a phase hint after an explicit opt-in, never dates', () => {
  assert.equal(getMarilunaCycleHint(profile(), '2026-11-19'), undefined);
  assert.equal(getMarilunaCycleHint({ ...profile(), shareWithMariluna: false }, '2026-11-19'), undefined);
  assert.equal(getMarilunaCycleHint({ ...profile(), shareWithMariluna: true, trackingEnabled: false }, '2026-11-19'), undefined);
  const hint = getMarilunaCycleHint({ ...profile(), shareWithMariluna: true }, '2026-11-19');
  assert.ok(hint);
  assert.deepEqual(Object.keys(hint!).sort(), ['focus', 'title']);
  assert.ok(!/\d{4}-\d{2}-\d{2}/.test(JSON.stringify(hint)));
});
