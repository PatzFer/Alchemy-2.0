import test from 'node:test';
import assert from 'node:assert/strict';
import { addIdeaItems, toggleChosen, removeIdeaItem, sortedIdeaItems } from './projectIdeaList';

test('ideas are added once, without asterisks, and can be chosen or removed', () => {
  let list = addIdeaItems([], ['**Mini-vault**: lage maandbijdrage', 'Rituelen-toolkit', ''], new Date('2026-12-22T10:00:00Z'));
  assert.equal(list.length, 2);
  assert.equal(list[0].text, 'Mini-vault: lage maandbijdrage');
  assert.equal(list[0].status, 'open');
  list = addIdeaItems(list, ['mini-vault:  lage maandbijdrage']);
  assert.equal(list.length, 2);
  list = toggleChosen(list, list[1].id);
  assert.equal(sortedIdeaItems(list)[0].text, 'Rituelen-toolkit');
  list = removeIdeaItem(list, list[0].id);
  assert.deepEqual(list.map((i) => i.text), ['Rituelen-toolkit']);
});
