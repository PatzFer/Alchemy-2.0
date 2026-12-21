import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { requestAnthropicResponse, DEFAULT_ANTHROPIC_MODEL } from './anthropicProvider';
import { providerLabel, providerConfigured, providerSupportsVision, requestVisionResponse, requestConfiguredAiResponse } from './aiProvider';

const KEY = 'sk-ant-test-0000000000000000000000';

function fakeClient(reply: unknown, capture: { params?: any } = {}) {
  return {
    beta: {
      messages: {
        create: async (params: any) => {
          capture.params = params;
          if (reply instanceof Error) throw reply;
          return reply;
        },
      },
    },
  } as any;
}

test('Claude: zonder sleutel wordt er niets verstuurd', async () => {
  const result = await requestAnthropicResponse([{ role: 'user', content: 'hoi' }], { apiKey: '' });
  assert.equal(result.available, false);
  assert.equal(result.reason, 'missing_configuration');
});

test('Claude: stuurt system apart, geen temperature, met fallback en lage effort', async () => {
  const capture: { params?: any } = {};
  const result = await requestAnthropicResponse(
    [
      { role: 'system', content: 'Je bent Jarvis.' },
      { role: 'user', content: 'Wat staat er vandaag?' },
    ],
    {
      apiKey: KEY,
      responseFormat: 'json',
      client: fakeClient({ model: DEFAULT_ANTHROPIC_MODEL, stop_reason: 'end_turn', content: [{ type: 'text', text: '{"ok":true}' }] }, capture),
    },
  );
  assert.equal(result.available, true);
  assert.equal(result.text, '{"ok":true}');
  assert.equal(capture.params.model, DEFAULT_ANTHROPIC_MODEL);
  assert.match(capture.params.system, /Je bent Jarvis\./);
  assert.match(capture.params.system, /JSON/);
  assert.equal(capture.params.temperature, undefined);
  assert.deepEqual(capture.params.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(capture.params.fallbacks, 'default');
  assert.equal(capture.params.output_config.effort, 'low');
  assert.equal(capture.params.messages.length, 1);
});

test('Claude: weigering en lege antwoorden worden netjes afgevangen', async () => {
  const refused = await requestAnthropicResponse([{ role: 'user', content: 'x' }], {
    apiKey: KEY,
    client: fakeClient({ stop_reason: 'refusal', content: [] }),
  });
  assert.equal(refused.available, false);
  assert.equal(refused.reason, 'invalid_response');
});

test('Claude: fouten worden vertaald naar vaste redenen', async () => {
  const headers = new Headers();
  const cases: Array<[unknown, string]> = [
    [new Anthropic.RateLimitError(429, undefined, 'rate', headers), 'rate_limited'],
    [new Anthropic.AuthenticationError(401, undefined, 'auth', headers), 'invalid_api_key'],
    [new Anthropic.InternalServerError(529, undefined, 'overloaded', headers), 'provider_unavailable'],
    [new Anthropic.BadRequestError(400, undefined, 'Your credit balance is too low', headers), 'quota_exceeded'],
  ];
  for (const [error, reason] of cases) {
    const result = await requestAnthropicResponse([{ role: 'user', content: 'x' }], { apiKey: KEY, client: fakeClient(error) });
    assert.equal(result.reason, reason);
  }
});

test('Claude: foto gaat mee als afbeelding vóór de vraag', async () => {
  const capture: { params?: any } = {};
  const result = await requestAnthropicResponse([{ role: 'user', content: 'Past dit?' }], {
    apiKey: KEY,
    image: { base64: 'aGVsbG8=', mimeType: 'image/png' },
    client: fakeClient({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ja' }] }, capture),
  });
  assert.equal(result.text, 'ja');
  const content = capture.params.messages[0].content;
  assert.equal(content[0].type, 'image');
  assert.equal(content[0].source.media_type, 'image/png');
  assert.equal(content[1].text, 'Past dit?');
});

test('Schakelaar: labels, sleutelcheck en foto-ondersteuning', async () => {
  assert.equal(providerLabel('anthropic-server'), 'Claude');
  assert.equal(providerLabel('openai-server'), 'ChatGPT');
  assert.equal(providerLabel('gemini-server'), 'Gemini');
  assert.equal(providerConfigured('anthropic-server', { ANTHROPIC_API_KEY: 'x' } as any), true);
  assert.equal(providerConfigured('anthropic-server', {} as any), false);
  assert.equal(providerSupportsVision('anthropic-server'), true);
  assert.equal(providerSupportsVision('openai-server'), false);

  const noKey = await requestConfiguredAiResponse([{ role: 'user', content: 'hoi' }], { provider: 'anthropic-server', anthropicApiKey: '' });
  assert.equal(noKey.provider, 'anthropic-server');
  assert.equal(noKey.reason, 'missing_configuration');

  const badImage = await requestVisionResponse('anthropic-server', { anthropicApiKey: KEY, imageBase64: 'data:image/tiff;base64,AAAA', promptText: 'x' });
  assert.equal(badImage.reason, 'invalid_response');
  const openaiVision = await requestVisionResponse('openai-server', { imageBase64: 'AAAA', promptText: 'x' });
  assert.equal(openaiVision.available, false);
});
