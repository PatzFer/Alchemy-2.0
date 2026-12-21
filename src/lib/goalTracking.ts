/**
 * Doelen op één plek (Privé): één lijn van groot doel → stappen per maand → je week.
 * Alchemy volgt gewicht, beweging en stappen vanzelf waar het kan.
 */
import type { Goal, GoalAutoTrack, Milestone, MovementSession, ProgressLog, WellbeingGoal } from '../types';

export interface GoalTrackData {
  today: string; // YYYY-MM-DD
  progressLogs?: ProgressLog[];
  movement?: MovementSession[];
  stepsToday?: number;
  stepsDate?: string;
}

export interface GoalStatusLine {
  percent: number;
  line: string;
  auto: boolean;
}

const nl1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('nl-BE');

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split('-').map(Number);
  const x = new Date(y, m - 1, d + n, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};

const mondayOf = (date: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const day = new Date(y, m - 1, d, 12).getDay();
  return addDays(date, -((day + 6) % 7));
};

export const latestWeight = (logs: ProgressLog[] = []): number | undefined =>
  [...logs].filter((l) => typeof l.weightKg === 'number' && l.weightKg > 0).sort((a, b) => b.date.localeCompare(a.date))[0]?.weightKg;

const earliestWeight = (logs: ProgressLog[] = []): number | undefined =>
  [...logs].filter((l) => typeof l.weightKg === 'number' && l.weightKg > 0).sort((a, b) => a.date.localeCompare(b.date))[0]?.weightKg;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** Hoe ver een automatisch gevolgd doel is, met één zin uitleg. */
export function autoProgress(track: GoalAutoTrack, data: GoalTrackData): GoalStatusLine {
  if (track.kind === 'weight') {
    const now = latestWeight(data.progressLogs);
    if (now === undefined) return { percent: 0, line: 'Nog niet gewogen. Stap even op de weegschaal.', auto: true };
    const start = track.start ?? earliestWeight(data.progressLogs) ?? now;
    const left = Math.abs(now - track.target);
    const losing = track.target < start;
    const gaining = track.target > start;
    const reached = left < 0.05 || (losing && now <= track.target) || (gaining && now >= track.target);
    if (reached) return { percent: 100, line: `${nl1(now)} kg. Doel gehaald!`, auto: true };
    const total = Math.abs(start - track.target);
    const wrongWay = (losing && now > start) || (gaining && now < start);
    const percent = total ? clamp(wrongWay ? 0 : ((total - left) / total) * 100) : 0;
    return { percent, line: `Nu ${nl1(now)} kg · nog ${nl1(left)} kg tot ${nl1(track.target)} kg`, auto: true };
  }
  if (track.kind === 'movement') {
    const monday = mondayOf(data.today);
    const n = (data.movement || []).filter((s) => s.completed && s.date >= monday && s.date <= data.today).length;
    const target = Math.max(1, Math.round(track.target));
    return { percent: clamp((n / target) * 100), line: `${n} van ${target} keer bewogen deze week`, auto: true };
  }
  const steps = data.stepsDate === data.today ? data.stepsToday ?? 0 : 0;
  const target = Math.max(1, Math.round(track.target));
  return {
    percent: clamp((steps / target) * 100),
    line: `${steps.toLocaleString('nl-BE')} van ${target.toLocaleString('nl-BE')} stappen vandaag`,
    auto: true,
  };
}

/** Voortgang van een doel: automatisch als het kan, anders via de afgevinkte stappen. */
export function goalStatus(goal: Goal, data: GoalTrackData): GoalStatusLine {
  if (goal.autoTrack) return autoProgress(goal.autoTrack, data);
  const steps = goal.milestones || [];
  if (!steps.length) return { percent: goal.progress || 0, line: 'Nog geen stappen. Wat is de eerste kleine stap?', auto: false };
  const done = steps.filter((m) => m.completed).length;
  return { percent: clamp((done / steps.length) * 100), line: `${done} van ${steps.length} stappen gezet`, auto: false };
}

export const monthKey = (date: string) => date.slice(0, 7);

/** Stappen voor deze maand (en ouder, nog open) en voor later. */
export function splitSteps(steps: Milestone[] = [], today: string): { now: Milestone[]; later: Milestone[] } {
  const current = monthKey(today);
  return {
    now: steps.filter((m) => !m.month || m.month <= current),
    later: steps.filter((m) => m.month && m.month > current),
  };
}

export const nextMonth = (today: string) => {
  const [y, m] = today.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
};

/** De eerstvolgende open stap van deze maand: die mag in je week-terugblik. */
export function nextStepOf(goal: Goal, today: string): string | undefined {
  return splitSteps(goal.milestones, today).now.find((m) => !m.completed)?.title;
}

/** Oude gezondheidsdoelen (Gezondheid → Voortgang) worden gewone Privé-doelen. */
export function wellbeingGoalsToGoals(old: WellbeingGoal[] = [], existing: Goal[] = []): Goal[] {
  const have = new Set(existing.map((g) => g.id));
  return old
    .filter((w) => w && w.title?.trim() && !have.has(`wb-${w.id}`))
    .map((w) => {
      const extra = [w.targetMetric, w.targetValue && `doel: ${w.targetValue}`, w.currentValue && `nu: ${w.currentValue}`, w.notes].filter(Boolean).join(' · ');
      return {
        id: `wb-${w.id}`,
        title: w.title.trim(),
        description: extra,
        realm: 'personal' as const,
        timeframe: 'quarter' as const,
        targetDate: w.deadline || undefined,
        status: w.status === 'achieved' ? 'achieved' as const : w.status === 'paused' ? 'paused' as const : 'active' as const,
        progress: w.status === 'achieved' ? 100 : 0,
        connectedTaskIds: [],
        connectedProjectIds: [],
        milestones: [],
      };
    });
}
