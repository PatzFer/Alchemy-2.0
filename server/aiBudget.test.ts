import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryBudgetStore, takeStrategyCall, strategyMonthlyLimit, SupabaseBudgetStore } from './aiBudget';

test('stops at the monthly limit and starts again next month', async () => {
  const store = new MemoryBudgetStore();
  assert.equal((await takeStrategyCall(store, 2, '2026-12')).allowed, true);
  assert.equal((await takeStrategyCall(store, 2, '2026-12')).allowed, true);
  const third = await takeStrategyCall(store, 2, '2026-12');
  assert.deepEqual([third.allowed, third.used], [false, 2]);
  assert.equal((await takeStrategyCall(store, 2, '2027-01')).allowed, true);
});

test('when the store fails, it says no (never spends blindly)', async () => {
  const broken = { get: async () => { throw new Error('down'); }, set: async () => {} };
  assert.equal((await takeStrategyCall(broken, 5)).allowed, false);
});

test('limit from env, default 100', () => {
  assert.equal(strategyMonthlyLimit({} as any), 100);
  assert.equal(strategyMonthlyLimit({ AI_STRATEGY_MONTHLY_LIMIT: '30' } as any), 30);
});

test('supabase store reads and upserts', async () => {
  const calls: any[] = [];
  const fetcher: any = async (url: string, init: any) => { calls.push({ url, init }); return { ok: true, text: async () => (init.method === 'GET' ? '[{"strategy_calls":4}]' : '') }; };
  const s = new SupabaseBudgetStore({ url: 'https://x.supabase.co', serviceRoleKey: 'k' } as any, fetcher);
  assert.equal(await s.get('2026-12'), 4);
  await s.set('2026-12', 5);
  assert.match(calls[1].url, /on_conflict=month/);
  assert.equal(JSON.parse(calls[1].init.body).strategy_calls, 5);
});
