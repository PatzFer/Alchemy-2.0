import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import {
  encryptSnapshotPayload, decryptSnapshotPayload, isSnapshotEncryptionConfigured, isEncryptedSnapshotEnvelope,
} from './snapshotEncryption';

const owner = '11111111-2222-4333-8444-555555555555';
const other = '11111111-2222-4333-8444-666666666666';
const keyA = randomBytes(32).toString('base64');
const keyB = randomBytes(32).toString('base64');
const envA = { APP_ENCRYPTION_KEY: keyA };
const payload = JSON.stringify({ tasks: [{ id: 't1', title: 'Menstruatie dag 2 – rustig aan' }] });

test('encrypts so that no plaintext is stored and round-trips for the same owner', () => {
  const env = encryptSnapshotPayload(payload, owner, envA);
  assert.ok(isEncryptedSnapshotEnvelope(env));
  assert.equal(env.key_version, 'v1');
  assert.ok(!JSON.stringify(env).includes('Menstruatie'));
  assert.equal(decryptSnapshotPayload(env, owner, envA), payload);
  const again = encryptSnapshotPayload(payload, owner, envA);
  assert.notEqual(again.iv, env.iv);
  assert.notEqual(again.ciphertext, env.ciphertext);
});

test('decryption fails for another owner, a wrong key or tampered data', () => {
  const env = encryptSnapshotPayload(payload, owner, envA);
  assert.throws(() => decryptSnapshotPayload(env, other, envA), /authentication failed/);
  assert.throws(() => decryptSnapshotPayload(env, owner, { APP_ENCRYPTION_KEY: keyB }), /authentication failed/);
  const bytes = Buffer.from(env.ciphertext, 'base64'); bytes[0] ^= 1;
  assert.throws(() => decryptSnapshotPayload({ ...env, ciphertext: bytes.toString('base64') }, owner, envA), /authentication failed/);
  assert.throws(() => decryptSnapshotPayload({ ...env, extra: 1 }, owner, envA), /not an encrypted/);
  assert.throws(() => decryptSnapshotPayload({ tasks: [] }, owner, envA), /not an encrypted/);
});

test('key rotation keeps old snapshots readable and new saves use the new key', () => {
  const old = encryptSnapshotPayload(payload, owner, envA);
  const rotated = {
    APP_ENCRYPTION_KEY: keyB, APP_ENCRYPTION_KEY_VERSION: 'v2',
    APP_ENCRYPTION_KEY_PREVIOUS: keyA, APP_ENCRYPTION_KEY_PREVIOUS_VERSION: 'v1',
  };
  assert.equal(decryptSnapshotPayload(old, owner, rotated), payload);
  const fresh = encryptSnapshotPayload(payload, owner, rotated);
  assert.equal(fresh.key_version, 'v2');
  assert.equal(decryptSnapshotPayload(fresh, owner, rotated), payload);
  // After the previous key is removed, v1 data is no longer readable (fails closed).
  assert.throws(() => decryptSnapshotPayload(old, owner, { APP_ENCRYPTION_KEY: keyB, APP_ENCRYPTION_KEY_VERSION: 'v2' }), /unavailable/);
});

test('configuration is validated and fails closed', () => {
  assert.equal(isSnapshotEncryptionConfigured({}), false);
  assert.equal(isSnapshotEncryptionConfigured({ APP_ENCRYPTION_KEY: 'too-short' }), false);
  assert.equal(isSnapshotEncryptionConfigured(envA), true);
  assert.throws(() => encryptSnapshotPayload(payload, owner, {}), /required/);
  assert.throws(() => encryptSnapshotPayload(payload, 'not-a-uuid', envA), /owner UUID/);
});
