/**
 * Weegschaal (Renpho): een meting uit een screenshot of zelf ingetypt veilig maken,
 * en een kort, vriendelijk overzicht van je laatste metingen.
 */
import type { ProgressLog } from '../types';

export interface ScaleReading {
  date: string;
  weightKg?: number;
  bodyFatPercentage?: number;
  muscleMassPercentage?: number;
  hydrationPercentage?: number;
  visceralFat?: number;
  bmrKcal?: number;
}

export const SCALE_FIELDS: { key: keyof Omit<ScaleReading, 'date'>; label: string; unit: string; min: number; max: number; step: number }[] = [
  { key: 'weightKg', label: 'Gewicht', unit: 'kg', min: 30, max: 250, step: 0.1 },
  { key: 'bodyFatPercentage', label: 'Vetpercentage', unit: '%', min: 3, max: 70, step: 0.1 },
  { key: 'muscleMassPercentage', label: 'Spieren (skeletspier)', unit: '%', min: 10, max: 70, step: 0.1 },
  { key: 'hydrationPercentage', label: 'Vocht', unit: '%', min: 30, max: 80, step: 0.1 },
  { key: 'visceralFat', label: 'Buikvet (visceraal)', unit: '', min: 1, max: 30, step: 1 },
  { key: 'bmrKcal', label: 'Ruststofwisseling', unit: 'kcal', min: 800, max: 3500, step: 1 },
];

function num(value: unknown): number | undefined {
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.trim().replace(',', '.').replace(/[^\d.]/g, ''));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
}

function isIsoDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
}

/**
 * Maakt een (AI- of formulier-)meting veilig: onmogelijke waarden vallen weg.
 * Ponden worden kilo's. Een datum in de toekomst of onleesbaar wordt vandaag.
 */
export function cleanScaleReading(raw: unknown, today: string): ScaleReading | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const reading: ScaleReading = { date: isIsoDate(r.date) && r.date <= today ? r.date : today };
  let weight = num(r.weightKg ?? r.weight);
  if (weight !== undefined && (r.weightUnit === 'lb' || r.weightUnit === 'lbs')) weight = weight * 0.45359237;
  const values: Record<string, number | undefined> = {
    weightKg: weight,
    bodyFatPercentage: num(r.bodyFatPercentage),
    muscleMassPercentage: num(r.muscleMassPercentage),
    hydrationPercentage: num(r.hydrationPercentage),
    visceralFat: num(r.visceralFat),
    bmrKcal: num(r.bmrKcal),
  };
  for (const field of SCALE_FIELDS) {
    const v = values[field.key];
    if (v === undefined || v < field.min || v > field.max) continue;
    reading[field.key] = field.step >= 1 ? Math.round(v) : Math.round(v * 10) / 10;
  }
  const hasAny = SCALE_FIELDS.some((f) => reading[f.key] !== undefined);
  return hasAny ? reading : null;
}

export function readingToProgressLog(reading: ScaleReading, source: 'screenshot' | 'manual'): ProgressLog {
  return {
    id: `scale-${reading.date}`,
    date: reading.date,
    weightKg: reading.weightKg,
    composition: {
      ...(reading.bodyFatPercentage !== undefined ? { bodyFatPercentage: reading.bodyFatPercentage } : {}),
      ...(reading.muscleMassPercentage !== undefined ? { muscleMassPercentage: reading.muscleMassPercentage } : {}),
      ...(reading.hydrationPercentage !== undefined ? { hydrationPercentage: reading.hydrationPercentage } : {}),
      ...(reading.visceralFat !== undefined ? { visceralFat: reading.visceralFat } : {}),
      ...(reading.bmrKcal !== undefined ? { bmrKcal: reading.bmrKcal } : {}),
    },
    recordedFact: source === 'screenshot' ? 'Van een Renpho-screenshot' : 'Zelf ingetypt',
  };
}

export interface ImportSummary {
  total: number;
  newCount: number;
  updatedCount: number;
  from?: string;
  to?: string;
}

/** Wat verandert er als je dit bestand importeert? */
export function importSummary(existing: ProgressLog[], incoming: ProgressLog[]): ImportSummary {
  const known = new Map(existing.map((l) => [l.date, l]));
  let newCount = 0;
  let updatedCount = 0;
  for (const log of incoming) {
    const old = known.get(log.date);
    if (!old) newCount += 1;
    else if (old.weightKg !== log.weightKg || JSON.stringify(old.composition ?? {}) !== JSON.stringify({ ...(old.composition ?? {}), ...(log.composition ?? {}) })) updatedCount += 1;
  }
  const dates = incoming.map((l) => l.date).sort();
  return { total: incoming.length, newCount, updatedCount, from: dates[0], to: dates[dates.length - 1] };
}

export interface ScaleOverview {
  latest?: ProgressLog;
  previous?: ProgressLog;
  deltaKg?: number;
  daysSince?: number;
  line: string;
}

const fmt = (n: number) => n.toFixed(1).replace('.', ',');

/** Kort overzicht in gewone taal, zonder oordeel. */
export function scaleOverview(logs: ProgressLog[] = [], today: string): ScaleOverview {
  const withWeight = logs.filter((l) => typeof l.weightKg === 'number').sort((a, b) => a.date.localeCompare(b.date));
  const latest = withWeight[withWeight.length - 1];
  const previous = withWeight[withWeight.length - 2];
  if (!latest) return { line: 'Nog geen weging. Stap op je Renpho en zet hier een screenshot, dan doe ik de rest.' };
  const daysSince = Math.round((Date.parse(today) - Date.parse(latest.date)) / 86_400_000);
  const deltaKg = previous ? Math.round((latest.weightKg! - previous.weightKg!) * 10) / 10 : undefined;
  let change = '';
  if (deltaKg !== undefined) {
    change = deltaKg === 0 ? ' Zelfde als vorige keer.' : ` ${deltaKg > 0 ? '+' : '−'}${fmt(Math.abs(deltaKg))} kg sinds vorige keer.`;
  }
  const when = daysSince <= 0 ? 'vandaag' : daysSince === 1 ? 'gisteren' : `${daysSince} dagen geleden`;
  const nudge = daysSince >= 10 ? ' Even geleden: zin om nog eens op de weegschaal te stappen?' : '';
  return { latest, previous, deltaKg, daysSince, line: `Laatst gewogen ${when}: ${fmt(latest.weightKg!)} kg.${change}${nudge}` };
}
