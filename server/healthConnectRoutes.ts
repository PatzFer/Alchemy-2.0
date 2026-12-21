/**
 * Health Connect: koppelen van het Android-appje en ontvangen van records.
 *
 * - De web-app (ingelogd) vraagt een koppelcode (8 tekens, 10 minuten geldig, één keer bruikbaar).
 * - Het appje ruilt die code in voor een eigen toestelsleutel (alleen de hash wordt bewaard).
 * - Het appje stuurt records met die sleutel; ze worden versleuteld in een inbox gezet.
 * - De web-app haalt de inbox op, verwerkt alles lokaal en bevestigt; dan worden ze gewist.
 */
import { Router, type Request, type Response } from 'express';
import { createHash, randomBytes, randomInt } from 'node:crypto';
import { requireAppAuth } from './security';
import { resolveOwnerId } from './persistenceRoutes';
import { readSupabaseServerConfig, type SupabaseServerConfig } from './supabasePersistence';
import { decryptSecret, encryptSecret, type EncryptedSecret } from './secretEncryption';
import { normalizeHcRecord, normalizePairCode, PAIR_ALPHABET, formatPairCode, type HcRecord } from '../src/lib/healthConnectSync';

export const PAIR_CODE_MINUTES = 10;
export const MAX_RECORDS_PER_UPLOAD = 500;

export interface HealthDeviceRow {
  id: string;
  owner_id: string;
  label: string;
  created_at: string;
  last_seen_at: string | null;
  revoked_at: string | null;
}

export interface HealthInboxRow {
  id: string;
  payload: EncryptedSecret;
}

export interface HealthStore {
  savePairCode(ownerId: string, codeHash: string, expiresAt: string): Promise<void>;
  /** Markeert de code als gebruikt en geeft de eigenaar, of null als ze ongeldig/verlopen/gebruikt is. */
  consumePairCode(codeHash: string, nowIso: string): Promise<string | null>;
  createDevice(ownerId: string, tokenHash: string, label: string): Promise<string>;
  findDeviceByToken(tokenHash: string): Promise<HealthDeviceRow | null>;
  touchDevice(id: string, nowIso: string): Promise<void>;
  listDevices(ownerId: string): Promise<HealthDeviceRow[]>;
  revokeDevice(ownerId: string, id: string, nowIso: string): Promise<void>;
  upsertInbox(ownerId: string, deviceId: string, rows: { record_key: string; payload: EncryptedSecret }[]): Promise<void>;
  readInbox(ownerId: string, limit: number): Promise<HealthInboxRow[]>;
  deleteInbox(ownerId: string, ids: string[]): Promise<void>;
}

export const sha256 = (value: string) => createHash('sha256').update(value, 'utf8').digest('hex');

export function generatePairCode(): string {
  let code = '';
  for (let i = 0; i < 8; i += 1) code += PAIR_ALPHABET[randomInt(PAIR_ALPHABET.length)];
  return code;
}

export function generateDeviceToken(): string {
  return `ahc_${randomBytes(32).toString('base64url')}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---- kern, los van Express (testbaar) ----

export async function startPairing(store: HealthStore, ownerId: string, now = new Date()) {
  const code = generatePairCode();
  const expiresAt = new Date(now.getTime() + PAIR_CODE_MINUTES * 60_000).toISOString();
  await store.savePairCode(ownerId, sha256(code), expiresAt);
  return { code: formatPairCode(code), expiresAt };
}

export async function completePairing(store: HealthStore, rawCode: unknown, rawLabel: unknown, now = new Date()) {
  const code = normalizePairCode(rawCode);
  if (!code) return { ok: false as const, status: 400, error: 'Die code klopt niet. Hij heeft 8 tekens, zoals ABCD-EFGH.' };
  const ownerId = await store.consumePairCode(sha256(code), now.toISOString());
  if (!ownerId) return { ok: false as const, status: 400, error: 'Die code is verlopen of al gebruikt. Vraag in Alchemy een nieuwe.' };
  const token = generateDeviceToken();
  const label = typeof rawLabel === 'string' && rawLabel.trim() ? rawLabel.trim().slice(0, 60) : 'Android';
  await store.createDevice(ownerId, sha256(token), label);
  return { ok: true as const, token };
}

export async function ingestRecords(
  store: HealthStore,
  token: string | undefined,
  rawRecords: unknown,
  env: Record<string, string | undefined> = process.env,
  now = new Date(),
) {
  if (!token || !/^ahc_[A-Za-z0-9_-]{40,60}$/.test(token)) return { ok: false as const, status: 401, error: 'Dit toestel is niet gekoppeld.' };
  const device = await store.findDeviceByToken(sha256(token));
  if (!device || device.revoked_at) return { ok: false as const, status: 401, error: 'Dit toestel is ontkoppeld. Koppel opnieuw in Alchemy.' };
  if (!Array.isArray(rawRecords)) return { ok: false as const, status: 400, error: 'Geen records ontvangen.' };
  if (rawRecords.length > MAX_RECORDS_PER_UPLOAD) return { ok: false as const, status: 413, error: 'Te veel records in één keer.' };
  const records = rawRecords.map(normalizeHcRecord).filter((r): r is HcRecord => r !== null);
  const unique = new Map(records.map((r) => [`${r.kind}:${r.key}`, r]));
  const rows = [...unique.entries()].map(([recordKey, record]) => ({
    record_key: recordKey.slice(0, 200),
    payload: encryptSecret(JSON.stringify(record), device.owner_id, 'health_inbox_record', env),
  }));
  if (rows.length) await store.upsertInbox(device.owner_id, device.id, rows);
  await store.touchDevice(device.id, now.toISOString());
  return { ok: true as const, accepted: rows.length, rejected: rawRecords.length - records.length };
}

export async function readInboxRecords(store: HealthStore, ownerId: string, env: Record<string, string | undefined> = process.env) {
  const rows = await store.readInbox(ownerId, 1000);
  const items: { id: string; record: HcRecord }[] = [];
  const broken: string[] = [];
  for (const row of rows) {
    try {
      const record = normalizeHcRecord(JSON.parse(decryptSecret(row.payload, ownerId, 'health_inbox_record', env)));
      if (record) items.push({ id: row.id, record });
      else broken.push(row.id);
    } catch {
      broken.push(row.id);
    }
  }
  if (broken.length) await store.deleteInbox(ownerId, broken);
  return items;
}

// ---- Supabase ----

export class SupabaseHealthStore implements HealthStore {
  constructor(private readonly config: SupabaseServerConfig, private readonly fetcher: typeof fetch = fetch) {}

  private async call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await this.fetcher(`${this.config.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.config.serviceRoleKey,
        Authorization: `Bearer ${this.config.serviceRoleKey}`,
        'Content-Type': 'application/json',
        ...(init.headers || {}),
      },
    });
    const text = await response.text();
    if (!response.ok) {
      const error = new Error(`Supabase health request failed (${response.status})`);
      (error as any).status = response.status;
      throw error;
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  async savePairCode(ownerId: string, codeHash: string, expiresAt: string) {
    await this.call('health_pairing_codes', { method: 'POST', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ code_hash: codeHash, owner_id: ownerId, expires_at: expiresAt }) });
  }

  async consumePairCode(codeHash: string, nowIso: string) {
    const rows = await this.call<{ owner_id: string }[]>(
      `health_pairing_codes?code_hash=eq.${codeHash}&used_at=is.null&expires_at=gt.${encodeURIComponent(nowIso)}`,
      { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify({ used_at: nowIso }) },
    );
    return rows?.[0]?.owner_id ?? null;
  }

  async createDevice(ownerId: string, tokenHash: string, label: string) {
    const rows = await this.call<{ id: string }[]>('health_devices', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ owner_id: ownerId, token_hash: tokenHash, label }),
    });
    return rows[0].id;
  }

  async findDeviceByToken(tokenHash: string) {
    const rows = await this.call<HealthDeviceRow[]>(`health_devices?token_hash=eq.${tokenHash}&select=id,owner_id,label,created_at,last_seen_at,revoked_at`);
    return rows?.[0] ?? null;
  }

  async touchDevice(id: string, nowIso: string) {
    await this.call(`health_devices?id=eq.${id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_seen_at: nowIso }) });
  }

  listDevices(ownerId: string) {
    return this.call<HealthDeviceRow[]>(`health_devices?owner_id=eq.${encodeURIComponent(ownerId)}&revoked_at=is.null&select=id,owner_id,label,created_at,last_seen_at,revoked_at&order=created_at.desc`);
  }

  async revokeDevice(ownerId: string, id: string, nowIso: string) {
    await this.call(`health_devices?id=eq.${id}&owner_id=eq.${encodeURIComponent(ownerId)}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ revoked_at: nowIso }) });
  }

  async upsertInbox(ownerId: string, deviceId: string, rows: { record_key: string; payload: EncryptedSecret }[]) {
    await this.call('health_inbox?on_conflict=owner_id,record_key', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows.map((r) => ({ owner_id: ownerId, device_id: deviceId, record_key: r.record_key, payload: r.payload, received_at: new Date().toISOString() }))),
    });
  }

  readInbox(ownerId: string, limit: number) {
    return this.call<HealthInboxRow[]>(`health_inbox?owner_id=eq.${encodeURIComponent(ownerId)}&select=id,payload&order=received_at.asc&limit=${limit}`);
  }

  async deleteInbox(ownerId: string, ids: string[]) {
    const safe = ids.filter((id) => UUID.test(id));
    for (let i = 0; i < safe.length; i += 100) {
      const chunk = safe.slice(i, i + 100);
      await this.call(`health_inbox?owner_id=eq.${encodeURIComponent(ownerId)}&id=in.(${chunk.join(',')})`, { method: 'DELETE' });
    }
  }
}

function getStore(): HealthStore | null {
  try {
    const config = readSupabaseServerConfig();
    return config ? new SupabaseHealthStore(config) : null;
  } catch {
    return null;
  }
}

// Eenvoudige rem op het raden van koppelcodes.
const pairAttempts = new Map<string, { count: number; resetAt: number }>();
function tooManyPairAttempts(ip: string, now = Date.now()): boolean {
  const entry = pairAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    pairAttempts.set(ip, { count: 1, resetAt: now + 15 * 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 10;
}

function bearer(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (typeof header !== 'string') return undefined;
  const [scheme, value] = header.split(' ');
  return scheme === 'Bearer' && value ? value.trim() : undefined;
}

const UNAVAILABLE = { error: 'Health Connect is nog niet ingesteld op de server.' };
const router = Router();

router.post('/pair/start', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  try {
    return res.json(await startPairing(store, ownerId));
  } catch {
    return res.status(503).json({ error: 'Kon geen koppelcode maken. Probeer zo nog eens.' });
  }
});

router.post('/pair/complete', async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  if (tooManyPairAttempts(req.ip || 'unknown')) return res.status(429).json({ error: 'Te veel pogingen. Wacht een kwartiertje.' });
  try {
    const result = await completePairing(store, req.body?.code, req.body?.label);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ token: result.token });
  } catch {
    return res.status(503).json({ error: 'Koppelen lukte niet. Probeer zo nog eens.' });
  }
});

router.post('/readings', async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  try {
    const result = await ingestRecords(store, bearer(req), req.body?.records);
    if (!result.ok) return res.status(result.status).json({ error: result.error });
    return res.json({ accepted: result.accepted, rejected: result.rejected });
  } catch {
    return res.status(503).json({ error: 'Kon de gegevens nu niet bewaren. Het appje probeert het later opnieuw.' });
  }
});

router.get('/inbox', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  try {
    return res.json({ items: await readInboxRecords(store, ownerId) });
  } catch {
    return res.status(503).json({ error: 'Kon de nieuwe gegevens nu niet ophalen.' });
  }
});

router.post('/inbox/ack', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((id: unknown) => typeof id === 'string' && UUID.test(id)).slice(0, 1000) : [];
  try {
    await store.deleteInbox(ownerId, ids);
    return res.json({ ok: true });
  } catch {
    return res.status(503).json({ error: 'Kon niet bevestigen.' });
  }
});

router.get('/devices', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  try {
    const devices = await store.listDevices(ownerId);
    return res.json({ devices: devices.map((d) => ({ id: d.id, label: d.label, createdAt: d.created_at, lastSeenAt: d.last_seen_at })) });
  } catch {
    return res.status(503).json({ error: 'Kon de toestellen niet ophalen.' });
  }
});

router.post('/devices/:id/revoke', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json(UNAVAILABLE);
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  if (!UUID.test(req.params.id)) return res.status(400).json({ error: 'Onbekend toestel.' });
  try {
    await store.revokeDevice(ownerId, req.params.id, new Date().toISOString());
    return res.json({ ok: true });
  } catch {
    return res.status(503).json({ error: 'Ontkoppelen lukte niet.' });
  }
});

export default router;
