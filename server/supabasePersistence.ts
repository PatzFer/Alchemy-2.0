import { createHash } from 'node:crypto';
import {
  encryptSnapshotPayload, decryptSnapshotPayload, isEncryptedSnapshotEnvelope, type EncryptionEnvironment,
} from './snapshotEncryption';

export interface SupabaseServerConfig {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export interface VerifiedSupabaseOwner {
  id: string;
  email?: string;
}

export interface SnapshotRecord {
  id: string;
  owner_id: string;
  schema_version: number;
  revision: number;
  payload: Record<string, unknown>;
  payload_sha256: string;
  source: string;
  created_at: string;
}

export type FetchLike = typeof fetch;

const REQUIRED_STATE_ARRAYS = [
  'tasks', 'goals', 'ideas', 'projects', 'calendarEvents', 'memories',
  'dailyCheckIns', 'notifications', 'proactiveSuggestions',
] as const;

const REQUIRED_STATE_OBJECTS = [
  'lifeProfile', 'contentPlan', 'personalStyle', 'nutrition', 'cycleProfile',
  'wellbeing', 'notificationSettings', 'foundation', 'integrations',
] as const;

export function isValidAlchemySnapshotPayload(
  value: unknown,
): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const state = value as Record<string, unknown>;

  if (!REQUIRED_STATE_ARRAYS.every((key) => Array.isArray(state[key]))) return false;
  if (!REQUIRED_STATE_OBJECTS.every((key) =>
    state[key] !== null && typeof state[key] === 'object' && !Array.isArray(state[key])
  )) return false;

  if (!Array.isArray(state.chatHistory)) return false;
  if (typeof state.isSampleData !== 'boolean') return false;
  if (!['not_started', 'in_progress', 'skipped', 'completed'].includes(String(state.setupStatus))) {
    return false;
  }

  const foundation = state.foundation as Record<string, unknown>;
  const integrations = state.integrations as Record<string, unknown>;
  if (!foundation.aboutYou || typeof foundation.aboutYou !== 'object' || Array.isArray(foundation.aboutYou)) {
    return false;
  }
  if (!integrations.calendar || typeof integrations.calendar !== 'object' || Array.isArray(integrations.calendar)) {
    return false;
  }
  if (!integrations.gmail || typeof integrations.gmail !== 'object' || Array.isArray(integrations.gmail)) {
    return false;
  }
  return true;
}

function isValidSnapshotRecord(snapshot: SnapshotRecord, ownerId: string): boolean {
  return snapshot.owner_id === ownerId &&
    typeof snapshot.id === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(snapshot.id) &&
    Number.isInteger(snapshot.revision) && snapshot.revision > 0 &&
    Number.isInteger(snapshot.schema_version) && snapshot.schema_version > 0 &&
    isValidAlchemySnapshotPayload(snapshot.payload) &&
    typeof snapshot.payload_sha256 === 'string' && /^[a-f0-9]{64}$/.test(snapshot.payload_sha256) &&
    ['migration', 'autosave', 'manual_backup', 'restore'].includes(snapshot.source) &&
    typeof snapshot.created_at === 'string' && Number.isFinite(Date.parse(snapshot.created_at));
}


const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const SNAPSHOT_HISTORY_TO_KEEP = 30;

interface EncryptedSnapshotRow extends Omit<SnapshotRecord, 'payload'> {
  payload: unknown;
}

function isEncryptedRow(row: EncryptedSnapshotRow, ownerId: string): boolean {
  return row.owner_id === ownerId && typeof row.id === 'string' && UUID.test(row.id) &&
    Number.isInteger(row.revision) && row.revision > 0 && row.schema_version === 1 &&
    isEncryptedSnapshotEnvelope(row.payload) &&
    typeof row.payload_sha256 === 'string' && /^[a-f0-9]{64}$/.test(row.payload_sha256) &&
    ['migration', 'autosave', 'manual_backup', 'restore'].includes(row.source) &&
    typeof row.created_at === 'string' && Number.isFinite(Date.parse(row.created_at));
}

function stableJson(value: unknown): string {
  if (value === null) return 'null';
  if (typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableJson(item)).join(',')}]`;
  }
  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).filter((key) =>
    record[key] !== undefined && typeof record[key] !== 'function' && typeof record[key] !== 'symbol'
  ).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableJson(record[key])}`).join(',')}}`;
}

export function readSupabaseServerConfig(
  env: Record<string, string | undefined> = process.env,
): SupabaseServerConfig | null {
  const url = env.SUPABASE_URL?.trim();
  const anonKey = env.SUPABASE_ANON_KEY?.trim();
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !anonKey || !serviceRoleKey) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('SUPABASE_URL must be a valid absolute URL.');
  }
  const isLocalHttp = parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
  if (parsed.protocol !== 'https:' && !isLocalHttp) {
    throw new Error('SUPABASE_URL must use HTTPS outside local development.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('SUPABASE_URL must not contain credentials, query parameters or a fragment.');
  }

  return { url: parsed.toString().replace(/\/$/, ''), anonKey, serviceRoleKey };
}

export class SupabasePersistence {
  constructor(
    private readonly config: SupabaseServerConfig,
    private readonly fetcher: FetchLike = fetch,
  ) {}

  private async request<T>(path: string, init: RequestInit): Promise<T> {
    const response = await this.fetcher(`${this.config.url}${path}`, init);
    const body = await response.text();
    if (!response.ok) {
      throw new Error(`Supabase request failed (${response.status}): ${body.slice(0, 300)}`);
    }
    return (body ? JSON.parse(body) : null) as T;
  }

  async verifyOwner(accessToken: string): Promise<VerifiedSupabaseOwner> {
    if (!accessToken || accessToken.length > 8192) {
      throw new Error('A valid Supabase access token is required.');
    }
    const owner = await this.request<VerifiedSupabaseOwner>('/auth/v1/user', {
      method: 'GET',
      headers: {
        apikey: this.config.anonKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!owner || typeof owner.id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(owner.id)) {
      throw new Error('Supabase did not return a valid authenticated owner.');
    }
    return owner;
  }

  async saveSnapshot(
    accessToken: string,
    payload: Record<string, unknown>,
    schemaVersion = 1,
    source: 'migration' | 'autosave' | 'manual_backup' | 'restore' = 'autosave',
    expectedRevision?: number,
  ): Promise<SnapshotRecord> {
    if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
      throw new Error('schemaVersion must be a positive integer.');
    }
    if (expectedRevision !== undefined && (!Number.isInteger(expectedRevision) || expectedRevision < 0)) {
      throw new Error('expectedRevision must be a non-negative integer.');
    }
    const owner = await this.verifyOwner(accessToken);
    return this.saveSnapshotForOwner(owner.id, payload, schemaVersion, source, expectedRevision);
  }

  async saveSnapshotForOwner(
    ownerId: string,
    payload: Record<string, unknown>,
    schemaVersion = 1,
    source: 'migration' | 'autosave' | 'manual_backup' | 'restore' = 'autosave',
    expectedRevision?: number,
  ): Promise<SnapshotRecord> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
      throw new Error('A verified Supabase owner UUID is required.');
    }
    if (!Number.isInteger(schemaVersion) || schemaVersion < 1) {
      throw new Error('schemaVersion must be a positive integer.');
    }
    if (expectedRevision !== undefined && (!Number.isInteger(expectedRevision) || expectedRevision < 0)) {
      throw new Error('expectedRevision must be a non-negative integer.');
    }
    if (!isValidAlchemySnapshotPayload(payload)) {
      throw new Error('Snapshot payload does not match the required Alchemy state structure.');
    }
    const serializedPayload = stableJson(payload);
    if (Buffer.byteLength(serializedPayload, 'utf8') > 1_500_000) {
      throw new Error('Snapshot payload exceeds the 1.5 MB persistence limit.');
    }
    const payloadSha256 = createHash('sha256').update(serializedPayload).digest('hex');
    // Revision allocation and insertion happen in one database transaction. This
    // avoids duplicate revisions when autosaves from multiple tabs race.
    const rows = await this.request<SnapshotRecord[]>('/rest/v1/rpc/save_app_state_snapshot', {
      method: 'POST',
      headers: {
        ...this.serviceHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_owner_id: ownerId,
        p_schema_version: schemaVersion,
        p_payload: payload,
        p_payload_sha256: payloadSha256,
        p_source: source,
        p_expected_revision: expectedRevision ?? null,
      }),
    });
    if (!Array.isArray(rows) || !rows[0]) {
      throw new Error('Supabase did not return the saved snapshot.');
    }
    const saved = rows[0];
    if (!isValidSnapshotRecord(saved, ownerId) ||
        saved.schema_version !== schemaVersion ||
        saved.source !== source ||
        saved.payload_sha256 !== payloadSha256) {
      throw new Error('Supabase returned invalid snapshot metadata or content.');
    }
    const returnedHash = createHash('sha256').update(stableJson(saved.payload)).digest('hex');
    if (returnedHash !== payloadSha256) {
      throw new Error('Supabase returned a snapshot with a failed integrity check.');
    }
    return saved;
  }

  async loadLatestSnapshot(accessToken: string): Promise<SnapshotRecord | null> {
    const owner = await this.verifyOwner(accessToken);
    return this.loadLatestSnapshotForOwner(owner.id);
  }

  async loadLatestSnapshotForOwner(ownerId: string): Promise<SnapshotRecord | null> {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ownerId)) {
      throw new Error('A verified Supabase owner UUID is required.');
    }
    const rows = await this.request<SnapshotRecord[]>(
      `/rest/v1/app_state_snapshots?owner_id=eq.${ownerId}&select=id,owner_id,schema_version,revision,payload,payload_sha256,source,created_at&order=revision.desc&limit=1`,
      {
        method: 'GET',
        headers: this.serviceHeaders(),
      },
    );
    if (!Array.isArray(rows)) {
      throw new Error('Supabase returned an invalid snapshot collection.');
    }
    const snapshot = rows[0] ?? null;
    if (!snapshot) return null;
    if (snapshot.owner_id !== ownerId) {
      throw new Error('Stored Alchemy snapshot owner does not match the authenticated owner.');
    }
    if (!isValidSnapshotRecord(snapshot, ownerId)) {
      throw new Error('Stored Alchemy snapshot metadata is invalid.');
    }
    const actualHash = createHash('sha256').update(stableJson(snapshot.payload)).digest('hex');
    if (actualHash !== snapshot.payload_sha256) {
      throw new Error('Stored Alchemy snapshot integrity check failed.');
    }
    return snapshot;
  }

  /**
   * Saves the owner's state encrypted (AES-256-GCM, owner-bound). Postgres only
   * ever receives the ciphertext envelope; the checksum covers that envelope.
   */
  async saveEncryptedSnapshotForOwner(
    ownerId: string,
    payload: Record<string, unknown>,
    source: 'migration' | 'autosave' | 'manual_backup' | 'restore',
    expectedRevision: number | undefined,
    env: EncryptionEnvironment = process.env,
  ): Promise<SnapshotRecord> {
    if (!UUID.test(ownerId)) throw new Error('A verified Supabase owner UUID is required.');
    if (expectedRevision !== undefined && (!Number.isInteger(expectedRevision) || expectedRevision < 0)) {
      throw new Error('expectedRevision must be a non-negative integer.');
    }
    if (!isValidAlchemySnapshotPayload(payload)) {
      throw new Error('Snapshot payload does not match the required Alchemy state structure.');
    }
    const envelope = encryptSnapshotPayload(stableJson(payload), ownerId, env);
    const envelopeSha256 = createHash('sha256').update(stableJson(envelope)).digest('hex');
    const rows = await this.request<EncryptedSnapshotRow[]>('/rest/v1/rpc/save_app_state_snapshot', {
      method: 'POST',
      headers: { ...this.serviceHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_owner_id: ownerId,
        p_schema_version: 1,
        p_payload: envelope,
        p_payload_sha256: envelopeSha256,
        p_source: source,
        p_expected_revision: expectedRevision ?? null,
      }),
    });
    const saved = Array.isArray(rows) ? rows[0] : undefined;
    if (!saved || !isEncryptedRow(saved, ownerId) || saved.payload_sha256 !== envelopeSha256 || saved.source !== source) {
      throw new Error('Supabase returned invalid snapshot metadata or content.');
    }
    // Keep a bounded history so autosaves do not grow the table forever.
    await this.request('/rest/v1/rpc/prune_app_state_snapshots', {
      method: 'POST',
      headers: { ...this.serviceHeaders(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_owner_id: ownerId, p_keep: SNAPSHOT_HISTORY_TO_KEEP }),
    }).catch(() => undefined);
    return { ...saved, payload };
  }

  async loadLatestEncryptedSnapshotForOwner(
    ownerId: string,
    env: EncryptionEnvironment = process.env,
  ): Promise<SnapshotRecord | null> {
    if (!UUID.test(ownerId)) throw new Error('A verified Supabase owner UUID is required.');
    const rows = await this.request<EncryptedSnapshotRow[]>(
      `/rest/v1/app_state_snapshots?owner_id=eq.${ownerId}&select=id,owner_id,schema_version,revision,payload,payload_sha256,source,created_at&order=revision.desc&limit=1`,
      { method: 'GET', headers: this.serviceHeaders() },
    );
    if (!Array.isArray(rows)) throw new Error('Supabase returned an invalid snapshot collection.');
    const row = rows[0];
    if (!row) return null;
    if (!isEncryptedRow(row, ownerId)) throw new Error('Stored Alchemy snapshot metadata is invalid or not encrypted.');
    if (createHash('sha256').update(stableJson(row.payload)).digest('hex') !== row.payload_sha256) {
      throw new Error('Stored Alchemy snapshot integrity check failed.');
    }
    const payload = JSON.parse(decryptSnapshotPayload(row.payload, ownerId, env)) as unknown;
    if (!isValidAlchemySnapshotPayload(payload)) {
      throw new Error('Decrypted Alchemy snapshot does not match the required state structure.');
    }
    return { ...row, payload };
  }

  private serviceHeaders(): HeadersInit {
    return {
      apikey: this.config.serviceRoleKey,
      Authorization: `Bearer ${this.config.serviceRoleKey}`,
    };
  }
}

export function createSupabasePersistence(
  env: Record<string, string | undefined> = process.env,
  fetcher: FetchLike = fetch,
): SupabasePersistence | null {
  const config = readSupabaseServerConfig(env);
  return config ? new SupabasePersistence(config, fetcher) : null;
}
