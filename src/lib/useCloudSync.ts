import { useCallback, useEffect, useRef, useState } from 'react';
import { loadState, saveState, type AppState } from './storage';
import type { AlchemySnapshot } from './persistenceClient';
import {
  decideSync, readSyncMeta, writeSyncMeta, mergeStates, PRE_SYNC_BACKUP_KEY, type CloudSyncMeta,
} from './cloudSync';

export type CloudSyncStatus =
  | 'off'          // not signed in
  | 'checking'
  | 'synced'
  | 'saving'
  | 'offline'      // network unreachable; changes stay on this device and retry later
  | 'unavailable'  // server has no encrypted cloud storage configured
  | 'conflict'     // owner must choose
  | 'error';

export interface CloudConflict {
  reason: 'first_sync_both_have_data' | 'both_changed';
  remote: AlchemySnapshot;
}

const UPLOAD_DELAY_MS = 2500;
const PULL_INTERVAL_MS = 120_000;

type HttpResult = { status: number; body: any } | { status: 0; body: null };

async function http(method: 'GET' | 'POST', body?: unknown): Promise<HttpResult> {
  try {
    const response = await fetch('/api/persistence/app-snapshot', {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(30_000),
    });
    let parsed: any = null;
    try { parsed = await response.json(); } catch { parsed = null; }
    return { status: response.status, body: parsed };
  } catch {
    return { status: 0, body: null };
  }
}

function isSnapshot(value: any): value is AlchemySnapshot {
  return value && typeof value === 'object' && Number.isInteger(value.revision) && value.revision > 0 &&
    value.payload && typeof value.payload === 'object';
}

/**
 * Keeps this device and the encrypted cloud copy in step. Local storage stays the
 * working copy (works offline); the cloud is updated shortly after each change.
 */
export function useCloudSync(enabled: boolean, state: AppState, replaceState: (next: AppState) => void) {
  const [status, setStatus] = useState<CloudSyncStatus>('off');
  const [conflict, setConflict] = useState<CloudConflict | null>(null);
  const [meta, setMetaState] = useState<CloudSyncMeta>(() => readSyncMeta());

  const metaRef = useRef(meta);
  const stateRef = useRef(state);
  const applyingRemote = useRef(false);
  const ready = useRef(false);
  const busy = useRef(false);
  const rerun = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusRef = useRef(status);
  stateRef.current = state;
  statusRef.current = status;

  const setMeta = useCallback((next: CloudSyncMeta) => {
    metaRef.current = next;
    writeSyncMeta(next);
    setMetaState(next);
  }, []);

  const adoptRemote = useCallback((remote: AlchemySnapshot) => {
    const local = stateRef.current;
    if (!local.isSampleData) {
      try { localStorage.setItem(PRE_SYNC_BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), state: local })); } catch { /* best effort */ }
    }
    saveState(remote.payload as unknown as AppState);
    const normalized = loadState();
    applyingRemote.current = true;
    replaceState(normalized);
    setMeta({ revision: remote.revision, dirty: false, lastSyncedAt: new Date().toISOString() });
    setStatus('synced');
  }, [replaceState, setMeta]);

  const upload = useCallback(async (expectedRevision: number, payload?: AppState): Promise<void> => {
    setStatus('saving');
    const result = await http('POST', {
      payload: payload ?? stateRef.current, schemaVersion: 1,
      source: expectedRevision === 0 ? 'migration' : 'autosave', expectedRevision,
    });
    if (result.status === 200 && isSnapshot(result.body?.snapshot)) {
      // Only clear "dirty" when nothing changed while the upload was in flight.
      setMeta({ revision: result.body.snapshot.revision, dirty: rerun.current, lastSyncedAt: new Date().toISOString() });
      setStatus('synced');
      return;
    }
    if (result.status === 409) { rerun.current = true; return; } // pull again and decide
    if (result.status === 0) { setStatus('offline'); return; }
    if (result.status === 401) { setStatus('off'); return; }
    if (result.status === 503 && result.body?.code === 'snapshot_encryption_not_ready') { setStatus('unavailable'); return; }
    setStatus('error');
  }, [setMeta]);

  const sync = useCallback(async (): Promise<void> => {
    if (!enabled) return;
    if (busy.current) { rerun.current = true; return; }
    if (statusRef.current === 'conflict') return;
    busy.current = true;
    try {
      do {
        rerun.current = false;
        const result = await http('GET');
        if (result.status === 0) { setStatus('offline'); break; }
        if (result.status === 401) { setStatus('off'); break; }
        if (result.status === 503) { setStatus(result.body?.code === 'snapshot_encryption_not_ready' || /not configured/i.test(result.body?.error || '') ? 'unavailable' : 'error'); break; }
        if (result.status !== 200) { setStatus('error'); break; }
        const remote: AlchemySnapshot | null = isSnapshot(result.body?.snapshot) ? result.body.snapshot : null;
        ready.current = true;
        const decision = decideSync(metaRef.current, stateRef.current, remote);
        if (decision.kind === 'none') setStatus('synced');
        else if (decision.kind === 'adopt_remote' && remote) adoptRemote(remote);
        else if (decision.kind === 'upload') await upload(decision.expectedRevision);
        else if (decision.kind === 'ask' && remote) { setConflict({ reason: decision.reason, remote }); setStatus('conflict'); break; }
      } while (rerun.current);
    } finally {
      busy.current = false;
    }
  }, [enabled, adoptRemote, upload]);

  // Start / stop with the signed-in session.
  useEffect(() => {
    if (!enabled) { setStatus('off'); ready.current = false; return; }
    setStatus('checking');
    void sync();
    const onVisible = () => { if (document.visibilityState === 'visible') void sync(); };
    const onOnline = () => void sync();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => { if (document.visibilityState === 'visible') void sync(); }, PULL_INTERVAL_MS);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
    };
  }, [enabled, sync]);

  // Every local change marks the device dirty and schedules an upload.
  useEffect(() => {
    if (applyingRemote.current) { applyingRemote.current = false; return; }
    if (!enabled || !ready.current) {
      if (enabled && metaRef.current.revision !== null && !metaRef.current.dirty) setMeta({ ...metaRef.current, dirty: true });
      return;
    }
    if (!metaRef.current.dirty) setMeta({ ...metaRef.current, dirty: true });
    if (busy.current) rerun.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void sync(), UPLOAD_DELAY_MS);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [state, enabled, sync, setMeta]);

  const resolveConflict = useCallback(async (choice: 'merge' | 'cloud' | 'device') => {
    const current = conflict;
    if (!current) return;
    setConflict(null);
    if (choice === 'cloud') {
      adoptRemote(current.remote);
    } else if (choice === 'merge') {
      const local = stateRef.current;
      try { localStorage.setItem(PRE_SYNC_BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), state: local })); } catch { /* best effort */ }
      saveState(mergeStates(current.remote.payload as unknown as AppState, local));
      const merged = loadState();
      applyingRemote.current = true;
      replaceState(merged);
      setMeta({ revision: current.remote.revision, dirty: true, lastSyncedAt: metaRef.current.lastSyncedAt });
      await upload(current.remote.revision, merged);
    } else {
      setMeta({ revision: current.remote.revision, dirty: true, lastSyncedAt: metaRef.current.lastSyncedAt });
      setStatus('checking');
      await upload(current.remote.revision);
    }
  }, [conflict, adoptRemote, upload, setMeta]);

  return { status, conflict, lastSyncedAt: meta.lastSyncedAt, revision: meta.revision, resolveConflict, syncNow: sync };
}
