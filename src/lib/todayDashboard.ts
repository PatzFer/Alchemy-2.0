/**
 * Vandaag als dashboard: één zin "waar het vandaag om draait" en de cijfers van je lijf.
 * Gewone regels, geen AI: snel, gratis en altijd hetzelfde antwoord op dezelfde dag.
 */
import type { DailyCheckIn, MovementSession, Task, WaterTrackerState, WellbeingState, FoodLogEntry, NutritionGoal } from '../types';
import { isLowEnergy } from './energyCheckIn';
import { sleepMinutesOf } from './checkIn';
import { computeDayTargets, latestWeightKg, activeMinutesInLastDays, totalsForDay, type Range } from './nutritionTargets';

export interface BodyToday {
  waterBottles: number;
  waterTarget: number;
  kcal: number;
  protein: number;
  kcalTarget?: Range;
  proteinTarget?: Range;
  steps?: number;
  movedMinsToday: number;
  plannedToday?: MovementSession;
  sessionsThisWeek: number;
  weeklyTarget: number;
}

function mondayOf(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12);
  const offset = (dt.getDay() + 6) % 7;
  dt.setDate(dt.getDate() - offset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

const minsOf = (s: MovementSession) => s.actualDurationMins ?? s.durationMins ?? s.plannedDurationMins ?? 0;

export function bodyToday(input: {
  today: string;
  wellbeing: Pick<WellbeingState, 'waterTracker' | 'movementHistory' | 'currentWeeklyMovement' | 'progressLogs'>;
  foodLog?: FoodLogEntry[];
  nutritionGoal?: NutritionGoal;
  steps?: number;
  heightCm?: number;
  age?: number;
  fallbackWeightKg?: number;
}): BodyToday {
  const { today, wellbeing } = input;
  const water = wellbeing.waterTracker;
  const waterLog = water?.history?.find((h) => h.date === today);
  const history = wellbeing.movementHistory || [];
  const planned = wellbeing.currentWeeklyMovement?.sessions || [];
  const monday = mondayOf(today);
  const doneThisWeek = history.filter((s) => s.completed && s.date >= monday && s.date <= today);
  const movedMinsToday = history.filter((s) => s.completed && s.date === today).reduce((sum, s) => sum + minsOf(s), 0);
  const plannedToday = planned.find((s) => s.date === today && !s.completed && !history.some((h) => h.completed && h.date === today && h.type === s.type));
  const totals = totalsForDay(input.foodLog, today);
  const weightKg = latestWeightKg(wellbeing.progressLogs, input.fallbackWeightKg);
  const targets = computeDayTargets({
    weightKg,
    heightCm: input.heightCm,
    age: input.age,
    activeMinutesLast7: activeMinutesInLastDays(history, today),
    goal: input.nutritionGoal,
  });
  return {
    waterBottles: waterLog?.bottles ?? 0,
    waterTarget: waterLog?.targetBottles || water?.defaultTargetBottles || 2,
    kcal: Math.round(totals.kcal),
    protein: Math.round(totals.protein),
    kcalTarget: targets.kcal,
    proteinTarget: targets.protein,
    steps: input.steps,
    movedMinsToday,
    plannedToday,
    sessionsThisWeek: doneThisWeek.length,
    weeklyTarget: wellbeing.currentWeeklyMovement?.targetWeeklySessions || 3,
  };
}

export interface FocusInput {
  hour: number;
  weekday: number; // 0 = zondag
  /** false in de Mariluna-wereld: dan geen Privé-gegevens gebruiken. */
  privateAllowed: boolean;
  checkIn?: DailyCheckIn;
  tasksToday: Task[];
  overdueCount: number;
  taskMinutes: number;
  busyMinutes: number;
  body?: BodyToday;
}

export interface Focus {
  line: string;
  kind: 'rest' | 'overload' | 'tasks' | 'body' | 'calm';
}

/** Eén zin: wat is vandaag het belangrijkst. Eerlijk, kort, zonder preek. */
export function todayFocus(f: FocusInput): Focus {
  const load = f.taskMinutes + f.busyMinutes;
  const low = f.privateAllowed && isLowEnergy(f.checkIn?.energy);
  const sleep = f.privateAllowed ? sleepMinutesOf(f.checkIn) : null;
  const top = f.tasksToday.find((t) => t.priority === 'high');

  if (low && load > 4 * 60) {
    return { kind: 'overload', line: 'Je energie is laag en je dag is vol. Kies 3 dingen die moeten, de rest mag naar morgen.' };
  }
  if (f.overdueCount >= 5) {
    return { kind: 'tasks', line: `Je sleept ${f.overdueCount} taken mee van eerder. Zet ze in één tik naar morgen, of schrap er een paar. Dat lucht op.` };
  }
  if (low) {
    return { kind: 'rest', line: top ? `Zachte dag. Doe alleen "${top.title}", drink je water en maak een korte wandeling. Meer hoeft niet.` : 'Zachte dag. Eén taak, je water en een korte wandeling. Meer hoeft niet.' };
  }
  if (load > 7 * 60) {
    return { kind: 'overload', line: 'Dit is een volle dag. Plan je pauzes nu al in, en eet tussendoor iets met eiwit.' };
  }
  if (sleep !== null && sleep < 6.5 * 60) {
    return { kind: 'rest', line: top ? `Korte nacht. Eerst "${top.title}", en vanavond op tijd je bed in.` : 'Korte nacht. Rustig tempo vandaag, en vanavond op tijd je bed in.' };
  }
  if (top) {
    return { kind: 'tasks', line: `Eerst "${top.title}". Als dat gedaan is, is je dag al geslaagd.` };
  }
  const b = f.privateAllowed ? f.body : undefined;
  if (b?.plannedToday) {
    return { kind: 'body', line: `Op je bewegingsplan: ${b.plannedToday.title.toLowerCase()} (${b.plannedToday.plannedDurationMins} min). Zet het in je agenda, dan gebeurt het.` };
  }
  if (b && f.hour >= 14 && b.waterBottles < b.waterTarget / 2) {
    const left = b.waterTarget - b.waterBottles;
    return { kind: 'body', line: `Je water blijft achter: nog ${left} ${left === 1 ? 'fles' : 'flessen'} te gaan. Zet er nu eentje naast je.` };
  }
  if (b && b.sessionsThisWeek === 0 && (f.weekday >= 4 || f.weekday === 0)) {
    return { kind: 'body', line: 'Deze week nog niet bewogen. Een wandeling van 20 minuten telt al, echt.' };
  }
  if (f.tasksToday.length > 0) {
    return { kind: 'calm', line: 'Niks dringends. Pak het ene ding dat ertoe doet, en geniet van de rest.' };
  }
  return { kind: 'calm', line: 'Een rustige dag. Gebruik hem voor iets wat je blij maakt.' };
}

/** Eén fles erbij (of eraf) op de gegeven dag. */
export const GLASS_ML = 250;

/** delta in flessen; een glas is GLASS_ML / bottleMl (⅓ fles). Telt in ml, dus geen afrondfoutjes. */
export function addWaterBottles(prev: WaterTrackerState | undefined, date: string, delta: number, bottleMl = 750): WaterTrackerState {
  const history = [...(prev?.history || [])];
  const target = prev?.defaultTargetBottles || 2;
  const idx = history.findIndex((h) => h.date === date);
  const cur = idx >= 0 ? history[idx] : undefined;
  const curMl = cur ? (typeof cur.volumeMl === 'number' ? cur.volumeMl : cur.bottles * bottleMl) : 0;
  const volumeMl = Math.max(0, Math.min(20 * bottleMl, Math.round(curMl + delta * bottleMl)));
  const bottles = Math.round((volumeMl / bottleMl) * 100) / 100;
  const entry = { ...(cur || { date, targetBottles: target }), bottles, volumeMl };
  if (idx >= 0) history[idx] = entry;
  else history.push(entry);
  return { bottleVolumeMl: bottleMl, defaultTargetBottles: target, history };
}

/** Haal het laatste weg: eerst een glas als er een losse rest is, anders een fles. */
export function removeLastWater(prev: WaterTrackerState | undefined, date: string, bottleMl = 750): WaterTrackerState {
  const cur = prev?.history?.find((h) => h.date === date);
  const ml = cur ? (typeof cur.volumeMl === 'number' ? cur.volumeMl : cur.bottles * bottleMl) : 0;
  return addWaterBottles(prev, date, ml % bottleMl > 0 ? -GLASS_ML / bottleMl : -1, bottleMl);
}

/** 1.33 → "1⅓", 0.67 → "⅔", 2 → "2". */
export function formatBottles(b: number): string {
  const whole = Math.floor(b + 0.01);
  const thirds = Math.round((b - whole) * 3);
  const frac = thirds === 1 ? '⅓' : thirds === 2 ? '⅔' : '';
  return whole === 0 && frac ? frac : `${whole}${frac}`;
}

/**
 * Eenmalig (ze vroeg erom): waterdoel van 4 naar 2 flessen (1,5 L), ook voor vandaag.
 * Een ander zelf gekozen doel blijft staan.
 */
export function lowerWaterTargetToTwo(prev: WaterTrackerState | undefined, today: string): WaterTrackerState | undefined {
  if (!prev || (prev.defaultTargetBottles ?? 4) !== 4) return prev;
  return {
    ...prev,
    defaultTargetBottles: 2,
    history: (prev.history || []).map((h) => (h.date >= today && h.targetBottles === 4 ? { ...h, targetBottles: 2 } : h)),
  };
}
