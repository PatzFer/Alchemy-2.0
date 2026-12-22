import test from 'node:test';
import assert from 'node:assert/strict';
import { dueLifeReminders, reminderTaskDate } from './lifeReminders';

test('eind december: jaarafsluiting, en vanaf de laatste week ook het kwartaal', () => {
  assert.deepEqual(dueLifeReminders('2026-12-20').map((r) => r.cycleKey), ['jaarafsluiting-2026']);
  assert.deepEqual(dueLifeReminders('2026-12-28').map((r) => r.cycleKey), ['jaarafsluiting-2026', 'boekhouding-2026-Q4']);
});

test('kwartaal Q4 loopt door tot 20 januari van het volgende jaar', () => {
  const r = dueLifeReminders('2027-01-10');
  assert.equal(r[0].cycleKey, 'boekhouding-2026-Q4');
  assert.equal(r[0].daysLeft, 10);
  assert.match(r[0].line, /vierde kwartaal/);
});

test('belasting: twee weken voor half juli', () => {
  const r = dueLifeReminders('2027-07-01', {}, 'personal');
  assert.equal(r[0].id, 'personenbelasting');
  assert.match(r[0].line, /nog 14 dagen/);
  assert.equal(dueLifeReminders('2027-06-01', {}, 'personal').length, 0);
});

test('afgehandeld, uitgesteld of uitgezet: niet meer tonen', () => {
  assert.equal(dueLifeReminders('2027-07-01', { handled: { 'personenbelasting-2027': 'done' } }, 'personal').length, 0);
  assert.equal(dueLifeReminders('2027-07-01', { snooze: { 'personenbelasting-2027': '2027-07-04' } }, 'personal').length, 0);
  assert.equal(dueLifeReminders('2027-07-04', { snooze: { 'personenbelasting-2027': '2027-07-04' } }, 'personal').length, 1);
  assert.equal(dueLifeReminders('2027-04-05', { off: ['kleerkast'] }, 'personal').length, 0);
});

test('privé en Mariluna blijven gescheiden', () => {
  assert.equal(dueLifeReminders('2026-12-28', {}, 'personal').length, 0);
  assert.equal(dueLifeReminders('2026-12-28', {}, 'mariluna').length, 2);
});

test('taakdatum: drie dagen voor de deadline, nooit in het verleden', () => {
  assert.equal(reminderTaskDate('2027-07-01', '2027-07-15'), '2027-07-12');
  assert.equal(reminderTaskDate('2027-07-14', '2027-07-15'), '2027-07-14');
});

import { planPushMessage } from './pushPlanner';

test('melding: in de voormiddag, één keer, en niet als het al afgehandeld is', () => {
  const clock = { date: '2026-12-22', minutes: 10 * 60 + 5, weekday: 2 } as any;
  const m = planPushMessage({ clock, settings: { enabled: true, pushKinds: { morning: false } } as any, lifeReminders: {} } as any);
  assert.equal(m?.kind, 'life');
  assert.equal(m?.dedupeKey, 'life:jaarafsluiting-2026');
  const again = planPushMessage({ clock, settings: { enabled: true, pushKinds: { morning: false } } as any, deliveries: [{ kind: 'life', dedupe_key: 'life:jaarafsluiting-2026', local_date: '2026-12-21' }] as any } as any);
  assert.notEqual(again?.kind, 'life');
  const handled = planPushMessage({ clock, settings: { enabled: true, pushKinds: { morning: false } } as any, lifeReminders: { handled: { 'jaarafsluiting-2026': 'done' } } } as any);
  assert.notEqual(handled?.kind, 'life');
  const evening = planPushMessage({ clock: { ...clock, minutes: 18 * 60 }, settings: { enabled: true, pushKinds: { morning: false } } as any } as any);
  assert.notEqual(evening?.kind, 'life');
});
