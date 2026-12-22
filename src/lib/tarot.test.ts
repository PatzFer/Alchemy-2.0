import test from 'node:test';
import assert from 'node:assert/strict';
import { TAROT, drawTarot, tarotOf } from './tarot';

test('22 major arcana, numbered 0 to 21', () => {
  assert.equal(TAROT.length, 22);
  assert.deepEqual(TAROT.map((c) => c.n), Array.from({ length: 22 }, (_, i) => i));
  assert.equal(tarotOf(19)?.name, 'De Zon');
  assert.equal(tarotOf(undefined), undefined);
});

test('draw avoids yesterday and stays in range', () => {
  assert.equal(drawTarot(() => 0.99), 21);
  assert.equal(drawTarot(() => 0, 0), 1);
  let i = 0; const seq = [0.5, 0.1];
  assert.notEqual(drawTarot(() => seq[i++ % 2], 11), 11);
});
