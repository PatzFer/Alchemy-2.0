import type { BodyMeasurementEntry, ProgressLog, WellbeingState } from '../types';

export interface MeasurementInput {
  date: string;
  weightKg?: number;
  measurements: Partial<Omit<BodyMeasurementEntry, 'id' | 'date' | 'unit' | 'notes'>>;
  unit: 'cm' | 'in';
  notes?: string;
}

export const MEASUREMENT_KEYS = ['shoulder', 'bicepLeft', 'bicepRight', 'chest', 'waist', 'abdomen', 'hip', 'thighLeft', 'thighRight', 'calfLeft', 'calfRight'] as const;

/** Voegt een meting toe (ook van vroeger). Bestaat er al een meting op die dag, dan worden ze samengevoegd. */
export function addMeasurement(prev: WellbeingState, data: MeasurementInput, idSeed = Date.now()): WellbeingState {
  const history = prev.bodyMeasurementHistory || [];
  const same = history.find((h) => h.date === data.date);
  const entry: BodyMeasurementEntry = { ...(same || {}), id: same?.id || `bm-${idSeed}`, date: data.date, unit: data.unit, notes: data.notes ?? same?.notes, ...data.measurements };
  const logs = prev.progressLogs || [];
  const sameLog = logs.find((l) => l.date === data.date);
  const log: ProgressLog = {
    ...(sameLog || {}),
    id: sameLog?.id || `pl-${idSeed}`,
    date: data.date,
    weightKg: data.weightKg ?? sameLog?.weightKg,
    measurements: {
      ...(sameLog?.measurements || {}),
      ...(data.measurements.waist !== undefined ? { waistCm: data.measurements.waist } : {}),
      ...(data.measurements.hip !== undefined ? { hipsCm: data.measurements.hip } : {}),
      ...(data.measurements.chest !== undefined ? { chestCm: data.measurements.chest } : {}),
    },
    feelingNotes: data.notes ?? sameLog?.feelingNotes,
    recordedFact: `Meting op ${data.date}: ${data.weightKg ? `${data.weightKg} kg` : ''} ${data.measurements.waist ? `| taille ${data.measurements.waist} cm` : ''}`.trim(),
  };
  const isNewest = !history.some((h) => h.date > data.date);
  return {
    ...prev,
    bodyMeasurementHistory: [...history.filter((h) => h !== same), entry].sort((a, b) => a.date.localeCompare(b.date)),
    progressLogs: [...logs.filter((l) => l !== sameLog), log].sort((a, b) => a.date.localeCompare(b.date)),
    weeklyBodyCheckReminder: prev.weeklyBodyCheckReminder && isNewest
      ? { ...prev.weeklyBodyCheckReminder, lastCompletedDate: data.date, snoozedUntil: null }
      : prev.weeklyBodyCheckReminder,
  };
}

/** Maakt de cijfers van een screenshot veilig: alleen getallen tussen 10 en 250 cm, en een geldige datum. */
export function cleanMeasurementReading(raw: Record<string, unknown>, today: string): { date?: string; values: Record<string, number>; neck?: number } {
  const values: Record<string, number> = {};
  for (const k of MEASUREMENT_KEYS) {
    const v = raw[k];
    const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.').replace(/[^\d.]/g, '')) : NaN;
    if (Number.isFinite(n) && n >= 10 && n <= 250) values[k] = Math.round(n * 10) / 10;
  }
  const d = typeof raw.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.date) && raw.date <= today ? raw.date : undefined;
  const neck = typeof raw.neck === 'string' ? Number(raw.neck.replace(',', '.').replace(/[^\d.]/g, '')) : Number(raw.neck);
  return { date: d, values, neck: Number.isFinite(neck) && neck >= 10 && neck <= 80 ? neck : undefined };
}
