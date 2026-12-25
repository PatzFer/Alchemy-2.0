import test from 'node:test';
import assert from 'node:assert/strict';
import { addVideo, cleanVideoUrl, equipmentCategory, isYouTube } from './workoutVideos';

test('links: alleen echte webadressen, zonder https erbij gezet', () => {
  assert.equal(cleanVideoUrl('youtu.be/abc'), 'https://youtu.be/abc');
  assert.equal(cleanVideoUrl('javascript:alert(1)'), null);
  assert.equal(cleanVideoUrl('hallo'), null);
  assert.ok(isYouTube('https://www.youtube.com/watch?v=x'));
  assert.ok(!isYouTube('https://vimeo.com/1'));
});

test('video toevoegen: niet dubbel, minuten begrensd', () => {
  const one = addVideo([], { title: ' Pilates ', url: 'https://youtu.be/a', minutes: 500, kindId: 'pilates' });
  assert.equal(one[0].minutes, 180);
  assert.equal(one[0].title, 'Pilates');
  assert.equal(addVideo(one, { title: 'x', url: 'https://youtu.be/a', minutes: 10, kindId: 'pilates' }).length, 1);
});

test('eigen materiaal wordt herkend', () => {
  assert.equal(equipmentCategory('Halters 5 kg'), 'Dumbbells (1-3 kg)');
  assert.equal(equipmentCategory('Lange elastiek'), 'Resistance bands');
  assert.equal(equipmentCategory('Springtouw'), null);
});
