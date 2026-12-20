import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCachedAccessToken,
  revokeGoogleAccessToken,
  setCachedAccessToken,
} from './googleAuthService';

test('Google token cache returns a token only while safely before expiry', () => {
  const originalNow = Date.now;
  let now = 1_000_000;
  Date.now = () => now;
  try {
    setCachedAccessToken('calendar', 'short-lived-token', 300);
    assert.equal(getCachedAccessToken('calendar'), 'short-lived-token');
    now += 240_000;
    // The cache expires one minute before the provider expiry.
    assert.equal(getCachedAccessToken('calendar'), null);
    assert.equal(getCachedAccessToken('calendar'), null);
  } finally {
    Date.now = originalNow;
    setCachedAccessToken('calendar', null);
  }
});

test('Google token cache clears tokens immediately when explicitly unset', () => {
  setCachedAccessToken('gmail', 'temporary-token');
  assert.equal(getCachedAccessToken('gmail'), 'temporary-token');
  setCachedAccessToken('gmail', null);
  assert.equal(getCachedAccessToken('gmail'), null);
});

test('Google token cache bounds invalid and excessive expiry values', () => {
  const originalNow = Date.now;
  let now = 2_000_000;
  Date.now = () => now;
  try {
    setCachedAccessToken('calendar', 'bounded-token', Number.POSITIVE_INFINITY);
    now += 3_450_000;
    assert.equal(getCachedAccessToken('calendar'), null);
  } finally {
    Date.now = originalNow;
    setCachedAccessToken('calendar', null);
  }
});

test('Google disconnect clears the local token even without a browser runtime', async () => {
  setCachedAccessToken('calendar', 'disconnect-token');
  await revokeGoogleAccessToken('calendar');
  assert.equal(getCachedAccessToken('calendar'), null);
});

test('events Jarvis puts in Google get the ✦ label, a note and the colour of their world', async () => {
  const { buildGoogleEventBody } = await import('./googleAuthService');
  const prive = buildGoogleEventBody({ title: 'Tandarts', date: '2026-12-22', startTime: '10:00', endTime: '11:00', realm: 'personal' }, 'jarvis');
  assert.equal(prive.summary, '✦ Tandarts');
  assert.match(prive.description, /Gezet door Jarvis/);
  assert.equal(prive.colorId, '2');
  assert.equal(prive.extendedProperties.private.alchemyRealm, 'personal');
  assert.equal(prive.start.dateTime, '2026-12-22T10:00:00');
  const mariluna = buildGoogleEventBody({ title: 'Cacaoceremonie', date: '2026-12-23', startTime: '19:00', endTime: '21:00', realm: 'mariluna', notes: 'Atelier' });
  assert.equal(mariluna.colorId, '3');
  assert.match(mariluna.description, /^Atelier\n\n✦ Gezet via Alchemy$/);
});

test('an event Alchemy put in Google comes back clean and in the right world', async () => {
  const { fetchRealCalendarEventsFromApi } = await import('./googleAuthService');
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string) => {
    if (String(url).endsWith('/calendars/primary')) return new Response(JSON.stringify({ id: 'me', accessRole: 'owner' }));
    return new Response(JSON.stringify({ items: [
      { id: 'g1', summary: '✦ Cacaoceremonie', start: { dateTime: '2026-12-23T19:00:00+01:00' }, end: { dateTime: '2026-12-23T21:00:00+01:00' }, extendedProperties: { private: { alchemy: '1', alchemyRealm: 'mariluna' } } },
      { id: 'g2', summary: '✦ Iemand anders z\'n titel', start: { date: '2026-12-24' }, end: { date: '2026-12-25' } },
    ] }));
  }) as typeof fetch;
  try {
    const { events } = await fetchRealCalendarEventsFromApi('token');
    assert.equal(events[0].title, 'Cacaoceremonie');
    assert.equal(events[0].realm, 'mariluna');
    assert.equal(events[1].title, '✦ Iemand anders z\'n titel');
    assert.equal(events[1].realm, 'personal');
  } finally {
    globalThis.fetch = original;
  }
});
