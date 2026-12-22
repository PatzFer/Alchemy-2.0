import type { CalendarEvent, Task, EnergyLevel } from '../types';

export interface DayEntry {
  id: string;
  kind: 'taak' | 'afspraak';
  time: string;
  title: string;
  realm: string;
  minutes?: number;
  task?: Task;
}

/** Je dag op volgorde van uur: taken van vandaag en afspraken samen. Zonder uur achteraan. */
export function dayEntries(tasks: Task[], events: CalendarEvent[], date: string, world: 'all' | 'personal' | 'mariluna' = 'all'): DayEntry[] {
  const vis = (r: string) => world === 'all' || r === world;
  const t = tasks.filter((x) => x.status !== 'completed' && x.dueDate === date && vis(x.realm))
    .map((x) => ({ id: x.id, kind: 'taak' as const, time: x.plannedTime || '', title: x.title, realm: x.realm, minutes: x.estimatedDuration, task: x }));
  const e = events.filter((x) => x.date === date && vis(x.realm))
    .map((x) => ({ id: x.id, kind: 'afspraak' as const, time: x.startTime || '', title: x.title, realm: x.realm }));
  return [...t, ...e].sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99') || a.title.localeCompare(b.title, 'nl'));
}

export const ENERGY_TAPS: { level: EnergyLevel; emoji: string; label: string }[] = [
  { level: 'very_low', emoji: '😩', label: 'Op' },
  { level: 'low', emoji: '😕', label: 'Moe' },
  { level: 'normal', emoji: '😐', label: 'Gewoon' },
  { level: 'good', emoji: '🙂', label: 'Goed' },
  { level: 'high', emoji: '✨', label: 'Top' },
];

export const isLowEnergy = (e?: EnergyLevel) => e === 'very_low' || e === 'low';

/** Eén korte, nuchtere zin voor bovenaan Vandaag. Gratis: geen AI nodig. */
export function dayLine(input: { taskCount: number; eventCount: number; energy?: EnergyLevel; restDay?: boolean; done: number }): string {
  const { taskCount, eventCount, energy, restDay, done } = input;
  if (taskCount === 0 && done > 0) return 'Alles van vandaag is af. Mooi zo, de rest van de dag is van jou.';
  if (restDay && taskCount === 0) return 'Rustdag. Water, iets lekkers, en verder mag je gewoon zijn.';
  if (taskCount === 0 && eventCount === 0) return 'Niks gepland vandaag. Lekker. Drink je water en geniet.';
  if (isLowEnergy(energy)) return taskCount <= 1 ? 'Moeie dag? Eén ding is genoeg. Rustig aan.' : `Moeie dag. Doe alleen het belangrijkste, de rest mag ik opschuiven.`;
  const parts: string[] = [];
  if (taskCount) parts.push(taskCount === 1 ? 'één ding' : `${taskCount} dingen`);
  if (eventCount) parts.push(eventCount === 1 ? 'één afspraak' : `${eventCount} afspraken`);
  return `Vandaag ${parts.join(' en ')}. Stap voor stap, het komt goed.`;
}
