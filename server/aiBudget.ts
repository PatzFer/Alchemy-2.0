import type { SupabaseServerConfig, FetchLike } from './supabasePersistence';

/**
 * Budgetwacht voor de sterkere AI (Claude Sonnet, voor stappenplannen).
 * Telt het aantal keer per maand in Supabase, zodat het een herstart overleeft.
 * Boven de limiet gebruikt de app de gewone, goedkope AI.
 */
export const DEFAULT_STRATEGY_MODEL = 'claude-sonnet-5-5';
/** Ruwe schatting per stappenplan, in eurocent (voor de melding in de app). */
export const EST_CENTS_PER_CALL = 2;

export function strategyMonthlyLimit(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env.AI_STRATEGY_MONTHLY_LIMIT);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 100;
}

export const currentMonth = (now = new Date()) => now.toISOString().slice(0, 7);

export interface BudgetStore {
  get(month: string): Promise<number>;
  set(month: string, calls: number): Promise<void>;
}

export class MemoryBudgetStore implements BudgetStore {
  private counts = new Map<string, number>();
  async get(month: string) { return this.counts.get(month) || 0; }
  async set(month: string, calls: number) { this.counts.set(month, calls); }
}

export class SupabaseBudgetStore implements BudgetStore {
  constructor(private readonly config: SupabaseServerConfig, private readonly fetcher: FetchLike = fetch) {}

  async get(month: string): Promise<number> {
    if (!/^\d{4}-\d{2}$/.test(month)) return 0;
    const rows = await this.request<Array<{ strategy_calls: number }>>(`ai_usage_monthly?select=strategy_calls&month=eq.${month}`, { method: 'GET' });
    return Number(rows[0]?.strategy_calls) || 0;
  }

  async set(month: string, calls: number): Promise<void> {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    await this.request('ai_usage_monthly?on_conflict=month', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ month, strategy_calls: Math.max(0, Math.floor(calls)), updated_at: new Date().toISOString() }),
    }, false);
  }

  private async request<T>(path: string, init: RequestInit, parse = true): Promise<T> {
    const response = await this.fetcher(`${this.config.url}/rest/v1/${path}`, {
      ...init,
      headers: { apikey: this.config.serviceRoleKey, Authorization: `Bearer ${this.config.serviceRoleKey}`, ...(init.headers || {}) },
    });
    const body = await response.text();
    if (!response.ok) throw new Error(`Supabase budget request failed (${response.status}).`);
    if (!parse) return undefined as T;
    const rows: unknown = body ? JSON.parse(body) : [];
    return (Array.isArray(rows) ? rows : []) as T;
  }
}

/** Mag de sterkere AI nog? Telt meteen één gebruik als ja. Bij twijfel (Supabase plat): nee. */
export async function takeStrategyCall(store: BudgetStore, limit: number, month = currentMonth()): Promise<{ allowed: boolean; used: number; limit: number }> {
  try {
    const used = await store.get(month);
    if (used >= limit) return { allowed: false, used, limit };
    await store.set(month, used + 1);
    return { allowed: true, used: used + 1, limit };
  } catch {
    return { allowed: false, used: 0, limit };
  }
}
