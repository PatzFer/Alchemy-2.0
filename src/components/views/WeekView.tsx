import React from 'react';
import { CalendarDays, CheckSquare, ArrowRight, Circle, CheckCircle2 } from 'lucide-react';
import type { CalendarEvent, Task, ActiveWorldFilter } from '../../types';
import { addDays, dayLabel } from '../../lib/weekPlanner';
import { dayEntries } from '../../lib/todayPlan';
import type { WeekReview } from '../../lib/weekReview';

/** Week: je planning en je agenda samen, 7 dagen. Het plan maken gebeurt in de kaart erboven. */
interface Props {
  tasks: Task[];
  events: CalendarEvent[];
  today: string;
  activeWorld: ActiveWorldFilter;
  planCard: React.ReactNode;
  weekChoices?: WeekReview | null;
  onToggleChoice?: (index: number) => void;
  onToggleTask: (id: string) => void;
  onOpenTasks: () => void;
  onOpenCalendar: () => void;
}

const dot = (realm: string) => (realm === 'mariluna' ? 'bg-[#B07AA1]' : 'bg-[#7FA88F]');

export const WeekView: React.FC<Props> = ({ tasks, events, today, activeWorld, planCard, weekChoices, onToggleChoice, onToggleTask, onOpenTasks, onOpenCalendar }) => {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  const unplanned = tasks.filter((t) => t.status !== 'completed' && (!t.dueDate || t.dueDate < today) && (activeWorld === 'all' || t.realm === activeWorld)).length;
  return (
    <div className="mx-auto max-w-2xl space-y-4 pb-24" id="week-view">
      {planCard}

      {weekChoices && weekChoices.chosen.length > 0 && (
        <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <div className="text-sm font-semibold text-[var(--accent-secondary)]">Wat je zondag koos voor deze week</div>
          <ul className="mt-2 space-y-1">
            {weekChoices.chosen.map((c, i) => (
              <li key={i}><button type="button" onClick={() => onToggleChoice?.(i)} className="flex items-center gap-2 text-sm cursor-pointer">
                {c.done ? <CheckCircle2 size={16} className="text-[#7FA88F]" /> : <Circle size={16} className="text-[var(--text-muted)]" />}
                <span className={c.done ? 'line-through text-[var(--text-secondary)]' : ''}>{c.text}</span>
              </button></li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="text-sm font-semibold text-[var(--accent-secondary)]">Je week</div>
        <div className="mt-3 space-y-4">
          {days.map((d) => {
            const items = dayEntries(tasks, events, d, activeWorld);
            return (
              <div key={d} className="week-day">
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{dayLabel(d, today)}</h4>
                {items.length === 0 ? <p className="mt-1 text-xs text-[var(--text-muted)]">Vrij</p> : (
                  <ul className="mt-1 space-y-1">
                    {items.map((i) => (
                      <li key={i.id} className="flex items-center gap-2 text-sm">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dot(i.realm)}`} />
                        <span className="w-11 shrink-0 font-mono text-xs text-[var(--text-secondary)]">{i.time || '—'}</span>
                        {i.kind === 'taak'
                          ? <button type="button" onClick={() => onToggleTask(i.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"><Circle size={15} className="shrink-0 text-[var(--text-muted)]" /><span className="truncate">{i.title}</span></button>
                          : <span className="flex min-w-0 flex-1 items-center gap-2"><CalendarDays size={15} className="shrink-0 text-[var(--text-muted)]" /><span className="truncate">{i.title}</span></span>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        {unplanned > 0 && <p className="mt-4 text-xs text-[var(--text-muted)]">{unplanned} {unplanned === 1 ? 'taak heeft' : 'taken hebben'} nog geen dag. Met "Maak mijn plan" krijgen ze er een.</p>}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" id="week-open-tasks" onClick={onOpenTasks} className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-3 text-sm cursor-pointer"><span className="flex items-center gap-2"><CheckSquare size={16} />Alle taken</span><ArrowRight size={14} /></button>
        <button type="button" id="week-open-calendar" onClick={onOpenCalendar} className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-1)] px-4 py-3 text-sm cursor-pointer"><span className="flex items-center gap-2"><CalendarDays size={16} />Agenda</span><ArrowRight size={14} /></button>
      </div>
    </div>
  );
};
