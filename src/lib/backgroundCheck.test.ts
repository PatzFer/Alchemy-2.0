import test from 'node:test';
import assert from 'node:assert/strict';
import { createJobStore } from './backgroundCheck';

const err = (status: number) => Object.assign(new Error(`fout ${status}`), { status });
const noSleep = async () => {};

test('retries on 503 and saves the result through the sink', async () => {
  const store = createJobStore<string>();
  const saved: string[] = [];
  store.setSink((r) => saved.push(r));
  const seen: string[] = [];
  store.subscribe((j) => j && seen.push(j.status));
  let calls = 0;
  const job = await store.start({ photo: 'p' }, async () => { calls += 1; if (calls < 3) throw err(503); return 'JA'; }, { sleep: noSleep });
  assert.equal(job?.status, 'done');
  assert.equal(calls, 3);
  assert.deepEqual(saved, ['JA']);
  assert.ok(seen.includes('waiting'));
});

test('no retry on a permission error', async () => {
  const store = createJobStore<string>();
  let calls = 0;
  const job = await store.start({ photo: 'p' }, async () => { calls += 1; throw err(403); }, { sleep: noSleep });
  assert.equal(job?.status, 'failed');
  assert.equal(calls, 1);
});

test('gives up after the last attempt', async () => {
  const store = createJobStore<string>();
  let calls = 0;
  const job = await store.start({ photo: 'p' }, async () => { calls += 1; throw err(503); }, { sleep: noSleep, waitsMs: [1, 1] });
  assert.equal(job?.status, 'failed');
  assert.equal(calls, 3);
});

test('a second start while busy does not start another check; clear waits until done', async () => {
  const store = createJobStore<string>();
  let release!: (v: string) => void;
  const first = store.start({ photo: 'p' }, () => new Promise<string>((r) => { release = r; }), { sleep: noSleep });
  const again = await store.start({ photo: 'q' }, async () => 'NEE');
  assert.equal(again?.photo, 'p');
  store.clear();
  assert.ok(store.get());
  release('JA');
  await first;
  assert.equal(store.get()?.result, 'JA');
  store.clear();
  assert.equal(store.get(), null);
});
