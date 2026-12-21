import type {
  CycleSymptomLog,
  DailyCheckIn,
  FoodLogEntry,
  MovementSession,
  NutritionGoal,
  ProgressLog,
} from '../types';
import type { Macros } from './nutritionEstimate';

export interface Range {
  low: number;
  high: number;
}

export interface DayTargets {
  kcal: Range;
  protein: Range;
  carbs: Range;
  fat: Range;
  /** Short Dutch lines: how the target was worked out. */
  basis: string[];
  hasWeight: boolean;
}

export interface TargetInput {
  weightKg?: number;
  heightCm?: number;
  age?: number;
  /** Completed active minutes over the last 7 days. */
  activeMinutesLast7?: number;
  goal?: NutritionGoal;
}

const round = (value: number, step: number) => Math.round(value / step) * step;

/**
 * Gentle daily targets. Mifflin-St Jeor (female) for rest energy, a light activity factor,
 * and for weight loss a mild 15% deficit: no crash diet, never below 1400 kcal.
 */
export function computeDayTargets(input: TargetInput): DayTargets {
  const goal = input.goal ?? 'lose_gently';
  const heightCm = input.heightCm && input.heightCm > 100 ? input.heightCm : 157;
  const age = input.age && input.age > 15 ? input.age : 32;
  const hasWeight = Boolean(input.weightKg && input.weightKg > 30);
  const weightKg = hasWeight ? (input.weightKg as number) : 65;
  const minutes = Math.max(0, input.activeMinutesLast7 ?? 0);

  const restEnergy = 10 * weightKg + 6.25 * heightCm - 5 * age - 161;
  const activityFactor = 1.3 + Math.min(minutes, 300) / 300 * 0.2;
  const dayEnergy = restEnergy * activityFactor;
  const target = goal === 'lose_gently' ? Math.max(1400, dayEnergy * 0.85) : dayEnergy;
  const kcal = { low: round(target - 100, 50), high: round(target + 100, 50) };

  const proteinLow = hasWeight ? Math.max(80, round(weightKg * 1.5, 5)) : 80;
  const proteinHigh = hasWeight ? Math.min(140, Math.max(proteinLow + 15, round(weightKg * 1.9, 5))) : 100;
  const fat = { low: round((kcal.low * 0.25) / 9, 5), high: round((kcal.high * 0.35) / 9, 5) };
  const carbs = {
    low: Math.max(80, round((kcal.low - proteinHigh * 4 - fat.high * 9) / 4, 5)),
    high: Math.max(100, round((kcal.high - proteinLow * 4 - fat.low * 9) / 4, 5)),
  };

  const basis = [
    hasWeight ? `Gewicht ${Math.round(weightKg * 10) / 10} kg, lengte ${heightCm} cm, ${age} jaar.` : 'Nog geen gewicht: dit is een voorlopige schatting.',
    minutes >= 60 ? `Je bewoog ${minutes} min de laatste 7 dagen.` : 'Weinig beweging geteld deze week.',
    goal === 'lose_gently'
      ? 'Rustig afvallen: een kleine marge onder je verbruik, genoeg eiwit om je spieren te houden.'
      : goal === 'energy'
        ? 'Meer energie: genoeg eten, regelmatig, met eiwit bij elke maaltijd.'
        : 'Op gewicht blijven: ongeveer wat je verbruikt.',
  ];

  return { kcal, protein: { low: proteinLow, high: proteinHigh }, carbs, fat, basis, hasWeight };
}

export function latestWeightKg(logs: ProgressLog[] = [], fallback?: number): number | undefined {
  const withWeight = logs.filter((log) => typeof log.weightKg === 'number' && log.weightKg > 30);
  if (withWeight.length === 0) return fallback;
  return [...withWeight].sort((a, b) => a.date.localeCompare(b.date))[withWeight.length - 1].weightKg;
}

export function activeMinutesInLastDays(sessions: MovementSession[] = [], today: string, days = 7): number {
  const start = new Date(`${today}T12:00:00`);
  start.setDate(start.getDate() - (days - 1));
  const from = start.toISOString().slice(0, 10);
  return sessions
    .filter((session) => session.completed && session.date >= from && session.date <= today)
    .reduce((sum, session) => sum + (session.actualDurationMins ?? session.durationMins ?? session.plannedDurationMins ?? 0), 0);
}

export function totalsForDay(entries: FoodLogEntry[] = [], date: string): Macros {
  return entries
    .filter((entry) => entry.date === date)
    .reduce(
      (sum, entry) => ({
        kcal: sum.kcal + (entry.kcal || 0),
        protein: sum.protein + (entry.protein || 0),
        carbs: sum.carbs + (entry.carbs || 0),
        fat: sum.fat + (entry.fat || 0),
      }),
      { kcal: 0, protein: 0, carbs: 0, fat: 0 }
    );
}

/** A friendly status line; never a telling-off. */
export function dayStatusLine(totals: Macros, targets: DayTargets, hour: number): string {
  if (totals.kcal === 0) return hour < 11 ? 'Nog niets genoteerd. Rustig aan, de dag is nog jong.' : 'Nog niets genoteerd vandaag.';
  const roomLeft = targets.kcal.high - totals.kcal;
  const proteinLeft = Math.max(0, Math.round(targets.protein.low - totals.protein));
  if (roomLeft < -150) return 'Vandaag werd het wat meer. Geen drama: morgen is gewoon een nieuwe dag.';
  if (roomLeft <= 150) {
    return proteinLeft > 0 ? `Je zit goed qua energie. Eiwit mag nog ${proteinLeft} g bij.` : 'Mooi in balans vandaag.';
  }
  if (proteinLeft > 0) return `Nog zo'n ${Math.round(roomLeft / 50) * 50} kcal ruimte, en ${proteinLeft} g eiwit te gaan.`;
  return `Eiwit zit al goed. Nog zo'n ${Math.round(roomLeft / 50) * 50} kcal ruimte.`;
}

/**
 * One personal tip for today, from her own notes: energy, cycle symptoms she logged herself,
 * exercise and protein. No cycle phases (she has a hormonal IUD).
 */
export function personalFoodTip(input: {
  today: string;
  checkIns?: DailyCheckIn[];
  symptomLogs?: CycleSymptomLog[];
  movement?: MovementSession[];
  totals: Macros;
  targets: DayTargets;
  hour: number;
}): string {
  const { today, checkIns = [], symptomLogs = [], movement = [], totals, targets, hour } = input;
  const todayCheckIn = checkIns.find((entry) => entry.date === today);
  const recentSymptoms = symptomLogs
    .filter((log) => log.date <= today && log.date >= shiftDate(today, -2))
    .flatMap((log) => [...log.symptoms, ...(log.bleeding && log.bleeding !== 'none' ? ['bleeding'] : [])]);
  const trainedToday = movement.some((session) => session.completed && session.date === today && (session.type === 'strength' || session.intensity === 'energizing' || session.intensity === 'peak'));

  if (trainedToday) return 'Je hebt vandaag getraind: een stevige portie eiwit en wat aardappel of rijst erbij helpt je spieren herstellen.';
  if (todayCheckIn && (todayCheckIn.energy === 'very_low' || todayCheckIn.energy === 'low')) {
    return 'Weinig energie vandaag? Kies iets warms en voedzaams, zoals stoofvlees of soep met kip. Liever regelmatig iets kleins dan lang niets.';
  }
  if (recentSymptoms.includes('bleeding') || recentSymptoms.includes('fatigue')) {
    return 'Je noteerde bloeding of vermoeidheid: rundvlees, eieren en spinazie in de saus geven je wat extra ijzer.';
  }
  if (recentSymptoms.includes('cravings')) {
    return "Trek in zoet? Neem gerust twee blokjes pure chocolade, of een appel met wat kwark. Niks mis mee.";
  }
  if (recentSymptoms.includes('bloating')) {
    return 'Opgeblazen gevoel? Vandaag liever iets zachts: soep, gestoofde groenten, wat minder bonen en kool.';
  }
  if (hour >= 15 && totals.protein < targets.protein.low * 0.5) {
    return 'Eiwit loopt wat achter. Een eitje, kwark of een boterham met ham tussendoor maakt al verschil.';
  }
  return 'Elke maaltijd een beetje eiwit, warme groenten verstopt in je saus, en genieten. Meer hoeft niet.';
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}
