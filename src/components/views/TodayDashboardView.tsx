import React from 'react';
import { CalendarDays, CheckCircle2, Circle, Clock, ArrowRight, Sparkles, Target } from 'lucide-react';
import { Task, CalendarEvent, ActiveWorldFilter, Idea, CycleProfile, EnergyLevel } from '../../types';
import { ENERGY_OPTIONS, isLowEnergy } from '../../lib/energyCheckIn';
import { getMoonPhase } from '../../lib/moonPhase';
import { calculateCycleStatus, hasValidCycleAnchor, PHASE_DETAILS, getMarilunaCycleHint } from '../../lib/cycleUtils';
import { usesCyclePhases, daysSinceLastBleeding } from '../../lib/cycleInsights';
import { getIsoWeekKey, getWeekFocusIdeas, getWeekNumber } from '../../lib/weekFocus';
import { groupTasksForToday } from '../../lib/todayDashboardModel';
import { calculateBusyMinutes } from '../../lib/scheduleCapacity';

interface TodayDashboardViewProps {
  tasks: Task[];
  events: CalendarEvent[];
  activeWorld: ActiveWorldFilter;
  onToggleTask: (id: string) => void;
  onOpenTasks: () => void;
  onOpenCalendar: () => void;
  onOpenJarvis: () => void;
  ideas?: Idea[];
  onOpenMariluna?: () => void;
  cycleProfile?: CycleProfile;
  onOpenCycle?: () => void;
  /** "Wat nu?": Jarvis names one next step within one world. */
  onAskWatNu?: (world: 'personal' | 'mariluna') => void;
  /** One-tap energy check-in (Privé data). */
  todayEnergy?: EnergyLevel;
  onSetEnergy?: (energy: EnergyLevel) => void;
  /** Move a task to tomorrow: nothing is ever "late", it simply moves. */
  onPostponeTasks?: (ids: string[]) => void;
  lang?: 'nl' | 'en';
}

const localDate = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

export const TodayDashboardView: React.FC<TodayDashboardViewProps> = ({
  tasks, events, activeWorld, onToggleTask, onOpenTasks, onOpenCalendar, onOpenJarvis, ideas = [], onOpenMariluna, cycleProfile, onOpenCycle, onAskWatNu, todayEnergy, onSetEnergy, onPostponeTasks, lang = 'nl'
}) => {
  const moon = getMoonPhase();
  const todayStr = localDate();
  // Cycle stays private: in the Mariluna world only the opt-in phase hint is shown.
  const cycleLine = (() => {
    if (!cycleProfile) return null;
    if (activeWorld === 'mariluna') {
      const hint = getMarilunaCycleHint(cycleProfile, todayStr);
      return hint ? `${hint.title} · ${hint.focus}` : null;
    }
    if (!cycleProfile.trackingEnabled || !hasValidCycleAnchor(cycleProfile, todayStr)) return null;
    const st = calculateCycleStatus(cycleProfile, todayStr);
    if (!usesCyclePhases(cycleProfile)) {
      const since = daysSinceLastBleeding(cycleProfile, todayStr);
      return since ? `dag ${since} sinds je laatste bloeding · geen vaste fases, je lijf beslist` : null;
    }
    const d = PHASE_DETAILS[st.activePhase];
    return `${d.title} · dag ${st.cycleDay} · ${d.suggestedFocus}`;
  })();
  const weekKey = getIsoWeekKey();
  const weekFocus = activeWorld === 'personal' ? [] : getWeekFocusIdeas(ideas, weekKey);
  const nl = lang === 'nl';
  const today = localDate();
  const visible = (realm?: string) => activeWorld === 'all' || realm === activeWorld;
  const taskGroups = groupTasksForToday(tasks, today, activeWorld);
  const todayTasks = [...taskGroups.overdue, ...taskGroups.dueToday];
  const overdueCount = taskGroups.overdue.length;
  const todayEvents = events.filter(e => e.date === today && visible(e.realm)).sort((a,b) => a.startTime.localeCompare(b.startTime));
  const estimatedTaskMinutes = taskGroups.dueToday.reduce((total, task) => total + (task.estimatedDuration || 30), 0);
  const scheduledMinutes = calculateBusyMinutes(todayEvents);
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    if (hours && remainder) return `${hours}u ${remainder}m`;
    if (hours) return `${hours}u`;
    return `${minutes}m`;
  };
  const priorityLabel = (priority: Task['priority']) => nl
    ? priority === 'high' ? 'Hoog' : priority === 'medium' ? 'Gemiddeld' : 'Laag'
    : priority;
  const dateLabel = new Intl.DateTimeFormat(nl ? 'nl-BE' : 'en-GB', { weekday:'long', day:'numeric', month:'long' }).format(new Date());

  return <div className="mx-auto max-w-5xl space-y-6 pb-10">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-secondary)]">{dateLabel}</p>
        <h1 className="mt-2 font-serif text-4xl sm:text-5xl">{nl ? 'Jouw dag, in balans.' : 'Your day, in balance.'}</h1>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">{nl ? `Een helder overzicht van wat vandaag aandacht vraagt${activeWorld === 'mariluna' ? ' in Mariluna' : activeWorld === 'personal' ? ' in Privé' : ''}.` : 'A clear view of what needs your attention today.'}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {onAskWatNu && (activeWorld === 'all'
          ? <>
              <button id="today-wat-nu-prive" onClick={() => onAskWatNu('personal')} className="inline-flex items-center gap-2 rounded-full bg-emerald-700/80 px-4 py-2 text-sm text-white hover:bg-emerald-700"><Sparkles size={16}/>Wat nu? · Privé</button>
              <button id="today-wat-nu-mariluna" onClick={() => onAskWatNu('mariluna')} className="inline-flex items-center gap-2 rounded-full bg-purple-700/80 px-4 py-2 text-sm text-white hover:bg-purple-700"><Sparkles size={16}/>Wat nu? · Mariluna</button>
            </>
          : <button id="today-wat-nu" onClick={() => onAskWatNu(activeWorld)} className="inline-flex items-center gap-2 rounded-full bg-[var(--accent-primary)] px-4 py-2 text-sm text-white hover:opacity-90"><Sparkles size={16}/>Wat nu?</button>)}
        <button onClick={onOpenJarvis} className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] px-4 py-2 text-sm hover:bg-[var(--surface-2)]">
          {nl ? 'Sparren met Jarvis' : 'Talk with Jarvis'}
        </button>
      </div>
    </header>

    <section id="today-rhythm" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-2">
      <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><span aria-hidden="true">{moon.emoji}</span>Ritme vandaag</div>
      <p className="text-sm"><strong className="font-medium">{moon.name}</strong> <span className="text-[var(--text-secondary)]">· {moon.theme}</span></p>
      {cycleLine
        ? <p className="text-sm text-[var(--text-secondary)]"><strong className="font-medium text-[var(--text-primary)]">Cyclus:</strong> {cycleLine}</p>
        : activeWorld !== 'mariluna' && onOpenCycle && <button onClick={onOpenCycle} className="text-xs text-[var(--text-secondary)] underline-offset-2 hover:underline">Cyclus instellen in Privé</button>}
    </section>

    {activeWorld !== 'mariluna' && onSetEnergy && <section id="today-energy" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="text-sm font-semibold text-[var(--accent-secondary)]">Hoe is je energie nu?</div>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {ENERGY_OPTIONS.map(o => <button key={o.id} type="button" aria-pressed={todayEnergy === o.id} onClick={() => onSetEnergy(o.id)}
          className={`rounded-xl border px-1 py-2 text-center text-[11px] transition ${todayEnergy === o.id ? 'border-[var(--accent-primary)] bg-[var(--surface-2)] font-semibold' : 'border-[var(--border-subtle)] hover:bg-[var(--surface-2)]'}`}>
          <span className="block text-base" aria-hidden="true">{o.emoji}</span>{o.label}
        </button>)}
      </div>
      {todayEnergy && <p className="mt-3 text-sm text-[var(--text-secondary)]">{isLowEnergy(todayEnergy)
        ? 'Rustige dag. Doe alleen wat echt moet; de rest mag naar later. Dat is ook goed.'
        : 'Fijn. Kies één ding dat ertoe doet en begin klein.'}</p>}
    </section>}

    {activeWorld !== 'personal' && onOpenMariluna && <section id="today-week-focus" className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><Target size={17}/>Weekkeuze Mariluna · week {getWeekNumber(weekKey)}</div>
        <button onClick={onOpenMariluna} className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]">{weekFocus.length ? 'Aanpassen' : 'Kiezen'} <ArrowRight size={13}/></button>
      </div>
      {weekFocus.length
        ? <ul className="mt-3 flex flex-wrap gap-2">{weekFocus.map(i => <li key={i.id} className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-sm">{i.title}</li>)}</ul>
        : <p className="mt-2 text-sm text-[var(--text-muted)]">Nog niets gekozen. Kies 1 tot 3 ideeën voor deze week.</p>}
    </section>}

    <div className="grid gap-4 sm:grid-cols-2">
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><CheckCircle2 size={17}/>{nl ? 'Aandacht vandaag' : 'Today’s focus'}</div>
          <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs">{todayTasks.length}</span>
        </div>
        <div className="mt-4 space-y-4">
          {overdueCount > 0 && <div id="today-earlier">
            <div className="mb-1 flex items-center justify-between gap-2 px-2">
              <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">{nl ? 'Van eerder · mag naar later' : 'From earlier · can wait'}</h3>
              {onPostponeTasks && <button type="button" onClick={() => onPostponeTasks(taskGroups.overdue.map(t => t.id))} className="text-[11px] text-[var(--text-secondary)] underline-offset-2 hover:underline">{nl ? 'Alles naar morgen' : 'All to tomorrow'}</button>}
            </div>
            <div className="space-y-1">
              {taskGroups.overdue.slice(0, 6).map(task => <div key={task.id} className="flex items-start gap-1 rounded-xl px-2 py-2 text-sm transition hover:bg-[var(--surface-2)]">
                <button onClick={() => onToggleTask(task.id)} aria-label={nl ? `Voltooi taak: ${task.title}` : `Complete task: ${task.title}`} className="flex min-w-0 flex-1 items-start gap-3 text-left">
                  <Circle size={17} className="mt-0.5 shrink-0 text-[var(--text-muted)]"/>
                  <span className="min-w-0 flex-1">
                    <span className="block">{task.title}</span>
                    <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{priorityLabel(task.priority)}</span>
                  </span>
                </button>
                {onPostponeTasks && <button type="button" onClick={() => onPostponeTasks([task.id])} aria-label={`Naar morgen: ${task.title}`} className="shrink-0 rounded-full px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--surface-1)]">{nl ? 'Morgen' : 'Tomorrow'}</button>}
              </div>)}
            </div>
          </div>}
          {taskGroups.dueToday.length > 0 && <div>
            <h3 className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--text-muted)]">{nl ? 'Voor vandaag' : 'Due today'} · {taskGroups.dueToday.length}</h3>
            <div className="space-y-1">
              {taskGroups.dueToday.slice(0, Math.max(0, 6 - Math.min(overdueCount, 6))).map(task => <button key={task.id} onClick={() => onToggleTask(task.id)} aria-label={nl ? `Voltooi taak: ${task.title}` : `Complete task: ${task.title}`} className="flex w-full items-start gap-3 rounded-xl px-2 py-2 text-left text-sm transition hover:bg-[var(--surface-2)]">
                <Circle size={17} className="mt-0.5 shrink-0 text-[var(--text-muted)]"/>
                <span className="min-w-0 flex-1">
                  <span className="block">{task.title}</span>
                  <span className="mt-1 block text-[11px] text-[var(--text-muted)]">{priorityLabel(task.priority)}</span>
                </span>
              </button>)}
            </div>
          </div>}
          {todayTasks.length === 0 && <p className="py-3 text-sm text-[var(--text-muted)]">{nl ? 'Geen dringende taken. Ademruimte.' : 'No urgent tasks. Room to breathe.'}</p>}
          {todayTasks.length > 6 && <p className="px-2 text-[11px] text-[var(--text-muted)]">{nl ? `En nog ${todayTasks.length - 6} taken in je takenlijst.` : `And ${todayTasks.length - 6} more in your task list.`}</p>}
          {taskGroups.dueToday.length > 0 && <p className="px-2 pt-2 text-[11px] text-[var(--text-muted)]">{nl ? `Geschatte taakduur: ${formatDuration(estimatedTaskMinutes)}` : `Estimated task time: ${formatDuration(estimatedTaskMinutes)}`}</p>}
        </div>
        <button onClick={onOpenTasks} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-secondary)]">{nl ? 'Alle taken' : 'All tasks'} <ArrowRight size={14}/></button>
      </section>

      <section className="rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--accent-secondary)]"><CalendarDays size={17}/>{nl ? 'Agenda vandaag' : 'Today’s agenda'}</div>
          <span className="rounded-full bg-[var(--surface-2)] px-3 py-1 text-xs">{todayEvents.length}</span>
        </div>
        <div className="mt-4 space-y-3">
          {todayEvents.length ? todayEvents.slice(0,6).map(event => <div key={event.id} className="flex items-start gap-3 text-sm">
            <span className="flex items-center gap-1 text-xs tabular-nums text-[var(--text-muted)]"><Clock size={13}/>{event.startTime}</span>
            <span>{event.title}</span>
          </div>) : <p className="py-3 text-sm text-[var(--text-muted)]">{nl ? 'Nog niets gepland voor vandaag.' : 'Nothing scheduled yet today.'}</p>}
          {scheduledMinutes > 0 && <p className="pt-2 text-[11px] text-[var(--text-muted)]">{nl ? `Ingeplande tijd: ${formatDuration(scheduledMinutes)}` : `Scheduled time: ${formatDuration(scheduledMinutes)}`}</p>}
        </div>
        <button onClick={onOpenCalendar} className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-secondary)]">{nl ? 'Open agenda' : 'Open calendar'} <ArrowRight size={14}/></button>
      </section>
    </div>
  </div>;
};
