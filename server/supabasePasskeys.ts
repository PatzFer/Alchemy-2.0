import type { SupabaseServerConfig, FetchLike } from './supabasePersistence';
import type { PasskeyCredential } from './security';

/**
 * Bewaart passkeys (vingerafdruk / gezicht) in Supabase, zodat ze een herstart van de server overleven.
 * Alleen de PUBLIEKE sleutel staat hier; de vingerafdruk zelf verlaat het toestel nooit.
 * Server-only: gebruikt de service role en wordt nooit naar de browser gestuurd.
 */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CREDENTIAL_ID = /^[A-Za-z0-9_-]{1,2048}$/;
const TRANSPORTS = new Set(['usb', 'nfc', 'ble', 'internal', 'hybrid']);

interface PasskeyRow {
  owner_id: string;
  credential_id: string;
  public_key: string;
  counter: number | string;
  transports: string[] | null;
  nickname: string;
  aaguid: string | null;
  backed_up: boolean | null;
  created_at: string;
  last_used_at: string | null;
}

const SELECT = 'owner_id,credential_id,public_key,counter,transports,nickname,aaguid,backed_up,created_at,last_used_at';

function toCredential(row: PasskeyRow): PasskeyCredential | null {
  const counter = Number(row.counter);
  if (!row || typeof row.credential_id !== 'string' || !CREDENTIAL_ID.test(row.credential_id) ||
      typeof row.public_key !== 'string' || !/^[A-Za-z0-9_-]+$/.test(row.public_key) ||
      !Number.isSafeInteger(counter) || counter < 0) return null;
  return {
    id: row.credential_id,
    publicKey: row.public_key,
    counter,
    transports: Array.isArray(row.transports) ? row.transports.filter((t) => TRANSPORTS.has(t)) : undefined,
    nickname: typeof row.nickname === 'string' && row.nickname.trim() ? row.nickname : 'Passkey',
    createdAt: row.created_at,
    lastUsedAt: row.last_used_at || row.created_at,
    aaguid: row.aaguid || undefined,
    backedUp: typeof row.backed_up === 'boolean' ? row.backed_up : undefined,
  };
}

export class SupabasePasskeyStore {
  constructor(private readonly config: SupabaseServerConfig, private readonly fetcher: FetchLike = fetch) {}

  async list(ownerId: string): Promise<PasskeyCredential[]> {
    this.assertOwner(ownerId);
    const query = new URLSearchParams({ select: SELECT, owner_id: `eq.${ownerId}`, order: 'created_at.asc' });
    const rows = await this.request<PasskeyRow[]>(`security_passkeys?${query}`, { method: 'GET' });
    return rows.map(toCredential).filter((c): c is PasskeyCredential => !!c);
  }

  /** Voor het inloggen: welke eigenaar hoort bij deze passkey? */
  async findByCredentialId(credentialId: string): Promise<{ ownerId: string; credential: PasskeyCredential } | null> {
    if (!CREDENTIAL_ID.test(credentialId)) return null;
    const query = new URLSearchParams({ select: SELECT, credential_id: `eq.${credentialId}`, limit: '1' });
    const rows = await this.request<PasskeyRow[]>(`security_passkeys?${query}`, { method: 'GET' });
    const row = rows[0];
    const credential = row ? toCredential(row) : null;
    if (!row || !credential || !UUID_PATTERN.test(row.owner_id)) return null;
    return { ownerId: row.owner_id, credential };
  }

  async count(): Promise<number> {
    const rows = await this.request<Array<{ credential_id: string }>>('security_passkeys?select=credential_id&limit=50', { method: 'GET' });
    return rows.length;
  }

  async insert(ownerId: string, cred: PasskeyCredential): Promise<void> {
    this.assertOwner(ownerId);
    if (!CREDENTIAL_ID.test(cred.id)) throw new Error('Passkey credential id is invalid.');
    await this.request('security_passkeys', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({
        owner_id: ownerId,
        credential_id: cred.id,
        public_key: cred.publicKey,
        counter: cred.counter,
        transports: (cred.transports || []).filter((t) => TRANSPORTS.has(t)),
        nickname: cred.nickname.slice(0, 120),
        aaguid: cred.aaguid || null,
        backed_up: typeof cred.backedUp === 'boolean' ? cred.backedUp : null,
      }),
    }, false);
  }

  async updateUsage(credentialId: string, counter: number): Promise<void> {
    if (!CREDENTIAL_ID.test(credentialId) || !Number.isSafeInteger(counter) || counter < 0) return;
    const query = new URLSearchParams({ credential_id: `eq.${credentialId}` });
    await this.request(`security_passkeys?${query}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ counter, last_used_at: new Date().toISOString() }),
    }, false);
  }

  async delete(ownerId: string, credentialId: string): Promise<boolean> {
    this.assertOwner(ownerId);
    if (!CREDENTIAL_ID.test(credentialId)) return false;
    const query = new URLSearchParams({ owner_id: `eq.${ownerId}`, credential_id: `eq.${credentialId}`, select: 'credential_id' });
    const rows = await this.request<unknown[]>(`security_passkeys?${query}`, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' },
    });
    return rows.length > 0;
  }

  private assertOwner(ownerId: string): void {
    if (!UUID_PATTERN.test(ownerId)) throw new Error('A verified Supabase owner UUID is required.');
  }

  private async request<T>(path: string, init: RequestInit, parse = true): Promise<T> {
    const response = await this.fetcher(`${this.config.url}/rest/v1/${path}`, {
      ...init,
      headers: {
        apikey: this.config.serviceRoleKey,
        Authorization: `Bearer ${this.config.serviceRoleKey}`,
        ...(init.headers || {}),
      },
    });
    const body = await response.text();
    if (!response.ok) throw new Error(`Supabase passkey request failed (${response.status}).`);
    if (!parse) return undefined as T;
    const rows: unknown = body ? JSON.parse(body) : [];
    if (!Array.isArray(rows)) throw new Error('Supabase returned invalid passkey rows.');
    return rows as T;
  }
}
