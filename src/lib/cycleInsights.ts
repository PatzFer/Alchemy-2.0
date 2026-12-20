import { BleedingIntensity, CycleProfile, CycleSymptom, CycleSymptomLog } from '../types';

export const SYMPTOM_LABELS: Record<CycleSymptom, string> = {
  cramps: 'Krampen',
  headache: 'Hoofdpijn',
  fatigue: 'Moe',
  bad_sleep: 'Slecht geslapen',
  cravings: 'Trek / cravings',
  tender_breasts: 'Gevoelige borsten',
  skin: 'Huid',
  bloating: 'Opgeblazen',
  low_mood: 'Somber',
  irritable: 'Prikkelbaar',
  other: 'Iets anders',
};

export const BLEEDING_LABELS: Record<BleedingIntensity, string> = {
  none: 'Geen',
  spotting: 'Spotting',
  light: 'Licht',
  medium: 'Gemiddeld',
  heavy: 'Hevig',
};

const DAY = 24 * 60 * 60 * 1000;
const toUtc = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return Date.UTC(y, m - 1, day);
};
const daysBetween = (a: string, b: string) => Math.round((toUtc(b) - toUtc(a)) / DAY);

/** All known period start dates, oldest first, without duplicates. */
export function getPeriodStarts(profile: CycleProfile): string[] {
  const starts = new Set<string>();
  for (const entry of profile.history || []) if (/^\d{4}-\d{2}-\d{2}$/.test(entry.startDate)) starts.add(entry.startDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(profile.lastPeriodStartDate || '')) starts.add(profile.lastPeriodStartDate);
  return [...starts].sort();
}

/** Lengths (days) between consecutive starts; implausible gaps (<15 or >60) are skipped. */
export function getCycleLengths(profile: CycleProfile): number[] {
  const starts = getPeriodStarts(profile);
  const lengths: number[] = [];
  for (let i = 1; i < starts.length; i++) {
    const len = daysBetween(starts[i - 1], starts[i]);
    if (len >= 15 && len <= 60) lengths.push(len);
  }
  return lengths;
}

export type CycleCertainty = {
  level: 'no_phases' | 'uncertain' | 'rough' | 'reasonable';
  /** Short honest explanation in Dutch. */
  message: string;
  /** Show ovulation/fertile phase at all? */
  showOvulation: boolean;
  range?: { min: number; max: number };
};

/**
 * Only an explicit natural cycle gets phases. Everything else (light, irregular or no
 * bleeding, e.g. with a hormonal IUD) is the default: no ovulation day, no fixed phases.
 * Old 'withdrawal' data is treated the same way.
 */
export function usesCyclePhases(profile: CycleProfile): boolean {
  return profile.bleedingType === 'natural';
}

/** Real days since the last logged bleeding start (no wrapping into a fake cycle). */
export function daysSinceLastBleeding(profile: CycleProfile, today: string): number | undefined {
  const starts = getPeriodStarts(profile);
  if (!starts.length) return undefined;
  const diff = daysBetween(starts[starts.length - 1], today);
  return diff >= 0 ? diff + 1 : undefined;
}

/** How much the phase estimate can be trusted, stated honestly. */
export function getCycleCertainty(profile: CycleProfile): CycleCertainty {
  if (!usesCyclePhases(profile)) {
    return {
      level: 'no_phases',
      showOvulation: false,
      message:
        'Je bloeding kan licht, onregelmatig of helemaal weg zijn. Een eisprong kan er nog steeds zijn, maar die valt niet op een dag te prikken. Dus geen eisprongdag en geen vaste fases hier. Wat je voelt en noteert, telt wel: daar zoekt Alchemy patronen in.',
    };
  }
  const lengths = getCycleLengths(profile);
  const range = lengths.length ? { min: Math.min(...lengths), max: Math.max(...lengths) } : undefined;
  const spread = range ? range.max - range.min : 0;
  if (spread > 7) {
    return {
      level: 'uncertain',
      showOvulation: false,
      range,
      message: range
        ? `Je cyclus schommelt (${range.min}–${range.max} dagen). De fase is dus een ruwe gok, en een eisprongdag tonen zou valsspelen zijn. Je lijf weet het beter.`
        : 'Je cyclus schommelt. De fase is dus een ruwe gok, en een eisprongdag tonen zou valsspelen zijn. Je lijf weet het beter.',
    };
  }
  if (lengths.length < 2) {
    return {
      level: 'rough',
      showOvulation: true,
      range,
      message: 'Nog weinig gegevens, dus dit is een schatting op basis van een gemiddelde cyclus. Hoe meer je noteert, hoe slimmer het wordt.',
    };
  }
  return {
    level: 'reasonable',
    showOvulation: true,
    range,
    message: `Gebaseerd op ${lengths.length} cycli (${range!.min}–${range!.max} dagen). Nog altijd een schatting, geen meting.`,
  };
}

export type SymptomPattern = { symptom: CycleSymptom; window: 'before_period' | 'first_days'; cycles: number; text: string };

/**
 * Possible patterns: a symptom that showed up in the same part of the cycle in at least
 * two different cycles. Observations only, never a diagnosis.
 */
export function findSymptomPatterns(profile: CycleProfile, minCycles = 2): SymptomPattern[] {
  const starts = getPeriodStarts(profile);
  const logs: CycleSymptomLog[] = profile.symptomLogs || [];
  if (starts.length < 2 || !logs.length) return [];
  const hits = new Map<string, Set<string>>(); // `${symptom}|${window}` -> set of period starts
  for (const log of logs) {
    for (const start of starts) {
      const diff = daysBetween(log.date, start); // >0: log is before this start
      let window: SymptomPattern['window'] | undefined;
      if (diff >= 1 && diff <= 5) window = 'before_period';
      else if (diff <= 0 && diff >= -2) window = 'first_days';
      if (!window) continue;
      for (const symptom of log.symptoms) {
        if (symptom === 'other') continue;
        const key = `${symptom}|${window}`;
        if (!hits.has(key)) hits.set(key, new Set());
        hits.get(key)!.add(start);
      }
    }
  }
  const patterns: SymptomPattern[] = [];
  for (const [key, set] of hits) {
    if (set.size < minCycles) continue;
    const [symptom, window] = key.split('|') as [CycleSymptom, SymptomPattern['window']];
    const where = window === 'before_period' ? 'in de dagen vóór je menstruatie' : 'in de eerste dagen van je menstruatie';
    patterns.push({ symptom, window, cycles: set.size, text: `${SYMPTOM_LABELS[symptom]} kwam in ${set.size} cycli voor ${where}.` });
  }
  return patterns.sort((a, b) => b.cycles - a.cycles);
}

export type RecurringSymptom = { symptom: CycleSymptom; count: number; text: string };

/**
 * Works without any cycle: symptoms noted on at least `min` days in the last `days` days.
 * Observations only, never a diagnosis.
 */
export function findRecurringSymptoms(profile: CycleProfile, today: string, days = 60, min = 3): RecurringSymptom[] {
  const counts = new Map<CycleSymptom, number>();
  for (const log of profile.symptomLogs || []) {
    const age = daysBetween(log.date, today);
    if (age < 0 || age >= days) continue;
    for (const symptom of new Set(log.symptoms)) {
      if (symptom === 'other') continue;
      counts.set(symptom, (counts.get(symptom) || 0) + 1);
    }
  }
  return [...counts]
    .filter(([, count]) => count >= min)
    .sort((a, b) => b[1] - a[1])
    .map(([symptom, count]) => ({ symptom, count, text: `${SYMPTOM_LABELS[symptom]}: ${count} dagen in de laatste ${days} dagen.` }));
}

/** Add or replace the log for one date; an empty log removes that date. */
export function upsertSymptomLog(logs: CycleSymptomLog[] = [], log: CycleSymptomLog): CycleSymptomLog[] {
  const rest = logs.filter((l) => l.date !== log.date);
  const empty = !log.symptoms.length && (!log.bleeding || log.bleeding === 'none') && !log.note?.trim();
  return (empty ? rest : [log, ...rest]).sort((a, b) => b.date.localeCompare(a.date));
}
