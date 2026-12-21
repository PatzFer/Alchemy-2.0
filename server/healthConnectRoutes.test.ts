import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  completePairing, ingestRecords, readInboxRecords, sha256, startPairing,
  type HealthDeviceRow, type HealthInboxRow, type HealthStore,
} from './healthConnectRoutes';

const OWNER = '11111111-2222-4333-8444-555555555555';
const env = { APP_ENCRYPTION_KEY: randomBytes(32).toString('base64') };

class MemoryStore implements HealthStore {
  codes = new Map<string, { owner: string; expires: string; used?: string }>();
  devices: (HealthDeviceRow & { token_hash: string })[] = [];
  inbox: (HealthInboxRow & { owner: string; key: string })[] = [];
  async savePairCode(owner: string, hash: string, expires: string) { this.codes.set(hash, { owner, expires }); }
  async consumePairCode(hash: string, now: string) {
    const c = this.codes.get(hash);
    if (!c || c.used || c.expires <= now) return null;
    c.used = now;
    return c.owner;
  }
  async createDevice(owner: string, token_hash: string, label: string) {
    const id = `aaaaaaaa-bbbb-4ccc-8ddd-${String(this.devices.length).padStart(12, '0')}`;
    this.devices.push({ id, owner_id: owner, token_hash, label, created_at: '', last_seen_at: null, revoked_at: null });
    return id;
  }
  async findDeviceByToken(hash: string) { return this.devices.find((d) => d.token_hash === hash) ?? null; }
  async touchDevice(id: string, now: string) { const d = this.devices.find((x) => x.id === id); if (d) d.last_seen_at = now; }
  async listDevices(owner: string) { return this.devices.filter((d) => d.owner_id === owner && !d.revoked_at); }
  async revokeDevice(owner: string, id: string, now: string) { const d = this.devices.find((x) => x.id === id && x.owner_id === owner); if (d) d.revoked_at = now; }
  async upsertInbox(owner: string, _device: string, rows: { record_key: string; payload: any }[]) {
    for (const r of rows) {
      const existing = this.inbox.find((i) => i.owner === owner && i.key === r.record_key);
      if (existing) existing.payload = r.payload;
      else this.inbox.push({ id: `cccccccc-dddd-4eee-8fff-${String(this.inbox.length).padStart(12, '0')}`, owner, key: r.record_key, payload: r.payload });
    }
  }
  async readInbox(owner: string) { return this.inbox.filter((i) => i.owner === owner); }
  async deleteInbox(owner: string, ids: string[]) { this.inbox = this.inbox.filter((i) => !(i.owner === owner && ids.includes(i.id))); }
}

test('pairing: code works once and expires', async () => {
  const store = new MemoryStore();
  const now = new Date('2026-12-21T10:00:00Z');
  const { code } = await startPairing(store, OWNER, now);
  assert.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  const ok = await completePairing(store, code.toLowerCase(), 'Pixel', now);
  assert.equal(ok.ok, true);
  assert.equal(store.devices[0].label, 'Pixel');
  assert.equal((await completePairing(store, code, 'x', now)).ok, false);
  const second = await startPairing(store, OWNER, now);
  const late = await completePairing(store, second.code, 'x', new Date('2026-12-21T10:11:00Z'));
  assert.equal(late.ok, false);
  assert.equal((await completePairing(store, 'nope', 'x', now)).ok, false);
});

test('ingest: needs a valid device token, stores encrypted, dedupes and validates', async () => {
  const store = new MemoryStore();
  const { code } = await startPairing(store, OWNER);
  const paired = await completePairing(store, code, 'Pixel');
  assert.ok(paired.ok);
  const token = paired.ok ? paired.token : '';
  assert.equal((await ingestRecords(store, 'ahc_wrong', [], env)).ok, false);

  const records = [
    { kind: 'body', key: 'weight-1', time: '2026-12-21T07:00:00Z', date: '2026-12-21', weightKg: 64.4 },
    { kind: 'body', key: 'weight-1', time: '2026-12-21T07:00:00Z', date: '2026-12-21', weightKg: 64.4 },
    { kind: 'steps', key: 's-2026-12-21', date: '2026-12-21', count: 4000 },
    { kind: 'heartRate', key: 'x', date: '2026-12-21' },
  ];
  const r = await ingestRecords(store, token, records, env);
  assert.deepEqual(r, { ok: true, accepted: 2, rejected: 1 });
  assert.equal(store.inbox.length, 2);
  assert.ok(!JSON.stringify(store.inbox[0].payload).includes('64.4'), 'payload must be encrypted');

  // updated steps overwrite the same inbox row
  await ingestRecords(store, token, [{ kind: 'steps', key: 's-2026-12-21', date: '2026-12-21', count: 7000 }], env);
  assert.equal(store.inbox.length, 2);
  const items = await readInboxRecords(store, OWNER, env);
  assert.equal(items.length, 2);
  const steps = items.find((i) => i.record.kind === 'steps')!.record as any;
  assert.equal(steps.count, 7000);

  // revoked device is refused
  await store.revokeDevice(OWNER, store.devices[0].id, new Date().toISOString());
  assert.equal((await ingestRecords(store, token, records, env)).ok, false);
});

test('ingest refuses huge uploads', async () => {
  const store = new MemoryStore();
  const { code } = await startPairing(store, OWNER);
  const paired = await completePairing(store, code, 'Pixel');
  const token = paired.ok ? paired.token : '';
  const many = Array.from({ length: 501 }, (_, i) => ({ kind: 'steps', key: `s${i}aa`, date: '2026-12-21', count: 1 }));
  const r = await ingestRecords(store, token, many, env);
  assert.equal(r.ok, false);
});

test('inbox drops rows it cannot decrypt', async () => {
  const store = new MemoryStore();
  store.inbox.push({ id: 'cccccccc-dddd-4eee-8fff-000000000099', owner: OWNER, key: 'k', payload: { version: 1, key_version: 'v1', iv: 'x', ciphertext: 'y', auth_tag: 'z' } as any });
  const items = await readInboxRecords(store, OWNER, env);
  assert.equal(items.length, 0);
  assert.equal(store.inbox.length, 0);
  assert.equal(sha256('a').length, 64);
});
