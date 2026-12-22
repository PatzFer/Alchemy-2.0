import test from 'node:test';
import assert from 'node:assert/strict';
import { COMPASS_QUESTIONS, answeredCount, openSessionIndex, isSessionUnlocked, setAnswer, sanitizeCompassCard, compassForJarvis } from './marilunaCompass';

test('rounds open one after the other', () => {
  let c = setAnswer(undefined, 'energie2025', 'De gesprekken na een kaartlegging');
  assert.equal(answeredCount(c), 1);
  assert.equal(openSessionIndex(c), 0);
  assert.equal(isSessionUnlocked(c, 1), false);
  c = setAnswer(c, 'nooitMeer', 'Elk weekend kaarten leggen');
  c = setAnswer(c, 'meestMariluna', 'Toen iemand huilde van opluchting');
  assert.equal(isSessionUnlocked(c, 1), true);
  assert.equal(isSessionUnlocked(c, 2), false);
  c = setAnswer(c, 'nooitMeer', '   ');
  assert.equal(answeredCount(c), 2);
  assert.equal(COMPASS_QUESTIONS.length, 8);
});

test('a card from the AI is cleaned and rejected when too thin', () => {
  const card = sanitizeCompassCard({ wel: ['**Diepe gesprekken**', 42, ''], nietMeer: ['Elk weekend beurzen'], voorWie: 'Vrouwen die vastzitten', waarom: 'Rust brengen', grenzen: ['Max 2 beurzen per maand'] });
  assert.ok(card);
  assert.deepEqual(card!.wel, ['Diepe gesprekken']);
  assert.equal(sanitizeCompassCard({ wel: [], voorWie: 'x' }), null);
  assert.deepEqual(compassForJarvis({ answers: {}, card: card! })?.grenzen, ['Max 2 beurzen per maand']);
  assert.equal(compassForJarvis({ answers: {} }), undefined);
});
