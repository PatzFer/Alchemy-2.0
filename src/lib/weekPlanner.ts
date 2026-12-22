import type { CalendarEvent, Project, Realm, Task } from '../types';
import { isWorkDay, weekdayOf, type WorkSchedule } from './dayGuard';
import { isValidCalendarDate } from './calendarDate';

/**
 * De weekplanner: zet je open taken op een goede dag en een goed uur.
 * Gewone rekenregels, geen AI: gratis, snel en altijd hetzelfde.
 * Houdt rekening met je werkdagen, je agenda, je rustdag en hoeveel er in een dag past.
 */
export interface PlanSettings {
  /** Weekdagen (0 = zondag) waarop niets nieuws gepland wordt. */
  restDays: number[];
  /** Hoeveel minuten taken op een werkdag (na het werk). */
  workdayMinutes: number;
  /** Hoeveel minuten taken op een vrije dag. */
  freeDayMinutes: number;
  /** Hoogstens zoveel Mariluna-blokjes per dag. */
  maxMarilunaPerDay: number;
  /** Hoogstens zoveel taken per dag. */
  maxPerDay: number;
}

export const DEFAULT_PLAN_SETTINGS: PlanSettings = { restDays: [0], workdayMinutes: 45, freeDayMinutes: 150, maxMarilunaPerDay: 2, maxPerDay: 4 };

export interface PlanItem {
  taskId: string;
  title: string;
  realm: Realm;
  date: string;
  time: string;
  minutes: number;
}

export interface PlanInput {
  tasks: Task[];
  projects?: Project[];
  events?: CalendarEvent[];
  schedule: WorkSchedule;
  /** Eerste dag van het plan (meestal vandaag). */
  startDate: string;
  /** Huidig uur, om vandaag niet in het verleden te plannen. */
  nowHour?: number;
  days?: number;
  settings?: Partial<PlanSettings>;
  /** Alleen deze taak verschuiven (de rest telt mee als drukte). */
  onlyTaskId?: string;
}

export interface PlanResult {
  items: PlanItem[];
  /** Taken die er deze week niet meer bij passen. */
  leftOver: Task[];
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const round15 = (m: number) => Math.ceil(m / 15) * 15;

export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n, 12);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

type Seg = [number, number];

function windowsFor(date: string, schedule: WorkSchedule): Seg[] {
  if (isWorkDay(schedule, date)) return [[Math.max(toMin(schedule.end) + 60, 17 * 60), 21 * 60]];
  return [[10 * 60, 12 * 60 + 30], [14 * 60, 17 * 60 + 30], [19 * 60 + 30, 21 * 60]];
}

function subtract(segs: Seg[], from: number, to: number): Seg[] {
  const out: Seg[] = [];
  for (const [a, b] of segs) {
    if (to <= a || from >= b) { out.push([a, b]); continue; }
    if (from > a) out.push([a, from]);
    if (to < b) out.push([to, b]);
  }
  return out.filter(([a, b]) => b - a >= 15);
}

interface Day { date: string; rest: boolean; segs: Seg[]; capacity: number; used: number; count: number; mariluna: number }

const minutesOf = (t: Task) => Math.max(15, Math.min(120, Number.isFinite(t.estimatedDuration) && t.estimatedDuration > 0 ? t.estimatedDuration : 30));
const prio: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };

export function planWeek(input: PlanInput): PlanResult {
  const settings = { ...DEFAULT_PLAN_SETTINGS, ...input.settings };
  const nDays = input.days ?? 7;
  const last = addDays(input.startDate, nDays - 1);
  const days: Day[] = [];
  for (let i = 0; i < nDays; i++) {
    const date = addDays(input.startDate, i);
    let segs = windowsFor(date, input.schedule);
    if (i === 0 && typeof input.nowHour === 'number') segs = subtract(segs, 0, round15((input.nowHour + 1) * 60));
    for (const e of input.events || []) {
      if (e.date === date && /^\d{2}:\d{2}$/.test(e.startTime || '') && /^\d{2}:\d{2}$/.test(e.endTime || '')) segs = subtract(segs, toMin(e.startTime) - 15, toMin(e.endTime) + 15);
    }
    const rest = settings.restDays.includes(weekdayOf(date));
    days.push({ date, rest, segs, capacity: isWorkDay(input.schedule, date) ? settings.workdayMinutes : settings.freeDayMinutes, used: 0, count: 0, mariluna: 0 });
  }

  const open = input.tasks.filter((t) => t.status !== 'completed' && (t.recurring || 'none') === 'none');
  const inWindow = (d: string) => isValidCalendarDate(d) && d >= input.startDate && d <= last;
  const isMovable = (t: Task) => (input.onlyTaskId ? t.id === input.onlyTaskId : !isValidCalendarDate(t.dueDate) || t.dueDate < input.startDate);

  // Drukte van wat al vastligt in de week telt mee.
  for (const t of open) {
    if (isMovable(t) || !inWindow(t.dueDate)) continue;
    const day = days.find((d) => d.date === t.dueDate)!;
    day.used += minutesOf(t); day.count += 1; if (t.realm === 'mariluna') day.mariluna += 1;
    if (t.plannedTime && /^\d{2}:\d{2}$/.test(t.plannedTime)) day.segs = subtract(day.segs, toMin(t.plannedTime), toMin(t.plannedTime) + minutesOf(t) + 10);
  }

  // Van een project alleen de eerstvolgende twee stappen, in volgorde.
  const projects = input.projects || [];
  const projectOf = (t: Task) => projects.find((p) => p.id === t.projectId || p.taskIds?.includes(t.id));
  const stepRank = new Map<string, number>();
  for (const p of projects) {
    open.filter((t) => t.projectId === p.id || p.taskIds?.includes(t.id))
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
      .forEach((t, i) => stepRank.set(t.id, i));
  }
  const candidates = open.filter((t) => isMovable(t) && (input.onlyTaskId || (stepRank.get(t.id) ?? 0) < 2));
  const deadlineOf = (t: Task) => projectOf(t)?.deadline || '9999-12-31';
  const urgent = (t: Task) => (isValidCalendarDate(t.dueDate) && t.dueDate < input.startDate) || t.priority === 'high';
  candidates.sort((a, b) =>
    Number(urgent(b)) - Number(urgent(a)) || prio[a.priority] - prio[b.priority] ||
    deadlineOf(a).localeCompare(deadlineOf(b)) || (stepRank.get(a.id) ?? 0) - (stepRank.get(b.id) ?? 0) ||
    String(a.createdAt).localeCompare(String(b.createdAt)));

  const items: PlanItem[] = [];
  const leftOver: Task[] = [];
  const placedSteps = new Map<string, string>(); // project -> date of previous step
  for (const t of candidates) {
    const mins = minutesOf(t);
    const proj = projectOf(t);
    const notBefore = proj && placedSteps.get(proj.id);
    const fits = (d: Day) => !d.rest && d.count < settings.maxPerDay && d.used + mins <= d.capacity &&
      (t.realm !== 'mariluna' || d.mariluna < settings.maxMarilunaPerDay) && (!notBefore || d.date > notBefore) &&
      d.segs.some(([a, b]) => b - round15(a) >= mins);
    const options = days.filter(fits);
    if (!options.length) { leftOver.push(t); continue; }
    // Dringend: zo vroeg mogelijk. Anders: de rustigste dag, zodat het gespreid blijft.
    const day = urgent(t) || input.onlyTaskId ? options[0] : [...options].sort((a, b) => a.used / a.capacity - b.used / b.capacity || a.date.localeCompare(b.date))[0];
    const seg = day.segs.find(([a, b]) => b - round15(a) >= mins)!;
    const start = round15(seg[0]);
    day.segs = subtract(day.segs, start, start + mins + 10);
    day.used += mins; day.count += 1; if (t.realm === 'mariluna') day.mariluna += 1;
    if (proj) placedSteps.set(proj.id, day.date);
    items.push({ taskId: t.id, title: t.title, realm: t.realm, date: day.date, time: toTime(start), minutes: mins });
  }
  items.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  return { items, leftOver };
}

/** Zet het plan in de taken: datum en uur. */
export function applyPlan(tasks: Task[], items: PlanItem[]): Task[] {
  const byId = new Map(items.map((i) => [i.taskId, i]));
  return tasks.map((t) => { const i = byId.get(t.id); return i ? { ...t, dueDate: i.date, plannedTime: i.time } : t; });
}

const NL_DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
export function dayLabel(date: string, today: string): string {
  if (date === today) return 'Vandaag';
  if (date === addDays(today, 1)) return 'Morgen';
  const [, m, d] = date.split('-').map(Number);
  return `${NL_DAYS[weekdayOf(date)][0].toUpperCase()}${NL_DAYS[weekdayOf(date)].slice(1)} ${d}/${m}`;
}
