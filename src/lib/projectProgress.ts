import type { Project, Task } from '../types';

export interface ProjectProgress {
  done: number;
  total: number;
  percent: number;
  /** Eerste open stap, de oudste eerst. */
  nextStep?: Task;
}

/** Stappen van een project zijn zijn taken; voortgang = afgevinkt / totaal. */
export function projectProgress(project: Project, tasks: Task[]): ProjectProgress {
  const steps = tasks.filter((t) => t.projectId === project.id || project.taskIds?.includes(t.id));
  const done = steps.filter((t) => t.status === 'completed').length;
  const open = steps
    .filter((t) => t.status !== 'completed')
    .sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  return {
    done,
    total: steps.length,
    percent: steps.length ? Math.round((done / steps.length) * 100) : 0,
    nextStep: open[0],
  };
}

/** Projecten waar je echt mee bezig bent: niet gepauzeerd, afgerond of gearchiveerd. */
export function projectsInProgress(projects: Project[]): Project[] {
  const order: Record<string, number> = { active: 0, planning: 1, idea: 2 };
  return projects
    .filter((p) => p.realm === 'mariluna' && p.status in order)
    .sort((a, b) => order[a.status] - order[b.status] || String(a.deadline || '9999').localeCompare(String(b.deadline || '9999')));
}

/** "nog 10 weken", "nog 3 dagen", "vandaag", "2 dagen te laat". */
export function deadlineLabel(deadline: string | undefined, today: string): string {
  if (!deadline) return '';
  const days = Math.round((Date.parse(deadline) - Date.parse(today)) / 86_400_000);
  if (!Number.isFinite(days)) return '';
  if (days < 0) return `${-days} ${days === -1 ? 'dag' : 'dagen'} te laat`;
  if (days === 0) return 'vandaag';
  if (days < 21) return `nog ${days} ${days === 1 ? 'dag' : 'dagen'}`;
  return `nog ${Math.floor(days / 7)} weken`;
}
