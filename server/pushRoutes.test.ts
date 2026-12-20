import test from 'node:test';
import assert from 'node:assert/strict';
import { PushStore, PushSubscriptionRow, runPushTick, readVapidConfig } from './pushRoutes';
import type { PushDeliveryRecord, PushMessage } from '../src/lib/pushPlanner';

function memoryStore(subs: PushSubscriptionRow[]) {
  const deliveries: (PushDeliveryRecord & { owner: string })[] = [];
  const removed: string[] = [];
  const store: PushStore = {
    async ownersWithSubscriptions() { return [...new Set(subs.map((s) => s.owner_id))]; },
    async subscriptionsFor(owner) { return subs.filter((s) => s.owner_id === owner && !removed.includes(s.id)); },
    async upsertSubscription() {},
    async deleteSubscription() {},
    async deleteSubscriptionById(id) { removed.push(id); },
    async markSuccess() {},
    async recentDeliveries(owner) { return deliveries.filter((d) => d.owner === owner); },
    async recordDelivery(owner, m: PushMessage, localDate) {
      if (deliveries.some((d) => d.owner === owner && d.dedupe_key === m.dedupeKey)) return false;
      deliveries.push({ owner, kind: m.kind, dedupe_key: m.dedupeKey, local_date: localDate, sent_at: '' });
      return true;
    },
  };
  return { store, deliveries, removed };
}

const OWNER = '11111111-1111-4111-8111-111111111111';
const sub = (id: string): PushSubscriptionRow => ({ id, owner_id: OWNER, endpoint: 'https://push.example/' + id, p256dh: 'k', auth: 'a', time_zone: 'Europe/Brussels' });

const state = {
  notificationSettings: { enabled: true },
  tasks: [{ id: 't1', title: 'Kruiden ordenen', status: 'todo', priority: 'high', dueDate: '2026-12-16', realm: 'personal' }],
  calendarEvents: [],
  ideas: [],
  cycleProfile: { trackingEnabled: true, lastPeriodStartDate: '2026-12-10' },
};

test('a tick sends one morning message to every device, and never twice', async () => {
  const { store, deliveries } = memoryStore([sub('a'), sub('b')]);
  const sent: string[] = [];
  const sender = async (s: PushSubscriptionRow, payload: string) => { sent.push(s.id + ':' + payload); };
  const now = new Date('2026-12-16T08:00:00Z'); // 09:00 in Brussels
  const r1 = await runPushTick({ store, sender, loadState: async () => state, now });
  assert.equal(r1.sent, 1);
  assert.equal(sent.length, 2);
  assert.match(sent[0], /Kruiden ordenen/);
  assert.doesNotMatch(sent.join(' '), /cyclus|bloeding|fase/i);
  const r2 = await runPushTick({ store, sender, loadState: async () => state, now });
  assert.equal(r2.sent, 0);
  assert.equal(deliveries.length, 1);
});

test('quiet hours in her time zone: nothing at 07:30 Brussels', async () => {
  const { store } = memoryStore([sub('a')]);
  let calls = 0;
  const r = await runPushTick({ store, sender: async () => { calls++; }, loadState: async () => state, now: new Date('2026-12-16T06:30:00Z') });
  assert.equal(r.sent, 0);
  assert.equal(calls, 0);
});

test('a device that is gone (410) is removed', async () => {
  const { store, removed } = memoryStore([sub('a')]);
  const sender = async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }); };
  await runPushTick({ store, sender, loadState: async () => state, now: new Date('2026-12-16T08:00:00Z') });
  assert.deepEqual(removed, ['a']);
});

test('VAPID config needs both keys', () => {
  assert.equal(readVapidConfig({}), null);
  assert.equal(readVapidConfig({ VAPID_PUBLIC_KEY: 'x' }), null);
  assert.equal(readVapidConfig({ VAPID_PUBLIC_KEY: 'x', VAPID_PRIVATE_KEY: 'y' })?.subject, 'https://alchemy-2-0.onrender.com');
});
