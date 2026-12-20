import type { AppState } from './storage';
import type { AlchemySnapshot } from './persistenceClient';

/** Per-device sync bookkeeping, stored next to the local app state. */
export interface CloudSyncMeta {
  /** Cloud revision this device last saw/wrote. null = this device has never synced. */
  revision: number | null;
  /** Local changes not yet confirmed by the cloud. */
  dirty: boolean;
  lastSyncedAt: string | null;
}

export const CLOUD_SYNC_META_KEY = 'alchemy_cloud_sync_v1';
export const PRE_SYNC_BACKUP_KEY = 'alchemy_pre_sync_backup_v1';
export const EMPTY_SYNC_META: CloudSyncMeta = { revision: null, dirty: false, lastSyncedAt: null };

export type SyncDecision =
  | { kind: 'none' }
  | { kind: 'upload'; expectedRevision: number }
  | { kind: 'adopt_remote' }
  /** Both this device and the cloud hold different data: the owner must choose. */
  | { kind: 'ask'; reason: 'first_sync_both_have_data' | 'both_changed' };

export function readSyncMeta(storage: Pick<Storage, 'getItem'> = localStorage): CloudSyncMeta {
  try {
    const parsed = JSON.parse(storage.getItem(CLOUD_SYNC_META_KEY) || 'null');
    if (!parsed || typeof parsed !== 'object') return { ...EMPTY_SYNC_META };
    const revision = Number.isInteger(parsed.revision) && parsed.revision >= 0 ? parsed.revision : null;
    return {
      revision,
      dirty: parsed.dirty === true,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
    };
  } catch {
    return { ...EMPTY_SYNC_META };
  }
}

export function writeSyncMeta(meta: CloudSyncMeta, storage: Pick<Storage, 'setItem'> = localStorage): void {
  try { storage.setItem(CLOUD_SYNC_META_KEY, JSON.stringify(meta)); } catch { /* bookkeeping only */ }
}

/** Sample data never counts as the owner's own data. */
const OWNER_COLLECTIONS = [
  'tasks', 'goals', 'ideas', 'projects', 'calendarEvents', 'memories', 'dailyCheckIns',
  'intentions', 'marilunaOfferings', 'marilunaClients',
] as const;

/**
 * Own data = something the owner made herself. Defaults, generated notifications
 * and sample data do not count, so a fresh device simply receives the cloud copy.
 */
export function hasOwnData(state: AppState): boolean {
  if (state.isSampleData) return false;
  const record = state as unknown as Record<string, unknown>;
  if (OWNER_COLLECTIONS.some((key) => Array.isArray(record[key]) && (record[key] as unknown[]).length > 0)) return true;
  if ((state.contentPlan?.posts?.length ?? 0) > 0) return true;
  if ((state.chatHistory?.filter((m: { role?: string }) => m.role === 'user').length ?? 0) > 0) return true;
  if (state.cycleProfile?.lastPeriodStartDate) return true;
  return state.setupStatus === 'completed';
}

/**
 * Decides what to do after reading the cloud. It never silently discards data:
 * whenever both sides hold diverging data, it asks.
 */
export function decideSync(meta: CloudSyncMeta, local: AppState, remote: AlchemySnapshot | null): SyncDecision {
  const remoteRevision = remote?.revision ?? 0;

  if (meta.revision === null) {
    // First sync on this device.
    if (!remote) return hasOwnData(local) ? { kind: 'upload', expectedRevision: 0 } : { kind: 'none' };
    if (!hasOwnData(local)) return { kind: 'adopt_remote' };
    return { kind: 'ask', reason: 'first_sync_both_have_data' };
  }

  if (remoteRevision === meta.revision) {
    return meta.dirty ? { kind: 'upload', expectedRevision: meta.revision } : { kind: 'none' };
  }

  if (remoteRevision > meta.revision) {
    return meta.dirty ? { kind: 'ask', reason: 'both_changed' } : { kind: 'adopt_remote' };
  }

  // The cloud is behind what this device saw (history was reset): re-upload, never adopt older data.
  return { kind: 'upload', expectedRevision: remoteRevision };
}

type WithId = { id?: unknown };
const isIdList = (value: unknown): value is WithId[] =>
  Array.isArray(value) && value.every((item) => item && typeof item === 'object' && typeof (item as WithId).id === 'string');

function unionById(remote: WithId[], local: WithId[]): WithId[] {
  const seen = new Set(remote.map((item) => item.id));
  return [...remote, ...local.filter((item) => !seen.has(item.id))];
}

/**
 * Combines both versions without losing anything that was added on either side:
 * the cloud version is the base, and every item that exists only on this device
 * (same list, unknown id) is added. Items present on both sides keep the cloud version.
 */
export function mergeStates(remote: AppState, local: AppState): AppState {
  const merged: Record<string, unknown> = { ...(remote as unknown as Record<string, unknown>) };
  const localRecord = local as unknown as Record<string, unknown>;
  for (const [key, remoteValue] of Object.entries(merged)) {
    const localValue = localRecord[key];
    if (key === 'chatHistory') continue;
    if (isIdList(remoteValue) && isIdList(localValue)) merged[key] = unionById(remoteValue, localValue);
  }
  for (const [key, localValue] of Object.entries(localRecord)) {
    if (!(key in merged)) merged[key] = localValue;
  }
  const rp = remote.contentPlan?.posts; const lp = local.contentPlan?.posts;
  if (isIdList(rp) && isIdList(lp)) {
    merged.contentPlan = { ...remote.contentPlan, posts: unionById(rp, lp) };
  }
  return merged as unknown as AppState;
}
