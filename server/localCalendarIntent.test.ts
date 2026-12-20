import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAgendaRequest } from './localCalendarIntent';

const SUNDAY = '2026-12-20';

test('"Zet vrijdag om 14u tandarts in mijn agenda"', () => {
  assert.deepEqual(parseAgendaRequest('"Zet vrijdag om 14u tandarts in mijn agenda."', SUNDAY), {
    title: 'Tandarts', date: '2026-12-25', startTime: '14:00', endTime: '15:00',
  });
});

test('morgen with a range and minutes', () => {
  assert.deepEqual(parseAgendaRequest('Plan morgen van 9:30 tot 10u15 kapper', SUNDAY), {
    title: 'Kapper', date: '2026-12-21', startTime: '09:30', endTime: '10:15',
  });
});

test('a date with a month name, next year when already past', () => {
  const r = parseAgendaRequest('zet op 3 januari om 19 uur cacaoceremonie in de agenda', SUNDAY);
  assert.equal(r?.date, '2027-01-03');
  assert.equal(r?.startTime, '19:00');
  assert.equal(r?.title, 'Cacaoceremonie');
});

test('nothing is guessed without a clear day or hour', () => {
  assert.equal(parseAgendaRequest('zet tandarts in mijn agenda', SUNDAY), null);
  assert.equal(parseAgendaRequest('zet vrijdag tandarts in mijn agenda', SUNDAY), null);
  assert.equal(parseAgendaRequest('wat staat er vrijdag om 14u in mijn agenda?', SUNDAY), null);
});

test('the local Jarvis offers a confirm button that the app understands', async () => {
  const { buildIntentAwareResponse } = await import('./brainEngine');
  const answer = buildIntentAwareResponse({ intent: 'calendar_agenda' }, 'Zet vrijdag om 14u tandarts in mijn agenda', { currentDate: SUNDAY }, 'personal');
  assert.match(answer, /Tandarts/);
  const block = /```action\n(.+)\n```/.exec(answer);
  assert.ok(block);
  const action = JSON.parse(block![1]);
  assert.equal(action.type, 'ADD_CALENDAR_EVENT');
  assert.equal(action.data.date, '2026-12-25');
});
