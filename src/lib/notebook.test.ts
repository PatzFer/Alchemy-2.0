import test from 'node:test';
import assert from 'node:assert/strict';
import { addPick, newPage, pageTitle, pickTitle, savePage } from './notebook';

test('kladblok: bewaren, leeg blad valt weg, titels', () => {
  const p = newPage('2027-01-01T10:00:00.000Z');
  assert.deepEqual(savePage([], p), []);
  const written = { ...p, text: 'Ochtendgedachten\nIk wil meer wandelen.', updatedAt: '2027-01-01T10:05:00.000Z' };
  const pages = savePage([], written);
  assert.equal(pages.length, 1);
  assert.equal(pageTitle(pages[0]), 'Ochtendgedachten');
  const picked = addPick(written, ' Workshop maanritueel voor beginners. En meer tekst ', 'mariluna', '2027-01-01T10:06:00.000Z');
  assert.equal(picked.picks?.[0].text, 'Workshop maanritueel voor beginners. En meer tekst');
  assert.equal(pickTitle(picked.picks![0].text), 'Workshop maanritueel voor beginners.');
  assert.equal(savePage(pages, { ...picked, text: '' }).length, 1);
});
