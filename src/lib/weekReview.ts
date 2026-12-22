/**
 * De zondagse terugblik: wat gebeurde er deze week, wat ging goed, wat kan beter,
 * en welke 3 dingen kies je voor volgende week.
 * Privé en Mariluna blijven apart: twee aparte lijstjes met feiten.
 */
import type { DailyCheckIn, FoodLogEntry, Goal, Idea, MovementSession, ProgressLog, Task, WaterTrackerState } from '../types';
import { ENERGY_VALUE, MOOD_OPTIONS, sleepMinutesOf } from './checkIn';
import { formatSleepDuration } from './healthUtils';
import { nextStepOf } from './goalTracking';

export interface WeekRange {
  weekKey: string; // maandag, YYYY-MM-DD
  start: string; // maandag
  end: string; // zondag
}

export interface PersonalWeekFacts {
  days: number; // dagen in de week tot nu toe
  checkIns: number;
  avgSleepMins?: number;
  avgEnergy?: number; // 1..5
  lowEnergyDays: number;
  topMood?: string;
  waterDays: number;
  waterOnTargetDays: number;
  avgWaterBottles?: number;
  waterTarget: number;
  foodDays: number;
  avgKcal?: number;
  avgProtein?: number;
  movementSessions: number;
  movementMinutes: number;
  movementTypes: string[];
  weighIns: number;
  weightChangeKg?: number;
  tasksDone: number;
  goals: { title: string; stepsDone: number; steps: number; nextStep?: string }[];
  lastWeekChosen?: { text: string; done: boolean }[];
}

export interface MarilunaWeekFacts {
  tasksDone: number;
  tasksOpen: number;
  ideasAdded: number;
  weekFocus: string[];
}

export interface WeekReview {
  weekKey: string;
  start: string;
  end: string;
  createdAt: string;
  source: 'jarvis' | 'local';
  facts: PersonalWeekFacts;
  mariluna?: MarilunaWeekFacts;
  story: string;
  wentWell: string[];
  couldBetter: string[];
  suggestions: string[];
  chosen: { text: string; done: boolean }[];
}

const pad = (n: number) => String(n).padStart(2, '0');
const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return key(d); };
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
const inRange = (date: string | undefined, r: WeekRange) => Boolean(date && date >= r.start && date <= r.end);

export function weekOf(date: string): WeekRange {
  const d = parse(date);
  const start = addDays(date, -((d.getDay() + 6) % 7));
  return { weekKey: start, start, end: addDays(start, 6) };
}

/** Welke week bekijken we? Op zondag deze week, anders de vorige (gemist? dan nog maandag en dinsdag). */
export function reviewWeekFor(today: string): WeekRange {
  const wd = parse(today).getDay();
  return wd === 0 ? weekOf(today) : weekOf(addDays(today, -7));
}

/** Toon de uitnodiging op Vandaag: zondag vanaf de middag, of maandag/dinsdag als je hem miste. */
export function reviewInviteDue(today: string, hour: number, reviews: WeekReview[] = []): WeekRange | null {
  const wd = parse(today).getDay();
  if (!(wd === 0 && hour >= 12) && wd !== 1 && wd !== 2) return null;
  const range = reviewWeekFor(today);
  return reviews.some((r) => r.weekKey === range.weekKey) ? null : range;
}

/** De 3 gekozen dingen die nu lopen (van de laatste terugblik), voor Vandaag. */
export function currentWeekChoices(today: string, reviews: WeekReview[] = []): WeekReview | null {
  const latest = [...reviews].sort((a, b) => b.weekKey.localeCompare(a.weekKey))[0];
  if (!latest || !latest.chosen.length) return null;
  // Geldig van de zondag van die terugblik tot en met de zondag erna.
  return today >= latest.end && today <= addDays(latest.end, 7) ? latest : null;
}

export function collectPersonalFacts(input: {
  range: WeekRange;
  today: string;
  checkIns?: DailyCheckIn[];
  water?: WaterTrackerState;
  foodLog?: FoodLogEntry[];
  movement?: MovementSession[];
  progressLogs?: ProgressLog[];
  tasks?: Task[];
  goals?: Goal[];
  previous?: WeekReview;
}): PersonalWeekFacts {
  const r = input.range;
  const last = input.today < r.end ? input.today : r.end;
  const days = Math.max(1, Math.round((parse(last).getTime() - parse(r.start).getTime()) / 86_400_000) + 1);
  const cis = (input.checkIns || []).filter((c) => inRange(c.date, r));
  const sleeps = cis.flatMap((c) => { const s = sleepMinutesOf(c); return s ? [s] : []; });
  const energies = cis.flatMap((c) => (c.energy ? [ENERGY_VALUE[c.energy]] : []));
  const moodCount = new Map<string, number>();
  cis.forEach((c) => c.mood && moodCount.set(c.mood, (moodCount.get(c.mood) ?? 0) + 1));
  const topMoodId = [...moodCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const target = input.water?.defaultTargetBottles || 2;
  const waterLogs = (input.water?.history || []).filter((h) => inRange(h.date, r) && h.bottles > 0);
  const food = (input.foodLog || []).filter((f) => inRange(f.date, r));
  const foodByDay = new Map<string, { kcal: number; protein: number }>();
  food.forEach((f) => {
    const cur = foodByDay.get(f.date) ?? { kcal: 0, protein: 0 };
    foodByDay.set(f.date, { kcal: cur.kcal + (f.kcal || 0), protein: cur.protein + (f.protein || 0) });
  });
  const sessions = (input.movement || []).filter((s) => s.completed && inRange(s.date, r));
  const weights = (input.progressLogs || []).filter((p) => inRange(p.date, r) && typeof p.weightKg === 'number').sort((a, b) => a.date.localeCompare(b.date));
  const tasksDone = (input.tasks || []).filter((t) => t.realm === 'personal' && t.status === 'completed' && inRange(t.completedAt?.slice(0, 10), r)).length;
  const goals = (input.goals || [])
    .filter((g) => g.realm === 'personal' && g.status !== 'achieved' && g.status !== 'completed' && g.status !== 'archived')
    .map((g) => ({ title: g.title, stepsDone: (g.milestones || []).filter((m) => m.completed).length, steps: (g.milestones || []).length, nextStep: nextStepOf(g, input.today) }));

  const round1 = (n?: number) => (n === undefined ? undefined : Math.round(n * 10) / 10);
  return {
    days,
    checkIns: cis.length,
    avgSleepMins: sleeps.length ? Math.round(avg(sleeps)!) : undefined,
    avgEnergy: round1(avg(energies)),
    lowEnergyDays: energies.filter((e) => e <= 2).length,
    topMood: MOOD_OPTIONS.find((m) => m.id === topMoodId)?.label,
    waterDays: waterLogs.length,
    waterOnTargetDays: waterLogs.filter((h) => h.bottles >= (h.targetBottles || target)).length,
    avgWaterBottles: round1(avg(waterLogs.map((h) => h.bottles))),
    waterTarget: target,
    foodDays: foodByDay.size,
    avgKcal: foodByDay.size ? Math.round(avg([...foodByDay.values()].map((v) => v.kcal))!) : undefined,
    avgProtein: foodByDay.size ? Math.round(avg([...foodByDay.values()].map((v) => v.protein))!) : undefined,
    movementSessions: sessions.length,
    movementMinutes: sessions.reduce((sum, s) => sum + (s.actualDurationMins ?? s.durationMins ?? s.plannedDurationMins ?? 0), 0),
    movementTypes: [...new Set(sessions.map((s) => s.title))].slice(0, 5),
    weighIns: weights.length,
    weightChangeKg: weights.length >= 2 ? round1(weights[weights.length - 1].weightKg! - weights[0].weightKg!) : undefined,
    tasksDone,
    goals,
    lastWeekChosen: input.previous?.chosen.length ? input.previous.chosen : undefined,
  };
}

export function collectMarilunaFacts(input: { range: WeekRange; tasks?: Task[]; ideas?: Idea[]; weekFocus?: Idea[] }): MarilunaWeekFacts {
  const r = input.range;
  const mt = (input.tasks || []).filter((t) => t.realm === 'mariluna');
  return {
    tasksDone: mt.filter((t) => t.status === 'completed' && inRange(t.completedAt?.slice(0, 10), r)).length,
    tasksOpen: mt.filter((t) => t.status !== 'completed').length,
    ideasAdded: (input.ideas || []).filter((i) => i.realm === 'mariluna' && inRange(i.createdAt?.slice(0, 10), r)).length,
    weekFocus: (input.weekFocus || []).map((i) => i.title),
  };
}

/** Terugblik zonder AI: gewone regels, eerlijk en kort. Ook de reserve als Gemini niet wil. */
export function localReview(f: PersonalWeekFacts): Pick<WeekReview, 'story' | 'wentWell' | 'couldBetter' | 'suggestions'> {
  const well: string[] = [];
  const better: string[] = [];
  const ideas: string[] = [];

  if (f.movementSessions >= 3) well.push(`${f.movementSessions} keer bewogen, samen ${f.movementMinutes} minuten. Dat telt.`);
  else if (f.movementSessions > 0) well.push(`Je bewoog ${f.movementSessions} keer. Elke keer telt.`);
  else { better.push('Deze week niet bewogen.'); ideas.push('Twee wandelingen van 20 minuten inplannen'); }

  if (f.avgSleepMins !== undefined) {
    if (f.avgSleepMins >= 7 * 60) well.push(`Goed geslapen: gemiddeld ${formatSleepDuration(f.avgSleepMins)}.`);
    else { better.push(`Je sliep gemiddeld ${formatSleepDuration(f.avgSleepMins)}, wat kort.`); ideas.push('Elke avond een halfuur vroeger naar bed'); }
  }
  if (f.lowEnergyDays >= 3) { better.push(`${f.lowEnergyDays} dagen met weinig energie.`); ideas.push('Elke dag één rustmoment zonder scherm'); }

  if (f.waterDays > 0) {
    if (f.waterOnTargetDays >= Math.ceil(f.days / 2)) well.push(`${f.waterOnTargetDays} dagen je water gehaald.`);
    else { better.push(`Water: ${f.waterOnTargetDays} van de ${f.days} dagen gehaald.`); ideas.push("'s Ochtends meteen een fles klaarzetten"); }
  } else { better.push('Geen water genoteerd.'); ideas.push('Elke fles water even aantikken'); }

  if (f.foodDays >= Math.ceil(f.days / 2)) well.push(`Je hield je eten ${f.foodDays} dagen bij.`);
  if (f.avgProtein !== undefined && f.avgProtein < 80) ideas.push('Bij elke maaltijd iets met eiwit');

  if (f.tasksDone > 0) well.push(`${f.tasksDone} persoonlijke ${f.tasksDone === 1 ? 'taak' : 'taken'} afgevinkt.`);
  const goal = f.goals.find((g) => g.nextStep) || f.goals.find((g) => g.steps > g.stepsDone);
  if (goal?.nextStep) ideas.unshift(goal.nextStep.slice(0, 60));
  else if (goal) ideas.push(`Eén stap zetten voor "${goal.title}"`);
  else if (f.goals.length === 0) ideas.push('Eén klein persoonlijk doel kiezen');

  if (f.lastWeekChosen?.length) {
    const done = f.lastWeekChosen.filter((c) => c.done).length;
    (done >= Math.ceil(f.lastWeekChosen.length / 2) ? well : better).push(`Van je ${f.lastWeekChosen.length} keuzes van vorige week deed je er ${done}.`);
  }

  const story = f.checkIns === 0 && f.movementSessions === 0 && f.waterDays === 0 && f.foodDays === 0
    ? 'Er staat deze week weinig in Alchemy, dus ik kan niet veel zeggen. Geen ramp. Wil je volgende week elke dag even inchecken? Dan wordt dit veel nuttiger.'
    : well.length >= better.length
      ? 'Al bij al een degelijke week. Hier is wat ik zie.'
      : 'Een week met wat hobbels. Niks mis mee, hier is wat ik zie.';

  return { story, wentWell: well.slice(0, 4), couldBetter: better.slice(0, 3), suggestions: [...new Set(ideas)].slice(0, 5) };
}
