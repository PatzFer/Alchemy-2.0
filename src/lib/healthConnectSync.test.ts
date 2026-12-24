import test from 'node:test';
import assert from 'node:assert/strict';
import type { MovementSession, ProgressLog } from '../types';
import { applyHcRecords, formatPairCode, mapActivity, normalizeHcRecord, normalizePairCode, type HcRecord } from './healthConnectSync';

const today = '2026-12-21';

test('normalizeHcRecord validates body records', () => {
  const r = normalizeHcRecord({ kind: 'body', key: 'weight:abc', time: '2026-12-21T07:31:00Z', date: '2026-12-21', weightKg: 64.33, bodyFatPercentage: 31.2, bmrKcal: 1304.6, source: 'com.renpho.health' });
  assert.deepEqual(r, { kind: 'body', key: 'weight:abc', time: '2026-12-21T07:31:00Z', date: '2026-12-21', weightKg: 64.3, bodyFatPercentage: 31.2, bmrKcal: 1305, bodyWaterKg: undefined, leanMassKg: undefined, boneMassKg: undefined, source: 'com.renpho.health' });
  assert.equal(normalizeHcRecord({ kind: 'body', key: 'w:1', time: 'x', date: today, weightKg: 64 }), null);
  assert.equal(normalizeHcRecord({ kind: 'body', key: 'w:1', time: '2026-12-21T07:31:00Z', date: today, weightKg: 4 }), null);
  assert.equal(normalizeHcRecord({ kind: 'body', key: 'bad key!', time: '2026-12-21T07:31:00Z', date: today, weightKg: 64 }), null);
});

test('normalizeHcRecord validates steps and exercise', () => {
  assert.deepEqual(normalizeHcRecord({ kind: 'steps', key: 'steps:2026-12-21', date: today, count: 8421.4 }), { kind: 'steps', key: 'steps:2026-12-21', date: today, count: 8421, source: undefined });
  assert.equal(normalizeHcRecord({ kind: 'steps', key: 'steps:x', date: today, count: -1 }), null);
  const e = normalizeHcRecord({ kind: 'exercise', key: 'ex:1', date: today, start: '2026-12-21T10:00:00Z', end: '2026-12-21T10:40:00Z', durationMins: 40, activity: 'WALKING' });
  assert.equal(e?.kind, 'exercise');
  assert.equal(normalizeHcRecord({ kind: 'heart', key: 'h:1', date: today }), null);
});

test('mapActivity covers common activities', () => {
  assert.equal(mapActivity('walking').activityType, 'walking');
  assert.equal(mapActivity('strength_training').type, 'strength');
  assert.equal(mapActivity('swimming_pool').activityType, 'swimming');
  assert.equal(mapActivity('biking').title, 'Fietsen');
  assert.equal(mapActivity('something_new').activityType, 'other');
});

const records: HcRecord[] = [
  { kind: 'body', key: 'w:1', time: '2026-12-20T07:00:00Z', date: '2026-12-20', weightKg: 64.8 },
  { kind: 'body', key: 'f:1', time: '2026-12-20T07:00:00Z', date: '2026-12-20', bodyFatPercentage: 31.5 },
  { kind: 'body', key: 'w:2', time: '2026-12-21T07:00:00Z', date: '2026-12-21', weightKg: 64.4, bodyWaterKg: 33.5 },
  { kind: 'exercise', key: 'ex:1', date: '2026-12-21', start: '2026-12-21T10:00:00Z', end: '2026-12-21T10:40:00Z', durationMins: 40, activity: 'walking' },
  { kind: 'exercise', key: 'ex:2', date: '2026-12-21', start: '2026-12-21T12:00:00Z', end: '2026-12-21T12:04:00Z', durationMins: 4, activity: 'walking' },
  { kind: 'steps', key: 'steps:2026-12-21', date: '2026-12-21', count: 6500 },
];

test('applyHcRecords merges body per day, keeps own measurements, adds sessions and steps', () => {
  const existing: ProgressLog[] = [{ id: 'own', date: '2026-12-20', weightKg: 65, measurements: { waistCm: 70 } as any, feelingNotes: 'moe' }];
  const out = applyHcRecords({ progressLogs: existing, movementHistory: [], today }, records);
  const day20 = out.progressLogs.find((l) => l.date === '2026-12-20')!;
  assert.equal(day20.weightKg, 64.8);
  assert.equal(day20.composition?.bodyFatPercentage, 31.5);
  assert.equal(day20.feelingNotes, 'moe');
  assert.deepEqual(day20.measurements, { waistCm: 70 });
  const day21 = out.progressLogs.find((l) => l.date === '2026-12-21')!;
  assert.equal(day21.composition?.hydrationPercentage, 52);
  // De echte wandeling (40 min) plus de rest van je stappen: 6500 ≈ 65 min, dus nog 25 min.
  assert.equal(out.movementHistory.length, 2);
  assert.equal(out.movementHistory.find((m) => m.id === 'hc-ex:1')!.title, 'Wandelen');
  assert.equal(out.movementHistory.find((m) => m.id === 'steps-2026-12-21')!.actualDurationMins, 25);
  assert.equal(out.todaySteps, 6500);
  assert.deepEqual(out.summary, { weighIns: 2, sessions: 1, stepsDays: 1 });
});

test('applyHcRecords is idempotent and skips manual duplicates', () => {
  const first = applyHcRecords({ progressLogs: [], movementHistory: [], today }, records);
  const second = applyHcRecords({ progressLogs: first.progressLogs, movementHistory: first.movementHistory, today }, records);
  assert.equal(second.movementHistory.length, 2);
  assert.equal(second.progressLogs.length, 2);
  const manual: MovementSession = { id: 'm', date: '2026-12-21', title: 'Wandeling', type: 'walking', activityType: 'walking', plannedDurationMins: 45, actualDurationMins: 45, intensity: 'gentle', completed: true, exercises: [] };
  const withManual = applyHcRecords({ progressLogs: [], movementHistory: [manual], today }, records);
  assert.equal(withManual.movementHistory.filter((m) => !m.id.startsWith('steps-')).length, 1);
  assert.equal(withManual.summary.sessions, 0);
  assert.equal(withManual.movementHistory.find((m) => m.id === 'steps-2026-12-21')!.actualDurationMins, 20);
});

test('pair codes', () => {
  assert.equal(normalizePairCode('abcd-efgh'), 'ABCDEFGH');
  assert.equal(normalizePairCode('ABCD-EFG0'), null);
  assert.equal(normalizePairCode('short'), null);
  assert.equal(formatPairCode('ABCDEFGH'), 'ABCD-EFGH');
});

test('steps count as movement: one walk per day, updated, no double counting', () => {
  const base = { progressLogs: [], movementHistory: [], today: '2026-12-22' };
  const r1 = applyHcRecords(base, [
    { kind: 'steps', date: '2026-12-21', count: 8000 } as any,
    { kind: 'steps', date: '2026-12-22', count: 800 } as any,
  ]);
  const walk = r1.movementHistory.find((m) => m.id === 'steps-2026-12-21')!;
  assert.equal(walk.actualDurationMins, 80);
  assert.equal(walk.type, 'walking');
  assert.equal(walk.completed, true);
  assert.equal(r1.movementHistory.some((m) => m.date === '2026-12-22'), false, 'te weinig stappen telt niet');

  // Later meer stappen dezelfde dag: zelfde sessie, langer. Herhalen geeft geen dubbels.
  const r2 = applyHcRecords({ ...base, movementHistory: r1.movementHistory }, [{ kind: 'steps', date: '2026-12-21', count: 10000 } as any]);
  const r3 = applyHcRecords({ ...base, movementHistory: r2.movementHistory }, [{ kind: 'steps', date: '2026-12-21', count: 9000 } as any]);
  assert.equal(r3.movementHistory.filter((m) => m.date === '2026-12-21').length, 1);
  assert.equal(r3.movementHistory[0].actualDurationMins, 100);

  // Een echte wandeling die dag gaat ervan af.
  const withWalk = [{ id: 'w', date: '2026-12-21', title: 'Wandeling', type: 'walking', activityType: 'walking', plannedDurationMins: 30, actualDurationMins: 30, intensity: 'gentle', completed: true, exercises: [] } as any];
  const r4 = applyHcRecords({ ...base, movementHistory: withWalk }, [{ kind: 'steps', date: '2026-12-21', count: 8000 } as any]);
  assert.equal(r4.movementHistory.find((m) => m.id === 'steps-2026-12-21')!.actualDurationMins, 50);
});

test('stappenlog: ook kleine aantallen, hoogste wint, laatste 60 dagen', async () => {
  const { mergeStepsLog, applyHcRecords } = await import('./healthConnectSync');
  const r = applyHcRecords({ progressLogs: [], movementHistory: [], today: '2026-12-24' }, [
    { kind: 'steps', key: 'steps-2026-12-22', date: '2026-12-22', count: 100 },
    { kind: 'steps', key: 'steps-2026-12-23', date: '2026-12-23', count: 2672 },
  ] as any);
  assert.deepEqual(r.stepsByDate, { '2026-12-22': 100, '2026-12-23': 2672 });
  const log = mergeStepsLog({ '2026-10-01': 5000, '2026-12-22': 300 }, r.stepsByDate, '2026-12-24');
  assert.deepEqual(log, { '2026-12-22': 300, '2026-12-23': 2672 });
});
