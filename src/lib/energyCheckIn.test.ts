import test from 'node:test';
import assert from 'node:assert/strict';
import { energyLabel, isLowEnergy, nextLocalDate } from './energyCheckIn';

test('nextLocalDate rolls over months and years', () => {
  assert.equal(nextLocalDate('2026-12-31'), '2027-01-01');
  assert.equal(nextLocalDate('2026-02-28'), '2026-03-01');
});

test('energy helpers', () => {
  assert.equal(isLowEnergy('low'), true);
  assert.equal(isLowEnergy('normal'), false);
  assert.equal(energyLabel('very_low'), 'zeer laag');
  assert.equal(energyLabel(undefined), undefined);
});
