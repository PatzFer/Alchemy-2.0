import React, { useState } from 'react';
import { CalendarCheck, Check, X } from 'lucide-react';
import type { CalendarEvent, Project, Task, ActiveWorldFilter } from '../types';
import type { WorkSchedule } from '../lib/dayGuard';
import { planWeek, dayLabel, type PlanItem } from '../lib/weekPlanner';

interface Props {
  tasks: Task[];
  projects: Project[];
  events: CalendarEvent[];
  schedule: WorkSchedule;
  activeWorld: ActiveWorldFilter;
  today: string;
  onApply: (items: PlanItem[]) => void;
  /** Plan meteen klaarzetten (Week-scherm): jij zegt alleen ok. */
  autoPlan?: boolean;
}

/** "Plan mijn week": de app verdeelt je open taken over de week. Jij zegt alleen ja. */
export const WeekPlanCard: React.FC<Props> = ({ tasks, projects, events, schedule, activeWorld, today, onApply, autoPlan }) => {
  const visibleTasks = tasks.filter((t) => activeWorld === 'all' || t.realm === activeWorld);
  const [plan, setPlan] = useState<{ items: PlanItem[]; leftOver: number } | null>(() => {
    if (!autoPlan) return null;
    const r = planWeek({ tasks: visibleTasks, projects, events, schedule, startDate: today, nowHour: new Date().getHours() });
    return r.items.length ? { items: r.items, leftOver: r.leftOver.length } : null;
  });
  const [done, setDone] = useState<string | null>(null);

  const makePlan = () => {
    const r = planWeek({ tasks: visibleTasks, projects, events, schedule, startDate: today, nowHour: new Date().getHours() });
    setPlan({ items: r.items, leftOver: r.leftOver.length });
    setDone(null);
  };
  const days: string[] = plan ? Array.from(new Set<string>(plan.items.map((i) => i.date))) : [];

  return (
    <section id="week-plan" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><CalendarCheck size={17} />Plan mijn week</div>
        {!plan && <button type="button" id="week-plan-make" onClick={makePlan} className="rounded-full bg-[var(--accent-secondary)] px-4 py-1.5 text-xs font-semibold text-[#1E1B1F] cursor-pointer">Maak mijn plan</button>}
      </div>
      {!plan && (
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          {done ?? 'De app verdeelt je open taken over de komende 7 dagen: rond je werk en je agenda, niet op zondag, en nooit te veel op één dag. Jij kijkt en zegt ja.'}
        </p>
      )}
      {plan && (
        <div className="mt-3 space-y-3">
          {plan.items.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)]">Er staat niets open om te plannen. Rustige week!</p>
          ) : (
            days.map((d) => (
              <div key={d}>
                <h4 className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">{dayLabel(d, today)}</h4>
                <ul className="mt-1 space-y-1">
                  {plan.items.filter((i) => i.date === d).map((i) => (
                    <li key={i.taskId} className="week-plan-item flex items-center gap-2 text-sm">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${i.realm === 'mariluna' ? 'bg-[#B07AA1]' : 'bg-[#7FA88F]'}`} title={i.realm === 'mariluna' ? 'Mariluna' : 'Privé'} />
                      <span className="w-11 shrink-0 font-mono text-xs text-[var(--text-secondary)]">{i.time}</span>
                      <span className="min-w-0 flex-1 truncate">{i.title}</span>
                      <span className="shrink-0 text-[11px] text-[var(--text-muted)]">{i.minutes} min</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))
          )}
          {plan.leftOver > 0 && <p className="text-xs text-[var(--text-muted)]">{plan.leftOver} {plan.leftOver === 1 ? 'taak past' : 'taken passen'} deze week niet meer. Die blijven gewoon in je takenlijst staan, dat is oké.</p>}
          <div className="flex gap-2 pt-1">
            {plan.items.length > 0 && (
              <button type="button" id="week-plan-apply" onClick={() => { onApply(plan.items); setDone(`✓ ${plan.items.length} taken staan ingepland. Je ziet ze elke dag hier op Vandaag.`); setPlan(null); }} className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-secondary)] px-4 py-1.5 text-xs font-semibold text-[#1E1B1F] cursor-pointer">
                <Check size={14} /> Goed zo, zet het erin
              </button>
            )}
            <button type="button" onClick={() => setPlan(null)} className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-4 py-1.5 text-xs text-[var(--text-secondary)] cursor-pointer"><X size={14} /> Laat maar</button>
          </div>
        </div>
      )}
    </section>
  );
};
