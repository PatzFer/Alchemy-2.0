import test from 'node:test';
import assert from 'node:assert/strict';
import type { Idea } from '../types';
import { getIsoWeekKey, getWeekFocusIdeas, getWeekFocusCandidates, canAddWeekFocus } from './weekFocus';

const idea = (id: string, extra: Partial<Idea> = {}): Idea => ({
  id, title: id, content: '', realm: 'mariluna', category: 'x', status: 'raw',
  createdAt: '2026-12-01', lastRevisitedAt: '2026-12-01', ...extra,
});

test('ISO week keys follow the ISO-8601 rules', () => {
  assert.equal(getIsoWeekKey(new Date(2026, 11, 20)), '2026-W51'); // Sunday
  assert.equal(getIsoWeekKey(new Date(2026, 11, 21)), '2026-W52'); // Monday
  assert.equal(getIsoWeekKey(new Date(2021, 0, 3)), '2020-W53');
  assert.equal(getIsoWeekKey(new Date(2024, 11, 30)), '2025-W01');
});

test('week focus only holds open Mariluna ideas of this week, max three', () => {
  const w = '2026-W51';
  const ideas = [
    idea('a', { weekFocus: w }),
    idea('b', { weekFocus: w }),
    idea('c', { weekFocus: '2026-W50' }),
    idea('d', { weekFocus: w, status: 'archived' }),
    idea('e', { weekFocus: w, realm: 'personal' }),
    idea('f'),
  ];
  assert.deepEqual(getWeekFocusIdeas(ideas, w).map((i) => i.id), ['a', 'b']);
  assert.deepEqual(getWeekFocusCandidates(ideas, w).map((i) => i.id), ['c', 'f']);
  assert.equal(canAddWeekFocus(ideas, w), true);
  assert.equal(canAddWeekFocus([...ideas, idea('g', { weekFocus: w })], w), false);
});
