import type { TaskSubtask } from '../types';

/** Hoe ver een taak is, op basis van de afgevinkte stapjes. Null als er geen stapjes zijn. */
export function taskProgress(subtasks: TaskSubtask[] | undefined, taskDone = false): { done: number; total: number; percent: number } | null {
  const list = (subtasks || []).filter((s) => s && s.title?.trim());
  if (!list.length) return null;
  const done = taskDone ? list.length : list.filter((s) => s.completed).length;
  return { done, total: list.length, percent: Math.round((done / list.length) * 100) };
}
