/**
 * De bewaker: één eerlijke kijk op je dag, in twee richtingen.
 * - Remmen als je meer plant dan er in je dag past (zeker op werkdagen).
 * - Aanporren als je op een vrije dag nog niks deed, zonder schuldgevoel.
 * Puur en testbaar. Noemt nooit taaknamen uit een andere wereld (alleen wat de aanroeper meegeeft).
 */
import type { CalendarEvent, DailyCheckIn, Task } from '../types';
import { calculateBusyMinutes } from './scheduleCapacity';

export interface WorkSchedule {
  /** Engelse dagnamen, klein: ['tuesday','wednesday','friday']. */
  days: string[];
  start: string;
  end: string;
}

export const DEFAULT_WORK_SCHEDULE: WorkSchedule = { days: ['tuesday', 'wednesday', 'friday'], start: '08:00', end: '16:30' };

const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DAY_ALIASES: Record<string, string> = {
  sun: 'sunday', zo: 'sunday', zondag: 'sunday',
  mon: 'monday', ma: 'monday', maandag: 'monday',
  tue: 'tuesday', di: 'tuesday', dinsdag: 'tuesday',
  wed: 'wednesday', wo: 'wednesday', woensdag: 'wednesday',
  thu: 'thursday', do: 'thursday', donderdag: 'thursday',
  fri: 'friday', vr: 'friday', vrijdag: 'friday',
  sat: 'saturday', za: 'saturday', zaterdag: 'saturday',
};
const NL_DAY: Record<string, string> = {
  sunday: 'zondag', monday: 'maandag', tuesday: 'dinsdag', wednesday: 'woensdag', thursday: 'donderdag', friday: 'vrijdag', saturday: 'zaterdag',
};

export function normalizeDay(day: string): string | null {
  const d = String(day || '').trim().toLowerCase();
  if (DAY_NAMES.includes(d)) return d;
  return DAY_ALIASES[d] || DAY_ALIASES[d.slice(0, 3)] || null;
}

const isTime = (v: unknown): v is string => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const toMin = (v: string) => { const [h, m] = v.split(':').map(Number); return h * 60 + m; };

/** Werkdagen uit Fundament, anders uit het levensprofiel, anders de standaard (di, wo, vr 08:00–16:30). */
export function resolveWorkSchedule(
  lifeWork?: { workdays?: string[]; workHoursStart?: string; workHoursEnd?: string } | null,
  profile?: { workingDays?: string[]; workingHoursStart?: string; workingHoursEnd?: string } | null,
): WorkSchedule {
  const pick = (days?: string[]) => (Array.isArray(days) ? days.map(normalizeDay).filter((d): d is string => !!d) : []);
  const lwDays = pick(lifeWork?.workdays);
  const pDays = pick(profile?.workingDays);
  const days = lwDays.length ? lwDays : pDays.length ? pDays : DEFAULT_WORK_SCHEDULE.days;
  const start = isTime(lifeWork?.workHoursStart) ? lifeWork!.workHoursStart! : isTime(profile?.workingHoursStart) && pDays.length ? profile!.workingHoursStart! : DEFAULT_WORK_SCHEDULE.start;
  const end = isTime(lifeWork?.workHoursEnd) ? lifeWork!.workHoursEnd! : isTime(profile?.workingHoursEnd) && pDays.length ? profile!.workingHoursEnd! : DEFAULT_WORK_SCHEDULE.end;
  return { days: [...new Set(days)], start, end };
}

export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12).getDay();
}

export function isWorkDay(schedule: WorkSchedule, date: string): boolean {
  return schedule.days.includes(DAY_NAMES[weekdayOf(date)]);
}

/** "di, wo en vr van 08:00 tot 16:30" */
export function describeSchedule(schedule: WorkSchedule): string {
  const names = DAY_NAMES.filter((d) => schedule.days.includes(d)).map((d) => NL_DAY[d]);
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} en ${names[names.length - 1]}` : names[0] || 'geen vaste dagen';
  return `${list}, van ${schedule.start} tot ${schedule.end}`;
}

export type GuardMode = 'brake' | 'push' | 'none';

export interface GuardInput {
  date: string;
  /** Minuten sinds middernacht. */
  nowMinutes: number;
  schedule: WorkSchedule;
  /** Taken die je vandaag wil doen (al gefilterd op de wereld die je bekijkt). */
  tasks: Task[];
  events: CalendarEvent[];
  checkIn?: DailyCheckIn;
  /** Alle taken, om te zien of je vandaag of de laatste dagen iets afvinkte. */
  allTasks?: Task[];
  maxHighPerDay?: number;
}

export interface GuardVerdict {
  mode: GuardMode;
  workDay: boolean;
  title: string;
  body: string;
  /** Minuten die je vandaag (nog) vrij hebt, na werk, afspraken en eten/rust. */
  freeMinutes: number;
  plannedMinutes: number;
  /** Bij remmen: taken die het makkelijkst naar morgen kunnen. */
  postponeIds: string[];
  /** Bij aanporren: het kleinste ding om mee te beginnen. */
  starterId?: string;
}

const DAY_END = 22 * 60;
const ESSENTIALS = 90; // eten, opruimen, even niks
const COMMUTE = 30;
const MAX_FREE_DAY_WORK = 6 * 60;

const localDay = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(y, m - 1, d + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

const minutesLabel = (min: number) => {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h && m >= 10) return `${h}u${String(m).padStart(2, '0')}`;
  if (h) return `${h}u`;
  return `${Math.max(0, m)} min`;
};

const PRIORITY_RANK: Record<Task['priority'], number> = { high: 0, medium: 1, low: 2 };

export function evaluateDayGuard(input: GuardInput): GuardVerdict {
  const { date, schedule } = input;
  const now = Math.max(0, Math.min(DAY_END, input.nowMinutes));
  const workDay = isWorkDay(schedule, date);
  const workEnd = toMin(schedule.end);

  // Waar je nog vrij over beschikt: vanaf nu (of na je werk) tot 22u.
  const freeFrom = workDay ? Math.max(now, workEnd + COMMUTE) : Math.max(now, 9 * 60);
  const window = Math.max(0, DAY_END - freeFrom);
  const laterEvents = input.events
    .filter((e) => e.date === date && isTime(e.startTime) && isTime(e.endTime))
    .map((e) => ({ ...e, startTime: toMin(e.startTime) < freeFrom ? minToTime(freeFrom) : e.startTime }))
    .filter((e) => toMin(e.endTime) > freeFrom && toMin(e.startTime) < DAY_END);
  const essentials = Math.min(ESSENTIALS, window * 0.4);
  let free = Math.max(0, window - calculateBusyMinutes(laterEvents) - essentials);
  // Ook op een vrije dag: hooguit zo'n 6 uur echt "doen", de rest is leven.
  free = Math.min(free, MAX_FREE_DAY_WORK);

  const energy = input.checkIn?.energy;
  const lowEnergy = energy === 'very_low' || energy === 'low';
  if (lowEnergy) free = Math.round(free * 0.6);

  const open = input.tasks.filter((t) => t && t.status !== 'completed' && t.dueDate && t.dueDate <= date);
  const planned = open.reduce((sum, t) => sum + (t.estimatedDuration || 30), 0);
  const highCount = open.filter((t) => t.priority === 'high').length;
  const maxHigh = input.maxHighPerDay ?? 3;

  const all = input.allTasks || input.tasks;
  const doneOn = (d: string) => all.filter((t) => t && t.status === 'completed' && localDay(t.completedAt) === d).length;
  const doneToday = doneOn(date);
  const quietDays = [1, 2].every((n) => doneOn(addDays(date, -n)) === 0);

  const base = { workDay, freeMinutes: Math.round(free), plannedMinutes: planned, postponeIds: [] as string[] };

  // 1. Remmen: meer gepland dan er past, of te veel "hoog".
  const tooMuch = planned > free + 15 || highCount > maxHigh;
  if (open.length >= 2 && tooMuch) {
    const movable = [...open]
      .sort((a, b) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || (b.estimatedDuration || 30) - (a.estimatedDuration || 30));
    const postponeIds: string[] = [];
    let left = planned;
    let highLeft = highCount;
    for (const t of movable) {
      if (left <= free && highLeft <= maxHigh) break;
      if (t.priority === 'high' && highLeft <= maxHigh) continue;
      postponeIds.push(t.id);
      left -= t.estimatedDuration || 30;
      if (t.priority === 'high') highLeft--;
      if (open.length - postponeIds.length <= 1) break;
    }
    const n = postponeIds.length;
    const freeText = free < 20 ? 'eigenlijk geen tijd meer' : `nog zo'n ${minutesLabel(free)} vrij`;
    const title = workDay ? 'Werkdag. Rustig aan met je avond' : 'Dat past niet in één dag';
    const why = workDay
      ? `Je werkt tot ${schedule.end}. Daarna heb je ${freeText}, en je plande ${minutesLabel(planned)}.`
      : `Je hebt ${freeText} en je plande ${minutesLabel(planned)}.`;
    const energyNote = lowEnergy ? ' En je energie is laag, dus nog minder dan anders.' : '';
    const ask = n ? ` Schuif ${n === 1 ? 'er eentje' : `er ${n}`} naar morgen, dan klopt het weer. Je bent geen machine.` : ' Kies wat écht vandaag moet. De rest mag wachten.';
    return { ...base, mode: 'brake', title, body: why + energyNote + ask, postponeIds };
  }

  // 2. Aanporren: vrije dag, al later op de dag, nog niks gedaan.
  const pushFrom = quietDays ? 11 * 60 : 13 * 60;
  if (!workDay && energy !== 'very_low' && doneToday === 0 && now >= pushFrom && now < 20 * 60) {
    const starter = [...open].sort((a, b) => (a.estimatedDuration || 30) - (b.estimatedDuration || 30))[0];
    const title = quietDays ? 'Oké, tijd om even op te staan' : 'Vrije dag, en nog niks afgevinkt';
    const nudge = starter
      ? `Eén klein ding: "${starter.title}" (${minutesLabel(starter.estimatedDuration || 30)}). Daarna mag je weer lekker lui doen, beloofd.`
      : 'Niks gepland? Kies één ding van 15 minuten: opruimen, een wandeling, iets voor Mariluna. Daarna is de dag al gewonnen.';
    const extra = quietDays ? ' Je had al twee rustige dagen. Dat mocht, maar vandaag een klein beetje beweging.' : '';
    return { ...base, mode: 'push', title, body: nudge + extra, starterId: starter?.id };
  }

  return { ...base, mode: 'none', title: '', body: '' };
}

function minToTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** Korte zin voor Jarvis' context, zodat hij weet of je vandaag werkt. */
export function workContextLine(schedule: WorkSchedule, date: string): string {
  return `${isWorkDay(schedule, date) ? 'Vandaag is een werkdag' : 'Vandaag is een vrije dag'} (vaste werkdagen: ${describeSchedule(schedule)})`;
}
