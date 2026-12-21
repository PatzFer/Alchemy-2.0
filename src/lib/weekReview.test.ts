import test from 'node:test';
import assert from 'node:assert/strict';
import { collectMarilunaFacts, collectPersonalFacts, currentWeekChoices, localReview, reviewInviteDue, reviewWeekFor, weekOf, type WeekReview } from './weekReview';
import type { DailyCheckIn, MovementSession, Task } from '../types';

const ci = (date: string, energy: DailyCheckIn['energy'], sleepTime = '23:00', wakeTime = '07:00'): DailyCheckIn => ({ id: date, date, energy, sleepTime, wakeTime, timestamp: '' });
const ms = (date: string, mins: number): MovementSession => ({ id: date, date, title: 'Wandelen', type: 'walking', plannedDurationMins: mins, actualDurationMins: mins, intensity: 'gentle', completed: true, exercises: [] });

test('week ranges: Sunday reviews this week, Monday the week before', () => {
  assert.deepEqual(weekOf('2026-12-23'), { weekKey: '2026-12-21', start: '2026-12-21', end: '2026-12-27' });
  assert.equal(reviewWeekFor('2026-12-27').weekKey, '2026-12-21'); // zondag
  assert.equal(reviewWeekFor('2026-12-28').weekKey, '2026-12-21'); // maandag erna
});

test('invite shows Sunday afternoon and Mon/Tue until done', () => {
  assert.equal(reviewInviteDue('2026-12-27', 10), null);
  assert.equal(reviewInviteDue('2026-12-27', 15)?.weekKey, '2026-12-21');
  assert.equal(reviewInviteDue('2026-12-29', 9)?.weekKey, '2026-12-21');
  assert.equal(reviewInviteDue('2026-12-30', 9), null); // woensdag
  const done = [{ weekKey: '2026-12-21' } as WeekReview];
  assert.equal(reviewInviteDue('2026-12-28', 9, done), null);
});

test('personal facts stay personal and count the right week', () => {
  const range = weekOf('2026-12-27');
  const tasks: Task[] = [
    { id: '1', title: 'a', realm: 'personal', status: 'completed', completedAt: '2026-12-22T10:00:00Z' } as Task,
    { id: '2', title: 'b', realm: 'mariluna', status: 'completed', completedAt: '2026-12-22T10:00:00Z' } as Task,
    { id: '3', title: 'c', realm: 'personal', status: 'completed', completedAt: '2026-12-10T10:00:00Z' } as Task,
  ];
  const f = collectPersonalFacts({
    range, today: '2026-12-27',
    checkIns: [ci('2026-12-21', 'low', '01:00', '07:00'), ci('2026-12-22', 'good'), ci('2026-12-14', 'high')],
    water: { bottleVolumeMl: 750, defaultTargetBottles: 4, history: [{ date: '2026-12-21', bottles: 4, volumeMl: 3000 }, { date: '2026-12-22', bottles: 2, volumeMl: 1500 }] },
    movement: [ms('2026-12-22', 30), ms('2026-12-24', 20), ms('2026-12-10', 60)],
    progressLogs: [{ id: 'a', date: '2026-12-21', weightKg: 65 }, { id: 'b', date: '2026-12-26', weightKg: 64.4 }],
    tasks,
  });
  assert.equal(f.days, 7);
  assert.equal(f.checkIns, 2);
  assert.equal(f.avgSleepMins, 7 * 60);
  assert.equal(f.lowEnergyDays, 1);
  assert.equal(f.waterOnTargetDays, 1);
  assert.equal(f.movementSessions, 2);
  assert.equal(f.movementMinutes, 50);
  assert.equal(f.weightChangeKg, -0.6);
  assert.equal(f.tasksDone, 1);
  const m = collectMarilunaFacts({ range, tasks });
  assert.equal(m.tasksDone, 1);
});

test('local review is honest with empty weeks and suggests things', () => {
  const empty = collectPersonalFacts({ range: weekOf('2026-12-27'), today: '2026-12-27' });
  const r = localReview(empty);
  assert.match(r.story, /weinig/);
  assert.ok(r.suggestions.length >= 2);
});

test('chosen items show on Vandaag the week after', () => {
  const review = { weekKey: '2026-12-21', end: '2026-12-27', chosen: [{ text: 'x', done: false }] } as WeekReview;
  assert.ok(currentWeekChoices('2026-12-29', [review]));
  assert.equal(currentWeekChoices('2027-01-04', [review]), null);
});
