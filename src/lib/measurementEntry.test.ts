import test from 'node:test';
import assert from 'node:assert/strict';
import { addMeasurement, cleanMeasurementReading } from './measurementEntry';

test('oude meting komt op haar datum, en dezelfde dag wordt samengevoegd', () => {
  const base = { bodyMeasurementHistory: [{ id: 'a', date: '2026-12-01', unit: 'cm', waist: 88 }], progressLogs: [] } as any;
  const one = addMeasurement(base, { date: '2026-09-20', unit: 'cm', measurements: { waist: 90.9, hip: 120.5 } }, 1);
  assert.deepEqual(one.bodyMeasurementHistory!.map((h) => h.date), ['2026-09-20', '2026-12-01']);
  const two = addMeasurement(one, { date: '2026-09-20', unit: 'cm', measurements: { chest: 104.2 } }, 2);
  const sep = two.bodyMeasurementHistory!.filter((h) => h.date === '2026-09-20');
  assert.equal(sep.length, 1);
  assert.equal(sep[0].waist, 90.9);
  assert.equal(sep[0].chest, 104.2);
});

test('screenshot-cijfers: rare waarden en toekomstige datum vallen weg', () => {
  const r = cleanMeasurementReading({ date: '2026-09-20', waist: 90.9, hip: '120.5', chest: 9999, neck: 33.5 }, '2026-12-24');
  assert.deepEqual(r.values, { waist: 90.9, hip: 120.5 });
  assert.equal(r.date, '2026-09-20');
  assert.equal(r.neck, 33.5);
  assert.equal(cleanMeasurementReading({ date: '2027-01-01' }, '2026-12-24').date, undefined);
});

test('screenshot-cijfers als tekst met komma worden ook gelezen', () => {
  const r = cleanMeasurementReading({ waist: '87,4 cm', neck: '33,8' }, '2026-12-24');
  assert.equal(r.values.waist, 87.4);
  assert.equal(r.neck, 33.8);
});
