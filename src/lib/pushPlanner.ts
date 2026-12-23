import { dueLifeReminders, type LifeReminderState } from './lifeReminders';
/**
 * Decides which (if any) phone notification to send right now. Pure and testable:
 * the server calls it on every hourly tick with the owner's latest app state.
 *
 * Mindful by design:
 * - at most `maxPerDay` per day (default 2) and at most one per tick;
 * - nothing during quiet hours (default 21:00–08:30);
 * - no guilt: no counting of what is late, "van eerder" is opt-in;
 * - NEVER cycle information: this text can show up on a lock screen;
 * - only the kinds she switched on.
 */
import type { CalendarEvent, DailyCheckIn, DailyIntention, Idea, NotificationSettings, RoutineItem, Task } from '../types';
import { evaluateDayGuard, isWorkDay, type WorkSchedule } from './dayGuard';
import { getUpcomingMoonEvents } from './moonPhase';
import { getIsoWeekKey, getWeekFocusIdeas } from './weekFocus';
import { weekOf, type WeekReview } from './weekReview';
import type { DailyRitual } from './dailyRitual';

export type PushKind = 'morning' | 'calendar' | 'week_choice' | 'moon' | 'ideas' | 'from_earlier' | 'week_review' | 'ritual_evening' | 'day_guard' | 'routine' | 'life';

export const PUSH_KIND_OPTIONS: { id: PushKind; label: string; hint: string }[] = [
  { id: 'morning', label: 'Je dag in het kort', hint: "'s Ochtends, na je stille uren: het ene ding van vandaag." },
  { id: 'calendar', label: 'Afspraak straks', hint: 'Ongeveer een uur voor een afspraak in je agenda.' },
  { id: 'week_choice', label: 'Weekkeuze Mariluna', hint: 'Maandag, als je nog geen ideeën voor de week koos.' },
  { id: 'moon', label: 'Nieuwe en volle maan', hint: 'Eén seintje op de dag zelf, vóór je stille uren.' },
  { id: 'ideas', label: 'Er ligt nog een idee', hint: 'Hooguit één keer per week.' },
  { id: 'from_earlier', label: 'Iets van eerder', hint: 'Hooguit om de paar dagen, zonder lijstje of oordeel.' },
  { id: 'week_review', label: 'Terugblik op zondag', hint: 'Zondag eind van de middag, als je je week nog niet terugblikte.' },
  { id: 'day_guard', label: 'De bewaker', hint: 'Op een werkdag een seintje als je avond te vol staat; op een vrije dag een duwtje als je nog niks deed.' },
  { id: 'routine', label: 'Je routines', hint: "Een zacht seintje voor je vaste momenten. Op een werkdag: 20 minuutjes rond de middag, niet 's ochtends vroeg." },
  { id: 'life', label: 'Dingen waar je niet aan denkt', hint: 'Sociale bijdragen, belasting, seizoensmomenten, abonnementen die verlengen: een seintje als het tijd is, tussen half tien en één uur.' },
  { id: 'ritual_evening', label: 'Avondzin', hint: "'s Avonds, als je die dag je ritueel begon maar je avondzin nog niet schreef." },
];

export const DEFAULT_PUSH_KINDS: Record<PushKind, boolean> = {
  morning: true,
  calendar: true,
  week_choice: true,
  moon: true,
  ideas: true,
  from_earlier: false,
  week_review: true,
  ritual_evening: true,
  day_guard: true,
  routine: true,
  life: true,
};

export const DEFAULT_PUSH_MAX_PER_DAY = 5;

export interface PushMessage {
  kind: PushKind;
  /** Unique per occasion; a delivery with the same key is never sent twice. */
  dedupeKey: string;
  title: string;
  body: string;
  url: string;
}

export interface PushDeliveryRecord {
  kind: string;
  dedupe_key: string;
  local_date: string;
  sent_at: string;
}

export interface LocalClock {
  /** YYYY-MM-DD in her time zone. */
  date: string;
  /** Minutes since local midnight. */
  minutes: number;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
}

/** Local date/time in a time zone, independent of the server's own zone. */
export function getLocalClock(now: Date, timeZone = 'Europe/Brussels'): LocalClock {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-GB', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hourCycle: 'h23',
    }).formatToParts(now);
  } catch {
    return getLocalClock(now, 'Europe/Brussels');
  }
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
    weekday: Math.max(0, weekdays.indexOf(get('weekday'))),
  };
}

const toMinutes = (hhmm: string | undefined, fallback: number): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : fallback;
};

export function isQuietTime(minutes: number, start: string | undefined, end: string | undefined): boolean {
  const s = toMinutes(start, 21 * 60);
  const e = toMinutes(end, 8 * 60 + 30);
  if (s === e) return false;
  return s < e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);

const dateFromLocal = (date: string): Date => {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export function resolvePushKinds(settings?: Partial<NotificationSettings>): Record<PushKind, boolean> {
  return { ...DEFAULT_PUSH_KINDS, ...(settings?.pushKinds || {}) };
}

export function resolvePushMaxPerDay(settings?: Partial<NotificationSettings>): number {
  const n = Number(settings?.maxDailyFrequency);
  return Number.isFinite(n) && n >= 1 ? Math.min(5, Math.floor(n)) : DEFAULT_PUSH_MAX_PER_DAY;
}

export interface PlanPushInput {
  clock: LocalClock;
  settings?: Partial<NotificationSettings>;
  tasks?: Task[];
  calendarEvents?: CalendarEvent[];
  ideas?: Idea[];
  weekReviews?: WeekReview[];
  dailyRituals?: DailyRitual[];
  intentions?: DailyIntention[];
  /** Vaste werkdagen (zonder: geen bewaker-melding). */
  workSchedule?: WorkSchedule;
  dailyCheckIns?: DailyCheckIn[];
  /** Privé-routines (Privé > Routines). */
  routines?: RoutineItem[];
  /** Wat je al deed met de slimme herinneringen. */
  lifeReminders?: LifeReminderState;
  /** Recent deliveries (at least the last 8 days). */
  deliveries?: PushDeliveryRecord[];
}

/** The single best message for this moment, or null. */
export function planPushMessage(input: PlanPushInput): PushMessage | null {
  const { clock, settings } = input;
  if (settings && settings.enabled === false) return null;
  if (isQuietTime(clock.minutes, settings?.quietHoursStart, settings?.quietHoursEnd)) return null;

  const deliveries = input.deliveries || [];
  const sentToday = deliveries.filter((d) => d.local_date === clock.date);
  if (sentToday.length >= resolvePushMaxPerDay(settings)) return null;

  const kinds = resolvePushKinds(settings);
  const sentKeys = new Set(deliveries.map((d) => d.dedupe_key));
  const lastOf = (kind: PushKind) => deliveries
    .filter((d) => d.kind === kind)
    .map((d) => d.local_date)
    .sort()
    .pop();
  const fresh = (m: PushMessage | null) => (m && !sentKeys.has(m.dedupeKey) ? m : null);

  const tasks = (input.tasks || []).filter((t) => t && t.status !== 'completed');
  const events = input.calendarEvents || [];
  const ideas = input.ideas || [];
  const quietEnd = toMinutes(settings?.quietHoursEnd, 8 * 60 + 30);

  const candidates: (() => PushMessage | null)[] = [
    // 1. A fixed appointment coming up in about an hour.
    () => {
      if (!kinds.calendar) return null;
      const soon = events
        .filter((e) => e.date === clock.date && /^\d{1,2}:\d{2}$/.test(e.startTime || ''))
        .map((e) => ({ e, diff: toMinutes(e.startTime, 0) - clock.minutes }))
        .filter(({ diff }) => diff >= 15 && diff < 75)
        .sort((a, b) => a.diff - b.diff)[0];
      if (!soon) return null;
      return fresh({
        kind: 'calendar',
        dedupeKey: `calendar:${soon.e.id}:${clock.date}`,
        title: `Om ${soon.e.startTime}: ${soon.e.title}`,
        body: 'Even een seintje, dan hoef jij er niet aan te denken.',
        url: '/?open=vandaag',
      });
    },
    // 2. Morning: the one thing for today, right after quiet hours.
    () => {
      if (!kinds.morning || clock.minutes < quietEnd || clock.minutes >= 11 * 60) return null;
      const today = tasks.filter((t) => t.dueDate === clock.date);
      const main = today.find((t) => t.priority === 'high') || today[0];
      const nEvents = events.filter((e) => e.date === clock.date).length;
      const agenda = nEvents ? ` Plus ${nEvents} ${nEvents > 1 ? 'afspraken' : 'afspraak'}.` : '';
      const body = main
        ? `Als je één ding doet: "${main.title}".${agenda}`
        : nEvents
          ? `Geen taken vandaag, wel ${nEvents} ${nEvents > 1 ? 'afspraken' : 'afspraak'}. De rest is van jou.`
          : 'Niks dat moet vandaag. Doe waar je zin in hebt, of lekker niks.';
      return fresh({ kind: 'morning', dedupeKey: `morning:${clock.date}`, title: 'Goeiemorgen Patz', body, url: '/?open=vandaag' });
    },
    // 2a. Een vaste routine, op een realistisch moment.
    () => {
      if (!kinds.routine) return null;
      const r = dueRoutine({ clock, routines: input.routines, workSchedule: input.workSchedule, quietEnd, quietStart: toMinutes(settings?.quietHoursStart, 21 * 60), sentKeys });
      return r ? fresh(r) : null;
    },
    // 2b. De bewaker: werkdag na het werk te vol, of vrije dag nog niks gedaan.
    () => {
      if (!kinds.day_guard || !input.workSchedule) return null;
      const schedule = input.workSchedule;
      const work = isWorkDay(schedule, clock.date);
      const endMin = toMinutes(schedule.end, 16 * 60 + 30);
      if (work ? clock.minutes < endMin + 30 || clock.minutes >= 19 * 60 : clock.minutes < 14 * 60 || clock.minutes >= 18 * 60) return null;
      const all = input.tasks || [];
      const verdict = evaluateDayGuard({
        date: clock.date,
        nowMinutes: clock.minutes,
        schedule,
        tasks: tasks.filter((t) => t.dueDate && t.dueDate <= clock.date),
        events,
        checkIn: (input.dailyCheckIns || []).find((c) => c && c.date === clock.date),
        allTasks: all,
      });
      if (verdict.mode === 'none' || (work && verdict.mode !== 'brake')) return null;
      return fresh({
        kind: 'day_guard',
        dedupeKey: `day_guard:${clock.date}`,
        title: verdict.mode === 'brake' ? 'Je avond staat te vol' : 'Hé, vrije dag 👋',
        body: verdict.mode === 'brake'
          ? `Na je werk heb je nog zo'n ${Math.round(verdict.freeMinutes / 30) / 2} uur, en je plande meer. Schuif wat naar morgen, met één tik.`
          : 'Nog niks afgevinkt vandaag. Eén klein ding van een kwartiertje? Daarna mag je weer lui doen.',
        url: '/?open=vandaag',
      });
    },
    // 3. Monday: week choice for Mariluna, only if none chosen yet.
    () => {
      if (!kinds.week_choice || clock.weekday !== 1 || clock.minutes < 10 * 60) return null;
      const weekKey = getIsoWeekKey(dateFromLocal(clock.date));
      if (getWeekFocusIdeas(ideas, weekKey).length) return null;
      return fresh({
        kind: 'week_choice',
        dedupeKey: `week_choice:${weekKey}`,
        title: 'Nieuwe week, nieuwe keuze',
        body: 'Zin om 1 tot 3 ideeën voor Mariluna uit te kiezen? Meer hoeft echt niet.',
        url: '/?open=vandaag',
      });
    },
    // 4. New or full moon, on the day itself, early evening.
    () => {
      if (!kinds.moon || clock.minutes < 17 * 60) return null;
      const [y, m, d] = clock.date.split('-').map(Number);
      const events = getUpcomingMoonEvents(new Date(y, m - 1, d, 0, 0));
      const full = events.fullMoon === clock.date;
      if (!full && events.newMoon !== clock.date) return null;
      return fresh({
        kind: 'moon',
        dedupeKey: `moon:${clock.date}`,
        title: full ? 'Volle maan vandaag 🌕' : 'Nieuwe maan vandaag 🌑',
        body: full
          ? 'Ritueeltje, iets loslaten, of gewoon even naar buiten kijken. Alles telt.'
          : 'Mooi moment voor een intentie. Eén zinnetje is genoeg.',
        url: '/?open=vandaag',
      });
    },
    // 5. An idea waiting, at most once a week, in the afternoon.
    () => {
      if (!kinds.ideas || clock.minutes < 14 * 60) return null;
      const last = lastOf('ideas');
      if (last && daysBetween(last, clock.date) < 7) return null;
      const raw = ideas.filter((i) => i.status === 'raw');
      if (raw.length < 3) return null;
      const spark = raw[0];
      return fresh({
        kind: 'ideas',
        dedupeKey: `ideas:${clock.date}`,
        title: 'Er ligt nog een idee',
        body: `"${spark.title}" ligt er al even. Iets mee doen, of mag het lekker blijven liggen?`,
        url: spark.realm === 'mariluna' ? '/?open=braindump' : '/?open=vandaag',
      });
    },
    // 6. Sunday afternoon: look back on the week with Jarvis, if not done yet.
    () => {
      if (!kinds.week_review || clock.weekday !== 0 || clock.minutes < 17 * 60) return null;
      const week = weekOf(clock.date);
      if ((input.weekReviews || []).some((r) => r && r.weekKey === week.weekKey)) return null;
      return fresh({
        kind: 'week_review',
        dedupeKey: `week_review:${week.weekKey}`,
        title: 'Je week in een notendop',
        body: 'Twee minuutjes terugblikken met Jarvis? Thee erbij mag.',
        url: '/?open=vandaag',
      });
    },
    // 7. Evening: one line about your day, only if she started the ritual today.
    () => {
      if (!kinds.ritual_evening || clock.minutes < 19 * 60 + 30) return null;
      const r = (input.dailyRituals || []).find((x) => x && x.date === clock.date);
      const intention = (input.intentions || []).find((i) => i && i.date === clock.date && i.realm === 'personal');
      if (r?.eveningAt || (!r?.card && !intention)) return null;
      return fresh({
        kind: 'ritual_evening',
        dedupeKey: `ritual_evening:${clock.date}`,
        title: 'Eén zin over je dag?',
        body: intention && !intention.completed ? 'En was je intentie gelukt? Tien seconden, dan ben je klaar.' : 'Tien seconden, dan mag je gsm weg.',
        url: '/?open=vandaag',
      });
    },
    // 8. Things from earlier: opt-in, never a count, at most every 4 days.
    () => {
      if (!kinds.from_earlier || clock.minutes < 13 * 60) return null;
      const last = lastOf('from_earlier');
      if (last && daysBetween(last, clock.date) < 4) return null;
      if (!tasks.some((t) => t.dueDate && t.dueDate < clock.date)) return null;
      return fresh({
        kind: 'from_earlier',
        dedupeKey: `from_earlier:${clock.date}`,
        title: 'Iets van eerder',
        body: 'Er ligt nog wat van eerder. Mag gerust naar later, met één tik.',
        url: '/?open=vandaag',
      });
    },
    // 0. Iets waar je niet aan denkt (belasting, kwartaal, kleerkast), in de voormiddag.
    () => {
      if (!kinds.life) return null;
      if (clock.minutes < quietEnd + 60 || clock.minutes > 13 * 60) return null;
      const due = dueLifeReminders(clock.date, input.lifeReminders || {});
      for (const r of due) {
        const m = fresh({
          kind: 'life',
          dedupeKey: `life:${r.cycleKey}`,
          title: r.discreet ? 'Even iets voor jezelf 🌿' : `${r.title} 🗂️`,
          body: r.discreet ? 'Er komt een datum dichterbij. Open de app, dan zie je wat.' : `${r.line.split('. ')[0]}. Tik, dan zet ik het in je taken.`,
          url: '/?open=vandaag',
        });
        if (m) return m;
      }
      return null;
    },
  ];

  for (const candidate of candidates) {
    const message = candidate();
    if (message) return message;
  }
  return null;
}

export const MINDFUL_DEFAULTS_VERSION = 2;

/**
 * Eenmalige stappen naar de standaard. v1: stille uren 21:00–08:30. v2 (ze vroeg erom):
 * tot 5 per dag; nooit meer dan één per uur (de server kijkt maar één keer per uur).
 * Daarna blijft wat ze zelf kiest.
 */
export function withMindfulDefaults<T extends Partial<NotificationSettings>>(settings: T): T {
  const v = settings?.mindfulDefaultsVersion ?? 0;
  if (v >= MINDFUL_DEFAULTS_VERSION) return settings;
  return {
    ...settings,
    maxDailyFrequency: DEFAULT_PUSH_MAX_PER_DAY,
    ...(v < 1 ? { quietHoursStart: '21:00', quietHoursEnd: '08:30' } : {}),
    mindfulDefaultsVersion: MINDFUL_DEFAULTS_VERSION,
  };
}
/**
 * Welke routine nu aan de beurt is. Ochtend: vrije dag na je stille uren; werkdag rond de
 * middag, 20 minuten (dan is er 's ochtends geen tijd). Namiddag: na het werk of 14–17u.
 * Avond: het uur vóór je stille uren.
 */
export function dueRoutine(input: { clock: LocalClock; routines?: RoutineItem[]; workSchedule?: WorkSchedule; quietEnd: number; quietStart: number; sentKeys?: Set<string> }): PushMessage | null {
  const { clock } = input;
  const work = input.workSchedule ? isWorkDay(input.workSchedule, clock.date) : false;
  const endMin = toMinutes(input.workSchedule?.end, 16 * 60 + 30);
  const windowOf = (slot: RoutineItem['timeOfDay']): [number, number] =>
    slot === 'morning' ? (work ? [12 * 60, 14 * 60] : [Math.max(input.quietEnd, 9 * 60), 11 * 60])
      : slot === 'afternoon' ? (work ? [endMin + 30, endMin + 150] : [14 * 60, 17 * 60])
      : [input.quietStart - 60, input.quietStart];
  const due = (input.routines || [])
    .filter((r) => r && r.realm !== 'mariluna' && r.remind !== false && r.title)
    .find((r) => {
      const [a, b] = windowOf(r.timeOfDay);
      return clock.minutes >= a && clock.minutes < b && !input.sentKeys?.has(`routine:${r.id}:${clock.date}`);
    });
  if (!due) return null;
  const mins = work ? Math.min(20, due.durationMinutes || 20) : due.durationMinutes || 20;
  const what = due.title.charAt(0).toLowerCase() + due.title.slice(1);
  const msg = due.timeOfDay === 'morning'
    ? work
      ? { title: 'Even pauze? ☕', body: `Vanmorgen was er geen tijd, dus nu: ${mins} minuutjes iets rustig drinken. Meer hoeft niet.` }
      : { title: 'Je ochtendmoment ☕', body: `${due.title}. ${mins} minuten, geen haast.` }
    : due.timeOfDay === 'afternoon'
      ? { title: 'Even voor jezelf', body: `${due.title}. ${mins} minuutjes, dan mag je weer.` }
      : { title: 'Bijna tijd om te landen 🌙', body: `Over een uurtje: ${what}. Begin gerust al wat zachter.` };
  return { kind: 'routine', dedupeKey: `routine:${due.id}:${clock.date}`, url: '/?open=vandaag', ...msg };
}
