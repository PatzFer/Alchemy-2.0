import test from 'node:test';
import assert from 'node:assert/strict';
import { requestConfiguredAiResponse, resolveGeminiFallbackModel, resetGeminiThinkingState, DEFAULT_GEMINI_FALLBACK_MODEL } from './aiProvider';

delete process.env.GEMINI_FALLBACK_MODEL;
delete process.env.ANTHROPIC_API_KEY;
const KEY = 'AIza' + 'x'.repeat(35);

function client(script: Array<(params: any) => any>, log: any[]) {
  let i = 0;
  return {
    models: {
      generateContent: async (params: any) => {
        log.push({ model: params.model, thinking: params.config?.thinkingConfig?.thinkingLevel });
        const step = script[Math.min(i++, script.length - 1)];
        return step(params);
      },
    },
  };
}
const fail = (status: number) => () => { throw Object.assign(new Error(`${status}`), { status }); };
const ok = (text: string) => () => ({ text });

test('tweede model: standaard Flash-Lite, uit te zetten', () => {
  assert.equal(resolveGeminiFallbackModel('gemini-3.8-flash', undefined, {} as any), DEFAULT_GEMINI_FALLBACK_MODEL);
  assert.equal(resolveGeminiFallbackModel('gemini-3.8-flash', undefined, { GEMINI_FALLBACK_MODEL: 'off' } as any), null);
  assert.equal(resolveGeminiFallbackModel(DEFAULT_GEMINI_FALLBACK_MODEL, undefined, {} as any), null);
  assert.equal(resolveGeminiFallbackModel('gemini-3.8-flash', null), null);
});

test('503 op 3.8 Flash → tweede kans op Flash-Lite, met "minder nadenken"', async () => {
  resetGeminiThinkingState();
  const log: any[] = [];
  const r = await requestConfiguredAiResponse([{ role: 'user', content: 'hoi' }], {
    provider: 'gemini-server', geminiApiKey: KEY, geminiClient: client([fail(503), ok('Hallo!')], log), sleep: async () => {},
  });
  assert.equal(r.available, true);
  assert.equal(r.model, DEFAULT_GEMINI_FALLBACK_MODEL);
  assert.deepEqual(log.map((l) => l.model), ['gemini-3.8-flash', DEFAULT_GEMINI_FALLBACK_MODEL]);
  assert.equal(log[0].thinking, 'LOW');
});

test('ook na daglimiet (429 quota) of leeg antwoord probeert hij het lichtere model', async () => {
  resetGeminiThinkingState();
  for (const first of [() => { throw Object.assign(new Error('RESOURCE_EXHAUSTED quota PerDay'), { status: 429 }); }, ok('')]) {
    const log: any[] = [];
    const r = await requestConfiguredAiResponse([{ role: 'user', content: 'hoi' }], {
      provider: 'gemini-server', geminiApiKey: KEY, geminiClient: client([first, ok('Gelukt')], log), sleep: async () => {},
    });
    assert.equal(r.available, true, `na ${log.length} pogingen`);
    assert.equal(log.length, 2);
  }
});

test('weigert Google de denk-instelling (400), dan gaat hij verder zonder', async () => {
  resetGeminiThinkingState();
  const log: any[] = [];
  const r = await requestConfiguredAiResponse([{ role: 'user', content: 'hoi' }], {
    provider: 'gemini-server', geminiApiKey: KEY, geminiClient: client([fail(400), ok('Zonder nadenken')], log), sleep: async () => {},
  });
  assert.equal(r.available, true);
  assert.equal(log[0].thinking, 'LOW');
  assert.equal(log[1].thinking, undefined);
  resetGeminiThinkingState();
});

test('foute sleutel: niet opnieuw proberen', async () => {
  resetGeminiThinkingState();
  const log: any[] = [];
  const r = await requestConfiguredAiResponse([{ role: 'user', content: 'hoi' }], {
    provider: 'gemini-server', geminiApiKey: KEY, geminiClient: client([fail(401)], log), sleep: async () => {},
  });
  assert.equal(r.available, false);
  assert.equal(r.reason, 'invalid_api_key');
  assert.equal(log.length, 1);
});
