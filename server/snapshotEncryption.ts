import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';

/**
 * Application-level encryption for the owner's app state before it reaches Postgres.
 * AES-256-GCM, owner-bound AAD, gzip before encryption. The key lives only in the
 * server environment (APP_ENCRYPTION_KEY), never in the database or the browser.
 *
 * Key rotation: set the new key as APP_ENCRYPTION_KEY (+ APP_ENCRYPTION_KEY_VERSION)
 * and move the old one to APP_ENCRYPTION_KEY_PREVIOUS (+ _PREVIOUS_VERSION). Old
 * snapshots stay readable; the next save re-encrypts with the current key.
 */

const ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const TAG_BYTES = 16;
const MAX_PLAINTEXT_BYTES = 8_000_000;
const MAX_CIPHERTEXT_BYTES = 1_500_000;
const OWNER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VERSION_PATTERN = /^[a-zA-Z0-9._-]{1,32}$/;

export interface EncryptedSnapshotEnvelope {
  alchemy_encrypted_state: 1;
  key_version: string;
  compression: 'gzip';
  iv: string;
  ciphertext: string;
  auth_tag: string;
}

export type EncryptionEnvironment = Record<string, string | undefined>;

interface KeyEntry { key: Buffer; version: string }

function parseKey(encoded: string | undefined, label: string): Buffer | null {
  const value = encoded?.trim();
  if (!value) return null;
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32 || key.toString('base64').replace(/=+$/, '') !== value.replace(/=+$/, '')) {
    throw new Error(`${label} must be a base64-encoded 32-byte key.`);
  }
  return key;
}

function parseVersion(value: string | undefined, fallback: string, label: string): string {
  const version = value?.trim() || fallback;
  if (!VERSION_PATTERN.test(version)) throw new Error(`${label} must be 1–32 safe identifier characters.`);
  return version;
}

export function readSnapshotKeys(env: EncryptionEnvironment = process.env): { current: KeyEntry; previous?: KeyEntry } | null {
  const currentKey = parseKey(env.APP_ENCRYPTION_KEY, 'APP_ENCRYPTION_KEY');
  if (!currentKey) return null;
  const current = { key: currentKey, version: parseVersion(env.APP_ENCRYPTION_KEY_VERSION, 'v1', 'APP_ENCRYPTION_KEY_VERSION') };
  const previousKey = parseKey(env.APP_ENCRYPTION_KEY_PREVIOUS, 'APP_ENCRYPTION_KEY_PREVIOUS');
  if (!previousKey) return { current };
  const previous = {
    key: previousKey,
    version: parseVersion(env.APP_ENCRYPTION_KEY_PREVIOUS_VERSION, '', 'APP_ENCRYPTION_KEY_PREVIOUS_VERSION'),
  };
  if (previous.version === current.version) {
    throw new Error('APP_ENCRYPTION_KEY_PREVIOUS_VERSION must differ from the current key version.');
  }
  return { current, previous };
}

export function isSnapshotEncryptionConfigured(env: EncryptionEnvironment = process.env): boolean {
  try {
    return readSnapshotKeys(env) !== null;
  } catch {
    return false;
  }
}

function aad(ownerId: string): Buffer {
  if (!OWNER_ID_PATTERN.test(ownerId)) throw new Error('A valid owner UUID is required.');
  return Buffer.from(`alchemy-app-state:v1:${ownerId.toLowerCase()}`, 'utf8');
}

export function isEncryptedSnapshotEnvelope(value: unknown): value is EncryptedSnapshotEnvelope {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return v.alchemy_encrypted_state === 1 && v.compression === 'gzip' &&
    typeof v.key_version === 'string' && VERSION_PATTERN.test(v.key_version) &&
    typeof v.iv === 'string' && typeof v.ciphertext === 'string' && typeof v.auth_tag === 'string' &&
    Object.keys(v).length === 6;
}

export function encryptSnapshotPayload(
  serializedPayload: string,
  ownerId: string,
  env: EncryptionEnvironment = process.env,
): EncryptedSnapshotEnvelope {
  const keys = readSnapshotKeys(env);
  if (!keys) throw new Error('APP_ENCRYPTION_KEY is required for cloud snapshots.');
  const plain = Buffer.from(serializedPayload, 'utf8');
  if (plain.length === 0 || plain.length > MAX_PLAINTEXT_BYTES) throw new Error('Snapshot payload size is invalid.');
  const compressed = gzipSync(plain);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, keys.current.key, iv);
  cipher.setAAD(aad(ownerId));
  const ciphertext = Buffer.concat([cipher.update(compressed), cipher.final()]);
  if (ciphertext.length > MAX_CIPHERTEXT_BYTES) throw new Error('Snapshot payload exceeds the 1.5 MB persistence limit.');
  return {
    alchemy_encrypted_state: 1,
    key_version: keys.current.version,
    compression: 'gzip',
    iv: iv.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    auth_tag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptSnapshotPayload(
  envelope: unknown,
  ownerId: string,
  env: EncryptionEnvironment = process.env,
): string {
  if (!isEncryptedSnapshotEnvelope(envelope)) throw new Error('Stored snapshot is not an encrypted Alchemy envelope.');
  const keys = readSnapshotKeys(env);
  if (!keys) throw new Error('APP_ENCRYPTION_KEY is required for cloud snapshots.');
  const entry = [keys.current, keys.previous].find((k) => k && k.version === envelope.key_version);
  if (!entry) throw new Error('Stored snapshot uses an unavailable encryption key version.');
  const iv = Buffer.from(envelope.iv, 'base64');
  const tag = Buffer.from(envelope.auth_tag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES || ciphertext.length === 0 || ciphertext.length > MAX_CIPHERTEXT_BYTES) {
    throw new Error('Stored snapshot has invalid binary fields.');
  }
  const decipher = createDecipheriv(ALGORITHM, entry.key, iv);
  decipher.setAAD(aad(ownerId));
  decipher.setAuthTag(tag);
  let compressed: Buffer;
  try {
    compressed = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  } catch {
    throw new Error('Stored snapshot authentication failed.');
  }
  const plain = gunzipSync(compressed, { maxOutputLength: MAX_PLAINTEXT_BYTES });
  return plain.toString('utf8');
}
