/** Web-app ↔ server voor Health Connect (koppelen, toestellen, inbox). */
import { normalizeHcRecord, type HcRecord } from './healthConnectSync';

export const APK_URL = '/downloads/alchemy-gezondheid.apk';

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/health-connect${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    credentials: 'same-origin',
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(payload && typeof payload.error === 'string' ? payload.error : 'Dat lukte nu niet.');
    (error as Error & { status?: number }).status = res.status;
    throw error;
  }
  return payload as T;
}

export function startPairing() {
  return call<{ code: string; expiresAt: string }>('/pair/start', { method: 'POST', body: '{}' });
}

export interface HealthDevice {
  id: string;
  label: string;
  createdAt: string;
  lastSeenAt: string | null;
}

export async function listDevices(): Promise<HealthDevice[]> {
  return (await call<{ devices: HealthDevice[] }>('/devices')).devices ?? [];
}

export function revokeDevice(id: string) {
  return call<{ ok: boolean }>(`/devices/${encodeURIComponent(id)}/revoke`, { method: 'POST', body: '{}' });
}

export async function fetchInbox(): Promise<{ id: string; record: HcRecord }[]> {
  const res = await call<{ items: { id: string; record: unknown }[] }>('/inbox');
  return (res.items ?? []).flatMap((item) => {
    const record = normalizeHcRecord(item.record);
    return record && typeof item.id === 'string' ? [{ id: item.id, record }] : [];
  });
}

export function ackInbox(ids: string[]) {
  return call<{ ok: boolean }>('/inbox/ack', { method: 'POST', body: JSON.stringify({ ids }) });
}

export function timeAgoNl(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return 'nog nooit';
  const minutes = Math.round((now - Date.parse(iso)) / 60_000);
  if (!Number.isFinite(minutes)) return 'onbekend';
  if (minutes < 2) return 'net nog';
  if (minutes < 60) return `${minutes} minuten geleden`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} uur geleden`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'gisteren' : `${days} dagen geleden`;
}

// De kaart in Gezondheid kan "Nu ophalen" vragen aan de hook in App.
let syncRunner: (() => Promise<string>) | null = null;

export function registerSyncRunner(fn: () => Promise<string>) {
  syncRunner = fn;
  return () => { if (syncRunner === fn) syncRunner = null; };
}

export function runSyncNow(): Promise<string> {
  return syncRunner ? syncRunner() : Promise.resolve('Open Alchemy even opnieuw en probeer dan nog eens.');
}
