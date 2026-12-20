import test from 'node:test';
import assert from 'node:assert/strict';
import { compactJarvisContext } from './jarvisContext';

test('a full agenda is trimmed to what is coming up, so Jarvis keeps working in Privé', () => {
  const calendarEvents = Array.from({ length: 900 }, (_, i) => ({
    id: 'e' + i, title: 'Afspraak ' + i, date: `2026-${String(1 + (i % 12)).padStart(2, '0')}-15`, startTime: '10:00', notes: 'x'.repeat(2000),
  }));
  const tasks = Array.from({ length: 300 }, (_, i) => ({ id: 't' + i, title: 'Taak', status: i % 2 ? 'completed' : 'todo' }));
  const out = compactJarvisContext({ currentDate: '2026-12-01', calendarEvents, tasks }) as any;
  assert.ok(out.calendarEvents.length <= 40);
  assert.ok(out.calendarEvents.every((e: any) => e.date >= '2026-12-01'));
  assert.ok(out.tasks.every((t: any) => t.status !== 'completed'));
  assert.ok(out.tasks.length <= 60);
  assert.ok(JSON.stringify(out).length < 30000);
  assert.ok(out.calendarEvents[0].notes.length <= 401);
});
