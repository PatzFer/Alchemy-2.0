import test from 'node:test';
import assert from 'node:assert/strict';
import { decideSync, readSyncMeta, writeSyncMeta, mergeStates, EMPTY_SYNC_META, type CloudSyncMeta } from './cloudSync';
import { INITIAL_STATE, type AppState } from './storage';
import type { AlchemySnapshot } from './persistenceClient';

const empty: AppState = { ...INITIAL_STATE, isSampleData: false, tasks: [], ideas: [], goals: [], projects: [] } as AppState;
const withData: AppState = { ...empty, tasks: [{ id: 't1' } as any] };
const sample: AppState = { ...withData, isSampleData: true };
const remote = (revision: number): AlchemySnapshot => ({
  id: 'x', owner_id: 'd4f1c1a2-1234-4a5b-9c8d-1234567890ab', schema_version: 1, revision,
  payload: {}, payload_sha256: 'a'.repeat(64), source: 'autosave', created_at: new Date().toISOString(),
});
const meta = (revision: number | null, dirty = false): CloudSyncMeta => ({ revision, dirty, lastSyncedAt: null });

test('a fresh install counts as empty, even with generated notifications', () => {
  assert.deepEqual(decideSync(EMPTY_SYNC_META, { ...INITIAL_STATE, notifications: [{ id: 'n' } as any] }, remote(2)), { kind: 'adopt_remote' });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, INITIAL_STATE, remote(2)), { kind: 'adopt_remote' });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, INITIAL_STATE, null), { kind: 'none' });
});

test('first sync: uploads to an empty cloud, adopts the cloud on an empty device, asks when both have data', () => {
  assert.deepEqual(decideSync(EMPTY_SYNC_META, empty, null), { kind: 'none' });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, withData, null), { kind: 'upload', expectedRevision: 0 });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, empty, remote(4)), { kind: 'adopt_remote' });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, sample, remote(4)), { kind: 'adopt_remote' });
  assert.deepEqual(decideSync(EMPTY_SYNC_META, withData, remote(4)), { kind: 'ask', reason: 'first_sync_both_have_data' });
});

test('ongoing sync: upload own changes, take newer cloud data, ask when both changed', () => {
  assert.deepEqual(decideSync(meta(3), withData, remote(3)), { kind: 'none' });
  assert.deepEqual(decideSync(meta(3, true), withData, remote(3)), { kind: 'upload', expectedRevision: 3 });
  assert.deepEqual(decideSync(meta(3), withData, remote(5)), { kind: 'adopt_remote' });
  assert.deepEqual(decideSync(meta(3, true), withData, remote(5)), { kind: 'ask', reason: 'both_changed' });
  assert.deepEqual(decideSync(meta(7), withData, remote(2)), { kind: 'upload', expectedRevision: 2 });
  assert.deepEqual(decideSync(meta(7), withData, null), { kind: 'upload', expectedRevision: 0 });
});

test('sync bookkeeping survives a round trip and rejects garbage', () => {
  const store = new Map<string, string>();
  const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };
  writeSyncMeta({ revision: 9, dirty: true, lastSyncedAt: '2026-12-20T10:00:00Z' }, storage);
  assert.deepEqual(readSyncMeta(storage), { revision: 9, dirty: true, lastSyncedAt: '2026-12-20T10:00:00Z' });
  store.set('alchemy_cloud_sync_v1', '{"revision":-3,"dirty":"yes"}');
  assert.deepEqual(readSyncMeta(storage), EMPTY_SYNC_META);
});

test('combining keeps items added on either device and the cloud version of shared items', () => {
  const r = { ...empty, ideas: [{ id: 'i1', title: 'cloud' }, { id: 'i2', title: 'van B' }], contentPlan: { ...empty.contentPlan, posts: [{ id: 'p1' }] } } as any;
  const l = { ...empty, ideas: [{ id: 'i1', title: 'lokaal' }, { id: 'i3', title: 'offline A' }], contentPlan: { ...empty.contentPlan, posts: [{ id: 'p2' }] } } as any;
  const m = mergeStates(r, l) as any;
  assert.deepEqual(m.ideas.map((i: any) => i.title), ['cloud', 'van B', 'offline A']);
  assert.deepEqual(m.contentPlan.posts.map((p: any) => p.id), ['p1', 'p2']);
});
