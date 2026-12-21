import test from 'node:test';
import assert from 'node:assert/strict';
import { SupabasePasskeyStore } from './supabasePasskeys';

const OWNER = '11111111-2222-4333-8444-555555555555';
const config = { url: 'https://example.supabase.co', anonKey: 'anon', serviceRoleKey: 'service' };

function fakeFetch(rows: any[] = [], status = 200) {
  const calls: Array<{ url: string; init: any }> = [];
  const fetcher = (async (url: string, init: any) => {
    calls.push({ url, init });
    return new Response(init?.method === 'POST' || init?.method === 'PATCH' ? '' : JSON.stringify(rows), { status });
  }) as any;
  return { fetcher, calls };
}

const row = {
  owner_id: OWNER, credential_id: 'cred_ABC-123', public_key: 'pubKEY_xyz', counter: '7', transports: ['internal', 'bogus'],
  nickname: 'Gsm Patz', aaguid: null, backed_up: true, created_at: '2026-12-21T10:00:00Z', last_used_at: null,
};

test('lijst: alleen geldige passkeys, rare transports eruit, alleen voor de eigenaar', async () => {
  const { fetcher, calls } = fakeFetch([row, { ...row, credential_id: 'bad id with spaces' }]);
  const list = await new SupabasePasskeyStore(config, fetcher).list(OWNER);
  assert.equal(list.length, 1);
  assert.equal(list[0].counter, 7);
  assert.deepEqual(list[0].transports, ['internal']);
  assert.match(calls[0].url, /owner_id=eq\.11111111/);
  assert.equal(calls[0].init.headers.Authorization, 'Bearer service');
  await assert.rejects(new SupabasePasskeyStore(config, fetcher).list('niet-een-uuid'));
});

test('inloggen: passkey opzoeken geeft de eigenaar terug', async () => {
  const { fetcher, calls } = fakeFetch([row]);
  const found = await new SupabasePasskeyStore(config, fetcher).findByCredentialId('cred_ABC-123');
  assert.equal(found?.ownerId, OWNER);
  assert.equal(found?.credential.publicKey, 'pubKEY_xyz');
  assert.match(calls[0].url, /credential_id=eq\.cred_ABC-123/);
  const none = await new SupabasePasskeyStore(config, fakeFetch([]).fetcher).findByCredentialId('cred_ABC-123');
  assert.equal(none, null);
  assert.equal(await new SupabasePasskeyStore(config, fakeFetch([row]).fetcher).findByCredentialId('../hack'), null);
});

test('bewaren: alleen publieke sleutel en veilige velden, geen fout bij succes', async () => {
  const { fetcher, calls } = fakeFetch();
  await new SupabasePasskeyStore(config, fetcher).insert(OWNER, {
    id: 'cred_NEW', publicKey: 'pk_1', counter: 0, transports: ['internal', 'hybrid'], nickname: 'Laptop', createdAt: '', lastUsedAt: '',
  });
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.owner_id, OWNER);
  assert.equal(body.credential_id, 'cred_NEW');
  assert.deepEqual(Object.keys(body).sort(), ['aaguid', 'backed_up', 'counter', 'credential_id', 'nickname', 'owner_id', 'public_key', 'transports']);
});

test('fout van Supabase wordt een nette fout zonder details', async () => {
  const { fetcher } = fakeFetch([], 500);
  await assert.rejects(new SupabasePasskeyStore(config, fetcher).list(OWNER), /passkey request failed \(500\)/);
});

test('verwijderen kan alleen voor de eigen passkey', async () => {
  const { fetcher, calls } = fakeFetch([{ credential_id: 'cred_ABC-123' }]);
  assert.equal(await new SupabasePasskeyStore(config, fetcher).delete(OWNER, 'cred_ABC-123'), true);
  assert.match(calls[0].url, /owner_id=eq\.11111111.*credential_id=eq\.cred_ABC-123/);
});
