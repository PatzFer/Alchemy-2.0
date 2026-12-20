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

/** How much the phase estimate can be trusted, stated honestly. */
export function getCycleCertainty(profile: CycleProfile): CycleCertainty {
  if (profile.bleedingType === 'withdrawal') {
    return {
      level: 'no_phases',
      showOvulation: false,
      message:
        'Je kiest voor een onttrekkingsbloeding (pil, ring of pleister). Dan is er geen natuurlijke eisprong, dus Alchemy toont geen eisprong- of hormoonfases. Wat je zelf voelt en noteert, telt.',
    };
  }
  const lengths = getCycleLengths(profile);
  const range = lengths.length ? { min: Math.min(...lengths), max: Math.max(...lengths) } : undefined;
  const spread = range ? range.max - range.min : 0;
  if (profile.bleedingType === 'irregular' || spread > 7) {
    return {
      level: 'uncertain',
      showOvulation: false,
      range,
      message: range
        ? `Je cyclus wisselt (${range.min}–${range.max} dagen). De fase is daarom een ruwe gok; een eisprongdag tonen zou niet eerlijk zijn. Vertrouw op wat je voelt.`
        : 'Je cyclus is onregelmatig. De fase is daarom een ruwe gok; een eisprongdag tonen zou niet eerlijk zijn. Vertrouw op wat je voelt.',
    };
  }
  if (lengths.length < 2) {
    return {
      level: 'rough',
      showOvulation: true,
      range,
      message: 'Nog weinig gegevens: de fases zijn een schatting op basis van een gemiddelde cyclus. Hoe meer menstruaties je noteert, hoe beter.',
    };
  }
  return {
    level: 'reasonable',
    showOvulation: true,
    range,
    message: `Gebaseerd op ${lengths.length} cycli (${range!.min}–${range!.max} dagen). Nog steeds een schatting, geen meting.`,
  };
}

export type SymptomPattern = { symptom: CycleSymptom; window: 'before_period' | 'first_days'; cycles: number; text: string };

/**
 * Possible patterns: a symptom that showed up in the same part of the cycle in at least
 * two different cycles. Observations only, never a diagnosis.
 */
export function findSymptomPatterns(profile: CycleProfile, minCycles = 2): SymptomPattern[] {
  if (profile.bleedingType === 'withdrawal') return [];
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

/** Add or replace the log for one date; an empty log removes that date. */
export function upsertSymptomLog(logs: CycleSymptomLog[] = [], log: CycleSymptomLog): CycleSymptomLog[] {
  const rest = logs.filter((l) => l.date !== log.date);
  const empty = !log.symptoms.length && (!log.bleeding || log.bleeding === 'none') && !log.note?.trim();
  return (empty ? rest : [log, ...rest]).sort((a, b) => b.date.localeCompare(a.date));
}
