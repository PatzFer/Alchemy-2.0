import type { Idea } from '../types';

export const MAX_WEEK_FOCUS = 3;

const CLOSED_STATUSES = new Set(['archived', 'converted', 'converted_to_project']);

/** ISO-8601 week key in local time, e.g. '2026-W51'. */
export function getIsoWeekKey(date: Date = new Date()): string {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day + 3); // Thursday of this week decides the year
  const isoYear = d.getFullYear();
  const firstThursday = new Date(isoYear, 0, 4);
  const firstDay = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - firstDay + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 24 * 3600 * 1000));
  return `${isoYear}-W${String(week).padStart(2, '0')}`;
}

export function getWeekNumber(weekKey: string): number {
  return Number(weekKey.split('-W')[1]) || 0;
}

export function isOpenIdea(idea: Idea): boolean {
  return !CLOSED_STATUSES.has(idea.status);
}

/** Open Mariluna ideas chosen for the given week (max 3 shown). */
export function getWeekFocusIdeas(ideas: Idea[], weekKey: string): Idea[] {
  return ideas
    .filter((i) => i.realm === 'mariluna' && isOpenIdea(i) && i.weekFocus === weekKey)
    .slice(0, MAX_WEEK_FOCUS);
}

/** Open Mariluna ideas that can still be chosen this week. */
export function getWeekFocusCandidates(ideas: Idea[], weekKey: string): Idea[] {
  return ideas.filter((i) => i.realm === 'mariluna' && isOpenIdea(i) && i.weekFocus !== weekKey);
}

export function canAddWeekFocus(ideas: Idea[], weekKey: string): boolean {
  return getWeekFocusIdeas(ideas, weekKey).length < MAX_WEEK_FOCUS;
}
