import test from 'node:test';
import assert from 'node:assert/strict';
import { LENORMAND, drawCard, ritualMoment, upsertRitual, ritualStreak, ritualPatterns, ritualNudge } from './dailyRitual';

test('36 unique Lenormand cards', () => {
  assert.equal(LENORMAND.length, 36);
  assert.equal(new Set(LENORMAND.map((c) => c.n)).size, 36);
  for (let i = 0; i < 200; i++) { const n = drawCard(); assert.ok(n >= 1 && n <= 36); }
  assert.notEqual(drawCard(() => 0, 1), 1);
  assert.equal(drawCard(() => 0.999), 36);
});

test('moments and upsert', () => {
  assert.equal(ritualMoment(8), 'morning');
  assert.equal(ritualMoment(15), 'day');
  assert.equal(ritualMoment(19), 'evening');
  let l = upsertRitual([], '2026-12-21', { card: 5 });
  l = upsertRitual(l, '2026-12-21', { eveningLine: 'Goed' });
  assert.deepEqual(l, [{ date: '2026-12-21', card: 5, eveningLine: 'Goed' }]);
});

test('streak counts consecutive days, today optional', () => {
  const r = [{ date: '2026-12-20', card: 1 }, { date: '2026-12-19', card: 2 }, { date: '2026-12-17', card: 3 }];
  assert.equal(ritualStreak(r, [], '2026-12-21'), 2);
  assert.equal(ritualStreak([{ date: '2026-12-21', card: 4 }, ...r], [], '2026-12-21'), 3);
  assert.equal(ritualStreak([], [{ date: '2026-12-21', realm: 'personal' } as any], '2026-12-21'), 1);
  assert.equal(ritualStreak([], [{ date: '2026-12-21', realm: 'mariluna' } as any], '2026-12-21'), 0);
});

test('patterns need enough data', () => {
  assert.deepEqual(ritualPatterns([], [], '2026-12-21'), []);
  const days = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'];
  const r = days.map((date, i) => ({ date, card: 31, intentionKept: (i % 2 ? 'ja' : 'nee') as any }));
  const p = ritualPatterns(r, [], '2026-12-21').map((x) => x.text).join(' ');
  assert.match(p, /laatste 6 intenties lukten er 3 helemaal/);
  assert.match(p, /De Zon kwam 6 keer/);
});

test('nudge only when useful, softer on low energy', () => {
  const intention = { title: 'Website teksten', completed: false } as any;
  assert.equal(ritualNudge({ hour: 10, intention }), null);
  assert.match(ritualNudge({ hour: 15, intention })!, /timer op 10 minuten/);
  assert.match(ritualNudge({ hour: 19, intention })!, /zetel/);
  assert.match(ritualNudge({ hour: 15, intention, energy: 1 })!, /kleiner/);
  assert.equal(ritualNudge({ hour: 15, intention: { ...intention, completed: true } }), null);
  assert.equal(ritualNudge({ hour: 22, intention }), null);
  assert.equal(ritualNudge({ hour: 15 }), null);
});

test('al vanaf 3 kaarten in een week: de rode draad', () => {
  const r = [
    { date: '2026-12-21', card: 12 },
    { date: '2026-12-22', tarot: 19 },
    { date: '2026-12-23', tarot: 0 },
  ];
  const p = ritualPatterns(r, [], '2026-12-25').map((x) => x.text).join(' ');
  assert.match(p, /Je kaarten deze week/);
});
