import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanupQueue, guessCategory, markWorn, piecesForAi, removeFromWardrobe, setDecision, setPieceNote, wardrobePieces } from './wardrobe';
import type { PersonalStyleState } from '../types';

const base = { colorPalette: [], preferredSilhouettes: [], dislikedStyles: [], measurementsNotes: '', occasions: [] } as PersonalStyleState;

test('soort raden uit de naam', () => {
  assert.equal(guessCategory('Zwarte maxi-rok met hoge split'), 'rok');
  assert.equal(guessCategory('Korte beige blazer met korte mouw'), 'jas');
  assert.equal(guessCategory('Witte ribgebreide tanktop'), 'top');
  assert.equal(guessCategory('Korte zijden sjaal'), 'accessoire');
});

test('kast = eigen stukken + checks die je hebt; draagdagen en notities', () => {
  let s: PersonalStyleState = {
    ...base,
    wardrobe: [{ id: 'w1', name: 'Sjaal', category: 'accessoire', addedAt: '2026-12-25' }],
    evaluations: [
      { id: 'e1', date: '2026-12-25', itemTitle: 'Zwarte maxi-rok', category: 'rok', wardrobeStatus: 'owned' },
      { id: 'e2', date: '2026-12-25', itemTitle: 'Peplum-top', category: 'top', wardrobeStatus: 'none' },
    ] as PersonalStyleState['evaluations'],
  };
  assert.deepEqual(wardrobePieces(s).map((p) => p.id), ['w1', 'e1']);
  s = markWorn(s, ['e1'], '2026-12-25');
  s = setPieceNote(s, 'w1', 'kort, leuk in je haar');
  s = setPieceNote(s, 'e1', 'met hakken');
  const ai = piecesForAi(wardrobePieces(s));
  assert.equal(ai[0].note, 'kort, leuk in je haar');
  assert.equal(ai[1].lastWorn, '2026-12-25');
  assert.equal(ai[1].note, 'met hakken');
});

test('kastopruiming: volgorde, twijfel komt na 3 maanden terug, weg is weg', () => {
  let s: PersonalStyleState = {
    ...base,
    wardrobe: [
      { id: 'a', name: 'Trui', category: 'top', addedAt: '2026-01-01' },
      { id: 'b', name: 'Rok', category: 'rok', addedAt: '2026-01-01' },
      { id: 'c', name: 'Jas', category: 'jas', addedAt: '2026-01-01' },
    ],
  };
  s = markWorn(s, ['a'], '2026-12-20');
  s = markWorn(s, ['b'], '2026-06-01');
  assert.deepEqual(cleanupQueue(wardrobePieces(s), '2026-12-26').map((p) => p.id), ['c', 'b', 'a']);
  s = setDecision(s, 'c', 'out', '2026-12-26');
  s = setDecision(s, 'b', 'doubt', '2026-12-26');
  s = setDecision(s, 'a', 'keep', '2026-12-26');
  assert.deepEqual(cleanupQueue(wardrobePieces(s), '2026-12-27').map((p) => p.id), []);
  assert.deepEqual(cleanupQueue(wardrobePieces(s), '2027-03-30').map((p) => p.id), ['b']);
  assert.deepEqual(piecesForAi(wardrobePieces(s)).map((p) => [p.id, p.doubt]), [['a', undefined], ['b', true]]);
  s = removeFromWardrobe(s, 'c');
  assert.deepEqual(wardrobePieces(s).map((p) => p.id), ['a', 'b']);
});
