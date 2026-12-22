import { Router, Request, Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import webpush from 'web-push';
import { requireAppAuth } from './security';
import { resolveOwnerId } from './persistenceRoutes';
import { createSupabasePersistence, readSupabaseServerConfig, SupabaseServerConfig } from './supabasePersistence';
import {
  getLocalClock,
  planPushMessage,
  PushDeliveryRecord,
  PushMessage,
  withMindfulDefaults,
} from '../src/lib/pushPlanner';
import { resolveWorkSchedule } from '../src/lib/dayGuard';

/**
 * Phone notifications (web push, VAPID). Sends even when the app is closed:
 * Supabase pg_cron calls /api/push/tick once an hour during the day, and the server
 * decides from her latest (encrypted) app state whether one message is worth it.
 */

export interface PushSubscriptionRow {
  id: string;
  owner_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  time_zone: string;
}

export interface PushStore {
  ownersWithSubscriptions(): Promise<string[]>;
  subscriptionsFor(ownerId: string): Promise<PushSubscriptionRow[]>;
  upsertSubscription(ownerId: string, sub: { endpoint: string; p256dh: string; auth: string; timeZone: string; userAgent?: string }): Promise<void>;
  deleteSubscription(ownerId: string, endpoint: string): Promise<void>;
  deleteSubscriptionById(id: string): Promise<void>;
  markSuccess(id: string): Promise<void>;
  recentDeliveries(ownerId: string, sinceDate: string): Promise<PushDeliveryRecord[]>;
  /** False when that dedupe key was already recorded (another tick won). */
  recordDelivery(ownerId: string, message: PushMessage, localDate: string): Promise<boolean>;
}

export type PushSender = (sub: PushSubscriptionRow, payload: string) => Promise<void>;

export class SupabasePushStore implements PushStore {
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
      const error = new Error(`Supabase push request failed (${response.status})`);
      (error as any).status = response.status;
      (error as any).body = text.slice(0, 200);
      throw error;
    }
    return (text ? JSON.parse(text) : null) as T;
  }

  async ownersWithSubscriptions(): Promise<string[]> {
    const rows = await this.call<{ owner_id: string }[]>('push_subscriptions?select=owner_id');
    return [...new Set((rows || []).map((r) => r.owner_id))];
  }

  subscriptionsFor(ownerId: string) {
    return this.call<PushSubscriptionRow[]>(`push_subscriptions?owner_id=eq.${encodeURIComponent(ownerId)}&select=id,owner_id,endpoint,p256dh,auth,time_zone`);
  }

  async upsertSubscription(ownerId: string, sub: { endpoint: string; p256dh: string; auth: string; timeZone: string; userAgent?: string }) {
    await this.call('push_subscriptions?on_conflict=endpoint', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        owner_id: ownerId, endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth,
        time_zone: sub.timeZone, user_agent: sub.userAgent?.slice(0, 200) || null, failure_count: 0,
      }),
    });
  }

  async deleteSubscription(ownerId: string, endpoint: string) {
    await this.call(`push_subscriptions?owner_id=eq.${encodeURIComponent(ownerId)}&endpoint=eq.${encodeURIComponent(endpoint)}`, { method: 'DELETE' });
  }

  async deleteSubscriptionById(id: string) {
    await this.call(`push_subscriptions?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  async markSuccess(id: string) {
    await this.call(`push_subscriptions?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ last_success_at: new Date().toISOString(), failure_count: 0 }),
    });
  }

  recentDeliveries(ownerId: string, sinceDate: string) {
    return this.call<PushDeliveryRecord[]>(
      `push_deliveries?owner_id=eq.${encodeURIComponent(ownerId)}&local_date=gte.${sinceDate}&select=kind,dedupe_key,local_date,sent_at&order=sent_at.desc&limit=200`,
    );
  }

  async recordDelivery(ownerId: string, message: PushMessage, localDate: string): Promise<boolean> {
    try {
      await this.call('push_deliveries', {
        method: 'POST',
        headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ owner_id: ownerId, kind: message.kind, dedupe_key: message.dedupeKey, local_date: localDate }),
      });
      return true;
    } catch (error) {
      if ((error as any).status === 409) return false;
      throw error;
    }
  }
}

export function readVapidConfig(env: Record<string, string | undefined> = process.env) {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: env.VAPID_SUBJECT?.trim() || 'https://alchemy-2-0.onrender.com' };
}

function createWebPushSender(): PushSender | null {
  const vapid = readVapidConfig();
  if (!vapid) return null;
  return async (sub, payload) => {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      payload,
      { vapidDetails: vapid, TTL: 4 * 60 * 60, urgency: 'normal' },
    );
  };
}

/** Sends one payload to every device of the owner; drops subscriptions that are gone. */
export async function sendToOwner(store: PushStore, sender: PushSender, ownerId: string, payload: object): Promise<number> {
  const subs = await store.subscriptionsFor(ownerId);
  let delivered = 0;
  for (const sub of subs) {
    try {
      await sender(sub, JSON.stringify(payload));
      delivered++;
      await store.markSuccess(sub.id).catch(() => undefined);
    } catch (error) {
      const status = (error as any)?.statusCode;
      if (status === 404 || status === 410) await store.deleteSubscriptionById(sub.id).catch(() => undefined);
    }
  }
  return delivered;
}

export type StateLoader = (ownerId: string) => Promise<Record<string, any> | null>;

export async function runPushTick(deps: { store: PushStore; sender: PushSender; loadState: StateLoader; now?: Date }) {
  const now = deps.now || new Date();
  const results: { sent: number; skipped: number } = { sent: 0, skipped: 0 };
  for (const ownerId of await deps.store.ownersWithSubscriptions()) {
    const subs = await deps.store.subscriptionsFor(ownerId);
    if (!subs.length) continue;
    const state = await deps.loadState(ownerId);
    if (!state) { results.skipped++; continue; }
    const settings = withMindfulDefaults({ ...(state.notificationSettings || {}) });
    const timeZone = settings.timeZone || subs[0].time_zone || 'Europe/Brussels';
    const clock = getLocalClock(now, timeZone);
    const since = new Date(Date.parse(clock.date + 'T00:00:00Z') - 8 * 86_400_000).toISOString().slice(0, 10);
    const deliveries = await deps.store.recentDeliveries(ownerId, since);
    const message = planPushMessage({
      clock,
      settings,
      tasks: Array.isArray(state.tasks) ? state.tasks : [],
      calendarEvents: Array.isArray(state.calendarEvents) ? state.calendarEvents : [],
      ideas: Array.isArray(state.ideas) ? state.ideas : [],
      weekReviews: Array.isArray(state.weekReviews) ? state.weekReviews : [],
      dailyRituals: Array.isArray(state.dailyRituals) ? state.dailyRituals : [],
      intentions: Array.isArray(state.intentions) ? state.intentions : [],
      workSchedule: resolveWorkSchedule(state.foundation?.lifeWork, state.lifeProfile),
      dailyCheckIns: Array.isArray(state.dailyCheckIns) ? state.dailyCheckIns : [],
      routines: Array.isArray(state.lifeProfile?.routines) ? state.lifeProfile.routines : [],
      lifeReminders: state.lifeReminders && typeof state.lifeReminders === 'object' ? state.lifeReminders : {},
      deliveries,
    });
    if (!message) { results.skipped++; continue; }
    // Record first: a double tick can never send the same message twice.
    if (!(await deps.store.recordDelivery(ownerId, message, clock.date))) { results.skipped++; continue; }
    const delivered = await sendToOwner(deps.store, deps.sender, ownerId, {
      title: message.title, body: message.body, url: message.url, tag: message.kind,
    });
    if (delivered) results.sent++; else results.skipped++;
  }
  return results;
}

function secretsMatch(given: unknown, expected: string | undefined): boolean {
  if (!expected || typeof given !== 'string') return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ENDPOINT_PATTERN = /^https:\/\/[^\s]{10,2000}$/;
const KEY_PATTERN = /^[A-Za-z0-9_-]{10,200}={0,2}$/;

function getStore(): PushStore | null {
  try {
    const config = readSupabaseServerConfig();
    return config ? new SupabasePushStore(config) : null;
  } catch {
    return null;
  }
}

const router = Router();

router.get('/public-key', (_req: Request, res: Response) => {
  const vapid = readVapidConfig();
  if (!vapid) return res.status(503).json({ configured: false, error: 'Meldingen zijn nog niet ingesteld op de server.' });
  return res.json({ configured: true, publicKey: vapid.publicKey });
});

router.post('/subscribe', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store || !readVapidConfig()) return res.status(503).json({ error: 'Meldingen zijn nog niet ingesteld op de server.' });
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  const sub = req.body?.subscription;
  const endpoint = sub?.endpoint;
  const p256dh = sub?.keys?.p256dh;
  const auth = sub?.keys?.auth;
  if (!ENDPOINT_PATTERN.test(endpoint || '') || !KEY_PATTERN.test(p256dh || '') || !KEY_PATTERN.test(auth || '')) {
    return res.status(400).json({ error: 'Ongeldig abonnement.' });
  }
  const tz = typeof req.body?.timeZone === 'string' && /^[A-Za-z_]+(\/[A-Za-z_+-]+){0,2}$/.test(req.body.timeZone)
    ? req.body.timeZone : 'Europe/Brussels';
  try {
    await store.upsertSubscription(ownerId, { endpoint, p256dh, auth, timeZone: tz, userAgent: String(req.headers['user-agent'] || '') });
    return res.json({ ok: true });
  } catch {
    return res.status(503).json({ error: 'Kon dit toestel niet aanmelden. Probeer zo nog eens.' });
  }
});

router.post('/unsubscribe', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  if (!store) return res.status(503).json({ error: 'Meldingen zijn nog niet ingesteld op de server.' });
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  const endpoint = req.body?.endpoint;
  if (!ENDPOINT_PATTERN.test(endpoint || '')) return res.status(400).json({ error: 'Ongeldig toestel.' });
  try {
    await store.deleteSubscription(ownerId, endpoint);
    return res.json({ ok: true });
  } catch {
    return res.status(503).json({ error: 'Afmelden lukte niet. Probeer zo nog eens.' });
  }
});

router.post('/test', requireAppAuth, async (req: Request, res: Response) => {
  const store = getStore();
  const sender = createWebPushSender();
  if (!store || !sender) return res.status(503).json({ error: 'Meldingen zijn nog niet ingesteld op de server.' });
  const ownerId = await resolveOwnerId(req, res);
  if (!ownerId) return;
  try {
    const delivered = await sendToOwner(store, sender, ownerId, {
      title: 'Testje 👋',
      body: 'Als je dit ziet, werkt het. Ook als de app dicht is.',
      url: '/?open=instellingen',
      tag: 'test',
    });
    if (!delivered) return res.status(404).json({ error: 'Geen aangemeld toestel gevonden. Zet meldingen eerst aan op dit toestel.' });
    return res.json({ ok: true, delivered });
  } catch {
    return res.status(503).json({ error: 'De testmelding kon niet verstuurd worden.' });
  }
});

router.post('/tick', async (req: Request, res: Response) => {
  if (!secretsMatch(req.headers['x-push-tick-secret'], process.env.PUSH_TICK_SECRET)) {
    return res.status(401).json({ error: 'Not allowed.' });
  }
  const store = getStore();
  const sender = createWebPushSender();
  const persistence = (() => { try { return createSupabasePersistence(); } catch { return null; } })();
  if (!store || !sender || !persistence) return res.status(503).json({ error: 'Push is not configured.' });
  try {
    const result = await runPushTick({
      store,
      sender,
      loadState: async (ownerId) => (await persistence.loadLatestEncryptedSnapshotForOwner(ownerId))?.payload as Record<string, any> | null,
    });
    console.info('[Alchemy push] tick', result);
    return res.json(result);
  } catch (error) {
    console.error('[Alchemy push] tick failed', error instanceof Error ? error.message : 'unknown');
    return res.status(503).json({ error: 'Tick failed.' });
  }
});

export default router;
