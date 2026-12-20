import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer, type Server } from 'node:http';
import securityRouter from './securityRoutes';
import { securityVault } from './security';

const SUPABASE_KEYS = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'NODE_ENV'] as const;

async function withSecurityServer(env: Record<string, string>, run: (baseUrl: string, cookie: string, sessionId: string) => Promise<void>) {
  const original = Object.fromEntries(SUPABASE_KEYS.map((key) => [key, process.env[key]]));
  for (const key of SUPABASE_KEYS) delete process.env[key];
  Object.assign(process.env, env);

  const session = securityVault.createSession({
    ip: '127.0.0.1',
    headers: { 'user-agent': 'node' },
    socket: { remoteAddress: '127.0.0.1' },
  } as any, 'password', true);
  // A fresh password login is Level 2 only (see unlockApp): no step-up, no sensitive unlock.
  session.stepUpExpiresAt = 0;
  session.sensitiveUnlockedUntil = 0;

  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/security', securityRouter);
  const server: Server = createServer(app);
  try {
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Test server did not bind to a TCP port.');
    await run(`http://127.0.0.1:${address.port}`, `pm_alchemy_session=${session.id}`, session.id);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    securityVault.updatePermissions({
      activeAiProvider: 'local-rules', allowPersonalDataToAI: false, allowMarilunaDataToAI: false,
      allowCycleDataToAI: false, allowWellbeingDataToAI: false, allowFinancialDataToAI: false, calendarWrite: false,
    });
    for (const key of SUPABASE_KEYS) {
      if (original[key] === undefined) delete process.env[key];
      else process.env[key] = original[key];
    }
  }
}

function put(baseUrl: string, cookie: string, body: unknown) {
  return fetch(`${baseUrl}/api/security/permissions`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: cookie, 'User-Agent': 'node' },
    body: JSON.stringify(body),
  });
}

test('production without Supabase can select Gemini and reports the choice as non-durable', async () => {
  await withSecurityServer({ NODE_ENV: 'production' }, async (baseUrl, cookie) => {
    const response = await put(baseUrl, cookie, { activeAiProvider: 'gemini-server', allowMarilunaDataToAI: true });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.durable, false);
    assert.equal(body.permissions.activeAiProvider, 'gemini-server');
    assert.equal(body.permissions.allowMarilunaDataToAI, true);
    assert.equal(securityVault.getPermissions().activeAiProvider, 'gemini-server');
  });
});

test('enabling cycle, wellbeing, financial or calendar-write access requires server-side step-up', async () => {
  await withSecurityServer({}, async (baseUrl, cookie) => {
    for (const key of ['allowCycleDataToAI', 'allowWellbeingDataToAI', 'allowFinancialDataToAI', 'calendarWrite']) {
      const response = await put(baseUrl, cookie, { [key]: true });
      assert.equal(response.status, 403, key);
      assert.equal((await response.json()).stepUpRequired, true);
      assert.equal((securityVault.getPermissions() as any)[key], false, key);
    }
    const disable = await put(baseUrl, cookie, { allowCycleDataToAI: false });
    assert.equal(disable.status, 200);
  });
});

test('an active step-up allows enabling a sensitive AI category', async () => {
  await withSecurityServer({}, async (baseUrl, cookie, sessionId) => {
    securityVault.grantStepUp(sessionId, 10);
    const response = await put(baseUrl, cookie, { allowWellbeingDataToAI: true });
    assert.equal(response.status, 200);
    assert.equal(securityVault.getPermissions().allowWellbeingDataToAI, true);
  });
});

test('permission updates require an authenticated app session', async () => {
  await withSecurityServer({}, async (baseUrl) => {
    const response = await put(baseUrl, 'pm_alchemy_session=invalid', { activeAiProvider: 'gemini-server' });
    assert.equal(response.status, 401);
    assert.equal(securityVault.getPermissions().activeAiProvider, 'local-rules');
  });
});
