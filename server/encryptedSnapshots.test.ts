import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { SupabasePersistence, type FetchLike } from './supabasePersistence';

const ownerId = 'd4f1c1a2-1234-4a5b-9c8d-1234567890ab';
const config = { url: 'https://example.supabase.co', anonKey: 'anon', serviceRoleKey: 'service' };
const encEnv = { APP_ENCRYPTION_KEY: randomBytes(32).toString('base64') };
const payload = {
  tasks: [{ id: 't1', title: 'Geheime cyclusnotitie' }], goals: [], ideas: [], projects: [], calendarEvents: [], memories: [],
  dailyCheckIns: [], notifications: [], proactiveSuggestions: [], chatHistory: [],
  lifeProfile: {}, contentPlan: {}, personalStyle: {}, nutrition: {}, cycleProfile: { lastPeriodStartDate: '2026-12-01' },
  wellbeing: {}, notificationSettings: {}, isSampleData: false, setupStatus: 'completed',
  foundation: { aboutYou: {} }, integrations: { calendar: {}, gmail: {} },
};

function fakeSupabase() {
  const rows: any[] = [];
  const sentBodies: string[] = [];
  const fetcher: FetchLike = async (input, init) => {
    const url = String(input);
    const body = typeof init?.body === 'string' ? init.body : '';
    sentBodies.push(body);
    if (url.endsWith('/rest/v1/rpc/save_app_state_snapshot')) {
      const p = JSON.parse(body);
      const current = rows.reduce((m, r) => Math.max(m, r.revision), 0);
      if (p.p_expected_revision !== null && p.p_expected_revision !== current) {
        return new Response(JSON.stringify({ message: 'snapshot_revision_conflict' }), { status: 400 });
      }
      const row = {
        id: randomUUID(), owner_id: p.p_owner_id, schema_version: p.p_schema_version, revision: current + 1,
        payload: p.p_payload, payload_sha256: p.p_payload_sha256, source: p.p_source, created_at: new Date().toISOString(),
      };
      rows.push(row);
      return new Response(JSON.stringify([row]), { status: 200 });
    }
    if (url.endsWith('/rest/v1/rpc/prune_app_state_snapshots')) return new Response('0', { status: 200 });
    if (url.includes('/rest/v1/app_state_snapshots')) {
      const latest = [...rows].sort((a, b) => b.revision - a.revision)[0];
      return new Response(JSON.stringify(latest ? [latest] : []), { status: 200 });
    }
    return new Response('not found', { status: 404 });
  };
  return { rows, sentBodies, fetcher };
}

test('only ciphertext reaches Supabase and the owner gets the plaintext back', async () => {
  const fake = fakeSupabase();
  const store = new SupabasePersistence(config, fake.fetcher);
  assert.equal(await store.loadLatestEncryptedSnapshotForOwner(ownerId, encEnv), null);
  const saved = await store.saveEncryptedSnapshotForOwner(ownerId, payload, 'migration', 0, encEnv);
  assert.equal(saved.revision, 1);
  assert.deepEqual(saved.payload, payload);
  const everything = fake.sentBodies.join('\n') + JSON.stringify(fake.rows);
  assert.ok(!everything.includes('Geheime cyclusnotitie'));
  assert.ok(!everything.includes('2026-12-01'));
  const loaded = await store.loadLatestEncryptedSnapshotForOwner(ownerId, encEnv);
  assert.deepEqual(loaded?.payload, payload);
});

test('revision conflicts are reported instead of overwriting newer data', async () => {
  const fake = fakeSupabase();
  const store = new SupabasePersistence(config, fake.fetcher);
  await store.saveEncryptedSnapshotForOwner(ownerId, payload, 'migration', 0, encEnv);
  await assert.rejects(store.saveEncryptedSnapshotForOwner(ownerId, payload, 'autosave', 0, encEnv), /snapshot_revision_conflict/);
  const second = await store.saveEncryptedSnapshotForOwner(ownerId, payload, 'autosave', 1, encEnv);
  assert.equal(second.revision, 2);
});

test('plaintext rows, tampered rows and other owners are refused on load', async () => {
  const fake = fakeSupabase();
  const store = new SupabasePersistence(config, fake.fetcher);
  await store.saveEncryptedSnapshotForOwner(ownerId, payload, 'migration', 0, encEnv);
  const row = fake.rows[0];
  const original = row.payload;
  row.payload = payload; // a legacy plaintext row must never be accepted
  await assert.rejects(store.loadLatestEncryptedSnapshotForOwner(ownerId, encEnv), /not encrypted/);
  row.payload = { ...original, iv: randomBytes(12).toString('base64') };
  await assert.rejects(store.loadLatestEncryptedSnapshotForOwner(ownerId, encEnv), /integrity/);
  row.payload = original;
  await assert.rejects(store.loadLatestEncryptedSnapshotForOwner('d4f1c1a2-1234-4a5b-9c8d-1234567890ac', encEnv), /invalid|not encrypted/);
  await assert.rejects(store.saveEncryptedSnapshotForOwner(ownerId, { tasks: [] }, 'autosave', 1, encEnv), /structure/);
});
