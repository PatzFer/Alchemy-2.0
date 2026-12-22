import type { CalendarEvent, Project, Task } from '../types';
import type { WorkSchedule } from './dayGuard';
import { planWeek, applyPlan } from './weekPlanner';
import { isValidCalendarDate } from './calendarDate';

/**
 * Elke ochtend: open taken met een datum in het verleden krijgen vanzelf een nieuwe, goede plek
 * (zelfde regels als het weekplan: rond werk en agenda, niet te veel op één dag).
 * Taken zonder datum en herhaaltaken blijven onaangeroerd.
 */
export function shiftMissedTasks(input: { tasks: Task[]; projects: Project[]; events: CalendarEvent[]; schedule: WorkSchedule; today: string; nowHour?: number }): { tasks: Task[]; moved: number } {
  const missed = (t: Task) => t.status !== 'completed' && (t.recurring || 'none') === 'none' && isValidCalendarDate(t.dueDate) && t.dueDate < input.today;
  if (!input.tasks.some(missed)) return { tasks: input.tasks, moved: 0 };
  // Taken zonder datum tellen niet mee als kandidaat, anders pakken ze de plekjes af.
  const considered = input.tasks.filter((t) => missed(t) || isValidCalendarDate(t.dueDate) || t.status === 'completed');
  const plan = planWeek({ tasks: considered, projects: input.projects, events: input.events, schedule: input.schedule, startDate: input.today, nowHour: input.nowHour, days: 14 });
  const items = plan.items.filter((i) => { const t = input.tasks.find((x) => x.id === i.taskId); return !!t && missed(t); });
  let tasks = applyPlan(input.tasks, items);
  // Wat er niet meer in past, gaat naar morgen i.p.v. in het verleden te blijven hangen.
  const placed = new Set(items.map((i) => i.taskId));
  const [y, m, d] = input.today.split('-').map(Number);
  const tm = new Date(y, m - 1, d + 1);
  const tomorrow = `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}`;
  tasks = tasks.map((t) => (missed(t) && !placed.has(t.id) ? { ...t, dueDate: tomorrow, plannedTime: undefined } : t));
  return { tasks, moved: input.tasks.filter(missed).length };
}
