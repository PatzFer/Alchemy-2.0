/**
 * Health Connect → Alchemy.
 * Het telefoon-appje stuurt kleine, nette records. Deze file controleert ze (server én app)
 * en zet ze om naar wat Alchemy al kent: voortgang (gewicht/samenstelling), beweging en stappen.
 */
import type { MovementActivityType, MovementSession, ProgressLog } from '../types';
import { mergeRenphoProgressLogs } from './renphoCsv';

export type HcBodyRecord = {
  kind: 'body';
  key: string;
  time: string;
  date: string;
  weightKg?: number;
  bodyFatPercentage?: number;
  bmrKcal?: number;
  bodyWaterKg?: number;
  leanMassKg?: number;
  boneMassKg?: number;
  source?: string;
};

export type HcStepsRecord = { kind: 'steps'; key: string; date: string; count: number; source?: string };

export type HcExerciseRecord = {
  kind: 'exercise';
  key: string;
  date: string;
  start: string;
  end: string;
  durationMins: number;
  activity: string;
  title?: string;
  source?: string;
};

export type HcRecord = HcBodyRecord | HcStepsRecord | HcExerciseRecord;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const KEY = /^[A-Za-z0-9:._\-]{3,160}$/;

function isDate(v: unknown): v is string {
  return typeof v === 'string' && DATE.test(v) && Number.isFinite(Date.parse(v));
}
function isTime(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v));
}
function inRange(v: unknown, min: number, max: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : undefined;
}
function shortText(v: unknown, max = 80): string | undefined {
  return typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;
}

/** Controleert één record van de telefoon. Onbekend of onmogelijk → null. */
export function normalizeHcRecord(raw: unknown): HcRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || !KEY.test(r.key) || !isDate(r.date)) return null;
  const source = shortText(r.source, 100);

  if (r.kind === 'body') {
    if (!isTime(r.time)) return null;
    const rec: HcBodyRecord = {
      kind: 'body',
      key: r.key,
      time: r.time,
      date: r.date,
      weightKg: inRange(r.weightKg, 30, 250),
      bodyFatPercentage: inRange(r.bodyFatPercentage, 3, 70),
      bmrKcal: inRange(r.bmrKcal, 800, 3500),
      bodyWaterKg: inRange(r.bodyWaterKg, 10, 100),
      leanMassKg: inRange(r.leanMassKg, 15, 150),
      boneMassKg: inRange(r.boneMassKg, 0.5, 10),
      source,
    };
    if (rec.bmrKcal !== undefined) rec.bmrKcal = Math.round(rec.bmrKcal);
    const hasValue = [rec.weightKg, rec.bodyFatPercentage, rec.bmrKcal, rec.bodyWaterKg, rec.leanMassKg, rec.boneMassKg].some((v) => v !== undefined);
    return hasValue ? rec : null;
  }

  if (r.kind === 'steps') {
    const count = typeof r.count === 'number' && Number.isFinite(r.count) && r.count >= 0 && r.count <= 150_000 ? Math.round(r.count) : undefined;
    return count === undefined ? null : { kind: 'steps', key: r.key, date: r.date, count, source };
  }

  if (r.kind === 'exercise') {
    if (!isTime(r.start) || !isTime(r.end)) return null;
    const durationMins = typeof r.durationMins === 'number' && r.durationMins >= 1 && r.durationMins <= 24 * 60 ? Math.round(r.durationMins) : undefined;
    const activity = shortText(r.activity, 40);
    if (!durationMins || !activity) return null;
    return { kind: 'exercise', key: r.key, date: r.date, start: r.start, end: r.end, durationMins, activity: activity.toLowerCase(), title: shortText(r.title), source };
  }
  return null;
}

/** Health Connect-activiteit → Alchemy-type. */
export function mapActivity(activity: string): { type: MovementSession['type']; activityType: MovementActivityType; title: string } {
  const a = activity.toLowerCase();
  if (/walk|hik/.test(a)) return { type: 'walking', activityType: 'walking', title: a.includes('hik') ? 'Wandeltocht' : 'Wandelen' };
  if (/swim/.test(a)) return { type: 'cardio', activityType: 'swimming', title: 'Zwemmen' };
  if (/paddl|kayak|canoe|rowing/.test(a)) return { type: 'cardio', activityType: 'paddling', title: 'Peddelen' };
  if (/pilates/.test(a)) return { type: 'pilates', activityType: 'pilates', title: 'Pilates' };
  if (/yoga/.test(a)) return { type: 'yoga_stretch', activityType: 'yoga', title: 'Yoga' };
  if (/stretch/.test(a)) return { type: 'yoga_stretch', activityType: 'yoga_stretch', title: 'Stretchen' };
  if (/strength|weight|calisthenic|crossfit|hiit/.test(a)) return { type: 'strength', activityType: 'strength', title: 'Krachttraining' };
  if (/danc/.test(a)) return { type: 'dance', activityType: 'dance', title: 'Dansen' };
  if (/breath|meditat/.test(a)) return { type: 'breathwork_restore', activityType: 'breathwork_restore', title: 'Ademwerk' };
  if (/run|bik|cycl|elliptical|stair|cardio|tennis|badminton|sport/.test(a)) return { type: 'cardio', activityType: 'cardio', title: a.includes('bik') || a.includes('cycl') ? 'Fietsen' : a.includes('run') ? 'Lopen' : 'Cardio' };
  return { type: 'cardio', activityType: 'other', title: 'Beweging' };
}

/** Korte bewegingen (bv. automatisch herkend stukje wandelen) tellen we niet als sessie. */
export const MIN_EXERCISE_MINUTES = 10;

/** Stappen als beweging: vanaf zoveel stappen telt de dag als een wandeling. */
export const STEPS_MIN_FOR_MOVEMENT = 1000;
/** Ongeveer zoveel stappen per minuut wandelen. */
export const STEPS_PER_MINUTE = 100;
/** Meer dan 3 uur wandelen tellen we niet uit stappen. */
export const STEPS_MAX_MINUTES = 180;

export const stepsSessionId = (date: string) => `steps-${date}`;

/** Zet de stappen van één dag om in (of werk bij) één 'Wandelen (x stappen)'. Nooit dubbel, nooit minder. */
export function upsertStepsSession(history: MovementSession[], date: string, count: number): MovementSession[] {
  const out = [...history];
  const id = stepsSessionId(date);
  const idx = out.findIndex((m) => m.id === id);
  const best = Math.max(count, idx >= 0 ? out[idx].stepsCount ?? 0 : 0);
  // Een echte wandeling van die dag zit al in je stappen: die minuten niet dubbel tellen.
  const walked = out
    .filter((m) => m.id !== id && m.completed && m.date === date && (m.activityType ?? m.type) === 'walking')
    .reduce((sum, m) => sum + (m.actualDurationMins ?? m.durationMins ?? m.plannedDurationMins ?? 0), 0);
  const mins = Math.min(STEPS_MAX_MINUTES, Math.round(best / STEPS_PER_MINUTE)) - walked;
  const session = best >= STEPS_MIN_FOR_MOVEMENT && mins >= MIN_EXERCISE_MINUTES ? stepsSession(date, best, mins) : null;
  if (idx >= 0) {
    if (!session) out.splice(idx, 1);
    else if (out[idx].stepsCount === session.stepsCount && out[idx].actualDurationMins === session.actualDurationMins) return history;
    else out[idx] = session;
  } else if (session) out.push(session);
  else return history;
  return out;
}

function stepsSession(date: string, count: number, mins: number): MovementSession {
  return {
    id: stepsSessionId(date),
    date,
    title: `Wandelen (${count.toLocaleString('nl-BE')} stappen)`,
    type: 'walking',
    activityType: 'walking',
    plannedDurationMins: mins,
    actualDurationMins: mins,
    durationMins: mins,
    intensity: 'gentle',
    completed: true,
    exercises: [],
    stepsCount: count,
    notes: 'Automatisch uit je stappen (±100 stappen per minuut)',
  };
}

export interface HcApplyInput {
  progressLogs: ProgressLog[];
  movementHistory: MovementSession[];
  today: string;
}

export interface HcApplyResult {
  progressLogs: ProgressLog[];
  movementHistory: MovementSession[];
  todaySteps?: number;
  /** Stappen per dag (alle aantallen, ook onder 1000). */
  stepsByDate: Record<string, number>;
  summary: { weighIns: number; sessions: number; stepsDays: number };
}

/** Zet records om. Herhaald toepassen geeft hetzelfde resultaat (geen dubbels). */
export function applyHcRecords(input: HcApplyInput, records: HcRecord[]): HcApplyResult {
  // Lichaam: per dag de laatste meting, met de andere waarden van die dag aangevuld.
  const bodyByDate = new Map<string, HcBodyRecord>();
  for (const r of records.filter((x): x is HcBodyRecord => x.kind === 'body').sort((a, b) => a.time.localeCompare(b.time))) {
    const prev = bodyByDate.get(r.date);
    bodyByDate.set(r.date, prev ? { ...prev, ...Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined)) } as HcBodyRecord : r);
  }
  const bodyLogs: ProgressLog[] = [...bodyByDate.values()].map((b) => {
    const hydration = b.bodyWaterKg && b.weightKg ? Math.round((b.bodyWaterKg / b.weightKg) * 1000) / 10 : undefined;
    return {
      id: `hc-${b.date}`,
      date: b.date,
      weightKg: b.weightKg,
      composition: {
        ...(b.bodyFatPercentage !== undefined ? { bodyFatPercentage: b.bodyFatPercentage } : {}),
        ...(hydration !== undefined && hydration >= 30 && hydration <= 80 ? { hydrationPercentage: hydration } : {}),
        ...(b.bmrKcal !== undefined ? { bmrKcal: b.bmrKcal } : {}),
      },
      recordedFact: 'Automatisch via Health Connect',
    };
  });
  const progressLogs = bodyLogs.length ? mergeRenphoProgressLogs(input.progressLogs, bodyLogs) : input.progressLogs;

  // Beweging: geen dubbels met wat al bestaat (zelfde id, of zelfde dag + soort + ongeveer even lang).
  const movementHistory = [...input.movementHistory];
  let sessions = 0;
  for (const e of records.filter((x): x is HcExerciseRecord => x.kind === 'exercise')) {
    if (e.durationMins < MIN_EXERCISE_MINUTES) continue;
    const id = `hc-${e.key}`;
    const mapped = mapActivity(e.activity);
    const duplicate = movementHistory.some(
      (s) => s.id === id || (s.date === e.date && (s.activityType ?? s.type) === mapped.activityType && Math.abs((s.actualDurationMins ?? s.durationMins ?? s.plannedDurationMins) - e.durationMins) <= 10),
    );
    if (duplicate) continue;
    movementHistory.push({
      id,
      date: e.date,
      title: e.title || mapped.title,
      type: mapped.type,
      activityType: mapped.activityType,
      plannedDurationMins: e.durationMins,
      actualDurationMins: e.durationMins,
      durationMins: e.durationMins,
      intensity: 'moderate',
      completed: true,
      exercises: [],
      notes: 'Automatisch via Health Connect',
    });
    sessions += 1;
  }
  const steps = records.filter((x): x is HcStepsRecord => x.kind === 'steps');

  // Stappen tellen als beweging: per dag één 'Wandelen (stappen)', ±100 stappen per minuut.
  const stepsByDate = new Map<string, number>();
  for (const r of steps) stepsByDate.set(r.date, Math.max(stepsByDate.get(r.date) ?? 0, r.count));
  let merged = movementHistory;
  for (const [date, count] of stepsByDate) merged = upsertStepsSession(merged, date, count);
  movementHistory.splice(0, movementHistory.length, ...merged);
  movementHistory.sort((a, b) => a.date.localeCompare(b.date));

  const todayRecord = steps.filter((s) => s.date === input.today).sort((a, b) => b.count - a.count)[0];

  return {
    progressLogs,
    movementHistory,
    todaySteps: todayRecord?.count,
    stepsByDate: Object.fromEntries(stepsByDate),
    summary: { weighIns: bodyLogs.length, sessions, stepsDays: new Set(steps.map((s) => s.date)).size },
  };
}

/** Koppelcode: 8 tekens zonder verwarrende letters (geen 0/O, 1/I/L). */
export const PAIR_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function normalizePairCode(input: unknown): string | null {
  if (typeof input !== 'string') return null;
  const clean = input.toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length !== 8 || [...clean].some((c) => !PAIR_ALPHABET.includes(c))) return null;
  return clean;
}

export function formatPairCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Voeg stappen per dag samen (het hoogste aantal wint) en hou de laatste 60 dagen. */
export function mergeStepsLog(log: Record<string, number> | undefined, add: Record<string, number>, today: string): Record<string, number> {
  const out: Record<string, number> = { ...(log || {}) };
  for (const [date, count] of Object.entries(add)) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(count) && count >= 0) out[date] = Math.max(out[date] ?? 0, Math.round(count));
  }
  const cutoff = new Date(Date.parse(today + 'T00:00:00Z') - 60 * 86_400_000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(out).filter(([d]) => d >= cutoff).sort(([a], [b]) => a.localeCompare(b)));
}
