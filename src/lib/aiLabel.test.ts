import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aiSpeakerLabel } from './aiLabel';

test('labels say plainly which AI answered', () => {
  assert.equal(aiSpeakerLabel('gemini', 'gemini-3.8-flash'), 'Gemini');
  assert.equal(aiSpeakerLabel('gemini', 'gemini-3.5-flash-lite'), 'Gemini');
  assert.equal(aiSpeakerLabel('claude', 'claude-opus-5-5'), 'Claude');
  assert.equal(aiSpeakerLabel('claude', 'claude-haiku-5-5', true), 'Claude Haiku (reserve)');
  assert.equal(aiSpeakerLabel('openai', 'gpt'), 'ChatGPT');
  assert.equal(aiSpeakerLabel('local'), 'Lokale regels (geen AI)');
  assert.equal(aiSpeakerLabel(undefined), undefined);
});
