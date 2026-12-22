import React, { useState } from 'react';
import { Briefcase, Circle, Eye, EyeOff, Plus, Calendar } from 'lucide-react';
import type { Project, Task } from '../../types';
import { projectProgress, projectsInProgress, deadlineLabel } from '../../lib/projectProgress';

interface Props {
  projects: Project[];
  tasks: Task[];
  onSaveTask?: (task: Partial<Task>) => void;
  onSaveProject?: (project: Partial<Project>) => void;
  onToggleTask?: (taskId: string) => void;
}

const HIDE_KEY = 'alchemy_hide_progress_bars';
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Bovenaan 'Nu bezig': per project hoe ver je bent en wat de volgende stap is. */
export const MarilunaNowCard: React.FC<Props> = ({ projects, tasks, onSaveTask, onSaveProject, onToggleTask }) => {
  const [hideBars, setHideBars] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === '1'; } catch { return false; } });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const list = projectsInProgress(projects);
  const now = today();

  const toggleBars = () => {
    const next = !hideBars;
    setHideBars(next);
    try { localStorage.setItem(HIDE_KEY, next ? '1' : '0'); } catch { /* geen opslag: alleen voor nu */ }
  };

  const addStep = (proj: Project) => {
    const title = (drafts[proj.id] || '').trim().slice(0, 160);
    if (!title || !onSaveTask) return;
    const id = 't-' + Date.now();
    onSaveTask({
      id, title, description: '', realm: 'mariluna', category: 'project', projectId: proj.id, goalId: proj.goalId,
      priority: 'medium', dueDate: '', estimatedDuration: 30, recurring: 'none', status: 'todo', subtasks: [], createdAt: new Date().toISOString(),
    });
    onSaveProject?.({ id: proj.id, taskIds: Array.from(new Set([...(proj.taskIds || []), id])) });
    setDrafts((d) => ({ ...d, [proj.id]: '' }));
  };

  return (
    <section id="mariluna-now-card" className="rounded-2xl border border-[var(--accent-secondary)]/50 bg-[var(--surface-1)] p-4 sm:p-5 space-y-4 shadow-xs">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[var(--accent-secondary)]" />
          <h3 className="font-serif text-base text-[var(--text-primary)] font-medium">Waar ben ik mee bezig?</h3>
        </div>
        {list.length > 0 && (
          <button type="button" id="toggle-progress-bars" onClick={toggleBars} className="flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
            {hideBars ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {hideBars ? 'Toon voortgang' : 'Verberg voortgang'}
          </button>
        )}
      </div>

      {list.length === 0 ? (
        <p className="text-xs text-[var(--text-secondary)]">Nog niets. Maak hieronder een project, of zet een idee uit je braindump om in een project.</p>
      ) : (
        <ul className="space-y-4">
          {list.map((proj) => {
            const pr = projectProgress(proj, tasks);
            const when = deadlineLabel(proj.deadline, now);
            return (
              <li key={proj.id} className="now-project rounded-xl bg-[var(--surface-2)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-sm font-medium text-[var(--text-primary)]">{proj.title}</span>
                  {when && (
                    <span className={`flex items-center gap-1 text-[11px] shrink-0 ${when.includes('te laat') ? 'text-[#C77B64]' : 'text-[var(--accent-secondary)]'}`}>
                      <Calendar className="w-3 h-3" /> {when}
                    </span>
                  )}
                </div>

                {!hideBars && (
                  pr.total > 0 ? (
                    <div className="space-y-1">
                      <div className="flex justify-between text-[11px] text-[var(--text-secondary)]">
                        <span>{pr.done} van {pr.total} stappen klaar</span>
                        <span className="now-percent font-semibold text-[var(--text-primary)]">{pr.percent}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--surface-1)] overflow-hidden" role="progressbar" aria-valuenow={pr.percent} aria-valuemin={0} aria-valuemax={100}>
                        <div className="h-full rounded-full bg-[var(--accent-secondary)] transition-all" style={{ width: `${pr.percent}%` }} />
                      </div>
                    </div>
                  ) : (
                    <p className="text-[11px] text-[var(--text-secondary)]">Nog geen stappen. Zet hieronder je eerste stap, dan zie je hoe ver je staat.</p>
                  )
                )}

                {pr.nextStep ? (
                  <button type="button" onClick={() => onToggleTask?.(pr.nextStep!.id)} className="now-next-step w-full flex items-center gap-2 text-left text-xs text-[var(--text-primary)] cursor-pointer group">
                    <Circle className="w-4 h-4 text-[var(--accent-secondary)] shrink-0 group-hover:fill-[var(--accent-secondary)]/30" />
                    <span><span className="text-[var(--text-secondary)]">Volgende stap: </span>{pr.nextStep.title}</span>
                  </button>
                ) : pr.total > 0 ? (
                  <p className="text-xs text-[#7FA88F]">Alle stappen klaar. Wat is de volgende?</p>
                ) : null}

                <form onSubmit={(e) => { e.preventDefault(); addStep(proj); }} className="flex gap-2">
                  <input
                    value={drafts[proj.id] || ''}
                    onChange={(e) => setDrafts((d) => ({ ...d, [proj.id]: e.target.value }))}
                    placeholder="Stap toevoegen…"
                    className="now-step-input flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                  <button type="submit" disabled={!(drafts[proj.id] || '').trim()} title="Stap toevoegen" className="rounded-lg border border-[var(--border-subtle)] px-2.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40 cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
