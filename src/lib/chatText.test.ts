import test from 'node:test';
import assert from 'node:assert/strict';
import { parseChatText } from './chatText';

test('vet en schuin uit AI-antwoorden', () => {
  assert.deepEqual(parseChatText('- **16:00 - 16:16:** Test'), [
    { text: '- ' }, { text: '16:00 - 16:16:', bold: true }, { text: ' Test' },
  ]);
  assert.deepEqual(parseChatText('ongeveer **190 kcal** en *rustig*'), [
    { text: 'ongeveer ' }, { text: '190 kcal', bold: true }, { text: ' en ' }, { text: 'rustig', italic: true },
  ]);
});

test('gewone sterretjes en HTML blijven gewone tekst', () => {
  assert.deepEqual(parseChatText('2 * 3 = 6'), [{ text: '2 * 3 = 6' }]);
  assert.deepEqual(parseChatText('<b>hoi</b>'), [{ text: '<b>hoi</b>' }]);
  assert.deepEqual(parseChatText('**open zonder einde'), [{ text: '**open zonder einde' }]);
  assert.deepEqual(parseChatText(''), []);
});

test('quote arrows at the start of a line are not shown', () => {
  assert.deepEqual(parseChatText('> *Citaat*\nGewoon'), [{ text: 'Citaat', italic: true }, { text: '\nGewoon' }]);
});
