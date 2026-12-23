import test from 'node:test';
import assert from 'node:assert/strict';
import { getLocalClock, isQuietTime, planPushMessage, withMindfulDefaults, LocalClock } from './pushPlanner';
import type { CalendarEvent, Idea, Task } from '../types';

const clock = (date: string, hhmm: string, weekday = 3): LocalClock => {
  const [h, m] = hhmm.split(':').map(Number);
  return { date, minutes: h * 60 + m, weekday };
};
const task = (extra: Partial<Task>): Task => ({ id: 't', title: 'Kruidenthee bestellen', status: 'todo', priority: 'medium', dueDate: '2026-12-16', realm: 'personal', ...extra } as Task);
const event = (extra: Partial<CalendarEvent>): CalendarEvent => ({ id: 'e1', title: 'Cacaoceremonie', startTime: '10:30', endTime: '12:00', date: '2026-12-16', realm: 'mariluna', type: 'appointment', ...extra });
const idea = (i: number): Idea => ({ id: 'i' + i, title: 'Idee ' + i, status: 'raw', realm: 'mariluna' } as Idea);

test('local clock follows her time zone, not the server', () => {
  const c = getLocalClock(new Date('2026-12-16T07:30:00Z'), 'Europe/Brussels');
  assert.equal(c.date, '2026-12-16');
  assert.equal(c.minutes, 8 * 60 + 30);
  assert.equal(c.weekday, 3);
  const summer = getLocalClock(new Date('2026-07-01T22:30:00Z'), 'Europe/Brussels');
  assert.equal(summer.date, '2026-07-02');
  assert.equal(summer.minutes, 30);
});

test('quiet hours 21:00–08:30 wrap around midnight', () => {
  assert.equal(isQuietTime(21 * 60, '21:00', '08:30'), true);
  assert.equal(isQuietTime(3 * 60, '21:00', '08:30'), true);
  assert.equal(isQuietTime(8 * 60 + 29, '21:00', '08:30'), true);
  assert.equal(isQuietTime(8 * 60 + 30, '21:00', '08:30'), false);
  assert.equal(isQuietTime(20 * 60 + 59, undefined, undefined), false);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '22:00'), tasks: [task({})] }), null);
});

test('morning message names one thing, after quiet hours', () => {
  const m = planPushMessage({ clock: clock('2026-12-16', '09:00'), tasks: [task({}), task({ id: 't2', title: 'Belangrijk', priority: 'high' })] });
  assert.equal(m?.kind, 'morning');
  assert.match(m!.body, /"Belangrijk"/);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '08:00') }), null);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '08:00'), settings: { quietHoursEnd: '07:00' } as any })?.kind, 'morning');
});

test('an appointment in about an hour wins and is sent only once', () => {
  const input = { clock: clock('2026-12-16', '09:30'), calendarEvents: [event({})] };
  const m = planPushMessage(input);
  assert.equal(m?.kind, 'calendar');
  assert.match(m!.title, /10:30/);
  const again = planPushMessage({ ...input, deliveries: [{ kind: 'calendar', dedupe_key: m!.dedupeKey, local_date: '2026-12-16', sent_at: '' }] });
  assert.notEqual(again?.kind, 'calendar');
});

test('never more than the daily maximum (default 5)', () => {
  const deliveries = ['a', 'b', 'c', 'd', 'e'].map((k) => ({ kind: 'moon', dedupe_key: k, local_date: '2026-12-16', sent_at: '' }));
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '09:30'), calendarEvents: [event({})], deliveries }), null);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '09:30'), calendarEvents: [event({})], deliveries: deliveries.slice(0, 4) })?.kind, 'calendar');
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '09:30'), calendarEvents: [event({})], deliveries: deliveries.slice(0, 2), settings: { maxDailyFrequency: 2 } as any }), null);
});

test('only the kinds she switched on', () => {
  const settings = { pushKinds: { morning: false, calendar: false, life: false } } as any;
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '09:30'), calendarEvents: [event({})], tasks: [task({})], settings }), null);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '09:30'), settings: { enabled: false } as any, calendarEvents: [event({})] }), null);
});

test('"van eerder" is off by default, gentle and never counts', () => {
  const old = [task({ dueDate: '2026-12-01' }), task({ id: 'x', dueDate: '2026-12-02' })];
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '15:00'), tasks: old }), null);
  const m = planPushMessage({ clock: clock('2026-12-16', '15:00'), tasks: old, settings: { pushKinds: { from_earlier: true } } as any });
  assert.equal(m?.kind, 'from_earlier');
  assert.doesNotMatch(m!.body + m!.title, /\d/);
  assert.doesNotMatch(m!.body, /achterstallig|te laat|vergeten/i);
});

test('ideas at most once a week', () => {
  const ideas = [idea(1), idea(2), idea(3)];
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '15:00'), ideas })?.kind, 'ideas');
  const deliveries = [{ kind: 'ideas', dedupe_key: 'ideas:2026-12-12', local_date: '2026-12-12', sent_at: '' }];
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '15:00'), ideas, deliveries }), null);
});

test('monday week choice only when nothing is chosen', () => {
  const monday = clock('2026-12-14', '11:00', 1);
  assert.equal(planPushMessage({ clock: monday })?.kind, 'week_choice');
  const chosen = { ...idea(1), weekFocus: '2026-W51' } as Idea;
  assert.equal(planPushMessage({ clock: monday, ideas: [chosen], settings: { pushKinds: { life: false } } as any }), null);
});

test('never any cycle information in a notification', () => {
  const words = /cyclus|menstru|bloeding|eisprong|ovula|fase|spiraal/i;
  const ideas = [idea(1), idea(2), idea(3)];
  for (const hhmm of ['09:00', '09:30', '15:00', '19:00']) {
    for (const date of ['2026-12-14', '2026-12-16', '2026-12-24']) {
      const m = planPushMessage({ clock: clock(date, hhmm, 1), tasks: [task({ dueDate: date })], calendarEvents: [event({ date })], ideas, settings: { pushKinds: { from_earlier: true } } as any });
      if (m) assert.doesNotMatch(m.title + ' ' + m.body, words);
    }
  }
});

test('mindful defaults are applied once, then her own choice is kept', () => {
  const migrated = withMindfulDefaults({ maxDailyFrequency: 3, quietHoursStart: '22:00', quietHoursEnd: '07:00' } as any);
  assert.equal(migrated.maxDailyFrequency, 5);
  assert.equal(migrated.quietHoursStart, '21:00');
  assert.equal(migrated.quietHoursEnd, '08:30');
  const own = withMindfulDefaults({ ...migrated, maxDailyFrequency: 1 });
  assert.equal(own.maxDailyFrequency, 1);
  // Van v1 naar v2: alleen het maximum gaat naar 5, eigen stille uren blijven.
  const v1 = withMindfulDefaults({ mindfulDefaultsVersion: 1, maxDailyFrequency: 2, quietHoursStart: '22:00', quietHoursEnd: '07:30' } as any);
  assert.equal(v1.maxDailyFrequency, 5);
  assert.equal(v1.quietHoursStart, '22:00');
});

test('sunday review nudge: late afternoon, only once, not when done', () => {
  const sun = clock('2026-12-20', '17:30', 0);
  const m = planPushMessage({ clock: sun });
  assert.equal(m?.kind, 'week_review');
  assert.equal(m?.dedupeKey, 'week_review:2026-12-14');
  assert.doesNotMatch(m!.title + m!.body, /slaap|gewicht|stappen|cyclus/i);
  assert.equal(planPushMessage({ clock: clock('2026-12-20', '15:00', 0) })?.kind, undefined);
  assert.equal(planPushMessage({ clock: sun, weekReviews: [{ weekKey: '2026-12-14' } as any] }), null);
  assert.equal(planPushMessage({ clock: sun, deliveries: [{ kind: 'week_review', dedupe_key: 'week_review:2026-12-14', local_date: '2026-12-20', sent_at: '' }] }), null);
  assert.equal(planPushMessage({ clock: sun, settings: { pushKinds: { week_review: false } } as any }), null);
});

test('evening ritual nudge only after starting the ritual', () => {
  const eve = clock('2026-12-16', '19:45');
  assert.equal(planPushMessage({ clock: eve }), null);
  const m = planPushMessage({ clock: eve, dailyRituals: [{ date: '2026-12-16', card: 3 }] });
  assert.equal(m?.kind, 'ritual_evening');
  assert.equal(planPushMessage({ clock: eve, dailyRituals: [{ date: '2026-12-16', card: 3, eveningAt: 'x' }] }), null);
  assert.match(planPushMessage({ clock: eve, intentions: [{ date: '2026-12-16', realm: 'personal', title: 'Mails', completed: false } as any] })!.body, /intentie/);
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '18:00'), dailyRituals: [{ date: '2026-12-16', card: 3 }] })?.kind, undefined);
});

test('bewaker: vrije dag duwtje, werkdag alleen remmen na het werk', () => {
  const schedule = { days: ['tuesday', 'wednesday', 'friday'], start: '08:00', end: '16:30' };
  // 2026-12-17 = donderdag (vrij)
  const thu = clock('2026-12-17', '14:30', 4);
  const m = planPushMessage({ clock: thu, workSchedule: schedule, tasks: [task({ dueDate: '2026-12-17' })], settings: { pushKinds: { morning: false } } as any });
  assert.equal(m?.kind, 'day_guard');
  assert.match(m!.body, /lui/);
  assert.equal(planPushMessage({ clock: thu, settings: { pushKinds: { day_guard: false } } as any, workSchedule: schedule }), null);
  // 2026-12-16 = woensdag (werk): niks gedaan is ok, te vol niet
  const wed = clock('2026-12-16', '17:15', 3);
  assert.equal(planPushMessage({ clock: wed, workSchedule: schedule, tasks: [task({ dueDate: '2026-12-16' })] })?.kind, undefined);
  const full = [1, 2, 3, 4, 5].map((i) => task({ id: `w${i}`, dueDate: '2026-12-16', estimatedDuration: 60 }));
  const brake = planPushMessage({ clock: wed, workSchedule: schedule, tasks: full });
  assert.equal(brake?.kind, 'day_guard');
  assert.match(brake!.title, /te vol/);
  // tijdens het werk: niks
  assert.equal(planPushMessage({ clock: clock('2026-12-16', '15:00', 3), workSchedule: schedule, tasks: full })?.kind, undefined);
});

test('routines: free-day morning, workday lunch 20 min, evening before quiet hours', async () => {
  const { dueRoutine } = await import('./pushPlanner');
  const { routineSlotFromTitle } = await import('./foundationDefaults');
  const routines = [
    { id: 'm', title: 'Ochtendmoment met warme drank', timeOfDay: 'morning', durationMinutes: 30, recurrence: 'recurring', realm: 'personal' },
    { id: 'e', title: 'Avondontprikkeling zonder schermen', timeOfDay: 'evening', durationMinutes: 20, recurrence: 'recurring', realm: 'personal' },
    { id: 'off', title: 'Uit', timeOfDay: 'evening', durationMinutes: 20, recurrence: 'recurring', realm: 'personal', remind: false },
  ] as any;
  const schedule = { days: ['tuesday'], start: '08:00', end: '16:30' };
  const at = (date: string, weekday: number, h: number, m = 5) => ({ date, weekday, minutes: h * 60 + m, hour: h } as any);
  const base = { routines, workSchedule: schedule, quietEnd: 8 * 60 + 30, quietStart: 21 * 60 };
  // Maandag 21/12 vrije dag: 's ochtends.
  assert.equal(dueRoutine({ ...base, clock: at('2026-12-21', 1, 9) })?.dedupeKey, 'routine:m:2026-12-21');
  // Dinsdag werkdag: niet 's ochtends, wel rond de middag, 20 min.
  assert.equal(dueRoutine({ ...base, clock: at('2026-12-22', 2, 9) }), null);
  const lunch = dueRoutine({ ...base, clock: at('2026-12-22', 2, 12) })!;
  assert.match(lunch.body, /20 minuutjes/);
  // Avond: 20u, en uitgezet blijft stil.
  assert.equal(dueRoutine({ ...base, clock: at('2026-12-22', 2, 20) })?.dedupeKey, 'routine:e:2026-12-22');
  // Al gestuurd: niet nog eens.
  assert.equal(dueRoutine({ ...base, clock: at('2026-12-22', 2, 20), sentKeys: new Set(['routine:e:2026-12-22']) }), null);
  assert.equal(routineSlotFromTitle('Avondontprikkeling zonder schermen'), 'evening');
  assert.equal(routineSlotFromTitle('Ochtendmoment met warme drank'), 'morning');
});
